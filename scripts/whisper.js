// Build the speech server and fetch its model for the installer. Everything is
// pinned: Git verifies the source commit and the model must match its SHA-256.
const fs = require("node:fs");
const path = require("node:path");
const { join } = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { model, modelDigest } = require("../app/whisper");
const { compile, folder, digest, os, platform } = require("./native-build");

const source = {
  url: "https://github.com/ggml-org/whisper.cpp",
  // v1.9.6
  commit: "96ec4d9823e9d0211944172da35f9f29134af990",
};
const weights = {
  url:
    "https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/" +
    model,
  sha256: modelDigest,
};
const builds =
  platform === "win32"
    ? {
        // Vulkan lets speech recognition use the graphics card, like the
        // model server. The loader ships beside it (see below), and
        // Opensky retries with --no-gpu if the card cannot be used.
        "whisper-server.exe": ["-DGGML_AVX2=ON", "-DGGML_VULKAN=ON"],
        // Some Celeron and Pentium PCs have no AVX. Opensky switches to this
        // copy if the first one stops on an unsupported instruction. It stays
        // processor-only: those PCs rarely have a usable graphics card, and
        // the Vulkan shader build path overflows Windows path limits under
        // this longer program name.
        "whisper-server-compat.exe": [
          "-DGGML_AVX=OFF",
          "-DGGML_AVX2=OFF",
          "-DGGML_BMI2=OFF",
          "-DGGML_FMA=OFF",
          "-DGGML_F16C=OFF",
        ],
      }
    : { "whisper-server": [] };

async function requestModel() {
  // Shared build runners can hit the model host's rate limit. Never shorten
  // a requested wait to fit the build budget or switch to another source.
  const backoff = [15_000, 45_000];
  let remaining = 120_000;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(weights.url);
    if (res.ok) return res;
    await res.body?.cancel().catch(() => {});
    const error = Error("Model download returned " + res.status + ".");
    if (res.status !== 429 || attempt === backoff.length) throw error;
    const after = res.headers.get("retry-after");
    const requested = /^\d+$/.test(after)
      ? Number(after) * 1000
      : Date.parse(after) - Date.now();
    const wait = requested > 0 ? requested : backoff[attempt];
    if (wait > remaining) throw error;
    remaining -= wait;
    console.log(
      "Model download rate limited. Retrying in " + wait / 1000 + "s.",
    );
    await delay(wait);
  }
}

async function download(output) {
  const file = join(output, model);
  if (fs.existsSync(file) && digest(fs.readFileSync(file)) === weights.sha256)
    return;
  console.log("Downloading " + model);
  const res = await requestModel();
  const data = Buffer.from(await res.arrayBuffer());
  if (digest(data) !== weights.sha256)
    throw Error("The downloaded model does not match its checksum.");
  fs.writeFileSync(file, data);
}

async function main() {
  // The Linux CI runner builds a local server for the voice tests only.
  const testLinux = platform === "linux" && process.argv[2] === "--test-linux";
  if (!os && !testLinux) {
    console.log("Speech recognition is packaged on macOS and Windows only.");
    return;
  }
  const output = folder("whisper");
  await download(output);
  compile({
    name: "Speech recognition",
    source,
    target: "whisper-server",
    flags: ["-DWHISPER_BUILD_IS_DEV=OFF", "-DWHISPER_BUILD_TESTS=OFF"],
    builds,
    output,
  });
  if (platform === "win32") {
    // Ship the Vulkan loader beside the server, as scripts/llama.js does.
    // Without it, a PC with no Vulkan driver could not start the server
    // at all, even to fall back to the processor with --no-gpu.
    const candidates = [
      process.env.VULKAN_SDK &&
        path.join(process.env.VULKAN_SDK, "Bin", "vulkan-1.dll"),
      process.env.VULKAN_SDK &&
        path.join(process.env.VULKAN_SDK, "Runtime", "x64", "vulkan-1.dll"),
      process.env.SystemRoot &&
        path.join(process.env.SystemRoot, "System32", "vulkan-1.dll"),
      path.join(
        __dirname,
        "..",
        "node_modules",
        "electron",
        "dist",
        "vulkan-1.dll",
      ),
    ];
    const loader = candidates.find((file) => file && fs.existsSync(file));
    if (!loader)
      throw Error(
        "vulkan-1.dll not found in the Vulkan SDK or Electron, so it cannot ship with the speech server.",
      );
    fs.copyFileSync(loader, path.join(output, "vulkan-1.dll"));
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
