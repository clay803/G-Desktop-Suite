// Chrome-style window: a slim title bar (titlebar.html) in Google's header color, with the real
// Windows minimize/maximize/close buttons drawn over its right end (titleBarOverlay, so Snap
// Layouts still work), and the Google page in a WebContentsView below it.
// win.page is the Google page; win.webContents is only the bar.
const {
  BrowserWindow,
  WebContentsView,
  Menu,
  ipcMain,
  nativeImage,
  nativeTheme,
} = require("electron");
const path = require("path");

const BAR_HEIGHT = 32;
const APP_ICON = nativeImage
  .createFromPath(path.join(__dirname, "../build/icon.png"))
  .resize({ width: 32, height: 32, quality: "best" })
  .toDataURL();

// Google's header colors (Drive/Docs light, Google dark surface).
const overlayColors = () =>
  nativeTheme.shouldUseDarkColors
    ? { color: "#1f1f1f", symbolColor: "#e3e3e3" }
    : { color: "#f8fafd", symbolColor: "#1f1f1f" };

const pages = () =>
  BrowserWindow.getAllWindows().filter((w) => w.page && !w.isDestroyed());

function showMenu(win) {
  Menu.getApplicationMenu()?.popup({
    window: win,
    x: 4,
    y: BAR_HEIGHT,
    callback: () => !win.page.isDestroyed() && win.page.focus(), // typing goes back to the doc
  });
}

// The bar's menu button (titlebar_preload.js).
ipcMain.on("bar-menu", (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win?.page && event.sender === win.webContents) showMenu(win);
});

nativeTheme.on("updated", () =>
  pages().forEach((w) => w.setTitleBarOverlay(overlayColors())),
);

function sendBar(win) {
  if (!win.isDestroyed() && !win.webContents.isLoading())
    win.webContents.send("bar-update", win.bar);
}

// Bar text and picture (data URL). The taskbar title is set alongside.
function setTitle(win, title) {
  win.setTitle(title);
  win.bar.title = title;
  sendBar(win);
}
function setBarIcon(win, image) {
  win.bar.icon = image.toDataURL();
  sendBar(win);
}

// options: BrowserWindow options (size, position, icon...).
// viewOptions: WebContentsView options (webPreferences, or a pop-up's webContents to adopt).
function create(options, viewOptions) {
  const win = new BrowserWindow({
    ...options,
    titleBarStyle: "hidden",
    titleBarOverlay: { ...overlayColors(), height: BAR_HEIGHT },
    webPreferences: { preload: path.join(__dirname, "titlebar_preload.js") },
  });
  win.setMenuBarVisibility(false); // the menu opens from the bar button or Alt instead
  win.bar = { title: "", icon: APP_ICON };
  win.loadFile(path.join(__dirname, "titlebar.html"));
  win.webContents.on("did-finish-load", () => sendBar(win));
  win.on("page-title-updated", (e) => e.preventDefault()); // title comes from the page

  const view = new WebContentsView(viewOptions);
  win.contentView.addChildView(view);
  win.page = view.webContents;

  const layout = () => {
    const top = win.isFullScreen() ? 0 : BAR_HEIGHT;
    const [width, height] = win.getContentSize();
    view.setBounds({ x: 0, y: top, width, height: height - top });
  };
  layout();
  for (const e of ["resize", "enter-full-screen", "leave-full-screen"])
    win.on(e, layout);

  win.on("focus", () => !win.page.isDestroyed() && win.page.focus());

  // Closing runs the page's "unsaved changes" check first (the window's own beforeunload is the bar's).
  win.on("close", (e) => {
    if (win.page.isDestroyed()) return;
    e.preventDefault();
    win.page.close({ waitForBeforeUnload: true });
  });
  win.page.on("destroyed", () => !win.isDestroyed() && win.close());
  win.on("closed", () => !win.page.isDestroyed() && win.page.close());

  // A lone Alt press opens the menu, as the standard Windows menu bar did.
  let altAlone = false;
  win.page.on("before-input-event", (_e, input) => {
    if (input.key !== "Alt") altAlone = false;
    else if (input.type === "keyDown") altAlone ||= !input.isAutoRepeat;
    else if (altAlone) {
      altAlone = false;
      showMenu(win);
    }
  });

  return win;
}

module.exports = { create, setTitle, setBarIcon };
