// Runs in the title bar page only (never in Google's pages). The bar has no scripts of its own.
const { ipcRenderer } = require("electron");

window.addEventListener("DOMContentLoaded", () => {
  document
    .getElementById("menu")
    .addEventListener("click", () => ipcRenderer.send("bar-menu"));
});

ipcRenderer.on("bar-update", (_event, { title, icon }) => {
  document.getElementById("title").textContent = title;
  document.getElementById("icon").src = icon;
});
