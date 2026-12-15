// Decides where a link opened by a Google page goes. No Electron imports, so it runs under `npm test`.

const isGoogleHost = (host) =>
  /(^|\.)(google|googleusercontent|gstatic)\.com$/.test(host);

// Links inside Docs are wrapped as https://www.google.com/url?q=<real url>.
function unwrapGoogleRedirect(url) {
  try {
    const u = new URL(url);
    if (isGoogleHost(u.hostname) && u.pathname === "/url") {
      return u.searchParams.get("q") || u.searchParams.get("url") || url;
    }
  } catch {}
  return url;
}

// Returns { action: "app" } | { action: "external", url } | { action: "deny" }.
function routeLink(rawUrl, openLinksInBrowser) {
  const url = unwrapGoogleRedirect(rawUrl);
  let u;
  try {
    u = new URL(url);
  } catch {
    return { action: "deny" };
  }
  const web = u.protocol === "http:" || u.protocol === "https:";
  if (
    u.protocol === "mailto:" ||
    (web && openLinksInBrowser && !isGoogleHost(u.hostname))
  ) {
    return { action: "external", url };
  }
  // Docs opens some windows as about:blank / blob: and fills them in afterwards.
  if (web || u.protocol === "about:" || u.protocol === "blob:") {
    return { action: "app" };
  }
  // file:, javascript:, custom protocols: never hand these to the OS.
  return { action: "deny" };
}

module.exports = { routeLink, isGoogleHost };
