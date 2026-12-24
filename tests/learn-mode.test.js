"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "learn-mode.js"), "utf8");

function environment() {
  const values = {};
  const forbidden = () => { throw new Error("Network and audio playback are forbidden in Learn Mode tests"); };
  const ctx = vm.createContext({
    ArrayBuffer, DataView, fetch: forbidden, AudioContext: forbidden,
    webkitAudioContext: forbidden, OfflineAudioContext: forbidden,
    Audio: forbidden, setTimeout: () => 1, clearTimeout: () => {},
    localStorage: { getItem: key => values[key] || null, setItem: (key, value) => { values[key] = value; } },
    confirm: () => true
  });
  vm.runInContext(source, ctx, { filename: "learn-mode.js" });
  return { api: ctx.GrooveAcidLearn, values };
}

// Byte-level parser fixture only: two PCM sample values, never played or exported.
function waveFixture(value = 0) {
  const buffer = new ArrayBuffer(48);
  const view = new DataView(buffer);
  const word = (offset, text) => [...text].forEach((ch, i) => view.setUint8(offset + i, ch.charCodeAt(0)));
  word(0, "RIFF"); view.setUint32(4, 40, true); word(8, "WAVE");
  word(12, "fmt "); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true); view.setUint32(28, 16000, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  word(36, "data"); view.setUint32(40, 4, true);
  view.setInt16(44, value, true); view.setInt16(46, value, true);
  return buffer;
}

class Element {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.events = {};
    this.attributes = {};
    this.classes = new Set();
    this.classList = {
      add: key => this.classes.add(key),
      remove: key => this.classes.delete(key)
    };
  }
  append(...children) { children.forEach(child => this.appendChild(child)); }
  appendChild(child) { this.children.push(child); child.parent = this; }
  setAttribute(key, value) { this.attributes[key] = value; }
  addEventListener(key, callback) { this.events[key] = callback; }
  replaceChildren() { this.children = []; }
  remove() { this.parent.children = this.parent.children.filter(child => child !== this); }
  getClientRects() { return [1]; }
  scrollIntoView() { this.scrolled = true; }
  click() { if (!this.disabled) this.events.click?.(); }
}
const find = (node, predicate) => predicate(node) ? node : node.children.map(child => find(child, predicate)).find(Boolean);
const button = (node, label) => find(node, el => el.textContent === label && el.tagName === "button");
const text = (node, label) => find(node, el => el.textContent === label);

function dom(targets = {}) {
  const host = new Element("div");
  host.ownerDocument = {
    createElement: tag => new Element(tag),
    querySelector: selector => targets[selector] || null
  };
  return host;
}

test("sanitizes corrupt/local progress and rejects unknown lesson IDs", () => {
  const { api } = environment();
  assert.equal(api.safeProgress({ genre: { toString: 0 }, completed: ["orientation", "orientation", "no"] }).genre, "acid");
  assert.deepEqual(
    JSON.parse(JSON.stringify(api.safeProgress({ genre: "techno", completed: ["orientation", "orientation", "no"] }))),
    { genre: "techno", completed: ["orientation"] }
  );
});

test("parses silent and known sample-level WAV fixtures without playback", () => {
  const { api } = environment();
  const silent = api.parseWav(waveFixture());
  assert.equal(silent.duration, 2 / 8000);
  assert.equal(silent.rmsDbfs, null);
  assert.equal(silent.sampleRate, 8000);
  const level = api.parseWav(waveFixture(16384));
  assert.ok(Math.abs(level.rmsDbfs + 6.0206) < 0.0001);
});

test("rejects malformed or unsupported WAV bytes", () => {
  const { api } = environment();
  assert.throws(() => api.parseWav(new ArrayBuffer(16)));
  const malformed = waveFixture();
  new DataView(malformed).setUint32(40, 4000, true);
  assert.throws(() => api.parseWav(malformed), /chunk length/);
  const unsupported = waveFixture();
  new DataView(unsupported).setUint16(34, 24, true);
  assert.throws(() => api.parseWav(unsupported), /PCM/);
});

test("mount is idempotent and quiz completion, navigation, path changes, reset and destroy work", () => {
  const { api, values } = environment();
  const host = dom();
  const handle = api.mount(host);
  assert.equal(host.children.length, 1);
  assert.equal(api.mount(host), handle);
  const mark = button(host, "Mark reviewed");
  assert.equal(mark.disabled, true);
  button(host, "Volume").click();
  assert.equal(mark.disabled, true);
  button(host, "BPM").click();
  assert.equal(mark.disabled, false);
  mark.click();
  assert.deepEqual(JSON.parse(values["ga.learn.v1"]).completed, ["orientation"]);
  button(host, "Next lesson").click();
  assert.ok(text(host, "Shape an acid tone"));
  const select = find(host, node => node.tagName === "select");
  select.value = "techno";
  select.events.change();
  assert.equal(JSON.parse(values["ga.learn.v1"]).genre, "techno");
  button(host, "Reset progress").click();
  assert.deepEqual(JSON.parse(values["ga.learn.v1"]).completed, []);
  handle.destroy();
  assert.equal(host.children.length, 0);
  assert.notEqual(api.mount(host), handle);
});

test("locate uses only visual navigation and clears its highlight on lesson change", () => {
  const { api } = environment();
  const target = new Element("input");
  target.value = "122";
  const host = dom({ "#bpm": target });
  let navigation = null;
  const handle = api.mount(host);
  api.mount(host, { onLocate: item => { navigation = item; } });
  button(host, "Locate control: Transport").click();
  assert.equal(navigation.selector, "#bpm");
  assert.ok(target.classes.has("ga-learn-target"));
  assert.equal(target.scrolled, true);
  assert.equal(target.value, "122");
  button(host, "Next lesson").click();
  assert.equal(target.classes.has("ga-learn-target"), false);
  handle.destroy();
});

test("reference selection analyzes only local file bytes and stores no file information", async () => {
  const { api, values } = environment();
  const host = dom();
  api.mount(host);
  for (let i = 0; i < 4; i++) button(host, "Next lesson").click();
  assert.ok(text(host, "Local reference analysis"));
  const input = find(host, el => el.tagName === "input" && el.type === "file");
  let reads = 0;
  input.files = [{ name: "private-name.wav", size: 48, arrayBuffer: async () => { reads++; return waveFixture(); } }];
  await input.events.change();
  assert.equal(reads, 1);
  assert.ok(find(host, el => typeof el.textContent === "string" && el.textContent.includes("RMS silence")));
  assert.equal(input.value, "");
  assert.equal(JSON.stringify(values).includes("private-name"), false);
  assert.equal(JSON.stringify(values).includes("sampleRate"), false);
});
