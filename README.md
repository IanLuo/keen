# Keen

Keen sharpens a fuzzy sentence into tighter jargon. You summon it, match what you already wrote, apply a swap from the keyboard, and put the line back where you were.

The hot path stays on the machine. Nothing is sent to a model.

## Develop

The toolchain lives in [`flake.nix`](flake.nix). Enter it with `nix develop` so Rust, Node, and the Tauri system libraries come from that shell instead of a global install.

```bash
git clone https://origin.cursor.com/git/ian-luo/tmp-d1d97abd9d22f6aa.git keen
cd keen
git checkout cursor/keen-v1-shell-331d
nix develop
npm install
npm test
```

`npm test` is the unit suite (selection-or-empty, the sample-pack match, Tab / Enter / trail, the focused underline, and ⌘Enter / Esc). `npm run test:loop` is the browser pass of the same loop; it needs Chrome (`CHROME_PATH` if it is not on `PATH`).

On a Mac, `nix develop` then:

```bash
npm run tauri dev
```

Building the `.app` still needs the Xcode Command Line Tools for Apple's linker. The flake supplies Rust, Node, and the system frameworks. macOS 11 or later.

```bash
npm run tauri build
```

The app and disk image land in `src-tauri/target/release/bundle/macos/`.

The window opens upper-center, about 600px wide, titled **Keen**. It is a normal app in the Dock, not a menu-bar item. The red close button hides it; the process keeps running so the hotkey still works. Quit from the Keen menu (⌘Q).

## Hotkey

Default summon is **⌘⇧K** (`Command+Shift+K`).

Change it by editing the config Keen writes on first launch:

`~/Library/Application Support/com.keen.app/keen.json`

```json
{
  "hotkey": "CommandOrControl+Shift+K",
  "alwaysOnTop": false,
  "userMoved": false,
  "x": null,
  "y": null
}
```

`hotkey` uses the [Tauri shortcut grammar](https://v2.tauri.app/plugin/global-shortcut/): `Command`, `Shift`, `Option`, `Alt`, `Control`, and a key such as `K`. `CommandOrControl` is ⌘ on Mac and Ctrl elsewhere. Quit and relaunch after saving.

One launch can override the file without editing it:

```bash
KEEN_HOTKEY='Command+Shift+J' npm run tauri dev
```

If the shortcut is already taken, Keen logs the failure and tries ⌘⇧K.

## Selection or empty

Summon reads the **selected text** in the app you were using (Accessibility: `AXSelectedText`). It does not read the clipboard.

- A selection is placed in the field and matched.
- No selection opens an **empty** field. Type, or press ⌘V if you want what is on the clipboard.
- ⌘↩ copies the sharpened line and returns you to the previous app. When the summon actually captured a selection, Keen also sends ⌘V so the selection is replaced. If that keystroke is blocked, the text is still on the clipboard.
- Esc returns you to the previous app without copying. The draft stays in memory if you open Keen from the Dock. The next hotkey starts again from the selection, or from an empty field.

macOS will ask for **Accessibility** (to read the selection and to send ⌘V) and may ask for **Automation** (to activate the previous app). Without those, summon still opens, just empty, and ⌘↩ still copies.

## Keyboard

| Key | What it does |
| --- | --- |
| ⌘⇧K | Summon. Steals focus. Selection, or empty. |
| Tab / ⇧Tab | Next / previous match. ⇧Tab from the first row returns to the field. |
| Enter | Replace the focused span (or the first match, if you are still in the field). |
| ⇧Enter | New line in the field. |
| ⌘↩ | Copy the sharpened text, hide, restore the previous app. |
| Esc | Hide without copying. |
| ⌘Z | Undo the last apply, if you have not typed since. |
| ⌘R | Refresh the pack when the field is empty. Mid-draft, it waits. |
| `?` | While a row is focused, show the key hint again. |
| ↑ / ↓ | Same as ⇧Tab / Tab once a row is focused. |

The hint line shows on the first summon, then fades. It is not a footer. There is no Paste button. ⌘V is a normal text-field paste.

**Always on Top** is off until you turn it on in the Keen menu (⌘⇧T). Keen never goes full screen, and it will not grow past half the screen or 640px wide. The first summon parks upper-center. If you drag it, the next summon uses that spot.

## Sample pack

The git pack is [`packs/sample.json`](packs/sample.json). Each card has `patterns`, `term`, `bad`, `good`, `visual`, and an optional `gloss`. Keen snapshots that file when a paste arrives (summon, or ⌘V). Typing does not reload it. Edit the file, and a refresh mark appears; the list updates on the next paste, or immediately with ⌘R while the field is empty.

`visual` is only a color tick on the row (`ink`, `amber`, `line`).

Try this line. It should show two matches, **decompose** then **few-shot**:

```
Please break it into steps and give examples.
```

Other phrases in the sample: “less vague”, “act as an expert”, “check your work”.

A running dev build reads that repo file. A bundled app reads the copy shipped in the app, then a cache under Application Support. `KEEN_PACK=/path/to/pack.json` points at a different file for one launch.

## Check the loop without a Mac window

Global hotkey, selection reading, and focus restore are Mac-only. Inside `nix develop`, `npm test` covers the decision logic. `npm run dev` serves the UI at `http://127.0.0.1:1420` (⌘Enter is Ctrl+Enter there). `npm run test:loop` drives that UI in Chrome: type the demo sentence, Tab, Enter, ⌘Enter.

## Out of this slice

Clipboard watching, a menu-bar host, an input-field plugin, a model on the key path, term browsing, and confirmations on apply are not part of V1.
