const fs = require("node:fs");
const path = require("node:path");

// Keep the last few good copies of preferences.json next to it, so a
// damaged file (or a bad edit) never sends the app back to first setup.
const KEEP = 10;
const NAME = /^preferences-(\d{8}-\d{6})(?:-(\d+))?\.json$/;

function stamp(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return (
    date.getFullYear() +
    pad(date.getMonth() + 1) +
    pad(date.getDate()) +
    "-" +
    pad(date.getHours()) +
    pad(date.getMinutes()) +
    pad(date.getSeconds())
  );
}

function valid(text) {
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : null;
  } catch {
    return null;
  }
}

function backupsDir(configPath) {
  return path.join(path.dirname(configPath), "backups");
}

function listBackups(configPath) {
  let names;
  try {
    names = fs.readdirSync(backupsDir(configPath));
  } catch {
    return [];
  }
  return names
    .filter((name) => NAME.test(name))
    .sort()
    .map((name) => path.join(backupsDir(configPath), name));
}

// Copy the current preferences aside before they are replaced. A missing
// or damaged file is never backed up, and an identical copy is skipped.
// Returns the backup path, or null when nothing was copied.
function backupPreferences(configPath, now = new Date()) {
  let current;
  try {
    current = fs.readFileSync(configPath, "utf8");
  } catch {
    return null;
  }
  if (!valid(current)) return null;
  const existing = listBackups(configPath);
  const latest = existing[existing.length - 1];
  if (latest) {
    try {
      if (fs.readFileSync(latest, "utf8") === current) return null;
    } catch {}
  }
  const dir = backupsDir(configPath);
  fs.mkdirSync(dir, { recursive: true });
  const base = "preferences-" + stamp(now);
  let target = path.join(dir, base + ".json");
  for (let n = 2; fs.existsSync(target); n++)
    target = path.join(dir, base + "-" + n + ".json");
  fs.writeFileSync(target, current, { mode: 0o600 });
  const all = listBackups(configPath);
  for (const old of all.slice(0, Math.max(0, all.length - KEEP)))
    fs.rmSync(old, { force: true });
  return target;
}

// When preferences.json is damaged, restore the newest good backup.
// The damaged file is kept aside as preferences-corrupt-<stamp>.json.
// Returns the restored settings object, or null when none was usable.
function restorePreferences(configPath, now = new Date()) {
  for (const backup of listBackups(configPath).reverse()) {
    let text;
    try {
      text = fs.readFileSync(backup, "utf8");
    } catch {
      continue;
    }
    const parsed = valid(text);
    if (!parsed) continue;
    try {
      if (fs.existsSync(configPath))
        fs.renameSync(
          configPath,
          path.join(
            path.dirname(configPath),
            "preferences-corrupt-" + stamp(now) + ".json",
          ),
        );
    } catch {}
    fs.writeFileSync(configPath, text, { mode: 0o600 });
    return parsed;
  }
  return null;
}

module.exports = { backupPreferences, restorePreferences, listBackups, KEEP };
