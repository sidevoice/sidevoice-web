'use strict';
/* The floating card is the call screen, small: what it paints itself follows the call screen's.
 *
 * Its page wears the theme on its root (data-theme), and what the browser itself draws there (the canvas, the
 * scrollbars) follows that theme: the tokens say its color-scheme. A color-scheme of the card's own, loaded after them, would
 * take the system's instead: dark scrollbars on a light card. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

test("the floating card's color-scheme is its theme's, never the system's", () => {
  assert.doesNotMatch(read('src/call-controls/call-card.css'), /color-scheme/);
  const tokens = read('src/ui/styles/tokens.css');
  assert.match(tokens, /:root, \[data-theme="light"\] \{\s*color-scheme: light;/);
  assert.match(tokens, /\[data-theme="dark"\] \{\s*color-scheme: dark;/);
});

test("just the creature: hanging up on its ring is the call screen's red, not a deletion's", () => {
  const rule = read('src/call-controls/call-card.css').match(/\.avatar-control\[data-control="hangup"\] \{([^}]*)\}/);
  assert.ok(rule, 'the hang-up button on the ring');
  assert.match(rule[1], /--sv-danger-fill: var\(--sv-hang-up\);/);
  assert.match(rule[1], /--sv-danger-fill-hover: var\(--sv-hang-up-hover\);/);
  assert.match(rule[1], /--sv-on-danger-fill: var\(--sv-on-hang-up\);/);
});
