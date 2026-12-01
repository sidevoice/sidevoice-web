const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
// The components module's doors are spelled in four places: vite.config.ts (the bundler, Storybook and vitest), tsconfig.app.json
// (the typecheck), lint/ui-rules.mjs (the boundary) and the controller test's loader (test/room-session-controller.test.cjs,
// which loads translator.ts and its import of the module by hand). They say the same five, to the same files.
const web=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(web,file),'utf8');

function vite(){
 const source=read('vite.config.ts');
 return Object.fromEntries([...source.matchAll(/\{ find: \/\^(.+?)\$\/, replacement: door\("([^"]+)"\) \}/g)]
  .map(([,find,file])=>[find.replace(/\\(.)/g,'$1'),'src/ui/'+file]));
}
function tsconfig(){
 const {paths}=JSON.parse(read('tsconfig.app.json')).compilerOptions;
 return Object.fromEntries(Object.entries(paths).filter(([spec])=>spec.startsWith('@sidevoice/ui')).map(([spec,[file]])=>[spec,file.replace(/^\.\//,'')]));
}

test('vite, the typecheck and the lint name the same five doors, to the same files, and each file exists',async()=>{
 const {UI_DOORS}=await import('../lint/ui-rules.mjs');
 const fromVite=vite(),fromTs=tsconfig();
 assert.deepEqual(Object.keys(fromVite).sort(),[...UI_DOORS].sort(),'vite.config.ts against lint/ui-rules.mjs');
 assert.deepEqual(fromTs,fromVite,'tsconfig.app.json paths against vite.config.ts');
 for(const file of Object.values(fromVite))assert.ok(fs.existsSync(path.join(web,file)),file);
});

test('the controller test loads the module\'s words where translator.ts imports them from, and they export what it imports',()=>{
 const loader=read('test/room-session-controller.test.cjs');
 assert.match(loader,/'@sidevoice\/ui':'UiText'/);
 assert.match(loader,/UiText:sourceRoot\+'\/ui\/text\.ts'/);
 const translator=read('src/i18n/translator.ts');
 const imported=translator.match(/import \{([^}]*)\} from "@sidevoice\/ui";/)[1].split(',').map(s=>s.trim()).filter(s=>s&&!s.startsWith('type '));
 const text=read('src/ui/text.ts');
 for(const name of imported)assert.match(text,new RegExp(`^export (const|function) ${name}\\b`,'m'),name);
});
