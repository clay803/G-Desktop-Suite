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

// Links the app opens itself when Windows hands them over (docs, sheets, slides, forms, drive).
function isWorkspaceUrl(url) {
  try {
    const u = new URL(url);
    return (
      u.protocol === "https:" && /^(docs|drive)\.google\.com$/.test(u.hostname)
    );
  } catch {
    return false;
  }
}

// Which account opens an incoming Google link. Returns an account id, or null = not one of
// ours (e.g. a personal @gmail account), so it goes to the browser instead.
function accountForUrl(url, accountList, fallbackId) {
  let hint = "";
  try {
    hint = new URL(url).searchParams.get("authuser") || "";
  } catch {}
  if (!hint.includes("@")) return fallbackId;
  const match = accountList.find(
    (a) => a.name.toLowerCase() === hint.toLowerCase(),
  );
  if (match) return match.id;
  // An unnamed account might be the one: don't send it away yet.
  return accountList.some((a) => /^Account \d+$/.test(a.name))
    ? fallbackId
    : null;
}

module.exports = { routeLink, isGoogleHost, isWorkspaceUrl, accountForUrl };
