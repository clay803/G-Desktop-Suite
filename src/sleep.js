// Memory saver, like Chrome's for tabs: a window that has been hidden (minimized or fully
// covered) for SLEEP_AFTER_MS is swapped to a tiny placeholder page, which frees its Google page.
// It reloads the moment the window gets focus. Visible windows (e.g. on a second monitor) never sleep.
const path = require("path");
const prefs = require("./prefs");

const SLEEP_AFTER_MS = 30 * 60 * 1000;
const CHECK_EVERY_MS = 60 * 1000;
const PLACEHOLDER = path.join(__dirname, "sleep.html");
const WORLD_ID = 1002;

const hiddenSince = new Map(); // window id -> when it was first seen hidden
const asleep = new Map(); // window id -> { url, title } of the page it was showing

const isAsleep = (win) => asleep.has(win.id);
const sleepingPage = (win) => asleep.get(win.id);

async function isHidden(win) {
  if (win.isMinimized() || !win.isVisible()) return true;
  // Chromium marks a fully covered window "hidden" on Windows.
  const state = await win.webContents
    .executeJavaScriptInIsolatedWorld(WORLD_ID, [
      { code: "document.visibilityState" },
    ])
    .catch(() => "visible");
  return state === "hidden";
}

// Never unload a call, something playing sound, or a page that isn't a web page.
function canSleep(win) {
  const wc = win.webContents;
  const url = wc.getURL();
  return (
    /^https:\/\//.test(url) &&
    !/^https:\/\/meet\.google\.com\//.test(url) &&
    !wc.isCurrentlyAudible()
  );
}

async function sleep(win) {
  const wc = win.webContents;
  asleep.set(win.id, { url: wc.getURL(), title: wc.getTitle() });
  // A page with unsaved changes blocks the unload (verified): it rejects here and stays loaded.
  await wc.loadFile(PLACEHOLDER).catch(() => asleep.delete(win.id));
}

function wake(win) {
  const page = asleep.get(win.id);
  if (!page || win.isDestroyed()) return;
  asleep.delete(win.id);
  hiddenSince.delete(win.id);
  const wc = win.webContents;
  wc.loadURL(page.url)
    .then(() => wc.navigationHistory.clear()) // Back shouldn't lead to the placeholder
    .catch(() => {});
}

function track(win) {
  const id = win.id;
  win.on("focus", () => wake(win));
  win.on("closed", () => {
    hiddenSince.delete(id);
    asleep.delete(id);
  });
}

async function check(windows) {
  if (!prefs.get("sleepHiddenWindows")) return;
  const now = Date.now();
  for (const win of windows()) {
    if (win.isDestroyed() || isAsleep(win)) continue;
    if (win.isFocused() || !(await isHidden(win)) || !canSleep(win)) {
      hiddenSince.delete(win.id);
      continue;
    }
    if (!hiddenSince.has(win.id)) hiddenSince.set(win.id, now);
    else if (now - hiddenSince.get(win.id) >= SLEEP_AFTER_MS) sleep(win);
  }
}

// windows: returns the windows to manage.
const start = (windows) => setInterval(() => check(windows), CHECK_EVERY_MS);

module.exports = { start, track, isAsleep, sleepingPage, SLEEP_AFTER_MS };
