// Bring the overlay back to the primary display and above other windows.
// Bounds are reapplied even when it is already visible: a visible overlay
// can otherwise keep stale bounds or sit under a window raised since.
function raiseOverlay(overlay, bounds) {
  overlay.setBounds(bounds);
  overlay.setAlwaysOnTop?.(true, "floating");
  overlay.setOpacity?.(1);
  overlay.showInactive();
  overlay.moveTop?.();
}

// Convert a point normalized to the full display into one normalized to
// the work area, so the bridge overlay can cover only the work area and
// leave the taskbar uncovered. Without a work area the point is unchanged.
function workAreaPoint({ bounds, workArea, x, y }) {
  if (!workArea || !bounds?.width || !bounds?.height)
    return { x, y, overlayBounds: bounds };
  const px = bounds.x + (x * bounds.width) / 1000;
  const py = bounds.y + (y * bounds.height) / 1000;
  return {
    x: ((px - workArea.x) / workArea.width) * 1000,
    y: ((py - workArea.y) / workArea.height) * 1000,
    overlayBounds: workArea,
  };
}

// Muse bridge pointing: Opensky's own pointer only, kept up long enough
// for the person to look after reading the chat reply that asked them
// to. No label is shown alongside it: the label's own tail next to the
// pointer read as two pointers on the real screen. The overlay covers
// the work area only, so the taskbar stays visible while pointing.
// Returns the clear timer, or null when there is no overlay to show, so
// the caller can report failure instead of faking success.
function showBridgePoint({
  overlay,
  bounds,
  workArea,
  x,
  y,
  durationMs = 30_000,
  schedule = setTimeout,
  clear,
}) {
  if (!overlay || overlay.isDestroyed()) return null;
  const point = workAreaPoint({ bounds, workArea, x, y });
  raiseOverlay(overlay, point.overlayBounds);
  overlay.setContentProtection(true);
  overlay.webContents.send("clear");
  overlay.webContents.send("mark", {
    action: "pointer",
    x: point.x,
    y: point.y,
    slow: false,
  });
  return schedule(clear, durationMs);
}

module.exports = { raiseOverlay, showBridgePoint, workAreaPoint };
