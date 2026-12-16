const {
  app,
  BrowserWindow,
  Menu,
  dialog,
  nativeTheme,
  screen,
  shell,
} = require("electron");
const path = require("path");

const prefs = require("./src/prefs");
const dark = require("./src/dark");
const { buildMenu } = require("./src/menu");
const { routeLink, isWorkspaceUrl, accountForUrl } = require("./src/links");
const { openInBrowser, browserPath } = require("./src/browser");
const accounts = require("./src/accounts");
const { renderAccountIcons } = require("./src/icons");
const sleep = require("./src/sleep");
const frame = require("./src/frame");

// /drive/my-drive goes to sign-in when signed out; the bare domain goes to a marketing page.
const START_URL = "https://drive.google.com/drive/my-drive";

// Google refuses sign-in when the user agent says "Electron". Report the Chromium version we actually ship.
// Verified 2026-12-14: works for Workspace accounts; consumer @gmail accounts are still blocked by Google.
app.userAgentFallback = `Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`;

const windowOptions = {
  minWidth: 300,
  minHeight: 300,
  icon: path.join(__dirname, "build/icon.png"),
};

const windowAccount = new Map(); // BrowserWindow id -> account id
// Only our account windows (not hidden helper windows).
const accountWindows = (accountId) =>
  BrowserWindow.getAllWindows().filter((w) =>
    accountId ? windowAccount.get(w.id) === accountId : windowAccount.has(w.id),
  );

// Window title gets " - <account>" once there is more than one account.
function labelWindow(win, title = win.page.getTitle()) {
  const account = accounts.find(windowAccount.get(win.id));
  const multi = accounts.list().length > 1;
  frame.setTitle(win, account && multi ? `${title} - ${account.name}` : title);
}
const labelAllWindows = () => accountWindows().forEach((w) => labelWindow(w));

// Runs inside the page (isolated world): Google's account button holds the email and profile picture.
const readAccountInfo = () => {
  const el = document.querySelector('[aria-label*="Google Account"]');
  const label = el?.getAttribute("aria-label") || "";
  const email = label.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/)?.[0] || "";
  const img = el?.querySelector("img")?.src || "";
  return { email, avatar: img.replace(/=s\d+(-c)?$/, "=s128-c") };
};

const accountIcons = new Map(); // account id -> { icon, badge }, built once per run
const pendingIcons = new Set();

function applyIcons(win, accountId) {
  const icons = accountIcons.get(accountId);
  if (!icons || win.isDestroyed()) return;
  win.setIcon(icons.icon);
  win.setOverlayIcon(icons.badge, accounts.find(accountId)?.name || "");
  frame.setBarIcon(win, icons.badge); // profile picture in the title bar
}

// Profile picture bytes, fetched with the account's own session. PNG requested: nativeImage can't decode WebP.
async function fetchAvatar(accountId, url) {
  if (!url.startsWith("https://")) return null;
  const res = await accounts
    .sessionFor(accountId)
    .fetch(url, { headers: { Accept: "image/png,image/jpeg" } })
    .catch(() => null);
  return res?.ok ? Buffer.from(await res.arrayBuffer()) : null;
}

// ponytail: reads Google's account button markup; if that changes, accounts keep "Account N" and the plain logo.
async function identifyAccount(wc, accountId) {
  if (accountIcons.has(accountId) || pendingIcons.has(accountId)) return;
  pendingIcons.add(accountId);
  try {
    const info = await wc
      .executeJavaScriptInIsolatedWorld(1001, [
        { code: `(${readAccountInfo})()` },
      ])
      .catch(() => null);
    const account = accounts.find(accountId);
    if (!info?.email || !account) return; // page not ready; retried on the next title change

    const taken = accounts.list().some((a) => a.name === info.email);
    if (accounts.isPlaceholderName(account.name) && !taken) {
      accounts.rename(accountId, info.email);
      refreshMenu();
      labelAllWindows();
    }
    const name = accounts.find(accountId).name;
    const avatar = await fetchAvatar(accountId, info.avatar);
    const icons = renderAccountIcons(avatar, name);
    accountIcons.set(accountId, icons);
    accountWindows(accountId).forEach((w) => applyIcons(w, accountId));
  } finally {
    pendingIcons.delete(accountId);
  }
}

// Wires up every window: account windows and any window Google opens (new doc, "open in new window", etc.).
function setupWindow(win, accountId) {
  const wc = win.page;
  const winId = win.id;
  windowAccount.set(winId, accountId);
  win.on("closed", () => windowAccount.delete(winId));

  // Each extra account gets its own taskbar button, so the stamped icons don't share one.
  if (accountId !== accounts.DEFAULT_ID) {
    win.setAppDetails({ appId: `com.clay803.gdesktopsuite.${accountId}` });
  }
  applyIcons(win, accountId);

  sleep.track(win);
  wc.on("page-title-updated", (event, title) => {
    event.preventDefault();
    const slept = sleep.sleepingPage(win);
    labelWindow(win, slept ? `Sleeping: ${slept.title}` : title);
    if (!slept) identifyAccount(wc, accountId);
  });

  // A page with unsaved changes (e.g. Docs still saving) blocks closing. Electron would
  // silently keep the window open; ask like Chrome does. Sleep attempts stay blocked.
  wc.on("will-prevent-unload", (event) => {
    if (sleep.isAsleep(win)) return;
    const choice = dialog.showMessageBoxSync(win, {
      type: "warning",
      buttons: ["Leave", "Stay"],
      defaultId: 1,
      cancelId: 1,
      message: "Leave this page?",
      detail: "Changes you made may not be saved.",
    });
    if (choice === 0) event.preventDefault();
  });

  wc.setWindowOpenHandler(({ url, features }) => {
    const route = routeLink(url, prefs.get("openLinksInBrowser"));
    if (route.action === "external") openInBrowser(route.url);
    if (route.action !== "app") return { action: "deny" };

    // New windows inherit this window's session (Google account), centered on its screen.
    // Pop-ups that ask for a size (e.g. width=600) get it; others match this window.
    const [width, height] = win.getSize();
    const want = {
      width: Number(features.match(/width=(\d+)/)?.[1]) || width,
      height: Number(features.match(/height=(\d+)/)?.[1]) || height,
    };
    const display = screen.getDisplayMatching(win.getBounds());
    return {
      action: "allow",
      // The pop-up keeps its link to this page (window.opener) and gets the same title bar.
      createWindow: ({ webContents, webPreferences }) => {
        const child = frame.create(
          { ...windowOptions, ...centered(want, display) },
          { webContents, webPreferences },
        );
        setupWindow(child, accountId);
        return child.page;
      },
    };
  });

  wc.on("dom-ready", () => dark.apply(wc));
  wc.on("did-navigate", () => applyZoom(wc));
  // Ctrl+mouse wheel. One wheel notch fires this more than once (two in testing), and touchpads
  // fire many: take at most one zoom step per 150 ms.
  wc.on("zoom-changed", (_event, direction) => {
    if (Date.now() - lastWheelZoom < 150) return;
    lastWheelZoom = Date.now();
    zoomStep(direction === "in" ? 1 : -1);
  });

  // F5 reloads (Ctrl+R comes from the View menu). Zoom keys are handled here, not as menu
  // accelerators, so Ctrl+= (no Shift) and the numpad +/- work like in Chrome.
  wc.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    const zoomKeys = { "=": 1, "+": 1, "-": -1, _: -1, 0: 0 };
    let handled = true;
    if (input.key === "F5") wc.reload();
    else if (input.control && !input.alt && input.key in zoomKeys)
      zoomStep(zoomKeys[input.key]);
    else handled = false;
    if (handled) event.preventDefault();
  });
}

// One window per account, like Chrome profiles: switching brings the account's window to the front.
function openAccount(accountId) {
  const [existing] = accountWindows(accountId);
  if (!existing) return createAccountWindow(accountId);
  if (existing.isMinimized()) existing.restore();
  existing.focus();
}

function addAccount() {
  const accountId = accounts.add();
  refreshMenu();
  labelAllWindows();
  openAccount(accountId);
}

async function removeAccount(accountId) {
  const account = accounts.find(accountId);
  const { response } = await dialog.showMessageBox({
    type: "warning",
    buttons: ["Remove", "Cancel"],
    defaultId: 1,
    cancelId: 1,
    message: `Remove ${account.name} from this app?`,
    detail:
      "This signs the account out of G Desktop Suite and deletes its local data here. Your Google files are not affected.",
  });
  if (response !== 0) return;

  await accounts.remove(accountId);
  accountIcons.delete(accountId);
  refreshMenu();
  const others = accountWindows().filter(
    (w) => windowAccount.get(w.id) !== accountId,
  );
  if (others.length === 0) openAccount(accounts.DEFAULT_ID); // keep the app open
  accountWindows(accountId).forEach((w) => w.destroy());
  labelAllWindows();
}

// Account of the window used most recently: incoming links without an account hint open there.
let lastAccountId = accounts.DEFAULT_ID;
app.on("browser-window-focus", (_event, win) => {
  if (windowAccount.has(win.id)) lastAccountId = windowAccount.get(win.id);
});
const lastAccount = () =>
  accounts.find(lastAccountId) ? lastAccountId : accounts.DEFAULT_ID;

const openCurrentInBrowser = () => {
  const win = BrowserWindow.getFocusedWindow();
  if (win) openInBrowser(sleep.sleepingPage(win)?.url || win.page.getURL());
};

// Windows 11 Settings page where this app can be chosen for http/https links.
const openDefaultAppsSettings = () =>
  shell.openExternal(
    `ms-settings:defaultapps?registeredAppUser=${encodeURIComponent(app.getName())}`,
  );

// Memory per window, comparable to the "Memory footprint" column in Chrome/Brave's Task Manager (Shift+Esc).
function showMemoryUsage() {
  const kb = (m) => m.memory.privateBytes ?? m.memory.workingSetSize;
  const mb = (k) => `${Math.round(k / 1024)} MB`;
  const metrics = app.getAppMetrics();
  const byPid = new Map(metrics.map((m) => [m.pid, kb(m)]));
  const pages = new Map(); // pid -> window titles (popups can share their opener's process)
  for (const w of accountWindows()) {
    const pid = w.page.getOSProcessId();
    pages.set(pid, [...(pages.get(pid) || []), w.getTitle()]);
  }
  const total = metrics.reduce((sum, m) => sum + kb(m), 0);
  const pageTotal = [...pages.keys()].reduce(
    (s, pid) => s + (byPid.get(pid) || 0),
    0,
  );
  const lines = [...pages].map(
    ([pid, titles]) => `${mb(byPid.get(pid) || 0)}   ${titles.join(" + ")}`,
  );
  dialog.showMessageBox({
    title: "Memory usage",
    message: `${app.getName()} is using ${mb(total)}`,
    detail: [
      ...lines,
      "",
      `${mb(total - pageTotal)}   App itself (shared by all windows)`,
    ].join("\n"),
  });
}

const refreshMenu = () =>
  Menu.setApplicationMenu(
    buildMenu({
      openAccount,
      addAccount,
      removeAccount,
      openCurrentInBrowser,
      openDefaultAppsSettings,
      showMemoryUsage,
      zoomStep,
      zoomPercent,
      focusedPage: () => BrowserWindow.getFocusedWindow()?.page,
    }),
  );

// A link handed to us by Windows (we're the default browser) or by Drive for Desktop.
function openIncoming(url) {
  if (!isWorkspaceUrl(url)) return openInBrowser(url);
  const accountId = accountForUrl(url, accounts.list(), lastAccount());
  if (!accountId) return openInBrowser(url); // an account this app doesn't have
  createAccountWindow(accountId, url);
}

// App-wide zoom, kept between runs. Same steps as Chrome.
let lastWheelZoom = 0;
const ZOOM_STEPS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
const zoomPercent = () => `${Math.round(prefs.get("zoomFactor") * 100)}%`;
function applyZoom(wc) {
  if (!wc.isDestroyed()) wc.setZoomFactor(prefs.get("zoomFactor"));
}
// step: +1 zoom in, -1 zoom out, 0 back to 100%.
function zoomStep(step) {
  const now = ZOOM_STEPS.indexOf(prefs.get("zoomFactor"));
  const i = step === 0 || now === -1 ? ZOOM_STEPS.indexOf(1) : now + step;
  if (i < 0 || i >= ZOOM_STEPS.length) return; // already at the smallest/largest step
  prefs.set("zoomFactor", ZOOM_STEPS[i]);
  accountWindows().forEach((w) => applyZoom(w.page));
  refreshMenu(); // the View menu shows the current zoom
}

// Bounds of a window of the given size, centered in a display's work area (taskbar excluded).
function centered({ width, height }, display) {
  const a = display.workArea;
  const w = Math.min(width, a.width);
  const h = Math.min(height, a.height);
  return {
    x: a.x + Math.round((a.width - w) / 2),
    y: a.y + Math.round((a.height - h) / 2),
    width: w,
    height: h,
  };
}

function createAccountWindow(accountId, url = START_URL) {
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
  // The app's first window returns to where it was last. Every other window (files, links,
  // other accounts) opens centered on the screen the mouse is on, at the last-used size.
  const restore =
    onScreen && url === START_URL && accountWindows().length === 0;
  const size = b
    ? { width: b.width, height: b.height }
    : { width: 1280, height: 860 };
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const bounds = restore ? b : centered(size, display);
  const win = frame.create(
    { ...windowOptions, ...bounds },
    { webPreferences: { session: accounts.sessionFor(accountId) } },
  );
  if (prefs.get("maximized")) win.maximize();

  win.on("close", () => {
    prefs.set("bounds", win.getNormalBounds());
    prefs.set("maximized", win.isMaximized());
  });

  setupWindow(win, accountId);
  win.page.loadURL(url);
}

// Web links in a command line, e.g. `"G Desktop Suite.exe" "https://..."` when Windows opens a link.
const linksIn = (argv) => argv.filter((a) => /^https?:\/\//i.test(a));
const startLinks = linksIn(process.argv);

if (startLinks.length && !startLinks.some(isWorkspaceUrl)) {
  // Fast path: only non-Google links, so forward them without starting any windows.
  startLinks.forEach(openInBrowser);
  app.exit(0);
} else if (!app.requestSingleInstanceLock()) {
  app.exit(0); // the running copy receives our links through "second-instance"
} else {
  app.on("second-instance", (_event, argv) => {
    const links = linksIn(argv);
    if (links.length) links.forEach(openIncoming);
    else openAccount(lastAccount()); // app launched again: bring it forward
  });

  app.whenReady().then(() => {
    dark.syncNativeTheme(); // title bar colors follow the app's theme setting
    sleep.start(accountWindows);
    browserPath(); // remember the current default browser before the user switches it to us
    refreshMenu();
    startLinks.forEach(openIncoming);
    if (!startLinks.length) openAccount(accounts.DEFAULT_ID);
    else if (accountWindows().length === 0) app.quit(); // all links went to the browser
  });
}

nativeTheme.on("updated", dark.applyAll);

app.on("window-all-closed", () => app.quit());
