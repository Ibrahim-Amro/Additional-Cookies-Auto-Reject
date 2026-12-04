"use strict";

const enabledToggle = document.getElementById("enabled");
const siteToggle = document.getElementById("siteToggle");
const siteHostEl = document.getElementById("siteHost");
const totalAttemptsEl = document.getElementById("totalAttempts");
const tabAttemptsEl = document.getElementById("tabAttempts");
const pausedCountEl = document.getElementById("pausedCount");
const pausedListEl = document.getElementById("pausedList");
const pausedEmptyEl = document.getElementById("pausedEmpty");
const legacyNoteEl = document.getElementById("legacyNote");
const statusEl = document.getElementById("status");
const heroEl = document.getElementById("hero");
const versionEl = document.getElementById("version");
let currentHost = null;
let refreshVersion = 0;

function countValue(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

function tabHostname(tab) {
  try {
    const url = new URL(tab?.url);
    return /^(https?:)$/.test(url.protocol) ? url.hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}

function pausedHosts(list) {
  if (!Array.isArray(list)) return [];
  const hosts = list.filter((item) => typeof item === "string" && item.trim()).map((item) => item.toLowerCase());
  return [...new Set(hosts)].sort();
}

function setState(state, message) {
  heroEl.dataset.state = state;
  statusEl.textContent = message;
}

function renderPausedSites(hosts) {
  pausedCountEl.textContent = hosts.length.toLocaleString();
  pausedEmptyEl.hidden = hosts.length > 0;
  const items = hosts.map((host) => {
    const item = document.createElement("li");
    item.className = host === currentHost ? "paused-item current" : "paused-item";
    const name = document.createElement("span");
    name.className = "paused-host";
    name.textContent = host;
    const resume = document.createElement("button");
    resume.type = "button";
    resume.className = "resume";
    resume.textContent = "Resume";
    resume.setAttribute("aria-label", `Resume on ${host}`);
    resume.addEventListener("click", () => resumeSite(host));
    item.append(name, resume);
    return item;
  });
  pausedListEl.replaceChildren(...items);
}

async function refresh() {
  const version = ++refreshVersion;
  try {
    const [cfg, local, session, tabs] = await Promise.all([
      chrome.storage.sync.get({ enabled: true, disabledSites: [] }),
      chrome.storage.local.get({ totalAttempts: 0, totalHandled: 0 }),
      chrome.storage.session.get({ tabAttempts: {} }),
      chrome.tabs.query({ active: true, currentWindow: true })
    ]);
    if (version !== refreshVersion) return;
    currentHost = tabHostname(tabs[0]);
    const globallyEnabled = cfg.enabled !== false;
    const hosts = pausedHosts(cfg.disabledSites);
    const excluded = currentHost !== null && hosts.includes(currentHost);
    enabledToggle.checked = globallyEnabled;
    siteToggle.checked = currentHost !== null && !excluded;
    siteToggle.disabled = !globallyEnabled || currentHost === null;
    siteHostEl.textContent = currentHost || "Unavailable on this page";
    totalAttemptsEl.textContent = countValue(local.totalAttempts).toLocaleString();
    tabAttemptsEl.textContent = countValue(session.tabAttempts?.[tabs[0]?.id]).toLocaleString();
    renderPausedSites(hosts);
    const legacy = countValue(local.totalHandled);
    legacyNoteEl.hidden = legacy === 0;
    legacyNoteEl.textContent = legacy ? `${legacy.toLocaleString()} interactions recorded by the earlier version are kept separately; some only hid banners.` : "";
    if (!globallyEnabled) setState("paused-all", "Paused everywhere");
    else if (!currentHost) setState("unavailable", "Extensions cannot run on this page");
    else if (excluded) setState("paused-site", "Paused on this site");
    else setState("active", "Active on this site");
  } catch {
    setState("error", "Could not load settings. Reopen this popup to try again.");
  }
}

async function saveDisabledSites(update) {
  try {
    const cfg = await chrome.storage.sync.get({ disabledSites: [] });
    const list = Array.isArray(cfg.disabledSites) ? cfg.disabledSites.filter((item) => typeof item === "string") : [];
    await chrome.storage.sync.set({ disabledSites: update(list) });
    await refresh();
  } catch {
    setState("error", "Could not save this setting. Please try again.");
  }
}

function resumeSite(host) {
  return saveDisabledSites((list) => list.filter((item) => item.toLowerCase() !== host));
}

enabledToggle.addEventListener("change", async () => {
  try {
    await chrome.storage.sync.set({ enabled: enabledToggle.checked });
    await refresh();
  } catch {
    setState("error", "Could not save this setting. Please try again.");
  }
});

siteToggle.addEventListener("change", async () => {
  if (!currentHost || siteToggle.disabled) return;
  const host = currentHost;
  const siteEnabled = siteToggle.checked;
  await saveDisabledSites((list) => {
    const sites = list.filter((item) => item.toLowerCase() !== host);
    if (!siteEnabled) sites.push(host);
    return sites;
  });
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  const relevant = areaName === "sync" ? changes.enabled || changes.disabledSites :
    areaName === "local" ? changes.totalAttempts || changes.totalHandled :
    areaName === "session" && changes.tabAttempts;
  if (relevant) refresh();
});

try {
  versionEl.textContent = `Version ${chrome.runtime.getManifest().version}`;
} catch {
  versionEl.hidden = true;
}

refresh();
