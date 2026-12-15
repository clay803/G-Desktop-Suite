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

function apply(wc) {
  if (wc.isDestroyed() || wc.getType() !== "window") return;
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

const applyAll = () => webContents.getAllWebContents().forEach(apply);

module.exports = { apply, applyAll };
