// Optional dark mode via DarkReader. Off by default: it costs CPU/RAM on heavy Docs pages.
// Runs in an isolated JS world so Google's page scripts and DarkReader can't interfere with each other.
const { webContents, nativeTheme } = require("electron");
const fs = require("fs");
const prefs = require("./prefs");

const WORLD_ID = 1000;
let source; // read on first use only

const isDark = () => {
  const theme = prefs.get("theme");
  return (
    theme === "dark" || (theme === "auto" && nativeTheme.shouldUseDarkColors)
  );
};

// The app's own light/dark setting also drives Windows-drawn parts (title bar buttons, menus).
function syncNativeTheme() {
  const source = { light: "light", dark: "dark", auto: "system" }[
    prefs.get("theme")
  ];
  if (nativeTheme.themeSource !== source) nativeTheme.themeSource = source;
}

// Google pages only (not the title bar, placeholder or DevTools).
function apply(wc) {
  if (wc.isDestroyed() || !/^https?:/.test(wc.getURL())) return;
  let code = "window.DarkReader && DarkReader.disable();";
  if (isDark()) {
    source ??= fs.readFileSync(
      require.resolve("darkreader/darkreader.js"),
      "utf8",
    );
    code = `if (!window.DarkReader) { ${source} }
      DarkReader.setFetchMethod(window.fetch);
      DarkReader.enable({ brightness: 100, contrast: 90, sepia: 10 });`;
  }
  wc.executeJavaScriptInIsolatedWorld(WORLD_ID, [{ code }]).catch(() => {});
}

function applyAll() {
  syncNativeTheme();
  webContents.getAllWebContents().forEach(apply);
}

module.exports = { apply, applyAll, syncNativeTheme };
