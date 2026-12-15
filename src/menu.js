const { app, Menu, dialog } = require("electron");
const prefs = require("./prefs");
const dark = require("./dark");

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

const buildMenu = () =>
  Menu.buildFromTemplate([
    { label: "File", submenu: [{ role: "close" }, { role: "quit" }] },
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "toggleDevTools" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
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
      ],
    },
    { role: "help", submenu: [{ label: "About", click: about }] },
  ]);

module.exports = { buildMenu };
