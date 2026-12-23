const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");

test("npm publication uses trusted publishing and preserves GitHub Packages and tags", () => {
  const workflow = fs.readFileSync(path.join(root, ".github/workflows/publish-npm.yml"), "utf8");
  const [validation, publish] = workflow.split("\n  publish:");
  assert.ok(publish);
  const [npmSteps, githubSteps] = publish.split("      - name: Configure .npmrc for GitHub Packages");

  assert.match(validation, /npm install --global npm@11\.18\.0/);
  assert.doesNotMatch(validation, /id-token: write/);
  assert.match(npmSteps, /needs: test/);
  assert.match(npmSteps, /github\.event_name == 'push'/);
  assert.match(npmSteps, /npm install --global npm@11\.18\.0/);
  assert.match(npmSteps, /permissions:\s*\n\s+contents: write\s*\n\s+packages: write\s*\n\s+id-token: write/);
  assert.match(npmSteps, /npm publish --access public/);
  assert.doesNotMatch(npmSteps, /NODE_AUTH_TOKEN|NPM_TOKEN/);
  assert.match(githubSteps, /NODE_AUTH_TOKEN: \$\{\{ secrets\.GITHUB_TOKEN \}\}/);
  assert.match(githubSteps, /npm publish --registry=https:\/\/npm\.pkg\.github\.com\//);
  assert.match(githubSteps, /git push origin "v\$VERSION"/);
});

test("package repository metadata matches the provenance source", () => {
  const pkg = require(path.join(root, "package.json"));
  assert.equal(pkg.repository.url, "git+https://github.com/chengchuu/mazey-polestar.git");
});
