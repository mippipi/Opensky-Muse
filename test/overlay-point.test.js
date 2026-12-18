const test = require("node:test");
const assert = require("node:assert/strict");
const { raiseOverlay, showBridgePoint } = require("../app/overlay-point");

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
