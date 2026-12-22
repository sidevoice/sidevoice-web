const fs = require("node:fs"), path = require("node:path"), test = require("node:test"), assert = require("node:assert/strict");

/* Every design token the app reads is set somewhere. A var() of a token nobody sets is no error to the browser: it drops the whole
 * declaration (a background, a box-shadow), and nothing else fails. A fallback does not excuse it: the name is still a dead one. */

const ROOT = path.join(__dirname, "..");
const files = ["src", ".storybook"].flatMap((dir) => fs.readdirSync(path.join(ROOT, dir), { recursive: true }).map((file) => path.join(dir, file)))
  .filter((file) => /\.(css|tsx?|jsx?|mjs|html|mdx)$/.test(file) && !/\.test\./.test(file));
const sources = files.map((file) => ({ file, text: fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " ")) }));

test("no var() names a --sv token that nothing sets", () => {
  const set = new Set();
  for (const { text } of sources) {
    // A declaration in a sheet, a key of a style object ("--sv-x": …, ["--sv-x"]: …), or setProperty("--sv-x", …).
    for (const [, name] of text.matchAll(/(?<![\w-])(--sv-[a-z0-9-]+)["'`]?\]?\s*:/g)) set.add(name);
    for (const [, name] of text.matchAll(/setProperty\(\s*["'`](--sv-[a-z0-9-]+)/g)) set.add(name);
  }
  assert.ok(set.size > 100, `only ${set.size} tokens found: the pattern is broken`);
  const unknown = sources.flatMap(({ file, text }) => [...text.matchAll(/var\(\s*(--sv-[a-z0-9-]+)\s*[,)]/g)].filter(([, name]) => !set.has(name))
    .map((match) => `${file}:${text.slice(0, match.index).split("\n").length} ${match[1]}`));
  assert.deepEqual(unknown, []);
});
