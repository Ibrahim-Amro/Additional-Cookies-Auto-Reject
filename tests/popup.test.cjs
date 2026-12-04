const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "..", "popup.js"), "utf8");

// A deliberately small DOM: enough for popup.js to render text, switches and the paused-site list.
class FakeElement {
  constructor(tagName = "div") {
    this.tagName = tagName.toUpperCase();
    this.checked = false;
    this.disabled = false;
    this.hidden = false;
    this.textContent = "";
    this.className = "";
    this.type = "";
    this.dataset = {};
    this.attributes = {};
    this.children = [];
    this.listeners = {};
  }
  addEventListener(type, listener) { this.listeners[type] = listener; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
}

async function popup(initial = {}) {
  const data = {
    sync: { ...(initial.sync || {}) },
    local: { ...(initial.local || {}) },
    session: { ...(initial.session || {}) }
  };
  const elements = {};
  const document = {
    getElementById: (id) => (elements[id] ||= new FakeElement()),
    createElement: (tagName) => new FakeElement(tagName)
  };
  const storageListeners = [];
  const chrome = {
    tabs: { query: async () => [{ id: 12, url: initial.url || "https://example.com/article" }] },
    storage: { onChanged: { addListener: (fn) => storageListeners.push(fn) } },
    ...(initial.manifestVersion ? { runtime: { getManifest: () => ({ version: initial.manifestVersion }) } } : {})
  };
  for (const area of ["sync", "local", "session"]) {
    chrome.storage[area] = {
      get: async (defaults) => ({ ...defaults, ...data[area] }),
      set: async (values) => { Object.assign(data[area], structuredClone(values)); }
    };
  }
  vm.runInNewContext(source, { chrome, URL, document });
  const settle = async () => { for (let n = 0; n < 4; n++) await new Promise(setImmediate); };
  await settle();
  const pausedItems = () => elements.pausedList.children.map((item) => ({
    host: item.children[0].textContent,
    current: item.className.includes("current"),
    button: item.children[1]
  }));
  return { elements, data, storageListeners, settle, pausedItems };
}

test("popup distinguishes rejection attempts, current page counts, and legacy interactions", async () => {
  const { elements } = await popup({
    local: { totalAttempts: 20, totalHandled: 100 }, session: { tabAttempts: { 12: 2 } }
  });
  assert.equal(elements.siteHost.textContent, "example.com");
  assert.equal(elements.totalAttempts.textContent, "20");
  assert.equal(elements.tabAttempts.textContent, "2");
  assert.equal(elements.legacyNote.hidden, false);
  assert.match(elements.legacyNote.textContent, /100 interactions/);
  assert.match(elements.legacyNote.textContent, /only hid banners/);
  assert.equal(elements.status.textContent, "Active on this site");
  assert.equal(elements.hero.dataset.state, "active");
});

test("site preference remains separate from a global pause and is disabled until resumed", async () => {
  const { elements, data } = await popup({ sync: { enabled: false } });
  assert.equal(elements.enabled.checked, false);
  assert.equal(elements.siteToggle.checked, true);
  assert.equal(elements.siteToggle.disabled, true);
  assert.equal(elements.status.textContent, "Paused everywhere");
  assert.equal(elements.hero.dataset.state, "paused-all");
  elements.enabled.checked = true;
  await elements.enabled.listeners.change();
  assert.equal(data.sync.enabled, true);
  assert.equal(elements.siteToggle.disabled, false);
});

test("site toggle saves an exact hostname exclusion and can remove it", async () => {
  const { elements, data } = await popup({ sync: { disabledSites: ["other.example"] } });
  elements.siteToggle.checked = false;
  await elements.siteToggle.listeners.change();
  assert.deepEqual(data.sync.disabledSites, ["other.example", "example.com"]);
  assert.equal(elements.status.textContent, "Paused on this site");
  assert.equal(elements.hero.dataset.state, "paused-site");
  elements.siteToggle.checked = true;
  await elements.siteToggle.listeners.change();
  assert.deepEqual(data.sync.disabledSites, ["other.example"]);
});

test("browser pages cannot be added to site exceptions", async () => {
  const { elements, data } = await popup({ url: "chrome://extensions/" });
  assert.equal(elements.siteToggle.disabled, true);
  assert.equal(elements.siteHost.textContent, "Unavailable on this page");
  assert.equal(elements.hero.dataset.state, "unavailable");
  await elements.siteToggle.listeners.change();
  assert.equal(data.sync.disabledSites, undefined);
});

test("storage events update the visible counters without reopening the popup", async () => {
  const { elements, data, storageListeners, settle } = await popup();
  data.local.totalAttempts = 9;
  storageListeners[0]({ totalAttempts: { newValue: 9 } }, "local");
  await settle();
  assert.equal(elements.totalAttempts.textContent, "9");
  data.session.tabAttempts = { 12: 3 };
  storageListeners[0]({ tabAttempts: { newValue: data.session.tabAttempts } }, "session");
  await settle();
  assert.equal(elements.tabAttempts.textContent, "3");
});

test("paused sites are listed once, sorted, with the current site marked", async () => {
  const { elements, pausedItems } = await popup({
    sync: { disabledSites: ["zeta.example", "EXAMPLE.COM", "alpha.example", "example.com", 7, ""] }
  });
  assert.deepEqual(pausedItems().map((item) => item.host), ["alpha.example", "example.com", "zeta.example"]);
  assert.deepEqual(pausedItems().map((item) => item.current), [false, true, false]);
  assert.equal(elements.pausedCount.textContent, "3");
  assert.equal(elements.pausedEmpty.hidden, true);
  assert.equal(pausedItems()[0].button.getAttribute("aria-label"), "Resume on alpha.example");
  assert.equal(elements.status.textContent, "Paused on this site");
});

test("resuming a paused site removes every spelling of that hostname", async () => {
  const { elements, data, pausedItems } = await popup({
    sync: { disabledSites: ["other.example", "Example.com", "example.com"] }
  });
  await pausedItems().find((item) => item.host === "example.com").button.listeners.click();
  assert.deepEqual(data.sync.disabledSites, ["other.example"]);
  assert.deepEqual(pausedItems().map((item) => item.host), ["other.example"]);
  assert.equal(elements.siteToggle.checked, true);
  assert.equal(elements.status.textContent, "Active on this site");
});

test("an empty paused list shows guidance and the extension version is displayed", async () => {
  const { elements, pausedItems } = await popup({ manifestVersion: "9.8.7" });
  assert.deepEqual(pausedItems(), []);
  assert.equal(elements.pausedCount.textContent, "0");
  assert.equal(elements.pausedEmpty.hidden, false);
  assert.equal(elements.version.textContent, "Version 9.8.7");
});

test("storage failures are reported instead of leaving stale controls", async () => {
  const { elements, data, settle } = await popup();
  data.sync = null;
  elements.enabled.checked = false;
  await elements.enabled.listeners.change();
  await settle();
  assert.equal(elements.hero.dataset.state, "error");
  assert.match(elements.status.textContent, /Could not/);
});
