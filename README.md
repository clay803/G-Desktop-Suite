# G Desktop Suite

Google Drive, Docs, Sheets and Slides as a Windows desktop app, separate from your browser.

A maintained fork of [alexkim205/G-Desktop-Suite](https://github.com/alexkim205/G-Desktop-Suite) (unmaintained since 2021), rebuilt on a current Electron for Windows.

_Not affiliated with Google._

## Features

- **Separate accounts, like browser profiles.** Each Google account gets its own isolated sign-in and its own windows. The window icon and taskbar button carry the account's profile picture, so you can tell them apart.
- **Open Drive files in the app.** Double-click a Google Doc, Sheet or Slides file in a Google Drive for Desktop folder and it opens in the app, under the matching account. Other links keep opening in your normal browser.
- **Memory saver.** A window that has been minimized or covered for 30 minutes is put to sleep and reloads when you click it. Windows you can see, calls, and pages with unsaved changes are never put to sleep.
- **Memory usage view** (Window > Memory usage), comparable to your browser's Task Manager.
- Chrome-style title bar in Google's colors (follows the app's light/dark theme), with the menu behind the ☰ button or Alt.
- App-wide zoom, remembered between runs.
- Optional dark mode (View > Theme).

## Limitations

- **Personal @gmail.com accounts can't sign in.** Google blocks sign-in from embedded browsers for consumer accounts. Google Workspace (company or school) accounts work. Gmail-account links are sent to your normal browser.
- Windows only (10 and 11).
- Not code-signed: Windows SmartScreen shows a warning on first install ("More info" > "Run anyway").

## Install

1. Download the installer from [Releases](https://github.com/clay803/G-Desktop-Suite/releases) and run it:
   - `G-Desktop-Suite-<version>-x64.exe` for most PCs (Intel or AMD).
   - `G-Desktop-Suite-<version>-arm64.exe` for ARM PCs (e.g. Snapdragon).

   Not sure? Settings > System > About > "System type".
2. To open Drive files and Google links in the app: in the app press **Alt**, choose **Window > Use for Google links…**, and set **HTTP** and **HTTPS** to **G Desktop Suite**. Non-Google links still go to the browser that was your default.

To undo step 2, set HTTP and HTTPS back to your browser in the same Settings page. Uninstalling removes the app's registration.

## Shortcuts

| Keys | Action |
|---|---|
| Alt | Open the menu (also the ☰ button, top left) |
| Ctrl+Alt+Shift+1…9 | Switch to account 1…9 |
| F5 / Ctrl+R | Reload |
| Ctrl+= / Ctrl+- / Ctrl+0 | Zoom in / out / back to 100% (also Ctrl+mouse wheel). Applies to all windows and is remembered. |

## Build

Requires [Node.js](https://nodejs.org/) (current LTS).

```sh
git clone https://github.com/clay803/G-Desktop-Suite.git
cd G-Desktop-Suite
npm ci
npm start        # run from source
npm test         # unit tests
npm run build    # installer in dist/
```

`npm run build` makes both installers: `dist/G-Desktop-Suite-<version>-arm64.exe` and `-x64.exe`.

## License

MIT. Original work © 2018-2020 Alex Gyujin Kim; changes © 2026 Clayton Skurski. See [LICENSE](LICENSE).
