const test = require("node:test");
const assert = require("node:assert/strict");
const {
  overlayMark,
  raiseOverlay,
  showBridgePoint,
} = require("../app/overlay-point");

function fakeOverlay() {
  const calls = [];
  return {
    calls,
    isDestroyed: () => false,
    setBounds: (bounds) => calls.push(["setBounds", bounds]),
    setAlwaysOnTop: (...args) => calls.push(["setAlwaysOnTop", ...args]),
    setOpacity: (value) => calls.push(["setOpacity", value]),
    setContentProtection: (value) =>
      calls.push(["setContentProtection", value]),
    showInactive: () => calls.push(["showInactive"]),
    moveTop: () => calls.push(["moveTop"]),
    webContents: {
      send: (...args) => calls.push(["send", ...args]),
    },
  };
}

test("raising the overlay reapplies bounds, topmost state and opacity", () => {
  const overlay = fakeOverlay();
  const bounds = { x: 0, y: 0, width: 1920, height: 1080 };
  raiseOverlay(overlay, bounds);
  assert.deepEqual(overlay.calls, [
    ["setBounds", bounds],
    ["setAlwaysOnTop", true, "floating"],
    ["setOpacity", 1],
    ["showInactive"],
    ["moveTop"],
  ]);
});

test("bridge pointing shows the pointer only, no label, for 30 seconds", () => {
  const overlay = fakeOverlay();
  const bounds = { x: 0, y: 0, width: 1920, height: 1080 };
  let scheduled;
  let cleared = false;
  const timer = showBridgePoint({
    overlay,
    bounds,
    x: 380,
    y: 748,
    schedule: (fn, ms) => {
      scheduled = { fn, ms };
      return "timer";
    },
    clear: () => {
      cleared = true;
    },
  });
  assert.equal(timer, "timer");
  assert.equal(scheduled.ms, 30_000);
  assert.deepEqual(overlay.calls.slice(5), [
    ["setContentProtection", true],
    ["send", "clear"],
    ["send", "mark", { action: "pointer", x: 380, y: 748, slow: false }],
  ]);
  assert.equal(
    overlay.calls.some((call) => call[2]?.action === "label"),
    false,
  );
  scheduled.fn();
  assert.equal(cleared, true);
});

test("bridge pointing reports an unavailable overlay instead of faking success", () => {
  assert.equal(
    showBridgePoint({
      overlay: { isDestroyed: () => true },
      bounds: {},
      x: 1,
      y: 2,
      clear: () => {},
    }),
    null,
  );
  assert.equal(
    showBridgePoint({ overlay: null, bounds: {}, x: 1, y: 2, clear: () => {} }),
    null,
  );
});

test("bridge pointing covers the work area so the taskbar stays visible", () => {
  const overlay = fakeOverlay();
  const bounds = { x: 0, y: 0, width: 1920, height: 1080 };
  const workArea = { x: 0, y: 0, width: 1920, height: 1032 };
  showBridgePoint({
    overlay,
    bounds,
    workArea,
    x: 305,
    y: 754,
    schedule: () => "timer",
    clear: () => {},
  });
  assert.deepEqual(overlay.calls[0], ["setBounds", workArea]);
  const pointer = overlay.calls.find(
    (call) => call[0] === "send" && call[2]?.action === "pointer",
  )[2];
  assert.equal(pointer.x, 305);
  assert.ok(Math.abs(pointer.y - (754 * 1080) / 1032) < 1e-9);
});

test("bridge actions clear the bar status and overlay when they end", () => {
  const main = require("node:fs").readFileSync(
    require("node:path").join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  // execute() sets "Clicking" via status(doing(s)); bridge actions skip
  // finish(), so act/stop must clear it themselves or it sticks.
  assert.match(main, /function clearBridgeUi\(\) \{\n  clearOverlay\(\);/);
  assert.match(main, /doingNow = "";\n    ui\("busy", false\);/);
  assert.match(
    main,
    /await act\(\[step\], true, true\);\n        \} finally \{\n          clearBridgeUi\(\);/,
  );
  assert.match(main, /async stop\(\) \{\n        clearBridgeUi\(\);/);
});

test("bridge actions never raise the full-bounds own-pointer overlay", () => {
  const main = require("node:fs").readFileSync(
    require("node:path").join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  // Bridge clicks never raise the own-pointer overlay at all.
  assert.match(
    main,
    /ownPointer && !bridge && s\.x != null && \(a === "move" \|\| pointerInput\)/,
  );
});

test("own marks are confined to the work area with converted coordinates", () => {
  const bounds = { x: 0, y: 0, width: 1920, height: 1080 };
  const workArea = { x: 0, y: 0, width: 1920, height: 1032 };
  const label = overlayMark(
    { action: "label", text: "Save", x: 500, y: 500 },
    { bounds, workArea },
  );
  assert.deepEqual(label.overlayBounds, workArea);
  assert.equal(label.mark.x, 500);
  assert.ok(Math.abs(label.mark.y - (500 * 1080) / 1032) < 1e-9);
  const box = overlayMark(
    { action: "box", x: 100, y: 100, w: 200, h: 100 },
    { bounds, workArea },
  );
  assert.equal(box.mark.w, 200);
  assert.ok(Math.abs(box.mark.h - (100 * 1080) / 1032) < 1e-9);
});

test("a mark aimed at the taskbar rests at the work area edge", () => {
  const bounds = { x: 0, y: 0, width: 1920, height: 1080 };
  const workArea = { x: 0, y: 0, width: 1920, height: 1032 };
  // y=985 is on the taskbar (below the 1032px work area of a 1080px screen).
  const pointer = overlayMark(
    { action: "pointer", x: 252, y: 985 },
    { bounds, workArea },
  );
  assert.deepEqual(pointer.overlayBounds, workArea);
  assert.equal(pointer.mark.y, 1000);
  const numbers = overlayMark(
    { action: "numbers", points: [{ x: 100, y: 1050 }] },
    { bounds, workArea },
  );
  assert.deepEqual(numbers.mark.points, [{ x: 100, y: 1032 }]);
});

test("main raises the overlay over the work area, never full bounds", () => {
  const main = require("node:fs").readFileSync(
    require("node:path").join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  assert.doesNotMatch(main, /raiseOverlay\(overlay, shared\(\)\.bounds\)/);
  assert.match(main, /overlayMark\(s, shared\(\)\)/);
  assert.match(main, /\.\.\.primary\(\)\.workArea/);
});
