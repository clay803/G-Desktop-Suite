const {
  app,
  BrowserWindow,
  Menu,
  nativeTheme,
  screen,
  shell,
} = require("electron");
const path = require("path");

const prefs = require("./src/prefs");
const dark = require("./src/dark");
const { buildMenu } = require("./src/menu");
const { routeLink } = require("./src/links");

// /drive/my-drive goes to sign-in when signed out; the bare domain goes to a marketing page.
const START_URL = "https://drive.google.com/drive/my-drive";

// Google refuses sign-in when the user agent says "Electron". Report the Chromium version we actually ship.
// Verified 2026-12-14: works for Workspace accounts; consumer @gmail accounts are still blocked by Google.
app.userAgentFallback = `Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`;

const windowOptions = {
  minWidth: 300,
  minHeight: 300,
  autoHideMenuBar: true, // press Alt to show the menu
  icon: path.join(__dirname, "build/icon.png"),
};

// Wires up every window: the main one and any window Google opens (new doc, "open in new window", etc.).
function setupWindow(win) {
  const wc = win.webContents;

  wc.setWindowOpenHandler(({ url, features }) => {
    const route = routeLink(url, prefs.get("openLinksInBrowser"));
    if (route.action === "external") shell.openExternal(route.url);
    if (route.action !== "app") return { action: "deny" };

    // New windows inherit this window's session (Google account) and open offset from it.
    const [x, y] = win.getPosition();
    const [width, height] = win.getSize();
    const size = /width=/.test(features) ? {} : { width, height };
    return {
      action: "allow",
      overrideBrowserWindowOptions: {
        ...windowOptions,
        x: x + 20,
        y: y + 20,
        ...size,
      },
    };
  });
  wc.on("did-create-window", (child) => setupWindow(child));

  wc.on("dom-ready", () => dark.apply(wc));

  // F5 reloads the current page (Ctrl+R comes from the View menu).
  wc.on("before-input-event", (event, input) => {
    if (input.type === "keyDown" && input.key === "F5") {
      event.preventDefault();
      wc.reload();
    }
  });
}

function createMainWindow() {
  // Restore last position, unless that spot is no longer on any monitor.
  const b = prefs.get("bounds");
  const onScreen =
    b &&
    screen
      .getAllDisplays()
      .some(
        ({ workArea: a }) =>
          b.x < a.x + a.width &&
          b.x + b.width > a.x &&
          b.y < a.y + a.height &&
          b.y + b.height > a.y,
      );
  const win = new BrowserWindow({
    ...windowOptions,
    ...(onScreen ? b : { width: 1280, height: 860 }),
  });
  if (prefs.get("maximized")) win.maximize();

  win.on("close", () => {
    prefs.set("bounds", win.getNormalBounds());
    prefs.set("maximized", win.isMaximized());
  });

  setupWindow(win);
  win.loadURL(START_URL);
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(buildMenu());
  createMainWindow();
});

nativeTheme.on("updated", dark.applyAll);

app.on("window-all-closed", () => app.quit());
