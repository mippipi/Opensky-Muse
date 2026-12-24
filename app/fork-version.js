// Muse fork versioning. The fork's own version (package.json, 1.0.x) is
// the semver electron-updater compares. UPSTREAM_VERSION records which
// official Opensky release this fork is based on; update it in this one
// place when a new upstream release is merged in.
const UPSTREAM_VERSION = "0.9.12";

function displayVersion(forkVersion) {
  return `${forkVersion} (based on Opensky ${UPSTREAM_VERSION})`;
}

module.exports = { UPSTREAM_VERSION, displayVersion };
