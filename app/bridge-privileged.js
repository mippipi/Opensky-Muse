// Privileged Muse bridge operations. These run only while the person has
// turned on the separate privileged-actions switch in Opensky settings
// (off by default, revoked with the bridge key). Unlike desktop_open's
// allowlist, these accept arbitrary commands and paths, so the switch is
// the consent boundary; there is no per-action approval once it is on.
const fs = require("node:fs");
const path = require("node:path");
const { exec, spawn } = require("node:child_process");

const MAX_OUTPUT = 64 * 1024;
const MAX_READ = 1024 * 1024;

function runShell(command, timeoutSeconds = 30) {
  const timeout = Math.min(Math.max(timeoutSeconds, 1), 120) * 1000;
  return new Promise((resolve) => {
    exec(
      command,
      { timeout, maxBuffer: MAX_OUTPUT * 4, windowsHide: true },
      (error, stdout, stderr) => {
        resolve({
          exit_code: error ? (error.code ?? 1) : 0,
          timed_out: Boolean(error?.killed),
          stdout: String(stdout).slice(0, MAX_OUTPUT),
          stderr: String(stderr).slice(0, MAX_OUTPUT),
        });
      },
    );
  });
}

async function fileOp({ op, path: target, destination, content }) {
  if (op === "read") {
    const stat = await fs.promises.stat(target);
    if (!stat.isFile()) throw Error("Not a file: " + target);
    if (stat.size > MAX_READ)
      throw Error("File is larger than 1 MiB; read it in parts via shell.");
    return {
      op,
      path: target,
      size: stat.size,
      content: await fs.promises.readFile(target, "utf8"),
    };
  }
  if (op === "write") {
    await fs.promises.mkdir(path.dirname(target), { recursive: true });
    await fs.promises.writeFile(target, content ?? "", "utf8");
    return { op, path: target, bytes: Buffer.byteLength(content ?? "") };
  }
  if (op === "list") {
    const entries = await fs.promises.readdir(target, {
      withFileTypes: true,
    });
    return {
      op,
      path: target,
      entries: entries.slice(0, 500).map((entry) => ({
        name: entry.name,
        kind: entry.isDirectory()
          ? "directory"
          : entry.isFile()
            ? "file"
            : "other",
      })),
      truncated: entries.length > 500,
    };
  }
  if (op === "delete") {
    await fs.promises.rm(target, { recursive: true, force: false });
    return { op, path: target, deleted: true };
  }
  if (op === "move") {
    await fs.promises.mkdir(path.dirname(destination), { recursive: true });
    await fs.promises.rename(target, destination);
    return { op, path: target, destination, moved: true };
  }
  throw Error("Unsupported file operation: " + op);
}

function openPath(target, args = []) {
  return new Promise((resolve, reject) => {
    const child = spawn(target, args, {
      detached: true,
      stdio: "ignore",
      shell: false,
      windowsHide: false,
    });
    child.once("error", (error) =>
      reject(Error("Could not open " + target + ": " + error.message)),
    );
    child.once("spawn", () => {
      child.unref();
      resolve({ opened: true, path: target, pid: child.pid });
    });
  });
}

module.exports = { runShell, fileOp, openPath };
