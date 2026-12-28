const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");
const babel = require("@babel/core");

const { code } = babel.transformFileSync(require.resolve("../src/pages/cdn"));

for (const jqueryLoads of [true, false]) {
  test(`CDN isolates resource failures when jQuery ${jqueryLoads ? "loads" : "fails"}`, async () => {
    const requested = [];
    const failed = [];
    const reported = [];
    async function load (url) {
      requested.push(url);
      if (jqueryLoads && url.endsWith("/jquery.min.js")) return;
      failed.push(url);
      throw new Error(url);
    }
    vm.runInNewContext(code, {
      require: () => ({ loadCSS: load, loadScript: load }),
      console: { error: (_, error) => reported.push(error.message) },
    });
    await new Promise(resolve => setImmediate(resolve));
    for (const file of ["bootstrap.min.js", "layer.js"]) {
      assert.equal(requested.some(url => url.endsWith(file)), jqueryLoads);
    }
    assert.ok(requested.some(url => url.endsWith("bootstrap.min.css")));
    assert.ok(requested.some(url => url.endsWith("vue.min.js")));
    assert.deepEqual(reported.sort(), failed.sort());
  });
}
