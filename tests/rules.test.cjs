const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const sandbox = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../consent-rules.js'), 'utf8'), sandbox);
const rules = sandbox.CookieConsentRules;

test('exact refusal phrases normalize whitespace, Unicode width and punctuation', () => {
  for (const text of [' Reject\u00a0all! ', 'REJECT ALL', 'Ｒｅｊｅｃｔ ａｌｌ', 'رفض الكل', 'すべて拒否', 'Alle ablehnen', 'Accept only necessary cookies', 'Reject non‑essential cookies', 'No, thanks', 'Accept only essential cookies']) {
    assert.equal(rules.classifyLabel(text), 'reject', text);
  }
  for (const text of ['Reject all and subscribe', 'Accept all', 'Allow all cookies', 'All cookies accepted', 'I reject this order', 'Reject all — accept analytics']) {
    assert.notEqual(rules.classifyLabel(text), 'reject', text);
  }
});

test('action categories do not overlap and configuration is deeply frozen', () => {
  const actions = ['reject', 'manage', 'save', 'accept'];
  const seen = new Map();
  for (const kind of actions) for (const label of rules.labels[kind]) {
    assert.equal(seen.has(label), false, `${label} appears in ${seen.get(label)} and ${kind}`);
    seen.set(label, kind);
    assert.equal(rules.classifyLabel(label), kind);
  }
  assert.equal(Object.isFrozen(rules), true);
  assert.equal(Object.isFrozen(rules.providers), true);
  assert.equal(Object.isFrozen(rules.labels), true);
  for (const provider of rules.providers) {
    assert.equal(Object.isFrozen(provider), true);
    assert.equal(Object.isFrozen(provider.reject), true);
  }
});

test('2.2.0 refusal phrases cover platform banners and more languages without overlap', () => {
  for (const text of ['Reject analytics cookies', 'Decline optional cookies', 'Refuse non-essential cookies', 'DISAGREE',
    'Only allow essential cookies', 'Gwrthod cwcis ychwanegol', 'Rebutja-ho tot', 'Hafna öllu', 'ปฏิเสธทั้งหมด',
    'Alleen functionele cookies', 'Denegar', 'Nie wyrażam zgody', 'Non merci', 'I do not accept']) {
    assert.equal(rules.classifyLabel(text), 'reject', text);
  }
  for (const [text, kind] of [['Cookies Settings', 'manage'], ['Manage privacy settings', 'manage'], ['Save my choices', 'save'],
    ['Accept analytics cookies', 'accept'], ["I'm OK with analytics cookies", 'accept'], ['Derbyn cwcis ychwanegol', 'accept']]) {
    assert.equal(rules.classifyLabel(text), kind, text);
  }
  for (const text of ['Opt Out', 'Hide cookie message', 'No', 'Disagree and subscribe', 'Reject all and subscribe']) {
    assert.notEqual(rules.classifyLabel(text), 'reject', text);
  }
});

test('2.2.0 adapters keep vendor-specific safety boundaries', () => {
  const byId = new Map(rules.providers.map(provider => [provider.id, provider]));
  for (const id of ['shopify-privacy-banner', 'usercentrics-v3', 'google-privacy-messaging', 'hubspot', 'wix', 'amazon',
    'govuk-cookie-banner', 'nhsuk-cookie-banner', 'termsfeed', 'crownpeak-evidon', 'finsweet-cookie-consent',
    'cookies-eu-banner', 'react-cookie-consent', 'vue-cookie-accept-decline']) {
    assert.ok(byId.has(id), `missing ${id}`);
    assert.ok(byId.get(id).accept?.length, `${id} lists its acceptance controls as decoys`);
  }
  // The Usercentrics floating privacy button shares #uc-main-dialog; only consent layers are roots.
  assert.ok(byId.get('usercentrics-v3').roots.every(selector => /\.(first|second)$/.test(selector)));
  assert.equal(byId.get('usercentrics-v3').strictActions, true);
  // Two-button Google messages must not be routed through "Manage options" by label.
  assert.equal(byId.get('google-privacy-messaging').strictActions, true);
  assert.equal(byId.get('google-privacy-messaging').manage, undefined);
  // Finsweet's always-visible manager widget is not a consent prompt.
  assert.ok(!byId.get('finsweet-cookie-consent').roots.some(selector => selector.includes('manager')));
});

test('popup coverage line matches the bundled provider rules', () => {
  const popup = fs.readFileSync(path.join(__dirname, '../popup.html'), 'utf8');
  const match = popup.match(/(\d+) consent platforms/);
  assert.ok(match, 'popup states the number of supported consent platforms');
  assert.equal(Number(match[1]), rules.providers.length);
});

test('dangerous old accept, first-button and secondary selectors cannot return', () => {
  const selectors = rules.providers.flatMap(provider => provider.reject);
  for (const selector of selectors) {
    assert.doesNotMatch(selector, /nth-(?:child|of-type)|\[mode=['"]?secondary|CybotCookiebotDialogBodyLevelButtonAccept(?:\b|$)|didomi-button-highlight-secondary/);
  }
});
