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

const usable = (rect) =>
  rect &&
  [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) &&
  rect.width > 0 &&
  rect.height > 0;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

// Convert a point normalized to the full display into one normalized to
// the work area, so the overlay can cover only the work area and leave
// the taskbar (or dock) uncovered. A target on the taskbar itself cannot
// be drawn without covering it, so its marker rests at the nearest work
// area edge instead; the actual click coordinates are unaffected.
// Without a work area the point is unchanged.
function workAreaPoint({ bounds, workArea, x, y }) {
  if (!usable(bounds) || !usable(workArea))
    return { x, y, overlayBounds: bounds };
  const px = bounds.x + (x * bounds.width) / 1000;
  const py = bounds.y + (y * bounds.height) / 1000;
  return {
    x: clamp(((px - workArea.x) / workArea.width) * 1000, 0, 1000),
    y: clamp(((py - workArea.y) / workArea.height) * 1000, 0, 1000),
    overlayBounds: workArea,
  };
}

// The same conversion for every mark Opensky itself draws: pointer,
// label, box and line coordinates are normalized to the full display,
// while number badges arrive as logical pixels from its top-left corner.
// Sizes scale with the work area; positions follow workAreaPoint, so a
// mark aimed at the taskbar rests at the work area edge rather than
// covering the taskbar to reach it.
function overlayMark(mark, { bounds, workArea } = {}) {
  if (!usable(bounds) || !usable(workArea))
    return { mark, overlayBounds: bounds };
  if (mark.action === "numbers") {
    const dx = bounds.x - workArea.x;
    const dy = bounds.y - workArea.y;
    return {
      overlayBounds: workArea,
      mark: {
        ...mark,
        points: mark.points.map(({ x, y }) => ({
          x: clamp(x + dx, 0, workArea.width),
          y: clamp(y + dy, 0, workArea.height),
        })),
      },
    };
  }
  if (!Number.isFinite(mark.x) || !Number.isFinite(mark.y))
    return { mark, overlayBounds: workArea };
  const point = workAreaPoint({ bounds, workArea, x: mark.x, y: mark.y });
  const next = { ...mark, x: point.x, y: point.y };
  if (Number.isFinite(mark.w))
    next.w = (mark.w * bounds.width) / workArea.width;
  if (Number.isFinite(mark.h))
    next.h = (mark.h * bounds.height) / workArea.height;
  return { mark: next, overlayBounds: workArea };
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

module.exports = { overlayMark, raiseOverlay, showBridgePoint, workAreaPoint };
