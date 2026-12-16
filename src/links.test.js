const test = require("node:test");
const assert = require("node:assert");
const { routeLink, isWorkspaceUrl, accountForUrl } = require("./links");

test("isWorkspaceUrl", () => {
  assert.ok(isWorkspaceUrl("https://docs.google.com/spreadsheets/d/x/edit"));
  assert.ok(isWorkspaceUrl("https://drive.google.com/drive/my-drive"));
  assert.ok(!isWorkspaceUrl("https://mail.google.com/"));
  assert.ok(!isWorkspaceUrl("https://docs.google.com.evil.com/"));
  assert.ok(!isWorkspaceUrl("http://docs.google.com/"));
  assert.ok(!isWorkspaceUrl("nonsense"));
});

test("accountForUrl", () => {
  const named = [
    { id: "default", name: "me@work.com" },
    { id: "acct-2", name: "me@other.com" },
  ];
  const doc = "https://docs.google.com/document/d/x/edit";
  assert.equal(accountForUrl(doc, named, "default"), "default");
  assert.equal(
    accountForUrl(`${doc}?authuser=ME@other.com`, named, "default"),
    "acct-2",
  );
  assert.equal(
    accountForUrl(`${doc}?authuser=me@gmail.com`, named, "default"),
    null,
  );
  assert.equal(accountForUrl(`${doc}?authuser=1`, named, "acct-2"), "acct-2");
  const unnamed = [{ id: "default", name: "Account 1" }];
  assert.equal(
    accountForUrl(`${doc}?authuser=me@gmail.com`, unnamed, "default"),
    "default",
  );
});

test("routeLink", () => {
  const r = (url, pref = true) => routeLink(url, pref).action;
  assert.equal(r("https://docs.google.com/document/d/abc/edit"), "app");
  assert.equal(r("https://drive.usercontent.google.com/download?id=1"), "app");
  assert.equal(r("https://example.com/"), "external");
  assert.equal(r("https://example.com/", false), "app");
  assert.equal(r("https://evil.com/?q=google.com"), "external");
  assert.equal(r("https://evilgoogle.com/"), "external");
  assert.equal(r("https://google.com.evil.com/"), "external");
  assert.equal(r("mailto:a@b.com", false), "external");
  assert.equal(r("about:blank"), "app");
  assert.equal(r("file:///C:/Windows/System32/calc.exe"), "deny");
  assert.equal(r("javascript:alert(1)"), "deny");
  assert.equal(r("not a url"), "deny");
  assert.deepEqual(
    routeLink("https://www.google.com/url?q=https://example.com/x&sa=D", true),
    { action: "external", url: "https://example.com/x" },
  );
  assert.equal(
    r("https://www.google.com/url?q=https://docs.google.com/x"),
    "app",
  );
});
