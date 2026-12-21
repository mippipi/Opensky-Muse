const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  backupPreferences,
  restorePreferences,
  listBackups,
  KEEP,
} = require("../app/preferences-backup");

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "opensky-prefs-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, "preferences.json");
}

test("a valid preferences file is backed up with a dated name", (t) => {
  const config = fixture(t);
  fs.writeFileSync(config, JSON.stringify({ language: "ja" }));
  const backup = backupPreferences(config, new Date(2026, 11, 21, 17, 56, 9));
  assert.equal(path.basename(backup), "preferences-20261221-175609.json");
  assert.deepEqual(JSON.parse(fs.readFileSync(backup, "utf8")), {
    language: "ja",
  });
});

test("missing or damaged preferences are never backed up", (t) => {
  const config = fixture(t);
  assert.equal(backupPreferences(config), null);
  fs.writeFileSync(config, "{broken");
  assert.equal(backupPreferences(config), null);
  fs.writeFileSync(config, "[1,2]");
  assert.equal(backupPreferences(config), null);
  assert.deepEqual(listBackups(config), []);
});

test("an unchanged file is not backed up twice", (t) => {
  const config = fixture(t);
  fs.writeFileSync(config, JSON.stringify({ a: 1 }));
  assert.ok(backupPreferences(config, new Date(2026, 0, 1, 0, 0, 0)));
  assert.equal(backupPreferences(config, new Date(2026, 0, 1, 0, 0, 1)), null);
  assert.equal(listBackups(config).length, 1);
});

test("only the newest backups are kept", (t) => {
  const config = fixture(t);
  for (let i = 0; i < KEEP + 3; i++) {
    fs.writeFileSync(config, JSON.stringify({ i }));
    backupPreferences(config, new Date(2026, 0, 1, 0, 0, i));
  }
  const kept = listBackups(config);
  assert.equal(kept.length, KEEP);
  assert.deepEqual(JSON.parse(fs.readFileSync(kept[0], "utf8")), { i: 3 });
});

test("damaged preferences restore from the newest good backup", (t) => {
  const config = fixture(t);
  fs.writeFileSync(config, JSON.stringify({ language: "ja", open: false }));
  backupPreferences(config, new Date(2026, 11, 21, 17, 0, 0));
  fs.writeFileSync(config, "{damaged by a bad edit");
  const restored = restorePreferences(config, new Date(2026, 11, 21, 18, 0, 0));
  assert.deepEqual(restored, { language: "ja", open: false });
  assert.deepEqual(JSON.parse(fs.readFileSync(config, "utf8")), restored);
  const corrupt = path.join(
    path.dirname(config),
    "preferences-corrupt-20261221-180000.json",
  );
  assert.equal(fs.readFileSync(corrupt, "utf8"), "{damaged by a bad edit");
});

test("restore skips a damaged backup and uses the next one", (t) => {
  const config = fixture(t);
  fs.writeFileSync(config, JSON.stringify({ good: true }));
  backupPreferences(config, new Date(2026, 0, 1, 0, 0, 0));
  const dir = path.join(path.dirname(config), "backups");
  fs.writeFileSync(path.join(dir, "preferences-20260101-000001.json"), "{bad");
  fs.writeFileSync(config, "nope");
  assert.deepEqual(restorePreferences(config), { good: true });
});

test("restore returns null when no backup exists", (t) => {
  const config = fixture(t);
  fs.writeFileSync(config, "nope");
  assert.equal(restorePreferences(config), null);
});

test("saving settings backs up first and startup restores", () => {
  const main = fs.readFileSync(
    path.join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  const write = main.slice(main.indexOf("function write(next)"));
  assert.ok(write.indexOf("backupPreferences(configPath)") > -1);
  assert.ok(
    write.indexOf("backupPreferences(configPath)") <
      write.indexOf("fs.renameSync(staged, configPath)"),
  );
  assert.ok(main.includes("saved = restorePreferences(configPath)"));
});
