const test = require("node:test");
const assert = require("node:assert/strict");
const {
  McpBridge,
  TOOLS,
  hashToken,
  verifyToken,
} = require("../app/mcp-bridge");

const TOKEN = "test-token-not-a-real-secret";

async function setup(t, options = {}) {
  const calls = [];
  let now = 1_700_000_000_000;
  const bridge = new McpBridge({
    port: 0,
    version: "0.9.1-test",
    allowedHosts: ["omen.example.ts.net"],
    getTokenRecord: () => hashToken(TOKEN, "fixed-test-salt"),
    now: () => now,
    observationTtlMs: options.ttl ?? 30_000,
    actionsEnabled: () => options.actions === true,
    privilegedEnabled: () => options.privileged === true,
    screenLocked: () => options.locked === true,
    handlers: {
      async status() {
        calls.push(["status"]);
        return { front_app: "Notepad", busy: false };
      },
      async observe(args) {
        calls.push(["observe", args]);
        return {
          frontApp: "Notepad",
          windowHash: "window-hash",
          fingerprint: "fingerprint",
          controls: [
            {
              name: "Save",
              role: "button",
              center: { x: 500, y: 250 },
              bounds: { x: 450, y: 230, width: 100, height: 40 },
              enabled: true,
            },
          ],
          screenshot: args.includeScreenshot
            ? {
                mimeType: "image/jpeg",
                data: Buffer.from("fake-jpeg").toString("base64"),
                width: 1280,
                height: 720,
              }
            : null,
        };
      },
      async point(point) {
        calls.push(["point", point]);
      },
      async act(step) {
        calls.push(["act", step]);
      },
      async open(app) {
        calls.push(["open", app]);
      },
      async approvePrivileged(summary) {
        calls.push(["approve", summary]);
        return options.approve === true;
      },
      async shell(command, timeout) {
        calls.push(["shell", command, timeout]);
        return { exit_code: 0, stdout: "ok", stderr: "" };
      },
      async file(args) {
        calls.push(["file", args]);
        return { op: args.op, path: args.path };
      },
      async clipboard(args) {
        calls.push(["clipboard", args]);
        return args.op === "read"
          ? { op: "read", text: "secret-text" }
          : { op: "write", written: true };
      },
      async record(seconds) {
        calls.push(["record", seconds]);
        return { recorded: true, seconds, path: "C:\\Videos\\x.webm" };
      },
      async openPath(path, args) {
        calls.push(["openPath", path, args]);
        return { opened: true, path };
      },
      async stop() {
        calls.push(["stop"]);
      },
    },
  });
  await bridge.start();
  t.after(() => bridge.stop());
  const base = `http://127.0.0.1:${bridge.address().port}/mcp`;
  async function rpc(method, params, headers = {}) {
    const response = await fetch(base, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${TOKEN}`,
        ...headers,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    return { response, body: await response.json().catch(() => null) };
  }
  return {
    bridge,
    calls,
    rpc,
    advance(ms) {
      now += ms;
    },
  };
}

test("token records verify without storing the token", () => {
  const record = hashToken(TOKEN, "salt");
  assert.equal(verifyToken(TOKEN, record), true);
  assert.equal(verifyToken("wrong", record), false);
  assert.equal(JSON.stringify(record).includes(TOKEN), false);
});

test("tool list is exactly the bridge set", async (t) => {
  const { rpc } = await setup(t);
  const init = await rpc("initialize", { protocolVersion: "2025-06-18" });
  assert.equal(init.response.status, 200);
  assert.equal(init.body.result.protocolVersion, "2025-06-18");
  const list = await rpc("tools/list", {});
  assert.deepEqual(
    list.body.result.tools.map((tool) => tool.name),
    [
      "desktop_status",
      "desktop_observe",
      "desktop_point",
      "desktop_act",
      "desktop_open",
      "desktop_shell",
      "desktop_file",
      "desktop_clipboard",
      "desktop_record",
      "desktop_open_path",
      "desktop_stop",
    ],
  );
  assert.deepEqual(
    TOOLS.map((tool) => tool.name),
    list.body.result.tools.map((tool) => tool.name),
  );
});

test("authentication failure and rate limiting are enforced", async (t) => {
  const { rpc } = await setup(t);
  for (let i = 0; i < 5; i++) {
    const failed = await rpc(
      "tools/list",
      {},
      { Authorization: "Bearer wrong" },
    );
    assert.equal(failed.response.status, 401);
  }
  const locked = await rpc("tools/list", {});
  assert.equal(locked.response.status, 429);
});

test("status, observe, point by control, and stop work through MCP", async (t) => {
  const { rpc, calls } = await setup(t);
  const status = await rpc("tools/call", {
    name: "desktop_status",
    arguments: {},
  });
  assert.equal(status.body.result.structuredContent.read_only, true);
  assert.equal(status.body.result.structuredContent.actions_enabled, false);
  assert.equal(status.body.result.structuredContent.front_app, "Notepad");

  const observed = await rpc("tools/call", {
    name: "desktop_observe",
    arguments: { include_screenshot: true, include_controls: true },
  });
  const data = observed.body.result.structuredContent;
  assert.match(data.observation_id, /^obs_/);
  assert.equal(data.controls.length, 1);
  assert.equal(data.controls[0].name, "Save");
  assert.equal(observed.body.result.content[1].type, "image");

  const pointed = await rpc("tools/call", {
    name: "desktop_point",
    arguments: {
      observation_id: data.observation_id,
      control_id: data.controls[0].control_id,
    },
  });
  assert.equal(pointed.body.result.structuredContent.clicked, false);
  assert.deepEqual(calls.at(-1), [
    "point",
    { x: 500, y: 250, name: "Save", role: "button" },
  ]);

  const stopped = await rpc("tools/call", {
    name: "desktop_stop",
    arguments: {},
  });
  assert.equal(stopped.body.result.structuredContent.stopped, true);
  assert.deepEqual(calls.at(-1), ["stop"]);
});

test("unknown and mutating tools are rejected", async (t) => {
  const { rpc, calls } = await setup(t);
  for (const name of ["desktop_click", "shell", "open_app", "read_clipboard"]) {
    const result = await rpc("tools/call", { name, arguments: {} });
    assert.equal(result.body.result.isError, true);
    assert.match(result.body.result.content[0].text, /Unknown tool/);
  }
  assert.deepEqual(calls, []);
});

test("expired observations cannot be pointed at", async (t) => {
  const { rpc, advance } = await setup(t, { ttl: 1000 });
  const observed = await rpc("tools/call", {
    name: "desktop_observe",
    arguments: { include_screenshot: false },
  });
  const data = observed.body.result.structuredContent;
  advance(1001);
  const pointed = await rpc("tools/call", {
    name: "desktop_point",
    arguments: {
      observation_id: data.observation_id,
      control_id: data.controls[0].control_id,
    },
  });
  assert.equal(pointed.body.result.isError, true);
  assert.match(pointed.body.result.content[0].text, /expired/);
});

test("coordinate pointing validates bounds and exclusive forms", async (t) => {
  const { rpc } = await setup(t);
  const ok = await rpc("tools/call", {
    name: "desktop_point",
    arguments: { x: 10, y: 20 },
  });
  assert.equal(ok.body.result.structuredContent.pointed, true);
  const bad = await rpc("tools/call", {
    name: "desktop_point",
    arguments: { x: 1001, y: 20 },
  });
  assert.equal(bad.body.result.isError, true);
  const both = await rpc("tools/call", {
    name: "desktop_point",
    arguments: { observation_id: "obs_x", control_id: "ctrl_x", x: 1, y: 2 },
  });
  assert.equal(both.body.result.isError, true);
});

async function observe(rpc) {
  const observed = await rpc("tools/call", {
    name: "desktop_observe",
    arguments: { include_screenshot: false },
  });
  return observed.body.result.structuredContent;
}

test("actions are refused while the settings switch is off", async (t) => {
  const { rpc, calls } = await setup(t);
  const data = await observe(rpc);
  const result = await rpc("tools/call", {
    name: "desktop_act",
    arguments: {
      action: "click",
      observation_id: data.observation_id,
      control_id: data.controls[0].control_id,
    },
  });
  assert.equal(result.body.result.isError, true);
  assert.match(
    result.body.result.content[0].text,
    /Allow Muse to click and type/,
  );
  assert.equal(
    calls.some(([name]) => name === "act"),
    false,
  );
});

test("click, type, key and scroll run when actions are enabled", async (t) => {
  const { rpc, calls } = await setup(t, { actions: true });
  const status = await rpc("tools/call", {
    name: "desktop_status",
    arguments: {},
  });
  assert.equal(status.body.result.structuredContent.actions_enabled, true);
  assert.equal(status.body.result.structuredContent.read_only, false);

  let data = await observe(rpc);
  const clicked = await rpc("tools/call", {
    name: "desktop_act",
    arguments: {
      action: "click",
      observation_id: data.observation_id,
      control_id: data.controls[0].control_id,
    },
  });
  assert.equal(clicked.body.result.structuredContent.acted, true);
  assert.deepEqual(calls.at(-1), ["act", { action: "click", x: 500, y: 250 }]);

  // The observation was consumed by the click.
  const reused = await rpc("tools/call", {
    name: "desktop_act",
    arguments: {
      action: "click",
      observation_id: data.observation_id,
      x: 1,
      y: 2,
    },
  });
  assert.equal(reused.body.result.isError, true);
  assert.match(reused.body.result.content[0].text, /expired/);

  data = await observe(rpc);
  const typed = await rpc("tools/call", {
    name: "desktop_act",
    arguments: {
      action: "type",
      observation_id: data.observation_id,
      text: "hello",
    },
  });
  assert.equal(typed.body.result.structuredContent.text_length, 5);
  assert.deepEqual(calls.at(-1), ["act", { action: "type", text: "hello" }]);

  data = await observe(rpc);
  const pressed = await rpc("tools/call", {
    name: "desktop_act",
    arguments: {
      action: "key",
      observation_id: data.observation_id,
      key: "ctrl+s",
    },
  });
  assert.equal(pressed.body.result.structuredContent.key, "ctrl+s");
  assert.deepEqual(calls.at(-1), ["act", { action: "press", text: "ctrl+s" }]);

  data = await observe(rpc);
  const scrolled = await rpc("tools/call", {
    name: "desktop_act",
    arguments: {
      action: "double_click",
      observation_id: data.observation_id,
      x: 100,
      y: 200,
    },
  });
  assert.equal(scrolled.body.result.structuredContent.action, "double_click");
  assert.deepEqual(calls.at(-1), [
    "act",
    { action: "double_click", x: 100, y: 200 },
  ]);

  data = await observe(rpc);
  const wheel = await rpc("tools/call", {
    name: "desktop_act",
    arguments: {
      action: "scroll",
      observation_id: data.observation_id,
      x: 500,
      y: 500,
      dy: 600,
    },
  });
  assert.equal(wheel.body.result.structuredContent.dy, 600);
  assert.deepEqual(calls.at(-1), [
    "act",
    { action: "scroll", x: 500, y: 500, dy: 600 },
  ]);

  const after = await rpc("tools/call", {
    name: "desktop_status",
    arguments: {},
  });
  assert.equal(
    after.body.result.structuredContent.last_action.action,
    "scroll",
  );
});

test("stale observations, bad arguments and a locked screen are refused", async (t) => {
  const { rpc, calls, advance } = await setup(t, { actions: true, ttl: 1000 });
  const data = await observe(rpc);
  advance(1001);
  const stale = await rpc("tools/call", {
    name: "desktop_act",
    arguments: {
      action: "click",
      observation_id: data.observation_id,
      x: 1,
      y: 2,
    },
  });
  assert.equal(stale.body.result.isError, true);
  assert.match(stale.body.result.content[0].text, /expired/);

  const fresh = await observe(rpc);
  for (const args of [
    { action: "click", observation_id: fresh.observation_id, x: 1001, y: 2 },
    { action: "type", observation_id: fresh.observation_id },
    {
      action: "key",
      observation_id: fresh.observation_id,
      x: 1,
      y: 2,
      key: "enter",
    },
    {
      action: "scroll",
      observation_id: fresh.observation_id,
      x: 1,
      y: 2,
      dy: 0,
    },
    { action: "open", observation_id: fresh.observation_id },
    { action: "click", x: 1, y: 2 },
  ]) {
    const result = await rpc("tools/call", {
      name: "desktop_act",
      arguments: args,
    });
    assert.equal(result.body.result.isError, true, JSON.stringify(args));
  }
  assert.equal(
    calls.some(([name]) => name === "act"),
    false,
  );

  const locked = await setup(t, { actions: true, locked: true });
  const lockedData = await observe(locked.rpc);
  const refused = await locked.rpc("tools/call", {
    name: "desktop_act",
    arguments: {
      action: "click",
      observation_id: lockedData.observation_id,
      x: 1,
      y: 2,
    },
  });
  assert.equal(refused.body.result.isError, true);
  assert.match(refused.body.result.content[0].text, /locked/);
});

test("desktop_open launches only allowlisted apps when actions are on", async (t) => {
  const { rpc, calls } = await setup(t, { actions: true });
  const ok = await rpc("tools/call", {
    name: "desktop_open",
    arguments: { app: "excel" },
  });
  assert.equal(ok.body.result.isError, false);
  assert.equal(ok.body.result.structuredContent.opened, true);
  assert.equal(ok.body.result.structuredContent.app, "excel");
  assert.deepEqual(calls.at(-1), ["open", "excel"]);
  for (const args of [
    { app: "C:\\Windows\\System32\\cmd.exe" },
    { app: "excel", args: ["/x"] },
    { app: "notepad" },
    {},
  ]) {
    const bad = await rpc("tools/call", {
      name: "desktop_open",
      arguments: args,
    });
    assert.equal(bad.body.result.isError, true, JSON.stringify(args));
  }
  assert.equal(calls.filter(([name]) => name === "open").length, 1);
  const status = await rpc("tools/call", {
    name: "desktop_status",
    arguments: {},
  });
  assert.equal(status.body.result.structuredContent.last_action.action, "open");
  assert.equal(status.body.result.structuredContent.last_action.app, "excel");
});

test("desktop_open is refused while the switch is off or screen locked", async (t) => {
  for (const options of [{}, { actions: true, locked: true }]) {
    const { rpc, calls } = await setup(t, options);
    const res = await rpc("tools/call", {
      name: "desktop_open",
      arguments: { app: "excel" },
    });
    assert.equal(res.body.result.isError, true);
    assert.equal(
      calls.some(([name]) => name === "open"),
      false,
    );
  }
});

test("privileged tools ask on the PC when the switch is off", async (t) => {
  const denied = await setup(t, { approve: false });
  const res = await denied.rpc("tools/call", {
    name: "desktop_shell",
    arguments: { command: "echo hi" },
  });
  assert.equal(res.body.result.isError, true);
  assert.match(denied.calls.at(-1)[1], /echo hi/);
  assert.equal(
    denied.calls.some(([n]) => n === "shell"),
    false,
  );

  const approved = await setup(t, { approve: true });
  const ok = await approved.rpc("tools/call", {
    name: "desktop_shell",
    arguments: { command: "echo hi", timeout_seconds: 5 },
  });
  assert.equal(ok.body.result.isError, false);
  assert.deepEqual(approved.calls.at(-1), ["shell", "echo hi", 5]);
});

test("privileged tools run without asking when the switch is on", async (t) => {
  const { rpc, calls } = await setup(t, { privileged: true });
  for (const [name, args] of [
    ["desktop_file", { op: "write", path: "C:\\tmp\\a.txt", content: "hello" }],
    ["desktop_clipboard", { op: "read" }],
    ["desktop_record", { seconds: 3 }],
    ["desktop_open_path", { path: "C:\\Tools\\x.exe", args: ["-q"] }],
  ]) {
    const res = await rpc("tools/call", { name, arguments: args });
    assert.equal(res.body.result.isError, false, name);
  }
  assert.equal(
    calls.some(([n]) => n === "approve"),
    false,
  );
  const status = await rpc("tools/call", {
    name: "desktop_status",
    arguments: {},
  });
  assert.equal(status.body.result.structuredContent.privileged_enabled, true);
  // Audit log keeps paths/commands, never file or clipboard content.
  const log = JSON.stringify(status.body.result.structuredContent.last_action);
  assert.equal(log.includes("hello"), false);
  assert.equal(log.includes("secret-text"), false);
});

test("privileged tools are refused while the screen is locked", async (t) => {
  const { rpc, calls } = await setup(t, { privileged: true, locked: true });
  const res = await rpc("tools/call", {
    name: "desktop_shell",
    arguments: { command: "echo hi" },
  });
  assert.equal(res.body.result.isError, true);
  assert.equal(
    calls.some(([n]) => n === "shell"),
    false,
  );
});
