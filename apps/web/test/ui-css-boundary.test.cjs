const fs=require('node:fs'),path=require('node:path'),test=require('node:test'),assert=require('node:assert/strict');
/* Feature CSS places things; it never paints them, and never restyles a component (M1 plan §3; lint/ui-rules.mjs is the
 * markup's half). Counted per file, outside src/ui and the product's own art: (1) selectors naming a module class (`.ui-…`,
 * a component restyled from outside), (2) paint declarations (colour, background, border colour and radius, shadow, type).
 * A ratchet: no file may go above its count in test/fixtures/ui-css-baseline.json, and one that goes below lowers it (run
 * with UPDATE_UI_CSS_BASELINE=1, which only ever lowers a count and adds no file), so the counts only fall, toward 0 (M1
 * S5, S8). Raising one is an edit of the baseline by hand, in review. */
const web=path.resolve(__dirname,'..'),src=path.join(web,'src');
const BASELINE=path.join(__dirname,'fixtures/ui-css-baseline.json');
const ROOTS=['features','app','call-controls','styles'];
// The creature, the stage and the balloon are drawn: their sheets paint by nature.
const ART=new Set(['styles/call.css','styles/bichos.css','features/call/call-view.css','features/call/stage-voice.css','features/call/lit-text.css','features/conversation/voice-bars.css']);
// Paint: colour (and the shorthands that carry one: border, its sides, outline, text-decoration), fill, radius, shadow, type.
const PAINT=/^(color|background(-[a-z]+)?|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?|border(-[a-z]+)*-radius|box-shadow|outline(-color)?|text-decoration(-color)?|fill|stroke|font(-[a-z]+)?|line-height|letter-spacing|text-transform)$/;

const files=dir=>fs.existsSync(dir)?fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name)):e.name.endsWith('.css')?[path.join(dir,e.name)]:[]):[];
/** A stylesheet's count: selectors naming a module class, and paint declarations, inside @media and the like too. */
function count(css){
 const text=css.replace(/\/\*[\s\S]*?\*\//g,'');
 let uiSelectors=0,paint=0,i=0;
 const block=(end)=>{
  let prelude='';
  while(i<text.length){
   const c=text[i++];
   if(c==='{'){
    const head=prelude.trim();prelude='';
    if(head.startsWith('@')){ if(/^@(media|supports|container|layer|scope)/.test(head))block(); else skip(); }
    else if(/^(from|to|\d+%)/.test(head)&&end==='keyframes'){ skip(); }
    else{ uiSelectors+=(head.match(/\.ui-[\w-]+/g)||[]).length; body(); }
   }else if(c==='}'){return}
   else if(c===';'&&prelude.trim().startsWith('@')){prelude=''}
   else prelude+=c;
  }
 };
 const skip=()=>{let depth=1;while(i<text.length&&depth){const c=text[i++];if(c==='{')depth++;else if(c==='}')depth--}};
 const body=()=>{let decl='',depth=0;while(i<text.length){const c=text[i++];if(c==='{'){depth++;decl+=c;continue}if(c==='}'){if(depth===0){take(decl);return}depth--;decl+=c;continue}if(c===';'&&depth===0){take(decl);decl='';continue}decl+=c}};
 const take=d=>{const m=d.trim().match(/^([a-z-]+)\s*:/);if(m&&PAINT.test(m[1]))paint++};
 block();
 return {uiSelectors,paint};
}
function measure(){
 const out={};
 for(const root of ROOTS)for(const file of files(path.join(src,root))){
  const rel=path.relative(src,file).split(path.sep).join('/');
  if(ART.has(rel))continue;
  const c=count(fs.readFileSync(file,'utf8'));
  if(c.uiSelectors||c.paint)out[rel]=c;
 }
 return Object.fromEntries(Object.entries(out).sort(([a],[b])=>a.localeCompare(b)));
}

test('counting: a module class in a selector, and paint, inside @media too; keyframes and custom properties are not paint',()=>{
 assert.deepEqual(count('.a .ui-row, .ui-card > .b { color: red; --x: blue; display: grid; border-radius: 4px; } @media (x) { .ui-dot { background: none; font: 600 1em a; } } @keyframes k { from { color: red } to { color: blue } }'),{uiSelectors:3,paint:4});
 assert.deepEqual(count('.a { border-top-color: red; border-start-end-radius: 2px; line-height: 1; box-shadow: none; }'),{uiSelectors:0,paint:4});
 assert.deepEqual(count('.a { border: 1px solid red; border-inline-start: 0; outline: 2px solid; text-decoration: underline; fill: red; stroke: none; border-width: 1px; outline-offset: 2px; }'),{uiSelectors:0,paint:6});
});

test('feature CSS only falls: no file restyles a component or paints more than its baseline, and one that does less lowers it',()=>{
 const now=measure();
 const baseline=JSON.parse(fs.readFileSync(BASELINE,'utf8'));
 if(process.env.UPDATE_UI_CSS_BASELINE){
  // Lower only: a file's count may fall to what it is now, never rise; a file the baseline does not hold stays out (and fails).
  const lowered=Object.fromEntries(Object.entries(baseline).flatMap(([file,b])=>{const c=now[file]??{uiSelectors:0,paint:0};const next={uiSelectors:Math.min(b.uiSelectors,c.uiSelectors),paint:Math.min(b.paint,c.paint)};return next.uiSelectors||next.paint?[[file,next]]:[]}));
  fs.writeFileSync(BASELINE,JSON.stringify(lowered,null,1)+'\n');
 }
 const held=process.env.UPDATE_UI_CSS_BASELINE?JSON.parse(fs.readFileSync(BASELINE,'utf8')):baseline;
 const above=[],below=[];
 for(const [file,c] of Object.entries(now)){
  const b=held[file]??{uiSelectors:0,paint:0};
  for(const key of ['uiSelectors','paint']){if(c[key]>b[key])above.push(`${file}: ${key} ${c[key]} > ${b[key]}`);else if(c[key]<b[key])below.push(`${file}: ${key} ${c[key]} < ${b[key]}`)}
 }
 for(const file of Object.keys(held))if(!now[file])below.push(`${file}: now 0 (or gone)`);
 assert.deepEqual(above,[],'feature CSS places things, never paints them or restyles a component: use the component, its props, or a token in src/ui');
 assert.deepEqual(below,[],'fewer than the baseline: lower it (UPDATE_UI_CSS_BASELINE=1 node --test test/ui-css-boundary.test.cjs)');
});
