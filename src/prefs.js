// User preferences as a small JSON file in %APPDATA%\G Desktop Suite\prefs.json.
const { app } = require("electron");
const fs = require("fs");
const path = require("path");

const file = path.join(app.getPath("userData"), "prefs.json");
const defaults = {
  theme: "light", // "light" | "dark" | "auto"
  openLinksInBrowser: true,
  sleepHiddenWindows: true,
  zoomFactor: 1, // app-wide page zoom
  bounds: null, // main window position/size
  maximized: false,
  accounts: [{ id: "default", name: "Account 1" }],
};

let prefs;
try {
  prefs = { ...defaults, ...JSON.parse(fs.readFileSync(file, "utf8")) };
} catch {
  prefs = { ...defaults }; // first run or unreadable file
}

const get = (key) => prefs[key];
const set = (key, value) => {
  prefs[key] = value;
  fs.writeFileSync(file, JSON.stringify(prefs, null, 2));
};

module.exports = { get, set };
