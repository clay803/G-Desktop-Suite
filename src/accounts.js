// Google accounts, each with its own isolated browser session (cookies, storage), like Chrome profiles.
const { session } = require("electron");
const prefs = require("./prefs");

// Account 1 uses the default session so the sign-in made before accounts existed carries over.
const DEFAULT_ID = "default";

const list = () => prefs.get("accounts");
const find = (id) => list().find((a) => a.id === id);

const sessionFor = (id) =>
  id === DEFAULT_ID
    ? session.defaultSession
    : session.fromPartition(`persist:${id}`);

function add() {
  const id = `acct-${Date.now()}`;
  prefs.set("accounts", [
    ...list(),
    { id, name: `Account ${list().length + 1}` },
  ]);
  return id;
}

const rename = (id, name) =>
  prefs.set(
    "accounts",
    list().map((a) => (a.id === id ? { ...a, name } : a)),
  );

// Signs the account out of this app and deletes its local data. Google-side files are untouched.
async function remove(id) {
  if (id === DEFAULT_ID) return;
  await sessionFor(id).clearStorageData();
  prefs.set(
    "accounts",
    list().filter((a) => a.id !== id),
  );
}

// True until the account has been named after its email address.
const isPlaceholderName = (name) => /^Account \d+$/.test(name);

module.exports = {
  DEFAULT_ID,
  list,
  find,
  sessionFor,
  add,
  rename,
  remove,
  isPlaceholderName,
};
