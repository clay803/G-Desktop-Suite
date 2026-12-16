const { app, Menu, dialog } = require("electron");
const prefs = require("./prefs");
const dark = require("./dark");
const accounts = require("./accounts");

const themeItem = (label, value) => ({
  label,
  type: "radio",
  checked: prefs.get("theme") === value,
  click: () => {
    prefs.set("theme", value);
    dark.applyAll();
  },
});

const about = () =>
  dialog.showMessageBox({
    title: `About ${app.getName()}`,
    message: `${app.getName()} ${app.getVersion()}`,
    detail: `Electron ${process.versions.electron}\nChromium ${process.versions.chrome}\n\nBased on G-Desktop-Suite by Alex Gyujin Kim (MIT).`,
  });

// Ctrl+Alt+Shift+<n>: plain Ctrl+Shift+<n> and Alt+Shift+<n> are taken by Google Sheets.
const accountsMenu = ({ openAccount, addAccount, removeAccount }) => {
  const list = accounts.list();
  const removable = list.filter((a) => a.id !== accounts.DEFAULT_ID);
  return {
    label: "Accounts",
    submenu: [
      ...list.map((a, i) => ({
        label: a.name,
        accelerator: i < 9 ? `Ctrl+Alt+Shift+${i + 1}` : undefined,
        click: () => openAccount(a.id),
      })),
      { type: "separator" },
      { label: "Add account", click: addAccount },
      {
        label: "Remove account",
        enabled: removable.length > 0,
        submenu: removable.map((a) => ({
          label: a.name,
          click: () => removeAccount(a.id),
        })),
      },
    ],
  };
};

const buildMenu = (actions) =>
  Menu.buildFromTemplate([
    {
      label: "File",
      submenu: [
        { label: "Open page in browser", click: actions.openCurrentInBrowser },
        { type: "separator" },
        { role: "close" },
        { role: "quit" },
      ],
    },
    accountsMenu(actions),
    {
      label: "View",
      submenu: [
        {
          label: "Reload",
          accelerator: "Ctrl+R",
          click: () => actions.focusedPage()?.reload(),
        },
        {
          label: "Developer tools",
          accelerator: "Ctrl+Shift+I",
          click: () => actions.focusedPage()?.toggleDevTools(),
        },
        { type: "separator" },
        // Keys are handled in app.js (before-input-event); shown here as labels only.
        {
          label: `Actual size (now ${actions.zoomPercent()})`,
          accelerator: "Ctrl+0",
          registerAccelerator: false,
          click: () => actions.zoomStep(0),
        },
        {
          label: "Zoom in",
          accelerator: "Ctrl+=",
          registerAccelerator: false,
          click: () => actions.zoomStep(1),
        },
        {
          label: "Zoom out",
          accelerator: "Ctrl+-",
          registerAccelerator: false,
          click: () => actions.zoomStep(-1),
        },
        { type: "separator" },
        { role: "togglefullscreen" },
        {
          label: "Theme",
          submenu: [
            themeItem("Light", "light"),
            themeItem("Dark", "dark"),
            themeItem("Match system", "auto"),
          ],
        },
      ],
    },
    {
      label: "Window",
      submenu: [
        { role: "minimize" },
        {
          label: "Open external links in browser",
          type: "checkbox",
          checked: prefs.get("openLinksInBrowser"),
          click: (item) => prefs.set("openLinksInBrowser", item.checked),
        },
        {
          label: "Sleep hidden windows after 30 min",
          type: "checkbox",
          checked: prefs.get("sleepHiddenWindows"),
          click: (item) => prefs.set("sleepHiddenWindows", item.checked),
        },
        { label: "Memory usage", click: actions.showMemoryUsage },
        { type: "separator" },
        {
          label: "Use for Google links…",
          click: actions.openDefaultAppsSettings,
        },
      ],
    },
    { role: "help", submenu: [{ label: "About", click: about }] },
  ]);

module.exports = { buildMenu };
