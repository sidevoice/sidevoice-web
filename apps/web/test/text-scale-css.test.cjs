const fs=require("node:fs"),path=require("node:path"),test=require("node:test"),assert=require("node:assert/strict");

/* The type follows the phone's text size (lib/text-scale.ts says it as --sv-text-scale on the root): the tokens are
 * base × scale, a phone's bases are 17/15/13px, the root's font-size (every rem) does not follow, and no UI text sets a
 * size of its own that the scale does not reach. */

const src=path.join(__dirname,"../src");
// The design tokens, and the page's base under the components (the root's size, the type scale): the module's (src/ui/styles).
const theme=fs.readFileSync(path.join(src,"ui/styles/tokens.css"),"utf8");
const base=fs.readFileSync(path.join(src,"ui/styles/base.css"),"utf8");
function cssFiles(dir){
 return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
  const full=path.join(dir,entry.name);
  return entry.isDirectory()?cssFiles(full):entry.name.endsWith(".css")?[full]:[];
 });
}

test("each type token is its base times the text scale, 1 when nothing says it",()=>{
 for(const size of ["xs","sm","md","lg","xl","2xl"]){
  assert.match(theme,new RegExp(`--sv-font-${size}: calc\\(var\\(--sv-font-${size}-base\\) \\* var\\(--sv-text-scale, 1\\)\\);`),size);
 }
});

test("the desktop's bases are the five sizes of the system, in px as drawn: 12, 13, 14, 16 (and the brand name's 17) and 24",()=>{
 const base=name=>theme.match(new RegExp(`--sv-font-${name}-base: ([^;]+);`))[1];
 assert.deepEqual(["xs","sm","md","lg","xl","2xl"].map(base),["12px","13px","14px","16px","17px","24px"]);
 assert.match(theme,/--sv-font-body-base: 14px;/);
});

test("a phone's bases are 13, 15 and 17px, its titles 17 and 20px (never under the body's 17), and its line heights step with them",()=>{
 const phone=theme.match(/@media \(pointer: coarse\) and \(max-width: 767px\)[^{]*\{\s*:root \{([^}]*)\}/);
 assert.ok(phone,"the phone's block");
 assert.match(phone[1],/--sv-font-xs-base: 13px;/);
 assert.match(phone[1],/--sv-font-sm-base: 15px;/);
 assert.match(phone[1],/--sv-font-md-base: 17px;/);
 assert.match(phone[1],/--sv-font-lg-base: 17px;/);
 assert.match(phone[1],/--sv-font-xl-base: 20px;/);
 assert.match(phone[1],/--sv-font-body-base: 17px;/);
 assert.match(phone[1],/--sv-line-step: 1\.12;/);
 assert.match(theme,/--sv-line-k: calc\(var\(--sv-text-scale, 1\) \* var\(--sv-line-step\)\);/);
});

test("the root's font-size is fixed: it does not follow the scale, or rem spacing would grow",()=>{
 const root=[...base.matchAll(/(^|\n)(:root, :root\[data-theme\]) \{ font-size: ([^;]+); \}/g)];
 assert.equal(root.length,1);
 assert.equal(root[0][3],".9375rem");
});

test("the stage's text follows the scale only a little",()=>{
 assert.match(theme,/--sv-stage-text-scale: clamp\(\.9, var\(--sv-text-scale, 1\), 1\.25\);/);
});

/* Exceptions: a size that is not UI text (a drawing's glyph), or sized by the stage's own units (call-view.css's --fs) or
 * by the call card's own window, which does not read the scale. */
const NOT_SCALED=[/^call-controls\//,/^model-picker-lab\//,/^styles\/bichos\.css$/,/^ui\/styles\/(tokens|base)\.css$/,/^features\/call\/stage-voice\.css$/];

test("no UI text sets a px or rem size the scale does not reach",()=>{
 const bare=[];
 for(const file of cssFiles(src)){
  const rel=path.relative(src,file);
  if(NOT_SCALED.some(re=>re.test(rel)))continue;
  const text=fs.readFileSync(file,"utf8").replace(/\/\*[\s\S]*?\*\//g,"");
  for(const m of text.matchAll(/(^|[\s;{])font-size:\s*([^;}]+)/g)){
   const value=m[2].trim();
   if(/^-?[\d.]+(px|rem)$/.test(value))bare.push(`${rel}: font-size: ${value}`);
   if(/^clamp\(/.test(value)&&!/--u\b/.test(value))bare.push(`${rel}: font-size: ${value}`);
  }
  for(const m of text.matchAll(/(^|[\s;{])font:\s*([^;}]+)/g)){
   const value=m[2].trim();
   if(/(^|\s)[\d.]+(px|rem)(\s|\/|$)/.test(value)&&!/system-ui|Georgia/.test(value))bare.push(`${rel}: font: ${value}`);
  }
 }
 assert.deepEqual(bare,[]);
});

test("a fixed height on text is a minimum: a row, button, input or chip grows with its text",()=>{
 const ui=fs.readFileSync(path.join(src,"ui/styles/components.css"),"utf8");
 for(const selector of [".ui-input, .ui-select",".ui-segmented",".ui-segmented--sm",".ui-button--sm",".ui-button--lg"]){
  const rule=ui.split("\n").find(line=>line.startsWith(selector+" {"));
  assert.ok(rule,selector);
  assert.doesNotMatch(rule,/(^|[\s;{])height:/,selector);
 }
});

test("the short-landscape clause is a landscape phone's only: a width cap",()=>{
 assert.match(theme,/\(pointer: coarse\) and \(max-height: 500px\) and \(max-width: 950px\)/);
});

test("a touch input is 16px at least (a rem is 15px) and the body's size where that is more",()=>{
 const floors=[];
 for(const file of cssFiles(src)){
  const text=fs.readFileSync(file,"utf8");
  for(const m of text.matchAll(/@media \(any-pointer: coarse\) \{[^}]*font-size: ([^;}]+)/g))floors.push([path.relative(src,file),m[1].trim()]);
 }
 // The shared fields' floor holds every field drawn on .ui-input or in a .ui-select box: the searchable Select's field (and so
 // the LanguagePicker's) is typed in its box and takes the box's size.
 const components=fs.readFileSync(path.join(src,"ui/styles/components.css"),"utf8");
 assert.match(components,/@media \(any-pointer: coarse\) \{ \.ui-input, \.ui-select, \.ui-textarea \{ font-size: /);
 assert.match(fs.readFileSync(path.join(src,"ui/primitives/Select.tsx"),"utf8"),/<input [^>]*className="ui-select-input"[^>]*role="combobox"/,"the searchable Select's field is its box's");
 assert.match(components,/\n\.ui-select-input \{[^}]*font: inherit;/,"and takes the box's size");
 assert.ok(floors.length>=4,"the touch overrides: "+floors.length);
 for(const [file,value] of floors)assert.match(value,/^max\(16px, var\(--sv-font-md\)\)$/,file);
 assert.doesNotMatch(fs.readFileSync(path.join(src,"features/conversation/transcript.css"),"utf8"),/max\(1rem/);
});

test(".sv-text-* line heights grow with the scale, like the tokens",()=>{
 const rules=[...base.matchAll(/\n\.sv-text-(\w+) \{([^}]*)\}/g)];
 assert.equal(rules.length,6);
 for(const [,size,body] of rules)assert.match(body,/line-height: calc\([\d.]+rem \* var\(--sv-line-k, 1\)\)/,size);
});

test("a badge's box grows with its text, never shrinks; a count on an icon follows it only a little",()=>{
 const ui=fs.readFileSync(path.join(src,"ui/styles/components.css"),"utf8").replace(/\/\*[\s\S]*?\*\//g,"");
 const rule=selector=>{const found=[...ui.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([,head])=>head.trim()===selector);assert.ok(found.length,selector);return found.map(m=>m[2]).join(" ")};
 // One scale for its type and its box: the phone's by default.
 const badge=rule(".ui-badge");
 assert.match(badge,/--badge-scale: var\(--sv-text-scale, 1\);/);
 // Each size's height is the default text size's, times the scale where that is larger (a minimum, as a button's).
 assert.match(badge,/--badge-h: calc\(24px \* max\(1, var\(--badge-scale\)\)\);/);
 assert.match(rule('.ui-badge[data-size="sm"]'),/--badge-h: calc\(20px \* max\(1, var\(--badge-scale\)\)\);/);
 const xs=rule('.ui-badge[data-size="xs"]');
 assert.match(xs,/--badge-h: calc\(16px \* max\(1, var\(--badge-scale\)\)\);/);
 assert.match(xs,/font-size: calc\(10\.5px \* var\(--badge-scale\)\);/);
 // A count's pill is as wide as tall at least, its type on the same scale: "99+" stays inside it.
 const count=rule(".ui-badge[data-count]");
 assert.match(count,/min-width: var\(--badge-h\);/);
 assert.match(count,/font-size: calc\(11px \* var\(--badge-scale\)\);/);
 // No px height of its own anywhere else in the Badge (the stage's is in em, its text's own frame).
 for(const [,head,body] of ui.matchAll(/([^{}]+)\{([^{}]*)\}/g))if(/\.ui-badge/.test(head)&&!/data-size="stage"/.test(head))assert.doesNotMatch(body,/--badge-h: [\d.]+px|(^|[\s;])height: [\d.]+px/,head.trim());
 // Nor does a feature pin one (a chip a size down says its --badge-h on the scale, host-agents.css).
 for(const file of cssFiles(src)){
  const rel=path.relative(src,file);
  if(rel.startsWith("ui"+path.sep))continue;
  const text=fs.readFileSync(file,"utf8").replace(/\/\*[\s\S]*?\*\//g,"");
  for(const [,head,body] of text.matchAll(/([^{}]+)\{([^{}]*)\}/g))if(/\.ui-badge/.test(head))assert.doesNotMatch(body,/--badge-h: [\d.]+px|(^|[\s;])(min-|max-)?height: [\d.]+px/,`${rel}: ${head.trim()}`);
 }
 // A count on an icon (ring): the icon keeps its size, so the count grows to 1.25× at most, or less where it is placed.
 assert.match(rule(".ui-badge[data-count][data-ring]"),/--badge-scale: min\(var\(--sv-text-scale, 1\), var\(--badge-scale-max, 1\.25\)\);/);
 // The conversations rail (room.css): 2 × --sidebar-lead + its 1px edge wide, clipped inside that edge; the badge starts
 // 3px past the avatars' column (--sidebar-pad + --sidebar-lead-in + 3px). Its 99+ is 21.5px of type at 11px (Inter 600,
 // measured from the font, its optical size at 14), a 5px pad each side and a 2px ring: room to its cap before the ring comes within 2px of the edge.
 const room=fs.readFileSync(path.join(src,"features/room/room.css"),"utf8").replace(/\/\*[\s\S]*?\*\//g,"");
 const px=name=>Number(room.match(new RegExp(`--${name}: (\\d+)px;`))[1]);
 const lead=px("sidebar-lead"),pad=room.match(/--sidebar-pad: var\(--sv-space-3\);/)?12:NaN;
 assert.match(room,/--sidebar-rail: calc\(2 \* var\(--sidebar-lead\) \+ 1px\);/);
 assert.match(room,/--sidebar-lead-in: calc\(var\(--sidebar-lead\) - var\(--sidebar-pad\)\);/);
 assert.match(room,/\.sidebar-heading \.conversations-badge \{[^}]*inset-inline-start: calc\(var\(--sidebar-lead-in\) \+ 3px\);/);
 const clip=2*lead,start=pad+(lead-pad)+3;
 const cap=Number(room.match(/\.sidebar-heading \.conversations-badge \{[^}]*--badge-scale-max: ([\d.]+);/)[1]);
 assert.ok(start+21.5*cap+10+2<=clip-2,`the rail's 99+ at ${cap}x keeps 2px clear of the rail's edge`);
 assert.ok(start+21.5*1.25+10+2>clip-2,"the default cap would not: the rail needs its own");
});
