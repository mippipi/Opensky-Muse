// Build the server for the private model that runs on this computer. People
// download the model itself when they choose it, so it isn't in the installer.
const fs = require("node:fs");
const path = require("node:path");
const { compile, folder, os, platform } = require("./native-build");
const { program } = require("../app/on-device");

const source = {
  url: "https://github.com/ggml-org/llama.cpp",
  // v1.2.0
  commit: "7b923e60af99239b876f33c192b736623ab573cf",
};
const off = [
  "LLAMA_BUILD_IS_DEV",
  "LLAMA_BUILD_TESTS",
  "LLAMA_BUILD_EXAMPLES",
  "LLAMA_BUILD_APP",
  "LLAMA_BUILD_UI",
  "LLAMA_USE_PREBUILT_UI",
  "LLAMA_TOOLS_INSTALL",
  // It only ever talks to Opensky, and never downloads or starts anything.
  "LLAMA_OPENSSL",
  "LLAMA_SUBPROCESS",
];
if (!os) console.log("The local model runs on macOS and Windows only.");
else
  try {
    compile({
      name: "The local model server",
      source,
      target: "llama-server",
      flags: [
        ...off.map((name) => "-D" + name + "=OFF"),
        "-DLLAMA_BUILD_TOOLS=ON",
        "-DLLAMA_BUILD_SERVER=ON",
        // Windows gets Vulkan so the model can use the graphics card;
        // macOS already builds Metal in native-build.js. Building needs
        // the Vulkan SDK (headers, glslc) on Windows.
        ...(platform === "win32" ? ["-DGGML_AVX2=ON", "-DGGML_VULKAN=ON"] : []),
      ],
      builds: { [program(platform)]: [] },
      output: folder("llama"),
    });
    if (platform === "win32") {
      // Ship the Vulkan loader beside the server. Without it, a PC with
      // no Vulkan driver could not start the server at all, even to fall
      // back to the processor.
      // The SDK does not put the loader DLL in Bin; Electron ships the
      // same standard loader, so take that copy.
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
          "vulkan-1.dll not found in the Vulkan SDK or Electron, so it cannot ship with the model server.",
        );
      fs.copyFileSync(loader, path.join(folder("llama"), "vulkan-1.dll"));
    }
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
