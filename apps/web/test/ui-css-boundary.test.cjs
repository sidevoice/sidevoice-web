const fs=require('node:fs'),path=require('node:path'),test=require('node:test'),assert=require('node:assert/strict');
/* Feature CSS places things; it never paints them, and never restyles a component (M1 plan §3; lint/ui-rules.mjs is the
 * markup's half). Counted per file, outside src/ui and the product's own art: (1) selectors naming a module class (`.ui-…`,
 * a component restyled from outside), (2) paint declarations (colour, background, border colour and radius, shadow, type).
 * A ratchet: no file may go above its count in test/fixtures/ui-css-baseline.json, and one that goes below lowers it (run
 * with UPDATE_UI_CSS_BASELINE=1), so the counts only fall, toward 0 (M1 S5, S8). */
const web=path.resolve(__dirname,'..'),src=path.join(web,'src');
const BASELINE=path.join(__dirname,'fixtures/ui-css-baseline.json');
const ROOTS=['features','app','call-controls','styles'];
// The creature, the stage and the balloon are drawn: their sheets paint by nature.
const ART=new Set(['styles/call.css','styles/bichos.css','features/call/call-view.css','features/call/stage-voice.css','features/call/lit-text.css','features/conversation/voice-bars.css']);
const PAINT=/^(color|background(-[a-z]+)?|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?-color|border(-[a-z]+)*-radius|box-shadow|font(-[a-z]+)?|line-height|letter-spacing|text-transform|outline-color)$/;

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
});

test('feature CSS only falls: no file restyles a component or paints more than its baseline, and one that does less lowers it',()=>{
 const now=measure();
 if(process.env.UPDATE_UI_CSS_BASELINE){fs.writeFileSync(BASELINE,JSON.stringify(now,null,1)+'\n');return}
 const baseline=JSON.parse(fs.readFileSync(BASELINE,'utf8'));
 const above=[],below=[];
 for(const [file,c] of Object.entries(now)){
  const b=baseline[file]??{uiSelectors:0,paint:0};
  for(const key of ['uiSelectors','paint']){if(c[key]>b[key])above.push(`${file}: ${key} ${c[key]} > ${b[key]}`);else if(c[key]<b[key])below.push(`${file}: ${key} ${c[key]} < ${b[key]}`)}
 }
 for(const file of Object.keys(baseline))if(!now[file])below.push(`${file}: now 0 (or gone)`);
 assert.deepEqual(above,[],'feature CSS places things, never paints them or restyles a component: use the component, its props, or a token in src/ui');
 assert.deepEqual(below,[],'fewer than the baseline: lower it (UPDATE_UI_CSS_BASELINE=1 node --test test/ui-css-boundary.test.cjs)');
});
