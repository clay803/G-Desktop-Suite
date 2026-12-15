const test = require("node:test");
const assert = require("node:assert");
const { routeLink } = require("./links");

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
