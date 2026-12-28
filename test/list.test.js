const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");
const babel = require("@babel/core");

test("List polling stops on navigation, success and timeout without stale deadlines", () => {
  const intervals = new Set();
  const deadlines = new Set();
  const location = new URL("https://example.org/@login");
  let load, navigate, button;
  const { code } = babel.transformFileSync(require.resolve("../src/list"));
  vm.runInNewContext(code, {
    require: name => name === "mazey"
      ? { genCustomConsole: () => ({ log () {} }), genStyleString () {}, addStyle () {} }
      : { onUrlChange (fn) { navigate = fn; fn({ url: location.href }); } },
    location,
    window: { addEventListener (name, fn) { if (name === "load") load = fn; } },
    XPathResult: {},
    document: { evaluate: () => ({ singleNodeValue: button }) },
    setInterval: fn => { const tick = () => fn(); intervals.add(tick); return tick; },
    clearInterval: id => intervals.delete(id),
    setTimeout: fn => { const expire = () => fn(); deadlines.add(expire); return expire; },
    clearTimeout: id => deadlines.delete(id),
  });
  const count = () => [intervals.size, deadlines.size];
  const [firstDeadline] = deadlines;
  load();
  assert.deepEqual(count(), [1, 1]);
  assert.equal(deadlines.has(firstDeadline), false);
  location.href = "https://example.org/home?next=/@login";
  navigate({ url: location.href });
  assert.deepEqual(count(), [0, 0]);
  location.href = "https://example.org/#/@login?next=/";
  navigate({ url: location.href });
  button = { style: {} };
  [...intervals][0]();
  assert.equal(button.style.display, "none");
  assert.deepEqual(count(), [0, 0]);
  load();
  [...deadlines][0]();
  assert.deepEqual(count(), [0, 0]);
});
