// Opens links in the user's real browser. Can't use shell.openExternal for web links:
// once this app is the Windows default browser, that would hand the link straight back to us.
const { shell } = require("electron");
const { execFileSync, spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const prefs = require("./prefs");

const OWN_PROGID = "GDesktopSuiteURL"; // must match build/installer.nsh

function regValue(key, name) {
  try {
    const args = ["query", key, ...(name ? ["/v", name] : ["/ve"])];
    const out = execFileSync("reg", args, {
      encoding: "utf8",
      windowsHide: true,
    });
    return out.match(/REG_(?:EXPAND_)?SZ\s+(.+)/)?.[1].trim();
  } catch {}
}

// The Windows default browser's exe (e.g. Brave, Chrome), or nothing once that default is us.
function defaultBrowser() {
  const assoc =
    "HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https";
  const progId =
    regValue(`${assoc}\\UserChoiceLatest\\ProgId`, "ProgId") ||
    regValue(`${assoc}\\UserChoice`, "ProgId");
  if (!progId || progId === OWN_PROGID) return;
  const cmd = regValue(`HKCR\\${progId}\\shell\\open\\command`);
  const exe = cmd
    ?.match(/^"([^"]+)"|^(\S+)/)
    ?.slice(1)
    .find(Boolean);
  if (exe && fs.existsSync(exe)) return exe;
}

// Chrome's install path from the registry, else Edge (always present on Windows 11).
function fallbackBrowser() {
  for (const hive of ["HKCU", "HKLM"]) {
    const exe = regValue(
      `${hive}\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\chrome.exe`,
    );
    if (exe && fs.existsSync(exe)) return exe;
  }
  return path.join(
    process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)",
    "Microsoft\\Edge\\Application\\msedge.exe",
  );
}

// The browser that was the default before this app took over, remembered in prefs.json as
// "forwardBrowser". Re-checked on every link, so switching default browsers is picked up.
function browserPath() {
  let exe = defaultBrowser();
  if (exe) {
    if (exe !== prefs.get("forwardBrowser")) prefs.set("forwardBrowser", exe);
    return exe;
  }
  exe = prefs.get("forwardBrowser");
  if (exe && fs.existsSync(exe)) return exe;
  exe = fallbackBrowser();
  prefs.set("forwardBrowser", exe);
  return exe;
}

function openInBrowser(url) {
  if (/^mailto:/i.test(url)) return shell.openExternal(url);
  if (!/^https?:\/\//i.test(url)) return; // only web links go to the browser
  // No shell: the URL is passed as a single argument, never interpreted.
  spawn(browserPath(), [url], { detached: true, stdio: "ignore" }).unref();
}

module.exports = { openInBrowser, browserPath };
