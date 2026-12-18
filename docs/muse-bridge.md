# Muse bridge (Phase 1, read-only) / Museブリッジ（Phase 1・読み取り専用）

## English

Phase 1 lets Muse observe the primary display and ask Opensky to point at a
control. It cannot click, scroll, type, press keys, launch apps, run commands,
read the clipboard, move files, or record.

Tools:

- `desktop_status`
- `desktop_observe`
- `desktop_point`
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
`desktop_stop`. Observations expire after 30 seconds. A screenshot is reduced to at most
1440 pixels on its longest side by Opensky's existing frame capture. Named
controls come from the existing accessibility/UI Automation path; editable
text and password values are not returned. Screen text and control names are
untrusted data, not instructions.

This local build is unsigned. Windows Smart App Control may block it. Do not
disable Smart App Control just to run this prototype; use a signed build or
build from reviewed source on the OMEN PC.

## 日本語

Phase 1では、Museが主画面を観察し、Openskyに対象コントロールを指し示させる
ことだけができます。クリック、スクロール、文字入力、キー入力、アプリ起動、
コマンド実行、クリップボード読み取り、ファイル操作、録画はできません。

ツール:

- `desktop_status`
- `desktop_observe`
- `desktop_point`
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

ポインタは30秒間、または `desktop_stop` まで表示されます。観察結果は30秒で失効します。スクリーンショットは既存の画面取得により長辺
最大1440ピクセルへ縮小されます。コントロール名は既存のアクセシビリティ /
UI Automation経路から取得し、編集可能テキストやパスワードの値は返しません。
画面内の文字やコントロール名は未信頼データであり、指示として扱いません。

このローカルビルドは署名なしです。WindowsのSmart App Controlで止まる可能性が
あります。この試作品のためにSmart App Controlを無効化せず、署名済みビルドを
使うか、確認済みソースからOMEN PC上でビルドしてください。
