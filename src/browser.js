// Opens links in the user's real browser. Can't use shell.openExternal for web links:
// once this app is the Windows default browser, that would hand the link straight back to us.
const { shell } = require("electron");
const { execFileSync, spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const prefs = require("./prefs");

// Chrome's install path from the registry, else Edge (always present on Windows 11).
function findBrowser() {
  for (const hive of ["HKCU", "HKLM"]) {
    try {
      const out = execFileSync(
        "reg",
        [
          "query",
          `${hive}\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\chrome.exe`,
          "/ve",
        ],
        { encoding: "utf8", windowsHide: true },
      );
      const exe = out.match(/REG_SZ\s+(.+)/)?.[1].trim();
      if (exe && fs.existsSync(exe)) return exe;
    } catch {}
  }
  return path.join(
    process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)",
    "Microsoft\\Edge\\Application\\msedge.exe",
  );
}

// Saved in prefs.json as "forwardBrowser": edit it there to use a different browser.
function browserPath() {
  let exe = prefs.get("forwardBrowser");
  if (!exe || !fs.existsSync(exe)) {
    exe = findBrowser();
    prefs.set("forwardBrowser", exe);
  }
  return exe;
}

function openInBrowser(url) {
  if (/^mailto:/i.test(url)) return shell.openExternal(url);
  if (!/^https?:\/\//i.test(url)) return; // only web links go to the browser
  // No shell: the URL is passed as a single argument, never interpreted.
  spawn(browserPath(), [url], { detached: true, stdio: "ignore" }).unref();
}

module.exports = { openInBrowser };
