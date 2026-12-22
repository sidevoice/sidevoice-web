const fs=require("node:fs"),path=require("node:path"),test=require("node:test"),assert=require("node:assert/strict");

/* Under the finger as an app: no hover that sticks after a tap, no grey flash, no page rubber band, no text selection on
 * the chrome. Hover is for where something hovers, in every sheet — the call card's and the design system's pages too
 * (S7: a hover rule is hover-capable only, everywhere) — and it is subtle: the theme's neutral wash or a firmer edge on the
 * control itself, never the accent's fill on a control that is not already wearing it (operator, 2026-12-01). */

const src=path.join(__dirname,"../src");
function cssFiles(dir){
 return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
  const full=path.join(dir,entry.name);
  return entry.isDirectory()?cssFiles(full):entry.name.endsWith(".css")?[full]:[];
 });
}

/** Every rule naming :hover in `file`: its selector, its declarations and its line. */
function hoverRules(file){
 const text=fs.readFileSync(file,"utf8").replace(/\/\*[\s\S]*?\*\//g,m=>m.replace(/[^\n]/g," "));
 const found=[],stack=[];let buffer="",line=1,start=1,open=null;
 for(const char of text){
  if(char==="\n")line++;
  if(char==="{"){
   const selector=buffer.trim().replace(/\s+/g," ");
   if(/:hover/.test(selector)&&!selector.startsWith("@"))open={where:`${path.relative(src,file)}:${start}`,selector,body:"",depth:stack.length};
   stack.push(selector);buffer="";continue;
  }
  if(char==="}"){stack.pop();if(open&&stack.length===open.depth){found.push({...open,body:open.body+buffer});open=null;}buffer="";continue;}
  if(char===";"){if(open)open.body+=buffer+";";buffer="";continue;}
  if(!buffer.trim())start=line;
  buffer+=char;
 }
 return found;
}

/** Every selector that names :hover and is not inside an @media (hover: hover), with its file and line. */
function unguardedHovers(file){
 const text=fs.readFileSync(file,"utf8").replace(/\/\*[\s\S]*?\*\//g,m=>m.replace(/[^\n]/g," "));
 const found=[],stack=[];let buffer="",line=1,start=1;
 for(const char of text){
  if(char==="\n")line++;
  if(char==="{"){
   const selector=buffer.trim().replace(/\s+/g," ");
   if(/:hover/.test(selector)&&!stack.some(outer=>/hover:\s*hover/.test(outer)))found.push(`${path.relative(src,file)}:${start} ${selector}`);
   stack.push(selector);buffer="";continue;
  }
  if(char==="}"){stack.pop();buffer="";continue;}
  if(char===";"){buffer="";continue;}
  if(!buffer.trim())start=line;
  buffer+=char;
 }
 return found;
}

test("a hover style never sticks after a tap: every :hover is under @media (hover: hover)",()=>{
 assert.deepEqual(cssFiles(src).flatMap(unguardedHovers),[]);
});

test("hover is subtle: no hover rule lays the accent's fill on a control that is not already wearing it",()=>{
 // The accent as a fill on hover is a control's own fill stepping (primary and tonal, a chosen row, a pressed chip, a switch on, an open menu's
 // ⋮, the current page, an IconButton that is on: `ui-icon-button--on`) or a menu's highlight (Menu, T12); anything else hovered gets
 // the neutral wash or a firmer edge.
 const OWN=/primary|tonal|icon-button--on|\[data-selected\]|\[aria-pressed="?true"?\]|\[aria-checked="?true"?\]|\[aria-current|\[aria-expanded="?true"?\]|\[open\]|menu-item|#stats-open/;
 const ACCENT_FILL=/(^|;)\s*(background(-color|-image)?|--b-bg|--chip-bg)\s*:[^;]*var\(--sv-accent(-soft)?(-hover|-active)?\)/;
 const offenders=cssFiles(src).flatMap(hoverRules).filter(rule=>ACCENT_FILL.test(rule.body)&&!rule.selector.split(/,(?![^()]*\))/).every(part=>!/:hover/.test(part)||OWN.test(part)))
  .map(rule=>`${rule.where} ${rule.selector}`);
 assert.deepEqual(offenders,[]);
});

const app=fs.readFileSync(path.join(src,"styles/app.css"),"utf8").replace(/\s+/g," ");

test("the page takes no tap highlight, no rubber band and no text inflation",()=>{
 assert.match(app,/html \{ -webkit-tap-highlight-color: transparent; overscroll-behavior: none; -webkit-text-size-adjust: 100%; text-size-adjust: 100%; \}/);
});

test("where nothing hovers, the chrome is not selectable and what is typed or said is",()=>{
 const touch=/@media \(hover: none\) and \(pointer: coarse\) \{(.*?)\}\s*\}/.exec(app);
 assert.ok(touch,"a block for touch screens");
 assert.match(touch[1],/body \{ -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; \}/);
 assert.match(touch[1],/:is\(input, textarea, [^)]*\.chat-bubble[^)]*\) \{ -webkit-user-select: text; user-select: text;/);
});
