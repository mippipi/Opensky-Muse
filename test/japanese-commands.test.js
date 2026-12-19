const test = require("node:test");
const assert = require("node:assert/strict");
const { local, validate } = require("../app/commands");
const { pointTarget } = require("../app/controls/map");

test("Japanese direct commands open allowlisted apps", () => {
  assert.deepEqual(local("エクセルを起動して", "ja", "win32"), {
    action: "open",
    text: "excel",
  });
  assert.equal(local("Excelを開いて", "ja", "win32").text, "excel");
  assert.equal(local("ワードを起動して", "ja", "win32").text, "word");
  assert.equal(local("エッジを開いて", "ja", "win32").text, "edge");
  assert.equal(local("VS Codeを起動して", "ja", "win32").text, "vscode");
  assert.equal(local("電卓を開いて", "ja", "win32").text, "calculator");
  assert.equal(local("メモ帳を起動して", "ja", "win32").text, "notepad");
  assert.equal(local("クロームを開いて", "ja", "win32").text, "chrome");
  // Windows-only apps do not resolve elsewhere.
  assert.equal(local("エクセルを起動して", "ja", "darwin"), undefined);
});

test("Japanese click, scroll, key and type commands", () => {
  assert.deepEqual(local("クリックして", "ja"), { action: "click" });
  assert.deepEqual(local("右クリックして", "ja"), { action: "right_click" });
  assert.deepEqual(local("ダブルクリックして", "ja"), {
    action: "double_click",
  });
  assert.equal(local("下にスクロールして", "ja").dy, 600);
  assert.equal(local("少し上にスクロールして", "ja").dy, -200);
  assert.deepEqual(local("エンターキーを押して", "ja"), {
    action: "press",
    text: "enter",
  });
  assert.deepEqual(local("上矢印キーを押して", "ja"), {
    action: "press",
    text: "up",
  });
  assert.deepEqual(local("こんにちはと入力して", "ja"), {
    action: "type",
    text: "こんにちは",
  });
  assert.deepEqual(local("「テスト」と入力して", "ja"), {
    action: "type",
    text: "テスト",
  });
  validate([local("電卓を開いて", "ja", "win32")]);
});

test("ordinary Japanese sentences are not direct commands", () => {
  assert.equal(local("エクセルを起動して表を作って", "ja", "win32"), undefined);
  assert.equal(local("今日はいい天気ですね", "ja"), undefined);
  assert.equal(local("エクセルを起動して", "en", "win32"), undefined);
});

test("Japanese pointing becomes a point target", () => {
  assert.deepEqual(pointTarget("＝ボタンを指して", "ja", 160), {
    label: "equals button",
  });
  assert.deepEqual(pointTarget("保存ボタンを指して", "ja", 160), {
    label: "save button",
  });
  assert.equal(pointTarget("保存して、閉じて", "ja", 160), undefined);
});

test("misheard Japanese command words are corrected before matching", () => {
  // Reported: 「イコールをポインタで指差しして」 heard as
  // 「ピコールをポイントで指させてください」.
  assert.deepEqual(
    pointTarget("ピコールをポイントで指させてください", "ja", 160),
    { label: "equals button" },
  );
  assert.deepEqual(pointTarget("イコールをポインタで指差しして", "ja", 160), {
    label: "equals button",
  });
  assert.deepEqual(local("エクセルを機動して", "ja", "win32"), {
    action: "open",
    text: "excel",
  });
  assert.deepEqual(local("クリクして", "ja"), { action: "click" });
  // Ordinary sentences stay untouched and reach the model.
  assert.equal(local("ピコールの話をして", "ja", "win32"), undefined);
  assert.equal(pointTarget("保存して、閉じて", "ja", 160), undefined);
});

test("expanded fixed phrases skip the model, compounds do not", () => {
  assert.deepEqual(local("保存して", "ja", "win32"), {
    action: "press",
    text: "primary+s",
  });
  assert.deepEqual(local("コピーして", "ja"), {
    action: "press",
    text: "primary+c",
  });
  assert.deepEqual(local("貼り付けて", "ja"), {
    action: "press",
    text: "primary+v",
  });
  assert.deepEqual(local("ウィンドウを閉じて", "ja", "win32"), {
    action: "press",
    text: "alt+f4",
  });
  assert.equal(local("ウィンドウを閉じて", "ja", "darwin"), undefined);
  assert.deepEqual(local("パワーポイントを起動して", "ja", "win32"), {
    action: "open",
    text: "powerpoint",
  });
  assert.deepEqual(local("save", "en", "win32"), {
    action: "press",
    text: "primary+s",
  });
  assert.deepEqual(local("close window", "en", "win32"), {
    action: "press",
    text: "alt+f4",
  });
  assert.equal(local("保存して閉じて", "ja", "win32"), undefined);
  assert.equal(local("save and close", "en", "win32"), undefined);
  assert.deepEqual(pointTarget("保存ボタンを指して", "ja", 160), {
    label: "save button",
  });
  assert.deepEqual(pointTarget("閉じるを指して", "ja", 160), {
    label: "close",
  });
});
