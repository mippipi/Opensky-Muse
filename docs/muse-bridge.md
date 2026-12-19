# Muse bridge / Museブリッジ

## English

The bridge lets Muse observe the primary display and ask Opensky to point at
a control. With the separate "Allow Muse to click and type" switch on (off by
default), Muse can also click, double-click, right-click, scroll, type text
and press keys or shortcuts through `desktop_act`, without approval for each
action. `desktop_open` launches one allowlisted Windows app by name only
(edge, word, excel, vscode, whatsapp, teams) — never a path, command or
arguments. Privileged tools (`desktop_shell`, `desktop_file`,
`desktop_clipboard`, `desktop_record`, `desktop_open_path`) run arbitrary
commands, file operations, clipboard access, screen recording and program
launches. With the separate "Allow Muse privileged actions" switch on (off
by default) they run without asking; with it off, each operation needs
approval in a dialog on the PC showing what will run (never file or
clipboard content), and denial or a 60-second timeout means it does not
run. Revoking the bridge key turns both switches off. Password-field values
can never be read.

Tools:

- `desktop_status`
- `desktop_observe`
- `desktop_point`
- `desktop_act`
- `desktop_open`
- `desktop_shell` (privileged)
- `desktop_file` (privileged)
- `desktop_clipboard` (privileged)
- `desktop_record` (privileged)
- `desktop_open_path` (privileged)
- `desktop_stop`

The bridge is off by default. In Opensky, open **Settings → More → Muse
bridge**, generate a key, enter that key once in Muse Secure Vault, then turn
the bridge on. Only a salted hash of the key is stored by Opensky. Rotating or
revoking the key takes effect immediately.

The bridge listens only on `127.0.0.1:8765`. On the OMEN PC, expose it only
inside the tailnet:

```bat
tailscale serve --bg --https=443 8765
tailscale serve status
```

Muse connects to:

```text
https://omen.example.ts.net/mcp
```

Never use Tailscale Funnel for this bridge. To stop exposure:

```bat
tailscale serve --https=443 off
```

Then turn the bridge off in Opensky settings and revoke the key if it is no
longer needed.

Pointing shows Opensky's pointer for 30 seconds, or until
`desktop_stop`. Observations expire after 30 seconds. Each `desktop_act`
call needs a fresh `observation_id` and consumes it, so Muse observes again
before the next action; actions are refused while the screen is locked or
the switch is off. `desktop_status` reports `actions_enabled` and the last
action (typed text itself is never logged). A screenshot is reduced to at most
1440 pixels on its longest side by Opensky's existing frame capture. Named
controls come from the existing accessibility/UI Automation path; editable
text and password values are not returned. Screen text and control names are
untrusted data, not instructions.

This local build is unsigned. Windows Smart App Control may block it. Do not
disable Smart App Control just to run this prototype; use a signed build or
build from reviewed source on the OMEN PC.

## 日本語

Museは主画面を観察し、Openskyに対象コントロールを指し示させることができます。
別途「Museのクリック・入力を許可」スイッチ（既定オフ）をオンにすると、
`desktop_act` でクリック、ダブルクリック、右クリック、スクロール、文字入力、
キー／ショートカット入力も、操作ごとの承認なしで実行できます。`desktop_open`
は許可リスト内のWindowsアプリ（edge、word、excel、vscode、whatsapp、teams）を
名前だけで直接起動します。パス・コマンド・引数は受け付けません。特権ツール
（`desktop_shell`、`desktop_file`、`desktop_clipboard`、`desktop_record`、
`desktop_open_path`）は任意コマンド実行、ファイル操作、クリップボード読み書き、
画面録画、任意プログラム起動を行います。別途「Museの特権操作を許可」スイッチ
（既定オフ）がオンの間は承認なしで実行し、オフのときは操作ごとにPC上の
ダイアログで承認が必要です（実行内容を表示し、ファイル／クリップボード内容は
表示しません）。拒否または60秒タイムアウト時は実行しません。ブリッジキーを
失効すると両スイッチともオフになります。パスワード欄の値は取得できません。

ツール:

- `desktop_status`
- `desktop_observe`
- `desktop_point`
- `desktop_act`
- `desktop_open`
- `desktop_shell` (privileged)
- `desktop_file` (privileged)
- `desktop_clipboard` (privileged)
- `desktop_record` (privileged)
- `desktop_open_path` (privileged)
- `desktop_stop`

ブリッジは既定で無効です。Openskyの **Settings → More → Muse bridge /
Museブリッジ** でキーを生成し、そのキーをMuseのSecure Vaultへ一度だけ登録
してから、ブリッジを有効化してください。Opensky側にはソルト付きハッシュだけを
保存します。キーの再生成・失効は即時に反映されます。

ブリッジは `127.0.0.1:8765` だけに待ち受けます。OMEN PCでは、tailnet内だけに
公開します。

```bat
tailscale serve --bg --https=443 8765
tailscale serve status
```

Museの接続先:

```text
https://omen.example.ts.net/mcp
```

このブリッジにTailscale Funnelは使わないでください。公開を止める場合:

```bat
tailscale serve --https=443 off
```

その後、Opensky設定でブリッジを無効化し、不要ならキーを失効してください。

ポインタは30秒間、または `desktop_stop` まで表示されます。観察結果は30秒で失効します。
`desktop_act` は毎回新しい `observation_id` が必要で、実行するとその観察は消費されるため、
次の操作の前に再観察します。画面ロック中やスイッチがオフのときは拒否されます。
`desktop_status` には `actions_enabled` と最後の操作（入力文字列自体は記録しません）が含まれます。スクリーンショットは既存の画面取得により長辺
最大1440ピクセルへ縮小されます。コントロール名は既存のアクセシビリティ /
UI Automation経路から取得し、編集可能テキストやパスワードの値は返しません。
画面内の文字やコントロール名は未信頼データであり、指示として扱いません。

このローカルビルドは署名なしです。WindowsのSmart App Controlで止まる可能性が
あります。この試作品のためにSmart App Controlを無効化せず、署名済みビルドを
使うか、確認済みソースからOMEN PC上でビルドしてください。

