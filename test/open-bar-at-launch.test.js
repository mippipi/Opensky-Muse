const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { setOption, opensBarAtLaunch } = require("../app/options");

test("the bar opens at launch by default", () => {
  assert.equal(opensBarAtLaunch({}), true);
  assert.equal(opensBarAtLaunch({ openBarAtLaunch: true }), true);
  assert.equal(opensBarAtLaunch(undefined), true);
});

test("turning it off is stored and respected", () => {
  const off = setOption({}, "openBarAtLaunch", false);
  assert.equal(off.openBarAtLaunch, false);
  assert.equal(opensBarAtLaunch(off), false);
  const on = setOption(off, "openBarAtLaunch", true);
  assert.equal(opensBarAtLaunch(on), true);
});

test("only a boolean is accepted", () => {
  assert.throws(() => setOption({}, "openBarAtLaunch", "no"));
  assert.throws(() => setOption({}, "openBarAtLaunch", 0));
});

test("launch waits when off, but setup and settings still open", () => {
  const main = fs.readFileSync(
    path.join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  const ready = main.slice(main.indexOf('bar.once("ready-to-show"'));
  const login = ready.indexOf("if (startedAtLogin) return;");
  const setup = ready.indexOf("setup.open");
  const settings = ready.indexOf('choose("settings")');
  const gate = ready.indexOf("if (!opensBarAtLaunch(config)) return;");
  const show = ready.indexOf("visibility.showOnReady");
  assert.ok(login > -1 && login < setup, "login launch never opens");
  assert.ok(setup < gate && settings < gate, "setup/settings open first");
  assert.ok(gate < show, "the bar itself waits when off");
});

test("settings offers the bilingual toggle", () => {
  const settings = fs.readFileSync(
    path.join(__dirname, "..", "app", "settings.js"),
    "utf8",
  );
  assert.match(settings, /Open the bar at launch \/ 起動時にバーを開く/);
  assert.match(settings, /set\("openBarAtLaunch", on\)/);
});
