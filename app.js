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
const { routeLink } = require("./src/links");
const accounts = require("./src/accounts");
const { renderAccountIcons } = require("./src/icons");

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

const windowAccount = new Map(); // BrowserWindow id -> account id
// Only our account windows (not hidden helper windows).
const accountWindows = (accountId) =>
  BrowserWindow.getAllWindows().filter((w) =>
    accountId ? windowAccount.get(w.id) === accountId : windowAccount.has(w.id),
  );

// Window title gets " - <account>" once there is more than one account.
function labelWindow(win, title = win.webContents.getTitle()) {
  const account = accounts.find(windowAccount.get(win.id));
  const multi = accounts.list().length > 1;
  win.setTitle(account && multi ? `${title} - ${account.name}` : title);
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
  const wc = win.webContents;
  const winId = win.id;
  windowAccount.set(winId, accountId);
  win.on("closed", () => windowAccount.delete(winId));

  // Each extra account gets its own taskbar button, so the stamped icons don't share one.
  if (accountId !== accounts.DEFAULT_ID) {
    win.setAppDetails({ appId: `com.clay803.gdesktopsuite.${accountId}` });
  }
  applyIcons(win, accountId);

  wc.on("page-title-updated", (event, title) => {
    event.preventDefault();
    labelWindow(win, title);
    identifyAccount(wc, accountId);
  });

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
  wc.on("did-create-window", (child) => setupWindow(child, accountId));

  wc.on("dom-ready", () => dark.apply(wc));

  // F5 reloads the current page (Ctrl+R comes from the View menu).
  wc.on("before-input-event", (event, input) => {
    if (input.type === "keyDown" && input.key === "F5") {
      event.preventDefault();
      wc.reload();
    }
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

const refreshMenu = () =>
  Menu.setApplicationMenu(
    buildMenu({ openAccount, addAccount, removeAccount }),
  );

function createAccountWindow(accountId) {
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
  const first = accountWindows().length === 0;
  const bounds = onScreen ? { ...b } : { width: 1280, height: 860 };
  if (onScreen && !first) {
    bounds.x += 30; // don't stack exactly on top of another account's window
    bounds.y += 30;
  }
  const win = new BrowserWindow({
    ...windowOptions,
    ...bounds,
    webPreferences: { session: accounts.sessionFor(accountId) },
  });
  if (first && prefs.get("maximized")) win.maximize();

  win.on("close", () => {
    prefs.set("bounds", win.getNormalBounds());
    prefs.set("maximized", win.isMaximized());
  });

  setupWindow(win, accountId);
  win.loadURL(START_URL);
}

app.whenReady().then(() => {
  refreshMenu();
  openAccount(accounts.DEFAULT_ID);
});

nativeTheme.on("updated", dark.applyAll);

app.on("window-all-closed", () => app.quit());
