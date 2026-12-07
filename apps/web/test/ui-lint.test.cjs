const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
// The web draws through the components module (lint/ui-rules.mjs): a fixture for each pattern each rule catches, and for what
// it leaves alone; the exceptions list held to its caps; and the host rules still firing beside these (a core rule set again
// for the same files would have replaced theirs).
const web=path.resolve(__dirname,'..');
const load=async()=>{
 const {Linter}=require('eslint');
 const {uiRulesWith}=await import('../lint/ui-rules.mjs');
 const {UI_EXCEPTIONS}=await import('../lint/ui-exceptions.mjs');
 const {default:config}=await import('../eslint.config.mjs');
 return {Linter,uiRulesWith,UI_EXCEPTIONS,config};
};
async function lint(code,filename,exceptions=[]){
 const {Linter,uiRulesWith}=await load();
 return new Linter({configType:'flat',cwd:web}).verify(code,uiRulesWith(exceptions),{filename}).filter(m=>m.ruleId).map(m=>({rule:m.ruleId,message:m.message,severity:m.severity}));
}
const rules=async(code,filename,exceptions)=>(await lint(code,filename,exceptions)).map(m=>m.rule);

const FEATURE='src/features/example/Example.tsx';
const STORY='src/features/example/Example.stories.tsx';
const TEST='src/features/example/Example.test.tsx';
const PRIMITIVE='src/ui/primitives/Example.tsx';

// Outside src/ui, the module only through its doors.
const outside=[
 ['a relative import into the module','import { Button } from "../../ui/primitives/Button";'],
 ['a relative import of a tier\'s index','import { Button } from "../../ui/primitives";'],
 ['a relative import of the root index','import { cn } from "../../ui";'],
 ['a relative import of the module\'s CSS','import "../../ui/styles/index.css";'],
 ['a deep path under the doors','import { Button } from "@sidevoice/ui/primitives/Button";'],
 ['a door that is not one','import { cn } from "@sidevoice/ui/lib/cn";'],
 ['a re-export from inside the module','export { Button } from "../../ui/primitives/Button";'],
 ['a re-export of everything inside','export * from "../../ui/primitives/Button";'],
 ['a dynamic import inside','const m = await import("../../ui/icons/Icons");'],
 ['require inside','const m = require("../../ui/lib/cn");'],
 ['a glob of the module\'s files','const all = import.meta.glob("../../ui/primitives/*.tsx");'],
 ['a glob in a list','const all = import.meta.glob(["../../ui/**/*.ts"], { eager: true });'],
 ['a type that names a file inside','type P = import("../../ui/primitives/Button").ButtonProps;'],
 ['the old components/ui','import { Button } from "../../components/ui/Button";'],
 ['a path from the web\'s root, as Vite reads it','import { Button } from "/src/ui/primitives/Button.tsx";'],
 ['a glob from the web\'s root','const all = import.meta.glob("/src/ui/**/*.tsx");'],
 ['a glob\'s exclusion inside the module','const all = import.meta.glob(["../*.tsx", "!../../ui/primitives/*.tsx"]);'],
 ['Radix directly','import * as Popover from "@radix-ui/react-popover";'],
 ['cmdk directly','import { Command } from "cmdk";'],
 ['cva directly','import { cva } from "class-variance-authority";'],
 ['the QR encoder directly','import { encode } from "uqr";'],
];
const doors=[
 ['the primitives\' door','import { Button } from "@sidevoice/ui/primitives";'],
 ['the composites\' door','import { ConfirmDialog } from "@sidevoice/ui/composites";'],
 ['the icons\' door','import * as Icons from "@sidevoice/ui/icons";'],
 ['the root door','import { cn, configureUi } from "@sidevoice/ui";'],
 ['the stylesheet\'s door','import "@sidevoice/ui/styles.css";'],
 ['a glob that reads the module\'s files as text (catalogue.test.ts)','const sources = import.meta.glob("../../ui/primitives/*.tsx", { query: "?raw", import: "default", eager: true });'],
 ['the app\'s own modules','import { host } from "../../host"; import { translator } from "../../i18n/translator";'],
];
for(const [name,code] of outside)test(`boundary, outside src/ui: ${name}`,async()=>{
 const found=await lint(code,FEATURE);
 assert.deepEqual(found.map(m=>m.rule),['ui/boundary']);
 assert.equal(found[0].severity,2,'an error');
});
for(const [name,code] of doors)test(`boundary, outside src/ui, allowed: ${name}`,async()=>assert.deepEqual(await rules(code,FEATURE),[]));
test('boundary: a story reaches the module through its doors too',async()=>assert.deepEqual(await rules('import { Button } from "../../ui/primitives/Button";',STORY),['ui/boundary']));
test('boundary: the lab door (the catalogue\'s tools) only from src/design-system, a story or a test, never from what the app builds',async()=>{
 const code='import { QrCodeLab } from "@sidevoice/ui/lab";';
 const found=await lint(code,FEATURE);
 assert.deepEqual(found.map(m=>[m.rule,m.severity]),[['ui/boundary',2]]);
 assert.match(found[0].message,/catalogue/);
 assert.deepEqual(await rules(code,'src/app/App.tsx'),['ui/boundary']);
 assert.deepEqual(await rules('const lab = await import("@sidevoice/ui/lab");',FEATURE),['ui/boundary']);
 for(const allowed of [STORY,TEST,'src/design-system/QrCodeEditor.stories.tsx','src/design-system/qr-editor.ts'])assert.deepEqual(await rules(code,allowed),[],allowed);
 // Inside the module, no tier uses the lab; the lab uses the tiers below it.
 assert.deepEqual(await rules('import { QrCodeLab } from "../lab/QrCodeLab";',PRIMITIVE),['ui/boundary']);
 assert.deepEqual(await rules('import { QrCode } from "../primitives/QrCode"; import { SidevoiceTile } from "../icons/Icons";','src/ui/lab/Example.tsx'),[]);
});
test('boundary: a test may use Radix itself, but not a path into the module',async()=>{
 assert.deepEqual(await rules('import * as Popover from "@radix-ui/react-popover";',TEST),[]);
 assert.deepEqual(await rules('import { Button } from "../../ui/primitives/Button";',TEST),['ui/boundary']);
});

// Inside, the module names nothing above itself.
const inside=[
 ['the host','import { host } from "../../host";'],
 ['the translator','import { translator } from "../../i18n/translator";'],
 ['the app\'s state','import { recordingShortcut } from "../../state/shortcuts";'],
 ['a feature','import { ModelPrepare } from "../../features/settings/ModelPrepare";'],
 ['a feature\'s stylesheet','import "../../features/settings/settings.css";'],
 ['the app\'s lib','import { startMotion } from "../../lib/motion";'],
 ['its own door','import { Button } from "@sidevoice/ui/primitives";'],
 ['its own root door','import { cn } from "@sidevoice/ui";'],
 ['a composite, from a primitive','import { ConfirmDialog } from "../composites/ConfirmDialog";'],
 ['a package the module does not depend on','import { create } from "zustand";'],
 ['the engine','import type { ModelBuild } from "@sidevoice/engine";'],
 ['a dynamic import out','const m = import("../../host");'],
 ['require out','const m = require("../../i18n/translator");'],
 ['a path out from the web\'s root','import { host } from "/src/host/index.ts";'],
 ['a glob out','const all = import.meta.glob("../../features/**/*.tsx");'],
 ['a glob of something that is not a path','const all = import.meta.glob("some-package/*");'],
];
for(const [name,code] of inside)test(`boundary, inside src/ui: ${name}`,async()=>assert.deepEqual(await rules(code,PRIMITIVE),['ui/boundary']));
const insideAllowed=[
 ['a sibling primitive','import { Button } from "./Button";'],
 ['an icon','import { CloseIcon } from "../icons/Icons";'],
 ['a helper','import { cn } from "../lib/cn";'],
 ['the module\'s words','import { uiText } from "../text";'],
 ['React and Radix','import { useState } from "react"; import { createPortal } from "react-dom"; import * as P from "@radix-ui/react-popover";'],
 ['the libraries it wraps','import { cva } from "class-variance-authority"; import { clsx } from "clsx"; import { Command } from "cmdk"; import { encode } from "uqr";'],
];
for(const [name,code] of insideAllowed)test(`boundary, inside src/ui, allowed: ${name}`,async()=>assert.deepEqual(await rules(code,PRIMITIVE),[]));
test('boundary, inside: an icon uses no primitive; a composite uses primitives; lib uses no icon',async()=>{
 assert.deepEqual(await rules('import { Button } from "../primitives/Button";','src/ui/icons/Icons.tsx'),['ui/boundary']);
 assert.deepEqual(await rules('import { Button } from "../primitives/Button"; import { CloseIcon } from "../icons/Icons";','src/ui/composites/Example.tsx'),[]);
 assert.deepEqual(await rules('import { CloseIcon } from "../icons/Icons";','src/ui/lib/example.ts'),['ui/boundary']);
});
test('boundary, inside: a story may use Storybook, a test its runner and src/test\'s helpers, and neither the app',async()=>{
 assert.deepEqual(await rules('import type { Meta } from "@storybook/react-vite"; import { fn } from "storybook/test";','src/ui/primitives/Example.stories.tsx'),[]);
 assert.deepEqual(await rules('import { expect } from "vitest"; import { render } from "@testing-library/react"; import { readFileSync } from "node:fs"; import { chooseOption } from "../../test/select";','src/ui/primitives/Example.test.tsx'),[]);
 assert.deepEqual(await rules('import { translator } from "../../i18n/translator";','src/ui/primitives/Example.stories.tsx'),['ui/boundary']);
 assert.deepEqual(await rules('import { host } from "../../host";','src/ui/primitives/Example.test.tsx'),['ui/boundary']);
 assert.deepEqual(await rules('import { create } from "zustand";','src/ui/primitives/Example.stories.tsx'),['ui/boundary']);
});

test('the web is the same wherever ESLint starts: from the repository\'s root, a module file is inside and an exception still holds',async()=>{
 const {Linter,uiRulesWith}=await load();
 const root=path.resolve(web,'../..');
 const linter=new Linter({configType:'flat',cwd:root});
 // The config's globs are the web's (as eslint.config.mjs found from the web, or passed with -c from the root).
 const verify=(code,file,exceptions=[])=>linter.verify(code,uiRulesWith(exceptions).map(c=>({...c,basePath:web})),{filename:path.join(web,file)}).filter(m=>m.ruleId).map(m=>m.ruleId);
 assert.deepEqual(verify('import { host } from "../../host";',FEATURE.replace('Example.tsx','Other.tsx')).length,0,'a feature may import the host');
 assert.deepEqual(verify('import { cva } from "class-variance-authority"; import { cn } from "../lib/cn";',PRIMITIVE),[]);
 assert.deepEqual(verify('import { host } from "../../host";',PRIMITIVE),['ui/boundary']);
 assert.deepEqual(verify('import * as P from "@radix-ui/react-popover";',FEATURE,[{file:FEATURE,rule:'ui/boundary',max:1,reason:'a fixture'}]),[]);
});

// The markup rules: errors (M1 S7), reported outside src/ui, stories included, tests not.
const jsx=(body)=>`export const X = () => ${body};`;
const controls=['button','input','select','textarea','option','optgroup','dialog','details','summary','progress','meter','a','kbd','hr','svg'];
for(const tag of controls)test(`no-raw-control: <${tag}>`,async()=>{
 const found=await lint(jsx(`<${tag} />`),FEATURE);
 assert.deepEqual(found.map(m=>m.rule),['ui/no-raw-control']);
 assert.equal(found[0].severity,2,'an error');
});
const ROLES=['button','link','switch','checkbox','radio','radiogroup','tab','tablist','tabpanel','menu','menuitem','option','listbox','combobox','slider','dialog','alertdialog','tooltip','progressbar','meter','separator'];
for(const role of ROLES)test(`no-raw-control: role="${role}" on markup`,async()=>assert.deepEqual(await rules(jsx(`<div role="${role}" />`),FEATURE),['ui/no-raw-control']));
test('no-raw-control: a role chosen by a condition',async()=>assert.deepEqual(await rules(jsx('<div role={open ? "dialog" : undefined} />'),FEATURE),['ui/no-raw-control']));
test('no-raw-control: a tab stop on markup; a place focus is sent to (-1) is not one',async()=>{
 assert.deepEqual(await rules(jsx('<div tabIndex={0} />'),FEATURE),['ui/no-raw-control']);
 assert.deepEqual(await rules(jsx('<div tabIndex={open ? 0 : -1} />'),FEATURE),['ui/no-raw-control']);
 assert.deepEqual(await rules(jsx('<section tabIndex={-1} />'),FEATURE),[]);
});
test('no-raw-control: a click or a key on markup',async()=>{
 assert.deepEqual(await rules(jsx('<div onClick={close} />'),FEATURE),['ui/no-raw-control']);
 assert.deepEqual(await rules(jsx('<span onKeyDown={move} />'),FEATURE),['ui/no-raw-control']);
});
test('no-raw-control: injected HTML, and a control made with createElement',async()=>{
 assert.deepEqual(await rules(jsx('<div dangerouslySetInnerHTML={{ __html: svg }} />'),FEATURE),['ui/no-raw-control']);
 assert.deepEqual(await rules('const b = document.createElement("button");',FEATURE),['ui/no-raw-control']);
 assert.deepEqual(await rules('const b = document.createElement("div");',FEATURE),[]);
});
test('no-raw-control: a hand-made control is said once, with its handlers and its role',async()=>{
 assert.deepEqual(await rules(jsx('<button role="switch" tabIndex={0} onClick={go} />'),FEATURE),['ui/no-raw-control']);
});
test('no-raw-control: the message names the component to use',async()=>{
 assert.match((await lint(jsx('<button />'),FEATURE))[0].message,/Button or IconButton/);
 assert.match((await lint(jsx('<dialog />'),FEATURE))[0].message,/Dialog/);
});
test('no-raw-control: components, layout markup, the module itself and tests are left alone',async()=>{
 assert.deepEqual(await rules(jsx('<Button onClick={go}><div className="row"><span>{name}</span></div></Button>'),FEATURE),[]);
 assert.deepEqual(await rules(jsx('<button onClick={go} />'),PRIMITIVE),[]);
 assert.deepEqual(await rules(jsx('<button onClick={go} />'),TEST),[]);
 assert.deepEqual(await rules(jsx('<button onClick={go} />'),'src/test/helpers.tsx'),[]);
 assert.deepEqual(await rules(jsx('<button />'),STORY),['ui/no-raw-control']);
});

test('no-native-title: a title on markup; an iframe\'s title is its name; a component\'s title is its prop',async()=>{
 assert.deepEqual(await rules(jsx('<span title="Full name" />'),FEATURE),['ui/no-native-title']);
 assert.deepEqual(await rules(jsx('<div title={name} />'),STORY),['ui/no-native-title']);
 assert.deepEqual(await rules(jsx('<iframe title="Preview" />'),FEATURE),[]);
 assert.deepEqual(await rules(jsx('<Dialog title="Settings" />'),FEATURE),[]);
});

test('no-ui-class: a module class in a className, written any way; a class that only contains ui- is not one',async()=>{
 assert.deepEqual(await rules(jsx('<div className="ui-card" />'),FEATURE),['ui/no-ui-class']);
 assert.deepEqual(await rules(jsx('<div className="row ui-row-label" />'),FEATURE),['ui/no-ui-class']);
 assert.deepEqual(await rules(jsx('<div className={`a ${b} ui-section`} />'),FEATURE),['ui/no-ui-class']);
 assert.deepEqual(await rules(jsx('<div className={cn("a", open && "ui-spinner")} />'),FEATURE),['ui/no-ui-class']);
 assert.deepEqual(await rules(jsx('<div className={open ? "ui-nav-item" : "x"} />'),STORY),['ui/no-ui-class']);
 assert.deepEqual(await rules(jsx('<div className="ui-a ui-b" />'),FEATURE),['ui/no-ui-class','ui/no-ui-class']);
 assert.deepEqual(await rules(jsx('<div className="sv-ui-thing gui-x" />'),FEATURE),[]);
 assert.deepEqual(await rules(jsx('<div className="ui-card" />'),PRIMITIVE),[]);
});

test('no-raw-text: words straight in markup, and a text element',async()=>{
 assert.deepEqual(await rules(jsx('<div>Hello</div>'),FEATURE),['ui/no-raw-text']);
 assert.deepEqual(await rules(jsx('<span>{"Hello"}</span>'),FEATURE),['ui/no-raw-text']);
 assert.deepEqual(await rules(jsx('<div>{t("room.title")}</div>'),FEATURE),['ui/no-raw-text']);
 assert.deepEqual(await rules(jsx('<div>{`${n} more`}</div>'),FEATURE),['ui/no-raw-text']);
 for(const tag of ['p','h1','h2','h3','h4','h5','h6','strong','em','b','i','small','label','code','pre','blockquote','mark','abbr','figcaption','legend','dt','dd'])
  assert.deepEqual(await rules(jsx(`<${tag}>{name}</${tag}>`),FEATURE),['ui/no-raw-text'],tag);
});
test('no-raw-text: a text element is said once, not again for its words',async()=>assert.deepEqual(await rules(jsx('<p>Hello</p>'),FEATURE),['ui/no-raw-text']));
test('no-raw-text: words given to a component, a value, blank space, stories, tests and the module are left alone',async()=>{
 assert.deepEqual(await rules(jsx('<div className="row"><Text>Hello</Text>{count}{"  "}</div>'),FEATURE),[]);
 assert.deepEqual(await rules(jsx('<Button>{t("ok")}</Button>'),FEATURE),[]);
 assert.deepEqual(await rules(jsx('<p>Caption</p>'),STORY),[]);
 assert.deepEqual(await rules(jsx('<p>Caption</p>'),TEST),[]);
 assert.deepEqual(await rules(jsx('<p>Hello</p>'),PRIMITIVE),[]);
});

// The exceptions: a file keeps up to its cap, quietly; one more and every one is reported.
test('an exception keeps a file quiet up to its cap, and lets every one out past it',async()=>{
 const two=jsx('<div><button /><button /></div>'),three=jsx('<div><button /><button /><button /></div>');
 const exceptions=[{file:FEATURE,rule:'ui/no-raw-control',max:2,reason:'a fixture'}];
 assert.deepEqual(await rules(two,FEATURE,exceptions),[]);
 assert.deepEqual(await rules(three,FEATURE,exceptions),['ui/no-raw-control','ui/no-raw-control','ui/no-raw-control']);
 // Only that file, and only that rule.
 assert.deepEqual(await rules(two,'src/features/example/Other.tsx',exceptions),['ui/no-raw-control','ui/no-raw-control']);
 assert.deepEqual(await rules(jsx('<div><button title="x" /></div>'),FEATURE,exceptions),['ui/no-native-title']);
 // The boundary too, at error.
 const radix=[{file:FEATURE,rule:'ui/boundary',max:1,reason:'a fixture'}];
 assert.deepEqual(await rules('import * as P from "@radix-ui/react-popover";',FEATURE,radix),[]);
 assert.deepEqual(await rules('import * as P from "@radix-ui/react-popover"; import { Command } from "cmdk";',FEATURE,radix),['ui/boundary','ui/boundary']);
});

// Adding an entry is a decision: this number goes up in the same change, with the entry and its reason.
const MAX_ENTRIES=50;
test('every exception gives its reason, names a file that exists, keeps at least one and no more than its cap, once',async()=>{
 const {Linter,uiRulesWith,UI_EXCEPTIONS}=await load();
 assert.ok(UI_EXCEPTIONS.length<=MAX_ENTRIES,`${UI_EXCEPTIONS.length} exceptions, the list holds ${MAX_ENTRIES}: fix the code instead, or raise the cap on purpose`);
 const keys=UI_EXCEPTIONS.map(e=>`${e.file} ${e.rule}`);
 assert.deepEqual(keys.filter((k,i)=>keys.indexOf(k)!==i),[],'one entry per file and rule');
 const problems=[];
 for(const e of UI_EXCEPTIONS){
  if(!e.reason||!String(e.reason).trim())problems.push(`${e.file} ${e.rule}: no reason`);
  if(!Number.isInteger(e.max)||e.max<1)problems.push(`${e.file} ${e.rule}: max must be a count ≥ 1`);
  const full=path.join(web,e.file);
  if(!fs.existsSync(full)){problems.push(`${e.file}: gone (delete its exception)`);continue}
  const count=new Linter({configType:'flat',cwd:web}).verify(fs.readFileSync(full,'utf8'),uiRulesWith([]),{filename:e.file}).filter(m=>m.ruleId===e.rule).length;
  if(count===0)problems.push(`${e.file} ${e.rule}: keeps none now (delete its exception)`);
  if(count>e.max)problems.push(`${e.file} ${e.rule}: ${count} > its cap ${e.max}`);
  if(count<e.max)problems.push(`${e.file} ${e.rule}: ${count} < its cap ${e.max} (lower it)`);
 }
 assert.deepEqual(problems,[]);
});

// The trap these rules are written around: the host rules still fire on the combined config, beside the ui rules.
test('the combined config (eslint.config.mjs) still runs every host rule, and the ui rules beside them',async()=>{
 const {Linter,config}=await load();
 const found=new Linter({configType:'flat',cwd:web}).verify([
  'import { nativeHost } from "../host/native";',
  'const host = window.__sidevoiceHost;',
  'const agent = navigator.userAgent;',
  'import { Button } from "../ui/primitives/Button";',
  'export const X = () => <button title="x">Hi</button>;',
 ].join('\n'),config,{filename:'src/features/x.tsx'}).map(m=>m.ruleId);
 for(const rule of ['no-restricted-imports','no-restricted-syntax','host/navigator','ui/boundary','ui/no-raw-control','ui/no-native-title'])assert.ok(found.includes(rule),`${rule} fires: ${found.join(', ')}`);
 // And in the module itself, which the host rules cover as well.
 const inUi=new Linter({configType:'flat',cwd:web}).verify('const agent = navigator.userAgent;\nimport { host } from "../../host";',config,{filename:'src/ui/primitives/X.tsx'}).map(m=>m.ruleId);
 assert.ok(inUi.includes('host/navigator')&&inUi.includes('ui/boundary'),inUi.join(', '));
});

test('npm run lint fails on a warning too: --max-warnings 0, and no --quiet (which hides warnings, so none would count)',()=>{
 const {lint}=JSON.parse(fs.readFileSync(path.join(web,'package.json'),'utf8')).scripts;
 assert.match(lint,/^eslint\b.*--max-warnings[ =]0\b/,lint);
 assert.doesNotMatch(lint,/--quiet\b/,lint);
});

test('every ui rule is an error in the config npm run lint runs (M1 S7): CI fails on any of them',async()=>{
 const {Linter,config}=await load();
 for(const [code,rule] of [
  ['import { Button } from "../ui/primitives/Button";','ui/boundary'],
  ['export const X = () => <button />;','ui/no-raw-control'],
  ['export const X = () => <span title="x" />;','ui/no-native-title'],
  ['export const X = () => <div className="ui-card" />;','ui/no-ui-class'],
  ['export const X = () => <p>{name}</p>;','ui/no-raw-text'],
 ]){
  const found=new Linter({configType:'flat',cwd:web}).verify(code,config,{filename:'src/features/x.tsx'}).filter(m=>m.ruleId===rule);
  assert.deepEqual(found.map(m=>m.severity),[2],rule);
 }
});

test('no comment switches a ui rule off',async()=>{
 const {Linter,config}=await load();
 const found=new Linter({configType:'flat',cwd:web}).verify('/* eslint-disable */\n// eslint-disable-next-line ui/boundary\nimport { Button } from "../ui/primitives/Button"; // eslint-disable-line',config,{filename:'src/features/x.tsx'}).map(m=>m.ruleId);
 assert.ok(found.includes('ui/boundary'),found.join(', '));
});
