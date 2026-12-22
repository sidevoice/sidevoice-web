'use strict';
/* The floating card restyles a caption the call screen draws (stage-voice.css, LitText.tsx): it raises the words still to
 * be said. A rename there would leave the card's rule matching nothing and the words faint again, so both ends are held. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test("the card's quiet caption words are the ones the call screen draws", () => {
  assert.match(read('src/call-controls/call-card.css'), /^\.floating-card \.vcap \.lit-base \{ opacity: \.64; \}$/m);
  assert.match(read('src/features/call/stage-voice.css'), /^\.vcap \.lit-base \{ opacity: [.\d]+; \}$/m);
  assert.match(read('src/features/call/LitText.tsx'), /className="lit-base"/);
  assert.match(read('src/features/call/StageVoice.tsx'), /[`"' ]vcap[`"' ]/);
});
