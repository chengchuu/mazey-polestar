const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");
const babel = require("@babel/core");
const mazey = require("mazey");

function load (entry, context) {
  const { code } = babel.transformFileSync(require.resolve("../src/pages/link/" + entry));
  const exports = {};
  vm.runInNewContext(code, { exports, ...context });
  return exports;
}

const slice = load("linkSlice", { require });
const images = load("images", { require });

function createPage ({ missingLayer = false } = {}) {
  const requests = [];
  const messages = [];
  const timers = [];
  const qr = [];
  const location = new URL("http://127.0.0.1:4130/link/?one_time=1#section");
  const layer = {
    load: () => 1,
    close () {},
    msg: message => messages.push(message),
    confirm (html, options, yes) { layer.html = html; yes(2); },
  };
  let state = { ...slice.default(undefined, {}), loadedLayer: !missingLayer };
  const dispatch = action => { state = slice.default(state, action); };
  const id = { current: 0 };
  let Tiny, mount;
  const modules = {
    "./linkSlice": slice,
    "./images": images,
    "./store": () => ({}),
    "./linkApi": {
      linkBaseUrl: "//i.mazey.net",
      useGenerateShortLinkMutation: () => [input => ({
        unwrap: () => new Promise(resolve => requests.push({ input, resolve })),
      })],
    },
    mazey: {
      ...mazey,
      getQueryParam: name => location.searchParams.get(name),
      loadScript: async () => "loaded",
      getBrowserInfo: () => ({ system: "android" }),
    },
    react: {
      ...require("react"),
      useRef: initial => initial === null ? { current: { replaceChildren () {} } } : id,
      useEffect: effect => { mount = effect; },
    },
    "react-dom/client": {
      createRoot: () => ({ render: provider => { Tiny = provider.props.children.type; } }),
    },
    "react-redux": { useDispatch: () => dispatch, useSelector: () => state, Provider: () => null },
    "react-copy-to-clipboard": { CopyToClipboard: () => null },
    "qr-code-styling": class {
      constructor (options) { this.options = options; }
      append () { qr.push(this.options); }
    },
  };
  modules["./utils"] = load("utils", { require: name => modules[name] });
  load("index", {
    require: name => modules[name],
    window: {
      layer: missingLayer ? undefined : layer,
      confirm: prompt => { messages.push(prompt); return false; },
      LINK_FOREIGN_BASE_URL: "https://backup.example.org",
    },
    localStorage: { setItem () { throw new Error("Storage disabled"); } },
    document: { querySelector: () => ({ style: {} }) },
    setTimeout: fn => timers.push(fn),
    location,
  });
  function submit (text) {
    dispatch(slice.linkActions.setOriLink(text));
    const [generate] = Tiny().props.children;
    return generate.props.children[1].props.onClick();
  }
  return {
    requests, messages, timers, qr, layer, submit, location,
    render: () => Tiny(), mount: () => mount(), state: () => state,
  };
}

test("Link receives messages and asks for confirmation when storage and Layer are unavailable", async () => {
  const page = createPage({ missingLayer: true });
  page.location.searchParams.set("msg", "received");
  page.render();
  page.mount();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(page.state().tinyLink, "received");
  assert.equal(page.state().loadedLayer, false);
  await page.submit("share this");
  assert.match(page.messages[0], /share this/);
  assert.equal(page.requests.length, 0);
});

test("Link shares text once, escapes the confirmation and honors cancellation", async () => {
  const { layer, requests, submit, messages } = createPage();
  const text = "中文 + & 100% < 3 List<T>";
  const result = submit(text);
  await Promise.resolve();
  assert.ok(layer.html.endsWith(mazey.escapeHTML(text)));
  const { oriLink } = requests[0].input;
  assert.equal(requests[0].input.oneTime, true);
  const url = new URL(oriLink);
  assert.equal(url.searchParams.get("msg"), text);
  assert.equal(url.searchParams.get("one_time"), "1");
  assert.equal(url.hash, "#section");
  requests[0].resolve("https://example.org/t/abc");
  await result;
  layer.confirm = (_, options) => options.cancel();
  await submit("Cancel this message");
  assert.equal(requests.length, 2); // Only the first primary and its backup.
  assert.deepEqual(messages, ["成功"]);
});

test("Link ignores superseded primary, backup and QR results and respects copy failure", async () => {
  const { requests, messages, timers, qr, submit, state, render } = createPage();
  const first = submit("https://example.org/first");
  const second = submit("https://example.org/second");
  requests[1].resolve("https://example.org/t/b");
  await second;
  requests[0].resolve("https://example.org/t/a");
  await first;
  assert.equal(state().tinyLink, "https://example.org/t/b");
  const third = submit("https://example.org/third");
  requests[3].resolve("https://example.org/t/c");
  await third;
  requests[4].resolve("https://backup.example.org/t/c");
  requests[2].resolve("https://backup.example.org/t/b");
  await new Promise(resolve => setImmediate(resolve));
  timers.forEach(fn => fn());
  assert.deepEqual(qr.map(options => options.data), ["https://example.org/third"]);
  assert.match(qr[0].image, /^data:image\//);
  assert.equal(state().backupTinyLinks[0].link, "https://backup.example.org/t/c");
  const [, result, [backup]] = render().props.children;
  for (const success of [true, false]) {
    result.props.children[1].props.onCopy("", success);
    backup.props.children[2].props.onCopy("", success);
    assert.equal(state().copied, success);
    assert.equal(state().backupTinyLinks[0].copied, success);
  }
  assert.deepEqual(messages, ["成功", "成功"]);
});

test("Link rejects missing or invalid primary URLs before showing results or requesting backups", async () => {
  for (const response of [undefined, "not a link", "ftp://example.org/file"]) {
    const { submit, requests, messages, state } = createPage();
    const invalid = submit("https://example.org/invalid");
    requests[0].resolve(response);
    await invalid;
    assert.equal(state().tinyLink, "");
    assert.equal(state().showQRCode, false);
    assert.equal(requests.length, 1);
    assert.deepEqual(messages, ["网络错误"]);
  }
});
