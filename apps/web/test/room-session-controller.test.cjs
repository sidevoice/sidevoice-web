const fs=require('node:fs'),vm=require('node:vm'),test=require('node:test'),{mock}=require('node:test'),assert=require('node:assert/strict');
// This device's pairing, as the page keeps it, for every test that does not say otherwise: the machine proved itself
// at the page's own origin a moment ago, so requests go where they always went and carry its token.
const PAIRED={fp:'fp-mac',public_key:'pk',host:'macbook',urls:['http://127.0.0.1:8768'],device_id:'dev-1',token:'tok-1',paired_at:1};
// The page's timers still pending once the last test is done (a call's 25-35 s of patience, in a test that never ends it)
// would hold the process open for nothing: cleared then.
const pageTimers=new Set();
test.after(()=>{for(const timer of pageTimers)clearTimeout(timer)});
const pageTimeout=(...args)=>{const timer=setTimeout(...args);pageTimers.add(timer);return timer};
function setup({readThrows=null,strictDOM=false,paired=true,stored=paired?{pairings:[PAIRED]}:null,siteData=null,localHost=null,nativeData=null,appMembers=null,indexedDB=null,outboxScope=null,readingMode=false,session=null}={}){
 const sourceRoot=__dirname+'/../src'; const uiSource=fs.readdirSync(sourceRoot,{recursive:true}).filter(file=>String(file).endsWith('.tsx')).map(file=>fs.readFileSync(sourceRoot+'/'+file,'utf8')).join('\n');
 class Element{constructor(id){this.id=id;this.children=[];this.dataset={};this.style={setProperty(){}};this.classList={add(){},remove(){}};this.parentElement=this;this.listeners={};this.attributes={}}addEventListener(name,fn){this.listeners[name]=fn}showModal(){this.open=true}close(){this.open=false;this.listeners.close?.()}contains(node){return node===this||this.children.includes(node)}removeAttribute(){}closest(){return null}querySelector(){return null}append(...children){this.children.push(...children)}replaceChildren(...children){this.children=[...children]}remove(){}setAttribute(name,value){this.attributes[name]=value}getAttribute(name){return this.attributes[name]}click(){this.onclick?.()}}
 const elements=new Map(),handlers={},documentHandlers={},observers=[];
 if(strictDOM){for(const match of uiSource.matchAll(/id="([^"]+)"/g))elements.set(match[1],new Element(match[1]));for(const id of ['pair-close','pair-title','connection-stats','stats-title','stats-close','language-settings','settings-title','stats-recognition','stats-response'])elements.set(id,new Element(id))}
 const saved=siteData??(stored?{'sidevoice.pairings':JSON.stringify(stored)}:{});
 const context=vm.createContext({Element,console,Date,JSON,Math,Map,Set,Promise,Uint8Array,TextEncoder,TextDecoder,URL,AbortController,URLSearchParams,crypto:globalThis.crypto,localStorage:{getItem:key=>{if(readThrows&&key===readThrows)throw new Error('blocked');return saved[key]??null},setItem(key,value){saved[key]=value},removeItem(key){delete saved[key]}},btoa:value=>Buffer.from(value,'binary').toString('base64'),sessionStorage:session?storageOf(session):{getItem:()=>null,setItem(){}},document:{getElementById:id=>{if(!elements.has(id)){if(strictDOM)return null;elements.set(id,new Element(id))}return elements.get(id)},body:new Element('body'),createElement:()=>new Element(),addEventListener:(name,fn)=>(documentHandlers[name]??=[]).push(fn)},window:{addEventListener:(name,fn)=>handlers[name]=fn},MutationObserver:class{constructor(fn){observers.push(fn)}observe(){}},fetch:()=>new Promise(()=>{}),setInterval(){},setTimeout:pageTimeout,clearTimeout,cancelAnimationFrame(){},requestAnimationFrame(){},WebSocket:{OPEN:1},location:{protocol:'https:',host:'room.example'}});
 if(localHost||nativeData||appMembers)context.window.__sidevoiceHost={host:{...appMembers,...(localHost?{localHost}:{}),...(nativeData?{pairings:nativeData.pairings}:{})}};
 // The outbox's storage across reloads, and this tab's scope in it.
 if(indexedDB)context.indexedDB=indexedDB;
 if(outboxScope)context.sessionStorage={getItem:key=>key==='sidevoice.outbox-scope'?outboxScope:null,setItem(){}};
 // Each module the controller imports becomes one object in the context, and its import line a destructuring of it;
 // a JSON import is its content. A TypeScript module is transpiled here.
 const modules={'./host-path.ts':'HostPath','./call-surface.js':'CallSurface','../services/failure-code.js':'FailureCode','./call-end.js':'CallEnd','./carried-turns.js':'CarriedTurns','./reach-log.js':'ReachLog','../services/model-catalogs.js':'ModelCatalogs','../services/voice-source.ts':'VoiceSource','../services/audio-diagnostics.ts':'AudioDiagnostics','./browser-voice.js':'HostVoice','./browser-storage':'HostStorage','./browser-keyboard':'HostKeyboard','./browser-machines':'HostMachines','./browser-presence':'HostPresence','./browser-call-link':'HostCallLink','./browser-microphone':'HostMicrophone','../services/system-language.js':'SystemLanguage','@sidevoice/ui':'UiText','./locale':'UiLocale','./locales/en':'LocaleEn','./locales/es':'LocaleEs','./locales/fr':'LocaleFr','./locales/it':'LocaleIt','./locales/de':'LocaleDe','./locales/ja':'LocaleJa','./locales/zh-Hans':'LocaleZhHans','./locales/pl':'LocalePl','./locales/pt-BR':'LocalePtBR','./locales/ko':'LocaleKo','./locales/hi':'LocaleHi','../i18n/translator':'Translator','../i18n/translator.ts':'Translator','./identity':'HostIdentity','./viewport':'HostViewport','./browser-microphone-help':'HostMicrophoneHelp','./native':'HostNative','../host':'Host','../host/index.ts':'Host','./audio-diagnostics.ts':'AudioDiagnostics','./audio-choice.ts':'AudioChoice','./device-name-rules.js':'DeviceNameRules','./conversation-title.js':'ConversationTitle','../services/device-name-rules.js':'DeviceNameRules','./refusals.js':'Refusals','../state/room-session-state.js':'SessionState','./rendezvous.js':'Rendezvous','./device-pairing.js':'DevicePairing','../services/device-pairing.js':'DevicePairing','./desktop-host.ts':'DesktopHost','./desktop-host':'DesktopHost','./microphone-access':'MicrophoneAccess','./microphone-access.ts':'MicrophoneAccess','./audio-device-refresh.ts':'AudioDeviceRefresh','../services/desktop-host':'DesktopHost','./system-language.js':'SystemLanguage','../services/system-language.js':'SystemLanguage','../../services/system-language.js':'SystemLanguage','../state/device-name.ts':'DeviceName','./locales/en':'LocaleEn','../../i18n/locales/en':'LocaleEn','./locales/es':'LocaleEs','../../i18n/locales/es':'LocaleEs','./locales/fr':'LocaleFr','../../i18n/locales/fr':'LocaleFr','./locales/it':'LocaleIt','../../i18n/locales/it':'LocaleIt','./locales/de':'LocaleDe','../../i18n/locales/de':'LocaleDe','./locales/ja':'LocaleJa','../../i18n/locales/ja':'LocaleJa','./locales/zh-Hans':'LocaleZhHans','../../i18n/locales/zh-Hans':'LocaleZhHans','./locales/pl':'LocalePl','./locales/pt-BR':'LocalePtBR','./locales/ko':'LocaleKo','./locales/hi':'LocaleHi','../../i18n/locales/pl':'LocalePl','../../i18n/locales/pt-BR':'LocalePtBR','../../i18n/locales/ko':'LocaleKo','../../i18n/locales/hi':'LocaleHi','../../i18n/translator':'Translator','../i18n/translator.ts':'Translator','./outbox.js':'Outbox','./host-agents.ts':'HostAgents','./failure-code.js':'FailureCode','./site-storage.js':'SiteStorage','./model-catalogs.js':'ModelCatalogs','./voice-source.ts':'VoiceSource','./turn-relay.js':'TurnRelay','./voice-room.js':'VoiceRoom','./reply-eligibility.js':'ReplyEligibility','./reply-hearing-policy.js':'HearingPolicy','./voice-settings.js':'VoiceSettings','./voice-trial.js':'VoiceTrial','./thinking-sounds':'ThinkingSounds','./call-preferences.ts':'CallPreferences','./thinking-sound.ts':'ThinkingSound','./model-housekeeping.js':'ModelHousekeeping','./voice-install-queue.ts':'VoiceInstallQueue','../features/settings/error-message.ts':'ErrorMessage','../../services/failure-code.js':'FailureCode','./working-clock.ts':'WorkingClock','../state/shortcuts.ts':'Shortcuts','./service-version.ts':'ServiceVersion'};
 const files={HostPath:sourceRoot+'/services/host-path.ts',CallSurface:sourceRoot+'/state/call-surface.js',HostVoice:sourceRoot+'/host/browser-voice.js',HostStorage:sourceRoot+'/host/browser-storage.ts',HostKeyboard:sourceRoot+'/host/browser-keyboard.ts',HostMachines:sourceRoot+'/host/browser-machines.ts',HostPresence:sourceRoot+'/host/browser-presence.ts',HostCallLink:sourceRoot+'/host/browser-call-link.ts',HostMicrophone:sourceRoot+'/host/browser-microphone.ts',HostIdentity:sourceRoot+'/host/identity.ts',HostViewport:sourceRoot+'/host/viewport.ts',HostMicrophoneHelp:sourceRoot+'/host/browser-microphone-help.ts',HostNative:sourceRoot+'/host/native.ts',Host:sourceRoot+'/host/index.ts',AudioDiagnostics:sourceRoot+'/services/audio-diagnostics.ts',AudioChoice:sourceRoot+'/services/audio-choice.ts',MicrophoneAccess:sourceRoot+'/services/microphone-access.ts',AudioDeviceRefresh:sourceRoot+'/services/audio-device-refresh.ts',Refusals:sourceRoot+'/services/refusals.js',SessionState:sourceRoot+'/state/room-session-state.js',Rendezvous:sourceRoot+'/services/rendezvous.js',DevicePairing:sourceRoot+'/services/device-pairing.js',DesktopHost:sourceRoot+'/services/desktop-host.ts',SystemLanguage:sourceRoot+'/services/system-language.js',Outbox:sourceRoot+'/services/outbox.js',HostAgents:sourceRoot+'/services/host-agents.ts',DeviceName:sourceRoot+'/state/device-name.ts',LocaleEn:sourceRoot+'/i18n/locales/en.ts',LocaleEs:sourceRoot+'/i18n/locales/es.ts',LocaleFr:sourceRoot+'/i18n/locales/fr.ts',LocaleIt:sourceRoot+'/i18n/locales/it.ts',LocaleDe:sourceRoot+'/i18n/locales/de.ts',LocaleJa:sourceRoot+'/i18n/locales/ja.ts',LocaleZhHans:sourceRoot+'/i18n/locales/zh-Hans.ts',LocalePl:sourceRoot+'/i18n/locales/pl.ts',LocalePtBR:sourceRoot+'/i18n/locales/pt-BR.ts',LocaleKo:sourceRoot+'/i18n/locales/ko.ts',LocaleHi:sourceRoot+'/i18n/locales/hi.ts',Translator:sourceRoot+'/i18n/translator.ts',UiText:sourceRoot+'/ui/text.ts',UiLocale:sourceRoot+'/i18n/locale.ts',FailureCode:sourceRoot+'/services/failure-code.js',CallEnd:sourceRoot+'/services/call-end.js',CarriedTurns:sourceRoot+'/services/carried-turns.js',ReachLog:sourceRoot+'/services/reach-log.js',SiteStorage:sourceRoot+'/services/site-storage.js',VoiceTrial:sourceRoot+'/services/voice-trial.js',ModelCatalogs:sourceRoot+'/services/model-catalogs.js',VoiceSource:sourceRoot+'/services/voice-source.ts',TurnRelay:sourceRoot+'/services/turn-relay.js',VoiceRoom:sourceRoot+'/services/voice-room.js',ReplyEligibility:sourceRoot+'/services/reply-eligibility.js',HearingPolicy:sourceRoot+'/services/reply-hearing-policy.js',VoiceSettings:sourceRoot+'/services/voice-settings.js',ThinkingSounds:sourceRoot+'/services/thinking-sounds.ts',CallPreferences:sourceRoot+'/services/call-preferences.ts',ThinkingSound:sourceRoot+'/services/thinking-sound.ts',ModelHousekeeping:sourceRoot+'/services/model-housekeeping.js',VoiceInstallQueue:sourceRoot+'/services/voice-install-queue.ts',DeviceNameRules:sourceRoot+'/services/device-name-rules.js',ConversationTitle:sourceRoot+'/services/conversation-title.js',ErrorMessage:sourceRoot+'/features/settings/error-message.ts',WorkingClock:sourceRoot+'/services/working-clock.ts',Shortcuts:sourceRoot+'/state/shortcuts.ts',ServiceVersion:sourceRoot+'/services/service-version.ts'};
 const imports=(source,dir)=>source.replace(/^import (\w+) from ['"](.*\.json)['"][^;]*;\n/gm,(_,name,from)=>'const '+name+'='+fs.readFileSync(require('node:path').resolve(dir,from),'utf8')+';\n')
  .replace(/^import \{(.*)\} from ['"](.*)['"];\n/gm,(_,names,from)=>'const {'+names.replace(/ as /g,':')+'}='+modules[from]+';\n');
 // In dependency order: a module may import one listed before it.
 for(const name of new Set(Object.values(modules))){
  let text=fs.readFileSync(files[name],'utf8');
  if(name==='HearingPolicy'&&readingMode){assert.ok(text.includes('readMutedReplies: false'));text=text.replace('readMutedReplies: false','readMutedReplies: true')}
  // The catalogues the translator finds by file (Vite's import.meta.glob): each one already loaded, by its path.
  text=text.replace(/import\.meta\.glob<\w+>\("\.\/locales\/\*\.ts", \{ eager: true \}\)/,()=>'({'+fs.readdirSync(sourceRoot+'/i18n/locales').map(file=>JSON.stringify('./locales/'+file)+':Locale'+file.slice(0,-3).split('-').map(part=>part[0].toUpperCase()+part.slice(1)).join('')).join(',')+'})');
  if(files[name].endsWith('.ts'))text=require('typescript').transpileModule(text,{compilerOptions:{target:99,module:99}}).outputText;
  // Vite's build flags (import.meta.env): a script run here is no module, and has none.
  text=text.replace(/import\.meta\.env/g,'({})');
  const dependency=imports(text,require('node:path').dirname(files[name]));
  const exports=[...dependency.matchAll(/^export (?:async function|function|const|class) (\w+)/gm)].map(m=>m[1]);
  vm.runInContext('const '+name+'=(()=>{'+dependency.replace(/^export /gm,'')+';return {'+exports.join(',')+'}})();',context);
 }
 // The projections speak through the translator, as the room's store makes them (state/room-store.ts).
 vm.runInContext('SessionState.speakWith((key,params)=>Translator.translator()(key,params))',context);
 const source=fs.readFileSync(sourceRoot+'/services/room-session-controller.js','utf8');
 const loaded=imports(source,sourceRoot+'/services');
 vm.runInContext('"use strict";\n'+loaded,context);
 for(const name of Object.keys(vm.runInContext('SessionState.initialSessionFacts()',context)))Object.defineProperty(context,name,{get:()=>vm.runInContext('state.'+name,context),set:value=>{context.__fact=value;vm.runInContext('state.'+name+'=__fact',context)},configurable:true});
 // Paired: the first machine proved itself at the page's own origin, and the call is on it.
 if(paired)vm.runInContext("verified.set('',Date.now());callNode=pairings.list[0]?.fp??null;if(callNode){const link=linkOf(callNode);link.base='';link.reach='ok';link.via='node';publishLinks()}",context);
 vm.runInContext("roomBinding={thread_id:'a',title:'A'};sessionId='s'",context);
 // An event dispatched to the document, as one bubbles up from `target`: every listener there hears it.
 const dispatch=(name,event)=>Promise.all((documentHandlers[name]||[]).map(fn=>fn({preventDefault(){},...event})));
 // The page's nodes changed, as React mounting or unmounting a view changes them.
 const mutated=()=>observers.forEach(fn=>fn([]));
 return {context,handlers,Element,elements,saved,dispatch,mutated,run:code=>vm.runInContext(code,context)};
}
test('The runtime never writes into a node React fills itself',()=>{
 // Two owners for the join line cost a blank room: setting textContent removed React's children, and the
 // next render threw NotFoundError trying to replace them. React reads the join from this same store.
 const s=setup({strictDOM:true});
 const join=s.elements.get('join-status');join.textContent='pintado por React';
 s.run("joinStep='room';publishSessionView()");
 assert.equal(join.textContent,'pintado por React','the join line belongs to JoinStatus alone');
 assert.equal(s.run("roomStore.getState().join?.step"),'room','and the same store still says what the step is');
});

test('native pairing read failure never writes an empty projection or subscribes to early status',async()=>{
 const writes=[];let subscribed=0;
 const data={pairings:{read:()=>Promise.reject(Error('read failed')),write:value=>{writes.push(value);return Promise.resolve()}}};
 const localHost={subscribe:()=>{subscribed++},state:async()=>({state:'absent'}),pairing:async()=>null};
 const s=setup({paired:false,nativeData:data,localHost});
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(subscribed,0);
 assert.equal(writes.length,0);
 assert.equal(s.run('nativePairingsReady'),false);
});

test('native hydration precedes local status and unchanged status never rewrites credentials',async()=>{
 let resolveRead,notify;const writes=[];
 const data={pairings:{read:()=>new Promise(resolve=>{resolveRead=resolve}),write:value=>{writes.push(value);return Promise.resolve()}}};
 const localHost={subscribe:fn=>{notify=fn},state:async()=>({state:'absent'}),pairing:async()=>null};
 const s=setup({paired:false,nativeData:data,localHost});
 assert.equal(notify,undefined);
 resolveRead({pairings:[PAIRED],pendingRevokes:[]});
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(typeof notify,'function');
 notify({state:'absent',reachable:false});
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(writes.length,0);
 assert.equal(s.run('pairings.list[0].fp'),'fp-mac');
});
test('overlapping native pairing transactions derive from the last committed write',async()=>{
 let rejectFirst,stored={pairings:[],pendingRevokes:[]},attempts=0;
 const data={pairings:{read:async()=>stored,write:value=>{
  attempts++;
  if(attempts===1)return new Promise((_,reject)=>{rejectFirst=reject});
  stored=JSON.parse(JSON.stringify(value));return Promise.resolve();
 }}};
 const s=setup({paired:false,nativeData:data});
 await new Promise(resolve=>setTimeout(resolve,0));
 s.context.__first={...PAIRED,fp:'first',device_id:'first'};
 s.context.__second={...PAIRED,fp:'second',device_id:'second'};
 const first=s.run('keepPairings(current=>withPairing(current,__first))');
 const second=s.run('keepPairings(current=>withPairing(current,__second))');
 await new Promise(resolve=>setTimeout(resolve,0));
 rejectFirst(Error('write failed'));
 await assert.rejects(first);
 await second;
 assert.deepEqual(stored.pairings.map(pairing=>pairing.fp),['second']);
 assert.deepEqual(Array.from(s.run('pairings.list.map(pairing=>pairing.fp)')),['second']);
 assert.deepEqual(Array.from(s.run('storedPairingState.list.map(pairing=>pairing.fp)')),['second']);
});
test('overlapping successful native transactions commit in order',async()=>{
 let releaseFirst,stored={pairings:[],pendingRevokes:[]},attempts=0;
 const data={pairings:{read:async()=>stored,write:value=>{
  attempts++;
  if(attempts===1)return new Promise(resolve=>{releaseFirst=()=>{stored=JSON.parse(JSON.stringify(value));resolve()}});
  stored=JSON.parse(JSON.stringify(value));return Promise.resolve();
 }}};
 const s=setup({paired:false,nativeData:data});
 await new Promise(resolve=>setTimeout(resolve,0));
 s.context.__first={...PAIRED,fp:'first',device_id:'first'};
 s.context.__second={...PAIRED,fp:'second',device_id:'second'};
 const first=s.run('keepPairings(current=>withPairing(current,__first))');
 const second=s.run('keepPairings(current=>withPairing(current,__second))');
 await new Promise(resolve=>setTimeout(resolve,0));
 releaseFirst();await Promise.all([first,second]);
 assert.deepEqual(stored.pairings.map(pairing=>pairing.fp),['second','first']);
 assert.deepEqual(Array.from(s.run('pairings.list.map(pairing=>pairing.fp)')),['second','first']);
});
test('a queued old-token refusal cannot revoke a newly committed pairing',async()=>{
 let releaseFirst,stored={pairings:[PAIRED],pendingRevokes:[]},attempts=0;
 const data={pairings:{read:async()=>stored,write:value=>{
  attempts++;
  if(attempts===1)return new Promise(resolve=>{releaseFirst=()=>{stored=JSON.parse(JSON.stringify(value));resolve()}});
  stored=JSON.parse(JSON.stringify(value));return Promise.resolve();
 }}};
 const s=setup({paired:false,nativeData:data});
 await new Promise(resolve=>setTimeout(resolve,0));
 s.context.__replacement={...PAIRED,token:'tok-new'};
 const replacement=s.run('keepPairings(current=>withPairing(current,__replacement))');
 const refusal=s.run("pairingRefused('fp-mac',{token:'tok-1'})");
 await new Promise(resolve=>setTimeout(resolve,0));
 releaseFirst();await Promise.all([replacement,refusal]);
 assert.equal(stored.pairings[0].token,'tok-new');
 assert.equal(stored.pairings[0].revoked,undefined);
 assert.equal(s.run('pairings.list[0].revoked'),undefined);
});
test('offline revocation stays in native storage across relaunch without WebView credentials',async()=>{
 let savedNative={pairings:[{...PAIRED,urls:['https://mac.example']}],pendingRevokes:[]};
 const data={pairings:{read:async()=>savedNative,write:async value=>{savedNative=JSON.parse(JSON.stringify(value))}}};
 const s=setup({paired:false,nativeData:data});
 await new Promise(resolve=>setTimeout(resolve,0));
 s.context.fetch=async()=>{throw Error('offline')};
 await s.run("forgetMachine('fp-mac')");
 assert.equal(savedNative.pairings.length,0);
 assert.equal(savedNative.pendingRevokes[0].token,'tok-1');
 assert.equal(s.saved['sidevoice.pending-revokes'],undefined);
 const restarted=setup({paired:false,nativeData:data});
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(restarted.run('pendingRevokes()[0].token'),'tok-1');
 assert.equal(restarted.saved['sidevoice.pending-revokes'],undefined);
});
test('A page whose interface is gone still runs the call',()=>{
 // React unmounts its whole root when a render throws. The runtime writes into nodes React owns, so
 // after that every one of them is null: the call must survive it, because the audio callbacks run here.
 const s=setup({strictDOM:true});
 s.elements.delete('live');s.elements.delete('join-status');s.elements.delete('engine-badge');
 assert.doesNotThrow(()=>s.run('publishSessionView()'),'a missing interface is not a reason to stop the call');
});
test('The controller publishes serializable snapshots through the React store bridge',()=>{
 const s=setup({strictDOM:true}),snapshots={};
 s.context.window.sidevoiceUI={
  setConversation:value=>snapshots.conversation=value,
  setParticipants:value=>snapshots.participants=value,
  setLanguageModels:value=>snapshots.languageModels=value,
  setBootError:value=>snapshots.bootError=value
 };
 s.run("add('assistant','Hola','voice:1','fp-mac|a');markHistorySeen();people=[{node:'fp-mac',thread_id:'a',title:'Agente',available:true}];rosterSignature=''");
 assert.equal(snapshots.conversation.messages[0].text,'Hola');
 assert.equal(snapshots.conversation.messages[0].thread,'fp-mac|a','a conversation is its machine and its thread');
 assert.equal(snapshots.participants[0].threadId,'fp-mac|a');
 assert.equal(snapshots.participants[0].machine,'macbook','grouped under the paired machine, as this device names it');
 assert.equal(snapshots.participants[0].selected,true);
 assert.match(snapshots.participants[0].activityNote,/We do not know/,'an undeclared capability remains unknown');
 s.run("people=[{node:'fp-mac',thread_id:'a',title:'Agente',available:true,capabilities:{working:'unsupported'}}];rosterSignature=''");
 assert.match(snapshots.participants[0].activityNote,/does not report/,'unsupported is explained explicitly');
 s.run("people=[{node:'fp-mac',thread_id:'a',title:'Agente',available:true,capabilities:{working:'supported'}}];rosterSignature=''");
 assert.equal(snapshots.participants[0].activityNote,null,'supported activity needs no warning');
 s.run("people=[{node:'fp-mac',thread_id:'a',title:'Agente',available:true,capabilities:{working:'supported',deliver:'supported',experimental:['deliver']}}];rosterSignature=''");
 assert.match(snapshots.participants[0].activityNote,/Experimental delivery/,'an experimental delivery is said');
 s.run("people=[{node:'fp-mac',thread_id:'a',title:'Agente',available:true,capabilities:{working:'unsupported',deliver:'supported',sessionIdentity:'supported',experimental:['deliver','sessionIdentity']}}];rosterSignature=''");
 assert.match(snapshots.participants[0].activityNote,/Experimental identification/,'an experimental identity is said too');
 s.run("people=[{node:'fp-mac',thread_id:'a',title:'Agente',available:true,harness:'cursor',route:'cursor-editor-view'}];rosterSignature=''");
 assert.equal(snapshots.participants[0].harness,'cursor'); assert.equal(snapshots.participants[0].route,'card (experimental)');
 s.run("people=[{node:'fp-mac',thread_id:'a',title:'Agente',available:true,harness:'cursor'}];rosterSignature=''");
 assert.equal(snapshots.participants[0].route,null,'a room that does not say the route leaves the harness name alone');
 assert.equal(s.run("setRoomError('fallo')"),undefined);
 assert.equal(snapshots.bootError,'fallo');
 assert.equal(s.run("$('messages').children.length"),0,'React owns rendering when the bridge is installed');
});
// What the page holds lives in its own realm; compared by value.
const plain=value=>JSON.parse(JSON.stringify(value));
// The turn numbers the app hands the voice with the input half: the settings' own.
const turnInput=({turn:{listening_bar,barge_in_min_speech,barge_in_window,vad_confidence,speech_start_ms,pre_roll_ms}})=>({listening_bar,barge_in_min_speech,barge_in_window,vad_confidence,speech_start_ms,pre_roll_ms});
test('Toggling the mic and holding space restores mute on release or loss of focus',()=>{
 const s=setup();const voice=fakeVoice();s.context.__voice=voice;s.run("voice=__voice;ws={};conversationCalls.set('test',{call:__voice})");
 const key=code=>({code,target:new s.Element(),preventDefault(){}});
 s.run('toggleMic()');assert.equal(s.run('micEnabled'),false);assert.equal(voice.calls.at(-1)[1],true,'the voice is muted');
 s.handlers.keydown(key('Space'));assert.equal(s.run('micEnabled'),true);
 s.handlers.keyup(key('Space'));assert.equal(s.run('micEnabled'),false);
 s.handlers.keydown(key('Space'));s.handlers.blur();assert.equal(s.run('micEnabled'),false);
 s.run('toggleMic()');assert.equal(s.run('micEnabled'),true);assert.equal(voice.calls.at(-1)[1],false);
});
test('The mute key is no longer the runtime\'s: React answers it',()=>{
 const s=setup();s.run("ws={}");
 s.handlers.keydown({code:'KeyD',metaKey:true,target:new s.Element(),preventDefault(){}});assert.equal(s.run('micEnabled'),true);
});
test('Delivery tick is immediate, follows the matching receipt and does not imply read',()=>{
 const s=setup();const emit=(type,data)=>s.run(`message(${JSON.stringify(JSON.stringify({type,data}))})`);
 s.run("relay.sent('t1');voiceTurn({turn_id:'t1',phase:'started',started_at:1});voiceTurn({turn_id:'t1',phase:'finished',text:'Hola',started_at:1,ended_at:2,merged:false,timings:{}})");
 assert.equal(s.run('history[0].delivery'),'pending');
 assert.equal(s.run('history[0].segment'),'s:user-turn:t1','the turn\'s name names the row, as the room does');
 emit('voice-user-turn',{phase:'started',turn_id:'t1',revision:1,thread_id:'a',session_id:'s'});
 emit('voice-input-receipt',{turn_id:'t1',revision:1,thread_id:'other',status:'delivered'});
 assert.equal(s.run('history[0].delivery'),'pending');
 emit('voice-input-receipt',{turn_id:'t1',revision:1,thread_id:'a',status:'pending'});
 assert.equal(s.run('history[0].delivery'),'pending');
 emit('voice-input-receipt',{turn_id:'t1',revision:1,thread_id:'a',status:'delivered'});
 assert.equal(s.run('history[0].delivery'),'delivered');
});
test('A joined empty room selects its only listening conversation automatically',async()=>{
 const s=setup();s.run("roomBinding=null;ws={};people=[{node:'fp-mac',thread_id:'only',available:true,reach:{state:'listening'}}];closedThreads=[];var chosen=null;select=async id=>{chosen=id}");
 assert.equal(await s.run('selectOnlyListeningConversation()'),true);
 assert.equal(s.run('chosen'),'fp-mac|only','by its key: the machine the call is on, and the thread');
 // With several and none remembered, the first in the list: joining always lands somewhere (2026-09-26).
 s.run("people.unshift({node:'fp-mac',thread_id:'first',available:true,reach:{state:'listening'}});chosen=null");
 assert.equal(await s.run('selectOnlyListeningConversation()'),true);
 assert.equal(s.run('chosen'),'fp-mac|first');
 // Another machine's conversation is not where a join on this one lands: moving the call is the person's pick.
 s.run("people=[{node:'fp-pc',thread_id:'there',available:true,reach:{state:'listening'}},{node:'fp-mac',thread_id:'here',available:true,reach:{state:'listening'}}];chosen=null");
 assert.equal(await s.run('selectOnlyListeningConversation()'),true);
 assert.equal(s.run('chosen'),'fp-mac|here');
 // With none, the list opens by itself, once per call.
 const opened=[];s.context.Event=class{constructor(type){this.type=type}};s.context.window.dispatchEvent=event=>{opened.push(event.type);return true};
 s.run("people=[];chosen=null;sessionId='call-1'");
 assert.equal(await s.run('selectOnlyListeningConversation()'),false);
 await s.run('selectOnlyListeningConversation()');
 assert.deepEqual(opened,['sidevoice-conversations-open']);
});

test('A receipt arriving before the final bubble is retained instead of disappearing',()=>{
 const s=setup();const emit=(type,data)=>s.run(`message(${JSON.stringify(JSON.stringify({type,data}))})`);
 s.run("relay.sent('t2');voiceTurn({turn_id:'t2',phase:'started',started_at:1})");
 emit('voice-user-turn',{phase:'started',turn_id:'t2',revision:2,thread_id:'a',session_id:'s'});
 emit('voice-input-receipt',{turn_id:'t2',history_id:'s:user-turn:t2',revision:2,thread_id:'a',session_id:'s',status:'delivered'});
 s.run("voiceTurn({turn_id:'t2',phase:'finished',text:'Ya llegó',started_at:1,ended_at:2,merged:false,timings:{}})");
 assert.equal(s.run('history[0].delivery'),'delivered');
 assert.equal(s.run('Object.keys(inputReceipts).length'),0);
});
test('A finished turn without a selected conversation is visibly not sent',()=>{
 const s=setup();s.run("roomBinding=null;voiceTurn({turn_id:'t3',phase:'started',started_at:1});voiceTurn({turn_id:'t3',phase:'finished',text:'Sin destino',started_at:1,ended_at:2,merged:false,timings:{}})");
 assert.equal(s.run('history[0].delivery'),'not_sent');
});
test('Space repeats and release suppress native button activation without toggling the mic',()=>{
 const s=setup();s.context.__voice=fakeVoice();s.run("voice=__voice;ws={};micEnabled=false");
 let prevented=0;const event=repeat=>({code:'Space',repeat,target:new s.Element(),preventDefault(){prevented++}});
 s.handlers.keydown(event(false));
 for(let i=0;i<8;i++)s.handlers.keydown(event(true));
 assert.equal(s.run('micEnabled'),true);
 s.handlers.keyup(event(false));assert.equal(s.run('micEnabled'),false);
 assert.equal(prevented,10);
 s.run('micEnabled=true');s.handlers.keydown(event(false));s.handlers.keyup(event(false));
 assert.equal(s.run('micEnabled'),true);
});
test('A delivery receipt never fabricates a typing or working indicator',()=>{
 const s=setup();s.run("add('user','Hola','user-turn:1','a');history[0].delivery='delivered';markHistorySeen()");
 assert.equal(s.run("$('messages').children.some(x=>x.className==='waiting-response')"),false);
});

test('Background history arrives without changing focus and has an unread badge',async()=>{
 const s=setup();s.context.fetch=async()=>({ok:true,json:async()=>({messages:[{id:'old:voice:reply',thread:'b',role:'assistant',text:'Listo B',name:'B',time:1,seq:5,status:'text_only'}]})});
 await s.run('refreshHistory()');
 assert.equal(s.run('targetId()'),'fp-mac|a');assert.equal(s.run("SessionState.unreadCount(state,'fp-mac|b')"),1);
 assert.equal(s.run("history[0].text"),'Listo B');
 s.run("viewedThread='fp-mac|b';markHistorySeen()");
 assert.equal(s.run("SessionState.unreadCount(state,'fp-mac|b')"),0);
 assert.equal(s.run('targetId()'),'fp-mac|a');
 await s.run('refreshHistory()');assert.equal(s.run('history.length'),1);
});
test('A history row this page cannot draw is left out, and the rest of the history still arrives (core#112)',async()=>{
 const s=setup();
 s.context.fetch=async()=>({ok:true,json:async()=>({messages:[
  {id:42,thread:'a',role:'assistant',text:'id not a string',time:1,seq:1},
  {thread:'a',role:'assistant',text:'no id',time:2,seq:2},
  {id:'r:3',thread:'a',role:'system',text:'a role this page does not know',time:3,seq:3},
  {id:'r:4',thread:'a',role:'assistant',time:4,seq:4},
  null,
  {id:'r:5',thread:'a',role:'assistant',text:'Hecho',name:'A',time:5,seq:5,status:'playback_finished',mood:'calm',attachments:[{kind:'image'}]},
  {id:'r:6',thread:'a',role:'user',text:'Gracias',time:6,seq:6,status:'read'},
 ],cursor:'next-7'})});
 await s.run('refreshHistory()');
 assert.deepEqual(plain(s.run('history').map(r=>[r.segment,r.role,r.text])),[['r:5','assistant','Hecho'],['r:6','user','Gracias']]);
 assert.equal(s.run('history[0].mood'),undefined,'only the fields this page reads are kept');
});

test('A composing message follows received replies and gets its final timestamp on send',()=>{
 const s=setup();
 s.run("history=[{thread:'a',role:'user',segment:'s:user-turn:1',text:'En curso',time:100,draft:true},{thread:'a',role:'assistant',text:'Respuesta recibida',time:200}]");
 assert.equal(s.run("SessionState.orderedHistory(state,'a')[0].role"),'assistant');
 s.run("add('user','Ya terminado','user-turn:1','a',{draft:false,time:300})");
 assert.equal(s.run("history[0].time"),300);
 assert.equal(s.run("SessionState.orderedHistory(state,'a')[0].role"),'assistant');
 assert.equal(s.run("SessionState.orderedHistory(state,'a')[1].text"),'Ya terminado');
});

test('Final messages use send timestamps, even when answering an older turn',()=>{
 const s=setup();
 s.run("history=[{thread:'a',role:'assistant',session:'s',revision:1,time:300,text:'Respuesta tardía'},{thread:'a',role:'user',session:'s',revision:2,time:200,text:'Nuevo mensaje'}]");
 assert.equal(s.run("SessionState.orderedHistory(state,'a')[0].text"),'Nuevo mensaje');
});

test('Text submission freezes its destination and clears only the submitted draft',async()=>{
 const s=setup(),sent=[];s.context.crypto={randomUUID:()=> 'test-message'};
 s.run("outboxReady=true;ws={};$('text-message').value='Un mensaje escrito';roomBinding.binding_id='binding-a'");
 s.context.fetch=async(path,options)=>{if(options){sent.push(JSON.parse(options.body));s.run("$('text-message').value='Ya escribiendo el siguiente'");return {ok:true,json:async()=>({accepted:true})}}return {ok:true,json:async()=>({messages:[]})}};
 await s.dispatch('submit',{target:s.run("$('text-composer')")});
 assert.equal(sent[0].thread_id,'a');assert.equal(sent[0].text,'Un mensaje escrito');assert.equal(sent[0].speaking_style,'normal','the typed message says how the agent should speak');
 assert.equal(s.run("$('text-message').value"),'Ya escribiendo el siguiente');
});

test('A text box mounted after the page loaded sends what is typed in it',async()=>{
 // The call view mounts after the controller runs, as it does after pairing the first machine: no box at first.
 const s=setup({strictDOM:true}),sent=[];s.context.crypto={randomUUID:()=>'late-message'};
 for(const id of ['text-composer','text-message','text-send'])s.elements.delete(id);s.mutated();
 assert.doesNotThrow(()=>s.run("ws={};roomBinding.binding_id='binding-a';updateComposer()"),'no box is nothing to update');
 const form=new s.Element('text-composer'),input=new s.Element('text-message'),send=new s.Element('text-send');
 input.disabled=send.disabled=true;let submitted=0;form.requestSubmit=()=>submitted++;
 s.elements.set('text-composer',form);s.elements.set('text-message',input);s.elements.set('text-send',send);
 s.mutated();
 assert.equal(input.disabled,false,'the new box is brought up to date as it appears, and can send');assert.equal(send.disabled,false);
 input.value='Escrito tras emparejar';
 await s.dispatch('keydown',{target:input,key:'Enter'});
 assert.equal(submitted,1,'Enter in the new box submits it');
 s.context.fetch=async(path,options)=>{if(options){sent.push(JSON.parse(options.body));return {ok:true,json:async()=>({accepted:true})}}return {ok:true,json:async()=>({messages:[]})}};
 await s.dispatch('submit',{target:form});
 assert.equal(sent.length,1);assert.equal(sent[0].text,'Escrito tras emparejar');assert.equal(sent[0].thread_id,'a');assert.equal(sent[0].speaking_style,'normal');
 assert.equal(input.value,'','the sent draft is cleared');
 await s.dispatch('submit',{target:new s.Element()});
 assert.equal(sent.length,1,'another form on the page sends nothing');
});

test('Text entry is unavailable when viewing a different inactive history',()=>{
 const s=setup();s.run("ws={};viewedThread='b';updateComposer()");
 assert.equal(s.run("$('text-send').disabled"),true);
});
test('Microphone preference can be toggled before joining',()=>{
 const s=setup();
 s.run('window.sidevoiceActions.toggleMic()');
 assert.equal(s.run('micEnabled'),false);
 assert.equal(s.run('SessionState.micView(state).label'),'Unmute microphone');
 s.run('window.sidevoiceActions.toggleMic()');
 assert.equal(s.run('micEnabled'),true);
 assert.equal(s.run('SessionState.micView(state).pressed'),false);
});
test('The call socket follows the page scheme and host',()=>{
 const s=setup();assert.equal(s.run('roomSocketUrl(callNode)'),'wss://room.example/api/presentation/ws');
});
test('The screen is left to the device unless keeping it on was chosen',async()=>{
 const s=setup();let requests=0;
 s.context.navigator={wakeLock:{request:async()=>{requests++;return {release:async()=>{},addEventListener(){}}}}};
 s.run('ws={}');
 await s.run('keepScreenAwake()');
 assert.equal(requests,0);
});
test('Wake lock is released if hangup wins the pending request',async()=>{
 const s=setup();let grant,requests=0,released=0;
 // Keeping the screen on is chosen in Settings (off by default).
 s.run("localStorage.setItem('sidevoice.call-preferences',JSON.stringify({keepAwake:true}))");
 s.context.navigator={wakeLock:{request:()=>{requests++;return new Promise(resolve=>grant=resolve)}}};
 s.run('ws={}');
 const pending=s.run('keepScreenAwake()');
 await s.run('keepScreenAwake()');
 assert.equal(requests,1);
 s.run('ws=null;releaseScreenWakeLock()');
 grant({release:async()=>{released++},addEventListener(){}});
 await pending;
 assert.equal(released,1);assert.equal(s.run('screenHeld'),false);
});
test('The tap that starts the call asks for the lock, before there is a socket',async()=>{
 const s=setup();let requests=0;
 // Keeping the screen on is chosen in Settings (off by default).
 s.run("localStorage.setItem('sidevoice.call-preferences',JSON.stringify({keepAwake:true}))");
 s.context.navigator={wakeLock:{request:async()=>{requests++;return {release:async()=>{},addEventListener(){}}}}};
 s.run('connecting=true');
 await s.run('keepScreenAwake()');
 assert.equal(requests,1,'a lock asked for while connecting keeps the gesture Safari needs');
 assert.equal(s.run('screenLock.state'),'on','the light is a fact; ScreenLock paints it');
});
test('A refused lock shows red and says so, instead of failing silently',async()=>{
 const s=setup();
 // Keeping the screen on is chosen in Settings (off by default).
 s.run("localStorage.setItem('sidevoice.call-preferences',JSON.stringify({keepAwake:true}))");
 s.context.navigator={wakeLock:{request:async()=>{throw Error('NotAllowedError')}}};
 s.run('ws={}');
 await s.run('keepScreenAwake()');
 assert.equal(s.run('screenLock.state'),'off');
 assert.equal(s.run('screenLock.note'),'session.screen.failed','said where it is shown, in the language of the moment');
});
test('A lock the system takes back is asked for again while the call is up, and not after it ends',async()=>{
 const s=setup();let requests=0,release=null;const scheduled=[];
 // Keeping the screen on is chosen in Settings (off by default).
 s.run("localStorage.setItem('sidevoice.call-preferences',JSON.stringify({keepAwake:true}))");
 s.context.setTimeout=fn=>{scheduled.push(fn);return 0};
 s.context.navigator={wakeLock:{request:async()=>{requests++;return {release:async()=>{},addEventListener:(name,fn)=>{if(name==='release')release=fn}}}}};
 s.run('ws={}');
 await s.run('keepScreenAwake()');
 assert.equal(requests,1);
 release();
 assert.equal(s.run('screenLock.state'),'off');
 assert.equal(scheduled.length,1,'the retry waits rather than spinning');
 await scheduled.pop()();
 assert.equal(requests,2);
 s.run('ws=null');
 release();
 assert.equal(scheduled.length,0,'a call that ended does not keep the screen awake');
});
// ----- call presence: what the lock screen, the headset and the screen lock keep doing, whoever provides them -----
// The page's Media Session, as a call sets it up: handlers per action, and the tile's metadata.
function mediaSession(s,{playing=true}={}){
 const handlers={},session={metadata:null,setActionHandler(action,fn){handlers[action]=fn}};
 s.context.navigator={mediaSession:session};
 s.context.MediaMetadata=class{constructor(init){Object.assign(this,init)}};
 const voice=fakeVoice();s.context.__voice=voice;
 s.run("voice=__voice;ws={};conversationCalls.set('test',{call:__voice});micEnabled="+playing);
 return {handlers,session,voice};
}
// The faint loop the lock screen takes for Now Playing, as an element a test can see play and pause.
function nowPlayingLoop(s){
 const elements=[];
 s.context.Blob=Blob;
 s.context.Audio=class{constructor(){this.paused=true;this.attributes={};elements.push(this)}
  setAttribute(name,value){this.attributes[name]=value}play(){this.paused=false;return Promise.resolve()}pause(){this.paused=true}};
 return elements;
}
test('Lock screen: play opens the microphone, and leaves it open if it was',()=>{
 const s=setup();const {handlers}=mediaSession(s);
 s.run('applyLockScreen(true)');
 handlers.play();assert.equal(s.run('micEnabled'),true,'play while unmuted stays unmuted');
 s.run('micEnabled=false');handlers.play();assert.equal(s.run('micEnabled'),true,'play while muted unmutes');
});
test('Lock screen: pause toggles the microphone, because a click may arrive as pause even while muted',()=>{
 const s=setup();const {handlers}=mediaSession(s);
 s.run('applyLockScreen(true)');
 handlers.pause();assert.equal(s.run('micEnabled'),false,'pause while open mutes');
 handlers.pause();assert.equal(s.run('micEnabled'),true,'pause while muted unmutes');
});
test('Lock screen: togglemicrophone follows isActivating when the browser says it, and toggles when it does not',()=>{
 const s=setup();const {handlers}=mediaSession(s);
 s.run('applyLockScreen(true)');
 handlers.togglemicrophone({isActivating:false});assert.equal(s.run('micEnabled'),false);
 handlers.togglemicrophone({isActivating:true});assert.equal(s.run('micEnabled'),true);
 handlers.togglemicrophone({isActivating:true});assert.equal(s.run('micEnabled'),true,'activating while open stays open');
 handlers.togglemicrophone({});assert.equal(s.run('micEnabled'),false,'no word of it: a toggle');
 handlers.togglemicrophone();assert.equal(s.run('micEnabled'),true);
});
test('Lock screen: the tile is the call\'s, set while it is up and gone when it ends',()=>{
 const s=setup();const {handlers,session}=mediaSession(s);
 s.run('applyLockScreen(true)');
 assert.deepEqual(['play','pause','togglemicrophone'].map(action=>typeof handlers[action]),['function','function','function']);
 assert.equal(session.metadata.title,'Sidevoice');
 // No conversation to name: the call, in the language spoken (the catalogue's, not a hard-coded word).
 assert.equal(session.metadata.artist,'Call');
 s.run('applyLockScreen(false)');
 s.run("Translator.setUiLanguage('es')");s.run('applyLockScreen(true)');
 assert.equal(session.metadata.artist,'Llamada');
 s.run('applyLockScreen(false)');
 assert.deepEqual(['play','pause','togglemicrophone'].map(action=>handlers[action]),[null,null,null]);
 assert.equal(session.metadata,null);
});
test('Lock screen: an action the browser does not know leaves the others set',()=>{
 const s=setup();const {handlers,session}=mediaSession(s);
 session.setActionHandler=(action,fn)=>{if(action==='togglemicrophone')throw new TypeError('unsupported');handlers[action]=fn};
 s.run('applyLockScreen(true)');
 assert.equal(typeof handlers.play,'function');assert.equal(typeof handlers.pause,'function');
 assert.equal(session.metadata.title,'Sidevoice');
});
test('Now Playing: a faint loop plays while the microphone is open and the call is up, and is paused while muted',()=>{
 const s=setup();const {handlers}=mediaSession(s);const elements=nowPlayingLoop(s);
 s.run('primeNowPlaying()');
 assert.equal(elements.length,1);assert.equal(elements[0].loop,true);assert.equal(elements[0].attributes.playsinline,'');
 s.run('primeNowPlaying()');assert.equal(elements.length,1,'one element for the page');
 s.run('applyLockScreen(true)');assert.equal(elements[0].paused,false,'open: playing');
 handlers.pause();assert.equal(elements[0].paused,true,'muted: paused');
 handlers.play();assert.equal(elements[0].paused,false);
 s.run('applyLockScreen(false)');assert.equal(elements[0].paused,true,'no call: paused');
});
// The thinking sound's Web Audio, as a context a test can see made and resumed (services/thinking-sound.ts).
function breathContexts(s){
 const made=[];
 s.context.AudioContext=class{constructor(){this.state='suspended';this.resumed=0;made.push(this)}
  resume(){this.resumed++;this.state='running';return Promise.resolve()}suspend(){this.state='suspended';return Promise.resolve()}close(){this.state='closed';return Promise.resolve()}};
 return made;
}
test('The tap that starts the call begins the thinking sound\'s audio in the tap itself, where the page runs the voice (web#439)',()=>{
 const s=setup();const made=breathContexts(s);
 // The join goes on past the tap: here it never hears back, and what is checked is what the tap did before any wait.
 s.context.fetch=()=>new Promise(()=>{});
 s.run('toggleCall()');
 assert.equal(made.length,1,'one context, made in the gesture');
 assert.equal(made[0].resumed,1,'resumed in the gesture: a browser starts a page\'s audio only from one');
 s.run('primeBreath()');assert.equal(made.length,1,'one context for the page');
});
test('Where the app runs the voice, the tap makes no Web Audio for the thinking sound',()=>{
 const s=setup();const made=breathContexts(s);
 withVoice(s,fakeVoice());
 s.run('primeBreath()');
 assert.equal(made.length,0);
});
test('Now Playing: none without a Media Session, and none where the app owns the lock screen',()=>{
 const s=setup();const elements=nowPlayingLoop(s);
 s.context.navigator={};s.run('primeNowPlaying()');
 assert.equal(elements.length,0,'no Media Session: no tile to own');
 const {handlers,session}=mediaSession(s);
 s.context.window.__sidevoiceHost={host:{presence:{media:'app'}}};
 s.run('primeNowPlaying()');s.run('applyLockScreen(true)');
 assert.equal(elements.length,0,'the app is the Now Playing app: this element would compete with it');
 assert.deepEqual(handlers,{},'and handlers here would toggle the microphone twice on one click');
 assert.equal(session.metadata,null);
});
test('A lock the system takes back when the page hides is asked for again once it shows',async()=>{
 const s=setup();let requests=0,release=null;const scheduled=[];
 s.run("localStorage.setItem('sidevoice.call-preferences',JSON.stringify({keepAwake:true}))");
 s.context.setTimeout=fn=>{scheduled.push(fn);return 0};
 s.context.navigator={wakeLock:{request:async()=>{requests++;return {release:async()=>{},addEventListener:(name,fn)=>{if(name==='release')release=fn}}}}};
 s.run('ws={}');
 await s.run('keepScreenAwake()');
 assert.equal(requests,1);assert.equal(s.run('screenLock.state'),'on');
 s.context.document.hidden=true;release();
 assert.equal(s.run('screenLock.state'),'off');assert.equal(s.run('screenLock.note'),'session.screen.released');
 assert.equal(scheduled.length,0,'a page that is hidden does not ask again');
 await s.run('keepScreenAwake()');assert.equal(requests,1,'nor does a sign of the call while it is hidden');
 s.context.document.hidden=false;await s.dispatch('visibilitychange',{});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(requests,2,'showing the page asks again');assert.equal(s.run('screenLock.state'),'on');
});
test('A browser with no wake lock says so',async()=>{
 const s=setup();
 s.run("localStorage.setItem('sidevoice.call-preferences',JSON.stringify({keepAwake:true}))");
 s.context.navigator={};s.run('ws={}');
 await s.run('keepScreenAwake()');
 assert.equal(s.run('screenLock.state'),'off');assert.equal(s.run('screenLock.note'),'session.screen.unsupported');
});
test('A refused lock is asked for again by the next sign of the page, and the retry holds',async()=>{
 const s=setup();let requests=0;
 s.run("localStorage.setItem('sidevoice.call-preferences',JSON.stringify({keepAwake:true}))");
 s.context.navigator={wakeLock:{request:async()=>{if(++requests===1)throw Error('NotAllowedError');return {release:async()=>{},addEventListener(){}}}}};
 s.run('ws={}');
 await s.run('keepScreenAwake()');
 assert.equal(s.run('screenLock.note'),'session.screen.failed');assert.equal(requests,1);
 await s.run('keepScreenAwake()');
 assert.equal(requests,2,'nothing retries by itself, the next sign does');
 assert.equal(s.run('screenLock.state'),'on');assert.equal(s.run('screenLock.note'),'session.screen.on');
});
test('A lock that ends with the call is released, and a late grant is released too',async()=>{
 const s=setup();let grant,released=0;
 s.run("localStorage.setItem('sidevoice.call-preferences',JSON.stringify({keepAwake:true}))");
 s.context.navigator={wakeLock:{request:()=>new Promise(resolve=>grant=resolve)}};
 s.run('ws={}');
 const held=s.run('keepScreenAwake()');
 grant({release:async()=>{released++},addEventListener(){}});await held;
 assert.equal(s.run('screenLock.state'),'on');
 s.run('ws=null;releaseScreenWakeLock()');
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(released,1);assert.equal(s.run('screenLock.state'),'');
});
// ----- where the pairings are kept: this browser's storage, or the app's (`host().storage`) -----
// The two are not the same kind of store, and the page relies on it: a browser's is read at once and written as well as it
// can be, an app's is read and written asynchronously and a write it refuses fails the change. These pin both.
test('A browser starts with the machines it keeps, with nothing awaited',()=>{
 const s=setup();
 assert.deepEqual(Array.from(s.run('pairings.list.map(p=>p.fp)')),['fp-mac']);
 assert.equal(s.run('nativePairingsReady'),true);
});
test('A browser that keeps nothing still pairs for this visit, and says so',async()=>{
 const s=setup();
 s.context.localStorage.setItem=()=>{throw Error('QuotaExceededError')};
 s.context.__next={...PAIRED,fp:'fp-new',device_id:'dev-2'};
 await s.run('keepPairings(current=>withPairing(current,__next))');
 assert.deepEqual(Array.from(s.run('pairings.list.map(p=>p.fp)')),['fp-new','fp-mac'],'the machine is there for this visit');
 assert.match(s.elements.get('error')?.textContent??'',/./,'and the person is told it will not be kept');
});
test('An app that cannot keep a pairing fails the change: the machine is not added',async()=>{
 let full=false;
 const data={pairings:{read:async()=>({pairings:[PAIRED],pendingRevokes:[]}),write:()=>full?Promise.reject(Error('disk full')):Promise.resolve()}};
 const s=setup({paired:false,nativeData:data});
 await new Promise(resolve=>setTimeout(resolve,0));
 s.context.__next={...PAIRED,fp:'fp-new',device_id:'dev-2'};
 full=true;
 await assert.rejects(s.run('keepPairings(current=>withPairing(current,__next))'),{key:'data.pairings-write'});
 full=false;
 assert.deepEqual(Array.from(s.run('pairings.list.map(p=>p.fp)')),['fp-mac']);
});
test('A browser reads the machines it could not tell when it asks, and an app keeps them with its pairings',async()=>{
 const s=setup();
 const pending={fp:'fp-gone',device_id:'d',token:'t',urls:['https://gone.example'],public_key:'pk',host:'gone'};
 s.saved['sidevoice.pending-revokes']=JSON.stringify([pending]);
 assert.deepEqual(Array.from(s.run('pendingRevokes().map(p=>p.fp)')),['fp-gone'],'live from the page\'s storage, as another tab left it');
 const writes=[];
 const data={pairings:{read:async()=>({pairings:[PAIRED],pendingRevokes:[pending]}),write:value=>{writes.push(value);return Promise.resolve()}}};
 const app=setup({paired:false,nativeData:data});
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.deepEqual(Array.from(app.run('pendingRevokes().map(p=>p.fp)')),['fp-gone']);
 await app.run('writePendingRevokes([])');
 assert.deepEqual(Array.from(writes.at(-1).pendingRevokes),[],'one record, written whole');
 assert.deepEqual(Array.from(writes.at(-1).pairings.map(p=>p.fp)),['fp-mac']);
});
test('A request that outlives a hang-up and a rejoin lets its own lock go, and never takes the new call\'s',async()=>{
 const s=setup();const grants=[],released=[];
 s.run("localStorage.setItem('sidevoice.call-preferences',JSON.stringify({keepAwake:true}))");
 s.context.navigator={wakeLock:{request:()=>new Promise(resolve=>grants.push(resolve))}};
 const lock=name=>({release:async()=>{released.push(name)},addEventListener(){}});
 s.run('ws={}');
 const first=s.run('keepScreenAwake()');
 s.run('ws=null;releaseScreenWakeLock()');
 s.run('ws={}');
 const second=s.run('keepScreenAwake()');
 assert.equal(grants.length,2,'the rejoin asks again, the first request still pending');
 grants[1](lock('second'));await second;
 assert.equal(s.run('screenHeld'),true);assert.equal(s.run('screenLock.state'),'on');
 grants[0](lock('first'));await first;
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(released,['first'],'the late one is let go, and only that one');
 assert.equal(s.run('screenHeld'),true,'the new call still holds its own');assert.equal(s.run('screenLock.state'),'on');
 s.run('ws=null;releaseScreenWakeLock()');
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(released.sort(),['first','second'],'the final hang-up releases the new call\'s lock');
});
test('A loop made before the app took the lock screen is stopped at hang-up all the same',()=>{
 const s=setup();const {handlers}=mediaSession(s);const elements=nowPlayingLoop(s);
 s.run('primeNowPlaying()');
 assert.equal(elements.length,1);assert.equal(elements[0].paused,false);
 s.context.window.__sidevoiceHost={host:{presence:{media:'app'}}};
 s.run('applyLockScreen(true)');
 assert.deepEqual(handlers,{},'the app answers the headset: nothing is set here');
 s.run('applyLockScreen(false)');
 assert.equal(elements[0].paused,true,'whoever owns the lock screen now, the loop that exists is stopped');
});
test('The desktop app has no hold on the screen yet, and does not ask the web view for one',async()=>{
 const s=setup();let requests=0;
 s.context.window.__sidevoiceHost={host:{build:{channel:'release',version:'0.3.0'}}};
 s.run("localStorage.setItem('sidevoice.call-preferences',JSON.stringify({keepAwake:true}))");
 s.context.navigator={wakeLock:{request:async()=>{requests++;return {release:async()=>{},addEventListener(){}}}}};
 s.run('ws={}');
 await s.run('keepScreenAwake()');
 assert.equal(requests,0);assert.equal(s.run('screenHeld'),false);
});
test('An app that predates the screen member is not offered the browser\'s lock either',async()=>{
 const s=setup();let requests=0;
 s.context.window.__sidevoiceHost={host:{presence:{media:'app'}}};
 s.run("localStorage.setItem('sidevoice.call-preferences',JSON.stringify({keepAwake:true}))");
 s.context.navigator={wakeLock:{request:async()=>{requests++;return {release:async()=>{},addEventListener(){}}}}};
 s.run('ws={}');
 await s.run('keepScreenAwake()');
 assert.equal(requests,0);
});
test('The phone\'s app holds the screen through its own member, and lets it go at hang-up',async()=>{
 const s=setup();const calls=[];let released=null;
 s.context.window.__sidevoiceHost={host:{presence:{media:'app',screenAwake:{supported:true,
  acquire:async()=>{calls.push('acquire');return 'held'},release:()=>{calls.push('release')},onReleased:fn=>{released=fn;return()=>{}}}}}};
 s.run("localStorage.setItem('sidevoice.call-preferences',JSON.stringify({keepAwake:true}))");
 s.context.navigator={wakeLock:{request:async()=>{calls.push('browser');throw Error('no')}}};
 s.run('ws={}');
 await s.run('keepScreenAwake()');
 assert.deepEqual(calls,['acquire'],'the app\'s, never the browser\'s');
 assert.equal(s.run('screenHeld'),true);assert.equal(s.run('screenLock.state'),'on');
 s.run('ws=null;releaseScreenWakeLock()');
 assert.deepEqual(calls,['acquire','release']);
 assert.equal(typeof released,'function');
});
test('Choosing to keep the screen on in the middle of a call holds it at once, and choosing not to lets it go',async()=>{
 const s=setup();const calls=[];
 s.context.window.__sidevoiceHost={host:{presence:{media:'app',screenAwake:{supported:true,
  acquire:async()=>{calls.push('acquire');return 'held'},release:()=>{calls.push('release')},onReleased:()=>()=>{}}}}};
 s.run('ws={}');
 await s.run('keepScreenAwake()');
 assert.deepEqual(calls,[],'off by default');
 s.run("localStorage.setItem('sidevoice.call-preferences',JSON.stringify({keepAwake:true}));callPreferencesChanged()");
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(calls,['acquire']);
 s.run("localStorage.setItem('sidevoice.call-preferences',JSON.stringify({keepAwake:false}));callPreferencesChanged()");
 assert.deepEqual(calls,['acquire','release']);
});
test('Settings are reached from the header menu',()=>{
 // The ⋯ menu's Settings entry is the very button the runtime opens the dialog from: one entry, nothing relaying to it.
 const s=setup({strictDOM:true});
 assert.equal(typeof s.elements.get('settings-open').onclick,'function');
});
test('Settings are left by the back arrow before their title',()=>{
 // The arrow is the UI's own #settings-close (found in its source, not stubbed here): its click closes Settings.
 const s=setup({strictDOM:true});
 const settings=s.elements.get('language-settings');
 settings.showModal();
 assert.equal(settings.open,true);
 s.elements.get('settings-close').click();
 assert.equal(settings.open,false);
});
test('Stats omit missing durations and use first reply per turn, only for selected thread',()=>{
 const s=setup({strictDOM:true});
 s.run(`renderLatencyStats({replies:[
 {thread_id:'a',reply_revision:1,status:'playback_finished',input_ms:{endpoint_silence_ms:2000,recognition_ms:450},server_ms:{input_queued_to_reply_received_ms:4000}},
 {thread_id:'a',reply_revision:1,status:'playback_finished',input_ms:{recognition_ms:250},server_ms:{input_queued_to_reply_received_ms:8000}},
 {thread_id:'a',reply_revision:2,status:'failed',server_ms:{input_queued_to_reply_received_ms:6000}},
 {thread_id:'other',reply_revision:3,server_ms:{input_queued_to_reply_received_ms:100000}}
 ]},'a')`);
 assert.equal(s.run("$('stats-recognition').textContent"),'350 ms');
 assert.equal(s.run("$('stats-response').textContent"),'5.00 s');
 assert.equal(s.run("$('stats-rows').children.length"),3);
 assert.equal(s.run("$('stats-rows').children[0].children.length"),6,'turn, four stages, status');
 assert.equal(s.run("$('stats-rows').children[0].children[1].textContent"),'—');
 assert.equal(s.run("$('stats-rows').children[1].children[5].textContent"),'Heard');
 for(const value of ['null','undefined','NaN','Infinity','-1','true',"'10'"])
  assert.equal(s.run('statsDuration('+value+')'),'—');
 assert.equal(s.run('statsDuration(0)'),'0 ms');
});
test('Stats modal polls only while open and rejects results from an earlier opening',async()=>{
 const s=setup({strictDOM:true});let polls=0;const pending=[];
 s.context.setTimeout=()=>1;s.context.clearTimeout=()=>{};
 s.context.fetch=(path,options)=>new Promise(resolve=>{polls++;pending.push({path,options,resolve})});
 const first=s.run('openConnectionStats()');
 assert.equal(polls,2);
 await s.run('refreshConnectionStats()');assert.equal(polls,2);
 s.run("$('connection-stats').close()");
 assert.equal(pending[0].options.signal.aborted,true);
 const second=s.run('openConnectionStats()');assert.equal(polls,4);
 const response=(session,duration)=>({session_id:session,replies:[{thread_id:'a',reply_revision:1,server_ms:{input_queued_to_reply_received_ms:duration}}]});
 pending[2].resolve({ok:true,json:async()=>({call:{id:'s'}})});
 pending[3].resolve({ok:true,json:async()=>response('s',1200)});
 await second;assert.equal(s.run("$('stats-response').textContent"),'1.20 s');
 pending[0].resolve({ok:true,json:async()=>({call:{id:'s'}})});
 pending[1].resolve({ok:true,json:async()=>response('s',99000)});
 await first;assert.equal(s.run("$('stats-response').textContent"),'1.20 s');
 s.run("$('connection-stats').close()");await s.run('refreshConnectionStats()');assert.equal(polls,4);
});
test('Stats handle old servers, network failures and other call sessions without fake data',async()=>{
 for(const mode of ['old','offline','other']){
  const s=setup({strictDOM:true});s.context.setTimeout=()=>1;s.context.clearTimeout=()=>{};
  s.context.fetch=async path=>{
   if(mode==='offline')throw Error('Offline');
   if(path.includes('/latency'))return {ok:mode!=='old',status:mode==='old'?404:200,json:async()=>({session_id:'other',replies:[{thread_id:'a',reply_revision:1,server_ms:{input_queued_to_reply_received_ms:10}}]})};
   return {ok:true,json:async()=>({call:{id:'other'}})};
  };
  await s.run('openConnectionStats()');
  assert.equal(s.run("$('stats-response').textContent"),'—');
  assert.equal(s.run("$('stats-rows').children.length"),0);
  assert.match(s.run("$('stats-status').textContent"),mode==='old'?/Restart it/:mode==='offline'?/Retrying/:/Waiting/);
  s.run("$('connection-stats').close()");
 }
});
test('Stats say they are collecting in the language spoken, from the catalogue (it was hard-coded Spanish)',()=>{
 for(const [language,words] of [['en','Collecting measurements…'],['es','Recogiendo mediciones…'],['ja',null]]){
  const s=setup({strictDOM:true});s.context.setTimeout=()=>1;s.context.clearTimeout=()=>{};
  s.run(`Translator.setUiLanguage('${language}')`);
  // The measurements never answer: what the dialog says while it waits for them.
  s.run('openConnectionStats()');
  const said=s.run("$('stats-status').textContent");
  assert.equal(said,s.run("Translator.translator()('stats.collecting')"),language);
  if(words)assert.equal(said,words,language);
  else assert.notEqual(said,'Collecting measurements…',language);
  s.run("$('connection-stats').close()");
 }
});
/** What a source file's string literals say, read as a syntax tree (comments and regular expressions are not strings):
 *  `foreign`, a letter outside English; `written`, words set straight into the page; `worded`, a capitalised word or phrase
 *  alone, which reads as words for people. */
function literalFindings(file){
 const ts=require('typescript');
 const tree=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,file.endsWith('.ts')?ts.ScriptKind.TS:ts.ScriptKind.JS);
 const foreign=[],written=[],worded=[];
 // What reads as a word for people (capitalised, letters and spaces, maybe a closing mark) but is not: the keys the page
 // answers to (KeyboardEvent.key) and the brand, the lock screen's title.
 const NOT_WORDS=new Set(['Enter','Escape','Sidevoice']);
 const at=node=>tree.getLineAndCharacterOfPosition(node.getStart()).line+1;
 const literal=node=>ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node);
 (function visit(node){
  // A letter outside ASCII (an accent, another script) is no English word; the separators and dashes the tables use pass.
  if((literal(node)||ts.isTemplateHead(node)||ts.isTemplateMiddle(node)||ts.isTemplateTail(node))&&/[^\x00-\x7F—·→…]/u.test(node.text))foreign.push(at(node)+': '+node.text);
  // A capitalised word or phrase alone is words for people, in whatever language: catalogue words instead.
  if(literal(node)&&/^\p{Lu}\p{Ll}+([ ,'’]+\p{L}+)*[.…!?:]?$/u.test(node.text)&&!NOT_WORDS.has(node.text))worded.push(at(node)+': '+node.text);
  // Words set straight into the page skip the catalogues whatever their language.
  if(ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.EqualsToken&&ts.isPropertyAccessExpression(node.left)
   &&/^(textContent|innerText|innerHTML|placeholder|title)$/.test(node.left.name.text)&&literal(node.right)&&/\p{L}{2}/u.test(node.right.text))written.push(at(node)+': '+node.getText());
  if(ts.isCallExpression(node)&&ts.isPropertyAccessExpression(node.expression)&&node.expression.name.text==='setAttribute'&&node.arguments.length===2
   &&literal(node.arguments[0])&&/^(aria-label|aria-description|title|placeholder|alt)$/.test(node.arguments[0].text)&&literal(node.arguments[1]))written.push(at(node)+': '+node.getText());
  ts.forEachChild(node,visit);
 })(tree);
 return {foreign,written,worded};
}
test('The runtime says no words of its own: no literal reads as a word for people, none set as text, none outside English letters',()=>{
 // Its words come from the catalogues (translator()); a literal word or sentence in any language would skip them
 // ('Recogiendo mediciones…' set as the stats' status, 'Llamada' as the lock screen's fallback title). The audio log's
 // heading in the copied report is technical and English on purpose (statsAggregatesText), and is not a capitalised word
 // or phrase alone.
 const {foreign,written,worded}=literalFindings(__dirname+'/../src/services/room-session-controller.js');
 assert.deepEqual(foreign,[],'literals with letters outside English');
 assert.deepEqual(written,[],'literal words written into the page');
 assert.deepEqual(worded,[],'literal words for people: a catalogue key, or (a key name, the brand) NOT_WORDS');
});
test('No service says words of its own in another language, nor sets any into the page',()=>{
 // A service's own sentences are for the log, Details or the agent, and English (device-pairing.js's pairing errors were
 // Spanish: the screen says them by their code, from the catalogues). A capitalised line alone may be one of those here
 // ('The call ended.'): only the runtime above, which draws the page, is held to having none.
 const dir=__dirname+'/../src/services';
 const files=fs.readdirSync(dir).filter(name=>/\.(js|ts)$/.test(name)&&!/\.(test|d)\.[jt]s$/.test(name)&&name!=='room-session-controller.js');
 assert.ok(files.includes('device-pairing.js')&&files.includes('desktop-host.ts'),'the services are read, .js and .ts');
 const found=files.flatMap(name=>{const {foreign,written}=literalFindings(dir+'/'+name);return [...foreign,...written].map(line=>name+':'+line);});
 assert.deepEqual(found,[],'literals with letters outside English, or words written into the page');
});
/* A pipeline change (who transcribes, in what language, how the turn ends) used to hang up. Now the
 * page opens a second socket while the first one is still carrying the call. */
test('Every room query names the browser asking, so the answer is never another device\'s',async()=>{
 const s=setup(),asked=[];
 s.context.fetch=async path=>{asked.push(path);return {ok:true,json:async()=>({binding:{thread_id:'a',title:'A',binding_id:'b'},room:{clients:2},call:{id:'s'}})}};
 await s.run('refresh()');
 assert.equal(asked[0],'/api/presentation?session_id=s');
 assert.equal(s.run("roomQuery('/api/presentation/latency')"),'/api/presentation/latency?session_id=s');
 // Before joining there is no browser to ask about, and the page asks about the room alone.
 s.run("sessionId=null");
 assert.equal(s.run("roomQuery('/api/presentation')"),'/api/presentation');
});

test('A call with no sign of a person asks, then leaves, and only this browser leaves',()=>{
 const s=setup();
 s.run("state.ws={close(){},readyState:1,send(){}};lastPersonSignal=Date.now()-IDLE_MS+30000;checkIdle()");
 assert.equal(s.run('idleWarned'),true,'a minute before, it asks');
 assert.equal(s.run('state.callIdleWarning'),true);
 s.run('personSignal()');
 assert.equal(s.run('idleWarned'),false,'any sign of the person answers it');
 assert.equal(s.run('state.callIdleWarning'),false);
 s.run("state.ws={close(){},readyState:1,send(){}};lastPersonSignal=Date.now()-IDLE_MS-1;checkIdle()");
 assert.equal(s.run('state.ws'),null,'with no answer the browser leaves the call');
 assert.match(s.run('roomStore.getState().facts?.joinFailure??state.joinFailure'),/^You left the call: 15 minutes without a sign from you/);
 assert.equal(s.run("roomStore.getState().facts?.joinEnded??state.joinEnded"),true);
});
test('The desktop card hears it too: the warning while it stands, and why the call ended, said as it ends; a hang-up says nothing',()=>{
 const s=setup();
 s.run("state.ws={close(){},readyState:1,send(){}};lastPersonSignal=Date.now()-IDLE_MS+30000;checkIdle()");
 assert.equal(s.run('state.callIdleWarning'),true);
 s.run('personSignal()');
 assert.equal(s.run('state.callIdleWarning'),false,'Keep, or any sign of the person, answers it');
 // The snapshot that says the call is over already says why.
 s.run("var seen=[];roomStore.subscribe(v=>seen.push([!!v.facts.ws,v.facts.callEnded&&v.facts.callEnded.reason]))");
 s.run("state.ws={close(){},readyState:1,send(){}};lastPersonSignal=Date.now()-IDLE_MS-1;checkIdle()");
 assert.equal(s.run('JSON.stringify(seen.find(([ws])=>!ws))'),'[false,"idle"]');
 assert.equal(s.run('state.callIdleWarning'),false);
 s.run("state.callEnded=null;state.ws={close(){},readyState:1,send(){}};disconnect()");
 assert.equal(s.run('state.callEnded'),null,'the person hanging up is no reason to say');
});
test('The waveform bubble draws the level the voice reports, and nothing without a call',()=>{
 const s=setup();
 assert.equal(s.run('window.sidevoiceAudio.readWaveform()'),null,'no call, nothing to draw');
 s.context.__voice=fakeVoice();s.run('voice=__voice;voiceLevel(0.5);voiceLevel(0.25)');
 const wave=Array.from(s.run('window.sidevoiceAudio.readWaveform()'));
 assert.equal(wave.length,256);
 assert.deepEqual(wave.slice(-2).map(Math.abs),[0.5,0.25],'the newest levels last');
 assert.equal(s.run("$('mic-level-meter').getAttribute('aria-valuenow')"),'25');
});
test('Speaker levels follow their speaking conversation and clear on disconnect',async()=>{
 const c=await callOnRoom(),events=[];
 c.s.context.window.sidevoiceUI={playbackLevel:{publish:(level,thread)=>events.push([level,thread]),clear:()=>events.push([0,null])}};
 const call=c.voice.created[0],entry=c.s.run("conversationCalls.get('fp-mac|a')");
 call.emit('level',0.9);
 assert.equal(events.length,0,'microphone levels never move the agent mouth');
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'spoken',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'spoken',text:'Answer'}});
 c.voice.said[0].step({type:'playing'});
 c.s.context.__entry=entry;
 c.s.run('voicePlaybackLevel(0.7,__entry)');
 assert.deepEqual(events.at(-1),[0.7,'fp-mac|a']);
 c.s.run('voicePlaybackLevel(0,__entry)');
 assert.deepEqual(events.at(-1),[0,'fp-mac|a']);
 c.s.run('disconnect()');
 assert.equal(c.s.run('conversationCalls.size'),0);
 assert.deepEqual(events.at(-1),[0,null]);
});
test('Aggregates summarize with nearest-rank percentiles and never turn a missing value into a zero',()=>{
 const s=setup();
 assert.equal(JSON.stringify(s.run('statsSummary([400,100,300,200])')),JSON.stringify({count:4,mean:250,p50:200,p90:400,max:400}));
 assert.equal(JSON.stringify(s.run('statsSummary([700])')),JSON.stringify({count:1,mean:700,p50:700,p90:700,max:700}));
 // Nearest rank: p50 and p90 are values that were measured, never the midpoint between two of them.
 assert.equal(s.run('statsSummary([10,20,30,40,50,60,70,80,90,100]).p90'),90);
 assert.equal(s.run('statsSummary([10,20,30,40,50,60,70,80,90,100,110]).p90'),100);
 assert.equal(s.run('statsSummary([10,20,30]).p50'),20);
 // Whatever is not a finite, non-negative number is not an observation, so it does not enter the sample.
 assert.equal(JSON.stringify(s.run("statsSummary([null,undefined,NaN,Infinity,-1,'20',true,20])")),JSON.stringify({count:1,mean:20,p50:20,p90:20,max:20}));
 assert.equal(JSON.stringify(s.run('statsSummary([])')),JSON.stringify({count:0,mean:null,p50:null,p90:null,max:null}));
 assert.equal(JSON.stringify(s.run('statsSummary(null)')),JSON.stringify({count:0,mean:null,p50:null,p90:null,max:null}));
 assert.equal(JSON.stringify(s.run('statsSummary([0,0])')),JSON.stringify({count:2,mean:0,p50:0,p90:0,max:0}),'a measured zero is a measurement');
});
test('Aggregates keep one row per stage, named as the last-turn view names them',()=>{
 const s=setup();
 const rows=s.run(`statsAggregate([
 {thread_id:'a',input_ms:{endpoint_silence_ms:600,recognition_ms:400},server_ms:{input_queued_to_reply_received_ms:3000,input_queued_to_read_ms:900}},
 {thread_id:'a',input_ms:{endpoint_silence_ms:1000},server_ms:{input_queued_to_reply_received_ms:9000,delivery_accepted_to_read_ms:100}},
 null
 ]).map(row=>[row.key,row.count,row.mean,row.p50,row.p90,row.max])`);
 assert.equal(rows.length,s.run('LATENCY_STAGES.length'),'every stage keeps its row');
 assert.equal(JSON.stringify(rows[0]),JSON.stringify(['endpoint_silence',2,800,600,1000,1000]));
 assert.equal(JSON.stringify(rows[1]),JSON.stringify(['recognition',1,400,400,400,400]));
 assert.equal(JSON.stringify(rows[2]),JSON.stringify(['transcript_to_delivery',0,null,null,null,null]),'a stage nobody measured stays empty, not zero');
 assert.equal(JSON.stringify(rows[3]),JSON.stringify(['delivery_to_read',2,500,100,900,900]),'the read stage falls back to queued → read, as the last-turn view does');
 assert.equal(JSON.stringify(rows[5]),JSON.stringify(['input_queued_to_reply',2,6000,3000,9000,9000]));
 assert.deepEqual(plain(s.run('LATENCY_STAGES.map(stage=>stage[1])')),['endpoint_silence','recognition','transcript_to_delivery','delivery_to_read','read_to_reply','input_queued_to_reply','reply_to_dispatch'],'only what the room still measures');
 assert.equal(s.run("statsAggregate([]).every(row=>row.count===0&&row.max===null)"),true);
});
test('The aggregates\' copy text is a plain-text table, written out when the copy button asks; nothing measured, nothing',()=>{
 // The dialog's copy button is the one copy action (CopyButton): it writes to the clipboard and says how that went; the
 // runtime only says what to copy, through sidevoiceActions, and disables the button while nothing is measured.
 const s=setup({strictDOM:true});const copied=[];
 s.run("people=[{node:'fp-mac',thread_id:'a',title:'Claude'},{node:'fp-mac',thread_id:'b',title:'Astra'}]");
 s.run(`renderLatencyStats({replies:[
 {thread_id:'a',reply_revision:1,input_ms:{endpoint_silence_ms:600},server_ms:{input_queued_to_reply_received_ms:3000}},
 {thread_id:'b',reply_revision:2,server_ms:{input_queued_to_reply_received_ms:21000}}
 ]},'a')`);
 copied.push(s.run('window.sidevoiceActions.statsAggregatesText()'));
 assert.equal(s.run("$('stats-aggregates-copy').disabled"),false);
 const lines=copied[0].split('\n');
 assert.match(lines[0],/do not add them up/);
 assert.match(lines[3],/^Stage +n +Mean +p50 +p90 +Max$/);
 assert.match(lines[5],/^Silence until the turn closes +1 +600 ms +600 ms +600 ms +600 ms$/);
 assert.equal(lines[3].length,lines[5].length,'the columns line up so the table reads as a table');
 assert.match(lines[4],/^-+ +-+ +-+ +-+ +-+ +-+$/);
 assert.match(copied[0],/Whole session · 2 measured replies/);
 assert.match(copied[0],/Claude · 1 measured reply/);
 assert.match(copied[0],/Astra · 1 measured reply/);
 s.run('renderLatencyStats(null,null)');
 assert.equal(s.run('window.sidevoiceActions.statsAggregatesText()'),'','nothing measured, nothing to copy');
 assert.equal(s.run("$('stats-aggregates-copy').disabled"),true,'and its button is disabled');
});

test('Selecting a conversation is this tab\'s own choice: it names the session, is remembered per tab and comes back on reconnect',async()=>{
 const s=setup();const store={};const posted=[];
 s.context.sessionStorage={getItem:k=>store[k]??null,setItem(k,v){store[k]=v},removeItem(k){delete store[k]}};s.context.window.sidevoiceUI={setParticipants(){}};
 s.context.fetch=async(path,init)=>{posted.push([path,init?.body?JSON.parse(init.body):null]);
  if(path.includes('/select'))return {ok:true,json:async()=>({status:'activated',binding:{thread_id:'t-1',title:'Uno',binding_id:'b-1'}})};
  return {ok:true,json:async()=>({binding:{thread_id:'t-1',title:'Uno',binding_id:'b-1'},room:{revision:1},clients:[],call:null})}};
 s.run("sessionId='sess-1';ws={readyState:1};roomBinding=null;people=[{node:'fp-mac',thread_id:'t-1',title:'Uno',available:true,reach:{state:'listening'}},{node:'fp-mac',thread_id:'t-2',title:'Dos',available:true,reach:{state:'listening'}}]");
 await s.run('select')('fp-mac|t-1');
 const select=posted.find(([path])=>path.endsWith('/api/presentation/select'));
 assert.deepEqual(select[1],{thread_id:'t-1',session_id:'sess-1'},'the room is told which browser chose, by its own name for the thread');
 assert.equal(store['sidevoice.selected'],'fp-mac|t-1','remembered for this tab only, with its machine');
 assert.equal(s.run('rememberedThread')(),'fp-mac|t-1');
 // A new socket for this tab (reload, reconnect) goes back to the same conversation and never picks another.
 posted.length=0;s.run("roomBinding=null;sessionId='sess-2'");
 assert.equal(await s.run('reselectRemembered')(),true);
 assert.deepEqual(posted.find(([path])=>path.endsWith('/api/presentation/select'))[1],{thread_id:'t-1',session_id:'sess-2'});
 // With two conversations listening and nothing remembered, the tab lands on the first (2026-09-26).
 delete store['sidevoice.selected'];posted.length=0;s.run("roomBinding=null");
 assert.equal(await s.run('reselectRemembered')(),false);
 assert.equal(await s.run('selectOnlyListeningConversation')(),true);
 assert.equal(posted.filter(([path])=>path.endsWith('/api/presentation/select')).length,1);
});

test('The stats say which build the page runs and which the room serves, and flag a stale page',()=>{
 const s=setup();
 s.context.window.sidevoiceBuildId='page1';
 s.run("roomInfo={version:'0.3.0',web_build:'page1'}");
 assert.equal(JSON.stringify(s.run('versionFacts')()),JSON.stringify([['Page version','page1'],['Version served','page1 · up to date'],['Server','0.3.0']]));
 s.run("roomInfo={version:'0.3.0',web_build:'page2'}");
 assert.equal(s.run('versionFacts')()[1][1],'page2 · a new version is available, reload');
 s.run("roomInfo=null");
 assert.equal(s.run('versionFacts')()[1][1],'—');
});

/* One indicator from the tap to the room: these two tests are the sequence a person reads, and what
 * takes its place when a step fails. */
async function firstSocket(sockets){for(let attempt=0;attempt<200&&!sockets.length;attempt++)await new Promise(resolve=>setTimeout(resolve,2));return sockets[0]}

/* What the room wrote must reach the person, and a tunnel keeps none of it: the close arrived without
 * the 1013 the room closed with, and the error frame it sent just before never came. */
test('Somebody the room refuses reads the room\'s own reason, not the page\'s guess',async()=>{
 const full=setup({strictDOM:true});
 const room=joining(full,{admission:{admitted:false,reason:'room_is_full',
  message:'The room already has the maximum number of browsers connected.',clients:8,max:8}});
 const joined=room.tap();
 const socket=await firstSocket(room.sockets);
 socket.onerror();socket.onclose({code:1006});   // everything the socket could have said, lost on the way
 await joined;
 assert.equal(full.run('roomStore.getState().join.text'),'The machine already has the maximum number of devices connected. Wait for one to leave and join again.',
  'the reason came from the room, asked over a request no proxy rewrites');
 assert.deepEqual(room.voice.calls.at(-1),['stop'],'and the voice the join started is stopped');

 // The frame that does arrive says the same thing, by name: one reason, one sentence.
 const told=setup({strictDOM:true});
 const framed=joining(told);
 const tellJoined=framed.tap();
 const telling=await firstSocket(framed.sockets);
 telling.onmessage({data:JSON.stringify({type:'error',data:{reason:'room_is_full',
  message:'The room already has the maximum number of browsers connected.'}})});
 telling.onclose({code:1006});
 await tellJoined;
 assert.equal(told.run('roomStore.getState().join.text'),'The machine already has the maximum number of devices connected. Wait for one to leave and join again.');

 // A room that answers nothing at all is not a room that refused, nor a reason for the call not to start: it goes on
 // looking for it, as after a drop, until the person hangs up.
 const gone=setup({strictDOM:true});
 const away=joining(gone,{admission:'unreachable'});
 const awayJoined=away.tap();
 const lost=await firstSocket(away.sockets);
 lost.onerror();lost.onclose({code:1006});
 await awayJoined;
 assert.equal(gone.run('roomStore.getState().call.joined'),true);
 assert.equal(gone.run('state.reconnecting'),true);
 assert.notEqual(gone.run('roomStore.getState().join?.failed'),true);
 await gone.run('toggleCall')();

 // A refusal this page has no words for is the room refusing: what the room said is only behind Details, and a device
 // set to Spanish reads it in Spanish.
 const other=setup({strictDOM:true});other.saved['sidevoice.settings']=JSON.stringify({ui_language:'es'});other.run("Translator.setUiLanguage('es')");
 const odd=joining(other,{admission:{admitted:false,reason:'device_quarantined',message:'This device is quarantined by policy.'}});
 const oddJoined=odd.tap();
 const oddSocket=await firstSocket(odd.sockets);
 oddSocket.onerror();oddSocket.onclose({code:1006});
 await oddJoined;
 assert.equal(other.run('roomStore.getState().join.text'),'La máquina no deja entrar a este dispositivo.');
 assert.equal(other.run('roomStore.getState().join.details'),'device_quarantined\nThis device is quarantined by policy.');
});
test('A voice that cannot start says why, and opens no socket',async()=>{
 const s=setup({strictDOM:true});
 const room=joining(s,{start:async()=>{throw Object.assign(Error('denied'),{code:'microphone-denied'})}});
 await room.tap();
 assert.match(s.run('roomStore.getState().join.text'),/^The microphone is blocked for this page/);
 assert.equal(s.run('roomStore.getState().join.details'),'denied','what the voice said is only a detail');
 assert.equal(room.sockets.length,0);
 const missing=setup({strictDOM:true});
 const none=joining(missing,{voice:null});
 await none.tap();
 assert.match(missing.run('roomStore.getState().join.text'),/not available in this version of the page yet/,'a page with no voice module says so');
});
test('The page answers when the room asks whether anybody is still there',()=>{
 // The room asks because a closed tab behind a tunnel leaves its socket up and its seat taken.
 const s=setup();const answered=[],other=[];
 s.context.sentFrame=value=>answered.push(JSON.parse(value));
 s.context.otherFrame=value=>other.push(JSON.parse(value));
 s.run("sessionId='call-1';ws={readyState:1,send(value){sentFrame(value)}}");
 s.run("message(JSON.stringify({type:'voice-ping',data:{session_id:'call-1'}}))");
 assert.equal(answered.at(-1).type,'voice-pong');
 assert.equal(answered.at(-1).data.session_id,'call-1');
 // A frame that came on another socket is answered on that socket, not on the call's.
 s.run("message(JSON.stringify({type:'voice-ping',data:{session_id:'call-2'}}),{readyState:1,send(value){otherFrame(value)}})");
 assert.equal(other.at(-1).data.session_id,'call-2');
 assert.equal(answered.length,1,'the call\'s socket was not made to answer for the other one');
});

test('The harness saying it works shows Working 3 s later, and not at all when it stops sooner',()=>{
 // The runtime's clock and timers, faked: the wait is WORKING_SHOWN_AFTER_MS of the page's own clock.
 mock.timers.enable({apis:['setTimeout','Date'],now:1_000_000});
 try{
  const s=setup();s.run("ws={readyState:1}");
  const frame=working=>JSON.stringify(JSON.stringify({type:'voice-conversation',data:{thread_id:'a',working}}));
  const shown=()=>s.run('roomStore.getState().session.working');
  s.run(`message(${frame(true)})`);
  assert.equal(shown(),false,'not at once');
  mock.timers.tick(2_999);assert.equal(shown(),false);
  mock.timers.tick(1);assert.equal(shown(),true,'3 s straight');
  // A plain back-and-forth: busy for 2 s, a reply, busy again: never shown.
  s.run(`message(${frame(false)})`);assert.equal(shown(),false);
  s.run(`message(${frame(true)})`);mock.timers.tick(2_000);
  s.run(`message(${frame(false)})`);mock.timers.tick(5_000);
  assert.equal(shown(),false);
  s.run(`message(${frame(true)})`);mock.timers.tick(2_000);assert.equal(shown(),false,'the wait starts again after a break');
  mock.timers.tick(1_000);assert.equal(shown(),true);
 }finally{mock.timers.reset()}
});
// ----- what the room plays back when this browser comes back -----
// Driving out of a tunnel, the transcript has the text and the driver cannot read it. The page's part
// is naming the sessions it used, saying on the bubble that a reply is a repetition, and stopping.
// ----- this device's pairing with a machine (`device-pairing.js`, `rendezvous.js`) -----
/** A machine as far as the page can tell: a P-256 key, and the answers only the holder of that key can give. */
async function fakeNode(host='macbook'){
 const {subtle}=globalThis.crypto;
 const keys=await subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const spki=Buffer.from(await subtle.exportKey('spki',keys.publicKey));
 return {host,public_key:spki.toString('base64'),fp:Buffer.from(await subtle.digest('SHA-256',spki)).toString('base64url'),tokens:new Set(),
  // What a node signs to prove itself: the name it saw for the request, and the nonce.
  signHost:async(signedHost,nonce)=>Buffer.from(await subtle.sign({name:'ECDSA',hash:'SHA-256'},keys.privateKey,Buffer.from('sidevoice-node-identity-v2\n'+signedHost+'\n'+nonce))).toString('base64url')};
}
const pairingOf=(node,extra={})=>({fp:node.fp,public_key:node.public_key,host:node.host,urls:['http://127.0.0.1:8768'],device_id:'dev-1',token:'tok-1',paired_at:1,...extra});
/** The network the page sees: which machine answers at which address, what the target and the room say, and every request.
 *  A machine says the name it was asked under, as the core does: the host of the request's URL (a relative one is the page's, `page`). */
function network({at={},target=null,refuse=false,page='https://room.example'}={}){
 const asked=[];
 const reply=(status,body)=>({ok:status>=200&&status<300,status,json:async()=>body});
 const get=async(url,init={})=>{
  const auth=init.headers?.Authorization||null;asked.push({method:init.method||'GET',url,auth,init});
  if(url==='/api/rendezvous')return target?reply(200,target):reply(404,{detail:'Not Found'});
  const base=Object.keys(at).find(prefix=>url.startsWith(prefix+'/api/'));
  if(base==null)throw new TypeError('Failed to fetch');
  const node=at[base],path=url.slice(base.length);
  if(path.startsWith('/api/device/identity?nonce=')){
   // `node.sees`: the name it says it saw where it is not the honest one (a proxy that rewrites the Host).
   const nonce=decodeURIComponent(path.split('nonce=')[1]),seen=node.sees?node.sees(url):new URL(url,page).hostname.replace(/^\[|\]$/g,'').replace(/\.$/,'');
   return reply(200,{fingerprint:node.fp,public_key:node.public_key,host:node.host,signed_host:seen,host_signature:await node.signHost(seen,nonce)});
  }
  if(path==='/api/device/pair'){const body=JSON.parse(init.body);if(body.secret!=='fresh')return reply(403,{detail:'Unknown, used or expired pairing code.'});node.tokens.add('tok-new');return reply(200,{device_id:'dev-9',token:'tok-new',node:{fingerprint:node.fp,public_key:node.public_key,host:node.host}})}
  if(refuse||!node.tokens.has(String(auth).replace('Bearer ','')))return reply(401,{detail:'Device not paired with this machine.'});
  return reply(200,{binding:null,participants:node.people||[],closed_threads:node.closed_threads||[],messages:node.messages||[],room:{revision:0},clients:[],call:null});
 };
 return {get,asked};
}
function codeFor(node,extra={}){
 return 'SV1.'+Buffer.from(JSON.stringify({v:1,fp:node.fp,host:node.host,urls:['http://127.0.0.1:8768'],secret:'fresh',exp:Math.floor(Date.now()/1000)+600,...extra})).toString('base64url');
}
function socketsOf(s){
 const sockets=[];
 s.context.WebSocket=class{constructor(url,protocols){this.url=url;this.protocols=protocols;this.readyState=0;this.sent=[];sockets.push(this)}send(m){this.sent.push(m)}close(){this.readyState=3}};
 s.context.WebSocket.OPEN=1;
 return sockets;
}
const stored=s=>JSON.parse(s.saved['sidevoice.pairings']||'null');

test('A paired machine whose addresses answer under another name is told apart from one that cannot be reached, until an address proves it',async()=>{
 const node=await fakeNode();node.tokens.add('tok-1');
 const s=setup({paired:false,stored:{pairings:[pairingOf(node,{urls:['https://dead.example.com','https://core.example.com']})]}});s.context.__fp=node.fp;s.run('callNode=__fp');
 const link=()=>JSON.parse(JSON.stringify(s.run('state.machineLinks[__fp]')));
 const locate=async net=>{s.context.fetch=net.get;await s.run('locate(__fp,{move:true,fresh:true})')};
 // A proxy that does not pass the Host on: the machine answers, correctly signed, as the name it saw. No address proves.
 node.sees=()=>'internal.lan';
 const net0=network({at:{'https://core.example.com':node}});await locate(net0);
 assert.deepEqual(link(),{reach:'mismatch',via:'',mismatch:{signedHost:'internal.lan',usedHost:'core.example.com'}},'with a dead address beside it, the mismatch is what is said');
 assert.equal(s.run('linkBase(__fp)'),null,'and nothing is used: no address proved');
 assert.equal(s.run("roomStore.getState().machines[0].state"),'offline');
 const join=JSON.parse(JSON.stringify(s.run('roomStore.getState().join')));
 assert.equal(join.mismatch,true);assert.match(join.text,/internal\.lan, not core\.example\.com/);assert.doesNotMatch(join.text,/cannot be reached/);
 assert.equal(net0.asked.filter(r=>r.auth).length,0,'no token went anywhere meanwhile');
 // Not an address that is not the machine either: the mismatch is still the most specific thing known.
 const squatter=await fakeNode('squatter');
 await locate(network({at:{'https://dead.example.com':squatter,'https://core.example.com':node}}));
 assert.equal(link().reach,'mismatch');
 // Nothing answered at all: away, and nothing of the mismatch is kept.
 await locate(network({at:{}}));
 assert.deepEqual(link(),{reach:'away',via:''});
 assert.equal(s.run('roomStore.getState().join.mismatch'),undefined);
 // Again, then an address that proves wins over it: ok, and the mismatch clears with it.
 await locate(network({at:{'https://core.example.com':node}}));
 assert.equal(link().reach,'mismatch');
 node.sees=null;
 const net=network({at:{'https://core.example.com':node}});await locate(net);
 assert.deepEqual(link(),{reach:'ok',via:'node'});
 assert.equal(s.run('linkBase(__fp)'),'https://core.example.com');
 assert.equal(s.run('roomStore.getState().join'),null,'no note, no fix');
 // One address misnamed and another that proves: the one that proves is the machine reached.
 const behind=await fakeNode();Object.assign(behind,{public_key:node.public_key,fp:node.fp,signHost:node.signHost,tokens:node.tokens,sees:()=>'internal.lan'});
 await locate(network({at:{'https://dead.example.com':behind,'https://core.example.com':node}}));
 assert.deepEqual(link(),{reach:'ok',via:'node'});
 // A revoked pairing is revoked, whatever the last look found.
 s.run("linkOf(__fp).reach='mismatch';linkOf(__fp).mismatch={signedHost:'internal.lan',usedHost:'core.example.com'};pairings.list[0].revoked=true;publishLinks()");
 assert.equal(link().reach,'revoked');assert.equal('mismatch' in link(),false);
});

test('A machine is reached at the first of its addresses that proves it is that machine, and the token goes nowhere else',async()=>{
 const node=await fakeNode(),squatter=await fakeNode('squatter');node.tokens.add('tok-1');
 const s=setup({paired:false,stored:{pairings:[pairingOf(node,{urls:['http://127.0.0.1:8768','https://mac.example']})]}});s.context.__fp=node.fp;s.run('callNode=__fp');
 // The loopback URL answers as someone else; the machine is at its other address.
 const net=network({at:{'http://127.0.0.1:8768':squatter,'https://mac.example':node}});s.context.fetch=net.get;
 await s.run('locate(__fp,{move:true,fresh:true})');
 assert.equal(s.run('linkBase(__fp)'),'https://mac.example');
 assert.equal(s.run('state.machineLinks[__fp].via'),'node');
 assert.equal(s.run('roomStore.getState().machines[0].state'),'connected');
 assert.equal(s.run('roomStore.getState().machines[0].reachLabel'),undefined,'normal host rows do not expose the route');
 await s.run('refresh()');
 assert.ok(net.asked.some(r=>r.url==='https://mac.example/api/presentation?session_id=s'&&r.auth==='Bearer tok-1'));
 assert.equal(net.asked.filter(r=>r.url.startsWith('http://127.0.0.1')&&r.auth).length,0,'nothing carrying the token went to the address that could not prove itself');
 // Within a few minutes a proven address is not asked to prove itself again.
 net.asked.length=0;await s.run('locate(__fp)');
 assert.equal(net.asked.length,0);
 // The address that worked last stays the one used while it proves itself, even when another now answers too (no flip-flop,
 // and saving it as last_url did not drop the look that was under way).
 const direct=network({at:{'http://127.0.0.1:8768':node,'https://mac.example':node}});s.context.fetch=direct.get;
 await s.run('locate(__fp,{move:true,fresh:true})');
 assert.equal(s.run('linkBase(__fp)'),'https://mac.example');
 assert.equal(s.run('roomStore.getState().machines[0].state'),'connected');
 assert.equal(s.run('roomStore.getState().machines[0].reachLabel'),undefined,'normal host rows do not expose the route');
});

/** The page in an app, on `net`: what the app was asked for, what the page asked for itself (which `net` answers too), and the calls opened. */
function inApp(net,kept,localHost=null){
 const app={byApp:[],byPage:[],opened:[],kept};
 app.s=setup({paired:false,localHost,nativeData:{pairings:{read:async()=>app.kept,write:async value=>{app.kept=JSON.parse(JSON.stringify(value))}}},appMembers:{
  machines:{request:async request=>{
   app.byApp.push(request);
   const answer=await net.get(request.url,{method:request.method,headers:Object.fromEntries(request.headers.map(([name,value])=>[name==='authorization'?'Authorization':name,value])),body:request.body});
   return {status:answer.status,headers:[['content-type','application/json']],body:JSON.stringify(await answer.json())};
  }},
  callLink:{open:(url,protocols,machine)=>{app.opened.push({url,machine});return {readyState:0,send(){},close(){}}}},
 }});
 Object.assign(app.s.context,{Response,Headers});
 app.s.context.fetch=async(url,init)=>{app.byPage.push(String(url));return net.get(String(url),init)};
 return app;
}
// The first address of every core's list, in its codes and in what a device kept: its own view of itself.
const CORE_LOOPBACK='http://127.0.0.1:10829';
// A release is blocked by this: in an app, no request to another machine is the page's own. Each one goes to the app with the
// fingerprint of the machine it is for, and the plain http addresses a code or a pairing lists, loopback first, are not used.
test('In an app every request to another machine is the app\'s, for that machine\'s key, and none is the page\'s',async()=>{
 const node=await fakeNode(),plainOnly=await fakeNode('plain'),gone=await fakeNode('gone'),fresh=await fakeNode('fresh');
 node.tokens.add('tok-1');gone.tokens.add('tok-gone');
 const lan='https://192.168.1.20:10829',other='https://192.168.1.21:10829',next='https://192.168.1.22:10829',plain='http://192.168.1.20:10829';
 // Whatever listens at this computer's loopback answers as each machine would.
 let here=node;
 const net=network({at:{[lan]:node,[other]:gone,[next]:fresh,[plain]:node,get [CORE_LOOPBACK](){return here}}});
 const app=inApp(net,{pairings:[pairingOf(node,{urls:[CORE_LOOPBACK,plain,lan],last_url:CORE_LOOPBACK,insecure:true}),pairingOf(plainOnly,{urls:[CORE_LOOPBACK,'http://192.168.1.30:10829'],insecure:true})],
  pendingRevokes:[pairingOf(gone,{urls:[CORE_LOOPBACK,other],token:'tok-gone'}),pairingOf(plainOnly,{urls:[CORE_LOOPBACK],token:'tok-plain'})]});
 const {s,byApp}=app;s.context.__fp=node.fp;
 await settleSoon();
 assert.deepEqual(plainOf(s,'pairings.list.map(p=>[p.fp,p.urls,!!p.revoked])'),[[node.fp,[lan],false],[plainOnly.fp,[],true]],'a machine left with no address is one to pair again');
 assert.equal(s.run("roomStore.getState().machines.find(m=>m.pairingId==="+JSON.stringify(plainOnly.fp)+").revoked"),true);
 s.run('callNode=__fp');
 // Looked for, asked for its page, a held request, its devices, the call.
 await s.run('locate(__fp,{move:true,fresh:true})');
 assert.equal(s.run('linkBase(__fp)'),lan);
 await s.run('refresh()');
 await s.run("hostApi(__fp,'/api/host/status')");
 await s.run("hostFetch(__fp,'/api/host/agents')");
 void s.run('joinRoom(0,{})').catch(()=>{});await settleSoon();
 // Paired with a code; what is owed to a machine forgotten earlier; an address added; a machine forgotten.
 here=fresh;
 await s.run('pairDevice('+JSON.stringify(codeFor(fresh,{urls:[CORE_LOOPBACK,next]}))+')');
 here=gone;
 await s.run('retryPendingRevokes()');
 for(const address of ['http://192.168.1.23:10829',CORE_LOOPBACK])await assert.rejects(s.run('addMachineAddress(__fp,'+JSON.stringify(address)+')'),{code:'address-insecure'});
 await s.run('forgetMachine(__fp)');
 const machineOf={[lan]:node.fp,[other]:gone.fp,[next]:fresh.fp};
 for(const {url,machine} of byApp)assert.equal(machine,machineOf[new URL(url).origin],url);
 for(const [path,method] of [['/api/device/identity','GET'],['/api/presentation','GET'],['/api/host/status','GET'],['/api/host/agents','GET'],['/api/device/pair','POST'],['/api/device/devices/dev-1','DELETE']])
  assert.ok(byApp.some(r=>r.method===method&&new URL(r.url).pathname===path),method+' '+path);
 assert.deepEqual(app.opened.map(({url,machine})=>[new URL(url).origin,machine]),[[lan.replace('https:','wss:'),node.fp]]);
 // The page itself asked nobody but its own origin.
 assert.deepEqual(app.byPage.filter(url=>!url.startsWith('/')),[]);
 assert.deepEqual(app.kept.pendingRevokes,[],'both owed removals are settled: one told, one with no address left to tell it at');
 assert.doesNotMatch(JSON.stringify(app.kept),/http:/);
});
const plainOf=(s,code)=>plain(s.run(code));

test('The desktop app\'s own core is asked by the page at its proxy, and a second pairing with it is taken back through the app',async()=>{
 const own=await fakeNode('desk'),proxy='http://127.0.0.1:43127',lan='https://192.168.1.10:10829';
 own.tokens.add('tok-own');own.tokens.add('tok-1');
 const net=network({at:{[proxy]:own,[CORE_LOOPBACK]:own,[lan]:own}});
 const local={fp:own.fp,public_key:own.public_key,host:own.host,device_id:'dev-own',token:'tok-own',urls:[proxy]};
 const app=inApp(net,{pairings:[pairingOf(own,{urls:[CORE_LOOPBACK,lan]})],pendingRevokes:[]},
  {state:()=>({state:'running',reachable:true,installed:true,service:'launchd',core:{version:'1.0',api:1}}),subscribe:()=>()=>{},pairing:()=>local});
 const {s}=app;s.context.__fp=own.fp;
 for(let i=0;i<100&&!app.byApp.some(r=>r.method==='DELETE');i++)await settleSoon();
 // The copy that was kept, and the one a code makes: each removed at the core by its own token, for the core's key.
 await s.run('pairDevice('+JSON.stringify(codeFor(own,{urls:[CORE_LOOPBACK,lan]}))+')');
 const removals=app.byApp.filter(r=>r.method==='DELETE');
 assert.deepEqual(removals.map(r=>[r.url,r.machine]),[[lan+'/api/device/devices/dev-1',own.fp],[lan+'/api/device/devices/dev-9',own.fp]]);
 // The core itself: its proxy, by the page, and the call with no machine's key to check.
 s.run('callNode=__fp');await s.run('refresh()');await s.run("hostApi(__fp,'/api/host/status')");
 void s.run('joinRoom(0,{})').catch(()=>{});await settleSoon();
 assert.equal(s.run('linkBase(__fp)'),proxy);
 assert.deepEqual(app.opened.map(({url,machine})=>[new URL(url).origin,machine]),[['ws://127.0.0.1:43127',null]]);
 const asked=app.byPage.filter(url=>!url.startsWith('/'));
 assert.ok(asked.some(url=>url.startsWith(proxy+'/api/host/status')));
 assert.deepEqual(asked.filter(url=>!url.startsWith(proxy+'/')),[]);
 assert.equal(app.byApp.some(r=>r.url.startsWith('http:')),false);
});

test('The native local pairing is one more machine, listed first, and uses only its per-launch proxy',async()=>{
 const local={fp:'fp-local',public_key:'pk-local',host:'MacBook',device_id:'local-device',token:'local-session-secret',urls:['http://127.0.0.1:43127']};
 const bridge={state:()=>({state:'running',reachable:true,installed:true,service:'launchd',core:{version:'1.0',api:1}}),subscribe:()=>()=>{},pairing:()=>local};
 const s=setup({paired:false,stored:{pairings:[PAIRED]},localHost:bridge}),asked=[];
 s.context.fetch=async(url,options={})=>{asked.push([String(url),options]);return {ok:true,status:200,json:async()=>({participants:[],messages:[],binding:null,call:null}),text:async()=>''}};
 await new Promise(resolve=>setTimeout(resolve,10));
 const snapshot=s.run('roomStore.getState()');
 assert.equal(snapshot.facts.machinesReady,true);
 assert.equal(snapshot.facts.machineLinks['fp-local'].reach,'ok');
 assert.equal(s.run("linkBase('fp-local')"),'http://127.0.0.1:43127');
 assert.equal(JSON.stringify(snapshot.machines.map(machine=>[machine.id,machine.local])),JSON.stringify([['local-host',true],[PAIRED.fp,false]]));
 assert.equal(asked.some(([url])=>url.startsWith('http://127.0.0.1:43127/')&&url.includes('/api/device/identity?nonce=')),false,'native already verified the local identity over its peer-checked socket');
 assert.ok(asked.every(([url,options])=>!options.headers?.Authorization||url.startsWith('http://127.0.0.1:43127/')),'the session token stays on the app-owned proxy; other paired hosts may receive unauthenticated identity probes');
 const saved=JSON.parse(s.saved['sidevoice.pairings']);
 assert.equal('in_use' in saved,false,'no machine is "the one in use"');
 assert.deepEqual(saved.pairings.map(pairing=>pairing.fp),[PAIRED.fp]);
 assert.equal(JSON.stringify(saved).includes('local-session-secret'),false,'the proxy credential never reaches page storage');
});

test('A local row survives reload with no native pairing',async()=>{
 const status={state:'backoff',reachable:false,attempts:3,limit:8};
 const bridge={state:()=>status,subscribe:()=>()=>{},pairing:()=>null};
 const s=setup({paired:false,stored:{pairings:[PAIRED]},localHost:bridge});
 await new Promise(resolve=>setTimeout(resolve,10));
 const snapshot=s.run('roomStore.getState()'),local=snapshot.machines.find(machine=>machine.local);
 assert.ok(local,'the native failure still projects a local machine row');
 assert.equal(local.id,'local-host');
 assert.equal(local.state,'offline');
 assert.equal(local.pairingId,undefined,'with no pairing to route through');
 assert.equal(JSON.stringify(local).includes('127.0.0.1'),false);
 assert.equal(JSON.stringify(local).includes('local-session-secret'),false);
 const saved=JSON.parse(s.saved['sidevoice.pairings']);
 assert.deepEqual(saved.pairings.map(pairing=>pairing.fp),[PAIRED.fp]);
});

test('An external uninstall projects absent and removes the former local machine',async()=>{
 const local={fp:'fp-local',public_key:'pk-local',host:'MacBook',device_id:'local-device',token:'local-session-secret',urls:['http://127.0.0.1:43127']};
 let onStatus;
 const bridge={state:()=>({state:'running',reachable:true,installed:true,service:'launchd'}),subscribe:listener=>{onStatus=listener;return()=>{}},pairing:()=>local};
 const s=setup({paired:false,stored:{pairings:[PAIRED]},localHost:bridge});
 s.context.fetch=async()=>({ok:true,status:200,json:async()=>({participants:[],messages:[],binding:null,call:null}),text:async()=>''});
 await new Promise(resolve=>setTimeout(resolve,10));
 assert.equal(s.run('roomStore.getState().machines.some(machine=>machine.local)'),true);
 onStatus({state:'absent',installed:false,reachable:false});
 const snapshot=s.run('roomStore.getState()');
 assert.equal(snapshot.facts.localHostStatus.state,'absent');
 assert.equal(snapshot.machines.some(machine=>machine.local),false);
 assert.equal(snapshot.machines.some(machine=>machine.id===PAIRED.fp),true,'another paired machine remains in the room');
});

test('In the desktop app, this device\'s agents are asked for in This device and another machine\'s under Remote machines; in a browser, all under Machines',async()=>{
 const local={fp:'fp-local',public_key:'pk-local',host:'MacBook',device_id:'local-device',token:'local-session-secret',urls:['http://127.0.0.1:43127']};
 const bridge={state:()=>({state:'running',reachable:true,installed:true,service:'launchd',core:{version:'1.0',api:1}}),subscribe:()=>()=>{},pairing:()=>local};
 const s=setup({paired:false,stored:{pairings:[PAIRED]},localHost:bridge});
 s.context.fetch=async()=>({ok:true,status:200,json:async()=>({participants:[],messages:[],binding:null,call:null}),text:async()=>''});
 await new Promise(resolve=>setTimeout(resolve,10));
 assert.equal(s.run('roomStore.getState()').facts.localHostAvailable,true);
 // The harness mirrors each fact as a global, `settingsSection` among them: the controller's own helper is put back.
 Object.defineProperty(s.context,'settingsSection',{value:name=>s.run('roomStore').patch({settingsSection:name}),writable:true,configurable:true});
 const section=fp=>{s.run(`openAgentSettings(${JSON.stringify(fp)})`);return s.run('roomStore.getState()').facts.settingsSection};
 // A browser talking to a local Sidevoice: it can host, but it isn't the app — every machine's agents are under Machines.
 assert.equal(s.run('roomStore.getState()').facts.inApp,false);
 assert.equal(section('fp-local'),'machines');
 // The desktop app: this device's are This device's.
 s.run('roomStore').patch({inApp:true});
 assert.equal(section('fp-local'),'this-computer');
 assert.equal(section(PAIRED.fp),'machines');
});

test('A native status event that wins the initial state read still completes machine readiness',async()=>{
 let resolveInitialState,onStatus;
 const bridge={state:()=>new Promise(resolve=>{resolveInitialState=resolve}),subscribe:listener=>{onStatus=listener;return()=>{}},pairing:()=>null};
 const s=setup({paired:false,stored:null,localHost:bridge});
 await Promise.resolve();
 assert.equal(typeof resolveInitialState,'function','the initial native state read is pending');
 onStatus({state:'backoff',reachable:false,attempts:2,limit:8});
 assert.equal(s.run('roomStore.getState().facts.machinesReady'),true,'an accepted native report makes the host view ready immediately');
 resolveInitialState({state:'running',reachable:true});
 await new Promise(resolve=>setTimeout(resolve,10));
 const snapshot=s.run('roomStore.getState()');
 assert.equal(snapshot.facts.machinesReady,true);
 assert.equal(snapshot.facts.localHostStatus.state,'backoff','the older initial result cannot overwrite a newer native report');
 assert.equal(snapshot.machines[0].id,'local-host');
});

test('A lost local pairing clears its per-launch locator and a reachable non-running core restores routing with fresh credentials',async()=>{
 const oldLocal={fp:'fp-local',public_key:'pk-local',host:'MacBook',device_id:'local-device',token:'old-launch-secret',urls:['http://127.0.0.1:43127']};
 const nextLocal={...oldLocal,token:'new-launch-secret',urls:['http://127.0.0.1:43218']};
 let status={state:'running',reachable:true,installed:true,service:'launchd'},pairing=oldLocal,onStatus=()=>{},pendingPairing=null;
 const bridge={state:()=>status,subscribe:listener=>{onStatus=listener;return()=>{}},pairing:()=>pendingPairing||pairing};
 const s=setup({paired:false,stored:{pairings:[]},localHost:bridge});
 const asked=[];
 s.context.fetch=async(url,options={})=>{asked.push([String(url),options]);return{ok:true,status:200,json:async()=>({participants:[],messages:[],binding:null,call:null}),text:async()=>''}};
 await new Promise(resolve=>setTimeout(resolve,10));
 assert.equal(s.run("linkBase('fp-local')"),'http://127.0.0.1:43127');
 assert.equal(s.run("state.machineLinks['fp-local'].reach"),'ok');

 let resolveStalePairing;
 pendingPairing=new Promise(resolve=>{resolveStalePairing=resolve});
 status={state:'starting',reachable:true,installed:true,service:'launchd'};onStatus(status);
 await Promise.resolve();
 status={state:'stopped-by-person',reachable:false,installed:true,service:'launchd'};pairing=null;pendingPairing=null;onStatus(status);
 resolveStalePairing(oldLocal);
 await new Promise(resolve=>setTimeout(resolve,0));
 let snapshot=s.run('roomStore.getState()');
 assert.equal(s.run("linkBase('fp-local')"),null,'the per-launch proxy is cleared as soon as reachability is lost');
 assert.equal(snapshot.facts.machineLinks['fp-local'].reach,'away','its conversations stay listed, unreachable');
 assert.equal(snapshot.machines[0].id,'local-host');
 assert.equal(snapshot.machines[0].state,'offline');
 assert.equal(JSON.stringify(snapshot).includes('old-launch-secret'),false);
 assert.equal(JSON.stringify(snapshot).includes('127.0.0.1:43127'),false);
 assert.equal(JSON.stringify(JSON.parse(s.saved['sidevoice.pairings'])).includes('old-launch-secret'),false);

 status={state:'stopped-by-person',reachable:true,installed:true,service:'launchd'};pairing=nextLocal;onStatus(status);
 await new Promise(resolve=>setTimeout(resolve,10));
 snapshot=s.run('roomStore.getState()');
 assert.equal(s.run("linkBase('fp-local')"),'http://127.0.0.1:43218');
 assert.equal(snapshot.facts.machineLinks['fp-local'].reach,'ok');
 assert.equal(snapshot.machines[0].state,'connected','native reachable remains usable although the service state is not running');
 assert.deepEqual([...s.run("callProtocols('fp-local')")],['sidevoice','sidevoice.token.new-launch-secret']);
 assert.equal(asked.some(([url])=>url.includes('/api/device/identity?nonce=')),false,'native already verified this local identity');
 const requestsBeforeRecovery=asked.length;
 await s.run("refreshPeople('fp-local')");
 assert.ok(asked.length>requestsBeforeRecovery,'its conversations are asked for again');
 assert.ok(asked.slice(requestsBeforeRecovery).every(([url,options])=>!options.headers?.Authorization||options.headers.Authorization==='Bearer new-launch-secret'), 'only the current per-launch secret is sent after recovery');
});

test('A device paired with nothing gets explicit pairing on join, not an automatic dialog on load',async()=>{
 const s=setup({paired:false});const sockets=socketsOf(s);const net=network();s.context.fetch=net.get;
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(s.run('roomStore.getState().pairing.open'),false,'the onboarding screen keeps pairing explicit');
 assert.match(s.run('roomStore.getState().join.text'),/is not paired with any machine/);
 await s.run('toggleCall()');
 assert.equal(s.run('roomStore.getState().pairing.open'),true,'joining asks for the code instead');
 assert.equal(s.run('state.connecting'),false);
 assert.equal(sockets.length,0);
 await s.run('refresh()');await s.run('refreshHistory()');await s.run('refreshPeople()');
 assert.deepEqual(net.asked,[],'nothing of a machine was asked');
});

test('A code is redeemed where its machine proves itself, and the page starts talking to it with the new token',async()=>{
 const node=await fakeNode();
 const s=setup({paired:false});const net=network({at:{'http://127.0.0.1:8768':node}});s.context.fetch=net.get;
 s.context.location={protocol:'https:',host:'room.example',origin:'https://room.example'};
 // A code that cannot be used says why, and keeps nothing.
 await assert.rejects(s.run('window.sidevoiceActions.pairDevice')(codeFor(node,{exp:1}),'Mi portátil'),/has expired/);
 await assert.rejects(s.run('window.sidevoiceActions.pairDevice')(codeFor(node,{secret:'used'}),'Mi portátil'),/Unknown, used or expired pairing code/);
 assert.equal(stored(s),null);
 s.run("openPairing()");
 const answer=await s.run('window.sidevoiceActions.pairDevice')(codeFor(node),'Mi portátil');
 assert.equal(answer.host,'macbook');
 const pair=net.asked.find(r=>r.url==='http://127.0.0.1:8768/api/device/pair'&&JSON.parse(r.init.body).secret==='fresh');
 assert.deepEqual(JSON.parse(pair.init.body),{secret:'fresh',name:'Mi portátil'});
 assert.equal('in_use' in stored(s),false,'no machine is "the one in use": every one is live');
 assert.equal(stored(s).pairings[0].token,'tok-new','the token is kept on this device');
 assert.doesNotMatch(JSON.stringify(s.run('roomStore.getState().facts.pairings')),/tok-new/,'and never reaches the interface\'s store');
 assert.equal(s.run('roomStore.getState().pairing.open'),false,'the dialog closes');
 s.context.__fp=node.fp;
 assert.equal(s.run('linkBase(__fp)'),'http://127.0.0.1:8768','the address that proved itself is the one used');
 assert.equal(s.run('roomStore.getState().machines[0].state'),'connected');
 await s.run('refreshPeople(__fp)');
 assert.equal(net.asked.at(-1).auth,'Bearer tok-new');
});

test('Every paired machine at once: each at its own address with its own token, their conversations in one list by machine',async()=>{
 const mac=await fakeNode('macbook'),pc=await fakeNode('linux');mac.tokens.add('tok-1');pc.tokens.add('tok-pc');
 // The same thread name on both machines is two conversations.
 mac.people=[{thread_id:'t',title:'Mac',available:true,reach:{state:'listening'}}];pc.people=[{thread_id:'t',title:'PC',available:true,reach:{state:'listening'}}];
 pc.messages=[{id:'pc:voice:1',thread:'t',role:'assistant',text:'Hecho en el PC',time:1,seq:3,status:'text_only'}];
 const s=setup({paired:false,stored:{pairings:[pairingOf(mac,{}),pairingOf(pc,{token:'tok-pc',urls:['https://pc.example']})]}});
 const net=network({at:{'http://127.0.0.1:8768':mac,'https://pc.example':pc}});s.context.fetch=net.get;
 s.run('sessionId=null;roomBinding=null');
 await s.run('Promise.all(liveMachines().map(fp=>locate(fp,{fresh:true})))');
 s.context.__mac=mac.fp;s.context.__pc=pc.fp;
 await s.run('Promise.all([refreshPeople(__mac),refreshPeople(__pc),refreshHistory(__pc)])');
 const rows=s.run('roomStore.getState().participants');
 assert.deepEqual(plain(rows.map(row=>[row.threadId,row.machine,row.title])),[[mac.fp+'|t','macbook','Mac'],[pc.fp+'|t','linux','PC']]);
 assert.equal(rows[1].unread,1,'unread is each machine\'s own');assert.equal(rows[0].unread,0);
 for(const [base,token] of [['http://127.0.0.1:8768','tok-1'],['https://pc.example','tok-pc']])
  assert.ok(net.asked.filter(r=>r.url.startsWith(base+'/api/presentation')).every(r=>r.auth==='Bearer '+token),'each machine is asked with its own token, never another\'s');
 assert.deepEqual(plain(s.run('roomStore.getState().machines').map(m=>m.state)),['connected','connected']);
 // A machine that stops answering keeps its conversations listed, unreachable; the other is untouched.
 s.run('settleLink(__pc,null,"away")');
 const after=s.run('roomStore.getState().participants');
 assert.deepEqual(plain(after.map(row=>[row.available,row.reach])),[[true,'listening'],[false,'offline']]);
});

test('A paired machine keeps its remembered conversation card after page restart while unreachable',async()=>{
 const node=await fakeNode();node.tokens.add('tok-1');node.people=[{thread_id:'old',title:'Old conversation',available:true}];
 const first=setup({paired:false,stored:{pairings:[pairingOf(node,{})]}});
 first.context.__fp=node.fp;
 first.run("const link=linkOf(__fp);link.base='http://127.0.0.1:8768';link.reach='ok';publishLinks()");
 first.context.fetch=network({at:{'http://127.0.0.1:8768':node}}).get;
 await first.run('refreshPeople(__fp)');
 assert.equal(first.run('roomStore.getState().participants[0].threadId'),node.fp+'|old');
 const restarted=setup({paired:false,siteData:first.saved});
 assert.deepEqual(plain(restarted.run('roomStore.getState().participants.map(p=>[p.threadId,p.available,p.reach])')),
  [[node.fp+'|old',false,'offline']]);
});

test('Desktop native pairing hydration restores only card metadata after restart',async()=>{
 const node=await fakeNode();node.tokens.add('tok-1');node.people=[{thread_id:'old',title:'Old conversation',available:true}];
 const pairing=pairingOf(node,{urls:['https://mac.example']});
 const data={pairings:{read:async()=>({pairings:[pairing],pendingRevokes:[]}),write:async()=>{}}};
 const first=setup({paired:false,nativeData:data});first.context.__fp=node.fp;
 await new Promise(resolve=>setTimeout(resolve,0));
 first.run("const link=linkOf(__fp);link.base='https://mac.example';link.reach='ok';publishLinks()");
 first.context.fetch=network({at:{'https://mac.example':node}}).get;
 await first.run('refreshPeople(__fp)');
 const restarted=setup({paired:false,siteData:first.saved,nativeData:data});
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.deepEqual(plain(restarted.run('roomStore.getState().participants.map(p=>[p.threadId,p.available])')),
  [[node.fp+'|old',false]]);
 assert.equal(restarted.saved['sidevoice.pairings'],undefined,'the WebView stores no native pairing token');
 assert.doesNotMatch(restarted.saved['sidevoice.conversation-cards.v1'],/tok-1/);
});

test('A temporary empty machine inventory does not erase a remembered conversation',async()=>{
 const node=await fakeNode();node.tokens.add('tok-1');node.people=[];
 const s=setup({paired:false,stored:{pairings:[pairingOf(node,{})]}});
 s.context.__fp=node.fp;
 s.run("const link=linkOf(__fp);link.base='http://127.0.0.1:8768';link.reach='ok';link.people=[{node:__fp,thread_id:'old',title:'Old conversation',available:true}];publishLinks();mergePeople()");
 s.context.fetch=network({at:{'http://127.0.0.1:8768':node}}).get;
 await s.run('refreshPeople(__fp)');
 assert.deepEqual(plain(s.run('roomStore.getState().participants.map(p=>[p.threadId,p.available])')),
  [[node.fp+'|old',false]]);
});

test('A paired machine returning at its saved address restores the same card without a duplicate',async()=>{
 const node=await fakeNode();node.tokens.add('tok-1');node.people=[{thread_id:'old',title:'Old conversation',available:true}];
 const first=setup({paired:false,stored:{pairings:[pairingOf(node,{})]}});
 first.context.__fp=node.fp;
 first.run("const link=linkOf(__fp);link.base='http://127.0.0.1:8768';link.reach='ok';publishLinks()");
 first.context.fetch=network({at:{'http://127.0.0.1:8768':node}}).get;
 await first.run('refreshPeople(__fp)');
 const restarted=setup({paired:false,siteData:first.saved});restarted.context.__fp=node.fp;
 let online=false;const reachable=network({at:{'http://127.0.0.1:8768':node}});
 restarted.context.fetch=(...args)=>online?reachable.get(...args):Promise.reject(Error('offline'));
 await restarted.run('locate(__fp,{fresh:true})');
 assert.deepEqual(plain(restarted.run('roomStore.getState().participants.map(p=>[p.threadId,p.available])')),
  [[node.fp+'|old',false]]);
 online=true;
 await restarted.run('locate(__fp,{fresh:true})');await restarted.run('refreshPeople(__fp)');
 assert.deepEqual(plain(restarted.run('roomStore.getState().participants.map(p=>[p.threadId,p.available])')),
  [[node.fp+'|old',true]]);
 assert.equal(restarted.run('roomStore.getState().machines[0].state'),'connected');
});

test('A network return wakes the saved-address probe without waiting for a suspended WebView timer',async()=>{
 const node=await fakeNode();node.tokens.add('tok-1');node.people=[{thread_id:'old',title:'Old conversation',available:true}];
 const s=setup({paired:false,stored:{pairings:[pairingOf(node,{})]}});
 s.context.__fp=node.fp;
 s.context.fetch=network({at:{'http://127.0.0.1:8768':node}}).get;
 assert.equal(typeof s.handlers.online,'function');
 s.handlers.online();
 for(let n=0;n<25&&s.run('linkOf(__fp).reach')!=='ok';n++)await new Promise(resolve=>setTimeout(resolve,10));
 assert.equal(s.run('linkOf(__fp).reach'),'ok');
 await s.run('refreshPeople(__fp)');
 assert.deepEqual(plain(s.run('roomStore.getState().participants.map(p=>p.threadId)')),[node.fp+'|old']);
});

test('Repeated offline beats coalesce one identity probe per machine until it settles',async()=>{
 const node=await fakeNode();node.tokens.add('tok-1');
 const s=setup({paired:false,stored:{pairings:[pairingOf(node,{})]}});
 const replies=network({at:{'http://127.0.0.1:8768':node}});
 let release,identityCalls=0;
 s.context.fetch=(url,init)=>{
  if(String(url).includes('/api/device/identity')){
   identityCalls++;
   return new Promise(resolve=>{release=()=>resolve(replies.get(url,init))});
  }
  return replies.get(url,init);
 };
 s.run('machinesBeat();machinesBeat();machinesBeat()');
 for(let n=0;n<20&&!identityCalls;n++)await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(identityCalls,1,'three wake events must not start three parallel probes');
 release();
 for(let n=0;n<20&&s.run('beatLocates.size');n++)await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(s.run('beatLocates.size'),0,'the probe is released for the next bounded retry');
});

test('An explicit agent leave retires the card across restart; a new explicit join can show it again',async()=>{
 const node=await fakeNode();node.tokens.add('tok-1');node.people=[{thread_id:'old',title:'Old conversation',available:true}];
 const first=setup({paired:false,stored:{pairings:[pairingOf(node,{})]}});first.context.__fp=node.fp;
 first.run("const link=linkOf(__fp);link.base='http://127.0.0.1:8768';link.reach='ok';publishLinks()");
 first.context.fetch=network({at:{'http://127.0.0.1:8768':node}}).get;
 await first.run('refreshPeople(__fp)');
 node.people=[];node.closed_threads=['old'];
 await first.run('refreshPeople(__fp)');
 assert.deepEqual(plain(first.run('roomStore.getState().participants.map(p=>p.threadId)')),[]);
 const restarted=setup({paired:false,siteData:first.saved});
 assert.deepEqual(plain(restarted.run('roomStore.getState().participants.map(p=>p.threadId)')),[]);
 node.closed_threads=[];node.people=[{thread_id:'old',title:'Rejoined',available:true}];
 restarted.context.__fp=node.fp;
 restarted.run("const link=linkOf(__fp);link.base='http://127.0.0.1:8768';link.reach='ok';publishLinks()");
 restarted.context.fetch=network({at:{'http://127.0.0.1:8768':node}}).get;
 await restarted.run('refreshPeople(__fp)');
 assert.deepEqual(plain(restarted.run('roomStore.getState().participants.map(p=>[p.threadId,p.title])')),
  [[node.fp+'|old','Rejoined']]);
});

test('A refused removal is not retried, and the next answer that still lists the conversation shows it again (web#375)',async()=>{
 const node=await fakeNode();node.tokens.add('tok-1');node.people=[{thread_id:'old',title:'Old conversation',available:true}];
 const s=setup({paired:false,stored:{pairings:[pairingOf(node,{})]}});s.context.__fp=node.fp;
 s.run("const link=linkOf(__fp);link.base='http://127.0.0.1:8768';link.reach='ok';publishLinks()");
 const net=network({at:{'http://127.0.0.1:8768':node}});s.context.fetch=net.get;
 await s.run('refreshPeople(__fp)');
 let removals=0;
 s.context.fetch=(url,init)=>url.endsWith('/api/presentation/remove')?(removals++,Promise.resolve({ok:false,status:409,json:async()=>({detail:'No se encuentra'})})):net.get(url,init);
 const bn=bannerOf(s);
 await s.run('window.sidevoiceActions.closeParticipant')(node.fp+'|old');
 assert.equal(removals,1);assert.ok(bn.all().length>2,'the refusal is said');
 assert.equal(removals,1,'sent once, not retried');
 await s.run('refreshPeople(__fp)');
 assert.equal(removals,1);
 assert.deepEqual(plain(s.run('roomStore.getState().participants.map(p=>p.threadId)')),[node.fp+'|old'],'the machine still lists it');
 assert.equal(s.run('readRemovals().length'),0,'and the removal is let go of');
});

// "Asked after the removal" must hold where both fall in one reading of the clock: a fast machine, or a browser that rounds it.
test('A conversation its machine still lists stays shown where the clock reads the same for its removal and every answer (web#375)',async()=>{
 const node=await fakeNode();node.tokens.add('tok-1');node.people=[{thread_id:'old',title:'Old conversation',available:true}];
 const s=setup({paired:false,stored:{pairings:[pairingOf(node,{})]}});s.context.__fp=node.fp;
 s.run("const link=linkOf(__fp);link.base='http://127.0.0.1:8768';link.reach='ok';publishLinks()");
 const net=network({at:{'http://127.0.0.1:8768':node}});
 s.context.fetch=(url,init)=>url.endsWith('/api/presentation/remove')?Promise.resolve({ok:false,status:409,json:async()=>({detail:'No se encuentra'})}):net.get(url,init);
 const at=Date.now();s.context.Date=class extends Date{static now(){return at}};
 const listed=()=>plain(s.run('roomStore.getState().participants.map(p=>p.threadId)'));
 await s.run('refreshPeople(__fp)');
 await s.run('window.sidevoiceActions.closeParticipant')(node.fp+'|old');
 assert.deepEqual(listed(),[node.fp+'|old'],'the answer after the refusal shows it again');
 await s.run('refreshPeople(__fp)');
 assert.deepEqual(listed(),[node.fp+'|old'],'and the next one keeps it');
});

test('Olvidar forgets the machine here at once, and asks it to revoke this device only where it proves itself',async()=>{
 const mac=await fakeNode('macbook'),pc=await fakeNode('linux'),squatter=await fakeNode('squatter');
 const s=setup({stored:{pairings:[pairingOf(mac),pairingOf(pc,{token:'tok-pc',device_id:'dev-pc',urls:['https://10.0.0.9:8768']})]}});
 // A call on the Mac, and conversations of both machines listed.
 s.context.__pc=pc.fp;s.run(`ws={readyState:1,close(){}};var hungUp=0;const hangUp=disconnect;disconnect=()=>{hungUp++;hangUp()};people=[{node:callNode,thread_id:'a',title:'A',available:true},{node:__pc,thread_id:'b',title:'B',available:true}];history=[{thread:callNode+'|a',role:'assistant',text:'x',seq:1},{thread:__pc+'|b',role:'assistant',text:'y',seq:1}]`);
 const net=network({at:{'':mac,'https://10.0.0.9:8768':squatter}});s.context.fetch=net.get;
 s.run(`roomStore.patch({hostAgents:{[${JSON.stringify(mac.fp)}]:{status:'ready',value:{agents:[{id:'codex',present:true,registration:'not-connected',actionable:true}],scanned_at:1},error:null,busy:{},actionErrors:{}}}})`);
 // The one in use, at the address that proved itself a moment ago.
 await s.run(`window.sidevoiceActions.forgetMachine(${JSON.stringify(mac.fp)})`);
 const revoke=net.asked.find(r=>r.method==='DELETE');
 assert.equal(revoke.url,'/api/device/devices/dev-1');
 assert.equal(revoke.auth,'Bearer tok-1');
 assert.deepEqual(stored(s).pairings.map(p=>p.fp),[pc.fp]);
 assert.equal(s.run('hungUp'),1,'the call was on it: it ends');
 assert.equal(s.run('callNode'),null);
 assert.deepEqual(plain(s.run('people').map(p=>p.thread_id)),['b'],'what the page knew of it goes with it, the other machine\'s stays');
 assert.deepEqual(plain(s.run('history').map(r=>r.text)),['y']);
 assert.equal(s.run('roomStore.getState().machines.length'),1);
 assert.equal(s.run(`roomStore.getState().facts.hostAgents[${JSON.stringify(mac.fp)}]`),undefined,'forgetting a host clears its connector state');
 // The other one's only address answers as somebody else: forgotten here, and its token sent nowhere.
 net.asked.length=0;
 await s.run(`window.sidevoiceActions.forgetMachine(${JSON.stringify(pc.fp)})`);
 assert.equal(net.asked.filter(r=>r.method==='DELETE').length,0);
 assert.equal(net.asked.filter(r=>r.auth==='Bearer tok-pc').length,0);
 assert.deepEqual(stored(s),{pairings:[]});
 assert.equal(s.run('hungUp'),1,'no call was on it: nothing hung up');
 assert.match(s.run('roomStore.getState().join.text'),/is not paired with any machine/);
});

test('A machine the room cannot reach is not a full room: its own sentence, and not a refusal to stop at',async()=>{
 const s=setup();s.context.crypto={randomUUID:()=>'hello-id'};
 const refused=async frame=>{const socket={send(){},close(){}},pending=s.run('openSession')(socket,{});
  if(frame)socket.onmessage({data:JSON.stringify({type:'error',data:frame})});
  socket.onclose({code:1013});return pending.then(()=>null,error=>error)};
 const away=await refused({message:'Esa máquina no está conectada a la sala ahora mismo.',reason:'node_offline'});
 assert.equal(away.message,'The machine is not connected right now.');
 assert.equal(away.words.text,away.message);
 assert.equal(away.refused,false,'a machine restarting may be back at the next attempt');
 const full=await refused(null);
 assert.match(full.message,/maximum number of devices/,'the close code alone still means a full room');
 assert.equal(full.refused,true);
});
test('A refusal reason this page does not know is retried unless the close code says it is final (core#112)',async()=>{
 const s=setup();s.context.crypto={randomUUID:()=>'hello-id'};
 const refused=async(frame,code)=>{const socket={send(){},close(){}},pending=s.run('openSession')(socket,{});
  socket.onmessage({data:JSON.stringify({type:'error',data:frame,seq:4,trace:{id:'t-1'}})});
  socket.onclose({code});return pending.then(()=>null,error=>error)};
 const newer={reason:'room_draining',message:'This room is moving to another server.',retry_after:5,severity:'info'};
 // On a close that is not one of the final ones, a reason not known yet is worth another try, its sentence behind Details.
 for(const code of [1000,1006,1011,1012]){
  const error=await refused(newer,code);
  assert.equal(error.refused,false,'close '+code+': a reconnection goes on');
  assert.equal(error.message,'The machine does not let this device in.','a reason with no words here reads as the room refusing');
  assert.match(JSON.stringify(error.words),/moving to another server/,'its own sentence behind Details');
 }
 // Refused by policy, or with no room for this call: final, whatever the reason.
 for(const code of [1008,1013])assert.equal((await refused(newer,code)).refused,true,'close '+code+' is final');
 // A frame with no reason at all, only a sentence: the same rule.
 assert.equal((await refused({message:'Something new.'},1011)).refused,false);
});
// ----- a dropped call taken back as it was -----
// The room numbers its frames, parks a dropped call and takes it back on a hello naming the session, its single-use
// token and the last frame handled. Here the room is the test: it answers each hello and replays what it is told to.
const settleSoon=()=>new Promise(resolve=>setTimeout(resolve,5));
// A tab's sessionStorage, which a reload of the same tab finds as it was.
const storageOf=store=>({getItem:key=>key in store?store[key]:null,setItem:(key,value)=>{store[key]=String(value)},removeItem:key=>{delete store[key]}});
test('Within the grace a drop is not shown and holds no control; past it, one line, and the voice goes on as it was',async()=>{
 const graces=[];
 const c=await callOnRoom({timers:(fn,ms,...rest)=>ms===30000?(graces.push(fn),0):setTimeout(fn,ms,...rest)});const {s,first,voice}=c;
 assert.equal(s.run('RECONNECT_GRACE_MS'),30000);
 const view=()=>s.run('roomStore.getState()');
 c.drop(first);
 const asked=voice.calls.length;
 await c.until(()=>c.sockets.length===2,'an attempt');
 assert.equal(view().join,null,'no line');
 assert.equal(view().call.busy,false);
 assert.equal(view().call.joined,true,'still a call: the button hangs up');
 assert.equal(view().session.tab,'listening');
 assert.equal(view().mic.disabled,false);
 s.run('window.sidevoiceActions.toggleMic()');
 assert.equal(s.run('micEnabled'),false,'muting works during the grace');
 assert.deepEqual(voice.calls.at(-1),['mute',true]);
 graces.forEach(fn=>fn());
 assert.match(view().join.text,/Reconnecting…/);
 assert.equal(view().call.busy,true);
 assert.equal(view().session.tab,'reconnecting');
 assert.equal(view().mic.disabled,false);
 c.sockets.at(-1).onclose({code:1006});
 await c.until(()=>c.sockets.length===3,'another attempt');
 await c.answer({session_id:'s1',resume:{token:'tok-b',seconds:60},resumed:true});
 await c.until(()=>!s.run('state.reconnecting'),'back in the call');
 assert.deepEqual([...new Set(voice.calls.slice(asked).map(([name])=>name))],['mute'],'the voice went on through the drop, told nothing but the mute');
 assert.equal(view().join,null);
 assert.equal(view().call.busy,false);
});
// ----- a call that does not wait for its machine -----
// The call is on the conversation t-1 of a machine that does not answer; when the room is back, it binds t-1 as b-1.
async function callWithMachineAway(){
 const s=setup({strictDOM:true}),posts=[];s.run("RECONNECT_DELAYS_MS.splice(0,RECONNECT_DELAYS_MS.length,20,20)");
 const {sockets,voice,tap}=joining(s);let ids=0;s.context.crypto={randomUUID:()=>'id-'+(++ids)};
 s.context.fetch=async(path,options)=>{
  if(options?.method==='POST'){posts.push([path,JSON.parse(options.body)]);return {ok:true,status:200,json:async()=>({accepted:true})}}
  return {ok:true,status:200,json:async()=>path.includes('/participants')?{participants:[{thread_id:'t-1',title:'Astra',available:true,reach:{state:'listening'}}]}
   :path.includes('/history')?{messages:[]}:{binding:{thread_id:'t-1',title:'Astra',binding_id:'b-1'},room:{revision:0},clients:[],call:null,participants:[]}}};
 s.run("roomBinding=null;sessionId=null;settleLink('fp-mac',null,'away');viewedThread='fp-mac|t-1'");
 await tap();
 const back=async()=>{s.run("settleLink('fp-mac',{base:'',via:'node'},'ok');verified.set('',Date.now())");
  const socket=await firstSocket(sockets);socket.readyState=1;socket.onopen();
  socket.onmessage({data:JSON.stringify({type:'voice-session',data:{session_id:'s1',resume:{token:'tok-a',seconds:60},resumed:false}})});return socket};
 const write=async text=>{s.elements.get('text-message').value=text;await s.dispatch('submit',{target:s.elements.get('text-composer')})};
 return {s,sockets,voice,posts,back,write};
}
test('A call starts with its machine away: it says so, what is written meanwhile waits as pending, and goes once the room is back',async()=>{
 const {s,sockets,voice,posts,back,write}=await callWithMachineAway();
 assert.equal(sockets.length,0,'no room to join yet');
 assert.ok(voice.calls.some(([name])=>name==='start'),'but the voice is up');
 assert.equal(s.run('roomStore.getState().call.joined'),true);
 assert.match(s.run('roomStore.getState().join.text'),/macbook/,'the join line names the machine that cannot be reached');
 assert.deepEqual(plain(s.run("roomStore.getState().participants.map(p=>[p.threadId,p.reach])")),[['fp-mac|t-1','offline']],'and its conversation is offline, which the stage shows as the wanted poster');
 const box=s.elements.get('text-message');
 assert.equal(box.disabled,false,'the text box is not held back by it');
 assert.equal(box.placeholder,'Send a message');
 await write('Hola');
 assert.equal(box.value,'','the box is free for the next one');
 assert.deepEqual(plain(s.run("roomStore.getState().conversation.messages.map(m=>[m.text,m.delivery])")),[['Hola','pending']],'its bubble is there, pending');
 const id=s.run('queuedTexts()[0].id');
 await write('¿Sigues ahí?');
 assert.equal(s.run('queuedTexts().length'),2);
 await back();
 for(let i=0;i<500&&posts.length<2;i++)await settleSoon();
 assert.deepEqual(posts.map(([path,body])=>[path,body.text,body.thread_id,body.session_id,body.binding_id]),
  [['/api/presentation/text','Hola','t-1','s1','b-1'],['/api/presentation/text','¿Sigues ahí?','t-1','s1','b-1']],'oldest first, on the conversation they were written for');
 assert.equal(posts[0][1].message_id,id,'under the id they were kept with, which the room takes once');
 assert.equal(s.run('queuedTexts().length'),0);
 assert.equal(s.run("history.some(r=>String(r.segment).startsWith('queued:'))"),false,'the room\'s own rows replace the bubbles');
 await s.run('toggleCall')();
});
test('A machine that is not there is no banner: the room\'s frames about it are heard, not shown; any other refusal still is',()=>{
 const s=setup(),shown=[],frame=data=>s.run(`message(${JSON.stringify(JSON.stringify({type:'error',data}))})`);
 s.context.window.sidevoiceUI={setBootError:error=>shown.push(error)};
 for(const reason of ['node_offline','node_unreachable','node_timeout','choose_node'])frame({reason,message:'Esa máquina no está conectada a la sala ahora mismo.'});
 assert.equal(shown.length,0);
 frame({reason:'room_is_full',message:'The room already has the maximum number of browsers connected.'});
 assert.match(shown[0].text,/maximum number of devices/);
});
test('Text still waiting when the call ends is left as not sent',async()=>{
 const {s,posts,write}=await callWithMachineAway();
 await write('Nunca llegó');
 await s.run('toggleCall')();
 assert.deepEqual(plain(s.run("history.map(r=>[r.text,r.delivery])")),[['Nunca llegó','not_sent']]);
 assert.equal(s.run('queuedTexts().length'),0);
 assert.equal(posts.length,0);
});
test('An agent that is away does not keep the call from its conversation: choosing it selects it',async()=>{
 const c=await callOnRoom();const {s}=c,posts=[],room=s.context.fetch;
 s.context.fetch=async(path,options)=>{if(options?.method==='POST')posts.push([path,JSON.parse(options.body)]);return room(path,options)};
 s.run("people=[...people,{node:'fp-mac',thread_id:'b',title:'B',available:false,reach:{state:'offline'}}]");
 s.run("window.sidevoiceActions.selectParticipant('fp-mac|b')");
 await settleSoon();
 assert.deepEqual(posts.filter(([path])=>path.includes('/select')).map(([,body])=>body.thread_id),['b']);
 await s.run('toggleCall')();
});
test('A joined room goes back to the conversation this tab was on, even when its agent is away',async()=>{
 const s=setup();s.run("roomBinding=null;ws={};people=[{node:'fp-mac',thread_id:'b',available:false,reach:{state:'offline'}}];var chosen=null;select=async id=>{chosen=id}");
 s.context.sessionStorage={getItem:key=>key==='sidevoice.selected'?'fp-mac|b':null,setItem(){},removeItem(){}};
 assert.equal(await s.run('reselectRemembered()'),true);
 assert.equal(s.run('chosen'),'fp-mac|b');
});
test('A reload takes the call back: the tab keeps the ticket, the next join sends it, and a hang-up forgets it',async()=>{
 const c=await callOnRoom();const {s,first}=c;
 c.push(first,{type:'voice-ping',seq:1,data:{session_id:'s1'}});
 c.push(first,{type:'voice-ping',seq:2,data:{session_id:'s1'}});
 // The page goes away: it parks its call rather than hanging up, and leaves the ticket for the next load.
 first.close=function(code){this.closedWith=code;this.readyState=3};
 s.handlers.beforeunload();
 assert.equal(first.readyState,3);
 assert.equal(first.closedWith,undefined,'not 1000: the room parks the call');
 assert.deepEqual(JSON.parse(c.store['sidevoice.resume']),{session_id:'s1',token:'tok-a',last_seq:2,node:'fp-mac'},'kept with the machine it is for');
 // The next load of the same tab joins with it.
 const next=setup(),{sockets,tap}=joining(next);
 next.context.sessionStorage=storageOf(c.store);next.context.crypto={randomUUID:()=>'hello-id'};
 const joined=tap();
 const socket=await firstSocket(sockets);socket.readyState=1;socket.onopen();
 assert.deepEqual(plain(JSON.parse(socket.sent[0]).data.resume),{session_id:'s1',token:'tok-a',last_seq:2},'the room gets the ticket, not which machine this page kept it for');
 socket.onmessage({data:JSON.stringify({type:'voice-session',data:{session_id:'s1',resume:{token:'tok-b',seconds:60},resumed:true}})});
 await joined;
 assert.equal(next.run('sessionId'),'s1','the same session, taken back');
 // What the page had handled before the reload is not handled again.
 socket.onmessage({data:JSON.stringify({type:'voice-ping',seq:2,data:{session_id:'s1'}})});
 socket.onmessage({data:JSON.stringify({type:'voice-ping',seq:3,data:{session_id:'s1'}})});
 assert.equal(socket.sent.filter(m=>typeof m==='string'&&JSON.parse(m).type==='voice-pong').length,1);
 assert.equal(JSON.parse(c.store['sidevoice.resume']).token,'tok-b','the rotated token is what is kept');
 next.run('window.sidevoiceActions.toggleCall()');
 assert.equal(c.store['sidevoice.resume'],undefined,'a hang-up forgets it');
});

// ----- the call's voice: the VoiceHost the page drives, here a fake that records what it was asked -----
// `start` is what a started call's `ready` waits for (the models loading, the devices opening), given the call as well
// (a test replaces `voice.starts` to tell the call's story); `update` what a live change waits for. Each call is made by the
// host's `start(settings, options)`, which answers it at once; `stopped` lists the ids of the calls it was asked to stop.
function fakeVoice({start=async()=>{},update=async()=>{}}={}){
 const calls=[],said=[],created=[],routes=[],stopped=[];
 // What the voice is asked to say: a handle the test steps through (`step`), as the voice's own goes.
 const say=(text,options)=>{
  calls.push(['say',text,options]);const listeners=new Set();let settle;
  const handle={id:'say-'+(said.length+1),text,options,cancelled:false,
   cancel(){handle.cancelled=true;calls.push(['cancel',handle.id])},
   onEvent(listener){listeners.add(listener)},outcome:new Promise(resolve=>{settle=resolve}),step(event){for(const listener of listeners)listener(event);if(event.type==='done')settle(event.outcome)}};
  said.push(handle);return handle;
 };
 const owner={calls,said,created,routes,stopped,starts:start,routed:null,
  emit(name,value){(this.routed??created.at(-1))?.emit(name,value)},
  start(settings,options){
   calls.push(options?['start',settings,options]:['start',settings]);
   const on={},sub=name=>listener=>{(on[name]||=new Set()).add(listener);return ()=>on[name].delete(listener)};
   const call=Object.create(owner);call.id='call-'+(created.length+1);call.settings=settings;
   call.emit=(name,value)=>{for(const listener of on[name]||[])listener(value)};
   call.onTurn=sub('turn');call.onState=sub('state');call.onLevel=sub('level');call.onPlaybackLevel=sub('output');call.onTake=listener=>typeof owner.onTake==='function'?owner.onTake(listener):sub('take')(listener);call.onError=sub('error');
   // As the shared audio does: only a working call's lane can be given the microphone, and stopping it lets it go.
   call.active=false;
   call.ready=Promise.resolve().then(()=>owner.starts(settings,options,call)).then(()=>{
    if(call.over)throw Object.assign(Error('stopped'),{code:'stopped'});
    call.active=true;
   });
   call.ready.catch(()=>{});
   // As the voice's own: a second stop is the first, and one before it works rejects `ready` as `stopped`.
   call.over=false;
   call.stop=async()=>{if(call.over)return;call.over=true;calls.push(['stop']);stopped.push(call.id);call.active=false;if(owner.routed===call)owner.routed=null};
   call.update=async change=>{calls.push(['update',change]);await update(change)};
   created.push(call);return call;
  },
  async routeInput(call){if(call&&!call.active)throw new TypeError('a started call');routes.push(call?.id??null);this.routed=call},
  async preload(settings){calls.push(['preload',settings])},
  say,mute:muted=>calls.push(['mute',muted]),cancelInput:()=>calls.push(['cancelInput']),endInput:async()=>{calls.push(['endInput'])},
 };
 return owner;
}
// The desktop app's engine as the page reads it (`host.engine`): its catalogues, and the keys it keeps per provider.
function fakeEngine(catalogs){
 const calls=[],keys={};
 return {calls,catalogs:async()=>catalogs.map(catalog=>catalog.id==='local'||keys[catalog.id]?catalog:{...catalog,status:{stale:false,reason:{code:'credential-missing',params:{}}},models:[]}),
  setCredential:async(provider,key)=>{calls.push(['setCredential',provider,key]);if(key)keys[provider]=true;else delete keys[provider]},hasCredential:async provider=>!!keys[provider]};
}
// The desktop app's place for the voice is where the page finds it: `null` is a page with no voice at all.
function withVoice(s,voice,engine){const desktop=s.context.window.__sidevoiceHost||{};s.context.window.__sidevoiceHost={...desktop,host:{...desktop.host,...(voice?{voice}:{}),...(engine?{engine}:{})}};return voice}
function joining(s,{admission={admitted:true,reason:null,message:null,clients:1,max:8},start,voice=fakeVoice({start})}={}){
 const sockets=socketsOf(s);
 s.context.crypto={randomUUID:()=>'hello-id'};
 s.context.sessionStorage={getItem:key=>key==='sidevoice.selected'?'fp-mac|t-1':null,setItem(){},removeItem(){}};
 s.context.fetch=async path=>{if(admission==='unreachable'&&path.includes('/admission'))throw Error('Failed to fetch');return {ok:true,json:async()=>
  path.includes('/admission')?admission
  :path.includes('/participants')?{participants:[{thread_id:'t-1',title:'Astra',available:true,reach:{state:'listening'}}]}
  :{binding:null,room:{revision:0},clients:[],call:null,participants:[]}}};
 withVoice(s,voice);
 s.run("keepScreenAwake=()=>{};people=[{node:'fp-mac',thread_id:'t-1',title:'Astra',available:true,reach:{state:'listening'}}]");
 return {sockets,voice,tap:()=>s.run('toggleCall')()};
}
// `microphone`: what the platform says of the microphone when the call is joined (microphone-access.ts), where a test says.
async function callOnRoom({timers=null,clearTimers=null,indexedDB=null,outboxScope=null,stored=undefined,readingMode=false,microphone=null,voice:given=null,engine=null}={}){
 const s=setup({indexedDB,outboxScope,readingMode,...(stored?{stored}:{})});const sockets=socketsOf(s);let ids=0;
 if(microphone)s.run(`microphone.getSnapshot=()=>({state:'${microphone}'})`);
 s.context.crypto={randomUUID:()=>'id-'+(++ids)};
 s.context.window.sidevoiceUI=new Proxy({},{get:()=>()=>{}});
 const store={'sidevoice.selected':'fp-mac|a'};s.context.sessionStorage=storageOf(store);
 if(timers)s.context.setTimeout=timers;
 if(clearTimers)s.context.clearTimeout=handle=>{if(!clearTimers.delete(handle))clearTimeout(handle)};
 const voice=withVoice(s,given??fakeVoice(),engine);
 s.context.fetch=async path=>({ok:true,status:200,json:async()=>path.includes('/participants')
  ?{participants:[{thread_id:'a',title:'A',available:true,reach:{state:'listening'},epoch:0}]}
  :{binding:{thread_id:'a',title:'A',binding_id:'b'},room:{revision:0},clients:[],call:null,messages:[]}});
 s.run("RECONNECT_DELAYS_MS.splice(0,RECONNECT_DELAYS_MS.length,1,1);keepScreenAwake=()=>{};roomBinding={thread_id:'a',title:'A',binding_id:'b'}");
 const frames=socket=>socket.sent.filter(m=>typeof m==='string').map(m=>JSON.parse(m));
 const until=async(check,what)=>{for(let i=0;i<500;i++){if(check())return;await new Promise(resolve=>setTimeout(resolve,2))}assert.fail('never: '+what)};
 // The room answers the newest socket's hello.
 const answer=async data=>{const socket=sockets.at(-1);socket.readyState=1;socket.onopen();const hello=JSON.parse(socket.sent[0]);
  socket.onmessage({data:JSON.stringify({type:'voice-session',data})});await settleSoon();return {socket,hello}};
 const push=(socket,frame)=>socket.onmessage({data:JSON.stringify(frame)});
 const drop=socket=>{socket.readyState=3;socket.onclose({code:1006})};
 const joined=s.run('toggleCall')();
 await until(()=>sockets.length===1,'the call socket');
 const {socket,hello}=await answer({session_id:'s1',resume:{token:'tok-a',seconds:60},resumed:false});await joined;
 await s.run('refreshPeople()');
 return {s,sockets,voice,store,frames,answer,push,drop,until,first:socket,firstHello:hello};
}
// What the page sent the room, of one type, without what every frame carries.
const sentOf=(c,socket,type)=>c.frames(socket).filter(m=>m.type===type).map(m=>m.data);
// The voice's turn events, as it reports them.
const started=(turn_id,at=1)=>({turn_id,phase:'started',started_at:at});
const finished=(turn_id,text)=>({turn_id,phase:'finished',text,started_at:1,ended_at:2,merged:false,timings:{audio_ms:900,endpoint_silence_ms:400,recognition_ms:600}});
// The message the page sent for a turn's phase.
const turnSent=(c,socket,turn_id,phase)=>sentOf(c,socket,'voice-user-turn').filter(d=>d.turn_id===turn_id&&d.phase===phase);

test('A call joins the room while a provider\'s catalogue never answers',async()=>{
 const engine={...fakeEngine([]),catalogs:()=>new Promise(()=>{})};
 const c=await callOnRoom({engine});
 assert.equal(c.sockets.length,1);
 assert.equal(c.s.run('state.connecting'),false,'the join finished');
 assert.equal(c.s.run('state.voiceCatalogue.state'),'loading','the catalogue is still being read in the background');
 assert.equal(c.voice.calls[0][0],'start');
});

// The catalogue read twice at once (the stage as it first shows, Settings as it opens), each answered when the test says.
function overlappingReads(){
 const s=setup();const asked=[];
 withVoice(s,fakeVoice(),{...fakeEngine([]),catalogs:()=>new Promise((resolve,reject)=>asked.push({answer:id=>resolve([{id,name:null,status:{stale:false},models:[]}]),fail:()=>reject(Error('late'))}))});
 const load=()=>{let done=false;const reading=s.run('loadVoiceCatalogue')();reading.then(()=>{done=true});return {done:()=>done}};
 const catalogue=()=>plain(s.run('state.voiceCatalogue'));
 return {asked,load,seen:()=>[catalogue().state,catalogue().catalogs.map(c=>c.id)]};
}
test('The catalogue is ready once the latest read lands: an older one that lands first neither says so nor ends the wait',async()=>{
 const c=overlappingReads();
 const first=c.load();await settleSoon();const second=c.load();await settleSoon();
 c.asked[0].answer('older');await settleSoon();
 assert.deepEqual(c.seen(),['loading',[]]);assert.equal(first.done(),false,'whoever asked first waits for the latest');
 c.asked[1].answer('newer');await settleSoon();
 assert.deepEqual(c.seen(),['ready',['newer']]);assert.ok(first.done()&&second.done());
});
test('An older catalogue read that lands or fails late never replaces the latest one\'s answer',async()=>{
 for(const late of ['answer','fail']){
  const c=overlappingReads();
  c.load();await settleSoon();c.load();await settleSoon();
  c.asked[1].answer('newer');await settleSoon();
  c.asked[0][late]('older');await settleSoon();
  assert.deepEqual(c.seen(),['ready',['newer']],late);
 }
});

test('A call starts its voice with the halves of the settings, and only then joins the room with the hello the room takes',async()=>{
 const c=await callOnRoom();const {voice,firstHello}=c;
 assert.deepEqual(voice.calls.map(([name])=>name).slice(0,3),['start','mute','mute']);
 const settings=plain(c.s.run('voiceSettings'));
 assert.deepEqual(plain(voice.calls[0][1]),{
  input:{stt:settings.stt,endOfTurn:{kind:'silence'},patience:settings.patience,...turnInput(settings)},
  output:{tts:{catalog:settings.tts.catalog,model:settings.tts.model},voice:settings.tts.voice,speed:settings.tts.speed,fade_ms:settings.turn.fade_ms,language:settings.stt.language},
  audio_grace_ms:settings.turn.audio_grace_ms,
  idle_unload_minutes:settings.idle_unload_minutes,
 },'the settings this device keeps, as the two halves of the call; Smart as silence when its model is unavailable');
 assert.equal(firstHello.type,'client-ready');
 assert.deepEqual(Object.keys(firstHello.data).sort(),['conversation','speech','ui_language']);
 assert.deepEqual(plain(firstHello.data.speech),{on:true});
 assert.equal(firstHello.data.conversation,'a');
 assert.equal(c.s.run('sessionId'),'s1');
 c.s.run('window.sidevoiceActions.toggleCall()');
 assert.deepEqual(voice.calls.at(-1),['stop'],'a hang-up stops the voice');
});
test('A turn is said by its name in messages of the page\'s own, and its end follows its start without waiting for the room\'s answer',async()=>{
 const c=await callOnRoom();const {voice,first,s}=c;
 voice.emit('turn',started('u1',1000));
 voice.emit('turn',finished('u1','Hola'));
 const turns=sentOf(c,first,'voice-user-turn');
 assert.deepEqual(plain(turns.map(d=>[d.phase,d.turn_id,d.offline,d.session_id])),[['started','u1',null,'s1'],['finished','u1',null,'s1']],'one socket keeps them in order');
 assert.ok(turns[0].client_msg_id&&turns[0].client_msg_id!==turns[1].client_msg_id,'each a message of its own');
 assert.equal(turns[0].started_at,1000);
 assert.deepEqual(plain(turns[1].timings_ms),{audio_ms:900,endpoint_silence_ms:400,recognition_ms:600},'the voice\'s timings under the room\'s name');
 assert.equal('timings' in turns[1],false);
 assert.deepEqual([turns[1].text,turns[1].ended_at,turns[1].merged],['Hola',2,false]);
 assert.equal(s.run('history.at(-1).text'),'Hola');
 assert.equal(s.run('history.at(-1).delivery'),'pending');
 assert.equal(s.run('history.at(-1).segment'),'s1:user-turn:u1');
 const asked=voice.calls.length;
 c.push(first,{type:'voice-user-turn',data:{session_id:'s1',phase:'started',turn_id:'u1',revision:7,thread_id:'a'}});
 assert.equal(voice.calls.length,asked,'the room\'s answer is the page\'s: the voice is told nothing');
 for(const turn of turns)c.push(first,{type:'voice-ack',data:{client_msg_id:turn.client_msg_id}});
 assert.equal(s.run('outbox.list().length'),0,'acknowledged, forgotten');
});
test('Words said while the room was away go as their own offline message; a start the room refused does too',async()=>{
 const c=await callOnRoom();const {s,voice,first}=c;
 c.drop(first);
 voice.emit('turn',started('u2'));
 voice.emit('turn',finished('u2','Sin sala'));
 await c.until(()=>c.sockets.length===2,'an attempt');
 const {socket}=await c.answer({session_id:'s2',resume:{token:'new'},resumed:false});
 await c.until(()=>sentOf(c,socket,'voice-user-turn').length===1,'the words, once the new session holds');
 assert.deepEqual(plain(sentOf(c,socket,'voice-user-turn').map(d=>[d.phase,d.turn_id,d.offline,d.session_id])),[['finished','u2',true,'s2']],'its start was the old session\'s');
 voice.emit('turn',started('u3'));
 c.push(socket,{type:'error',data:{key:'room.no_conversation',client_msg_id:turnSent(c,socket,'u3','started')[0].client_msg_id}});
 voice.emit('turn',finished('u3','Rechazado'));
 assert.equal(turnSent(c,socket,'u3','finished')[0].offline,true);
 voice.emit('turn',started('u4'));
 c.push(socket,{type:'error',data:{key:'room.no_conversation',client_msg_id:turnSent(c,socket,'u4','started')[0].client_msg_id}});
 voice.emit('turn',{turn_id:'u4',phase:'cancelled',merged:false});
 assert.equal(turnSent(c,socket,'u4','cancelled').length,0,'a cancelled turn the room never took is nothing to say');
 s.run('disconnect()');
});
test('A reply is written at once and said by the voice; its handle lights the row and tells the room how it went',async()=>{
 const c=await callOnRoom();const {voice,first,s}=c;
 const reply={session_id:'s1',utterance_id:'r-1',revision:3,reply_revision:1,epoch:0,thread_id:'a',history_id:'h-1',text:'Buenos días',language:'es'};
 c.push(first,{type:'voice-reply',data:reply});
 assert.equal(s.run('history.at(-1).role'),'assistant');
 assert.equal(s.run('history.at(-1).text'),'Buenos días');
 assert.deepEqual(plain(voice.calls.at(-1)),['say','Buenos días',{language:'es'}]);
 const handle=voice.said[0];
 handle.step({type:'playing'});
 assert.deepEqual(plain(sentOf(c,first,'voice-playback').map(d=>[d.utterance_id,d.status,d.session_id])),[['r-1','playing','s1']]);
 assert.deepEqual(plain(s.run('karaokeState')),{segment:'h-1',from:0,to:0},'from its start the reply is being said');
 handle.step({type:'progress',sounding:[0,6],heard_chars:0});
 assert.deepEqual(plain(s.run('karaokeState')),{segment:'h-1',from:0,to:6});
 // Between its chunks nothing sounds: the reply is still being said, lit up to what was heard.
 handle.step({type:'progress',sounding:null,heard_chars:6});
 assert.deepEqual(plain(s.run('karaokeState')),{segment:'h-1',from:6,to:6});
 assert.equal(s.run("SessionState.conversationView(state).messages.at(-1).playback"),'playing');
 handle.step({type:'done',outcome:{status:'heard'}});
 assert.deepEqual(plain(sentOf(c,first,'voice-playback').at(-1)),{utterance_id:'r-1',status:'heard',heard_chars:11,session_id:'s1',client_msg_id:sentOf(c,first,'voice-playback').at(-1).client_msg_id});
 assert.equal(s.run('karaokeState'),null);
 c.push(first,{type:'voice-reply',data:{...reply,utterance_id:'r-2',session_id:'other'}});
 assert.equal(voice.said.length,1,'another session\'s reply is not said here');
 s.run('disconnect()');
});

test('The room\'s withdrawals cancel what it names, and each reply\'s end goes to the room in its words',async()=>{
 const c=await callOnRoom();const {voice,first,s}=c;
 const reply=(id,text)=>c.push(first,{type:'voice-reply',data:{session_id:'s1',utterance_id:id,revision:3,reply_revision:1,epoch:0,thread_id:'a',history_id:'h-'+id,text}});
 for(const id of ['r-1','r-2','r-3','r-4','r-5'])reply(id,'Hola mundo');
 assert.equal(voice.said.length,1,'same-epoch replies wait in FIFO order');
 const one=voice.said[0];
 one.step({type:'playing'});
 c.push(first,{type:'voice-reply-withdrawn',data:{session_id:'s1',utterance_ids:['r-2','gone'],reason:'newer_turn'}});
 assert.equal(one.cancelled,false,'an unstarted reply is withdrawn without cutting the playing one');
 c.push(first,{type:'voice-reply-withdrawn',data:{session_id:'s1',utterance_ids:['r-1'],reason:'focus_changed'}});
 one.step({type:'done',outcome:{status:'heard-up-to',heard_chars:4,reason:'cancelled'}});
 const three=voice.said[1];
 three.step({type:'done',outcome:{status:'heard-up-to',heard_chars:2,reason:'barge-in'}});
 const four=voice.said[2];
 four.step({type:'done',outcome:{status:'not-played',reason:'barge-in'}});
 const five=voice.said[3];
 five.step({type:'done',outcome:{status:'not-played',reason:'failed',code:'credential-missing'}});
 const ends=sentOf(c,first,'voice-playback').filter(d=>d.status!=='playing').map(d=>[d.utterance_id,d.status,d.reason,d.heard_chars]);
 assert.deepEqual(plain(ends),[
  ['r-2','unplayed','newer_turn',null],
  ['r-1','interrupted','focus_changed',4],
  ['r-3','interrupted','user_interrupted',2],
  ['r-4','unplayed','newer_turn',null],
  ['r-5','failed',null,null],
 ]);
 c.push(first,{type:'voice-reply-withdrawn',data:{session_id:'other',utterance_ids:['r-6'],reason:'newer_turn'}});
 s.run('disconnect()');
});
test('T03 a reply the room withdrew is written but never handed to either voice host',async()=>{
 const c=await callOnRoom();
 c.s.run("threadEpochs.set('a',2)");
 const turn=started('busy');c.voice.emit('turn',turn);
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'stale',thread_id:'a',revision:2,reply_revision:1,epoch:1,history_id:'stale-row',text:'Old answer'}});
 c.push(c.first,{type:'voice-reply-withdrawn',data:{session_id:'s1',utterance_ids:['stale'],reason:'newer_turn'}});
 c.voice.emit('turn',{turn_id:'busy',phase:'cancelled',merged:false});
 assert.equal(c.voice.said.length,0);
 assert.equal(c.s.run('history.at(-1).text'),'Old answer');
 assert.deepEqual(plain(sentOf(c,c.first,'voice-playback').map(d=>[d.utterance_id,d.status,d.reason])),[['stale','unplayed','newer_turn']]);
 c.s.run('disconnect()');
});
test('T03 an older epoch alone does not make a reply late: only the room withdraws it (sidevoice-core#248)',async()=>{
 const c=await callOnRoom();
 c.s.run("threadEpochs.set('a',2)");
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'older',thread_id:'a',revision:2,reply_revision:1,epoch:1,history_id:'older-row',text:'Older answer'}});
 assert.deepEqual(c.voice.said.map(s=>s.text),['Older answer']);
 assert.equal(sentOf(c,c.first,'voice-playback').length,0);
 c.s.run('disconnect()');
});
test('T03/T11 a reply from another device waits for the newer room epoch, never discarded against a cached one',async()=>{
 const c=await callOnRoom();let finish;
 c.s.context.fetch=async path=>path.includes('/participants')?new Promise(resolve=>{finish=participants=>resolve({ok:true,status:200,json:async()=>({participants})})}):{ok:true,status:200,json:async()=>({messages:[]})};
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'other-device',thread_id:'a',revision:2,reply_revision:2,epoch:1,history_id:'row',text:'Current answer'}});
 assert.equal(c.voice.said.length,0);assert.equal(sentOf(c,c.first,'voice-playback').length,0);
 const pending=c.s.run('refreshPeople()');finish([{thread_id:'a',epoch:1,available:true}]);await pending;
 assert.deepEqual(c.voice.said.map(s=>s.text),['Current answer']);
 c.push(c.first,{type:'voice-user-turn',data:{session_id:'s1',phase:'started',turn_id:'later',thread_id:'a',revision:3,epoch:2}});
 assert.equal(c.s.run("threadEpochs.get('a')"),2);
 const late=c.s.run('refreshPeople()');finish([{thread_id:'a',epoch:1,available:true}]);await late;
 assert.equal(c.s.run("threadEpochs.get('a')"),2,'a delayed poll cannot roll the epoch back');
 c.s.run('disconnect()');
});
test('T04 and T12 keep FIFO after skip, with no epoch change',async()=>{
 const c=await callOnRoom();
 for(const id of ['first','second'])c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:id,thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:id,text:id}});
 assert.deepEqual(c.voice.said.map(s=>s.text),['first']);
 c.voice.said[0].step({type:'playing'});
 c.s.run('skipReply()');
 assert.equal(c.voice.said[0].cancelled,true);
 c.voice.said[0].step({type:'done',outcome:{status:'heard-up-to',heard_chars:1,reason:'cancelled'}});
 assert.deepEqual(c.voice.said.map(s=>s.text),['first','second']);
 assert.equal(c.s.run("threadEpochs.get('a')"),0);
 assert.deepEqual(plain(sentOf(c,c.first,'voice-playback').filter(d=>d.status==='interrupted').map(d=>[d.reason,d.heard_chars])),[[null,1]]);
 assert.deepEqual(plain(sentOf(c,c.first,'reply-hearing').map(d=>[d.utterance_id,d.outcome,d.heard_chars??null])),[['first','heard',null]]);
 c.voice.said[1].step({type:'done',outcome:{status:'heard'}});
 c.s.run('disconnect()');
});
test('T14 explicit skip wins a competing withdrawal while retaining the confirmed extent',async()=>{
 const c=await callOnRoom();
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'skip-race',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'row',text:'Hello'}});
 const handle=c.voice.said[0];handle.step({type:'playing'});c.s.run('skipReply()');
 c.push(c.first,{type:'voice-reply-withdrawn',data:{session_id:'s1',utterance_ids:['skip-race'],reason:'newer_turn'}});
 handle.step({type:'done',outcome:{status:'heard-up-to',heard_chars:2,reason:'cancelled'}});
 handle.step({type:'done',outcome:{status:'heard-up-to',heard_chars:2,reason:'cancelled'}});
 assert.deepEqual(plain(sentOf(c,c.first,'voice-playback').filter(d=>d.status==='interrupted').map(d=>[d.reason,d.heard_chars])),[[null,2]]);
 assert.deepEqual(plain(sentOf(c,c.first,'reply-hearing').map(d=>[d.utterance_id,d.outcome])),[['skip-race','heard']]);
 c.s.run('disconnect()');
});
test('T14 Skip stays heard by choice through output, focus and barge-in callbacks',async()=>{
 for(const race of ['output','focus','barge-in']){
  const c=await callOnRoom();
  c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'choice',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'choice',text:'Hello'}});
  const handle=c.voice.said[0];handle.step({type:'playing'});c.s.run('skipReply()');
  if(race==='output')c.s.run("setSpeechOutput('agents_muted')");
  if(race==='focus')c.s.run("stopReplies('focus_changed')");
  if(race==='barge-in')handle.step({type:'done',outcome:{status:'heard-up-to',heard_chars:2,reason:'barge-in'}});
  handle.step({type:'done',outcome:{status:'heard-up-to',heard_chars:2,reason:'cancelled'}});
  assert.deepEqual(plain(sentOf(c,c.first,'voice-playback').filter(d=>d.status!=='playing').map(d=>[d.reason,d.heard_chars])),[[null,2]],race);
  assert.deepEqual(plain(sentOf(c,c.first,'reply-hearing').map(d=>d.outcome)),['heard'],race);
  c.s.run('disconnect()');
 }
});
test('T01 and T02 map played-zero barge-in to physical and semantic receipts before the terminal turn',async()=>{
 const c=await callOnRoom();
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'core-reply',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'row',text:'é🐙ab'}});
 const handle=c.voice.said[0];handle.step({type:'playing'});
 c.voice.emit('turn',started('spoken'));
 handle.step({type:'held',heard_chars:0});
 handle.step({type:'done',outcome:{status:'heard-up-to',heard_chars:0,reason:'barge-in'}});
 c.voice.emit('turn',finished('spoken','New words'));
 const frames=c.frames(c.first).filter(f=>['voice-playback','reply-hearing','voice-user-turn'].includes(f.type));
 assert.deepEqual(plain(frames.filter(f=>f.type==='voice-playback'&&f.data.status!=='playing').map(f=>[f.data.utterance_id,f.data.status,f.data.reason,f.data.heard_chars])),[['core-reply','interrupted','user_interrupted',0]]);
 assert.deepEqual(plain(frames.filter(f=>f.type==='reply-hearing').map(f=>[f.data.history_id,f.data.utterance_id,f.data.outcome,f.data.heard_chars??null])),[['row','core-reply','not_heard',null]]);
 assert.ok(frames.findIndex(f=>f.data.status==='interrupted')<frames.findIndex(f=>f.type==='reply-hearing'));
 assert.ok(frames.findIndex(f=>f.type==='reply-hearing')<frames.findIndex(f=>f.data.phase==='finished'));
 c.s.run('disconnect()');
});
test('T02b an acknowledged but refused start releases its gate and says why',async()=>{
 const c=await callOnRoom(),errors=[];
 c.s.context.window.sidevoiceUI={setBootError:value=>{errors.push(value)}};
 c.voice.emit('turn',started('refused'));
 const id=turnSent(c,c.first,'refused','started')[0].client_msg_id;
 c.push(c.first,{type:'voice-ack',data:{client_msg_id:id}});
 assert.equal(c.s.run('startMessageTurns.get('+JSON.stringify(id)+')'),'refused');
 c.push(c.first,{type:'error',data:{key:'room.input_backlog_full',client_msg_id:id}});
 assert.equal(c.s.run('startMessageTurns.size'),0);
 c.voice.emit('turn',{turn_id:'refused',phase:'cancelled',merged:false});
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'after-refusal',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'fresh',text:'Fresh reply'}});
 assert.deepEqual(c.voice.said.map(s=>s.text),['Fresh reply']);
 assert.ok(errors.some(Boolean),'the terminal refusal is visible');
 c.s.run('disconnect()');
});
test('A report of how a reply played or was heard, refused as stale, raises no banner (#199)',async()=>{
 const c=await callOnRoom(),errors=[];
 c.s.context.window.sidevoiceUI=new Proxy({setBootError:value=>{errors.push(value)}},{get:(ui,name)=>name in ui?ui[name]:()=>{}});
 const reply=id=>c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:id,thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:id,text:'Good morning'}});
 reply('gone');
 c.voice.said[0].step({type:'playing'});
 c.voice.said[0].step({type:'done',outcome:{status:'heard'}});
 const reports=[...sentOf(c,c.first,'voice-playback'),...sentOf(c,c.first,'reply-hearing')];
 assert.ok(reports.length>=3,'it said it was playing, and how it ended, and whether it was heard');
 // The room — restarted since, or no longer holding the reply — takes each message and refuses it as stale.
 for(const sent of reports){
  c.push(c.first,{type:'voice-ack',data:{client_msg_id:sent.client_msg_id}});
  c.push(c.first,{type:'error',data:{key:'room.stale_utterance',message:'Stale utterance.',client_msg_id:sent.client_msg_id}});
 }
 assert.deepEqual(errors.filter(Boolean),[],'nothing to show, and nothing to do');
 reply('after');
 assert.deepEqual(c.voice.said.map(s=>s.text),['Good morning','Good morning'],'the call goes on and says the next reply');
 // Any other refusal of such a report is still shown.
 c.push(c.first,{type:'error',data:{key:'room.receipt_invalid',message:'Invalid receipt.',client_msg_id:reports[0].client_msg_id}});
 assert.equal(errors.filter(Boolean).length,1);
 c.s.run('disconnect()');
});
test('Listening again to a reply names no utterance: the machine mints a fresh one for each press (#199)',async()=>{
 const c=await callOnRoom(),posts=[];
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'original',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'s1:voice:original',text:'Good morning'}});
 const fetching=c.s.context.fetch;
 c.s.context.fetch=async(url,options)=>{if(String(url).includes('/api/presentation/replay'))posts.push(JSON.parse(options.body));return fetching(url,options)};
 await c.s.run("replayReply('s1:voice:original')");
 await c.s.run("replayReply('s1:voice:original')");
 assert.deepEqual(posts,[{session_id:'s1',history_id:'s1:voice:original'},{session_id:'s1',history_id:'s1:voice:original'}]);
 c.s.run('disconnect()');
});
test('T01 a turn that comes to nothing resumes the reply it held, telling the room nothing of the pause, and every later reply plays after it (sidevoice-core#248)',async()=>{
 for(const ending of ['cancelled','no words','merged']){
  const c=await callOnRoom();
  const reply=(id,requested=false)=>c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:id,thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:id,text:id,requested}});
  reply('playing');reply('queued');reply('replay',true);
  const handle=c.voice.said[0];handle.step({type:'playing'});
  c.voice.emit('turn',started('empty'));
  handle.step({type:'held',heard_chars:1});
  assert.deepEqual(plain(c.s.run('karaokeState')),{segment:'playing',from:1,to:1},'held, lit up to what was heard');
  // The room advances the epoch at the start, whatever the turn comes to.
  c.push(c.first,{type:'voice-user-turn',data:{session_id:'s1',phase:'started',turn_id:'empty',thread_id:'a',revision:2,epoch:1}});
  assert.equal(sentOf(c,c.first,'voice-playback').some(d=>d.status!=='playing'),false,'nothing is retired while the turn is open');
  c.voice.emit('turn',ending==='cancelled'?{turn_id:'empty',phase:'cancelled',merged:false}:ending==='merged'?{...finished('empty','Half'),merged:true}:finished('empty','  '));
  const end=c.frames(c.first).find(f=>f.type==='voice-user-turn'&&f.data.turn_id==='empty'&&f.data.phase!=='started');
  assert.ok(end,'the terminal frame does not wait for the held reply: '+ending);
  const ofHeld=()=>c.frames(c.first).filter(f=>['voice-playback','reply-hearing'].includes(f.type)&&f.data.utterance_id==='playing'&&f.data.status!=='playing');
  assert.deepEqual(ofHeld(),[],'nothing of the held reply reaches the room');
  assert.equal(handle.cancelled,false);
  handle.step({type:'progress',sounding:[1,7],heard_chars:1});
  handle.step({type:'done',outcome:{status:'heard'}});
  assert.deepEqual(plain(ofHeld().map(f=>[f.type,f.data.status??f.data.outcome])),[['voice-playback','heard'],['reply-hearing','heard']],'it went on and was heard');
  assert.deepEqual(c.voice.said.map(s=>s.text),['playing'],'what waited holds until the room has taken the turn\'s end');
  // The room withdraws nothing for a turn that came to nothing: its acknowledgement lets the rest play, in order.
  c.push(c.first,{type:'voice-ack',data:{client_msg_id:end.data.client_msg_id}});
  assert.deepEqual(c.voice.said.map(s=>s.text),['playing','queued'],ending);
  c.voice.said[1].step({type:'done',outcome:{status:'heard'}});
  assert.deepEqual(c.voice.said.map(s=>s.text),['playing','queued','replay'],ending);
  // The agent's next reply, admitted by the room at the current epoch, plays after them.
  c.voice.said[2].step({type:'done',outcome:{status:'heard'}});
  c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'next',thread_id:'a',revision:2,reply_revision:2,epoch:1,history_id:'next',text:'next'}});
  assert.equal(c.voice.said.at(-1).text,'next');
  assert.equal(sentOf(c,c.first,'voice-playback').some(d=>d.reason==='newer_turn'),false,ending);
  c.s.run('disconnect()');
 }
});
test('T01 after words, what waited is held until the room takes them, and only its withdrawal drops a reply',async()=>{
 const c=await callOnRoom();
 const reply=(id,epoch=0)=>c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:id,thread_id:'a',revision:1,reply_revision:1,epoch,history_id:id,text:id}});
 reply('playing');reply('queued');reply('kept');
 const handle=c.voice.said[0];handle.step({type:'playing'});
 c.voice.emit('turn',started('words'));
 c.push(c.first,{type:'voice-user-turn',data:{session_id:'s1',phase:'started',turn_id:'words',thread_id:'a',revision:2,epoch:1}});
 handle.step({type:'held',heard_chars:1});
 handle.step({type:'done',outcome:{status:'heard-up-to',heard_chars:1,reason:'barge-in'}});
 c.voice.emit('turn',finished('words','Some words'));
 await c.until(()=>turnSent(c,c.first,'words','finished').length===1,'the words');
 assert.deepEqual(c.voice.said.map(s=>s.text),['playing'],'nothing starts before the room has taken the words');
 assert.equal(sentOf(c,c.first,'voice-playback').some(d=>d.utterance_id==='queued'||d.utterance_id==='kept'),false,'and nothing is dropped on its own');
 // The room says what the words made late before it acknowledges them.
 c.push(c.first,{type:'voice-reply-withdrawn',data:{session_id:'s1',utterance_ids:['queued'],reason:'newer_turn'}});
 assert.deepEqual(c.voice.said.map(s=>s.text),['playing']);
 c.push(c.first,{type:'voice-ack',data:{client_msg_id:turnSent(c,c.first,'words','finished')[0].client_msg_id}});
 assert.deepEqual(plain(sentOf(c,c.first,'voice-playback').filter(d=>d.utterance_id==='queued').map(d=>[d.status,d.reason])),[['unplayed','newer_turn']]);
 assert.deepEqual(c.voice.said.map(s=>s.text),['playing','kept'],'what the room did not withdraw plays');
 c.s.run('disconnect()');
});
test('T01 words over a held reply wait for its end before they go',async()=>{
 const c=await callOnRoom();
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'held',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'held',text:'Hello there'}});
 const handle=c.voice.said[0];handle.step({type:'playing'});
 c.voice.emit('turn',started('words'));
 handle.step({type:'held',heard_chars:2});
 c.voice.emit('turn',finished('words','New words'));
 assert.equal(turnSent(c,c.first,'words','finished').length,0,"the words wait for the held reply's end");
 handle.step({type:'done',outcome:{status:'heard-up-to',heard_chars:2,reason:'barge-in'}});
 await c.until(()=>turnSent(c,c.first,'words','finished').length===1,'words after the cut');
 const frames=c.frames(c.first);
 assert.ok(frames.findIndex(f=>f.type==='voice-playback'&&f.data.status==='interrupted')<frames.findIndex(f=>f.data.phase==='finished'));
 assert.deepEqual(plain(sentOf(c,c.first,'voice-playback').filter(d=>d.status!=='playing').map(d=>[d.reason,d.heard_chars])),[['user_interrupted',2]]);
 c.s.run('disconnect()');
});
test('T05 a checkpoint cut: the room withdraws the queued successor before taking the words; a manual replay it keeps plays after them',async()=>{
 const c=await callOnRoom(),reply=(id,requested=false)=>c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:id,thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:id,text:id,requested}});
 reply('first');reply('successor');reply('old-replay',true);
 const handle=c.voice.said[0];handle.step({type:'playing'});
 c.voice.emit('turn',started('checkpoint'));
 c.push(c.first,{type:'voice-user-turn',data:{session_id:'s1',phase:'started',turn_id:'checkpoint',revision:2,thread_id:'a',epoch:1}});
 handle.step({type:'held',heard_chars:2});
 handle.step({type:'done',outcome:{status:'heard-up-to',heard_chars:2,reason:'barge-in'}});
 c.voice.emit('turn',finished('checkpoint','New words'));
 const frames=c.frames(c.first),end=frames.findIndex(f=>f.type==='voice-user-turn'&&f.data.turn_id==='checkpoint'&&f.data.phase==='finished');
 assert.ok(end>0);
 assert.ok(frames.findIndex(f=>f.type==='voice-playback'&&f.data.utterance_id==='first'&&f.data.status!=='playing')<end,'the cut goes ahead of the words');
 assert.deepEqual(c.voice.said.map(s=>s.text),['first']);
 c.push(c.first,{type:'voice-reply-withdrawn',data:{session_id:'s1',utterance_ids:['successor'],reason:'newer_turn'}});
 c.push(c.first,{type:'voice-ack',data:{client_msg_id:frames[end].data.client_msg_id}});
 assert.deepEqual(plain(sentOf(c,c.first,'voice-playback').filter(d=>d.utterance_id==='successor').map(d=>[d.status,d.reason])),[['unplayed','newer_turn']]);
 assert.deepEqual(c.voice.said.map(s=>s.text),['first','old-replay'],'the room never withdraws a requested replay by epoch');
 c.voice.said[1].step({type:'done',outcome:{status:'heard'}});
 reply('new-replay',true);assert.equal(c.voice.said.at(-1).text,'new-replay');
 c.s.run('disconnect()');
});
test('T07 hang-up clears open turns, handles and deferred final sends before another call',async()=>{
 const c=await callOnRoom();
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'old',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'old',text:'Old reply'}});
 const handle=c.voice.said[0];handle.step({type:'playing'});
 c.voice.emit('turn',started('old-turn'));c.voice.emit('turn',finished('old-turn','Old words'));
 c.s.run('disconnect()');
 assert.deepEqual([c.s.run('openVoiceTurns.size'),c.s.run('turnNodes.size'),c.s.run('turnWireIds.size'),c.s.run('replyQueue.length')],[0,0,0,0]);
 const joining=c.s.run('toggleCall')();await c.until(()=>c.sockets.length===2,'new call');const {socket}=await c.answer({session_id:'s2',resume:{token:'tok-b'},resumed:false});await joining;
 handle.step({type:'done',outcome:{status:'heard-up-to',heard_chars:1,reason:'stopped'}});await settleSoon();
 assert.equal(c.s.run('outbox.list().length'),0,'a settled handle cannot restore the old call\'s words');
 assert.equal(turnSent(c,socket,'old-turn','finished').length,0,'old words never acquire the new session');
 c.s.run("threadEpochs.set('a',0)");
 c.push(socket,{type:'voice-reply',data:{session_id:'s2',utterance_id:'new',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'new',text:'New reply'}});
 assert.equal(c.voice.said.at(-1).text,'New reply');
 c.s.run('disconnect()');
});
test('T07 deferred final words keep their captured node through a replacement session',async()=>{
 const c=await callOnRoom();
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'reply',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'row',text:'Reply'}});
 const handle=c.voice.said[0];handle.step({type:'playing'});
 c.voice.emit('turn',started('during-drop'));c.voice.emit('turn',finished('during-drop','Words while away'));
 c.drop(c.first);await c.until(()=>c.sockets.length===2,'reconnect');
 const {socket}=await c.answer({session_id:'s2',resume:{token:'new'},resumed:false});
 handle.step({type:'done',outcome:{status:'heard-up-to',heard_chars:1,reason:'cancelled'}});
 await c.until(()=>turnSent(c,socket,'during-drop','finished').length===1,'offline final words');
 assert.equal(turnSent(c,socket,'during-drop','finished')[0].offline,true);
 assert.equal(turnSent(c,socket,'during-drop','finished')[0].thread_id,'a');
 c.s.run('disconnect()');
});
test('T04b the room withdrawing several queued replies for a turn with words drops each, and a fresh reply plays',async()=>{
 const c=await callOnRoom(),reply=(id,epoch=0)=>c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:id,thread_id:'a',revision:1,reply_revision:1,epoch,history_id:id,text:id}});
 reply('one');reply('two');reply('three');const handle=c.voice.said[0];handle.step({type:'playing'});
 c.voice.emit('turn',started('new-spoken'));handle.step({type:'done',outcome:{status:'heard-up-to',heard_chars:1,reason:'barge-in'}});
 c.voice.emit('turn',finished('new-spoken','New question'));
 c.push(c.first,{type:'voice-user-turn',data:{session_id:'s1',phase:'started',turn_id:'new-spoken',thread_id:'a',revision:2,epoch:1}});
 await c.until(()=>turnSent(c,c.first,'new-spoken','finished').length===1,'the words');
 c.push(c.first,{type:'voice-reply-withdrawn',data:{session_id:'s1',utterance_ids:['two','three'],reason:'newer_turn'}});
 c.push(c.first,{type:'voice-ack',data:{client_msg_id:turnSent(c,c.first,'new-spoken','finished')[0].client_msg_id}});
 assert.deepEqual(plain(sentOf(c,c.first,'voice-playback').filter(d=>d.status!=='playing').map(d=>[d.utterance_id,d.reason])),[['one','user_interrupted'],['two','newer_turn'],['three','newer_turn']]);
 reply('fresh',1);assert.equal(c.voice.said.at(-1).text,'fresh');
 c.s.run('disconnect()');
});
test('T08 typed context leaves queued playback and an open spoken turn untouched',async()=>{
 const c=await callOnRoom();
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'one',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'one',text:'One'}});
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'two',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'two',text:'Two'}});
 const handle=c.voice.said[0];handle.step({type:'playing'});
 c.voice.emit('turn',started('open'));
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'three',thread_id:'a',revision:2,reply_revision:2,epoch:1,history_id:'three',text:'Three'}});
 c.s.run("$('text-message').value='Typed context'");
 c.s.context.fetch=async()=>({ok:true,status:200,json:async()=>({accepted:true,messages:[]})});await c.s.run('sendText()');
 assert.equal(handle.cancelled,false);assert.equal(c.s.run("openVoiceTurns.has('open')"),true);
 assert.equal(sentOf(c,c.first,'voice-playback').some(d=>d.utterance_id==='two'),false,'neither typing nor the spoken start retires the queued old reply: only words would');
 assert.equal(sentOf(c,c.first,'voice-playback').some(d=>d.utterance_id==='three'),false,'typing does not retire a new held reply');
 c.s.run('disconnect()');
});
test('T06 output settings report local fate and send reliable eligibility without muting the mic',async()=>{
 const c=await callOnRoom();
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'reply',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'row',text:'Answer'}});
 const handle=c.voice.said[0];handle.step({type:'playing'});
 const beforeMute=c.voice.calls.filter(([name])=>name==='mute').length;
 c.s.run("setSpeechOutput('agents_muted')");
 assert.equal(handle.cancelled,true);
 handle.step({type:'done',outcome:{status:'heard-up-to',heard_chars:2,reason:'cancelled'}});
 assert.equal(c.voice.calls.filter(([name])=>name==='mute').length,beforeMute);
 assert.equal(sentOf(c,c.first,'voice-speech').at(-1).reason,'agents_muted');
 assert.equal(sentOf(c,c.first,'voice-playback').at(-1).reason,'agents_muted');
 c.s.run("setSpeechOutput('voice_off')");
 assert.equal(sentOf(c,c.first,'voice-speech').at(-1).reason,'voice_off');
 c.s.run("setSpeechOutput('on')");
 assert.equal(sentOf(c,c.first,'voice-speech').at(-1).on,true);
 c.s.run('disconnect()');
});
test('T06 output loss keeps the call speaking and keeps the device explanation',async()=>{
 const c=await callOnRoom(),reply=id=>c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:id,thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:id,text:id}});
 reply('speaking');const handle=c.voice.said[0];handle.step({type:'playing'});
 c.s.run("audioDevicesChanged({inputs:[],outputs:[],lost:{output:'disconnected'}})");
 assert.equal(c.s.run('speechOutput'),'on');assert.ok(!handle.cancelled);
 assert.equal(c.s.run('state.audioLost.output'),'disconnected');
 c.s.run('disconnect()');
});
test('T06a agents mute wins either terminal callback order and retains the scalar prefix',async()=>{
 for(const reason of ['barge-in','cancelled'])for(const first of ['interruption','outcome']){
  const c=await callOnRoom();
  c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'muted',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'muted',text:'é🐙ab'}});
  const handle=c.voice.said[0];handle.step({type:'playing'});
  c.s.run("setSpeechOutput('agents_muted')");
  const cut=()=>handle.step({type:'done',outcome:{status:'heard-up-to',heard_chars:2,reason:'barge-in'}});
  const outcome=()=>handle.step({type:'done',outcome:{status:'heard-up-to',heard_chars:2,reason}});
  if(first==='interruption'){cut();outcome()}else{outcome();cut()}
  assert.deepEqual(plain(sentOf(c,c.first,'voice-playback').filter(d=>d.status!=='playing').map(d=>[d.utterance_id,d.status,d.reason,d.heard_chars])),[['muted','interrupted','agents_muted',2]],`${reason}, ${first}`);
  assert.deepEqual(plain(sentOf(c,c.first,'reply-hearing').map(d=>[d.outcome,d.heard_chars??null,d.reason??null])),[['not_heard',null,null]],`${reason}, ${first}`);
  assert.deepEqual(plain(sentOf(c,c.first,'voice-speech').at(-1)),{session_id:'s1',client_msg_id:sentOf(c,c.first,'voice-speech').at(-1).client_msg_id,on:false,reason:'agents_muted'});
  c.s.run('disconnect()');
 }
});
test('T06b–c/T07 output, focus and disconnect choices report not_heard independently of a physical prefix',async()=>{
 for(const action of ['voice_off','focus_changed','connector_disconnected']){
  const c=await callOnRoom();
  c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:action,thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'s1:voice:'+action,text:'é🐙ab'}});
  const handle=c.voice.said[0];handle.step({type:'playing'});
  c.s.run(`stopReplies(${JSON.stringify(action)})`);
  handle.step({type:'done',outcome:{status:'heard-up-to',heard_chars:2,reason:'cancelled'}});
  assert.deepEqual(plain(sentOf(c,c.first,'voice-playback').filter(d=>d.status!=='playing').map(d=>[d.reason,d.heard_chars])),[[action,2]],action);
  assert.deepEqual(plain(sentOf(c,c.first,'reply-hearing').map(d=>[d.history_id,d.outcome,d.heard_chars??null])),[['s1:voice:'+action,'not_heard',null]],action);
  c.s.run('disconnect()');
 }
});
// Only the conversation in focus sounds (#200): the one on screen, or, minimised, the one selected on the call card.
const sayTo=(c,id,thread='a')=>c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:id,thread_id:thread,revision:1,reply_revision:1,epoch:0,history_id:'s1:voice:'+id,text:'Hola mundo'}});
const browseB="state.people.push({node:'fp-mac',thread_id:'b',title:'B',available:false});window.sidevoiceActions.selectParticipant('fp-mac|b')";
test('#200 picking another conversation cuts the one the call is on at once, and nothing of it sounds until it is picked again',async()=>{
 const c=await callOnRoom();
 sayTo(c,'one');sayTo(c,'two');
 const playing=c.voice.said[0];playing.step({type:'playing'});
 c.s.run(browseB);
 assert.equal(c.s.run('state.roomBinding.thread_id'),'a','B cannot be heard, so the call stays on A');
 assert.equal(playing.cancelled,true,'what A was saying is cut by the pick, not when the call goes over');
 playing.step({type:'done',outcome:{status:'heard-up-to',heard_chars:2,reason:'cancelled'}});
 sayTo(c,'three');
 assert.equal(c.voice.said.length,1,'what A says from now on is not said');
 const ended=sentOf(c,c.first,'voice-playback').filter(d=>d.status!=='playing').map(d=>[d.utterance_id,d.reason]).sort();
 assert.deepEqual(plain(ended),[['one','focus_changed'],['three','focus_changed'],['two','focus_changed']]);
 assert.deepEqual(plain(sentOf(c,c.first,'reply-hearing').map(d=>d.outcome)),['not_heard','not_heard','not_heard'],'they stay unheard, to be read, never replayed later');
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");
 sayTo(c,'four');
 assert.equal(c.voice.said.length,2,'A sounds again once it is the one in focus');
 c.s.run('disconnect()');
});
test('#200 minimised, the conversation selected on the call card sounds even if another is on screen behind it; the window back in front cuts it',async()=>{
 const c=await callOnRoom();
 c.s.context.document.hidden=true;await c.s.dispatch('visibilitychange',{});
 c.s.run(browseB);
 sayTo(c,'one');
 const playing=c.voice.said[0];playing.step({type:'playing'});
 assert.equal(playing.cancelled,false,'the card still has A selected');
 c.s.context.document.hidden=false;await c.s.dispatch('visibilitychange',{});
 assert.equal(playing.cancelled,true,'the window shows B again: A is not the one in focus');
 c.s.run('disconnect()');
});
// No loss of the link stops a reply already here (#220): it plays to its end, and the agent speaks until then.
const conversationA=(extra={})=>async path=>({ok:true,status:200,json:async()=>path.includes('/participants')
 ?{participants:'binding' in extra&&!extra.binding?[]:[{thread_id:'a',title:'A',available:true,reach:{state:'listening'},epoch:0,...extra.person}]}
 :{binding:'binding' in extra?extra.binding:{thread_id:'a',title:'A',binding_id:'b'},room:{revision:0},clients:[],call:null,messages:[]}});
const sounding=(c,state='playing')=>c.voice.emit('state',{listening:'listening',recognising:0,playback:state});
test('#220 a drop mid-reply stops nothing: the reply plays to its end and the next one after it, and the room is told on its return',async()=>{
 const c=await callOnRoom();
 sayTo(c,'one');sayTo(c,'two');
 const one=c.voice.said[0];one.step({type:'playing'});
 c.drop(c.first);
 await c.until(()=>c.sockets.length===2,'an attempt');
 assert.equal(one.cancelled,false,'what it was saying goes on');
 one.step({type:'done',outcome:{status:'heard'}});
 assert.equal(c.voice.said.length,2,'what came after it is said while the room is away');
 const two=c.voice.said[1];two.step({type:'playing'});two.step({type:'done',outcome:{status:'heard'}});
 await c.answer({session_id:'s1',resume:{token:'tok-b',seconds:60},resumed:true});
 await c.until(()=>!c.s.run('state.reconnecting'),'back in the call');
 assert.deepEqual(plain(sentOf(c,c.sockets.at(-1),'voice-playback').filter(d=>d.status!=='playing').map(d=>[d.utterance_id,d.status])),[['one','heard'],['two','heard']]);
 c.s.run('disconnect()');
});
test('#220 its conversation unreachable mid-reply, the agent speaks until the reply ends, and only then shows as wanted',async()=>{
 const c=await callOnRoom();
 const mood=()=>c.s.run('roomStore.getState().callCard.mood');
 sayTo(c,'one');
 const one=c.voice.said[0];one.step({type:'playing'});sounding(c);
 assert.equal(mood(),'speaking');
 // Its agent's connector goes away: the room lists the conversation offline.
 c.s.context.fetch=conversationA({person:{available:false,reach:{state:'offline'}}});
 await c.s.run('refreshPeople()');
 assert.equal(mood(),'speaking','the reply already here is still being said: no poster yet');
 assert.equal(one.cancelled,false);
 one.step({type:'done',outcome:{status:'heard'}});sounding(c,'idle');
 assert.equal(mood(),'offline','said to its end, it shows as wanted');
 c.s.run('disconnect()');
});
test('#220 its machine restarting mid-reply: a new session on the same conversation keeps the reply playing and the agent speaking',async()=>{
 const c=await callOnRoom();
 const mood=()=>c.s.run('roomStore.getState().callCard.mood');
 sayTo(c,'one');
 const one=c.voice.said[0];one.step({type:'playing'});sounding(c);
 c.drop(c.first);
 await c.until(()=>c.sockets.length===2,'an attempt');
 // The restarted room lost the session: a new one, on the same conversation under a new binding.
 c.s.context.fetch=conversationA({binding:{thread_id:'a',title:'A',binding_id:'b2'}});
 await c.answer({session_id:'s2',resume:{token:'tok-b',seconds:60},resumed:false});
 await c.until(()=>c.s.run('state.roomBinding?.binding_id')==='b2','the new binding');
 assert.equal(one.cancelled,false,'what it was saying goes on');
 assert.equal(mood(),'speaking');
 c.s.run('disconnect()');
});
test('#220 a restarted machine that has not got the conversation back yet: the reply plays on through it, and once it is back',async()=>{
 const c=await callOnRoom();
 sayTo(c,'one');
 const one=c.voice.said[0];one.step({type:'playing'});sounding(c);
 c.drop(c.first);
 await c.until(()=>c.sockets.length===2,'an attempt');
 // A new session that lands on no conversation: its agent has not come back to the room yet.
 c.s.context.fetch=conversationA({binding:null});
 await c.answer({session_id:'s2',resume:{token:'tok-b',seconds:60},resumed:false});
 await c.until(()=>!c.s.run('state.reconnecting')&&c.s.run('state.roomBinding')==null,'the call on no conversation');
 assert.equal(one.cancelled,false,'the room losing the conversation is not the person leaving it');
 // The agent is back, and the call goes back to its conversation.
 c.s.context.fetch=conversationA({binding:{thread_id:'a',title:'A',binding_id:'b3'}});
 await c.s.run('refreshPeople()');
 await c.until(()=>c.s.run('state.roomBinding?.binding_id')==='b3','the conversation back');
 assert.equal(one.cancelled,false,'what it says for it goes on');
 assert.equal(c.s.run('roomStore.getState().callCard.mood'),'speaking');
 c.s.run('disconnect()');
});
test('sidevoice-core#155 the room restarting while the person stays in the call: every reply already held plays in order, and its reports go to the new session',async()=>{
 const c=await callOnRoom();
 sayTo(c,'one');sayTo(c,'two');
 const one=c.voice.said[0];one.step({type:'playing'});
 c.drop(c.first);
 await c.until(()=>c.sockets.length===2,'an attempt');
 // The restarted room lost the session: a new one, on the same conversation; its epoch counts from nothing again.
 c.s.context.fetch=conversationA({binding:{thread_id:'a',title:'A',binding_id:'b2'}});
 await c.answer({session_id:'s2',resume:{token:'tok-b',seconds:60},resumed:false});
 await c.until(()=>c.s.run('state.roomBinding?.binding_id')==='b2','the new binding');
 one.step({type:'done',outcome:{status:'heard'}});
 assert.equal(c.voice.said.length,2,'the reply queued behind it is said, not dropped as the call having ended');
 const two=c.voice.said[1];two.step({type:'playing'});two.step({type:'done',outcome:{status:'heard'}});
 const last=c.sockets.at(-1);
 assert.deepEqual(plain(sentOf(c,last,'voice-playback').filter(d=>d.status!=='playing').map(d=>[d.session_id,d.utterance_id,d.status])),[['s2','one','heard'],['s2','two','heard']]);
 assert.deepEqual(plain(sentOf(c,last,'reply-hearing').map(d=>[d.history_id,d.outcome])),[['s1:voice:one','heard'],['s1:voice:two','heard']]);
 c.s.run('disconnect()');
});
test('sidevoice-core#155 a person who hung up and came back holds nothing of the old call: a reply of it is never said',async()=>{
 const c=await callOnRoom();
 c.s.run('disconnect()');
 assert.equal(c.s.run('callSessions.size'),0,'the hang-up ends the call, and the sessions with it');
 assert.equal(c.s.run("replyEligibility({session_id:'s1',thread_id:'a',epoch:0},{sessionId:'s2',earlierSessions:callSessions,threadId:'a',focused:true,epoch:0,openTurns:new Set(),output:'on'})"),'call_ended');
});
test('T07 deliberate hang-up offers a not_heard decision for a pending reply before closing',async()=>{
 const c=await callOnRoom();
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'hangup',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'s1:voice:hangup',text:'Answer'}});
 const handle=c.voice.said[0];
 c.s.run('disconnect()');
 assert.deepEqual(plain(sentOf(c,c.first,'reply-hearing').map(d=>[d.history_id,d.outcome,d.heard_chars??null])),[['s1:voice:hangup','not_heard',null]]);
 assert.equal(handle.cancelled,false,'the voice host is stopped with the call, not replayed');
 assert.equal(c.s.run('outbox.size'),0,'the ended session does not retry a receipt under a new one');
});
test('H3 Skip chosen before hang-up stays heard through delayed voice cancellation',async()=>{
 const c=await callOnRoom();
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'skip-hangup',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'s1:voice:skip-hangup',text:'Answer'}});
 const handle=c.voice.said[0];handle.step({type:'playing'});
 c.s.run('skipReply()');
 assert.equal(handle.cancelled,true,'voice cancellation is pending');
 c.s.run('disconnect()');
 handle.step({type:'done',outcome:{status:'heard-up-to',heard_chars:2,reason:'cancelled'}});
 assert.deepEqual(plain(sentOf(c,c.first,'reply-hearing').map(d=>[d.history_id,d.outcome,d.heard_chars??null])),[['s1:voice:skip-hangup','heard',null]]);
 assert.equal(sentOf(c,c.first,'reply-hearing').length,1,'the late callback cannot change the settled choice');
});
// The stage's balloon is the reply this page is saying, where it has got to: nothing plays, no balloon (#221).
const balloonOf=c=>plain(c.s.run('SessionState.conversationView(state).saying'));
test('#221 the balloon follows playback alone: none before a reply sounds, its words as they sound, none once it ends',async()=>{
 const c=await callOnRoom();
 const say=id=>c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:id,thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'s1:voice:'+id,text:'Hola mundo'}});
 say('one');say('two');
 assert.equal(balloonOf(c),null,'handed to the voice, not sounding yet: no balloon');
 const one=c.voice.said[0];one.step({type:'playing'});
 assert.equal(balloonOf(c).segment,'s1:voice:one');
 one.step({type:'progress',sounding:[0,4],heard_chars:0});
 assert.deepEqual(balloonOf(c).karaoke,{from:0,to:4});
 one.step({type:'done',outcome:{status:'heard'}});
 assert.equal(c.voice.said.length,2,'the next one is handed to the voice');
 assert.equal(balloonOf(c),null,'and is not shown before it sounds: nothing waits in a balloon');
 c.voice.said[1].step({type:'playing'});c.voice.said[1].step({type:'done',outcome:{status:'heard-up-to',heard_chars:2,reason:'barge-in'}});
 assert.equal(balloonOf(c),null,'cut short, it leaves none either');
 c.s.run('disconnect()');
});
test('#221 a reply cut when its machine restarted leaves no balloon once the call is back, though the room still lists it as playing',async()=>{
 const c=await callOnRoom();
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'cut',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'s1:voice:cut',text:'Lo tengo: es el bucle'}});
 const cut=c.voice.said[0];cut.step({type:'playing'});cut.step({type:'progress',sounding:[0,9],heard_chars:0});
 c.drop(c.first);
 await c.until(()=>c.sockets.length===2,'an attempt');
 cut.step({type:'done',outcome:{status:'heard-up-to',heard_chars:9,reason:'cancelled'}});
 // The restarted room has a new session for the call, and still lists the cut reply as playing.
 c.s.context.fetch=async path=>({ok:true,status:200,json:async()=>path.includes('/participants')
  ?{participants:[{thread_id:'a',title:'A',available:true,reach:{state:'listening'},epoch:0}]}
  :path.includes('/history')?{messages:[{id:'s1:voice:cut',thread:'a',role:'assistant',text:'Lo tengo: es el bucle',status:'playing',time:1,seq:1}]}
  :{binding:{thread_id:'a',title:'A',binding_id:'b2',epoch:0},room:{revision:0},clients:[],call:null,messages:[]}});
 await c.answer({session_id:'s2',resume:{token:'tok-b',seconds:60},resumed:false});
 await c.until(()=>c.s.run('state.roomBinding?.binding_id')==='b2','back in the call');
 await c.s.run('refreshHistory()');
 assert.equal(c.s.run("history.find(r=>r.segment==='s1:voice:cut').audio"),'playing');
 assert.equal(balloonOf(c),null,'it no longer plays: no balloon');
 // A newer reply plays and ends: the cut one does not come back in its place.
 c.push(c.sockets.at(-1),{type:'voice-reply',data:{session_id:'s2',utterance_id:'newer',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'s2:voice:newer',text:'Ya está'}});
 const newer=c.voice.said.at(-1);newer.step({type:'playing'});
 assert.equal(balloonOf(c).segment,'s2:voice:newer');
 newer.step({type:'done',outcome:{status:'heard'}});
 assert.equal(balloonOf(c),null);
 c.s.run('disconnect()');
});
test('T16 a written muted reply gets one reliable semantic receipt without an audio handle',async()=>{
 const c=await callOnRoom();
 const row={id:'s1:voice:written',thread:'a',role:'assistant',text:'Written only',status:'text_only',audio_reason:'agents_muted',hearing:null,hearing_unconfirmed:true,heard_chars:null,globally_heard:false,replayable:true,time:1,seq:1};
 c.s.context.fetch=async()=>({ok:true,status:200,json:async()=>({messages:[row]})});
 await c.s.run('refreshHistory()');await c.s.run('refreshHistory()');
 const receipts=sentOf(c,c.first,'reply-hearing');
 assert.equal(receipts.length,1,'polling does not duplicate a written acknowledgement');
 assert.deepEqual(plain([receipts[0].history_id,receipts[0].utterance_id,receipts[0].outcome,receipts[0].heard_chars??null]),['s1:voice:written','written','not_heard',null]);
 assert.equal(sentOf(c,c.first,'voice-playback').length,0,'written replies have no physical playback target');
 assert.deepEqual(plain([c.s.run("history[0].hearing"),c.s.run("history[0].hearing_unconfirmed")]),[null,true],'the mark waits for core confirmation');
 c.s.run('disconnect()');
});
test('H2 reading mode acknowledges visible shared audio and a reply muted during playback',async()=>{
 const c=await callOnRoom({readingMode:true});
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'local',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'s1:voice:local',text:'Local answer'}});
 const handle=c.voice.said[0];handle.step({type:'playing'});
 c.s.run("setSpeechOutput('agents_muted')");
 handle.step({type:'done',outcome:{status:'heard-up-to',heard_chars:2,reason:'cancelled'}});
 const rows=[
  {id:'s1:voice:shared',thread:'a',role:'assistant',text:'Shared answer',status:'playing',hearing:null,hearing_unconfirmed:true,time:1,seq:1},
  {id:'s1:voice:local',thread:'a',role:'assistant',text:'Local answer',status:'interrupted',hearing:null,hearing_unconfirmed:true,time:2,seq:2},
 ];
 c.s.context.fetch=async()=>({ok:true,status:200,json:async()=>({messages:rows})});
 await c.s.run('refreshHistory()');
 const decisions=plain(sentOf(c,c.first,'reply-hearing').map(d=>[d.history_id,d.outcome]));
 assert.ok(decisions.some(([id,outcome])=>id==='s1:voice:shared'&&outcome==='heard'),'the other device owning audio does not hide text delivered here');
 assert.ok(decisions.some(([id,outcome])=>id==='s1:voice:local'&&outcome==='heard'),'a local mute can be upgraded by visible written delivery');
 c.s.run('disconnect()');
});
test('H2 a hidden previously focused miss stays not heard and upgrades only when displayed',async()=>{
 const c=await callOnRoom({readingMode:true});
 c.s.run("state.people.push({node:'fp-mac',thread_id:'b',title:'B',available:false});setSpeechOutput('agents_muted');window.sidevoiceActions.selectParticipant('fp-mac|b')");
 assert.equal(c.s.run('historyThreadId()'),'fp-mac|b');
 const row={id:'s1:voice:hidden',thread:'a',role:'assistant',text:'Arrived in A',status:'text_only',audio_reason:'agents_muted',hearing:null,hearing_unconfirmed:true,time:1,seq:1};
 c.s.context.fetch=async()=>({ok:true,status:200,json:async()=>({messages:[row]})});
 await c.s.run('refreshHistory()');
 assert.deepEqual(plain(sentOf(c,c.first,'reply-hearing').map(d=>[d.history_id,d.outcome])),[['s1:voice:hidden','not_heard']]);
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");
 assert.deepEqual(plain(sentOf(c,c.first,'reply-hearing').map(d=>[d.history_id,d.outcome])),[['s1:voice:hidden','not_heard'],['s1:voice:hidden','heard']]);
 await c.s.run('refreshHistory()');
 assert.equal(sentOf(c,c.first,'reply-hearing').length,2,'repeat polls do not duplicate an outcome');
 c.s.run('disconnect()');
});
test('H2 default reading-off mode reports a visible muted shared reply as not heard',async()=>{
 const c=await callOnRoom();c.s.run("setSpeechOutput('agents_muted')");
 const row={id:'s1:voice:shared-default',thread:'a',role:'assistant',text:'Shared answer',status:'playing',hearing:null,hearing_unconfirmed:true,time:1,seq:1};
 c.s.context.fetch=async()=>({ok:true,status:200,json:async()=>({messages:[row]})});
 await c.s.run('refreshHistory()');
 assert.deepEqual(plain(sentOf(c,c.first,'reply-hearing').map(d=>[d.history_id,d.outcome])),[['s1:voice:shared-default','not_heard']]);
 c.s.run('disconnect()');
});
test('H4/T06c a visible unavailable conversation is acknowledged without moving audio focus',async()=>{
 const c=await callOnRoom({readingMode:true});
 c.s.run("state.people.push({node:'fp-mac',thread_id:'b',title:'B',available:false});setSpeechOutput('agents_muted');window.sidevoiceActions.selectParticipant('fp-mac|b')");
 assert.equal(c.s.run('state.roomBinding.thread_id'),'a');
 const row={id:'s1:voice:elsewhere',thread:'b',role:'assistant',text:'Other conversation',status:'text_only',audio_reason:'inactive_conversation',hearing:null,hearing_unconfirmed:true,heard_chars:null,globally_heard:false,replayable:true,time:1,seq:1};
 c.s.context.fetch=async()=>({ok:true,status:200,json:async()=>({messages:[row]})});
 await c.s.run('refreshHistory()');
 assert.deepEqual(plain(sentOf(c,c.first,'reply-hearing').map(d=>[d.history_id,d.outcome])),[['s1:voice:elsewhere','heard']]);
 assert.equal(c.s.run('state.roomBinding.thread_id'),'a','reading B did not switch the call');
 c.s.run('disconnect()');
});
test('H4/T07 a new call acknowledges retained visible text from a conversation it never focused',async()=>{
 const c=await callOnRoom({readingMode:true});
 c.s.run("state.people.push({node:'fp-mac',thread_id:'b',title:'B',available:false});setSpeechOutput('agents_muted')");
 c.s.run("state.history.push({segment:'old-session:voice:saved',thread:'fp-mac|b',role:'assistant',text:'Saved reply',audio:'text_only',hearing:null})");
 assert.equal(c.voice.created.some(call=>call!==c.voice.created[0]),false);
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|b')");
 assert.deepEqual(plain(sentOf(c,c.first,'reply-hearing').map(d=>[d.history_id,d.outcome])),[['old-session:voice:saved','heard']]);
 assert.equal(c.s.run('state.roomBinding.thread_id'),'a');
 c.s.run('disconnect()');
});
test('T06a a receipt before mute remains a genuine spoken interruption',async()=>{
 const c=await callOnRoom();
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'spoken',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'spoken',text:'Answer'}});
 const handle=c.voice.said[0];handle.step({type:'playing'});
 handle.step({type:'done',outcome:{status:'heard-up-to',heard_chars:2,reason:'barge-in'}});
 c.s.run("setSpeechOutput('agents_muted')");
 assert.deepEqual(plain(sentOf(c,c.first,'voice-playback').filter(d=>d.status!=='playing').map(d=>[d.reason,d.heard_chars])),[['user_interrupted',2]]);
 assert.equal(sentOf(c,c.first,'voice-speech').at(-1).reason,'agents_muted');
 c.s.run('disconnect()');
});
test('T11 reversed history and participant responses cannot undo globally confirmed hearing',async()=>{
 const c=await callOnRoom(),requests=[];
 c.s.context.fetch=async path=>new Promise(resolve=>requests.push({path,resolve}));
 const row=(heard,full=false)=>({id:'history-reply',thread:'a',role:'assistant',text:'Hello',status:full?'playback_finished':'interrupted',heard_chars:heard,hearing:full?'heard':'partial',hearing_unconfirmed:false,globally_heard:full,replayable:!full,time:1,seq:1});
 const older=c.s.run('refreshHistory()'),newer=c.s.run('refreshHistory()');
 requests[1].resolve({ok:true,status:200,json:async()=>({messages:[row(5,true)]})});await newer;
 requests[0].resolve({ok:true,status:200,json:async()=>({messages:[row(2)]})});await older;
 assert.deepEqual(plain(c.s.run("[history.find(r=>r.segment==='history-reply').heard_chars,history.find(r=>r.segment==='history-reply').globally_heard,history.find(r=>r.segment==='history-reply').replayable]")),[5,true,false]);
 const first=c.s.run('refreshPeople()'),second=c.s.run('refreshPeople()');
 requests[3].resolve({ok:true,status:200,json:async()=>({participants:[{thread_id:'a',epoch:1,unheard:{count:0}}]})});await second;
 requests[2].resolve({ok:true,status:200,json:async()=>({participants:[{thread_id:'a',epoch:0,unheard:{count:1}}]})});await first;
 assert.equal(c.s.run('state.people.find(p=>p.thread_id===\'a\').unheard.count'),0);
 assert.equal(c.s.run("threadEpochs.get('a')"),1);
 // A local confirmed receipt can land while a single older history request is in flight.
 const pending=c.s.run('refreshHistory()');
 c.s.run("state.history=state.history.map(r=>r.segment==='history-reply'?{...r,hearing:'heard',hearing_unconfirmed:false,globally_heard:true,heard_chars:5,audio:'playback_finished',replayable:false}:r)");
 requests[4].resolve({ok:true,status:200,json:async()=>({messages:[row(2)]})});await pending;
 assert.equal(c.s.run("history.find(r=>r.segment==='history-reply').heard_chars"),5);
 assert.equal(c.s.run("history.find(r=>r.segment==='history-reply').globally_heard"),true);
 c.s.run('disconnect()');
});
test('T06d/e return reconciliation shows only globally unheard rows and no notice bubble',async()=>{
 const c=await callOnRoom();let heard=false;
 c.s.context.fetch=async path=>({ok:true,status:200,json:async()=>path.includes('/participants')
  ?{participants:[{thread_id:'a',available:true,epoch:0,unheard:heard?null:{count:1,since:1}}]}
  :{messages:[{id:'reply',thread:'a',role:'assistant',text:'Answer',status:heard?'playback_finished':'interrupted',audio_reason:heard?null:'user_interrupted',heard_chars:heard?6:2,hearing:heard?'heard':'partial',hearing_unconfirmed:false,globally_heard:heard,replayable:!heard,time:1,seq:1},
   {id:'notice',thread:'a',role:'note',text:'',notice:{kind:heard?'reply_heard':'user_returned',corrects_message_id:'old',heard:[]},time:2,seq:2}]}});
 await c.s.run('refreshHistory()');await c.s.run('refreshPeople()');
 assert.equal(c.s.run("state.people.find(p=>p.thread_id==='a').unheard.count"),1);
 assert.equal(c.s.run("history.find(r=>r.segment==='reply').replayable"),true);
 heard=true;await c.s.run('refreshHistory()');await c.s.run('refreshPeople()');
 assert.equal(c.s.run('history.length'),1,'sidevoice-only notices never become person or agent bubbles');
 assert.equal(c.s.run("history[0].globally_heard"),true);
 assert.equal(c.s.run("history[0].replayable"),false);
 assert.equal(c.s.run("state.people.find(p=>p.thread_id==='a').unheard"),null);
 c.s.run('disconnect()');
});
test('F6 core-retained old unheard reply survives the live and session history caps',async()=>{
 const c=await callOnRoom();
 const messages=[{id:'old-miss',thread:'a',role:'assistant',text:'Manual replay remains available',status:'text_only',audio_reason:'voice_off',heard_chars:0,hearing:'not_heard',hearing_unconfirmed:false,globally_heard:false,replayable:true,time:1,seq:1}];
 for(let i=2;i<=1001;i++)messages.push({id:'recent-'+i,thread:'a',role:'user',text:'Recent '+i,status:'delivered',time:i,seq:i});
 c.s.context.fetch=async()=>({ok:true,status:200,json:async()=>({messages})});
 await c.s.run('refreshHistory()');
 const old=c.s.run("history.find(row=>row.segment==='old-miss')");
 assert.equal(old.text,'Manual replay remains available');
 assert.equal(old.replayable,true);
 assert.equal(c.s.run('history.length'),1001);
 assert.ok(JSON.parse(c.store['voice-room-transcript']).some(row=>row.segment==='old-miss'),'session cache retains the miss too');
 c.s.run('disconnect()');
});
test('R6 another device hearing an old miss retires its protected browser row',async()=>{
 const c=await callOnRoom(),requests=[];
 const miss={id:'old-miss',thread:'a',role:'assistant',text:'Manual replay remains available',status:'text_only',audio_reason:'voice_off',heard_chars:0,hearing:'not_heard',hearing_unconfirmed:false,globally_heard:false,replayable:true,time:1,seq:1};
 const recent=Array.from({length:1000},(_,i)=>({id:'recent-'+i,thread:'a',role:'user',text:'Recent '+i,status:'delivered',time:i+2,seq:i+2}));
 let heardElsewhere=false;
 c.s.context.fetch=async path=>{
  requests.push(String(path));
  const data=String(path).includes('resolve_id=old-miss')
   ?{messages:recent,resolved:[{...miss,status:'playback_finished',audio_reason:null,heard_chars:miss.text.length,hearing:'heard',hearing_unconfirmed:false,globally_heard:true,replayable:false}],missing_ids:[]}
   :{messages:heardElsewhere?recent:[miss,...recent]};
  return {ok:true,status:200,json:async()=>data};
 };
 await c.s.run('refreshHistory()');
 assert.equal(c.s.run("history.find(row=>row.segment==='old-miss').globally_heard"),false);
 heardElsewhere=true;await c.s.run('refreshHistory()');
 assert.ok(requests.some(path=>path.includes('thread_id=a')&&path.includes('resolve_id=old-miss')),'the retained ID is resolved explicitly');
 assert.equal(c.s.run("history.some(row=>row.segment==='old-miss')"),false,'the now-heard old row loses its cap exemption');
 assert.equal(JSON.parse(c.store['voice-room-transcript']).some(row=>row.segment==='old-miss'),false,'the cache loses its false miss too');
 assert.equal(c.s.run('history.length'),1000);
 c.s.run('disconnect()');
});
test('R6 an explicitly missing old ID is removed, while ordinary absent rows remain',async()=>{
 const c=await callOnRoom();
 c.s.run("state.history=[{segment:'evicted',thread:'fp-mac|a',role:'assistant',text:'Old miss',hearing:'not_heard',hearing_unconfirmed:false,globally_heard:false,replayable:true},{segment:'pending-local',thread:'fp-mac|a',role:'user',text:'Pending',draft:true}]");
 c.s.context.fetch=async path=>({ok:true,status:200,json:async()=>String(path).includes('resolve_id=evicted')
  ?{messages:[],resolved:[],missing_ids:['evicted']}:{messages:[]}});
 await c.s.run('refreshHistory()');
 assert.equal(c.s.run("history.some(row=>row.segment==='evicted')"),false);
 assert.equal(c.s.run("history.some(row=>row.segment==='pending-local')"),true,'absence alone does not delete a local row');
 c.s.run('disconnect()');
});
test('N4 slow batched resolution cannot starve fresh history across polling intervals',async()=>{
 const c=await callOnRoom(),gates=[];let recentReads=0,resolutionReads=0;
 c.s.run("state.history=Array.from({length:65},(_,i)=>({segment:'old-'+i,thread:'fp-mac|a',role:'assistant',text:'Old miss '+i,hearing:'not_heard',hearing_unconfirmed:false,globally_heard:false,replayable:true,time:i}))");
 c.s.context.fetch=async path=>{
  if(String(path).includes('resolve_id=')){
   ++resolutionReads;
   const ids=new URL(String(path),'https://room.example').searchParams.getAll('resolve_id');
   return {ok:true,status:200,json:async()=>new Promise(resolve=>gates.push({ids,resolve}))};
  }
  const number=++recentReads;
  return {ok:true,status:200,json:async()=>({messages:[{id:'fresh-'+number,thread:'a',role:'user',text:'Fresh '+number,status:'delivered',time:100+number,seq:100+number}]})};
 };
 const first=c.s.run('refreshHistory()');await c.until(()=>gates.length===1,'first 64-ID resolution batch');
 assert.equal(c.s.run("history.some(row=>row.segment==='fresh-1')"),true,'recent history renders before old IDs resolve');
 const second=c.s.run('refreshHistory()');
 await c.until(()=>c.s.run("history.some(row=>row.segment==='fresh-2')"),'next polling interval renders');
 assert.equal(resolutionReads,1,'the machine has one resolution pipeline');
 const firstBatch=gates[0];
 firstBatch.resolve({messages:[],resolved:[{id:firstBatch.ids[0],thread:'a',role:'assistant',text:'Old miss 0',status:'playback_finished',heard_chars:10,hearing:'heard',hearing_unconfirmed:false,globally_heard:true,replayable:false,time:0}],missing_ids:firstBatch.ids.slice(1)});
 await c.until(()=>gates.length===2,'second ID resolution batch');
 assert.equal(c.s.run("history.find(row=>row.segment==='old-0').globally_heard"),true,'a completed batch reconciles immediately');
 const third=c.s.run('refreshHistory()');
 await c.until(()=>c.s.run("history.some(row=>row.segment==='fresh-3')"),'third polling interval renders');
 assert.equal(resolutionReads,2,'polls do not duplicate slow ID batches');
 gates[1].resolve({messages:[],resolved:[],missing_ids:gates[1].ids});
 await Promise.all([first,second,third]);
 assert.deepEqual(plain(c.s.run("history.filter(row=>row.segment?.startsWith('fresh-')).map(row=>row.segment)")),['fresh-1','fresh-2','fresh-3']);
 assert.equal(c.s.run("history.some(row=>row.segment==='old-64')"),false);
 assert.equal(c.s.run("history.some(row=>row.role==='assistant'&&row.globally_heard===false)"),false);
 assert.equal(JSON.parse(c.store['voice-room-transcript']).some(row=>row.globally_heard===false),false);
 c.s.run('disconnect()');
});
test('T11 a delayed transcript keeps its captured focus through a later selection',async()=>{
 const c=await callOnRoom();
 c.voice.emit('turn',started('captured'));
 c.s.run("state.roomBinding={thread_id:'b',binding_id:'new'}");
 c.voice.emit('turn',finished('captured','Original conversation'));
 const end=turnSent(c,c.first,'captured','finished')[0];
 assert.deepEqual([end.thread_id,end.binding_id],['a','b']);
 c.s.run('disconnect()');
});
for(const phase of ['pending STT','merge hold'])test(`A to B during ${phase} keeps independent call transcripts`,async()=>{
 const c=await callOnRoom(),{s,voice}=c;
 const a=voice.created[0];
 s.run("state.people=[{node:'fp-mac',thread_id:'a',title:'A'},{node:'fp-mac',thread_id:'b',title:'B'}]");
 a.emit('turn',started('a-turn'));
 s.context.fetch=async(path,options)=>({ok:true,status:200,json:async()=>String(path).includes('/select')||options?.method==='POST'?{}
  :{binding:{thread_id:'b',title:'B',binding_id:'b-binding'},room:{revision:1},clients:[],call:null,participants:[]}});
 if(phase==='merge hold')a.emit('turn',finished('a-turn','Private instruction for A'));
 await s.run("select('fp-mac|b')");
 assert.equal(voice.created.length,2);
 assert.equal(voice.routed,voice.created[1]);
 if(phase==='pending STT')a.emit('turn',finished('a-turn','Private instruction for A'));
 const b=voice.created[1];b.emit('turn',started('b-turn'));b.emit('turn',finished('b-turn','Instruction for B'));
 const aEnd=turnSent(c,c.first,'a-turn','finished')[0],bEnd=turnSent(c,c.first,'b-turn','finished')[0];
 assert.deepEqual([aEnd.thread_id,aEnd.binding_id,aEnd.text],['a','b','Private instruction for A']);
 assert.deepEqual([bEnd.thread_id,bEnd.binding_id,bEnd.text],['b','b-binding','Instruction for B']);
 assert.equal(sentOf(c,c.first,'voice-user-turn').some(row=>row.text?.includes('Private instruction for A. Instruction for B')),false);
 s.run('disconnect()');
});
test('a delayed native A start after selecting B retains A binding',async()=>{
 const c=await callOnRoom(),{s,voice}=c,a=voice.created[0];
 s.run("state.people=[{node:'fp-mac',thread_id:'a',title:'A'},{node:'fp-mac',thread_id:'b',title:'B'}]");
 s.context.fetch=async(path,options)=>({ok:true,status:200,json:async()=>String(path).includes('/select')||options?.method==='POST'?{}
  :{binding:{thread_id:'b',binding_id:'b-binding'},room:{revision:1},clients:[],call:null,participants:[]}});
 await s.run("select('fp-mac|b')");
 await new Promise(resolve=>setTimeout(resolve,0));
 a.emit('turn',started('a-delayed'));a.emit('turn',finished('a-delayed','Private words for A'));
 const b=voice.created[1];b.emit('turn',started('b-current'));b.emit('turn',finished('b-current','Words for B'));
 const aStart=turnSent(c,c.first,'a-delayed','started')[0],aEnd=turnSent(c,c.first,'a-delayed','finished')[0];
 const bStart=turnSent(c,c.first,'b-current','started')[0],bEnd=turnSent(c,c.first,'b-current','finished')[0];
 assert.deepEqual([aStart.thread_id,aStart.binding_id,aEnd.thread_id,aEnd.binding_id,aEnd.text],['a','b','a','b','Private words for A']);
 assert.deepEqual([bStart.thread_id,bStart.binding_id,bEnd.thread_id,bEnd.binding_id,bEnd.text],['b','b-binding','b','b-binding','Words for B']);
 s.run('disconnect()');
});
test('A words that end after B took the microphone are written in A, and B shows its own call state',async()=>{
 const c=await callOnRoom(),{s,voice}=c,a=voice.created[0];
 s.run("state.people=[{node:'fp-mac',thread_id:'a',title:'A'},{node:'fp-mac',thread_id:'b',title:'B'}]");
 a.emit('state',{listening:'speaking',recognising:0,playback:'idle',microphone:'live'});
 a.emit('turn',started('a-open'));
 s.context.fetch=async(path,options)=>({ok:true,status:200,json:async()=>String(path).includes('/select')||options?.method==='POST'?{}
  :{binding:{thread_id:'b',binding_id:'b-binding'},room:{revision:1},clients:[],call:null,participants:[]}});
 voice.starts=async(settings,options,call)=>{call.emit('state',{listening:'listening',recognising:0,playback:'idle',microphone:'live'})};
 await s.run("select('fp-mac|b')");
 assert.equal(s.run('state.voiceState.listening'),'listening','the focused call is B, whose last state was listening');
 assert.equal(s.run('state.userLive'),false);
 const b=voice.created[1];b.emit('turn',started('b-open'));
 a.emit('turn',finished('a-open','Words for A'));
 assert.deepEqual(JSON.parse(s.run("JSON.stringify(state.history.filter(r=>r.role==='user').map(r=>[r.thread,r.text]))")),[['fp-mac|a','Words for A']]);
 assert.equal(s.run('state.userTurn.id'),'b-open','B keeps its own open turn');
 s.run('disconnect()');
});
test('stopping routed A while B starts does not cancel B or route its words to A',async()=>{
 const c=await callOnRoom(),{s,voice}=c;
 s.run("state.people=[{node:'fp-mac',thread_id:'a',title:'A'},{node:'fp-mac',thread_id:'b',title:'B'}]");
 let release;const starting=new Promise(resolve=>{release=resolve});
 voice.starts=async(settings,options,call)=>{if(call.id==='call-2')await starting};
 s.context.fetch=async(path,options)=>({ok:true,status:200,json:async()=>String(path).includes('/select')||options?.method==='POST'?{}
  :{binding:{thread_id:'b',binding_id:'b-binding'},room:{revision:1},clients:[],call:null,participants:[]}});
 const selected=s.run("select('fp-mac|b')");
 await c.until(()=>voice.created.length===2,'B starts while A is routed');
 await s.run("disposeConversation('fp-mac|a')");
 assert.deepEqual(voice.stopped,['call-1'],'A was stopped, B was not');
 release();await selected;
 assert.equal(voice.routed,voice.created[1]);
 voice.created[1].emit('turn',started('b-after-a'));
 voice.created[1].emit('turn',finished('b-after-a','Only B'));
 assert.equal(turnSent(c,c.first,'b-after-a','finished')[0].thread_id,'b');
 s.run('disconnect()');
});
test('new focus waits for acknowledged input routing before changing binding',async()=>{
 const c=await callOnRoom(),{s,voice}=c;
 let release;const gate=new Promise(resolve=>{release=resolve});
 const original=voice.routeInput.bind(voice);
 voice.routeInput=async call=>{if(call&&call!==voice.created[0])await gate;await original(call)};
 s.context.fetch=async()=>({ok:true,status:200,json:async()=>({binding:{thread_id:'b',binding_id:'b-binding'},room:{revision:1},clients:[],call:null,participants:[]})});
 const selected=s.run("select('fp-mac|b')");
 await c.until(()=>voice.created.length===2,'new conversation call');
 assert.equal(s.run('targetId()'),'fp-mac|a');
 release();await selected;
 assert.equal(s.run('targetId()'),'fp-mac|b');
 assert.equal(voice.routed,voice.created[1]);
 s.run('disconnect()');
});
test('overlapping focus requests end routed to the latest conversation',async()=>{
 const c=await callOnRoom(),{s,voice}=c;
 let response=0;
 s.context.fetch=async()=>({ok:true,status:200,json:async()=>({binding:{thread_id:++response===1?'b':'c',binding_id:'binding-'+response},room:{revision:response},clients:[],call:null,participants:[]})});
 await Promise.all([s.run('refresh()'),s.run('refresh()')]);
 assert.equal(s.run('targetThread()'),'c');
 assert.equal(voice.routed,voice.created.at(-1));
 s.run('disconnect()');
});
test('stale presentation response cannot route input after newer focus',async()=>{
 const c=await callOnRoom(),requests=[];
 c.s.context.fetch=async()=>new Promise(resolve=>requests.push(resolve));
 const old=c.s.run('refresh()'),recent=c.s.run('refresh()');
 const answer=(resolve,thread)=>resolve({ok:true,status:200,json:async()=>({binding:{thread_id:thread,binding_id:'binding-'+thread},room:{revision:2},clients:[],call:null,participants:[]})});
 await c.until(()=>requests.length===2,'two presentation requests');
 answer(requests[1],'c');await recent;
 const count=c.voice.routes.length;
 answer(requests[0],'b');await old;
 assert.equal(c.s.run('targetThread()'),'c');
 assert.equal(c.voice.routes.length,count);
 c.s.run('disconnect()');
});
test('successful join routes and unmutes before first speech',async()=>{
 const c=await callOnRoom();
 assert.equal(c.s.run('state.connecting'),false);
 assert.equal(c.s.run('state.micEnabled'),true);
 assert.equal(c.voice.routed,c.voice.created[0]);
 assert.equal(c.voice.calls.filter(([name])=>name==='mute').at(-1)[1],false);
 c.s.run('disconnect()');
});
// web#190, web#192: the browser's shared audio stops a call when it cannot go on (its speaker broke, an output went away): it
// says why and that it is idle. A call that stopped is over, so the page makes another for the conversation, and the
// person is heard again without hanging up. (A microphone that goes away is no such end: the call goes on speaking.)
const stopByVoice=(call,code='audio-output-failed')=>{
 call.active=false;
 call.emit('error',Object.assign(Error(code),{code}));
 call.emit('state',{listening:'idle',recognising:0,playback:'idle',microphone:'live'});
};
// What a call that works tells: it listens.
const listeningAfterStart=voice=>{voice.starts=async(settings,options,call)=>{call.emit('state',{listening:'listening',recognising:0,playback:'idle',microphone:'live'})}};
test('a call the voice stopped is replaced by another and given the microphone at the next beat',async()=>{
 const c=await callOnRoom(),{s,voice}=c,a=voice.created[0];
 listeningAfterStart(voice);
 const starts=()=>voice.calls.filter(([name])=>name==='start').length,before=starts();
 stopByVoice(a);voice.routed=null;
 await s.run('refresh()');
 assert.equal(starts(),before+1,'started anew');
 const next=voice.created.at(-1);assert.notEqual(next,a);
 assert.deepEqual(voice.stopped,['call-1'],'the call that ended is let go');
 assert.equal(voice.routed,next,'and the new one given the microphone');
 assert.equal(voice.calls.filter(([name])=>name==='mute').at(-1)[1],false,'unmuted');
 next.emit('turn',started('after'));next.emit('turn',finished('after','Heard again'));
 assert.equal(turnSent(c,c.first,'after','finished')[0].text,'Heard again');
 await s.run('refresh()');
 assert.equal(starts(),before+1,'a call that hears is left alone');
 s.run('disconnect()');
});
test('a conversation whose call the voice stopped is replaced when the call goes back to it',async()=>{
 const c=await callOnRoom(),{s,voice}=c,a=voice.created[0];
 toB(c);await s.run("select('fp-mac|b')");
 const b=voice.created[1];assert.equal(voice.routed,b);
 stopByVoice(a);
 const starts=()=>voice.calls.filter(([name])=>name==='start').length,before=starts();
 c.s.context.fetch=async(path,options)=>({ok:true,status:200,json:async()=>String(path).includes('/select')||options?.method==='POST'?{}
  :{binding:{thread_id:'a',title:'A',binding_id:'a-again'},room:{revision:2},clients:[],call:null,participants:[]}});
 await s.run("select('fp-mac|a')");
 assert.equal(starts(),before+1,'A started anew');
 assert.equal(voice.routed,voice.created.at(-1),'A hears the microphone');
 assert.notEqual(voice.routed,a);
 s.run('disconnect()');
});
test('a call the voice could not start anew leaves the microphone with nobody, and a later beat tries again',async()=>{
 const c=await callOnRoom(),{s,voice}=c,a=voice.created[0];
 const said=[];s.context.window.sidevoiceUI=new Proxy({},{get:(_,key)=>key==='setBootError'?value=>said.push(value):()=>{}});
 stopByVoice(a);voice.routed=null;
 let fail=true;
 voice.starts=async(settings,options,call)=>{if(fail)throw Object.assign(Error('models-load-failed'),{code:'models-load-failed'});call.emit('state',{listening:'listening',recognising:0,playback:'idle',microphone:'live'})};
 await s.run('refresh()');
 assert.equal(voice.routed,null,'nobody has the microphone');
 assert.equal(s.run('voice'),null);
 assert.ok(said.some(Boolean),'the failure is said');
 fail=false;
 await s.run('refresh()');
 assert.equal(voice.routed,voice.created.at(-1),'the next beat gives it back');
 assert.equal(s.run('voice'),voice.created.at(-1));
 s.run('disconnect()');
});
test('a late terminal retains source call after many later starts',async()=>{
 const c=await callOnRoom(),a=c.voice.created[0];
 a.emit('turn',started('old'));
 for(let i=0;i<65;i++)a.emit('turn',started('later-'+i));
 a.emit('turn',finished('old','Old target words'));
 assert.equal(turnSent(c,c.first,'old','finished')[0].text,'Old target words');
 c.s.run('disconnect()');
});
test('a binding replacement preserves an already started turn target',async()=>{
 const c=await callOnRoom(),a=c.voice.created[0];
 a.emit('turn',started('before-rebind'));
 c.s.context.fetch=async()=>({ok:true,status:200,json:async()=>({binding:{thread_id:'a',binding_id:'next-binding'},room:{revision:1},clients:[],call:null,participants:[]})});
 await c.s.run('refresh()');
 a.emit('turn',finished('before-rebind','Before'));
 // Heard after the rebind: the voice stamps it then.
 a.emit('turn',started('after-rebind',Date.now()));a.emit('turn',finished('after-rebind','After'));
 assert.equal(turnSent(c,c.first,'before-rebind','finished')[0].binding_id,'b');
 assert.equal(turnSent(c,c.first,'after-rebind','finished')[0].binding_id,'next-binding');
 c.s.run('disconnect()');
});
// ----- web #140 review: F1 a failed switch, F2 trial routing, F3 activation bindings, F4 disposal with open turns -----
const toB=(c,binding_id='b-binding')=>{
 c.s.run("state.people=[{node:'fp-mac',thread_id:'a',title:'A'},{node:'fp-mac',thread_id:'b',title:'B'}]");
 c.s.context.fetch=async(path,options)=>({ok:true,status:200,json:async()=>String(path).includes('/select')||options?.method==='POST'?{}
  :{binding:{thread_id:'b',title:'B',binding_id},room:{revision:1},clients:[],call:null,participants:[]}});
};
for(const failing of ['start','routeInput'])test(`F1 B's ${failing} rejected: B is selected and nobody has the microphone, never A; a later refresh gives it to B`,async()=>{
 const c=await callOnRoom(),{s,voice}=c,a=voice.created[0];
 assert.equal(voice.routed,a);
 toB(c);
 const said=[];s.context.window.sidevoiceUI=new Proxy({},{get:(_,key)=>key==='setBootError'?value=>said.push(value):()=>{}});
 let fail=true;
 const route=voice.routeInput.bind(voice);
 if(failing==='start')voice.starts=async()=>{if(fail)throw Object.assign(Error('models-load-failed'),{code:'models-load-failed'})};
 else voice.routeInput=async call=>{if(fail&&call&&call!==a)throw Object.assign(Error('audio-output-failed'),{code:'audio-output-failed'});await route(call)};
 await s.run("select('fp-mac|b')");
 assert.equal(s.run('targetId()'),'fp-mac|b','the room selected B');
 assert.equal(voice.routed,null,'A no longer hears the microphone');
 assert.equal(voice.routes.at(-1),null);
 assert.equal(s.run('voice'),null,'no call is shown as listening');
 assert.ok(said.some(Boolean),'the failure is said');
 fail=false;
 await s.run('refresh()');
 assert.equal(voice.routed?.id,voice.created.at(-1).id,'the next refresh gives B the microphone');
 assert.notEqual(voice.routed,a);
 s.run('disconnect()');
});
test('F2 each try that records gives its call the microphone only once started, and again after a retune; a voice try never has it',async()=>{
 const s=setup({strictDOM:true}),voice=withVoice(s,fakeVoice());s.context.localStorage.setItem('sidevoice.settings','{}');
 const stt=s.run("window.sidevoiceActions.tryVoiceSettings('stt',{keep:false})");
 await settleSoon();
 voice.emit('turn',{phase:'finished',turn_id:'t1',text:'hola'});
 assert.equal(plain(await stt).text,'hola');
 assert.deepEqual([...voice.routes],['call-1',null],'routed as it starts, fenced off when the take ends (and so no longer its to release)');
 const tts=s.run("window.sidevoiceActions.tryVoiceSettings('tts',{text:'hola',keep:false})");
 await settleSoon();
 voice.said.at(-1).step({type:'done',outcome:{status:'heard'}});
 await tts;
 assert.deepEqual([...voice.routes],['call-1',null],'a voice try only listens: its call never gets the microphone');
 s.run("roomStore.patch({voiceDraft:{...voiceSettings,end_of_turn:'silence'}})");
 const turn=s.run('window.sidevoiceActions.tryTurnSettings()');
 await settleSoon();
 s.run("window.sidevoiceActions.editVoice({patience:'calm'})");
 await settleSoon();
 s.run('window.sidevoiceActions.cancelVoiceTry()');
 await assert.rejects(turn,{code:'trial-cancelled'});
 assert.deepEqual([...voice.routes].slice(2),['call-3','call-4',null],'routed as it starts, and again as the retune starts another call');
});
test('A voice try only listens, whichever voice says it: the microphone is never given to its call, so nothing it hears can cut the sentence short; a provider that refuses says why',async()=>{
 const s=setup({strictDOM:true}),voice=withVoice(s,fakeVoice());s.context.localStorage.setItem('sidevoice.settings','{}');
 const said=async(draft,outcome)=>{
  s.run(`roomStore.patch({voiceDraft:{...voiceSettings,tts:${JSON.stringify(draft)}}})`);
  const tried=s.run("window.sidevoiceActions.tryVoiceSettings('tts',{text:'Hola.',language:'es',keep:false})");
  await settleSoon();
  voice.said.at(-1).step({type:'done',outcome});
  return tried;
 };
 // A provider's voices and this device's: the voice is asked for the output half alone, with the model as chosen, the
 // sentence is said, nobody routes the microphone (the call has none), and each ends with the call stopped.
 for(const draft of [{catalog:'elevenlabs',model:'eleven_flash_v2_5',voice:null,speed:1},{catalog:'elevenlabs',model:'eleven_v3',voice:null,speed:1},{catalog:'local',model:'kokoro-82m-v1.0',voice:null,speed:1}]){
  voice.calls.length=0;
  await said(draft,{status:'heard'});
  assert.equal(voice.calls[0][0],'start');
  const halves=plain(voice.calls[0][1]);
  assert.equal(halves.input,undefined,'no microphone, detector or transcriber is asked for');
  assert.deepEqual(halves.output.tts,{catalog:draft.catalog,model:draft.model},'the provider\'s model reaches the voice as chosen');
  assert.deepEqual([halves.output.voice,halves.output.speed],[draft.voice,draft.speed]);
  assert.deepEqual(plain(voice.calls.find(([name])=>name==='say').slice(1)),['Hola.',{language:'es'}]);
  assert.deepEqual(voice.calls.map(([name])=>name).filter(name=>name==='stop'),['stop']);
 }
 assert.deepEqual([...voice.routes],[],'no voice try took the microphone');
 assert.equal(voice.routed,null);
 // The provider refusing is its own message, never that the sentence was not heard to its end.
 const key=await said({catalog:'elevenlabs',model:'eleven_flash_v2_5',voice:null,speed:1},{status:'not-played',reason:'failed',code:'credential-rejected'}).then(()=>null,error=>plain(error));
 assert.equal(key.code,'credential-rejected');
 assert.match(key.words.text,/didn.t accept the key/);
 const quota=await said({catalog:'elevenlabs',model:'eleven_flash_v2_5',voice:null,speed:1},{status:'not-played',reason:'failed',code:'provider-quota'}).then(()=>null,error=>plain(error));
 assert.match(quota.words.text,/out of credit/);
 // A key without a permission, and a plan without the voice, are not "the key was not accepted" either.
 const permission=await said({catalog:'elevenlabs',model:'eleven_flash_v2_5',voice:null,speed:1},{status:'not-played',reason:'failed',code:'permission-missing'}).then(()=>null,error=>plain(error));
 assert.equal(permission.code,'permission-missing');
 assert.match(permission.words.text,/missing a permission/);
 const plan=await said({catalog:'elevenlabs',model:'eleven_flash_v2_5',voice:null,speed:1},{status:'not-played',reason:'failed',code:'plan-not-allowed'}).then(()=>null,error=>plain(error));
 assert.equal(plan.code,'plan-not-allowed');
 assert.match(plan.words.text,/plan doesn.t allow/);
 // Cut short by the voice itself, it is the try's own sentence.
 const cut=await said({catalog:'elevenlabs',model:'eleven_flash_v2_5',voice:null,speed:1},{status:'heard-up-to',heard_chars:2,reason:'barge-in'}).then(()=>null,error=>plain(error));
 assert.equal(cut.code,'trial-not-heard');
 assert.match(cut.words.text,/did not play to its end/);
 assert.deepEqual([...voice.routes],[]);
});
test('F3 a delayed start heard before a rebind keeps the binding it was heard under; speech after it, the new one',async()=>{
 const c=await callOnRoom(),a=c.voice.created[0];
 const heard=Date.now();await new Promise(resolve=>setTimeout(resolve,5));
 c.s.context.fetch=async()=>({ok:true,status:200,json:async()=>({binding:{thread_id:'a',binding_id:'replacement'},room:{revision:1},clients:[],call:null,participants:[]})});
 await c.s.run('refresh()');
 a.emit('turn',started('heard-before',heard));a.emit('turn',finished('heard-before','Before'));
 a.emit('turn',started('heard-after',Date.now()));
 assert.deepEqual([turnSent(c,c.first,'heard-before','started')[0].binding_id,turnSent(c,c.first,'heard-before','finished')[0].binding_id],['b','b']);
 assert.equal(turnSent(c,c.first,'heard-after','started')[0].binding_id,'replacement');
 c.s.run('disconnect()');
});
test('F3 A to B to A: the old A start keeps its first binding, new A speech the returned one',async()=>{
 const c=await callOnRoom(),{s,voice}=c,a=voice.created[0];
 const heard=Date.now();await new Promise(resolve=>setTimeout(resolve,5));
 toB(c);await s.run("select('fp-mac|b')");
 s.context.fetch=async(path,options)=>({ok:true,status:200,json:async()=>String(path).includes('/select')||options?.method==='POST'?{}
  :{binding:{thread_id:'a',title:'A',binding_id:'a-return'},room:{revision:2},clients:[],call:null,participants:[]}});
 await s.run("select('fp-mac|a')");
 assert.equal(voice.routed,a);
 a.emit('turn',started('old-a',heard));a.emit('turn',finished('old-a','Old'));
 a.emit('turn',started('new-a',Date.now()));
 assert.deepEqual([turnSent(c,c.first,'old-a','started')[0].thread_id,turnSent(c,c.first,'old-a','started')[0].binding_id],['a','b']);
 assert.deepEqual([turnSent(c,c.first,'new-a','started')[0].thread_id,turnSent(c,c.first,'new-a','started')[0].binding_id],['a','a-return']);
 s.run('disconnect()');
});
for(const ending of ['the voice cancels it as it stops','the voice says nothing of it','its disposal fails'])test(`F4 closing a conversation with an open turn ends that turn once (${ending}), and releases the reply hold`,async()=>{
 const c=await callOnRoom(),{s,voice}=c,a=voice.created[0];
 a.emit('turn',started('closing-turn'));
 c.push(c.first,{type:'voice-user-turn',data:{session_id:'s1',phase:'started',turn_id:'closing-turn',revision:1,thread_id:'a',epoch:1}});
 if(ending==='the voice cancels it as it stops')a.dispose=async()=>{voice.calls.push(['dispose',a.id]);a.emit('turn',{turn_id:'closing-turn',phase:'cancelled',merged:false})};
 if(ending==='its disposal fails')a.dispose=async()=>{throw Error('dispose-failed')};
 await s.run("disposeConversation('fp-mac|a')").catch(()=>{});
 assert.deepEqual(plain(turnSent(c,c.first,'closing-turn','cancelled').map(d=>d.merged)),[false],'one cancellation reaches the room');
 assert.equal(s.run("openVoiceTurns.has('closing-turn')"),false);
 assert.equal(s.run("[...turnWireIds.keys()].length"),0);
 s.run('disconnect()');
});
test('T02 an accepted reply cannot start while a voice turn or its start acknowledgement is open',async()=>{
 const c=await callOnRoom();
 c.voice.emit('turn',started('new-turn'));
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'waiting',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'waiting',text:'Old answer'}});
 assert.equal(c.voice.said.length,0);
 c.voice.emit('turn',finished('new-turn','New question'));
 assert.equal(c.voice.said.length,0,'the final transcript does not clear the unacknowledged start');
 c.push(c.first,{type:'voice-user-turn',data:{session_id:'s1',phase:'started',turn_id:'new-turn',revision:2,thread_id:'a',epoch:1}});
 assert.equal(c.voice.said.length,0,'nor does the start\'s answer: the words are not taken yet');
 assert.equal(sentOf(c,c.first,'voice-playback').some(d=>d.utterance_id==='waiting'),false,'and the page drops nothing on its own');
 c.push(c.first,{type:'voice-reply-withdrawn',data:{session_id:'s1',utterance_ids:['waiting'],reason:'newer_turn'}});
 c.push(c.first,{type:'voice-ack',data:{client_msg_id:turnSent(c,c.first,'new-turn','finished')[0].client_msg_id}});
 assert.equal(c.voice.said.length,0);
 assert.deepEqual(plain(sentOf(c,c.first,'voice-playback').filter(d=>d.utterance_id==='waiting').map(d=>[d.status,d.reason])),[['unplayed','newer_turn']]);
 c.s.run('disconnect()');
});
test('T06b enabling voice again leaves muted replies written and unheard until an explicit fresh reply',async()=>{
 const c=await callOnRoom();
 c.s.run("setSpeechOutput('voice_off')");
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'muted',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'muted',text:'While off'}});
 assert.equal(c.voice.said.length,0);
 assert.equal(c.s.run('history.at(-1).text'),'While off');
 assert.deepEqual(plain(sentOf(c,c.first,'voice-playback').filter(d=>d.utterance_id==='muted').map(d=>[d.status,d.reason])),[['unplayed','voice_off']]);
 c.s.run("setSpeechOutput('on')");
 assert.equal(c.voice.said.length,0);
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'fresh',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'fresh',text:'Fresh answer'}});
 assert.deepEqual(c.voice.said.map(s=>s.text),['Fresh answer']);
 c.s.run('disconnect()');
});
test('T08 typing during playback adds context without cutting audio or advancing an epoch',async()=>{
 const c=await callOnRoom();
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'talking',thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:'talking',text:'I am speaking'}});
 const handle=c.voice.said[0];handle.step({type:'playing'});
 c.s.run("$('text-message').value='One more detail'");
 let typed=null;
 c.s.context.fetch=async(path,options)=>{if(options?.body)typed=JSON.parse(options.body);return {ok:true,status:200,json:async()=>({messages:[]})}};
 await c.s.run('sendText()');
 assert.equal(typed.text,'One more detail');
 assert.equal(handle.cancelled,false);
 assert.equal(c.s.run("threadEpochs.get('a')"),0);
 assert.equal(sentOf(c,c.first,'voice-playback').filter(d=>d.status==='interrupted').length,0);
 c.s.run('disconnect()');
});
test('T13 microphone mute leaves the captured turn to finish through the ordinary voice path',async()=>{
 const c=await callOnRoom();
 c.voice.emit('turn',started('ordinary'));
 c.s.run('setMic(false)');
 assert.ok(c.voice.calls.some(([name,value])=>name==='mute'&&value===true));
 assert.equal(c.voice.calls.some(([name])=>name==='cancelInput'),false);
 assert.equal(turnSent(c,c.first,'ordinary','finished').length,0);
 c.voice.emit('turn',finished('ordinary','Words already captured'));
 assert.equal(turnSent(c,c.first,'ordinary','finished')[0].text,'Words already captured');
 c.s.run('disconnect()');
});
test('T15 an unknown core Working fact clears the previous activity before the three-second delay can restart',async()=>{
 const c=await callOnRoom();
 c.s.run("state.harness={...state.harness,[targetId()]:true}");
 c.s.context.fetch=async()=>({ok:true,status:200,json:async()=>({participants:[{thread_id:'a',title:'A',available:true,working:null,epoch:0}]})});
 await c.s.run('refreshPeople()');
 assert.equal(c.s.run('state.harness[targetId()]'),undefined);
 assert.equal(c.s.run('roomStore.getState().session.working'),false);
 c.s.run('disconnect()');
});
test('Settings send only the interface language to the room',async()=>{
 const s=setup();const sent=[];s.context.__send=text=>sent.push(JSON.parse(text));
 s.run("ws={readyState:1,send:text=>__send(text)};sessionId='s'");
 await s.run("saveLanguage('en')");
 assert.deepEqual(sent.filter(m=>m.type==='voice-settings').map(m=>Object.keys(m.data).sort()),[['session_id','ui_language']]);
});

// ----- the voice's settings and the providers' keys: kept on this device, checked by the voice, never sent to the room -----
const build=(id,extra={})=>({id,backend:'sherpa-onnx',precision:'int8',downloadBytes:1,memoryMb:1,available:true,reasons:[],installed:true,...extra});
const CATALOGS=[
 {id:'local',name:null,status:{stale:false},models:[
  {id:'whisper-base',family:'whisper',capabilities:['stt'],languages:['es','en'],voices:[],installed:true,builds:[build('whisper-base/int8',{accelerator:'cpu',acceleratorClass:'cpu'})]},
  {id:'kokoro-82m-v1.0',family:'kokoro',capabilities:['tts'],languages:['es'],voices:[{id:'ef_dora',languages:['es']}],speed:{min:0.5,max:2},installed:true,builds:[build('kokoro/int8')]},
 ]},
 {id:'openai',name:'OpenAI',status:{stale:false},models:[{id:'gpt-4o-transcribe',capabilities:['stt'],languages:[],voices:[]}]},
 {id:'elevenlabs',name:'ElevenLabs',status:{stale:false},models:[{id:'eleven_flash_v2_5',capabilities:['tts'],languages:[],voices:[]}]},
];
function settingsPage(options){
 const s=setup({strictDOM:true});const engine=fakeEngine(CATALOGS);const voice=withVoice(s,fakeVoice(options),engine);
 const asked=[];s.context.fetch=async(url,init={})=>{asked.push({url,init});return {ok:true,status:200,json:async()=>({})}};
 s.context.localStorage.setItem('sidevoice.settings','{}');
 return {s,voice,engine,asked};
}
test('Opening the settings reads the engine\'s catalogues and which providers have a key',async()=>{
 const {s,engine}=settingsPage();
 await engine.setCredential('openai','sk-1');
 s.run("$('settings-open').onclick()");await settleSoon();
 const facts=s.run('roomStore.getState().facts');
 assert.equal(facts.voiceCatalogue.state,'ready');
 assert.deepEqual(plain(facts.voiceCatalogue.catalogs.map(c=>[c.id,c.models.map(m=>m.id)])),[['local',['whisper-base','kokoro-82m-v1.0']],['openai',['gpt-4o-transcribe']],['elevenlabs',[]]]);
 assert.equal(facts.voiceCatalogue.catalogs[0].models[0].builds[0].acceleratorClass,'cpu','the desktop engine class reaches the store');
 assert.equal(Object.hasOwn(facts.voiceCatalogue.catalogs[0].models[1].builds[0],'acceleratorClass'),false,'a missing class stays missing');
 assert.deepEqual(plain(facts.providerKeys),{openai:true,elevenlabs:false},'one key per remote catalogue');
 assert.deepEqual(plain(facts.voiceDraft),plain(facts.voiceSettings),'the pane starts from what is kept');
});
test('Voice settings apply as they change: kept on this device, a model just chosen is warmed into the voice, and the next call starts with them',async()=>{
 const {s,voice,engine,asked}=settingsPage();
 await engine.setCredential('openai','sk-1');
 s.run("$('settings-open').onclick()");await settleSoon();
 s.run("window.sidevoiceActions.editVoice({stt:{catalog:'openai'},patience:'calm'})");
 assert.deepEqual(plain(s.run('voiceDraft.stt')),{catalog:'openai',model:'gpt-4o-transcribe',language:s.run('voiceSettings.stt.language')},'another source takes its first model');
 await s.run("applying");await settleSoon();
 // The slot that changed is loaded into the voice now (the input half: the transcriber and the detector), as this device
 // can take it: no end-of-turn model here, so silence. The speaker, which did not change, is left alone.
 const warmed=voice.calls.filter(([name])=>name==='preload');
 assert.equal(warmed.length,1);
 const settings=plain(s.run('voiceDraft'));
 assert.deepEqual(plain(warmed[0][1]),{input:{stt:settings.stt,endOfTurn:{kind:'silence'},patience:'calm',...turnInput(settings)},idle_unload_minutes:settings.idle_unload_minutes});
 const kept=JSON.parse(s.run("localStorage.getItem('sidevoice.voice-settings')"));
 assert.deepEqual([kept.stt.catalog,kept.stt.model,kept.patience],['openai','gpt-4o-transcribe','calm']);
 assert.equal(s.run('voiceSettings.stt.model'),'gpt-4o-transcribe');
 assert.equal(asked.some(({init})=>String(init.body||'').includes('gpt-4o-transcribe')),false,'the room is not told');
});
test('A model the voice cannot load is no failure of the settings: they are kept, and the warm-up says nothing',async()=>{
 const {s,voice,engine}=settingsPage();
 await engine.setCredential('openai','sk-1');
 s.run("$('settings-open').onclick()");await settleSoon();
 voice.preload=async settings=>{voice.calls.push(['preload',settings]);throw Object.assign(Error('credential-rejected'),{code:'credential-rejected',detail:'invalid_api_key: Incorrect API key'})};
 s.run("window.sidevoiceActions.editVoice({stt:{catalog:'openai'}})");
 await s.run("applying");await settleSoon();
 assert.equal(voice.calls.filter(([name])=>name==='preload').length,1,'it was tried');
 assert.equal(s.run('settingsError'),null,'and nothing is said: the try or the call that needs the model says why it cannot load');
 assert.equal(s.run('voiceSettings.stt.catalog'),'openai','the choice is kept');
 assert.equal(JSON.parse(s.run("localStorage.getItem('sidevoice.voice-settings')")).stt.catalog,'openai');
});
test('A provider key goes to the engine\'s host and nowhere else, and its catalogue is read again with it',async()=>{
 const {s,voice,engine,asked}=settingsPage();
 await s.run("window.sidevoiceActions.saveProviderKey('elevenlabs','xi-secret')");
 assert.deepEqual(engine.calls,[['setCredential','elevenlabs','xi-secret']]);
 assert.equal(voice.calls.length,0,'the voice keeps no keys');
 assert.equal(s.run('providerKeys.elevenlabs'),true);
 assert.deepEqual(plain(s.run("voiceCatalogue.catalogs.find(c=>c.id==='elevenlabs').models.map(m=>m.id)")),['eleven_flash_v2_5']);
 assert.equal(JSON.stringify(asked).includes('xi-secret'),false,'no request carries it');
 assert.equal(JSON.stringify(s.saved).includes('xi-secret'),false,'the page keeps no copy of its own');
 await s.run("window.sidevoiceActions.saveProviderKey('elevenlabs',null)");
 assert.equal(s.run('providerKeys.elevenlabs'),false);
});
test('An app that does not give the page its catalogues yet says so, and still keeps the settings',async()=>{
 const s=setup({strictDOM:true});withVoice(s,fakeVoice());s.context.localStorage.setItem('sidevoice.settings','{}');
 s.run("$('settings-open').onclick()");await settleSoon();
 assert.equal(s.run('voiceCatalogue.state'),'failed');
 assert.match(s.run('voiceCatalogue.error'),/does not give the page the list of models yet/);
});
test('A page with no voice keeps its settings unchecked and says why it cannot keep a key',async()=>{
 const s=setup({strictDOM:true});s.context.localStorage.setItem('sidevoice.settings','{}');
 s.run("$('settings-open').onclick()");await settleSoon();
 assert.equal(s.run('voiceCatalogue.state'),'failed');
 assert.match(s.run('voiceCatalogue.error'),/not available in this version of the page yet/);
 s.run("window.sidevoiceActions.editVoice({patience:'fast'})");
 await s.run('applying');
 assert.equal(JSON.parse(s.run("localStorage.getItem('sidevoice.voice-settings')")).patience,'fast');
 await assert.rejects(s.run("window.sidevoiceActions.saveProviderKey('openai','sk-1')"),{code:'voice-module-unavailable'},'its code, for the key\'s dialog to say');
});

// ----- the independent review of #60/#61 (briefs/reviews/2026-10-09-web-60-61.md): each of its probes, the right way round -----
test('A resumed session sends at once what waited while the room was away',async()=>{
 const c=await callOnRoom();const {s,voice}=c;
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'r-1',revision:1,epoch:0,reply_revision:1,thread_id:'a',history_id:'h',text:'twelve chars'}});
 c.drop(c.first);
 voice.emit('turn',started('away'));
 voice.emit('turn',finished('away','offline words'));
 voice.said[0].step({type:'done',outcome:{status:'heard'}});
 await c.until(()=>c.sockets.length===2,'reconnect socket');
 const {socket}=await c.answer({session_id:'s1',resume:{token:'new'},resumed:true});
 await c.until(()=>!s.run('state.reconnecting'),'resumed');await settleSoon();
 const sent=c.frames(socket).filter(f=>['voice-user-turn','voice-playback','reply-hearing'].includes(f.type));
 assert.deepEqual(plain(sent.map(f=>[f.type,f.data.phase??f.data.status??f.data.outcome,f.data.offline])),[['voice-user-turn','started',null],['voice-playback','heard',null],['reply-hearing','heard',null],['voice-user-turn','finished',null]],'physical and semantic evidence precede the final turn frame');
 for(const frame of sent)c.push(socket,{type:'voice-ack',data:{client_msg_id:frame.data.client_msg_id}});
 assert.equal(s.run('outbox.size'),0);
 s.run('disconnect()');
});
test('A refusal after its acknowledgement still finds the start it refuses, and nothing behind it waits',async()=>{
 const c=await callOnRoom();const {s,voice}=c;
 voice.emit('turn',started('turn'));
 const id=turnSent(c,c.first,'turn','started')[0].client_msg_id;
 // The room acknowledges a message before it answers or refuses it.
 c.push(c.first,{type:'voice-ack',data:{client_msg_id:id}});
 c.push(c.first,{type:'error',data:{client_msg_id:id,key:'room.start_refused'}});
 voice.emit('turn',finished('turn','words'));
 assert.equal(turnSent(c,c.first,'turn','finished')[0].offline,true,'its words go as said while away');
 s.run('disconnect()');
});
test('A start sent again is only acknowledged by the room, and nothing waits for an answer it will not send',async()=>{
 const c=await callOnRoom();const {s,voice}=c;
 voice.emit('turn',started('a'));
 const id=turnSent(c,c.first,'a','started')[0].client_msg_id;
 // The same start again on the same session (after a resume or a reload, say): the room only acknowledges a repeat.
 s.context.__id=id;s.run("outbox.get(__id).sentOn=null;flushOutbox()");
 assert.equal(turnSent(c,c.first,'a','started').filter(d=>d.client_msg_id===id).length,2);
 c.push(c.first,{type:'voice-ack',data:{client_msg_id:id}});
 voice.emit('turn',finished('a','first'));
 assert.deepEqual([turnSent(c,c.first,'a','finished')[0]?.offline],[undefined],'its end goes as it is, named, with no answer');
 s.run('disconnect()');
});

test('Messages a reload kept go once the outbox has them back, though the call flushed before',async()=>{
 let release=()=>{};
 const kept={id:'kept-1',scope:'tab-1',kind:'playback',session_id:'s1',node:PAIRED.fp,created:1,order:1,
  payload:{type:'voice-playback',data:{client_msg_id:'kept-1',utterance_id:'u',status:'heard',heard_chars:3,at:1}}};
 const store={put(){},delete(){},getAll(){const request={};release=()=>{request.result=[kept];request.onsuccess?.()};return request}};
 const db={createObjectStore(){},transaction:()=>({objectStore:()=>store})};
 const indexedDB={open(){const request={};setTimeout(()=>{request.result=db;request.onsuccess?.()},0);return request}};
 const c=await callOnRoom({indexedDB,outboxScope:'tab-1'});
 assert.equal(sentOf(c,c.first,'voice-playback').length,0,'not back yet');
 release();await settleSoon();
 assert.deepEqual(sentOf(c,c.first,'voice-playback').map(d=>d.client_msg_id),['kept-1'],'sent as it came back');
 c.s.run('disconnect()');
});

// ----- a call without a microphone: output only, and its input added when a microphone can be had (web#150) -----
// What a call tells as it starts: it listens when it has an input half, and says `off` when it has none.
const tellsHalves=voice=>{voice.starts=async(settings,options,call)=>{call.emit('state',{listening:settings.input?'listening':'off',recognising:0,playback:'idle',microphone:'live'})}};
test('A call joins without the microphone where this device is known to have none it may use: the output half alone, and the call works',async()=>{
 for(const microphone of ['denied','missing']){
  const voice=fakeVoice();tellsHalves(voice);
  const c=await callOnRoom({microphone,voice});
  const halves=plain(voice.calls[0][1]);
  assert.equal(halves.input,undefined,`${microphone}: no input half, so no microphone is asked for`);
  assert.deepEqual(Object.keys(halves).sort(),['audio_grace_ms','idle_unload_minutes','output'],'the call speaks');
  assert.equal(voice.routed,voice.created[0],'its lane is the routed one all the same');
  assert.equal(c.s.run('state.voiceState.listening'),'off','the page shows what the voice says: it hears nothing');
  assert.equal(c.firstHello.type,'client-ready','and it joins the room as any call');
  // What is said still plays: the call has an output half.
  c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'r-'+microphone,revision:1,epoch:0,reply_revision:1,thread_id:'a',history_id:'row',text:'Te leo'}});
  assert.equal(voice.said.length,1,'a reply is said');
  c.s.run('disconnect()');
 }
 // Where the microphone is allowed, plugged in, not known or not the page's to ask, the call asks for it.
 for(const microphone of ['granted','prompt','checking','none']){
  const voice=fakeVoice();tellsHalves(voice);
  const c=await callOnRoom({microphone,voice});
  assert.equal(plain(voice.calls[0][1]).input.endOfTurn.kind,'silence',`${microphone}: the input half is asked for`);
  assert.equal(c.s.run('state.voiceState.listening'),'listening');
  c.s.run('disconnect()');
 }
});
test('A call that joined without its microphone takes the input half when the microphone is allowed, without rejoining, and only then',async()=>{
 const voice=fakeVoice();tellsHalves(voice);
 const c=await callOnRoom({microphone:'denied',voice});const {s}=c;const a=voice.created[0];
 s.run("state.micEnabled=false");voice.calls.length=0;
 // Still blocked, or no microphone yet: nothing to give.
 s.run("microphone.getSnapshot=()=>({state:'missing'});microphoneChanged()");
 s.run("microphone.getSnapshot=()=>({state:'prompt'});microphoneChanged()");
 assert.deepEqual(voice.calls.filter(([name])=>name==='update'),[]);
 // Allowed: the call is given the input half it lacked, as a change of the call it is on; the person's mute stays.
 s.run("microphone.getSnapshot=()=>({state:'granted'});microphoneChanged()");
 await settleSoon();
 const settings=plain(s.run('voiceSettings'));
 assert.deepEqual(plain(voice.calls.filter(([name])=>name==='update').map(([,change])=>change)),[{input:{stt:settings.stt,endOfTurn:{kind:'silence'},patience:settings.patience,...turnInput(settings)}}]);
 assert.equal(voice.calls.filter(([name])=>name==='start').length,0,'the call was not started again');
 assert.deepEqual(voice.calls.filter(([name])=>name==='mute').at(-1),['mute',true],'the microphone is muted as the person left it');
 // Once it listens, a later answer of the same kind adds nothing.
 a.emit('state',{listening:'muted',recognising:0,playback:'idle',microphone:'live'});
 s.run("microphone.getSnapshot=()=>({state:'missing'});microphoneChanged()");
 s.run("microphone.getSnapshot=()=>({state:'granted'});microphoneChanged()");
 await settleSoon();
 assert.equal(voice.calls.filter(([name])=>name==='update').length,1,'a call that has its input half is left alone');
 s.run('disconnect()');
});
test('A microphone plugged in gives the input half too, to the calls that lack it; a refused update leaves the call speaking',async()=>{
 const voice=fakeVoice({update:async()=>{throw Object.assign(Error('stopped'),{code:'stopped'})}});tellsHalves(voice);
 const c=await callOnRoom({microphone:'missing',voice});const {s}=c;
 voice.calls.length=0;
 s.run("microphone.getSnapshot=()=>({state:'granted'});microphoneChanged()");await settleSoon();
 assert.equal(voice.calls.filter(([name])=>name==='update').length,1);
 assert.equal(s.run('state.voiceState.listening'),'off','the call goes on as it was');
 assert.equal(voice.routed,voice.created[0]);
 s.run('disconnect()');
});
test('A call that lost its microphone is given it again at the next beat, where one can be had',async()=>{
 const voice=fakeVoice();tellsHalves(voice);
 const c=await callOnRoom({voice});const {s}=c,a=voice.created[0];
 // The microphone went and none took its place: the voice leaves the call speaking.
 a.emit('error',Object.assign(Error('microphone-lost'),{code:'microphone-lost'}));
 a.emit('state',{listening:'off',recognising:0,playback:'idle',microphone:'live'});
 voice.calls.length=0;
 s.run("microphone.getSnapshot=()=>({state:'missing'})");
 await s.run('refresh()');
 assert.equal(voice.calls.filter(([name])=>name==='update').length,0,'none can be had: nothing to try');
 s.run("microphone.getSnapshot=()=>({state:'granted'})");
 await s.run('refresh()');await settleSoon();
 assert.deepEqual(voice.calls.filter(([name])=>name==='update').map(([,change])=>Object.keys(change.input).sort()),[['barge_in_min_speech','barge_in_window','endOfTurn','listening_bar','patience','pre_roll_ms','speech_start_ms','stt','vad_confidence']],'the input half is added to the call');
 assert.equal(voice.calls.filter(([name])=>name==='start').length,0,'the call is not started again');
 a.emit('state',{listening:'listening',recognising:0,playback:'idle',microphone:'live'});
 await s.run('refresh()');await settleSoon();
 assert.equal(voice.calls.filter(([name])=>name==='update').length,1,'a call that hears is left alone');
 s.run('disconnect()');
});
test('A microphone that failed to open while the permission is still to be asked is not opened again at every beat; a grant gives it once',async()=>{
 const voice=fakeVoice();
 // The join asks for the input once, and the open fails: the call goes on speaking without it.
 voice.starts=async(settings,options,call)=>{call.emit('state',{listening:'off',recognising:0,playback:'idle',microphone:'live'})};
 const c=await callOnRoom({microphone:'prompt',voice});const {s}=c;
 assert.ok(plain(voice.calls[0][1]).input,'the join asked for the input once');
 voice.calls.length=0;
 for(let beat=0;beat<4;beat++){await s.run('refresh()');await settleSoon()}
 assert.equal(voice.calls.filter(([name])=>name==='update').length,0,'no beat tries the open again while the permission is only prompt');
 s.run("microphone.getSnapshot=()=>({state:'granted'});microphoneChanged()");await settleSoon();
 assert.equal(voice.calls.filter(([name])=>name==='update').length,1,'the grant is the one new try');
 s.run('disconnect()');
});
test('A grant made in the browser or system settings, or a microphone plugged in, gives the input half once to a call without it',async()=>{
 const voice=fakeVoice();tellsHalves(voice);
 const c=await callOnRoom({microphone:'prompt',voice});const {s}=c;
 s.run("microphone.getSnapshot=()=>({state:'denied'})");
 assert.equal(plain(voice.calls[0][1]).input.endOfTurn.kind,'silence');
 voice.created[0].emit('state',{listening:'off',recognising:0,playback:'idle',microphone:'live'});
 voice.calls.length=0;
 // A devicechange while the page still reads the microphone as blocked gives nothing.
 s.run('hintedAt=0;microphoneHint(false)');await settleSoon();
 assert.equal(voice.calls.filter(([name])=>name==='update').length,0);
 // The permission's own change to granted does, once: more hints in a row add nothing.
 s.run('hintedAt=0;microphoneHint(true)');await settleSoon();
 voice.created[0].emit('state',{listening:'off',recognising:0,playback:'idle',microphone:'live'});
 s.run('microphoneHint(true);microphoneHint(false)');await settleSoon();
 assert.equal(voice.calls.filter(([name])=>name==='update').length,1,'attached once, not in a loop');
 s.run('disconnect()');
});
test('Turning the microphone on in a call that has none asks for it, and gives it once it can be had',async()=>{
 const voice=fakeVoice();tellsHalves(voice);
 const c=await callOnRoom({microphone:'denied',voice});const {s}=c;
 const asked=[];s.context.__asked=asked;
 s.run("microphone.request=async()=>{__asked.push('request')}");
 voice.calls.length=0;
 // The tap is the gesture that may ask for it: blocked still, nothing is given.
 s.run('state.micEnabled=false');
 s.run('window.sidevoiceActions.toggleMic()');await settleSoon();
 assert.deepEqual([...asked],['request'],'the microphone is asked for');
 assert.equal(voice.calls.filter(([name])=>name==='update').length,0,'denied still: nothing to give');
 // An app that asks for the microphone on its own has nothing for the page to ask: the input half is tried at the tap.
 s.run('state.micEnabled=false');
 s.run("microphone.getSnapshot=()=>({state:'none'})");
 s.run('window.sidevoiceActions.toggleMic()');await settleSoon();
 assert.equal(voice.calls.filter(([name])=>name==='update').length,1,'the input half is added');
 // A call that listens is asked nothing about.
 voice.created[0].emit('state',{listening:'listening',recognising:0,playback:'idle',microphone:'live'});
 const before=asked.length;
 s.run('state.micEnabled=false');
 s.run('window.sidevoiceActions.toggleMic()');await settleSoon();
 assert.equal(asked.length,before,'a call with its microphone asks for nothing');
 assert.equal(voice.calls.filter(([name])=>name==='update').length,1);
 s.run('disconnect()');
});
test('The settings reach the calls running as changes: both halves where a call listens, the output alone where it does not',async()=>{
 const voice=fakeVoice();tellsHalves(voice);
 const c=await callOnRoom({microphone:'denied',voice});const {s}=c;
 s.run("roomStore.patch({voiceDraft:{...voiceSettings,tts:{...voiceSettings.tts,speed:1.25,voice:'ef_dora'}}})");
 voice.calls.length=0;
 await s.run('applyVoiceSettings()');await settleSoon();
 const change=plain(voice.calls.find(([name])=>name==='update')[1]);
 assert.deepEqual(Object.keys(change).sort(),['audio_grace_ms','idle_unload_minutes','output'],'a call without its microphone stays without it');
 assert.deepEqual([change.output.voice,change.output.speed],['ef_dora',1.25]);
 assert.equal(voice.calls.filter(([name])=>name==='start').length,0,'no call restarts for it');
 voice.created[0].emit('state',{listening:'listening',recognising:0,playback:'idle',microphone:'live'});
 s.run("roomStore.patch({voiceDraft:{...voiceDraft,patience:'calm'}})");
 voice.calls.length=0;
 await s.run('applyVoiceSettings()');await settleSoon();
 const both=plain(voice.calls.find(([name])=>name==='update')[1]);
 assert.deepEqual(Object.keys(both).sort(),['audio_grace_ms','idle_unload_minutes','input','output'],'a call that listens takes both');
 assert.equal(both.input.patience,'calm');
 s.run('disconnect()');
});
test('A hang-up while the voice starts stops its call exactly once, and the join ends with no socket',async()=>{
 const late=setup();let started;
 const starting=new Promise(resolve=>{started=resolve});
 const slow=fakeVoice({start:()=>starting});const d=joining(late,{voice:slow});
 const joining2=d.tap();await settleSoon();
 late.run('disconnect()');started();await joining2;
 assert.deepEqual(slow.calls.filter(([name])=>['start','stop'].includes(name)).map(([name])=>name),['start','stop'],'the hang-up stops the in-flight start exactly once');
 assert.equal(d.sockets.length,0);
});
test('A voice failure is said and logged',async()=>{
 const c=await callOnRoom();const {s,voice}=c;
 const said=[];s.context.window.sidevoiceUI=new Proxy({},{get:(_,name)=>name==='setBootError'?value=>said.push(value):()=>{}});
 voice.emit('error',{code:'credential-missing'});
 assert.match(said.at(-1)?.text||'',/^The provider's key is missing/);
 assert.deepEqual(plain(c.frames(c.first).filter(m=>m.type==='voice-client-error').map(m=>[m.data.kind,m.data.message])),[['voice','credential-missing']]);
 s.run('disconnect()');
});
test('A move to another conversation leaves its replies to the room, which withdraws them; the call keeps listening',async()=>{
 const c=await callOnRoom();const {s,voice}=c;
 c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'old-reply',revision:1,epoch:0,reply_revision:1,thread_id:'a',history_id:'row',text:'old conversation'}});
 const before=voice.calls.length;
 s.context.fetch=async()=>({ok:true,json:async()=>({binding:{thread_id:'b',binding_id:'new'},room:{revision:0},participants:[],messages:[]})});
 await s.run("select('fp-mac|b')");await settleSoon();
 assert.equal(s.run('targetId()'),'fp-mac|b');
 assert.deepEqual(voice.calls.slice(before).map(([name])=>name).filter(name=>name!=='mute'),['start','cancel'],'B starts its own call while A keeps its turn and local audio is cancelled');
 c.push(c.first,{type:'voice-reply-withdrawn',data:{session_id:'s1',utterance_ids:['old-reply'],reason:'focus_changed'}});
 assert.equal(voice.said[0].cancelled,true);
 voice.said[0].step({type:'done',outcome:{status:'not-played',reason:'cancelled'}});
 const report=sentOf(c,c.first,'voice-playback').at(-1);
 assert.deepEqual([report.utterance_id,report.status,report.reason],['old-reply','unplayed','focus_changed']);
 s.run('disconnect()');
});
test('Words said while away take the room\'s row id, so history shows them once with their receipt',async()=>{
 const c=await callOnRoom();const {s,voice}=c;
 voice.emit('turn',started('off'));
 c.push(c.first,{type:'error',data:{key:'room.no_conversation',client_msg_id:turnSent(c,c.first,'off','started')[0].client_msg_id}});
 voice.emit('turn',finished('off','offline words'));
 assert.equal(s.run("state.history.find(r=>r.text==='offline words').segment"),'s1:user-turn:off','the room names the row by the turn');
 s.context.fetch=async()=>({ok:true,json:async()=>({messages:[{id:'s1:user-turn:off',session:'s1',revision:0,thread:'a',role:'user',text:'offline words',status:'delivered'}]})});
 await s.run('refreshHistory()');
 assert.equal(s.run("state.history.filter(r=>r.text==='offline words').length"),1);
 assert.equal(s.run("state.history.find(r=>r.text==='offline words').delivery"),'delivered');
 s.run('disconnect()');
});
test('Nothing goes on a new socket before the room answers its hello, and then it goes to the new session',async()=>{
 const c=await callOnRoom();const {s,voice}=c;c.drop(c.first);
 await c.until(()=>c.sockets.length===2,'reconnect socket');
 const socket=c.sockets.at(-1);socket.readyState=1;socket.onopen();
 voice.emit('turn',started('hello'));
 voice.emit('turn',finished('hello','during hello'));
 assert.equal(sentOf(c,socket,'voice-user-turn').length,0,'held until the session is known');
 c.push(socket,{type:'voice-session',data:{session_id:'s2',resume:{token:'new'},resumed:false}});
 await c.until(()=>!s.run('state.reconnecting'),'new session');
 await c.until(()=>sentOf(c,socket,'voice-user-turn').length===1,'sent once the new session holds');
 assert.deepEqual(plain(sentOf(c,socket,'voice-user-turn').map(d=>[d.phase,d.session_id,d.offline])),[['finished','s2',true]]);
 s.run('disconnect()');
});
test('A start of a replaced session is not sent again: its words go as said while away',()=>{
 const s=setup();
 s.run("outboxReady=true;var __sent=[];ws={readyState:1,session:'s',send(m){__sent.push(JSON.parse(m))}};voiceTurn({turn_id:'a',phase:'started',started_at:1});voiceTurn({turn_id:'a',phase:'finished',text:'words',started_at:1,ended_at:2,merged:false,timings:{}});__sent.length=0;sessionId='new';relay.reset();ws={readyState:1,session:'new',send(m){__sent.push(JSON.parse(m))}};flushOutbox()");
 assert.deepEqual(plain(s.run("__sent.map(m=>[m.data.phase,m.data.offline,m.data.session_id])")),[['finished',true,'new']]);
 assert.equal(s.run("outbox.list().some(entry=>entry.payload.data.phase==='started')"),false);
});

test('Speaking style: a voice turn sent by flushOutbox and a text delivered by deliverText both carry what was chosen',async()=>{
 const c=await callOnRoom();const {s,voice,first}=c,posted=[];
 s.saved['sidevoice.call-preferences']=JSON.stringify({speakingStyle:'brief'});
 voice.emit('turn',started('t'));voice.emit('turn',finished('t','spoken'));
 const turns=plain(sentOf(c,first,'voice-user-turn'));
 assert.deepEqual(turns.map(d=>d.phase),['started','finished'],'the turn went over the socket');
 for(const d of turns)assert.equal(d.speaking_style,'brief','the voice turn payload carries the style');
 const room=s.context.fetch;
 s.context.fetch=async(path,options)=>{if(options&&String(path).includes('/presentation/text')){posted.push(JSON.parse(options.body));return {ok:true,status:200,json:async()=>({accepted:true})}}return room(path,options)};
 s.run("refreshHistory=async()=>{}");
 for(const d of turns)c.push(first,{type:'voice-ack',data:{client_msg_id:d.client_msg_id}});
 await settleSoon();
 s.run("keepMessage('text','text',{thread:'a',text:'queued words'});flushOutbox()");
 await settleSoon();await settleSoon();
 assert.equal(posted.length,1,'the queued text was delivered');
 assert.equal(posted[0].text,'queued words');assert.equal(posted[0].speaking_style,'brief','deliverText carries the style');
 s.run('disconnect()');
});
test('A turn the room has no room for yet keeps its words and starts again, as a new message, when another turn ends',async()=>{
 const c=await callOnRoom();const {voice,first,s}=c;
 voice.emit('turn',started('open'));
 voice.emit('turn',started('u9'));
 const refused=turnSent(c,first,'u9','started')[0].client_msg_id;
 c.push(first,{type:'voice-ack',data:{client_msg_id:refused}});
 c.push(first,{type:'error',data:{key:'room.turns_full',message:'Too many turns',client_msg_id:refused}});
 voice.emit('turn',finished('u9','Otra vez'));
 assert.equal(turnSent(c,first,'u9','finished').length,0,'held, words and all');
 assert.equal(s.run('outbox.list().some(entry=>entry.payload.data.text==="Otra vez")'),true);
 // Another turn ends: after its end, the held turn starts again under a message of its own, and its words follow.
 voice.emit('turn',finished('open','Primera'));
 const order=sentOf(c,first,'voice-user-turn').map(d=>[d.turn_id,d.phase,d.offline]);
 assert.deepEqual(plain(order.slice(-3)),[['open','finished',null],['u9','started',null],['u9','finished',null]]);
 const again=turnSent(c,first,'u9','started').at(-1).client_msg_id;
 assert.notEqual(again,refused,'the room takes each message once: a new one');
 s.run('disconnect()');
});

test('A held turn refused again keeps its words, and starts again at the next end',async()=>{
 const c=await callOnRoom();const {voice,first,s}=c;
 for(const id of ['a','b','held'])voice.emit('turn',started(id));
 const full=id=>c.push(first,{type:'error',data:{key:'room.turns_full',client_msg_id:id}});
 full(turnSent(c,first,'held','started')[0].client_msg_id);
 voice.emit('turn',finished('held','Espera'));
 voice.emit('turn',finished('a','A'));
 // Started again after `a`, its words right behind: the room has no room yet, and refuses both.
 assert.equal(turnSent(c,first,'held','finished').length,1);
 full(turnSent(c,first,'held','started').at(-1).client_msg_id);
 c.push(first,{type:'error',data:{key:'room.input_ended',client_msg_id:turnSent(c,first,'held','finished')[0].client_msg_id}});
 assert.equal(turnSent(c,first,'held','finished').length,1,'its words kept again, held');
 voice.emit('turn',{turn_id:'b',phase:'cancelled',merged:false});
 assert.equal(turnSent(c,first,'held','started').length,3,'started again after the next end');
 const words=turnSent(c,first,'held','finished');
 assert.deepEqual(plain(words.map(d=>[d.text,d.offline])),[['Espera',null],['Espera',null]]);
 assert.notEqual(words[0].client_msg_id,words[1].client_msg_id);
 s.run('disconnect()');
});

// ----- a browser that blocks site data, and a page served as a static site -----
test('A browser\'s own refusal is said in words, its name behind Details: never its legacy number',()=>{
 const s=setup({strictDOM:true});
 // A DOMException carries a numeric code (18 for a SecurityError): that is never what the person reads.
 const security={name:'SecurityError',code:18,message:'The operation is insecure.'};
 assert.match(s.run('voiceError')(security).text,/blocking site data for this page/);
 assert.match(s.run('voiceError')({code:'storage-blocked'}).text,/blocking site data for this page/);
 const denied=s.run('voiceError')({name:'NotAllowedError',code:0});
 assert.equal(denied.text,"The browser refused something the call's voice needs.");
 assert.equal(denied.details,'NotAllowedError');
 const state=s.run('voiceError')({name:'InvalidStateError',code:11});
 assert.doesNotMatch(state.text+(state.details||''),/\b11\b/);
 // The engine's own codes keep their sentence; a provider's words follow its refusal, and any other detail is behind
 // Details, never the sentence.
 assert.deepEqual(plain(s.run('voiceError')({code:'credential-missing',detail:'no key'})),{text:"The provider's key is missing. Add it in Settings → Providers.",details:'no key'});
 assert.deepEqual(plain(s.run('voiceError')({code:'credential-rejected',detail:'invalid_api_key'})),{text:"The provider didn't accept the key: it was revoked or mistyped.",said:'invalid_api_key'});
 // A code with no words here: the generic line, the code and what came with it behind Details.
 assert.deepEqual(plain(s.run('voiceError')({code:'format-model',message:'format model q5 unsupported'})),{text:'Something went wrong with the voice.',details:'format-model\nformat model q5 unsupported'});
});
test('A static site asks its own origin nothing; a page with a room in front of it still does',async()=>{
 const s=setup({strictDOM:true}),asked=[];
 s.context.fetch=async url=>{asked.push(url);return {ok:false,status:404,json:async()=>({})}};
 s.context.window.__SIDEVOICE_TARGET__=null;
 assert.equal(await s.run('describeTarget()'),null);
 assert.deepEqual(asked,[],'no /api/rendezvous to a server that has none');
 delete s.context.window.__SIDEVOICE_TARGET__;
 await s.run('describeTarget()');
 assert.deepEqual(asked,['/api/rendezvous'],'with no word from whoever serves it, the origin is asked as before');
});
test('Storage the browser refuses is found once at start and said on top',async()=>{
 const s=setup({strictDOM:true});
 assert.equal(s.run('roomStore.getState().facts.storageBlocked'),false,'a browser that keeps site data');
 const probe=await s.run('probeSiteStorage')({localStorage:()=>{throw {name:'SecurityError',code:18}},indexedDB:null,storage:null});
 assert.deepEqual(plain(probe),{blocked:true,refused:[{store:'localStorage',code:'SecurityError'}]});
});

test('A server of a kind this page does not know yet is used for what it says: its fingerprint, and the build it serves (core#112)',async()=>{
 const node=await fakeNode();node.tokens.add('tok-1');
 const s=setup({paired:false,stored:{pairings:[pairingOf(node,{urls:[]})]}});s.context.__fp=node.fp;
 const replaced=[];Object.assign(s.context.location,{origin:'http://127.0.0.1:8768',pathname:'/voice/',search:'',replace:url=>replaced.push(url)});
 s.context.window.sidevoiceBuildId='page-old';
 const net=network({at:{'':node},page:'http://127.0.0.1:8768',target:{kind:'node+room',fingerprint:node.fp,web_build:'page-new',nodes:[]}});s.context.fetch=net.get;
 s.run('callNode=__fp');
 await s.run('locate(__fp,{move:true,fresh:true})');
 assert.equal(s.run('linkBase(__fp)'),'','the page\'s own server, proved to be the paired machine');
 assert.deepEqual(replaced,['/voice/?v=page-new'],'and the build it says it serves is followed');
});

test('the Agents API accepts and reuses a proved same-origin empty base',async()=>{
 const node=await fakeNode(),pairing=pairingOf(node);node.tokens.add(pairing.token);
 const s=setup({stored:{pairings:[pairing]}}),net=network({at:{'':node,'http://127.0.0.1:8768':node},page:'http://127.0.0.1:8768',target:{kind:'node',fingerprint:node.fp}}),agentRequests=[];
 s.context.location.origin='http://127.0.0.1:8768';
 s.context.fetch=async(url,init={})=>{
  if(String(url).startsWith('/api/host/agents')){
   agentRequests.push({url:String(url),init});
   return {ok:true,status:200,json:async()=>({agents:[],scanned_at:1})};
  }
  return net.get(String(url),init);
 };

 await s.run(`locate(${JSON.stringify(node.fp)},{move:true,fresh:true})`);
 assert.equal(s.run(`hostAgentBases.get(${JSON.stringify(node.fp)})`),'','rendezvous identifies the page origin as the paired host');
 const identityProofs=net.asked.filter(request=>request.url.includes('/api/device/identity?nonce=')).length;

 await s.run(`window.sidevoiceActions.loadHostAgents(${JSON.stringify(node.fp)},{rescan:true})`);
 await s.run(`window.sidevoiceActions.loadHostAgents(${JSON.stringify(node.fp)},{rescan:true})`);

 assert.equal(agentRequests.length,2,'each scan reaches the node through its authenticated same-origin API');
 assert.deepEqual(agentRequests.map(request=>request.url),['/api/host/agents?rescan=1','/api/host/agents?rescan=1']);
 assert.ok(agentRequests.every(request=>request.init.headers.Authorization==='Bearer tok-1'));
 const identities=net.asked.filter(request=>request.url.includes('/api/device/identity?nonce='));
 assert.equal(identities.length,identityProofs,'both scans reuse the previously proved empty base');
 assert.ok(identities.every(request=>request.auth===null),'identity proof remains unauthenticated');
 assert.equal(s.run(`roomStore.getState().facts.hostAgents[${JSON.stringify(node.fp)}].status`),'ready');
});

// ----- trying this device's voice settings, outside any call (the first-run setup) -----
test('A try of the voice settings being edited goes through the page\'s voice, outside the room, and keeps what worked on this device',async()=>{
 const s=setup({strictDOM:true}),voice=withVoice(s,fakeVoice());s.context.localStorage.setItem('sidevoice.settings','{}');
 const asked=[];s.context.fetch=async(url,init={})=>{asked.push(url);return {ok:true,status:200,json:async()=>({})}};
 s.run("roomStore.patch({voiceDraft:{...voiceSettings,stt:{catalog:'local',model:'moonshine-tiny',language:null}}})");
 const tried=s.run("window.sidevoiceActions.tryVoiceSettings('stt')");
 await new Promise(resolve=>setTimeout(resolve,0));
 voice.emit('turn',{phase:'finished',turn_id:'t1',text:'hola'});
 const result=plain(await tried);assert.equal(result.text,'hola');
 // With how long its phases took (the fake voice says nothing of its recognition).
 assert.equal(typeof result.timings.ready_ms,'number');assert.equal(result.timings.recognition_ms,null);
 assert.deepEqual(voice.calls.map(([name])=>name),['start','stop'],'the try\'s own call is stopped after the try');
 assert.equal(voice.calls[0][1].input.stt.model,'moonshine-tiny','what is being edited is what is tried');
 assert.equal(voice.calls[0][1].output,undefined,'and only its half: no speaker is asked for');
 assert.equal(JSON.parse(s.run("localStorage.getItem('sidevoice.voice-settings')")).stt.model,'moonshine-tiny','what worked is this device\'s now');
 assert.deepEqual(asked,[],'nothing of it goes to the room or the machine');
 // During a call the voice is the call's: no try takes it.
 s.run('state.connecting=true');
 await assert.rejects(s.run("window.sidevoiceActions.tryVoiceSettings('stt')"),{code:'trial-in-call'});
});

test('A try tells whoever shows it how it goes: the voice listening and the microphone\'s level, the part of the sentence sounding in the page\'s offsets',async()=>{
 const s=setup({strictDOM:true}),voice=withVoice(s,fakeVoice());s.context.localStorage.setItem('sidevoice.settings','{}');
 const told=[];s.context.told=told;
 const listened=s.run("window.sidevoiceActions.tryVoiceSettings('stt',{keep:false,onListening:()=>told.push('listening'),onLevel:level=>told.push(level)})");
 await new Promise(resolve=>setTimeout(resolve,0));
 voice.emit('level',0.5);voice.emit('turn',{phase:'finished',turn_id:'t1',text:'hola'});
 await listened;
 assert.deepEqual([...told],['listening',0.5]);
 // The voice counts characters as Unicode does; the page indexes the sentence as JavaScript does (the 👋 is two).
 const say=voice.say;voice.say=(text,options)=>{const handle=say(text,options);handle.outcome=new Promise(resolve=>{handle.finish=resolve});return handle};
 told.length=0;
 const said=s.run("window.sidevoiceActions.tryVoiceSettings('tts',{text:'¡Hola 👋! Qué tal.',keep:false,onProgress:range=>told.push(range)})");
 await new Promise(resolve=>setTimeout(resolve,0));
 const handle=voice.said.at(-1);
 handle.step({type:'playing'});handle.step({type:'progress',sounding:[9,17],heard_chars:9});handle.step({type:'progress',sounding:null,heard_chars:17});
 handle.finish({status:'heard'});await said;
 assert.deepEqual(plain(told),[{from:0,to:0},{from:10,to:18},{from:18,to:18}]);
});

test('A try requests a take and hands it over after the voice stops',async()=>{
 const s=setup({strictDOM:true}),voice=withVoice(s,fakeVoice());s.context.localStorage.setItem('sidevoice.settings','{}');
 const takes=[];s.context.takes=takes;
 const ask=async task=>{
  const tried=s.run("window.sidevoiceActions."+task);
  await new Promise(resolve=>setTimeout(resolve,0));
  voice.emit('turn',{phase:'finished',turn_id:'t1',text:'hola'});
  await tried;
 };
 // Asked for one as it starts; handed on once the voice has stopped.
 const listeners=new Set();voice.calls.length=0;
 voice.onTake=listener=>{listeners.add(listener);return ()=>listeners.delete(listener)};
 const started=voice.start.bind(voice);
 voice.start=(settings,options)=>{const call=started(settings,options);const stop=call.stop;call.stop=async()=>{await stop();for(const listener of listeners)listener({sampleRate:16000,samples:new Float32Array(16),started_at:0,ended_at:1,turns:[]})};return call};
 await ask("tryVoiceSettings('stt',{keep:false,onTake:take=>takes.push(take.ended_at)})");
 assert.deepEqual(voice.calls.map(([name])=>name),['start','stop']);
 assert.deepEqual(plain(voice.calls[0][2]),{take:true},'asked for with the start');
 assert.deepEqual([...takes],[1]);
 assert.equal(listeners.size,0,'and the voice is let go');
 // The end of turn's too, once stopped.
 s.run("roomStore.patch({voiceDraft:{...voiceSettings,end_of_turn:'silence'}})");
 const turn=s.run("window.sidevoiceActions.tryTurnSettings({onTake:take=>takes.push(take.ended_at+1)})");
 await new Promise(resolve=>setTimeout(resolve,0));
 s.run('window.sidevoiceActions.cancelVoiceTry()');
 await assert.rejects(turn,{code:'trial-cancelled'});
 assert.deepEqual([...takes],[1,2]);
});

// ----- a model of this device installed for a voice slot -----
test('A model the slot names but that is not on this device installs, its progress in the store, and the catalogues are read again',async()=>{
 const s=setup({strictDOM:true});s.context.localStorage.setItem('sidevoice.settings','{}');
 const catalogs=[{id:'local',name:null,status:{stale:false},models:[{id:'kokoro-82m-v1.0',family:'kokoro',capabilities:['tts'],languages:['es'],voices:[{id:'ef_dora',languages:['es']}],installed:false,recommendedBuild:'kokoro/q8',
  builds:[{id:'kokoro/q8',backend:'transformers-js',precision:'q8',downloadBytes:92e6,memoryMb:300,available:true,reasons:[],installed:false}]}]}];
 const engine=fakeEngine(catalogs),progress=[];let finish,fail;
 engine.install=(model,{build,engine:backend,onProgress,signal})=>{engine.calls.push(['install',model,build,backend]);signal.addEventListener('abort',()=>fail(Object.assign(Error('x'),{code:'install-cancelled'})));
  return new Promise((resolve,reject)=>{finish=()=>{onProgress({fraction:0.5,done:46e6,total:92e6});progress.push(s.run('state.voiceInstall'));catalogs[0].models[0].installed=true;catalogs[0].models[0].builds[0].installed=true;resolve()};fail=reject})};
 const voice=withVoice(s,fakeVoice(),engine);
 s.run("$('settings-open').onclick()");await settleSoon();
 s.run("window.sidevoiceActions.editVoice({tts:{catalog:'local',model:'kokoro-82m-v1.0'}})");
 const installing=s.run("window.sidevoiceActions.installVoiceModel('tts')");await settleSoon();
 assert.deepEqual(voice.calls.filter(([name])=>name==='preload'),[],'a model that is not here is not loaded');
 assert.deepEqual(plain(s.run('state.voiceInstall')),{task:'tts',model:'kokoro-82m-v1.0',state:'running',fraction:null,error:''});
 finish();await installing;await settleSoon();
 assert.deepEqual(engine.calls.find(([name])=>name==='install'),['install','kokoro-82m-v1.0','kokoro/q8','transformers-js'],'its recommended build, by its engine');
 assert.equal(plain(progress[0]).fraction,0.5);
 assert.equal(s.run('state.voiceInstall'),null,'done: nothing left in progress');
 assert.equal(s.run("voiceCatalogue.catalogs[0].models[0].installed"),true,'the catalogue says it is here now');
 // Downloaded, it is loaded into the voice at once (the speaker alone), so the first try or call does not wait for it.
 const warmed=voice.calls.filter(([name])=>name==='preload');
 assert.equal(warmed.length,1);
 assert.deepEqual(plain(warmed[0][1]).output.tts,{catalog:'local',model:'kokoro-82m-v1.0'});
 assert.equal(plain(warmed[0][1]).input,undefined,'only the slot that was downloaded');
 // A cancel leaves nothing behind; a failure says why.
 catalogs[0].models[0].installed=false;
 const cancelled=s.run("window.sidevoiceActions.installVoiceModel('tts')");await settleSoon();
 s.run('window.sidevoiceActions.cancelVoiceInstall()');await cancelled;
 assert.equal(s.run('state.voiceInstall'),null);
 engine.install=async()=>{throw Object.assign(Error('net'),{code:'download-failed'})};
 await s.run("window.sidevoiceActions.installVoiceModel('tts')");
 assert.equal(s.run('state.voiceInstall.state'),'failed');
 assert.equal(s.run('state.voiceInstall.error'),'The model could not be downloaded. Check the connection and try again.');
 assert.equal(s.run('state.voiceInstall.details'),'net','what the engine said is only a detail');
});

test('A model whose builds no longer run here is refused with a failed install, and a chosen build that does not run gives way to one that does',async()=>{
 const s=setup({strictDOM:true});s.context.localStorage.setItem('sidevoice.settings','{}');
 const build=(id,available,backend='sherpa-onnx')=>({id,backend,precision:'q8',downloadBytes:92e6,memoryMb:300,available,reasons:available?[]:[{code:'build-accelerator',params:{}}],installed:false});
 const catalogs=[{id:'local',name:null,status:{stale:false},models:[
  {id:'kokoro-82m-v1.0',family:'kokoro',capabilities:['tts'],languages:['es'],voices:[],installed:false,recommendedBuild:'kokoro/cuda',builds:[build('kokoro/cuda',false),build('kokoro/cpu',true)]},
  {id:'qwen3-tts',family:'qwen3-tts',capabilities:['tts'],languages:['es'],voices:[],installed:false,recommendedBuild:'qwen/cuda',builds:[build('qwen/cuda',false)]}]}];
 const engine=fakeEngine(catalogs);engine.install=async(model,{build:id})=>{engine.calls.push(['install',model,id])};
 withVoice(s,fakeVoice(),engine);
 s.run("$('settings-open').onclick()");await settleSoon();
 s.run("window.sidevoiceActions.editVoice({tts:{catalog:'local',model:'qwen3-tts'}})");
 await s.run("window.sidevoiceActions.installVoiceModel('tts')");
 assert.equal(engine.calls.some(([name])=>name==='install'),false,'nothing is downloaded for a model that runs nowhere here');
 assert.equal(s.run('state.voiceInstall.state'),'failed','and the refusal is said, not silent');
 assert.equal(s.run('state.voiceInstall.error'),'That model cannot run on this device. Choose another.');
 s.run("window.sidevoiceActions.editVoice({tts:{catalog:'local',model:'kokoro-82m-v1.0',build:'kokoro/cuda'}})");
 await s.run("window.sidevoiceActions.installVoiceModel('tts')");
 assert.deepEqual(engine.calls.find(([name])=>name==='install'),['install','kokoro-82m-v1.0','kokoro/cpu'],'the build that runs, not the chosen one that does not');
});

test('A model chosen before it is on this device waits: the one in use stays, and it switches once its install is done',async()=>{
 const notHere=CATALOGS.map(c=>c.id==='local'?{...c,models:[...c.models,{id:'whisper-small',family:'whisper',capabilities:['stt'],languages:['es'],voices:[],installed:false,builds:[build('whisper-small/int8',{installed:false})]}]}:c);
 const s=setup({strictDOM:true});
 const engine={...fakeEngine(notHere),install:async model=>{const m=notHere[0].models.find(x=>x.id===model);m.installed=true;m.builds=m.builds.map(b=>({...b,installed:true}))}};
 const voice=withVoice(s,fakeVoice(),engine);
 s.context.fetch=async()=>({ok:true,status:200,json:async()=>({})});s.context.localStorage.setItem('sidevoice.settings','{}');
 s.run("$('settings-open').onclick()");await settleSoon();
 s.run("window.sidevoiceActions.editVoice({stt:{model:'whisper-small'},patience:'calm'})");await s.run('applying');await settleSoon();
 assert.deepEqual(voice.calls.filter(([name])=>name==='preload'),[],'a model still to download is not loaded: the one in use stays');
 assert.equal(s.run('voiceSettings.stt.model'),'whisper-base','the one in use stays');
 assert.equal(s.run('voiceSettings.patience'),'calm','the rest applies at once');
 assert.equal(s.run('voiceDraft.stt.model'),'whisper-small','the choice waits');
 await s.run("window.sidevoiceActions.installVoiceModel('stt')");await s.run('applying');await settleSoon();
 assert.equal(s.run('voiceSettings.stt.model'),'whisper-small','switched once it is here');
 // And loaded into the voice then: the transcriber it switched to, with the detector (the input half), not the speaker.
 const warmed=voice.calls.filter(([name])=>name==='preload');
 assert.ok(warmed.length>=1);
 assert.deepEqual(plain(warmed.at(-1)[1]).input.stt,{catalog:'local',model:'whisper-small',language:s.run('voiceSettings.stt.language')});
 assert.equal(plain(warmed.at(-1)[1]).output,undefined);
});

// ----- first-run setup, Recommended: this device's models in the settings, and downloaded one after the other -----
test('Recommended puts the engine picks in the settings and downloads them one at a time, the waiting ones a fact of the room; asking for one that is on its way starts no second download',async()=>{
 const model=(id,family,capabilities,extra={})=>({id,family,capabilities,languages:['es','en'],voices:capabilities.includes('tts')?[{id:'ef_dora',languages:['es']}]:[],installed:false,builds:[build(id+'/int8',{installed:false})],...extra});
 const catalogs=[{id:'local',name:null,status:{stale:false},models:[model('whisper-base','whisper',['stt']),model('moonshine-tiny','moonshine',['stt']),model('kokoro-82m-v1.0','kokoro',['tts'],{speed:{min:0.5,max:2}}),model('smart-turn-v3','smart-turn',['end-of-turn'],{languages:[]})]}];
 const pick=id=>({model:id,build:id+'/int8',reason:'fits'});
 const engine=fakeEngine(catalogs);engine.recommend=async()=>({stt:{choice:pick('moonshine-tiny'),ranked:[pick('moonshine-tiny')]},tts:{choice:pick('kokoro-82m-v1.0'),ranked:[pick('kokoro-82m-v1.0')]}});
 // Each download ends when the test says so, in the order they were asked for.
 const open=[];engine.install=(id,{signal})=>{engine.calls.push(['install',id]);return new Promise((resolve,reject)=>{
  signal.addEventListener('abort',()=>reject(Object.assign(Error('x'),{code:'install-cancelled'})));
  open.push({id,done:()=>{const m=catalogs[0].models.find(x=>x.id===id);m.installed=true;m.builds=m.builds.map(b=>({...b,installed:true}));resolve()}})})};
 const s=setup({strictDOM:true});s.context.localStorage.setItem('sidevoice.settings','{}');
 withVoice(s,fakeVoice(),engine);
 const queue=()=>plain(s.run('state.voiceQueue')).map(entry=>[entry.task,entry.state]);
 const running=()=>s.run('state.voiceInstall')?.task||null;
 const asked=s.run('window.sidevoiceActions.setUpRecommendedVoice()');
 for(let i=0;i<50&&!open.length;i++)await settleSoon();
 await asked;
 assert.equal(s.run('voiceDraft.stt.model'),'moonshine-tiny','the recommended transcriber is chosen');
 assert.equal(s.run('voiceDraft.end_of_turn'),'smart-turn');
 // The end of turn first; the other two wait, and the room says so (a card reading it shows them waiting, not absent).
 assert.deepEqual(open.map(item=>item.id),['smart-turn-v3']);
 assert.equal(running(),'end-of-turn');
 assert.deepEqual(queue(),[['stt','waiting'],['tts','waiting']]);
 // Asked again (the setup comes back after a reload), or the card's own Download: nothing new, no second download.
 await s.run("window.sidevoiceActions.setUpRecommendedVoice()");
 s.run("window.sidevoiceActions.installVoiceModel('stt')");s.run("window.sidevoiceActions.installVoiceModel('end-of-turn')");await settleSoon();
 assert.deepEqual(open.map(item=>item.id),['smart-turn-v3'],'still the one download');
 assert.deepEqual(queue(),[['stt','waiting'],['tts','waiting']]);
 // One ends, the next starts: the running one leaves the waiting list in the same patch that makes it the running one.
 open[0].done();for(let i=0;i<50&&open.length<2;i++)await settleSoon();
 assert.deepEqual(open.map(item=>item.id),['smart-turn-v3','moonshine-tiny']);
 assert.equal(running(),'stt');assert.deepEqual(queue(),[['tts','waiting']]);
 open[1].done();for(let i=0;i<50&&open.length<3;i++)await settleSoon();
 assert.equal(running(),'tts');assert.deepEqual(queue(),[]);
 open[2].done();for(let i=0;i<50&&s.run('state.voiceInstall');i++)await settleSoon();
 assert.equal(s.run('state.voiceInstall'),null,'all done: nothing in progress, nothing waiting');
 assert.deepEqual(queue(),[]);
 assert.deepEqual(engine.calls.filter(([name])=>name==='install').map(([,id])=>id),['smart-turn-v3','moonshine-tiny','kokoro-82m-v1.0']);
});
// ----- Smart's model: downloaded by End of turn's Download only. The voice downloads every model it is given that is
// not on disk, so it is never given Smart without its model -----
const withSmartTurn=installed=>CATALOGS.map(c=>c.id==='local'?{...c,models:[...c.models,{id:'smart-turn-v3',family:'smart-turn',capabilities:['end-of-turn'],languages:[],voices:[],installed,builds:[build('smart-turn-v3/fp32',{installed})]}]}:c);
// An engine whose install puts the model on disk, and says each it was asked for.
function installingEngine(catalogs){
 const engine={...fakeEngine(catalogs),install:async model=>{engine.calls.push(['install',model]);const m=catalogs[0].models.find(x=>x.id===model);m.installed=true;m.builds=m.builds.map(b=>({...b,installed:true}))}};
 return engine;
}
const installs=engine=>engine.calls.filter(([name])=>name==='install');
// The end of turn each start of a call, and each live change of one, gave the voice.
const endsGiven=voice=>voice.calls.filter(([name])=>name==='start'||name==='update').map(([,halves])=>halves.input?.endOfTurn.kind==='smart'?'smart-turn':'silence');
test('A call with Smart and its model not on disk runs with silence, downloading nothing; its Download switches the call to Smart',async()=>{
 const s=setup();const engine=installingEngine(withSmartTurn(false));
 // The voice starts as long as the test lets it: the call is the voice's here, its room never reached.
 let starting,started;const voice=fakeVoice({start:()=>starting});
 const call=async(given)=>{starting=new Promise(resolve=>{started=resolve});const joined=c.tap();
  for(let i=0;i<200&&endsGiven(voice).length<given;i++)await new Promise(resolve=>setTimeout(resolve,2));
  // The call works from here: what it is given now it takes as a change.
  started();await settleSoon();
  // Hung up, the join is over once its 25 s for the room's answer are: they run out here, not waited for.
  return async()=>{s.run('disconnect()');while(patience.length)patience.shift()();await joined}};
 const patience=[];s.context.setTimeout=(fn,ms,...rest)=>ms===25000?(patience.push(fn),0):pageTimeout(fn,ms,...rest);
 withVoice(s,null,engine);const c=joining(s,{voice});
 assert.equal(s.run('voiceSettings.end_of_turn'),'smart-turn','Smart, as by default');
 assert.equal(s.run('voiceCatalogue.state'),'idle','no catalogue read yet');
 const hangUp=await call(1);
 assert.deepEqual(endsGiven(voice),['silence'],'the catalogue is read as the call starts, and says the model is not on disk');
 assert.deepEqual(installs(engine),[],'nothing downloads it');
 assert.equal(s.run('voiceSettings.end_of_turn'),'smart-turn','Smart stays the choice');
 // End of turn's Download (Settings, or the call's badge): the one install, and the call takes Smart once it is there, as a
 // change of the call it is on (no new call, no restart).
 await s.run("window.sidevoiceActions.installVoiceModel('end-of-turn')");await s.run('applying');await settleSoon();
 assert.deepEqual(installs(engine),[['install','smart-turn-v3']]);
 assert.deepEqual(endsGiven(voice),['silence','smart-turn']);
 assert.equal(voice.calls.filter(([name])=>name==='start').length,1,'the call was not started again');
 // Switching between Silence and Smart in the call is a change of it too: never stopped nor started again.
 s.run("window.sidevoiceActions.editVoice({end_of_turn:'silence'})");await s.run('applying');await settleSoon();
 s.run("window.sidevoiceActions.editVoice({end_of_turn:'smart-turn'})");await s.run('applying');await settleSoon();
 assert.deepEqual(endsGiven(voice),['silence','smart-turn','silence','smart-turn']);
 assert.deepEqual(voice.calls.filter(([name])=>name==='start'||name==='stop').map(([name])=>name),['start'],'the call was neither stopped nor started again');
 await hangUp();
 // The next call, with the model on disk, starts with Smart.
 await (await call(3))();
 assert.deepEqual(endsGiven(voice),['silence','smart-turn','silence','smart-turn','smart-turn']);
});
test('Outside a call, Smart without its model on disk is not given to the voice either: the end of turn\'s try does not start, and a change gives the voice nothing',async()=>{
 const s=setup({strictDOM:true});const engine=installingEngine(withSmartTurn(false));
 const voice=withVoice(s,fakeVoice(),engine);s.context.localStorage.setItem('sidevoice.settings','{}');
 s.run("$('settings-open').onclick()");await settleSoon();
 await assert.rejects(s.run('window.sidevoiceActions.tryTurnSettings()'),{code:'trial-cancelled'});
 assert.deepEqual(voice.calls.map(([name])=>name).filter(name=>name==='start'),[],'the try gives the voice nothing and never starts it');
 s.run("window.sidevoiceActions.editVoice({patience:'calm'})");await s.run('applying');await settleSoon();
 assert.deepEqual(endsGiven(voice),[],'no call is running: the change reaches the voice with the next call');
 assert.equal(s.run('voiceSettings.end_of_turn'),'smart-turn','and Smart stays the choice');
 assert.deepEqual(installs(engine),[]);
 // With its model on disk, the try runs Smart.
 await s.run("window.sidevoiceActions.installVoiceModel('end-of-turn')");
 const turn=s.run('window.sidevoiceActions.tryTurnSettings()');await settleSoon();
 s.run('window.sidevoiceActions.cancelVoiceTry()');await assert.rejects(turn,{code:'trial-cancelled'});
 assert.equal(endsGiven(voice).at(-1),'smart-turn');
 assert.deepEqual(installs(engine),[['install','smart-turn-v3']],'only its Download installed it');
});

// ----- several machines at once: the call follows the conversation picked -----
const PC={...PAIRED,fp:'fp-pc',host:'pc',urls:['https://pc.example'],device_id:'dev-pc',token:'tok-pc'};
// A call on the Mac, the PC answering at its own address, and a conversation of each listed.
async function callWithTwoMachines(){
 const c=await callOnRoom({stored:{pairings:[PAIRED,PC]}});
 c.s.run("{const link=linkOf('fp-pc');link.base='https://pc.example';link.reach='ok';link.via='node';publishLinks()}");
 c.s.run("people=[{node:'fp-mac',thread_id:'a',title:'A',available:true,reach:{state:'listening'}},{node:'fp-pc',thread_id:'p',title:'P',available:true,reach:{state:'listening'}}]");
 c.first.close=function(code){this.closedWith=code;this.readyState=3};
 return c;
}
test('Picking another machine\'s conversation moves the call there: the open turn is cancelled, its replies stopped and told, then a new session',async()=>{
 const c=await callWithTwoMachines();const {s,voice,first}=c;
 c.push(first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'r1',revision:1,epoch:0,reply_revision:1,thread_id:'a',history_id:'row-r1',text:'Sigo en el Mac'}});
 voice.said[0].step({type:'playing'});
 voice.emit('turn',started('u1'));
 const moved=s.run("window.sidevoiceActions.selectParticipant('fp-pc|p')");
 assert.equal(s.run('state.switching'),true);
 assert.ok(voice.calls.some(([name])=>name==='cancelInput'),'what was being said was for the conversation left');
 assert.equal(voice.said[0].cancelled,true,'the reply sounding is stopped');
 assert.equal(voice.routed,c.voice.created[0],'A remains the routed call until the old session is drained');
 voice.said[0].step({type:'done',outcome:{status:'interrupted',heard_chars:4}});
 // The Mac acknowledges what it is owed; only then is its socket closed, as a hang-up.
 await c.until(()=>sentOf(c,first,'voice-playback').some(d=>d.utterance_id==='r1'&&d.status!=='playing'),'the stopped reply told to its machine');
 for(const frame of c.frames(first).filter(m=>m.data?.client_msg_id))c.push(first,{type:'voice-ack',data:{client_msg_id:frame.data.client_msg_id}});
 await c.until(()=>c.sockets.length===2,'a socket on the PC');
 assert.equal(first.closedWith,1000,'the Mac\'s session ends as a hang-up');
 const second=c.sockets[1];
 // The PC's room binds the new session to the conversation picked.
 s.context.fetch=async()=>({ok:true,status:200,json:async()=>({binding:{thread_id:'p',title:'P',binding_id:'bp'},room:{revision:0},clients:[],call:null,participants:[],messages:[]})});
 assert.equal(second.url,'wss://pc.example/api/presentation/ws');
 assert.deepEqual([...second.protocols],['sidevoice','sidevoice.token.tok-pc'],'the PC\'s own token');
 const {hello}=await c.answer({session_id:'s2',resume:{token:'tok-p',seconds:60},resumed:false});
 assert.equal(hello.data.conversation,'p','the conversation picked, by the PC\'s own name for it');
 assert.equal(hello.data.resume,undefined,'no ticket of the Mac\'s goes to the PC');
 await moved;
 assert.equal(s.run('callNode'),'fp-pc');assert.equal(s.run('sessionId'),'s2');assert.equal(s.run('state.switching'),false);
 assert.ok(voice.stopped.includes('call-1'),'the old conversation call is stopped after the move');
 await c.until(()=>voice.routed===voice.created.at(-1),'new conversation routed');
 assert.equal(JSON.parse(c.store['sidevoice.resume']).node,'fp-pc');
 assert.equal(c.store['sidevoice.selected'],'fp-pc|p');assert.equal(s.run('targetId()'),'fp-pc|p');
 s.run('disconnect()');
});
test('A reply that arrives while the call leaves its machine is written, never said; unacknowledged debts are let go in time',async()=>{
 const c=await callWithTwoMachines();const {s,voice,first}=c;
 s.run('MOVE_DRAIN_MS=60');
 // A turn said to the Mac that the Mac never acknowledges.
 voice.emit('turn',started('u7'));voice.emit('turn',finished('u7','Para el Mac'));
 const reported=[];const report=s.run('reportClientError');s.context.__report=e=>{reported.push(e);report(e)};s.run('reportClientError=__report');
 const moved=s.run("window.sidevoiceActions.selectParticipant('fp-pc|p')");
 c.push(first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'late',revision:2,epoch:0,reply_revision:2,thread_id:'a',history_id:'row-late',text:'Tarde'}});
 assert.equal(voice.said.length,0,'not said: the person has moved on');
 assert.ok(s.run("history.some(r=>r.text==='Tarde'&&r.thread==='fp-mac|a')"),'but written in its own conversation');
 await c.until(()=>c.sockets.length===2,'the move does not wait for ever');
 assert.ok(turnSent(c,first,'u7','finished').length,'what the Mac was owed was said to the Mac');
 assert.equal(s.run("outbox.list().filter(entry=>entry.node==='fp-mac').length"),0,'and let go once its time was up');
 assert.ok(reported.some(entry=>entry.kind==='move'),'saying so in the machine\'s log');
 await c.answer({session_id:'s2',resume:{token:'t',seconds:60},resumed:false});await moved;
 assert.equal(s.run('callNode'),'fp-pc');
 assert.equal(sentOf(c,c.sockets[1],'voice-user-turn').length,0,'nothing of the Mac\'s goes to the PC');
 s.run('disconnect()');
});
test('A conversation of a machine that does not answer is only looked at: the call stays where it is',async()=>{
 const c=await callWithTwoMachines();const {s}=c;
 s.run("settleLink('fp-pc',null,'offline')");
 s.run("window.sidevoiceActions.selectParticipant('fp-pc|p')");
 assert.equal(s.run('viewedThread'),'fp-pc|p');
 assert.equal(s.run('state.switching'),false);assert.equal(c.sockets.length,1);assert.equal(s.run('callNode'),'fp-mac');
 assert.match(s.run('SessionState.reachNote(state)'),/“macbook”|^$/,'the note speaks of the call\'s machine');
 s.run('disconnect()');
});
const answer=(status,body)=>{const make=()=>({ok:status<400,status,json:async()=>body,clone:make});return make()};
test('Only the core saying the device was removed unpairs it: any other 401 or 4401 keeps the pairing and reads as a connection problem',async()=>{
 const s=setup();
 for(const body of [{detail:'This device is not paired with the core.'},null]){
  s.context.fetch=async()=>({ok:false,status:401,clone(){return this},json:async()=>{if(body)return body;throw Error('not json')}});
  const error=await s.run("api('/api/presentation/participants')").then(()=>null,e=>e);
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.ok(error,'the request fails');
  assert.equal(s.run('pairings.list[0].revoked'),undefined,'an older core or a plain 401 keeps the pairing');
  assert.doesNotMatch(JSON.stringify(error.words||error.message),/revoked|revocó/,'and says nothing about a revocation');
 }
 s.context.fetch=async()=>answer(401,{detail:'x',error:'device.removed'});
 await s.run("api('/api/presentation/participants')").then(()=>null,()=>null);
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(s.run('pairings.list[0].revoked'),true,'the removal key unpairs');
});
test('A call socket closed 4401 unpairs only with the device-removed reason',async()=>{
 const closed=async reason=>{const s=setup();s.context.crypto={randomUUID:()=>'hello-id'};
  const socket={send(){},close(){}},pending=s.run('openSession')(socket,{},'fp-mac','tok-1');
  socket.onclose({code:4401,reason});const error=await pending.then(()=>null,e=>e);
  await new Promise(resolve=>setTimeout(resolve,0));
  return {error,revoked:s.run('pairings.list[0].revoked')}};
 const plain4401=await closed('This device is not paired with the core.');
 assert.equal(plain4401.revoked,undefined,'prose: the pairing stays');
 assert.equal(plain4401.error.refused,true);
 assert.equal((await closed(undefined)).revoked,undefined,'no reason (an older core): the pairing stays');
 const removed=await closed('device.removed');
 assert.equal(removed.revoked,true);
 assert.equal(removed.error.refused,true);
});
test('hostApi unpairs only on the device-removed key; any other 401 keeps the pairing',async()=>{
 const run=async body=>{const s=setup();
  s.run("hostAgentBases.set('fp-mac','https://mac.example');verified.set('https://mac.example',Date.now())");
  s.context.fetch=async()=>answer(401,body);
  await assert.rejects(s.run("hostApi('fp-mac','/api/host/agents')"));
  await new Promise(resolve=>setTimeout(resolve,0));
  const revoked=s.run('pairings.list[0].revoked');s.run('disconnect()');return revoked};
 assert.equal(await run({detail:'not paired'}),undefined,'a plain 401 keeps it');
 assert.equal(await run(null),undefined,'no body keeps it');
 assert.equal(await run({detail:'x',error:'device.removed'}),true,'the key unpairs');
});
test('A call that loses its socket with 4401 unpairs only with the device-removed reason; otherwise it reconnects',async()=>{
 const lose=async reason=>{
  const c=await callOnRoom();const {s,first}=c;
  s.run("RECONNECT_DELAYS_MS.splice(0,RECONNECT_DELAYS_MS.length,1)");
  first.readyState=3;first.onclose({code:4401,reason});
  await settleSoon();await settleSoon();
  const out={revoked:s.run('pairings.list[0].revoked'),reconnecting:s.run('state.reconnecting'),attempts:c.sockets.length};
  s.run('disconnect()');return out};
 const plain=await lose('This device is not paired with the core.');
 assert.equal(plain.revoked,undefined,'prose: the pairing stays');
 assert.equal(plain.reconnecting,true,'and the call tries again');
 assert.ok(plain.attempts>=2,'a new attempt was made');
 const bare=await lose(undefined);
 assert.equal(bare.revoked,undefined);assert.equal(bare.reconnecting,true);
 const removed=await lose('device.removed');
 assert.equal(removed.revoked,true,'the key unpairs');
 assert.equal(removed.reconnecting,false,'and the call does not try again');
});
test('A machine that refuses this device while merely watched says so in its row; the call on another goes on',async()=>{
 const c=await callWithTwoMachines();const {s}=c;
 s.context.fetch=async url=>String(url).startsWith('https://pc.example')?answer(401,{detail:'no',error:'device.removed'}):{ok:true,status:200,json:async()=>({participants:[],messages:[]})};
 await s.run("refreshPeople('fp-pc')");
 assert.equal(s.run('roomStore.getState().machines.find(m=>m.id===\'fp-pc\').state'),'revoked');
 assert.ok(s.run('state.ws'),'the call on the Mac goes on');
 assert.equal(s.run('roomStore.getState().pairing.open'),false,'met while merely watching it: nobody is asked for a code');
 assert.deepEqual(plain(s.run('roomStore.getState().participants').map(row=>[row.threadId,row.reach])),[['fp-mac|a','listening'],['fp-pc|p','offline']]);
 // The person's own act on that machine's page is answered: a new code is asked for, about that machine.
 s.run("pairings={list:pairings.list.map(p=>p.fp==='fp-pc'?{...p,revoked:false}:p)};hostAgentBases.set('fp-pc','https://pc.example');verified.set('https://pc.example',Date.now())");
 await assert.rejects(s.run("hostApi('fp-pc','/api/host/agents')"));
 assert.equal(s.run('roomStore.getState().pairing.open'),true);
 assert.match(s.run('roomStore.getState().pairing.note'),/“pc” no longer recognises this device/);
 assert.ok(s.run('state.ws'),'and the call on the Mac still goes on');
 s.run('disconnect()');
});
test('A join goes to the machine of the conversation looked at, and a ticket kept for another machine is not used there',async()=>{
 const s=setup({stored:{pairings:[PAIRED,PC]}});const {sockets,tap}=joining(s);
 const store={'sidevoice.selected':'fp-mac|a','sidevoice.resume':JSON.stringify({session_id:'old',token:'tok-old',last_seq:4,node:'fp-mac'})};
 s.context.sessionStorage=storageOf(store);
 s.run("disconnect();{const link=linkOf('fp-pc');link.base='https://pc.example';link.reach='ok';publishLinks()};viewedThread='fp-pc|p'");
 const joined=tap();
 const socket=await firstSocket(sockets);
 assert.equal(socket.url,'wss://pc.example/api/presentation/ws');
 socket.readyState=1;socket.onopen();
 const hello=JSON.parse(socket.sent[0]).data;
 assert.equal(hello.resume,undefined,'the Mac\'s ticket is the Mac\'s');assert.equal(hello.conversation,null);
 socket.onmessage({data:JSON.stringify({type:'voice-session',data:{session_id:'n1',resume:{token:'x',seconds:60},resumed:false}})});
 await joined;
 assert.equal(s.run('callNode'),'fp-pc');
 s.run('disconnect()');
});
// What the adversarial review of the move found (GPT-6 Astra), each kept from coming back.
test('Words the voice transcribes late, after the call moved, never reach the other machine',async()=>{
 const c=await callWithTwoMachines();const {s,voice,first}=c;
 voice.emit('turn',started('u1'));
 const moved=s.run("window.sidevoiceActions.selectParticipant('fp-pc|p')");
 for(const frame of c.frames(first).filter(m=>m.data?.client_msg_id))c.push(first,{type:'voice-ack',data:{client_msg_id:frame.data.client_msg_id}});
 await c.until(()=>c.sockets.length===2,'a socket on the PC');
 await c.answer({session_id:'s2',resume:{token:'t',seconds:60},resumed:false});await moved;
 voice.emit('turn',finished('u1','Dicho al Mac'));await settleSoon();
 assert.equal(c.frames(c.sockets[1]).some(m=>JSON.stringify(m).includes('Dicho al Mac')),false,'not sent to the PC');
 assert.equal(s.run("history.some(r=>r.text==='Dicho al Mac')"),false,'nor written in its conversation');
 s.run('disconnect()');
});
test('A row of one machine is never another\'s, even under the same id',async()=>{
 const c=await callWithTwoMachines();const {s,first}=c;
 s.run("history=[{segment:'shared',thread:'fp-pc|p',role:'assistant',text:'Del PC',seq:1}]");
 c.push(first,{type:'voice-reply',data:{session_id:'s1',utterance_id:'r9',revision:1,epoch:0,reply_revision:1,thread_id:'a',history_id:'shared',text:'Del Mac'}});
 assert.deepEqual(plain(s.run('history').map(r=>[r.thread,r.text])),[['fp-pc|p','Del PC'],['fp-mac|a','Del Mac']]);
 s.run("karaokeState={segment:'shared',from:0,to:3}");
 const lit=s.run("SessionState.conversationView({...roomStore.getState().facts,viewedThread:'fp-pc|p'}).messages[0].karaoke");
 assert.equal(lit,null,'the reply sounding is the call machine\'s, not the other row');
 s.run('disconnect()');
});
test('A locate that resumes after its pairing was revoked writes nothing onto it',async()=>{
 const node=await fakeNode();node.tokens.add('tok-1');
 const s=setup({paired:false,stored:{pairings:[pairingOf(node,{urls:['https://mac.example']})]}});s.context.__fp=node.fp;
 const net=network({at:{'https://mac.example':node}});
 let open;const gate=new Promise(resolve=>{open=resolve});
 s.context.fetch=(url,options)=>gate.then(()=>net.get(url,options));
 const running=s.run('locate(__fp,{move:true,fresh:true})');
 await settleSoon();
 await s.run('pairingRefused(__fp)');
 assert.equal(s.run('pairings.list[0].revoked'),true);
 open();await running;await settleSoon();
 assert.equal(s.run('state.machineLinks[__fp].reach'),'revoked','the link stays revoked');
 assert.equal(s.run('hostAgentBases.has(__fp)'),false);
 assert.equal(s.run('pairings.list[0].last_url'),undefined,'no address is written onto it');
});
test('A machine looked for again stays unreachable until it answers: picking it does not move the call',async()=>{
 const c=await callWithTwoMachines();const {s}=c;
 s.run("settleLink('fp-pc',null,'offline')");
 s.context.fetch=()=>new Promise(()=>{});
 void s.run("locate('fp-pc',{fresh:true})");await settleSoon();
 assert.equal(s.run("state.machineLinks['fp-pc'].reach"),'offline');
 assert.equal(s.run('roomStore.getState().participants')[1].reach,'offline');
 s.run("window.sidevoiceActions.selectParticipant('fp-pc|p')");
 assert.equal(c.sockets.length,1);assert.equal(s.run('callNode'),'fp-mac');assert.equal(c.first.closedWith,undefined);
 s.run('disconnect()');
});
test('A move given up leaves the next call\'s debts alone, and takes over a join still on its way',async()=>{
 const c=await callWithTwoMachines();const {s,voice}=c;
 s.run('MOVE_DRAIN_MS=80;state.connecting=true');
 voice.emit('turn',started('u3'));voice.emit('turn',finished('u3','Sin acuse'));
 const moved=s.run("window.sidevoiceActions.selectParticipant('fp-pc|p')");
 assert.equal(s.run('state.connecting'),false,'the move owns the call now');
 // Hung up mid-move, and a new call on the Mac owes its machine something.
 s.run("disconnect();callNode='fp-mac';sessionId='s9';keepMessage('playback','voice-playback',{utterance_id:'nueva'})");
 await new Promise(resolve=>setTimeout(resolve,200));await moved;
 assert.ok(s.run("outbox.list().some(entry=>entry.payload.data.utterance_id==='nueva')"),'the abandoned drain deleted nothing of it');
 s.run('disconnect()');
});
test('A refusal of a credential a new pairing has replaced does not revoke the new one',async()=>{
 const s=setup();
 await s.run("pairingRefused('fp-mac',{token:'tok-old'})");
 assert.equal(s.run("pairings.list[0].revoked"),undefined);
 await s.run("pairingRefused('fp-mac',{token:'tok-1'})");
 assert.equal(s.run("pairings.list[0].revoked"),true);
});
test('No more machines are watched than the bound, and the call\'s always is',async()=>{
 const many=Array.from({length:9},(_,i)=>({...PAIRED,fp:'fp-'+i,device_id:'d'+i}));
 const s=setup({stored:{pairings:many}});
 assert.equal(s.run('liveMachines().length'),s.run('MAX_LINKS'));
 s.run("callNode='fp-8'");
 assert.ok(s.run("liveMachines().includes('fp-8')"));
 await s.run("pairingRefused('fp-1')");
 assert.equal(s.run("liveMachines().includes('fp-1')"),false,'a revoked one is not watched');
});

test('The first answer from the room asks for the conversations at once, not on their slower beat',async()=>{
 const s=setup();const asked=[];
 s.context.fetch=async path=>{asked.push(String(path));return {ok:true,json:async()=>path.includes('/participants')
  ?{participants:[{thread_id:'t-1',title:'Uno',available:true,reach:{state:'listening'},engine:{model:'claude-opus-5-5',effort:'high'}}]}
  :{binding:{thread_id:'t-1',title:'Uno',binding_id:'b-1'},room:{revision:1},clients:[],call:null}}};
 await s.run('refresh')();await settleSoon();
 assert.ok(asked.some(path=>path.includes('/api/presentation/participants')),'asked with the first answer');
 assert.equal(s.run('people[0].engine.model'),'claude-opus-5-5');
});

// ----- the microphone and the speaker: this device's choices given to the voice, its list followed -----
function voiceWithDevices(){
 const voice=fakeVoice();let chosen={input:null,output:null};const listeners=new Set();
 const list=()=>({inputs:[{id:'mic-a',label:'Built-in'},{id:'mic-b',label:'Headset'}],outputs:[{id:'out-a',label:'Speakers'}],...chosen,outputSelectable:true});
 Object.assign(voice,{
  audioDevices:async()=>list(),
  setAudioDevices:async choice=>{voice.calls.push(['setAudioDevices',choice]);chosen={...chosen,...choice};return list()},
  onAudioDevices:listener=>{listeners.add(listener);return ()=>listeners.delete(listener)},
  lose:kind=>{chosen={...chosen,[kind]:null};for(const listener of listeners)listener({...list(),lost:{[kind]:kind==='input'?'mic-b':'out-a'}})},
 });
 return voice;
}
test('Refreshing devices never opens the voice host, and an opened host fills the list',async()=>{
 const s=setup();
 s.context.navigator={mediaDevices:{enumerateDevices:async()=>[
  {kind:'audioinput',deviceId:'default',label:'System'},
  {kind:'audioinput',deviceId:'browser-mic',label:'Browser microphone'},
 ]}};
 await s.run('refreshAudioDevices')();
 s.handlers.focus?.();
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(s.run('voiceHostOpening'),null,'the section and focus refreshes do not create a host');
 assert.equal(s.run('audioDevices.inputs[0].id'),'browser-mic','a browser still lists devices without a host');
 withVoice(s,voiceWithDevices());
 await s.run('voiceHost')();
 await new Promise(resolve=>setTimeout(resolve,0));
 const opening=s.run('voiceHostOpening');
 assert.notEqual(opening,null);
 assert.equal(s.run('audioDevices.inputs.length'),2,'the host opening reads the device list');
 await s.run('refreshAudioDevices')();
 assert.equal(s.run('voiceHostOpening'),opening,'later refreshes reuse the host');
 assert.equal(s.run('audioDevices.outputs.length'),1);
});
test('In an app the list is the app\'s own from the first read, never the webview\'s (its speaker can be chosen)',async()=>{
 const s=setup();
 s.context.navigator={mediaDevices:{enumerateDevices:async()=>[{kind:'audioinput',deviceId:'browser-mic',label:'Browser microphone'}]}};
 withVoice(s,voiceWithDevices());
 await s.run('refreshAudioDevices')();
 assert.equal(s.run('audioDevices.inputs.length'),2,'the app\'s devices, not the browser\'s');
 assert.equal(s.run('audioDevices.outputSelectable'),true);
});
test('This device\'s microphone and speaker are given to the voice when it is made, kept as chosen, and a lost one is said once',async()=>{
 const s=setup();const voice=withVoice(s,voiceWithDevices());
 s.context.localStorage.setItem('sidevoice.audio-devices',JSON.stringify({input:'mic-b'}));
 await s.run('voiceHost')();
 await s.run('refreshAudioDevices')();
 assert.deepEqual(plain(voice.calls.find(([name])=>name==='setAudioDevices')[1]),{input:'mic-b'},'the kept choice, given to the voice');
 assert.equal(s.run('audioDevices.input'),'mic-b');
 await s.run("window.sidevoiceActions.setAudioDevices({output:'out-a'})");
 assert.deepEqual(JSON.parse(s.run("localStorage.getItem('sidevoice.audio-devices')")),{input:'mic-b',output:'out-a'});
 // The system's default keeps nothing.
 await s.run("window.sidevoiceActions.setAudioDevices({output:null})");
 assert.deepEqual(JSON.parse(s.run("localStorage.getItem('sidevoice.audio-devices')")),{input:'mic-b'});
 // The headset unplugged: the default in use, the choice dropped, and said once.
 voice.lose('input');
 assert.equal(s.run('audioDevices.input'),null);
 assert.deepEqual(plain(s.run('audioLost')),{input:'mic-b'});
 assert.deepEqual(JSON.parse(s.run("localStorage.getItem('sidevoice.audio-devices')")),{});
});

// ----- a paired machine's Sidevoice: its version, kept to say again when it does not answer -----
test('A paired machine says its version, which is kept for when it does not answer; what is not a version is none, and one question is out at a time',async()=>{
 const s=setup();
 s.run("hostAgentBases.set('fp-mac','https://mac.example');verified.set('https://mac.example',Date.now())");
 let says={version:'0.4.0',update:{latest:'0.5.0',command:'curl -fsSL https://sidevoice.app/install | sh'}};const asked=[];
 s.context.fetch=async(url,init={})=>{asked.push([String(url),init.headers?.Authorization]);return {ok:true,status:200,json:async()=>says}};
 const status=()=>plain(s.run("roomStore.getState().facts.remoteHostStatus['fp-mac']"));
 const kept=()=>JSON.parse(s.run("localStorage.getItem('sidevoice.service-last-seen')")||'null');
 await s.run("loadMachineInfo('fp-mac')");
 assert.deepEqual(asked,[['https://mac.example/api/host/status','Bearer tok-1']],'asked of the machine itself, with this device\'s token');
 // Whether it is out of date is the page's to judge against the minor it pins: what the machine says of a newer one is not kept.
 assert.deepEqual(status(),{version:'0.4.0'});
 assert.deepEqual(kept(),{'fp-mac':'0.4.0'},'the version it said, kept under its pairing');
 // What is not a version is none: a number, none, a word. The one kept stays, to say when it does not answer.
 for(const version of [5,null,'v0.5','latest']){
  says={version};
  await s.run("loadMachineInfo('fp-mac')");
  assert.deepEqual(status(),{version:null},JSON.stringify(version));
  assert.deepEqual(kept(),{'fp-mac':'0.4.0'},JSON.stringify(version));
 }
 // A machine that cannot be asked keeps what it last said.
 says={version:'0.4.0'};await s.run("loadMachineInfo('fp-mac')");
 s.context.fetch=async()=>{throw new TypeError('Failed to fetch')};
 await s.run("loadMachineInfo('fp-mac')");
 assert.deepEqual(status(),{version:'0.4.0'});
 // A newer version it says is kept in its place.
 s.context.fetch=async()=>({ok:true,status:200,json:async()=>({version:'0.5.1'})});
 await s.run("loadMachineInfo('fp-mac')");
 assert.deepEqual(kept(),{'fp-mac':'0.5.1'});
 // Asked from several places at once (its page's card, each place the updates show): one request, one answer for all.
 let answer;asked.length=0;
 s.context.fetch=async url=>{asked.push([String(url)]);return new Promise(resolve=>{answer=()=>resolve({ok:true,status:200,json:async()=>({version:'0.5.0'})})})};
 const loads=s.run("[loadMachineInfo('fp-mac'),loadMachineInfo('fp-mac'),loadMachineInfo('fp-mac')]");
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(asked.length,1);
 answer();await Promise.all(loads);
 assert.deepEqual(status(),{version:'0.5.0'});
 // Once answered, the next question goes out again.
 await Promise.all([s.run("loadMachineInfo('fp-mac')"),new Promise(resolve=>setTimeout(()=>{answer();resolve()},0))]);
 assert.equal(asked.length,2);
});

test('replacement retains its own microphone after the previous trial\'s close completes',async()=>{
 const s=setup({strictDOM:true}),voice=withVoice(s,fakeVoice());s.context.localStorage.setItem('sidevoice.settings','{}');
 // The first trial's close is held: the replacement starts and takes the microphone while the first still closes.
 let release;const held=new Promise(resolve=>{release=resolve});const create=voice.start.bind(voice);
 voice.start=(settings,options)=>{const call=create(settings,options);call.endInput=()=>call.id==='call-1'?held:Promise.resolve();return call};
 const first=s.run("window.sidevoiceActions.tryVoiceSettings('stt',{keep:false})");first.catch(()=>{});
 await settleSoon();voice.created[0].emit('turn',{phase:'started',turn_id:'first'});
 const second=s.run("window.sidevoiceActions.tryVoiceSettings('stt',{keep:false})");second.catch(()=>{});
 await settleSoon();
 assert.equal(voice.routed?.id,'call-2');
 release();await first.catch(()=>{});await settleSoon();
 assert.equal(voice.routed?.id,'call-2','the first trial finishing its close does not take the microphone from the second');
 voice.created[1].emit('turn',{phase:'finished',turn_id:'second',text:'second'});
 assert.equal(plain(await second).text,'second');
});

test('Tries in a row each take the voice anew and let it go, whatever the one before ended with',async()=>{
 const s=setup({strictDOM:true}),voice=withVoice(s,fakeVoice());s.context.localStorage.setItem('sidevoice.settings','{}');
 const heard=async()=>{
  const tried=s.run("window.sidevoiceActions.tryVoiceSettings('stt',{keep:false})");
  await settleSoon();voice.created.at(-1).emit('turn',{phase:'finished',turn_id:'t',text:'hola'});
  return plain(await tried).text;
 };
 // A failed one (the device gave out as it started) and a stopped one come between the ones that hear.
 const starts=voice.starts;
 const failed=async()=>{
  voice.starts=async()=>{throw Object.assign(new Error('x'),{code:'audio-device-failed'})};
  const words=await s.run("window.sidevoiceActions.tryVoiceSettings('stt',{keep:false})").then(()=>null,error=>plain(error.words));
  voice.starts=starts;return words;
 };
 const stopped=async()=>{
  const tried=s.run("window.sidevoiceActions.tryVoiceSettings('stt',{keep:false})");
  await settleSoon();s.run('window.sidevoiceActions.cancelVoiceTry()');
  await assert.rejects(tried,{code:'trial-cancelled'});
 };
 assert.equal(await heard(),'hola');
 assert.equal(await heard(),'hola');
 assert.match((await failed()).text,/microphone or speaker/,'a try that fails says it in the try\'s words, not the call\'s');
 assert.equal(await heard(),'hola');
 await stopped();
 assert.equal(await heard(),'hola');
 assert.deepEqual(voice.created.map(call=>call.id),['call-1','call-2','call-3','call-4','call-5','call-6'],'each try has a voice call of its own');
 assert.equal(voice.stopped.length,6,'and lets it go');
 assert.equal(voice.routed,null,'none keeps the microphone');
 assert.equal(s.run('voiceTry'),null);
 assert.equal(s.run('voiceTryFinish'),null);
});

/* ----- the call and the conversation it is on, against a room kept as sidevoice-core keeps it -----
 * Each call's focus is its own; a select takes any conversation, its agent there or not (focus.rs `select`); a hello's
 * conversation is honoured only while the room holds a binding for it (focus.rs `restore_focus`); the conversations
 * listed are those with a binding, and only a live one listens. */
function coreRoom({active=[],live=active,closed=[]}={}){
 // Each call (session) has its focus; a session the room does not hold (ended, never joined) is refused as core does.
 const room={active:new Set(active),live:new Set(live),closed:new Set(closed),targets:new Map(),sessions:new Set(),selects:[],focus:0,
  rows(){return [...room.active].map(thread=>({thread_id:thread,title:thread.toUpperCase(),available:room.live.has(thread),
   reach:{state:room.live.has(thread)?'listening':'offline'},epoch:0}))},
  hello(data,session='s1'){room.sessions.add(session);const thread=data?.conversation;
   if(thread&&room.active.has(thread))room.targets.set(session,{thread_id:thread,binding_id:'focus-'+(++room.focus)})},
  leave(session){room.sessions.delete(session);room.targets.delete(session)},
  async fetch(path,options){
   const answer=(value,status=200)=>({ok:status<300,status,json:async()=>value});
   if(options?.method==='POST'&&path.includes('/presentation/select')){
    const {thread_id,session_id}=JSON.parse(options.body);room.selects.push(thread_id);
    if(!room.sessions.has(session_id))return answer({detail:{key:'room.browser_absent',message:'gone'}},409);
    if(room.targets.get(session_id)?.thread_id!==thread_id)room.targets.set(session_id,{thread_id,binding_id:'focus-'+(++room.focus)});
    return answer({status:'activated',binding:room.targets.get(session_id),epoch:0});
   }
   // focus.rs deselect: only the focus the call holds, by its binding id.
   if(options?.method==='POST'&&path.includes('/presentation/leave')){
    const {session_id,binding_id}=JSON.parse(options.body);
    if(room.targets.get(session_id)?.binding_id!==binding_id)return answer({detail:{key:'room.focus_changed',message:'moved'}},409);
    room.targets.delete(session_id);return answer({status:'activated',binding:null,epoch:0});
   }
   if(path.includes('/participants'))return answer({participants:room.rows(),closed_threads:[...room.closed]});
   if(path.includes('/history'))return answer({messages:[]});
   const session=new URL(path,'http://room').searchParams.get('session_id');
   return answer({binding:room.targets.get(session)??null,room:{revision:0},clients:[],call:null});
  }};
 return room;
}
// A call joined on `room`, this tab having picked `selected` before; `cards`, the conversations this device remembers.
// `saved`: the storage of a tab already open on this device, for another tab of it; `sid`, the session its call gets.
async function callOnCoreRoom(room,{selected='fp-mac|a',cards=null,saved=null,sid='s1'}={}){
 const stored={pairings:[PAIRED]};
 const s=setup({stored,siteData:saved??{'sidevoice.pairings':JSON.stringify(stored),...(cards?{'sidevoice.conversation-cards.v1':JSON.stringify(cards)}:{})}});
 const sockets=socketsOf(s);let ids=0;
 s.context.crypto={randomUUID:()=>'id-'+(++ids)};
 s.context.window.sidevoiceUI=new Proxy({},{get:()=>()=>{}});
 const store={'sidevoice.selected':selected};s.context.sessionStorage=storageOf(store);
 const voice=withVoice(s,fakeVoice());
 s.context.fetch=room.fetch;
 s.run("keepScreenAwake=()=>{};roomBinding=null;sessionId=null");
 const joined=s.run('toggleCall')();
 for(let i=0;i<500&&!sockets.length;i++)await settleSoon();
 const socket=sockets[0];socket.readyState=1;socket.onopen();room.hello(JSON.parse(socket.sent[0]).data,sid);
 socket.onmessage({data:JSON.stringify({type:'voice-session',data:{session_id:sid,resume:{token:sid==='s1'?'tok-a':'tok-'+sid,seconds:60},resumed:false}})});
 await joined;await settleSoon();await s.run('refreshPeople()');await settleSoon();
 const turns=()=>socket.sent.filter(m=>typeof m==='string').map(m=>JSON.parse(m)).filter(m=>m.type==='voice-user-turn').map(m=>m.data);
 return {s,voice,socket,store,turns};
}
const routedThread=c=>c.voice.routed?c.s.run(`[...conversationCalls.values()].find(entry=>entry.call.id===${JSON.stringify(c.voice.routed.id)})?.thread_id`):null;
test('A call to a conversation whose agent is away, which the room does not even list, lands on it and hears the person',async()=>{
 // The room restarted: the agent of A has not registered again, and this device never kept a card of A.
 const room=coreRoom({active:[]});
 const c=await callOnCoreRoom(room);
 assert.deepEqual(room.selects,['a'],'the hello was not enough: the pick is said again');
 assert.equal(c.s.run('targetId()'),'fp-mac|a');
 assert.equal(c.s.run('SessionState.micView(state).disabled'),false,'the microphone can be turned on');
 assert.equal(routedThread(c),'a','and the microphone is the call on A\'s');
 c.voice.routed.emit('turn',started('t1'));c.voice.routed.emit('turn',finished('t1','Hola'));
 assert.deepEqual(c.turns().map(turn=>[turn.phase,turn.thread_id]),[['started','a'],['finished','a']],'its words go to A, to wait there');
 c.s.run('disconnect()');
});
test('A call to a conversation whose agent is away never falls back to another one that listens',async()=>{
 const room=coreRoom({active:['b']});
 const c=await callOnCoreRoom(room);
 assert.deepEqual(room.selects,['a']);
 assert.equal(c.s.run('targetId()'),'fp-mac|a');
 assert.equal(routedThread(c),'a');
 // B's agent is there all along, and the beats go on: the call stays where the person put it.
 await c.s.run('refreshPeople()');await settleSoon();
 assert.deepEqual(room.selects,['a']);
 c.s.run('disconnect()');
});
test('A conversation the room says was closed is not gone back to: the call lands on one that listens',async()=>{
 const room=coreRoom({active:['b'],closed:['a']});
 const c=await callOnCoreRoom(room,{cards:[{node:'fp-mac',thread_id:'a',title:'A'}]});
 assert.deepEqual(room.selects,['b']);
 assert.equal(c.s.run('targetId()'),'fp-mac|b');
 c.s.run('disconnect()');
});
// The person's words the call hears now, said as one turn: which conversation the room is told they are for.
const sayNow=(c,id,text='Hola')=>{c.voice.routed.emit('turn',started(id));c.voice.routed.emit('turn',finished(id,text));return c.turns().filter(turn=>turn.turn_id===id).map(turn=>turn.thread_id)};
test('A pick made while another is on its way is the one the call ends on, and the words go there',async()=>{
 const room=coreRoom({active:['a','b']});
 const c=await callOnCoreRoom(room,{selected:'fp-mac|a'});
 let release;const gate=new Promise(resolve=>{release=resolve});
 c.s.context.fetch=async(path,options)=>{if(options?.method==='POST')await gate;return room.fetch(path,options)};
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|b')");await settleSoon();
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");
 release();
 for(let i=0;i<400&&!(room.selects.length===2&&c.s.run('targetId()')==='fp-mac|a'&&!c.s.run('state.switching'));i++)await settleSoon();
 assert.deepEqual(plain(room.selects),['b','a'],'the second pick is not dropped');
 assert.equal(c.s.run('targetId()'),'fp-mac|a');
 assert.equal(c.store['sidevoice.selected'],'fp-mac|a');
 assert.deepEqual(plain(sayNow(c,'t1')),['a','a']);
 c.s.run('disconnect()');
});
test('A pick while the call\'s machine is being looked for again is taken once it answers, not left to the screen alone',async()=>{
 const room=coreRoom({active:['a','b']});
 const c=await callOnCoreRoom(room,{selected:'fp-mac|b'});
 c.s.run("linkOf(callNode).reach='checking';publishLinks()");
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");await settleSoon();
 assert.equal(c.s.run('viewedThread'),'fp-mac|a');
 assert.deepEqual(room.selects,[],'nothing asked of a machine not proved yet');
 c.s.run("linkOf(callNode).reach='ok';publishLinks()");
 await c.s.run('refresh()');
 for(let i=0;i<200&&c.s.run('targetId()')!=='fp-mac|a';i++)await settleSoon();
 assert.deepEqual(room.selects,['a']);
 assert.deepEqual(plain(sayNow(c,'t1')),['a','a'],'the words go to the conversation on screen, not to the one the call was on');
 c.s.run('disconnect()');
});
test('A pick the machine could not take, being away a moment, is asked again on the beat',async()=>{
 const room=coreRoom({active:['a','b']});
 const c=await callOnCoreRoom(room,{selected:'fp-mac|b'});
 let away=true;
 c.s.context.fetch=async(path,options)=>{if(away&&options?.method==='POST')throw TypeError('Failed to fetch');return room.fetch(path,options)};
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");await settleSoon();
 assert.equal(c.s.run('targetId()'),'fp-mac|b');
 away=false;await c.s.run('refresh()');
 for(let i=0;i<200&&c.s.run('targetId()')!=='fp-mac|a';i++)await settleSoon();
 assert.equal(c.s.run('targetId()'),'fp-mac|a');
 c.s.run('disconnect()');
});
test('A pick the room refuses leaves the call where it is, says why, and is not asked again and again',async()=>{
 const room=coreRoom({active:['a','b']});
 const c=await callOnCoreRoom(room,{selected:'fp-mac|b'});
 let refused=0;const errors=[];
 c.s.context.window.sidevoiceUI=new Proxy({},{get:(_,name)=>name==='setBootError'?value=>errors.push(value):()=>{}});
 c.s.context.fetch=async(path,options)=>{if(options?.method==='POST'){refused++;return {ok:false,status:429,json:async()=>({detail:{key:'room.input_backlog_full',message:'full'}})}}return room.fetch(path,options)};
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");await settleSoon();
 await c.s.run('refresh()');await settleSoon();await c.s.run('refreshPeople()');await settleSoon();
 assert.equal(refused,1);
 assert.equal(c.s.run('targetId()'),'fp-mac|b');
 assert.equal(c.store['sidevoice.selected'],'fp-mac|b','the call is remembered where it is');
 assert.ok(errors.some(Boolean),'and the person is told');
 c.s.run('disconnect()');
});
test('A pick made while the call is joining is where the call ends, not the conversation the join started for',async()=>{
 const room=coreRoom({active:['a','b']});
 const stored={pairings:[PAIRED]};
 const s=setup({stored});const sockets=socketsOf(s);let ids=0;
 s.context.crypto={randomUUID:()=>'id-'+(++ids)};s.context.window.sidevoiceUI=new Proxy({},{get:()=>()=>{}});
 const store={'sidevoice.selected':'fp-mac|b'};s.context.sessionStorage=storageOf(store);
 withVoice(s,fakeVoice());s.context.fetch=room.fetch;
 s.run("keepScreenAwake=()=>{};roomBinding=null;sessionId=null");
 await s.run('refreshPeople()');
 const joined=s.run('toggleCall')();
 for(let i=0;i<500&&!sockets.length;i++)await settleSoon();
 const socket=sockets[0];socket.readyState=1;socket.onopen();room.hello(JSON.parse(socket.sent[0]).data);
 // The hello went for B; A is picked before the room answers it.
 s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");
 socket.onmessage({data:JSON.stringify({type:'voice-session',data:{session_id:'s1',resume:{token:'tok-a',seconds:60},resumed:false}})});
 await joined;
 for(let i=0;i<200&&s.run('targetId()')!=='fp-mac|a';i++)await settleSoon();
 assert.equal(s.run('targetId()'),'fp-mac|a');
 assert.equal(store['sidevoice.selected'],'fp-mac|a');
 s.run('disconnect()');
});
test('A pick the room refuses takes the screen back to the conversation the call is on, where the words go',async()=>{
 const room=coreRoom({active:['a','b']});
 const c=await callOnCoreRoom(room,{selected:'fp-mac|b'});
 c.s.context.fetch=async(path,options)=>options?.method==='POST'?{ok:false,status:429,json:async()=>({detail:{key:'room.input_backlog_full',message:'full'}})}:room.fetch(path,options);
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");await settleSoon();
 await c.s.run('refresh()');await settleSoon();
 const seen={viewed:c.s.run('SessionState.viewedThread(state)'),target:c.s.run('targetId()'),words:plain(sayNow(c,'refused-a'))};
 c.s.run('disconnect()');
 assert.deepEqual(seen,{viewed:'fp-mac|b',target:'fp-mac|b',words:['b','b']});
});
test('A refusal that comes after the hang-up leaves the pick the next join goes to',async()=>{
 const room=coreRoom({active:['a','b']});
 const c=await callOnCoreRoom(room,{selected:'fp-mac|b'});
 let release;const gate=new Promise(resolve=>{release=resolve});
 c.s.context.fetch=async(path,options)=>{if(options?.method==='POST'){await gate;return {ok:false,status:409,json:async()=>({detail:{key:'room.browser_absent',message:'gone'}})}}return room.fetch(path,options)};
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");await settleSoon();
 c.s.run('disconnect()');
 release();await settleSoon();
 assert.equal(c.store['sidevoice.selected'],'fp-mac|a');
});
test('An answer to an ended call\'s select changes nothing in the next call: its pick, its switching, where it goes',async()=>{
 const room=coreRoom({active:['a','b']});
 const c=await callOnCoreRoom(room,{selected:'fp-mac|b'});
 let oldRelease,newRelease,posts=0;
 const oldGate=new Promise(resolve=>{oldRelease=resolve}),newGate=new Promise(resolve=>{newRelease=resolve});
 c.s.context.fetch=async(path,options)=>{
  if(options?.method==='POST'&&path.includes('/presentation/select')){
   posts++;
   if(posts===1){await oldGate;return {ok:false,status:409,json:async()=>({detail:{key:'room.browser_absent',message:'gone'}})}}
   if(posts===2)await newGate;
  }
  return room.fetch(path,options);
 };
 // S1 asks for A and hangs up before the room answers; B is picked out of the call.
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");await settleSoon();
 c.s.run("disconnect();window.sidevoiceActions.selectParticipant('fp-mac|b')");room.leave('s1');
 // S2 joins on B and A is picked in it; S1's late refusal comes while S2's select is on its way.
 const sockets=socketsOf(c.s),joining=c.s.run('toggleCall()');
 for(let i=0;i<500&&!sockets.length;i++)await settleSoon();
 const socket=sockets[0];socket.readyState=1;socket.onopen();room.hello(JSON.parse(socket.sent[0]).data,'s2');
 socket.onmessage({data:JSON.stringify({type:'voice-session',data:{session_id:'s2',resume:{token:'tok-b',seconds:60},resumed:false}})});
 await joining;await settleSoon();
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");await settleSoon();
 oldRelease();await settleSoon();
 assert.equal(c.s.run('state.switching'),true,'S2\'s select is still on its way');
 assert.equal(c.store['sidevoice.selected'],'fp-mac|a');
 newRelease();
 for(let i=0;i<200&&c.s.run('state.switching');i++)await settleSoon();
 await c.s.run('refresh()');await settleSoon();
 const seen={target:c.s.run('targetId()'),remembered:c.store['sidevoice.selected']};
 c.s.run('disconnect()');
 assert.deepEqual(seen,{target:'fp-mac|a',remembered:'fp-mac|a'});
});
test('A conversation closed is not gone back to by the refresh that follows the close',async()=>{
 const room=coreRoom({active:['a','b']});
 const c=await callOnCoreRoom(room,{selected:'fp-mac|a'});
 c.s.context.fetch=async(path,options)=>{
  // Core's close: the binding goes, the call's focus with it, and A is among the closed conversations.
  if(options?.method==='POST'&&path.includes('/presentation/remove')){
   room.active.delete('a');room.live.delete('a');room.closed.add('a');room.targets.clear();
   return {ok:true,status:200,json:async()=>({status:'closed'})};
  }
  return room.fetch(path,options);
 };
 const before=room.selects.length;
 await c.s.run("window.sidevoiceActions.closeParticipant('fp-mac|a')");await settleSoon();
 await c.s.run('refresh()');await settleSoon();await c.s.run('refreshPeople()');await settleSoon();
 const selects=plain(room.selects.slice(before));
 c.s.run('disconnect()');
 assert.ok(!selects.includes('a'),JSON.stringify(selects));
});
// Core's removal while another device still shows the conversation (rust/control/room/channel.rs `remove_for_device`):
// it is left out of this device's list, stays open for the others, and nothing moves this device's call off it.
function showingElsewhere(room){
 room.hiddenHere=new Set();
 const rows=room.rows,fetch=room.fetch;
 room.rows=()=>rows().filter(row=>!room.hiddenHere.has(row.thread_id));
 room.fetch=async(path,options)=>{
  if(options?.method!=='POST'||!path.includes('/presentation/remove'))return fetch(path,options);
  room.hiddenHere.add(JSON.parse(options.body).thread_id);
  return {ok:true,status:200,json:async()=>({status:'removed',closed:false})};
 };
 return room;
}
const listedRows=c=>plain(c.s.run('roomStore.getState().participants.map(p=>p.threadId)'));
const beats=async(c,n=4)=>{for(let i=0;i<n;i++){c.s.run('pick.leftAt-=LEAVE_EVERY_MS');await c.s.run('refresh()');await settleSoon();await c.s.run('refreshPeople()');await settleSoon()}};
test('Removing the conversation the call is on, while another device still shows it, takes the call off it for good',async()=>{
 const room=showingElsewhere(coreRoom({active:['a','b']}));
 const c=await callOnCoreRoom(room,{selected:'fp-mac|a'});
 const before=room.selects.length;
 await c.s.run("window.sidevoiceActions.closeParticipant('fp-mac|a')");await settleSoon();
 await beats(c);
 const seen={rows:listedRows(c),target:c.s.run('targetId()'),core:room.targets.get('s1')?.thread_id,selects:plain(room.selects.slice(before)),
  remembered:c.store['sidevoice.selected'],removals:c.s.run('readRemovals().length')};
 c.s.run('disconnect()');
 assert.deepEqual(seen.rows,['fp-mac|b'],JSON.stringify(seen));
 assert.notEqual(seen.target,'fp-mac|a',JSON.stringify(seen));
 assert.notEqual(seen.core,'a','the room\'s call left it too');
 assert.ok(!seen.selects.includes('a'),'and was never put back on it: '+JSON.stringify(seen.selects));
 assert.notEqual(seen.remembered,'fp-mac|a','nor is it the pick to go back to');
 assert.equal(seen.removals,0,'the machine took the removal');
});
test('A conversation removed here stays off this device past its removal settling, until the machine lists it again',async()=>{
 const room=showingElsewhere(coreRoom({active:['a']}));
 const c=await callOnCoreRoom(room,{selected:'fp-mac|a'});
 await c.s.run("window.sidevoiceActions.closeParticipant('fp-mac|a')");await settleSoon();
 await beats(c);
 const removed={rows:listedRows(c),target:c.s.run('targetId()'),core:room.targets.get('s1')?.thread_id,remembered:c.store['sidevoice.selected'],removals:c.s.run('readRemovals().length')};
 // Its agent connects anew: core undoes the removals, and the conversation is this device's again.
 room.hiddenHere.delete('a');
 await beats(c);
 const revived=listedRows(c);
 c.s.run('disconnect()');
 assert.deepEqual(removed,{rows:[],target:null,core:undefined,remembered:undefined,removals:0},JSON.stringify(removed));
 assert.deepEqual(revived,['fp-mac|a']);
});
// A tab loading on this device's storage (`saved`) with its own session storage (`tab`), whose call takes back session `sid`
// with the ticket that storage holds, wherever the room's focus for that session still is.
async function resumeTab(room,saved,tab,sid){
 const s=setup({stored:{pairings:[PAIRED]},siteData:saved,session:tab}),sockets=socketsOf(s);let ids=0;
 s.context.crypto={randomUUID:()=>sid+'-id-'+(++ids)};s.context.window.sidevoiceUI=new Proxy({},{get:()=>()=>{}});
 withVoice(s,fakeVoice());s.context.fetch=room.fetch;
 s.run("keepScreenAwake=()=>{};roomBinding=null;sessionId=null");
 const joined=s.run('toggleCall')();
 for(let i=0;i<500&&!sockets.length;i++)await settleSoon();
 const socket=sockets[0];socket.readyState=1;socket.onopen();
 const hello=JSON.parse(socket.sent[0]).data;room.hello(hello,sid);
 socket.onmessage({data:JSON.stringify({type:'voice-session',data:{session_id:sid,resume:{token:sid+'-next',seconds:60},resumed:true}})});
 await joined;await settleSoon();
 const c={s,store:tab};await beats(c);
 const seen={resumed:hello.resume?.session_id,rows:listedRows(c),target:s.run('targetId()'),core:room.targets.get(sid)?.thread_id};
 s.run('disconnect()');
 return seen;
}
test('A reload that takes the call back while the room is still on a conversation removed here leaves it, and does not go back to it',async()=>{
 const room=showingElsewhere(coreRoom({active:['a','b']}));
 const fetch=room.fetch;let parked=true;
 // The first page's leave never lands: the page goes away before it does.
 room.fetch=async(path,options)=>options?.method==='POST'&&path.includes('/presentation/leave')&&parked?new Promise(()=>{}):fetch(path,options);
 const c=await callOnCoreRoom(room,{selected:'fp-mac|a'});
 await c.s.run("window.sidevoiceActions.closeParticipant('fp-mac|a')");await settleSoon();
 await beats(c,2);
 assert.equal(c.s.run('readRemovals().length'),0,'the removal is settled');
 assert.equal(room.targets.get('s1')?.thread_id,'a','and the room\'s call is still on it');
 c.socket.close=function(){this.readyState=3};c.s.handlers.beforeunload();
 // The same tab loads again: nothing in memory, the removal settled, and the ticket takes the call back as it was.
 parked=false;
 const seen=await resumeTab(room,c.s.saved,c.store,'s1');
 assert.equal(seen.resumed,'s1',JSON.stringify(seen));
 assert.ok(!seen.rows.includes('fp-mac|a'),JSON.stringify(seen));
 assert.notEqual(seen.target,'fp-mac|a',JSON.stringify(seen));
 assert.notEqual(seen.core,'a','the room\'s call left it: '+JSON.stringify(seen));
 assert.notEqual(c.store['sidevoice.selected'],'fp-mac|a');
});
test('A tab that reloads after another tab removed and settled a conversation leaves it, its call taken back still on it',async()=>{
 const room=showingElsewhere(coreRoom({active:['a','b']}));
 const a=await callOnCoreRoom(room,{selected:'fp-mac|b'});
 // Tab B's call is on A in the room, parked by a reload; B never heard of the removal (no storage event reached it).
 room.sessions.add('s2');room.targets.set('s2',{thread_id:'a',binding_id:'focus-b'});
 const tabB={'sidevoice.selected':'fp-mac|a','sidevoice.resume':JSON.stringify({session_id:'s2',token:'tok-s2',last_seq:0,node:'fp-mac'})};
 await a.s.run("window.sidevoiceActions.closeParticipant('fp-mac|a')");await settleSoon();
 await beats(a,2);
 assert.equal(a.s.run('readRemovals().length'),0,'tab A settled the removal: the shared row is gone');
 a.s.run('disconnect()');
 const seen=await resumeTab(room,a.s.saved,tabB,'s2');
 assert.equal(seen.resumed,'s2',JSON.stringify(seen));
 assert.ok(!seen.rows.includes('fp-mac|a'),JSON.stringify(seen));
 assert.notEqual(seen.target,'fp-mac|a',JSON.stringify(seen));
 assert.notEqual(seen.core,'a','the room\'s call left it: '+JSON.stringify(seen));
});
test('Two live tabs: a conversation one removes and settles takes the other\'s call off it, with its storage event or without',async()=>{
 for(const event of [true,false]){
  const room=showingElsewhere(coreRoom({active:['a','b']}));
  const a=await callOnCoreRoom(room,{selected:'fp-mac|b'});
  const b=await callOnCoreRoom(room,{selected:'fp-mac|a',saved:a.s.saved,sid:'s2'});
  assert.equal(room.targets.get('s2')?.thread_id,'a');
  await a.s.run("window.sidevoiceActions.closeParticipant('fp-mac|a')");await settleSoon();
  await beats(a,2);
  assert.equal(a.s.run('readRemovals().length'),0,'tab A settled it: the shared row is gone');
  if(event){
   b.s.handlers.storage({key:'sidevoice.removed-here.v1'});
   assert.equal(b.s.run("links.get('fp-mac').closed.has('a')"),true,'the event closes it at once');
   b.s.run('pick.leftAt-=LEAVE_EVERY_MS');await b.s.run('refresh()');await settleSoon();await settleSoon();
  }else await beats(b);
  const seen={event,rows:listedRows(b),target:b.s.run('targetId()'),core:room.targets.get('s2')?.thread_id};
  a.s.run('disconnect()');b.s.run('disconnect()');
  assert.notEqual(seen.core,'a',JSON.stringify(seen));
  assert.notEqual(seen.target,'fp-mac|a',JSON.stringify(seen));
  assert.ok(!seen.rows.includes('fp-mac|a'),JSON.stringify(seen));
 }
});
test('A removal is not let go of while what keeps it closed afterwards cannot be stored',async()=>{
 const c=await callOnCoreRoom(showingElsewhere(coreRoom({active:['a','b']})),{selected:'fp-mac|b'});
 const store=c.s.context.localStorage,setItem=store.setItem;let blocked=true;
 store.setItem=(key,value)=>{if(blocked&&key==='sidevoice.removed-here.v1')throw new Error('QuotaExceededError');return setItem.call(store,key,value)};
 await c.s.run("window.sidevoiceActions.closeParticipant('fp-mac|a')");await settleSoon();
 await beats(c,2);
 assert.equal(c.s.run('readRemovals().length'),1,'its row stays: it is what protects it');
 assert.ok(!listedRows(c).includes('fp-mac|a'));
 blocked=false;await beats(c,2);
 assert.equal(c.s.run('readRemovals().length'),0,'let go of once the rest is stored');
 assert.ok('a' in JSON.parse(c.s.saved['sidevoice.removed-here.v1'])['fp-mac']);
 c.s.run('disconnect()');
});
test('An answer asked before a conversation was removed again does not let go of that removal',async()=>{
 const room=showingElsewhere(coreRoom({active:['b']}));
 const c=await callOnCoreRoom(room,{selected:'fp-mac|b'});const {s}=c;
 const kept=()=>Object.keys(JSON.parse(s.saved['sidevoice.removed-here.v1']||'{}')['fp-mac']||{});
 const listing={ok:true,status:200,json:async()=>({participants:[{thread_id:'x',title:'X',available:true}],closed_threads:[]})};
 let release;s.context.fetch=async(path,options)=>path.includes('/participants')?new Promise(resolve=>{release=()=>resolve(listing)}):room.fetch(path,options);
 const asking=s.run("refreshPeople('fp-mac')");await settleSoon();
 // Another tab of this device removes X while that answer is on its way.
 await s.run("changeRemovedHere('fp-mac',['x'],[])");
 release();await asking;await settleSoon();
 assert.ok(kept().includes('x'),'asked before the removal: it says nothing of it');
 assert.ok(!listedRows(c).includes('fp-mac|x'));
 s.context.fetch=async(path,options)=>path.includes('/participants')?listing:room.fetch(path,options);
 await s.run("refreshPeople('fp-mac')");await settleSoon();
 assert.ok(!kept().includes('x'),'asked after, and listing it for this device: it is back');
 s.run('disconnect()');
});
test('What this device keeps closed for itself is shared, bounded, and lets go of a conversation its machine closed for everyone',async()=>{
 const c=await callOnCoreRoom(showingElsewhere(coreRoom({active:['b']})),{selected:'fp-mac|b'});const {s}=c;
 const kept=()=>Object.keys(JSON.parse(s.saved['sidevoice.removed-here.v1']||'{}')['fp-mac']||{});
 await s.run("changeRemovedHere('fp-mac',Array.from({length:MAX_REMOVED_HERE+10},(_,i)=>'old'+i),[])");
 assert.equal(kept().length,s.run('MAX_REMOVED_HERE'));
 assert.equal(kept()[0],'old10','the newest are kept');
 // Another tab's change is taken at once.
 s.handlers.storage({key:'sidevoice.removed-here.v1'});
 assert.equal(s.run("linkOf('fp-mac').closed.has('old40')"),true);
 assert.equal(s.run("linkOf('fp-mac').removed.size"),s.run('MAX_REMOVED_HERE'));
 await settleSoon();
 s.context.fetch=async()=>({ok:true,status:200,json:async()=>({participants:[{thread_id:'old30',title:'Back',available:true}],closed_threads:['old20']})});
 await s.run("refreshPeople('fp-mac')");await settleSoon();
 assert.ok(!kept().includes('old20'),'closed for every device: nothing to keep');
 assert.ok(!kept().includes('old30'),'listed for this device again: nothing to keep');
 assert.equal(kept().length,s.run('MAX_REMOVED_HERE')-2);
 assert.equal(s.run("linkOf('fp-mac').closed.has('old20')"),true,'and still closed, as the machine says');
 s.run('disconnect()');
});
test('A pick the room said yes to is not asked for again on every beat when its binding does not follow',async()=>{
 const room=coreRoom({active:['a','b']});
 const c=await callOnCoreRoom(room,{selected:'fp-mac|b'});
 // A room that answers the select but whose binding stays where it was (the e2e harness's, an older core's).
 c.s.context.fetch=async(path,options)=>{if(options?.method==='POST'&&path.includes('/presentation/select')){room.selects.push(JSON.parse(options.body).thread_id);return {ok:true,status:200,json:async()=>({})}}return room.fetch(path,options)};
 const before=room.selects.length;
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");await settleSoon();
 for(let i=0;i<4;i++){await c.s.run('refresh()');await settleSoon();await c.s.run('refreshPeople()');await settleSoon()}
 assert.deepEqual(plain(room.selects.slice(before)),['a'],'asked once');
 // A new pick asks again.
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");await settleSoon();
 c.s.run('disconnect()');
});

test('A new session installed while a select is on its way frees the call to be moved: picks work again',async()=>{
 const room=coreRoom({active:['a','b']});
 const c=await callOnCoreRoom(room,{selected:'fp-mac|b'});
 let release;const gate=new Promise(resolve=>{release=resolve});let first=true;
 c.s.context.fetch=async(path,options)=>{
  if(first&&options?.method==='POST'&&path.includes('/presentation/select')){first=false;await gate}
  return room.fetch(path,options);
 };
 c.s.run("RECONNECT_DELAYS_MS.splice(0,RECONNECT_DELAYS_MS.length,1);window.sidevoiceActions.selectParticipant('fp-mac|a')");await settleSoon();
 // Core restarts: the old session and A's agent binding are lost. B re-registers first.
 room.leave('s1');room.active.delete('a');room.live.delete('a');
 const sockets=socketsOf(c.s);
 const rejoining=c.s.run('lostConnection({code:1006},connectEpoch)');
 for(let i=0;i<500&&!sockets.length;i++)await settleSoon();
 const socket=sockets[0];socket.readyState=1;socket.onopen();room.hello(JSON.parse(socket.sent[0]).data,'s2');
 socket.onmessage({data:JSON.stringify({type:'voice-session',data:{session_id:'s2',resume:{token:'tok-b',seconds:60},resumed:false}})});
 await rejoining;await settleSoon();release();await settleSoon();
 for(let i=0;i<3;i++){await c.s.run('refresh()');await c.s.run('refreshPeople()');await settleSoon()}
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|b')");await settleSoon();
 const actual={switching:c.s.run('state.switching'),target:c.s.run('targetId()'),selects:[...room.selects]};
 c.s.run('disconnect()');
 assert.equal(actual.switching,false,JSON.stringify(actual));
 assert.equal(actual.target,'fp-mac|b',JSON.stringify(actual));
});
test('A conversation closed while a select of it is on its way is not where the call ends',async()=>{
 const room=coreRoom({active:['a','b']});
 const c=await callOnCoreRoom(room,{selected:'fp-mac|b'});
 let release;const gate=new Promise(resolve=>{release=resolve});
 c.s.context.fetch=async(path,options)=>{
  if(options?.method==='POST'&&path.includes('/presentation/select'))await gate;
  if(options?.method==='POST'&&path.includes('/presentation/remove')){
   room.active.delete('a');room.live.delete('a');room.closed.add('a');
   for(const [session,target]of room.targets)if(target?.thread_id==='a')room.targets.delete(session);
   return {ok:true,status:200,json:async()=>({status:'closed'})};
  }
  return room.fetch(path,options);
 };
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");await settleSoon();
 await c.s.run("window.sidevoiceActions.closeParticipant('fp-mac|a')");
 release();await settleSoon();
 for(let i=0;i<3;i++){await c.s.run('refresh()');await c.s.run('refreshPeople()');await settleSoon()}
 const actual={target:c.s.run('targetId()'),remembered:c.store['sidevoice.selected'],closed:c.s.run("links.get('fp-mac').closed.has('a')")};
 c.s.run('disconnect()');
 assert.notEqual(actual.target,'fp-mac|a',JSON.stringify(actual));
});
test('A pick the room took, whose confirmation was lost once, is not replaced by the first conversation that listens',async()=>{
 const room=coreRoom({active:['b']});
 const original=room.fetch;
 let selected=false,failed=false;
 room.fetch=async(path,options)=>{
  if(options?.method==='POST'&&path.includes('/presentation/select')){
   selected=true;return original(path,options);
  }
  // Only the immediate confirmation of the accepted select is lost; participants and all subsequent requests work.
  if(selected&&!failed&&new URL(path,'http://room').pathname==='/api/presentation'){
   failed=true;throw TypeError('Failed to fetch');
  }
  return original(path,options);
 };
 const c=await callOnCoreRoom(room,{selected:'fp-mac|a'});
 for(let i=0;i<3;i++){await c.s.run('refreshPeople()');await c.s.run('refresh()');await settleSoon()}
 const actual={target:c.s.run('targetId()'),remembered:c.store['sidevoice.selected'],selects:[...room.selects],core:room.targets.get('s1')?.thread_id,failed};
 c.s.run('disconnect()');
 assert.equal(actual.target,'fp-mac|a',JSON.stringify(actual));
});
test('Only a conversations\' answer asked after the call\'s binding went may say it was not closed',async()=>{
 const room=coreRoom({active:['a','b']});
 const c=await callOnCoreRoom(room,{selected:'fp-mac|a'});
 let release;const gate=new Promise(resolve=>{release=resolve});let first=true;
 c.s.context.fetch=async(path,options)=>{
  if(first&&path.includes('/participants')){
   first=false;const snapshot=await(await room.fetch(path,options)).json();
   await gate;return {ok:true,status:200,json:async()=>snapshot};
  }
  return room.fetch(path,options);
 };
 const stale=c.s.run('refreshPeople()');await settleSoon();
 // Another device closes A after this request took its snapshot.
 room.active.delete('a');room.live.delete('a');room.closed.add('a');room.targets.clear();
 await c.s.run('refresh()');
 assert.notEqual(c.s.run("links.get('fp-mac').goneAt"),null);
 release();await stale;await settleSoon();
 await c.s.run('refreshPeople()');await settleSoon();
 const actual={target:c.s.run('targetId()'),closed:c.s.run("links.get('fp-mac').closed.has('a')"),selects:[...room.selects]};
 c.s.run('disconnect()');
 assert.notEqual(actual.target,'fp-mac|a',JSON.stringify(actual));
});

test('A leave of a closed conversation\'s late focus that lands after the person picked it again is followed by asking for it again',async()=>{
 const room=coreRoom({active:['a','b']});
 const c=await callOnCoreRoom(room,{selected:'fp-mac|b'});
 let selectRelease,leaveRelease,first=true,leaveStarted=false;
 const selectGate=new Promise(resolve=>{selectRelease=resolve}),leaveGate=new Promise(resolve=>{leaveRelease=resolve});
 c.s.context.fetch=async(path,options)=>{
  if(options?.method==='POST'&&path.includes('/presentation/select')&&first){first=false;await selectGate}
  if(options?.method==='POST'&&path.includes('/presentation/leave')){leaveStarted=true;await leaveGate}
  if(options?.method==='POST'&&path.includes('/presentation/remove')){
   room.active.delete('a');room.live.delete('a');room.closed.add('a');
   for(const [sid,target]of room.targets)if(target?.thread_id==='a')room.targets.delete(sid);
   return {ok:true,status:200,json:async()=>({status:'closed'})};
  }
  return room.fetch(path,options);
 };
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");await settleSoon();
 await c.s.run("window.sidevoiceActions.closeParticipant('fp-mac|a')");
 selectRelease();for(let i=0;i<200&&!leaveStarted&&c.s.run('targetId()')==='fp-mac|a';i++)await settleSoon();
 // The call leaves A's late focus, by a leave or by selecting the open conversation it falls back to.
 // A fresh agent registration reopens A; the user explicitly picks the reopened conversation.
 room.closed.delete('a');room.active.add('a');room.live.add('a');
 await c.s.run('refreshPeople()');
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");await settleSoon();
 assert.equal(c.s.run('targetId()'),'fp-mac|a');
 const repickedBinding=room.targets.get('s1').binding_id;
 leaveRelease();await settleSoon();
 for(let i=0;i<4;i++){await c.s.run('refresh()');await c.s.run('refreshPeople()');await settleSoon()}
 const actual={target:c.s.run('targetId()'),remembered:c.store['sidevoice.selected'],repickedBinding,core:room.targets.get('s1')??null,selects:[...room.selects]};
 c.s.run('disconnect()');
 assert.equal(actual.target,'fp-mac|a',JSON.stringify(actual));
});
test('A late select of a closed conversation leaves the call on the newer pick',async()=>{
 const room=coreRoom({active:['a','b','c']});
 const c=await callOnCoreRoom(room,{selected:'fp-mac|b'});
 let release,first=true;const gate=new Promise(resolve=>{release=resolve});
 c.s.context.fetch=async(path,options)=>{
  if(options?.method==='POST'&&path.includes('/presentation/select')&&first){first=false;await gate}
  if(options?.method==='POST'&&path.includes('/presentation/remove')){
   room.active.delete('a');room.live.delete('a');room.closed.add('a');
   for(const [sid,target]of room.targets)if(target?.thread_id==='a')room.targets.delete(sid);
   return {ok:true,status:200,json:async()=>({status:'closed'})};
  }
  return room.fetch(path,options);
 };
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");await settleSoon();
 await c.s.run("window.sidevoiceActions.closeParticipant('fp-mac|a')");
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|c')");await settleSoon();
 assert.equal(c.s.run('targetId()'),'fp-mac|c');
 release();await settleSoon();
 for(let i=0;i<4;i++){await c.s.run('refresh()');await c.s.run('refreshPeople()');await settleSoon()}
 const actual={target:c.s.run('targetId()'),remembered:c.store['sidevoice.selected'],core:room.targets.get('s1')??null,selects:[...room.selects]};
 c.s.run('disconnect()');
 assert.equal(actual.target,'fp-mac|c',JSON.stringify(actual));
});
test('A conversation closed on another device lets go of a select of it on its way here',async()=>{
 const room=coreRoom({active:['a','b']});
 const c=await callOnCoreRoom(room,{selected:'fp-mac|b'});
 let release;const gate=new Promise(resolve=>{release=resolve});
 c.s.context.fetch=async(path,options)=>{
  if(options?.method==='POST'&&path.includes('/presentation/select'))await gate;
  return room.fetch(path,options);
 };
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");await settleSoon();
 // Another device closes A; this device receives the authoritative closure list before its select completes.
 room.active.delete('a');room.live.delete('a');room.closed.add('a');
 for(const [sid,target]of room.targets)if(target?.thread_id==='a')room.targets.delete(sid);
 await c.s.run('refreshPeople()');
 release();await settleSoon();
 for(let i=0;i<3;i++){await c.s.run('refresh()');await c.s.run('refreshPeople()');await settleSoon()}
 const actual={target:c.s.run('targetId()'),remembered:c.store['sidevoice.selected'],closed:c.s.run("links.get('fp-mac').closed.has('a')")};
 c.s.run('disconnect()');
 assert.notEqual(actual.target,'fp-mac|a',JSON.stringify(actual));
});
test('An older conversations\' answer saying an agent came back keeps the newer pick',async()=>{
 const room=coreRoom({active:['a','b','c'],live:['b','c']});
 const c=await callOnCoreRoom(room,{selected:'fp-mac|c'});
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");await settleSoon();
 room.live.add('a');
 let release,first=true;const gate=new Promise(resolve=>{release=resolve});
 c.s.context.fetch=async(path,options)=>{
  if(first&&path.includes('/participants')){
   first=false;const snapshot=await(await room.fetch(path,options)).json();
   await gate;return {ok:true,status:200,json:async()=>snapshot};
  }
  return room.fetch(path,options);
 };
 const pending=c.s.run('refreshPeople()');await settleSoon();
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|b')");await settleSoon();
 release();await pending;await settleSoon();
 for(let i=0;i<3;i++){await c.s.run('refresh()');await c.s.run('refreshPeople()');await settleSoon()}
 const actual={target:c.s.run('targetId()'),remembered:c.store['sidevoice.selected'],selects:[...room.selects]};
 c.s.run('disconnect()');
 assert.deepEqual(actual,{target:'fp-mac|b',remembered:'fp-mac|b',selects:['a','b']});
});

test('A leave of a closed focus that fails once is tried again: the call never stays on a closed conversation',async()=>{
 const room=coreRoom({active:['a','b']});
 const c=await callOnCoreRoom(room,{selected:'fp-mac|b'});
 let release,leaves=0;const gate=new Promise(resolve=>{release=resolve});
 c.s.context.fetch=async(path,options)=>{
  if(options?.method==='POST'&&path.includes('/presentation/select'))await gate;
  if(options?.method==='POST'&&path.includes('/presentation/leave')&&++leaves===1)throw TypeError('Failed to fetch');
  return room.fetch(path,options);
 };
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");await settleSoon();
 // Another device closes A; its inventory reaches this client before the old select is processed.
 room.active.delete('a');room.live.delete('a');room.closed.add('a');
 for(const [sid,target]of room.targets)if(target?.thread_id==='a')room.targets.delete(sid);
 await c.s.run('refreshPeople()');
 release();await settleSoon();
 // Each round is a call beat later: a failed leave is tried again once a beat.
 for(let i=0;i<5;i++){c.s.run('pick.leftAt-=LEAVE_EVERY_MS');await c.s.run('refresh()');await c.s.run('refreshPeople()');await settleSoon()}
 const actual={target:c.s.run('targetId()'),remembered:c.store['sidevoice.selected'],closed:c.s.run("links.get('fp-mac').closed.has('a')"),leaves};
 c.s.run('disconnect()');
 assert.notEqual(actual.target,'fp-mac|a',JSON.stringify(actual));
});
test('A refused pick falls back to an open conversation, never to the closed focus an older select left',async()=>{
 // B is a remembered offline card, without an epoch context in this core. At capacity, core can refuse B while
 // still accepting A and C, whose existing epoch contexts were allocated by their registrations.
 const room=coreRoom({active:['a','c']});
 const c=await callOnCoreRoom(room,{selected:'fp-mac|c',cards:[{node:'fp-mac',thread_id:'b',title:'B'}]});
 let oldRelease,newRelease,leaves=0;
 const oldGate=new Promise(resolve=>{oldRelease=resolve}),newGate=new Promise(resolve=>{newRelease=resolve});
 c.s.context.fetch=async(path,options)=>{
  if(options?.method==='POST'&&path.includes('/presentation/select')){
   const thread=JSON.parse(options.body).thread_id;
   if(thread==='a')await oldGate;
   if(thread==='b'){await newGate;return {ok:false,status:429,json:async()=>({detail:{key:'room.input_backlog_full',message:'full'}})}}
  }
  if(options?.method==='POST'&&path.includes('/presentation/leave'))leaves++;
  if(options?.method==='POST'&&path.includes('/presentation/remove')){
   room.active.delete('a');room.live.delete('a');room.closed.add('a');
   for(const [sid,target]of room.targets)if(target?.thread_id==='a')room.targets.delete(sid);
   return {ok:true,status:200,json:async()=>({status:'closed'})};
  }
  return room.fetch(path,options);
 };
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");await settleSoon();
 await c.s.run("window.sidevoiceActions.closeParticipant('fp-mac|a')");
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|b')");await settleSoon();
 oldRelease();await settleSoon();
 assert.equal(c.s.run('targetId()'),'fp-mac|a');
 newRelease();await settleSoon();
 for(let i=0;i<5;i++){await c.s.run('refresh()');await c.s.run('refreshPeople()');await settleSoon()}
 const actual={target:c.s.run('targetId()'),remembered:c.store['sidevoice.selected'],closed:c.s.run("links.get('fp-mac').closed.has('a')"),leaves};
 c.s.run('disconnect()');
 assert.notEqual(actual.target,'fp-mac|a',JSON.stringify(actual));
});

test('A leave that fails is not tried again at once, before the call beat',async()=>{
 const room=coreRoom({active:['a','b','c']});
 const c=await callOnCoreRoom(room,{selected:'fp-mac|b'});
 let oldRelease,firstLeaveRelease,lastLeaveRelease,first=true,leaves=0,presentations=0;
 const oldGate=new Promise(r=>{oldRelease=r}),firstLeaveGate=new Promise(r=>{firstLeaveRelease=r}),lastLeaveGate=new Promise(r=>{lastLeaveRelease=r});
 c.s.context.fetch=async(path,options)=>{
  if(options?.method==='POST'&&path.includes('/presentation/select')&&first){first=false;await oldGate}
  if(options?.method==='POST'&&path.includes('/presentation/leave')){
   ++leaves;
   if(leaves===1)await firstLeaveGate;
   if(leaves>=25){await lastLeaveGate;return room.fetch(path,options)}
   throw TypeError('Failed to fetch');
  }
  if(!options?.method&&path.includes('/api/presentation')&&!path.includes('/participants')&&!path.includes('/history'))presentations++;
  return room.fetch(path,options);
 };
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");await settleSoon();
 room.active.delete('a');room.live.delete('a');room.closed.add('a');
 await c.s.run('refreshPeople()');oldRelease();
 for(let i=0;i<100&&!leaves;i++)await settleSoon();
 assert.equal(leaves,1);
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|c')");
 const started=Date.now();firstLeaveRelease();
 for(let i=0;i<100&&leaves<25;i++)await settleSoon();
 const actual={leaves,presentations,elapsedMs:Date.now()-started,selects:[...room.selects],target:c.s.run('targetId()'),remembered:c.store['sidevoice.selected'],switching:c.s.run('state.switching')};
 c.s.run('disconnect()');lastLeaveRelease();await settleSoon();
 assert.equal(actual.leaves,1,'No call beat has fired: '+JSON.stringify(actual));
});
test('Reopening and picking again a conversation whose leave is on its way ends on it, with one leave',async()=>{
 const room=coreRoom({active:['a','b']});
 const c=await callOnCoreRoom(room,{selected:'fp-mac|b'});
 let oldRelease,leaveRelease,first=true,leaves=0;
 const oldGate=new Promise(r=>{oldRelease=r}),leaveGate=new Promise(r=>{leaveRelease=r});
 c.s.context.fetch=async(path,options)=>{
  if(options?.method==='POST'&&path.includes('/presentation/select')&&first){first=false;await oldGate}
  if(options?.method==='POST'&&path.includes('/presentation/leave')){leaves++;await leaveGate}
  return room.fetch(path,options);
 };
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");await settleSoon();
 room.active.delete('a');room.live.delete('a');room.closed.add('a');
 await c.s.run('refreshPeople()');oldRelease();
 for(let i=0;i<100&&!leaves;i++)await settleSoon();
 assert.equal(leaves,1);
 room.closed.delete('a');room.active.add('a');room.live.add('a');
 await c.s.run('refreshPeople()');c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|a')");
 leaveRelease();await settleSoon();
 for(let i=0;i<5;i++){await c.s.run('refreshPeople()');await c.s.run('refresh()');await settleSoon()}
 const actual={target:c.s.run('targetId()'),remembered:c.store['sidevoice.selected'],switching:c.s.run('state.switching'),leaves,selects:[...room.selects]};
 c.s.run('disconnect()');
 assert.equal(actual.target,'fp-mac|a',JSON.stringify(actual));
 assert.equal(actual.switching,false);
 assert.equal(actual.leaves,1,JSON.stringify(actual));
});

test('A leave that keeps failing is tried at most once a call beat, and a newer open pick still goes through',async()=>{
 const room=coreRoom({active:['a','b','c']});
 const c=await callOnCoreRoom(room,{selected:'fp-mac|a'});
 let leaves=0;
 c.s.context.fetch=async(path,options)=>{
  if(options?.method==='POST'&&path.includes('/presentation/leave')){leaves++;throw TypeError('Failed to fetch')}
  return room.fetch(path,options);
 };
 // A closed on another device while the room still holds the call's focus on it.
 room.active.delete('a');room.live.delete('a');room.closed.add('a');
 await c.s.run('refreshPeople()');await settleSoon();
 for(let i=0;i<6;i++){await c.s.run('refresh()');await settleSoon()}
 assert.equal(leaves,1,'one attempt within one beat, however many refreshes');
 assert.equal(c.s.run('targetId()'),'fp-mac|a');
 // A beat later it is tried again, once.
 c.s.run('pick.leftAt-=LEAVE_EVERY_MS');
 await c.s.run('refresh()');await settleSoon();await c.s.run('refresh()');await settleSoon();
 assert.equal(leaves,2);
 // The person picks C: selecting it is what moves the call off A, failing leave or not.
 c.s.run("window.sidevoiceActions.selectParticipant('fp-mac|c')");
 for(let i=0;i<200&&c.s.run('targetId()')!=='fp-mac|c';i++){await settleSoon();if(i%20===19)await c.s.run('refresh()')}
 assert.equal(c.s.run('targetId()'),'fp-mac|c');
 assert.equal(c.store['sidevoice.selected'],'fp-mac|c');
 assert.ok(room.selects.includes('c'));
 c.s.run('disconnect()');
});
// web#362: a conversation of an away machine is asked about with that machine's name, never "No machine available".
// What the room shows as its top line, as the page sets it.
function bannerOf(s){const seen=[];s.context.window.sidevoiceUI={...s.context.window.sidevoiceUI,setBootError:value=>seen.push(value)};return {now:()=>JSON.stringify(seen.at(-1)??null),all:()=>JSON.stringify(seen)}}
const awayPc="{const link=linkOf('fp-pc');link.base=null;link.reach='away';link.via='';publishLinks()}";
test('Removing a conversation of an away machine hides it at once, keeps the removal, and cancels its queued texts (web#375)',async()=>{
 const c=await callWithTwoMachines();const {s}=c,fetched=[];
 const room=s.context.fetch;s.context.fetch=async(path,options)=>{fetched.push(String(path));return room(path,options)};
 s.run(awayPc);s.run("viewedThread='fp-mac|a'");
 s.run("keepMessage('text','text',{thread:'p',text:'hello'});state.callNode='fp-pc'");s.run("state.callNode='fp-mac'");
 const queued=s.run("queuedTexts().length");
 await s.run("window.sidevoiceActions.closeParticipant('fp-pc|p')");await settleSoon();
 assert.ok(!fetched.some(path=>path.includes('/presentation/remove')),'nothing asked of an away machine');
 assert.ok(!plain(s.run('roomStore.getState().participants.map(p=>p.threadId)')).includes('fp-pc|p'),'the row leaves');
 assert.deepEqual(plain(s.run('readRemovals()')).map(({node,thread_id})=>({node,thread_id})),[{node:'fp-pc',thread_id:'p'}],'the removal is kept');
 assert.ok(s.saved['sidevoice.pending-removals.v1'].includes('"p"'),'in storage');
 assert.ok(s.run('queuedTexts().length')<=queued,'its queued texts are not sent later');
 assert.ok(s.run('state.ws'),'the call on the Mac goes on');
 s.run('disconnect()');
});
test('A pending removal is sent when its machine answers again, retried with backoff on a healthy link, and dropped once taken (web#375)',async()=>{
 const c=await callWithTwoMachines();const {s}=c,sent=[];let answer=503;
 s.run(awayPc);
 await s.run("window.sidevoiceActions.closeParticipant('fp-pc|p')");
 const room=s.context.fetch;
 s.context.fetch=async(path,options)=>{if(String(path).includes('/presentation/remove')){sent.push(options.body);return {ok:answer===200,status:answer,json:async()=>({detail:'x'})}}return room(path,options)};
 s.run("{const link=linkOf('fp-pc');link.base='https://pc.example';link.reach='ok';link.via='node'}");
 await s.run("flushRemovals('fp-pc')");
 assert.equal(sent.length,1,'a retryable failure keeps it');
 assert.equal(s.run('readRemovals().length'),1);
 await s.run("flushRemovals('fp-pc')");
 assert.equal(sent.length,1,'and waits out its backoff');
 s.run("removalBackoff.clear()");answer=200;
 await s.run("flushRemovals('fp-pc')");
 assert.equal(sent.length,2);
 assert.equal(s.run('readRemovals()[0].taken'),true,'taken: not sent again, kept until an answer settles it');
 await s.run("refreshPeople('fp-pc')");
 assert.equal(s.run('readRemovals().length'),0,'an answer asked after it lets it go');
 s.run('disconnect()');
});
test('A removal is refused, and the row stays, when it cannot be kept: a full store never evicts an older one (web#375)',async()=>{
 const c=await callWithTwoMachines();const {s}=c,bn=bannerOf(s);
 s.run(awayPc);
 s.saved['sidevoice.pending-removals.v1']=JSON.stringify(Array.from({length:256},(_,i)=>({node:'fp-pc',thread_id:'old'+i})));
 await s.run("window.sidevoiceActions.closeParticipant('fp-pc|p')");
 assert.equal(s.run('readRemovals().length'),256);
 assert.ok(!s.run('readRemovals()').some(row=>row.thread_id==='p'));
 assert.ok(plain(s.run('roomStore.getState().participants.map(p=>p.threadId)')).includes('fp-pc|p'),'the row stays');
 assert.match(bn.now(),/removals are waiting/);
 s.run('disconnect()');
});
test('Removing is local first even when the machine is on: hidden and kept before the send answers, and the send has a timeout (web#375)',async()=>{
 const c=await callWithTwoMachines();const {s}=c;let signal=null;
 const room=s.context.fetch;
 s.context.fetch=(path,options)=>String(path).includes('/presentation/remove')?(signal=options.signal,new Promise(()=>{})):room(path,options);
 s.run("{const link=linkOf('fp-pc');link.base='https://pc.example';link.reach='ok';link.via='node'}");
 s.run("keepMessage('text','text',{thread:'p',text:'hello'});state.callNode;queuedTexts()[0].node='fp-pc'");
 void s.run("window.sidevoiceActions.closeParticipant('fp-pc|p')");await settleSoon();
 assert.ok(signal&&typeof signal.aborted==='boolean','the send can be abandoned');
 assert.ok(!plain(s.run('roomStore.getState().participants.map(p=>p.threadId)')).includes('fp-pc|p'),'hidden before the machine answered');
 assert.equal(s.run('readRemovals().length'),1,'kept before it too');
 assert.equal(s.run('queuedTexts().length'),0,'its queued texts are cancelled');
 s.run('disconnect()');
});
test('A removal made in another tab is applied here: its queued text is cancelled and its row stays hidden when the machine omits it (web#375)',async()=>{
 const s=setup();await settleSoon();
 s.run("queueText('fp-mac|a','must not send')");
 assert.equal(s.run('queuedTexts().length'),1);
 s.saved['sidevoice.pending-removals.v1']=JSON.stringify([{node:'fp-mac',thread_id:'a',taken:true}]);
 s.handlers.storage({key:'sidevoice.pending-removals.v1'});
 assert.equal(s.run('queuedTexts().length'),0);
 s.run("linkOf('fp-mac').people=[{thread_id:'a',available:true}]");
 s.context.fetch=async()=>({ok:true,status:200,json:async()=>({participants:[],closed_threads:[]})});
 await s.run("refreshPeople('fp-mac')");
 assert.equal(s.run("linkOf('fp-mac').people.length"),0,'the omitted conversation does not linger as an offline row');
});
test('A thread in the durable removal set cannot be picked or written to in any tab, whatever the round is doing (web#375)',async()=>{
 const c=await callWithTwoMachines();const {s}=c,fetched=[];
 const room=s.context.fetch;s.context.fetch=async(path,options)=>{fetched.push(String(path));return room(path,options)};
 s.saved['sidevoice.pending-removals.v1']=JSON.stringify([{node:'fp-mac',thread_id:'p'}]);
 s.run("keepMessage('text','text',{thread:'p',text:'late'})");
 await s.run("select('fp-mac|p')");
 assert.ok(!fetched.some(path=>path.includes('/presentation/select')),'no pick');
 s.run("state.callNode='fp-mac'");await s.run('flushTexts()');
 assert.equal(s.run('queuedTexts().length'),0);
 assert.ok(!fetched.some(path=>path.includes('/presentation/text')),'nothing written');
 s.run('disconnect()');
});
test('A tab that was suspended applies every change it missed, even one another tab already settled and deleted (web#375)',async()=>{
 const s=setup();await settleSoon();s.run("queueText('fp-mac|a','must not send')");
 const queued=JSON.stringify([{node:'fp-mac',thread_id:'a',id:'r1'}]);
 const taken=JSON.stringify([{node:'fp-mac',thread_id:'a',id:'r1',taken:true,ack:1}]);
 delete s.saved['sidevoice.pending-removals.v1'];
 s.handlers.storage({key:'sidevoice.pending-removals.v1',oldValue:taken,newValue:null});
 assert.equal(s.run('queuedTexts().length'),0,'the last event alone says enough');
});
test('An inventory that predates another tab\'s acknowledgement does not revive the removal, nor delete it (web#375)',async()=>{
 const s=setup();await settleSoon();let release;
 s.context.fetch=()=>new Promise(resolve=>{release=resolve});
 const poll=s.run("refreshPeople('fp-mac')");
 s.saved['sidevoice.pending-removals.v1']=JSON.stringify([{node:'fp-mac',thread_id:'a',id:'r1',taken:true,ack:Date.now()+1000}]);
 release({ok:true,status:200,json:async()=>({participants:[{thread_id:'a',available:true}],closed_threads:[]})});
 await poll;await settleSoon();
 assert.equal(s.run("linkOf('fp-mac').people.length"),0);
 assert.equal(s.run('readRemovals().length'),1);
});
test('A removal made again since is a removal of its own: acknowledging the earlier one leaves it (web#375)',async()=>{
 const s=setup();await settleSoon();
 s.saved['sidevoice.pending-removals.v1']=JSON.stringify([{node:'fp-mac',thread_id:'a',id:'old'},{node:'fp-mac',thread_id:'a',id:'new'}]);
 await s.run("takeRemoval('fp-mac','a','old')");
 assert.deepEqual(plain(s.run('readRemovals()')),[{node:'fp-mac',thread_id:'a',id:'old',taken:true},{node:'fp-mac',thread_id:'a',id:'new'}]);
});
test('Sends and picks go through the shared gate: the machine\'s round lock is entered when removals are open (web#375)',async()=>{
 const c=await callWithTwoMachines();const {s}=c,locks=[];
 s.context.navigator={locks:{request:async(name,a,b)=>{locks.push(name);const cb=b||a;return cb(a&&a.ifAvailable?{}:undefined)}}};
 s.saved['sidevoice.pending-removals.v1']=JSON.stringify([{node:'fp-mac',thread_id:'gone',id:'r'}]);
 s.run("keepMessage('text','text',{thread:'a',text:'hi'})");
 await s.run('flushTexts()');
 assert.ok(locks.some(name=>name.includes('flush.fp-mac')),'the text waited at the gate');
 s.run('disconnect()');
});
test('A pick enters the shared gate of its machine when removals are open (web#375)',async()=>{
 const c=await callWithTwoMachines();const {s}=c,locks=[];
 s.context.navigator={locks:{request:async(name,a,b)=>{locks.push(name);const cb=b||a;return cb(a&&a.ifAvailable?{}:undefined)}}};
 s.saved['sidevoice.pending-removals.v1']=JSON.stringify([{node:'fp-pc',thread_id:'gone',id:'r'}]);
 void s.run("select('fp-pc|p')").catch(()=>{});await settleSoon();
 assert.ok(locks.some(name=>name.includes('flush.fp-pc')),'the pick waited at the gate');
 s.run('disconnect()');
});
test('A text typed while another tab is telling the machine its removals waits at the shared gate, then goes (web#375)',async()=>{
 const s=setup(),sent=[];await settleSoon();s.context.crypto={randomUUID:()=> 'test-message'};
 let open;const held=new Promise(resolve=>{open=resolve});
 s.context.navigator={locks:{request:async(name,a,b)=>{const cb=b||a;if(name.includes('flush.'))await held;return cb(a&&a.ifAvailable?{}:undefined)}}};
 s.saved['sidevoice.pending-removals.v1']=JSON.stringify([{node:'fp-mac',thread_id:'z',id:'r'}]);
 s.run("ws={};$('text-message').value='hola';roomBinding.binding_id='binding-a'");
 s.context.fetch=async(path,options)=>{if(options){sent.push(JSON.parse(options.body));return {ok:true,json:async()=>({accepted:true})}}return {ok:true,json:async()=>({messages:[]})}};
 const sending=s.dispatch('submit',{target:s.run("$('text-composer')")});
 await settleSoon();
 assert.equal(sent.length,0,'nothing goes during the other tab\'s round');
 open();await sending;
 assert.equal(sent.length,1);assert.equal(sent[0].thread_id,'a');
});
test('A delayed event about a removal this tab applied, settled and saw revived, changes nothing (web#375)',async()=>{
 const s=setup();await settleSoon();s.run("queueText('fp-mac|a','first')");
 const queued=JSON.stringify([{node:'fp-mac',thread_id:'a',id:'r1'}]);
 const taken=JSON.stringify([{node:'fp-mac',thread_id:'a',id:'r1',taken:true}]);
 delete s.saved['sidevoice.pending-removals.v1'];
 s.handlers.storage({key:'sidevoice.pending-removals.v1',oldValue:null,newValue:queued});
 assert.equal(s.run('queuedTexts().length'),0);
 s.run("queueText('fp-mac|a','after the revival')");
 s.handlers.storage({key:'sidevoice.pending-removals.v1',oldValue:taken,newValue:null});
 assert.equal(s.run('queuedTexts().length'),1,'the text written after is not cancelled by the old removal');
 s.saved['sidevoice.pending-removals.v1']=JSON.stringify([{node:'fp-mac',thread_id:'a',id:'r2'}]);
 s.handlers.storage({key:'sidevoice.pending-removals.v1',oldValue:null,newValue:s.saved['sidevoice.pending-removals.v1']});
 assert.equal(s.run('queuedTexts().length'),0,'a removal made again is another and applies');
});
test('A removal settled and revived here is applied for good: a delayed event about it cancels nothing written since (web#375)',async()=>{
 const s=setup();await settleSoon();
 const taken=JSON.stringify([{node:'fp-mac',thread_id:'a',id:'r1',taken:true}]);
 s.saved['sidevoice.pending-removals.v1']=taken;
 s.context.fetch=async()=>({ok:true,status:200,json:async()=>({participants:[{thread_id:'a',available:true}],closed_threads:[]})});
 await s.run("refreshPeople('fp-mac')");await settleSoon();
 assert.equal(s.run("linkOf('fp-mac').people.length"),1,'the machine lists it again');
 s.run("queueText('fp-mac|a','written after the revival')");
 s.handlers.storage({key:'sidevoice.pending-removals.v1',oldValue:taken,newValue:null});
 assert.equal(s.run('queuedTexts().length'),1);
});
test('A store that cannot be read does not stop the page, and keeps no removal (web#375)',async()=>{
 const s=setup({readThrows:'sidevoice.pending-removals.v1'});
 assert.deepEqual(plain(s.run('readRemovals()')),[]);
 const bn=bannerOf(s);
 await s.run("window.sidevoiceActions.closeParticipant('fp-mac|a')");
 assert.match(bn.now(),/could not be saved/);
 assert.equal(s.run('pendingRemovals.length'),0,'and nothing is hidden for it');
});
test('Choosing a conversation of an away machine leaves the call where it is and shows no "No machine available"',async()=>{
 const c=await callWithTwoMachines();const {s}=c,bn=bannerOf(s);
 s.run(awayPc);s.run("viewedThread='fp-mac|a'");
 s.run("window.sidevoiceActions.selectParticipant('fp-pc|p')");await settleSoon();
 assert.equal(s.run('callNode'),'fp-mac');assert.ok(s.run('state.ws'));
 assert.doesNotMatch(bn.all(),/No machine available/);
 assert.doesNotMatch(String(s.run('roomStore.getState().facts.joinFailure||""')),/No machine available/);
 assert.doesNotMatch(JSON.stringify(plain(s.run('roomStore.getState().joinView||null'))),/No machine available/);
 s.run('disconnect()');
});
test('A conversation closed while on screen leaves the screen: the next one that listens, or none (sidevoice-web#351)',()=>{
 const s=setup();
 s.run("roomBinding=null;callNode='fp-mac';const link=linkOf('fp-mac');link.peopleAnswered=true;link.people=[{node:'fp-mac',thread_id:'a',title:'A',available:true,reach:{state:'listening'}},{node:'fp-mac',thread_id:'b',title:'B',available:true,reach:{state:'listening'}}];mergePeople();viewedThread='fp-mac|a'");
 assert.equal(s.run('viewedThread'),'fp-mac|a','a listed conversation stays on screen');
 s.run("link.people=link.people.filter(p=>p.thread_id!=='a');mergePeople()");
 assert.equal(s.run('viewedThread'),'fp-mac|b','the next one that listens');
 s.run("link.people=[];mergePeople()");
 assert.equal(s.run('viewedThread'),null,'the empty state when none is left');
});

test('One live binding keeps a conversation listed live and working whichever order the room lists its bindings (web#371 review)',async()=>{
 for(const order of [['live','off'],['off','live']]){
  const node=await fakeNode();node.tokens.add('tok-1');
  const rows={live:{thread_id:'t',title:'T',available:true,reach:{state:'listening'},working:true},off:{thread_id:'t',title:'T',available:false,reach:{state:'offline'},working:true}};
  node.people=order.map(k=>rows[k]);
  const s=setup({paired:false,stored:{pairings:[pairingOf(node,{})]}});s.context.__fp=node.fp;
  s.run("const link=linkOf(__fp);link.base='http://127.0.0.1:8768';link.reach='ok';publishLinks();now=10000;workingSince={['__fp|t'.replace('__fp',__fp)]:0}");
  s.context.fetch=network({at:{'http://127.0.0.1:8768':node}}).get;
  await s.run('refreshPeople(__fp)');
  assert.equal(s.run('roomStore.getState().participants.length'),1,order.join());
  assert.equal(s.run('roomStore.getState().participants[0].reach'),'listening',order.join());
  assert.equal(s.run('busy(state,__fp+"|t")'.replace('busy(state','SessionState.busy(state')),true,'not hidden by the offline binding: '+order.join());
 }
});

test('The replacement view skips a machine known to be offline, and an empty view stays empty while the call remains on another conversation (web#371 review)',()=>{
 const s=setup();
 s.run("roomBinding={thread_id:'a',title:'A'};const link=linkOf('fp-mac');link.peopleAnswered=true;link.people=[{node:'fp-mac',thread_id:'a',title:'A',available:true,reach:{state:'holding'}},{node:'fp-mac',thread_id:'gone',title:'G',available:true,reach:{state:'listening'}}];mergePeople();viewedThread='fp-mac|gone'");
 s.run("const other=linkOf('fp-other');other.peopleAnswered=true;other.people=[{node:'fp-other',thread_id:'b',title:'B',available:true,reach:{state:'listening'}}];machineLinks={'fp-other':{reach:'offline'}};link.people=link.people.filter(p=>p.thread_id!=='gone');mergePeople()");
 assert.notEqual(s.run('viewedThread'),'fp-other|b','a stale listening row on a machine that does not answer is no replacement');
 assert.equal(s.run('SessionState.viewedThread(state)'),null,'the screen is empty, though the call stays on A');
 assert.equal(s.run('roomBinding.thread_id'),'a','the call is untouched');
 assert.equal(s.run('roomStore.getState().session.viewed'),null);
 // A listening one on a machine that answers is preferred over it.
 s.run("machineLinks={};viewedThread='fp-mac|gone2';mergePeople()");
 assert.equal(s.run('viewedThread'),'fp-other|b');
});

test('An explicitly empty view survives the call being rebound or lost on its own conversation (web#371 review r2)',async()=>{
 const s=setup();
 s.run("roomBinding={thread_id:'a',title:'A',binding_id:'b1'};viewedThread=NO_VIEW;routeConversation=async()=>{}");
 const refreshWith=async binding=>{s.context.fetch=async()=>({ok:true,json:async()=>({binding,room:{clients:1},call:{id:'s'}})});await s.run('refresh()')};
 await refreshWith({thread_id:'a',title:'A',binding_id:'b2'});
 assert.equal(s.run('SessionState.viewedThread(state)'),null,'rebinding keeps the screen empty');
 assert.equal(s.run('focusedThread(state)'),null,'and no foreground focus');
 await refreshWith(null);
 assert.equal(s.run('SessionState.viewedThread(state)'),null);
 await refreshWith({thread_id:'a',title:'A',binding_id:'b3'});
 assert.equal(s.run('SessionState.viewedThread(state)'),null,'so does coming back');
 await refreshWith({thread_id:'c',title:'C',binding_id:'b4'});
 assert.equal(s.run('SessionState.viewedThread(state)'),'fp-mac|c','the call moving to another conversation shows it');
});
test('The call moving to another conversation through a binding gap leaves the empty view (web#371 review r3)',async()=>{
 const s=setup();
 s.run("roomBinding={thread_id:'a',title:'A',binding_id:'b1'};routeConversation=async()=>{};callNode='fp-mac';linkOf('fp-mac').peopleAnswered=true;linkOf('fp-mac').people=[{node:'fp-mac',thread_id:'a',title:'A',available:true,reach:{state:'holding'}}];mergePeople();viewedThread='fp-mac|gone';mergePeople()");
 assert.equal(s.run('viewedThread'),'');
 const refreshWith=async binding=>{s.context.fetch=async()=>({ok:true,json:async()=>({binding,room:{clients:1},call:{id:'s'}})});await s.run('refresh()')};
 await refreshWith(null);
 await refreshWith({thread_id:'c',title:'C',binding_id:'b9'});
 assert.equal(s.run('SessionState.viewedThread(state)'),'fp-mac|c');
 assert.equal(s.run('focusedThread(state)'),'fp-mac|c','and foreground focus follows');
});

/* ----- an agent that leaves while its last reply sounds (sidevoice-web#462) ----- */
// The room after core closed A: no binding, no row, A among the closed conversations.
function agentLeaves(c){
 c.s.context.fetch=async path=>({ok:true,status:200,json:async()=>path.includes('/participants')
  ?{participants:[],closed_threads:['a']}:{binding:null,room:{revision:0},clients:[],call:null,messages:[]}});
}
const peopleOf=c=>plain(c.s.run('state.people.map(p=>[p.thread_id,p.available])'));
const reply=(c,id)=>c.push(c.first,{type:'voice-reply',data:{session_id:'s1',utterance_id:id,thread_id:'a',revision:1,reply_revision:1,epoch:0,history_id:id,text:id}});
test('An agent that leaves while its reply plays: it is heard to the end, kept 5 s more, then the conversation goes',async()=>{
 const c=await callOnRoom();
 c.s.run('LEAVE_GRACE_MS=40');
 reply(c,'last');reply(c,'queued');
 c.voice.said[0].step({type:'playing'});
 agentLeaves(c);
 await c.s.run('refresh()');await settleSoon();await c.s.run('refreshPeople()');await settleSoon();
 assert.equal(c.voice.said[0].cancelled,false,'the reply is not cut');
 assert.deepEqual(c.voice.stopped,[],'its call is not stopped');
 assert.deepEqual(peopleOf(c),[['a',false]],'still on screen, as gone');
 c.voice.said[0].step({type:'done',outcome:{status:'heard'}});
 assert.deepEqual(c.voice.said.map(s=>s.text),['last','queued'],'the queued reply follows');
 c.voice.said[1].step({type:'playing'});c.voice.said[1].step({type:'done',outcome:{status:'heard'}});
 await settleSoon();
 assert.deepEqual(peopleOf(c),[['a',false]],'kept after the playback ended');
 await new Promise(resolve=>setTimeout(resolve,80));await settleSoon();
 assert.deepEqual(peopleOf(c),[],'then removed');
 assert.equal(c.s.run("links.get(callNode).closed.has('a')"),true);
 c.s.run('disconnect()');
});
test('An agent that leaves when nothing of its sounds or waits: the conversation closes at once',async()=>{
 const c=await callOnRoom();
 agentLeaves(c);
 await c.s.run('refresh()');await settleSoon();await c.s.run('refreshPeople()');await settleSoon();
 assert.deepEqual(peopleOf(c),[]);
 c.s.run('disconnect()');
});
test('Nothing can be sent to a conversation in its leave grace',async()=>{
 const c=await callOnRoom();
 c.s.run('LEAVE_GRACE_MS=40');
 reply(c,'last');c.voice.said[0].step({type:'playing'});
 c.s.run("viewedThread='fp-mac|a'");
 assert.equal(c.s.run('composerFor()'),'fp-mac|a','it can be written to while its agent is there');
 agentLeaves(c);
 await c.s.run('refreshPeople()');await settleSoon();
 assert.equal(c.s.run('isLeaving("a")'),true);
 assert.equal(c.s.run('composerFor()'),null,'no text box for it');
 c.s.run('disconnect()');
});
const withdrawn=(c,reason,ids=['last'])=>c.push(c.first,{type:'voice-reply-withdrawn',data:{session_id:'s1',utterance_ids:ids,reason}});
test('A person closing the conversation they are in (the room withdraws as closed) cuts the playing reply',async()=>{
 const c=await callOnRoom();
 reply(c,'last');c.voice.said[0].step({type:'playing'});
 withdrawn(c,'closed');
 assert.equal(c.voice.said[0].cancelled,true);
 c.s.run('disconnect()');
});
test('Hanging up in a hold ends it: no timer is left to refresh the conversations',async()=>{
 const c=await callOnRoom();
 c.s.run('LEAVE_GRACE_MS=20');
 reply(c,'last');c.voice.said[0].step({type:'playing'});
 agentLeaves(c);
 await c.s.run('refresh()');await settleSoon();await c.s.run('refreshPeople()');await settleSoon();
 assert.equal(c.s.run('isLeaving("a")'),true);
 c.s.run('disconnect()');
 assert.equal(c.s.run("links.get('fp-mac').leaving.size"),0);
 c.s.run('refreshPeople=async()=>{globalThis.__refreshed=true}');
 c.voice.said[0].step({type:'done',outcome:{status:'heard'}});
 await new Promise(resolve=>setTimeout(resolve,60));
 assert.equal(c.s.run('globalThis.__refreshed'),undefined);
});
test('A conversation whose replies are still pending 60 s after the close is closed anyway',async()=>{
 const c=await callOnRoom();
 c.s.run('LEAVE_GRACE_MS=40;LEAVE_HOLD_MAX_MS=60');
 reply(c,'last');c.voice.said[0].step({type:'playing'});
 agentLeaves(c);
 await c.s.run('refresh()');await settleSoon();await c.s.run('refreshPeople()');await settleSoon();
 assert.deepEqual(peopleOf(c),[['a',false]]);
 await new Promise(resolve=>setTimeout(resolve,120));await settleSoon();
 assert.deepEqual(peopleOf(c),[],'the reply never ended, the conversation goes');
 c.s.run('disconnect()');
});

// ----- Say one thing, and the host's global hold to talk -----
function inCall(){
 const s=setup();const voice=fakeVoice();s.context.__voice=voice;
 s.run("voice=__voice;ws={};micEnabled=false;conversationCalls.set('test',{call:__voice})");
 const mutes=()=>voice.calls.filter(call=>call[0]==='mute').map(call=>call[1]);
 const turn=phase=>s.run("voiceTurn({turn_id:'t1',phase:'"+phase+"',started_at:1,text:'hi',ended_at:2})");
 return {s,voice,mutes,turn};
}
test('Say one thing opens the microphone for one turn and mutes again when that turn is sent',()=>{
 const {s,mutes,turn}=inCall();
 s.run('window.sidevoiceActions.oneTurn()');
 assert.equal(s.run('micEnabled'),true);assert.deepEqual(mutes().at(-1),false);
 // Nothing said yet: the microphone stays open for the turn.
 assert.equal(s.run('micEnabled'),true);
 turn('started');assert.equal(s.run('micEnabled'),true,'open while the person speaks');
 turn('finished');assert.equal(s.run('micEnabled'),false,'muted again once the turn is sent');
 assert.equal(mutes().at(-1),true);
 turn('started');turn('finished');assert.equal(s.run('micEnabled'),false,'the next turn is not the one turn');
});
test('Say one thing mutes again when the turn is cancelled',()=>{
 const {s,turn}=inCall();
 s.run('window.sidevoiceActions.oneTurn()');turn('started');turn('cancelled');
 assert.equal(s.run('micEnabled'),false);
});
test('Say one thing pressed while open ends the turn, which sends what was said; with nothing said it mutes at once',()=>{
 const {s,voice,turn}=inCall();
 s.run('window.sidevoiceActions.oneTurn()');turn('started');
 s.run("userTurn={id:'t1',segment:'s',thread:'test'}");
 s.run('window.sidevoiceActions.oneTurn()');
 assert.deepEqual(voice.calls.at(-1),['endInput']);assert.equal(s.run('micEnabled'),true,'muted when the turn is told, not before');
 turn('finished');assert.equal(s.run('micEnabled'),false);
 s.run('window.sidevoiceActions.oneTurn()');s.run('userTurn=null');
 s.run('window.sidevoiceActions.oneTurn()');
 assert.equal(s.run('micEnabled'),false,'nothing said: the second press closes it');
});
test('Say one thing with the microphone already open changes nothing, and outside a call does nothing',()=>{
 const {s,mutes,turn}=inCall();
 s.run('micEnabled=true');s.run('window.sidevoiceActions.oneTurn()');
 assert.equal(s.run('micEnabled'),true);turn('started');turn('finished');
 assert.equal(s.run('micEnabled'),true,'opened by the person: left to them');assert.deepEqual(mutes(),[]);
 const out=setup();out.run('micEnabled=false');out.run('window.sidevoiceActions.oneTurn()');assert.equal(out.run('micEnabled'),false);
});
test('Muting by hand during Say one thing leaves the turn alone: it is not muted again, nor opened again',()=>{
 const {s,turn}=inCall();
 s.run('window.sidevoiceActions.oneTurn()');s.run('toggleMic()');
 s.run('toggleMic()');turn('started');turn('finished');
 assert.equal(s.run('micEnabled'),true,'the person opened it: it stays open');
});
test('Say one thing is its conversation\'s turn and its call\'s: another conversation\'s turn, live or late, neither takes it nor ends it',()=>{
 const {s,mutes,turn}=inCall();
 s.run('window.sidevoiceActions.oneTurn()');
 const other=generation=>"{call:{id:'other'},node:null,thread_id:'elsewhere',generation:"+generation+"}";
 const say=(phase,id,entry)=>s.run("voiceTurn({turn_id:'"+id+"',phase:'"+phase+"',started_at:1,text:'hi',ended_at:2},"+entry+")");
 // A turn of another conversation starts and ends: the microphone stays open for the person.
 say('started','o1',other('callGeneration'));say('finished','o1',other('callGeneration'));
 assert.equal(s.run('micEnabled'),true,'another conversation\'s turn did not end it');
 // A late turn of an earlier call.
 say('started','o2',other('callGeneration-1'));say('finished','o2',other('callGeneration-1'));
 assert.equal(s.run('micEnabled'),true,'a late turn of an older call did not end it');
 // Its own conversation: a turn that starts is the one; another turn ending in between does not close it.
 turn('started');say('finished','o1',other('callGeneration'));
 assert.equal(s.run('micEnabled'),true,'open while its own turn goes on');
 turn('finished');assert.equal(s.run('micEnabled'),false);assert.equal(mutes().at(-1),true);
});
test('Say one thing is tied to the call instance it was pressed on: a late turn of a call replaced by another neither takes it nor ends it',()=>{
 const {s,voice,mutes}=inCall();
 s.context.__key=s.run('targetId()');
 voice.id='b';
 // Call B is the conversation's call now; call A was replaced without its turns being cleared.
 s.run("conversationCalls.set(__key,{call:__voice,node:state.callNode,thread_id:targetThread(),generation:callGeneration})");
 s.run('window.sidevoiceActions.oneTurn()');
 const say=(phase,id,call)=>s.run("voiceTurn({turn_id:'"+id+"',phase:'"+phase+"',started_at:1,text:'hi',ended_at:2},{call:{id:'"+call+"'},node:state.callNode,thread_id:targetThread(),generation:callGeneration})");
 say('started','x1','a');say('finished','x1','a');
 assert.equal(s.run('micEnabled'),true,'a late turn of call A did not end it');
 say('started','x2','b');say('finished','x1','a');
 assert.equal(s.run('micEnabled'),true,'nor did A end the turn B took');
 say('finished','x2','b');
 assert.equal(s.run('micEnabled'),false);assert.equal(mutes().at(-1),true);
});
test('The host holds to talk: it opens like Space, closes on holdEnd, and the page losing focus does not let go',()=>{
 const {s,mutes}=inCall();
 s.run('window.sidevoiceActions.holdStart()');assert.equal(s.run('micEnabled'),true);
 s.handlers.blur();assert.equal(s.run('micEnabled'),true,'blur does not release the host hold');
 s.run('window.sidevoiceActions.holdEnd()');assert.equal(s.run('micEnabled'),false);assert.equal(mutes().at(-1),true);
 const out=setup();out.run('micEnabled=false');out.run('window.sidevoiceActions.holdStart()');assert.equal(out.run('micEnabled'),false,'no call: nothing is held');
});
test('The in-app hold key is the one in the table, read as it is pressed',()=>{
 const {s}=inCall();
 const key=(code,extra={})=>({code,target:new s.Element(),preventDefault(){},...extra});
 s.run("localStorage.setItem('sidevoice.shortcuts',JSON.stringify({holdToTalk:{code:'KeyT',key:'T'}}))");
 s.handlers.keydown(key('Space'));assert.equal(s.run('micEnabled'),false,'the old key is no longer it');
 s.handlers.keydown(key('KeyT'));assert.equal(s.run('micEnabled'),true);
 s.handlers.keyup(key('KeyT'));assert.equal(s.run('micEnabled'),false);
 s.run("localStorage.setItem('sidevoice.shortcuts',JSON.stringify({holdToTalk:null}))");
 s.handlers.keydown(key('Space'));s.handlers.keydown(key('KeyT'));assert.equal(s.run('micEnabled'),false,'cleared: no key holds');
});

// ----- the room no longer has this device in the call (core `room.browser_absent`) -----
const absentAnswer=()=>({ok:false,status:409,json:async()=>({detail:{key:'room.browser_absent',message:'That browser is not in the call.'}})});
test('Refused as absent from the call, the page rejoins on a new session, saying its own words and never the machine\'s',async()=>{
 const c=await callOnRoom();const {s}=c,shown=[];
 s.context.window.sidevoiceUI=new Proxy({setBootError:value=>shown.push(value)},{get:(ui,name)=>name in ui?ui[name]:()=>{}});
 s.context.fetch=async()=>absentAnswer();
 const error=await s.run("post('/api/presentation/text',{text:'hi'})").then(()=>null,e=>e);
 assert.equal(error.message,'This device is no longer in the call. Joining again…');
 assert.doesNotMatch(JSON.stringify(s.run('roomError')(error)),/browser/i);
 assert.equal(s.run('state.reconnecting'),true,'the existing reconnect path is taken');
 await c.until(()=>c.sockets.length===2,'a new socket');
 assert.equal(c.frames(c.sockets[1]).find(f=>f.type==='client-ready')?.data.resume,undefined,'nothing of the lost session is resumed');
 s.context.fetch=async path=>({ok:true,status:200,json:async()=>path.includes('/participants')?{participants:[{thread_id:'a',title:'A',available:true,reach:{state:'listening'},epoch:0}]}:{binding:{thread_id:'a',title:'A',binding_id:'b'},room:{revision:0},clients:[],call:null,messages:[]}});
 await c.answer({session_id:'s2',resume:{token:'tok-b',seconds:60},resumed:false});
 await c.until(()=>!s.run('state.reconnecting'),'back in the call');
 assert.equal(s.run('state.sessionId'),'s2');
 assert.equal(c.sockets.length,2,'one rejoin, no loop');
 s.run('disconnect()');
});
test('A refusal of a request made under an earlier session, or while already rejoining, starts no rejoin',async()=>{
 const c=await callOnRoom();const {s}=c;
 s.context.fetch=async()=>absentAnswer();
 const late=s.run("(()=>{const p=post('/api/presentation/text',{});sessionId='s-newer';return p})()");
 const error=await late.then(()=>null,e=>e);
 assert.equal(error.key,'room.browser_absent');
 assert.equal(s.run('state.reconnecting'),false);
 assert.equal(c.sockets.length,1);
 s.run("sessionId='s1'");
 await s.run("post('/api/presentation/text',{})").then(()=>null,()=>null);
 assert.equal(s.run('state.reconnecting'),true);
 await s.run("post('/api/presentation/text',{})").then(()=>null,()=>null);
 await settleSoon();
 assert.equal(c.sockets.length<=2,true,'a second refusal while rejoining adds no second rejoin');
 s.run('disconnect()');
});
test('A rejoin that is itself refused for good ends the call with a failure in this page\'s words',async()=>{
 const c=await callOnRoom();const {s}=c;
 s.context.fetch=async()=>absentAnswer();
 await s.run("post('/api/presentation/text',{})").then(()=>null,()=>null);
 await c.until(()=>c.sockets.length===2,'a new socket');
 const socket=c.sockets[1];socket.readyState=1;socket.onopen();
 socket.onmessage({data:JSON.stringify({type:'error',data:{key:'room.browser_absent',message:'That browser is not in the call.'},seq:1,trace:{id:'t'}})});
 socket.onclose({code:1008});
 await c.until(()=>!s.run('state.reconnecting'),'rejoin over');
 const view=s.run('roomStore.getState()');
 assert.equal(view.facts?.joinFailure??s.run('state.joinFailure'),'This device is no longer in the call. Tap to join again.');
 assert.equal(s.run('state.joinFailureDetails'),'','the machine\'s sentence is not shown, not even behind Details');
 assert.equal(c.sockets.length,2,'no loop');
 assert.equal(s.run('state.ws'),null);
 s.run('disconnect()');
});
test('Absent-from-call refusals rejoin only for a page in a call, on its own session, and not twice',()=>{
 const s=setup();const {shouldRejoin}=s.run('Refusals');
 const page={inCall:true,sameSession:true,reconnecting:false};
 assert.equal(shouldRejoin({key:'room.browser_absent'},page),true);
 assert.equal(shouldRejoin({detail:'x',key:'room.turns_full'},page),false);
 assert.equal(shouldRejoin('That browser is not in the call.',page),false,'a sentence with no key is no decision');
 for(const off of ['inCall','sameSession'])assert.equal(shouldRejoin({key:'room.browser_absent'},{...page,[off]:false}),false,off);
 assert.equal(shouldRejoin({key:'room.browser_absent'},{...page,reconnecting:true}),false);
});
test('A message refused as absent from the call rejoins, keeping its words for the new session instead of failing the call',async()=>{
 const c=await callOnRoom();const {s,voice}=c;
 voice.emit('turn',started('turn'));
 const id=turnSent(c,c.first,'turn','started')[0].client_msg_id;
 c.push(c.first,{type:'error',data:{client_msg_id:id,key:'room.browser_absent',message:'That browser is not in the call.'}});
 assert.equal(s.run('state.reconnecting'),true);
 await c.until(()=>c.sockets.length===2,'a new socket');
 voice.emit('turn',finished('turn','words'));
 const {socket}=await c.answer({session_id:'s2',resume:{token:'tok-b',seconds:60},resumed:false});
 await c.until(()=>turnSent(c,socket,'turn','finished').length===1,'its words on the new session');
 assert.equal(s.run('state.joinFailure'),'');
 s.run('disconnect()');
});

// ----- ordered delivery with a backoff (web#534): the person's words reach the machine in order, all of them -----
const said=(c,socket)=>sentOf(c,socket,'voice-user-turn').filter(d=>d.phase==='finished').map(d=>d.text);
test('Turns said with no signal reach the machine in the order said, all of them, once the signal is back',async()=>{
 const c=await callOnRoom();const {s,voice}=c;
 c.drop(c.first);
 await c.until(()=>c.sockets.length===2,'a reconnection socket');
 // The garage: three turns, the last started after the second ended, none of them can go anywhere.
 for(const [id,text] of [['g1','one'],['g2','two'],['g3','three']]){voice.emit('turn',started(id));voice.emit('turn',finished(id,text))}
 assert.equal(s.run('outbox.list().length'),6,'all of them wait');
 const {socket}=await c.answer({session_id:'s1',resume:{token:'new'},resumed:true});
 await c.until(()=>!s.run('state.reconnecting'),'resumed');await settleSoon();
 assert.deepEqual(plain(said(c,socket)),['one','two','three'],'in the order said');
 assert.deepEqual(plain(sentOf(c,socket,'voice-user-turn').map(d=>d.phase[0]+d.turn_id)),['sg1','fg1','sg2','fg2','sg3','fg3'],'each start before its end, none overtaking');
 for(const d of sentOf(c,socket,'voice-user-turn'))c.push(socket,{type:'voice-ack',data:{client_msg_id:d.client_msg_id}});
 assert.equal(s.run('outbox.size'),0);
 s.run('disconnect()');
});
test('A message nobody acknowledges is said again on the same socket after 1 s, 2 s, 5 s, 10 s and then every 15 s, oldest first',async()=>{
 const fake=new Map();
 const c=await callOnRoom({timers:(fn,ms,...rest)=>{if(ms>60000)return setTimeout(fn,ms,...rest);const handle={ms};fake.set(handle,fn);return handle},clearTimers:fake});
 const {s,voice,first}=c;
 let now=1_000_000;s.run('resendClock=()=>'+now);
 const at=ms=>{now+=ms;s.run('resendClock=()=>'+now)};
 const wake=()=>{const handle=s.run('resendTimer');assert.ok(handle,'a timer is armed');const fn=fake.get(handle);fake.delete(handle);fn()};
 const baseline=fake.size;
 voice.emit('turn',started('t1'));voice.emit('turn',finished('t1','first'));
 const armed=()=>s.run('resendTimer')?.ms;
 assert.equal(armed(),1000,'the first wait');
 voice.emit('turn',started('t2'));voice.emit('turn',finished('t2','second'));
 const count=()=>sentOf(c,first,'voice-user-turn').length;
 assert.equal(count(),4);
 // The timer is not early: woken before the delay is up, nothing is said again.
 at(999);s.run('flushOutbox()');assert.equal(count(),4,'not before its time');
 assert.equal(fake.size-baseline,1,'one timer for the whole outbox, however many entries wait');
 at(1);wake();assert.equal(count(),8,'1 s: said again, the four of them');
 assert.equal(fake.size-baseline,1,'and still one');
 // The wait the page armed after each time it said them again: the schedule.
 const waits=[];
 for(let i=0;i<5;i++){const wait=armed();waits.push(wait);at(wait);wake()}
 assert.deepEqual(plain(waits),[2000,5000,10000,15000,15000],'then 2 s, 5 s, 10 s, and every 15 s');
 assert.equal(count(),28,'each time the four of them');
 const sent=sentOf(c,first,'voice-user-turn').map(d=>d.phase[0]+d.turn_id);
 assert.deepEqual(plain(sent.slice(0,4)),['st1','ft1','st2','ft2']);
 assert.deepEqual(plain(sent.slice(4,8)),['st1','ft1','st2','ft2'],'said again from the oldest, in order');
 assert.deepEqual(plain(sent.slice(24,28)),['st1','ft1','st2','ft2'],'and still in order at the end');
 assert.equal(new Set(sentOf(c,first,'voice-user-turn').map(d=>d.client_msg_id)).size,4,'the same four messages, so the machine takes each once');
 // An acknowledgement of the oldest lets go of it alone; the other keeps its turn.
 const ids=sentOf(c,first,'voice-user-turn').slice(0,4).map(d=>d.client_msg_id);
 c.push(first,{type:'voice-ack',data:{client_msg_id:ids[0]}});c.push(first,{type:'voice-ack',data:{client_msg_id:ids[1]}});
 const before=count();at(60000);wake();
 assert.deepEqual(plain(sentOf(c,first,'voice-user-turn').slice(before).map(d=>d.phase[0]+d.turn_id)),['st2','ft2'],'only what is still owed');
 for(const id of ids.slice(2))c.push(first,{type:'voice-ack',data:{client_msg_id:id}});
 assert.equal(s.run('outbox.size'),0);
 assert.equal(s.run('resendTimer'),null,'nothing left to wake for');
 assert.equal(fake.size-baseline,0,'and none left armed');
 s.run('disconnect()');
});
test('A new socket sends what waits at once, without any backoff, and starts the count again',async()=>{
 const c=await callOnRoom();const {s,voice,first}=c;
 let now=5_000_000;s.run('resendClock=()=>'+now);
 voice.emit('turn',started('h1'));voice.emit('turn',finished('h1','words'));
 c.drop(first);
 await c.until(()=>c.sockets.length===2,'a reconnection socket');
 const {socket}=await c.answer({session_id:'s1',resume:{token:'new'},resumed:true});
 await c.until(()=>!s.run('state.reconnecting'),'resumed');await settleSoon();
 assert.equal(turnSent(c,socket,'h1','started').length,1,'at once on the new socket, without waiting for any backoff');
 assert.equal(s.run('outbox.get(outbox.list()[0].id).sends'),1,'the count started again');
 s.run('disconnect()');
});
test('A reload in the middle keeps what was said and sends it in order once the call is back',async()=>{
 const rows=['k1','k2','k3'].map((id,i)=>({id:'kept-'+id,scope:'tab-1',kind:'user-turn',session_id:'old',node:PAIRED.fp,created:10+i,order:1+i,
  payload:{type:'voice-user-turn',data:{turn_id:id,phase:'finished',text:'said '+id,started_at:1,ended_at:2,merged:false,timings_ms:{}}}}));
 // Stored out of order: the outbox puts them back in the order said.
 const kept=[rows[2],rows[0],rows[1]];
 const store={put(){},delete(){},getAll(){const request={};setTimeout(()=>{request.result=kept;request.onsuccess?.()},0);return request}};
 const db={createObjectStore(){},transaction:()=>({objectStore:()=>store})};
 const indexedDB={open(){const request={};setTimeout(()=>{request.result=db;request.onsuccess?.()},0);return request}};
 const c=await callOnRoom({indexedDB,outboxScope:'tab-1'});
 await settleSoon();await settleSoon();
 const turns=sentOf(c,c.first,'voice-user-turn');
 assert.deepEqual(plain(turns.map(d=>d.text)),['said k1','said k2','said k3'],'in the order said, all of them');
 assert.ok(turns.every(d=>d.offline===true),'as words said while away, the call that heard them being gone');
 c.s.run('disconnect()');
});

test('An entry still held at the head does not keep a later one that was said from its retry',async()=>{
 const fake=new Map();
 const c=await callOnRoom({timers:(fn,ms,...rest)=>{if(ms>60000)return setTimeout(fn,ms,...rest);const handle={ms};fake.set(handle,fn);return handle},clearTimers:fake});
 const {s,voice,first}=c;
 let now=2_000_000;s.run('resendClock=()=>'+now);
 s.run("relay.route=d=>d.turn_id==='held'&&d.phase==='finished'?{hold:true}:{send:d}");
 voice.emit('turn',started('held'));voice.emit('turn',finished('held','words'));
 voice.emit('turn',started('later'));
 assert.equal(turnSent(c,first,'held','finished').length,0,'held, unsent');
 assert.equal(turnSent(c,first,'later','started').length,1);
 const handle=s.run('resendTimer');assert.ok(handle,'a timer is armed for the one that was said');
 now+=5000;s.run('resendClock=()=>'+now);fake.get(handle)();
 assert.equal(turnSent(c,first,'later','started').length,2,'and it is said again');
 s.run('disconnect()');
});
test('A text and the turns are one order: a turn said after a text waits for it, and a text after a turn waits for its acknowledgement',async()=>{
 const c=await callOnRoom();const {s,voice,first}=c;
 const delivered=[];let release=null;
 s.context.__deliver=entry=>{delivered.push(entry.payload.data.text);return new Promise(resolve=>{release=()=>resolve('sent')})};
 s.run("deliverText=__deliver;refreshHistory=async()=>{}");
 // A text first, still on its way (in flight); a turn said after it must not go over the socket meanwhile.
 s.run("keepMessage('text','text',{thread:'a',text:'one'});flushOutbox()");
 await settleSoon();
 assert.deepEqual(plain(delivered),['one']);
 voice.emit('turn',started('after'));voice.emit('turn',finished('after','spoken'));
 assert.equal(sentOf(c,first,'voice-user-turn').length,0,'the turn waits behind the text');
 release();await settleSoon();await settleSoon();
 assert.deepEqual(plain(sentOf(c,first,'voice-user-turn').map(d=>d.phase)),['started','finished'],'once the text is taken, the turn goes');
 // A text written after a turn that has not been acknowledged waits for the acknowledgement.
 s.run("keepMessage('text','text',{thread:'a',text:'two'});flushOutbox()");
 await settleSoon();
 assert.deepEqual(plain(delivered),['one'],'not yet');
 for(const d of sentOf(c,first,'voice-user-turn'))c.push(first,{type:'voice-ack',data:{client_msg_id:d.client_msg_id}});
 await settleSoon();
 assert.deepEqual(plain(delivered),['one','two'],'after the turns it follows');
 release();await settleSoon();
 s.run('disconnect()');
});
test('Nothing goes before the outbox is back from the reload: what was said now follows what was kept',async()=>{
 let release=()=>{};
 const kept={id:'kept-1',scope:'tab-1',kind:'user-turn',session_id:'old',node:PAIRED.fp,created:1,order:1,
  payload:{type:'voice-user-turn',data:{turn_id:'k',phase:'finished',text:'before the reload',started_at:1,ended_at:2,merged:false,timings_ms:{}}}};
 const store={put(){},delete(){},getAll(){const request={};release=()=>{request.result=[kept];request.onsuccess?.()};return request}};
 const db={createObjectStore(){},transaction:()=>({objectStore:()=>store})};
 const indexedDB={open(){const request={};setTimeout(()=>{request.result=db;request.onsuccess?.()},0);return request}};
 const c=await callOnRoom({indexedDB,outboxScope:'tab-1'});
 c.voice.emit('turn',started('now'));c.voice.emit('turn',finished('now','after the reload'));
 assert.equal(sentOf(c,c.first,'voice-user-turn').length,0,'held until the kept ones are back');
 release();await settleSoon();await settleSoon();
 assert.deepEqual(plain(sentOf(c,c.first,'voice-user-turn').filter(d=>d.phase==='finished').map(d=>d.text)),['before the reload','after the reload'],'in the order said');
 c.s.run('disconnect()');
});
test('A text posted straight to the room, still on its way, is ahead of a turn said meanwhile',async()=>{
 const c=await callOnRoom();const {s,voice,first}=c;
 let finish=null;
  s.context.fetch=async(path,options)=>{if(options?.method==='POST'&&path.includes('/api/presentation/text'))await new Promise(resolve=>{finish=resolve});return {ok:true,status:200,json:async()=>({messages:[],participants:[]})}};
 s.run("outboxReady=true");
 s.run("$('text-message').value='hello'");
 const sending=s.dispatch('submit',{target:s.run("$('text-composer')")});
 await settleSoon();
 assert.ok(finish,'the text is on its way');
 voice.emit('turn',started('meanwhile'));voice.emit('turn',finished('meanwhile','spoken'));
 assert.equal(sentOf(c,first,'voice-user-turn').length,0,'the turn waits behind it');
 finish();await sending;await settleSoon();
 assert.deepEqual(plain(sentOf(c,first,'voice-user-turn').map(d=>d.phase)),['started','finished'],'and goes once the text is taken');
 s.run('disconnect()');
});
test('A text the room refuses lets the turns behind it go at once',async()=>{
 const c=await callOnRoom();const {s,voice,first}=c;
 s.run("deliverText=async()=>'refused'");
 s.run("keepMessage('text','text',{thread:'a',text:'no'})");
 voice.emit('turn',started('behind'));voice.emit('turn',finished('behind','spoken'));
 assert.equal(sentOf(c,first,'voice-user-turn').length,0,'behind the text');
 s.run('flushOutbox()');await settleSoon();await settleSoon();
 assert.deepEqual(plain(sentOf(c,first,'voice-user-turn').map(d=>d.phase)),['started','finished'],'the refused text is not a barrier any more');
 s.run('disconnect()');
});
test('A turn let go of an older one that waited for another machine lets the text behind it go',async()=>{
 const c=await callOnRoom();const {s}=c;
 const delivered=[];
 s.context.__deliver=async entry=>{delivered.push(entry.payload.data.text);return 'sent'};
 s.run("deliverText=__deliver;refreshHistory=async()=>{}");
 s.run("keepMessage('user-turn','voice-user-turn',{turn_id:'old',phase:'finished',text:'x',started_at:1,ended_at:2,merged:false,timings_ms:{}});outbox.list()[0].node='another-machine'");
 s.run("keepMessage('text','text',{thread:'a',text:'after'})");
 s.run('flushOutbox()');await settleSoon();await settleSoon();
 assert.equal(s.run('outbox.list().some(e=>e.kind===\'user-turn\')'),false,'the stale turn is let go');
 assert.deepEqual(plain(delivered),['after'],'and the text is not stuck behind it');
 s.run('disconnect()');
});
test('A text posted straight to the room that hangs is stopped and retried from the queue, ahead of what was said after it; a hang-up lets go of it',async()=>{
 const fake=new Map();
 const c=await callOnRoom({timers:(fn,ms,...rest)=>{if(ms>60000)return setTimeout(fn,ms,...rest);const handle={ms};fake.set(handle,fn);return handle},clearTimers:fake});
 const {s,voice,first}=c;
 s.context.fetch=async(path,options)=>{if(options?.method==='POST'&&path.includes('/api/presentation/text'))await new Promise(()=>{});return {ok:true,status:200,json:async()=>({messages:[],participants:[]})}};
 s.run("outboxReady=true");
 s.run("$('text-message').value='hello'");
 void s.dispatch('submit',{target:s.run("$('text-composer')")});
 await settleSoon();
 assert.equal(s.run('directBarrier.size'),1);
 voice.emit('turn',started('w'));voice.emit('turn',finished('w','spoken'));
 assert.equal(sentOf(c,first,'voice-user-turn').length,0,'behind the text');
 const limit=s.run('DIRECT_TEXT_MS'),grace=s.run('DIRECT_ABORT_GRACE_MS');
 const [handle,fn]=[...fake].find(([h])=>h.ms===limit);fake.delete(handle);fn();
 // A request that ignores the abort: the barrier is let go a moment later all the same.
 const [again,release]=[...fake].find(([h])=>h.ms===grace);fake.delete(again);release();
 assert.equal(s.run('directBarrier.size'),0,'its request is let go');
 assert.equal(sentOf(c,first,'voice-user-turn').length,0,'the turn still waits behind the text, which is the older message');
 assert.equal(s.run("queuedTexts().length"),1,'and the text is kept to be tried again');
 s.run("directBarrier.add({})");
 s.run('disconnect()');
 assert.equal(s.run('directBarrier.size'),0,'a hang-up lets go of them all');
});
test('A text the room did not take waits for its backoff, and an answer of an earlier socket arms nothing',async()=>{
 const c=await callOnRoom();const {s}=c;
 let calls=0,answer='later',hold=null;
 s.context.__deliver=entry=>{calls++;return hold?new Promise(resolve=>{hold=resolve}):Promise.resolve(answer)};
 s.run("deliverText=__deliver;refreshHistory=async()=>{}");
 let now=9_000_000;s.run('resendClock=()=>'+now);
 s.run("keepMessage('text','text',{thread:'a',text:'later'});flushOutbox()");
 await settleSoon();await settleSoon();
 assert.equal(calls,1);
 s.run('flushOutbox()');s.run('flushOutbox()');await settleSoon();
 assert.equal(calls,1,'any other flush before the backoff is up does not try again');
 now+=5000;s.run('resendClock=()=>'+now);
 s.run('flushOutbox()');await settleSoon();await settleSoon();
 assert.equal(calls,2,'once it is up, it does');
 // An answer that arrives after a new socket (or a leave) arms no timer of the old call.
 s.run('resetTextBackoff()');hold=true;now+=60000;s.run('resendClock=()=>'+now);
 s.run('flushOutbox()');await settleSoon();
 assert.equal(calls,3,'in flight');
 s.run('resetTextBackoff()');
 hold("later");hold=null;
 await settleSoon();
 assert.equal(s.run('textTimer'),null,'nothing armed by the old answer');
 s.run('disconnect()');
});
test('An entry that is due again but held behind its start does not make the retry timer spin',async()=>{
 const fake=new Map();
 const c=await callOnRoom({timers:(fn,ms,...rest)=>{if(ms>60000)return setTimeout(fn,ms,...rest);const handle={ms};fake.set(handle,fn);return handle},clearTimers:fake});
 const {s,voice}=c;
 let now=3_000_000;s.run('resendClock=()=>'+now);
 voice.emit('turn',started('held'));voice.emit('turn',finished('held','words'));
 // Said once; its start is then held by the room, so a resend cannot say its end.
 s.run("relay.route=d=>d.turn_id==='held'&&d.phase==='finished'?{hold:true}:{send:d}");
 now+=5000;s.run('resendClock=()=>'+now);
 const handle=s.run('resendTimer');fake.get(handle)();
 const next=s.run('resendTimer');
 assert.ok(next&&next.ms>=100,'armed, and not for nothing at once');
 assert.ok(s.run('outbox.list().every(e=>e.resendAt>'+now+')'),'every entry waits its next backoff');
 s.run('disconnect()');
});
// ----- web#539: nothing silently lost, nothing left pending for ever -----
test('A hang-up marks the rows of the turns it could not deliver as not sent, and a full outbox refuses the newest with the same mark',async()=>{
 const c=await callOnRoom();const {s,voice}=c;
 voice.emit('turn',started('gone'));voice.emit('turn',finished('gone','never arrived'));
 assert.equal(s.run("history.find(r=>r.turn_id==='gone').delivery"),'pending');
 // The outbox is full: a new text is refused, not an older message let go; its bubble says so.
 s.run("for(let i=0;i<OUTBOX_LIMIT_FOR_TEST;i++)outbox.add({id:'fill'+i,kind:'playback',session_id:'s1',node:state.callNode,payload:{type:'voice-playback',data:{}}})".replace('OUTBOX_LIMIT_FOR_TEST',String(2000-s.run('outbox.size'))));
 assert.equal(s.run('outbox.size'),2000);
 const oldest=s.run('outbox.list()[0].id');
 s.run("queueText('fp-mac|a','refused text')");
 assert.equal(s.run("history.find(r=>r.text==='refused text').delivery"),'not_sent');
 assert.equal(s.run('outbox.size'),2000,'nothing was let go to make room');
 assert.equal(s.run('outbox.list()[0].id'),oldest);
 s.run('disconnect()');
 assert.equal(s.run("history.find(r=>r.turn_id==='gone').delivery"),'uncertain','said on a socket and never acknowledged: the room may have it');
});
test('A direct text that hangs is stopped after its time and kept in the queue under the id it had',async()=>{
 const fake=new Map();
 const c=await callOnRoom({timers:(fn,ms,...rest)=>{if(ms>60000)return setTimeout(fn,ms,...rest);const handle={ms};fake.set(handle,fn);return handle},clearTimers:fake});
 const {s}=c;
 let posted=null,aborted=false;
 s.context.fetch=(path,options)=>{
  if(options?.method==='POST'&&path.includes('/api/presentation/text')){posted=JSON.parse(options.body);return new Promise((_,reject)=>options.signal?.addEventListener('abort',()=>{aborted=true;reject(Object.assign(new Error('aborted'),{name:'AbortError'}))}))}
  return Promise.resolve({ok:true,status:200,json:async()=>({messages:[],participants:[]})});
 };
 s.run("outboxReady=true");
 s.run("$('text-message').value='slow words'");
 const sending=s.dispatch('submit',{target:s.run("$('text-composer')")});
 await settleSoon();
 assert.ok(posted,'on its way');
 const limit=s.run('DIRECT_TEXT_MS');
 const [handle,fn]=[...fake].find(([h])=>h.ms===limit);fake.delete(handle);fn();
 await sending;await settleSoon();
 assert.equal(aborted,true,'the request was stopped');
 assert.deepEqual(plain(s.run('queuedTexts().map(e=>[e.id,e.payload.data.text])')),[[posted.message_id,'slow words']],'queued under the same id, which the room takes once');
 s.run('disconnect()');
});
test('The text retry waits 1 s, 2 s, 5 s, 10 s and then 15 s each time, and a new socket starts it again at 1 s',async()=>{
 const c=await callOnRoom();const {s}=c;
 let calls=0;
 s.context.__deliver=()=>{calls++;return Promise.resolve('later')};
 s.run("deliverText=__deliver;refreshHistory=async()=>{}");
 let now=7_000_000;const clock=()=>s.run('resendClock=()=>'+now);clock();
 const tick=async()=>{s.run('flushOutbox()');await settleSoon();await settleSoon()};
 s.run("keepMessage('text','text',{thread:'a',text:'later'})");
 const waits=[];
 for(let i=0;i<6;i++){
  await tick();
  assert.equal(calls,i+1,'tried');
  const wait=s.run('textDue')-now;waits.push(wait);
  now+=wait-1;clock();await tick();
  assert.equal(calls,i+1,'not a millisecond early');
  now+=1;clock();
 }
 assert.deepEqual(plain(waits),[1000,2000,5000,10000,15000,15000]);
 s.run('resetTextBackoff()');
 await tick();
 assert.equal(s.run('textDue')-now,1000,'a new socket starts again at 1 s');
 s.run('disconnect()');
});

test('A provider with a key that is unreachable only until its first listing lands is read again in the background',async()=>{
 const {s,engine}=settingsPage();
 await engine.setCredential('elevenlabs','xi-1');
 const listed=CATALOGS.find(c=>c.id==='elevenlabs');let reads=0;
 const cold=CATALOGS.map(c=>c.id==='elevenlabs'?{...c,status:{stale:false,reason:{code:'provider-unreachable',params:{}}},models:[]}:c);
 engine.catalogs=async()=>CATALOGS.length&&(++reads<3?cold:[...CATALOGS.filter(c=>c.id!=='elevenlabs'),{...listed,status:{stale:false},models:[{id:'eleven_flash_v2_5',family:'eleven',capabilities:['tts'],languages:['es'],voices:[],installed:true,builds:[]}]}]);
 const waits=[],due=[];const realSetTimeout=s.context.setTimeout;s.context.setTimeout=(fn,ms,...rest)=>{if(ms>2000||ms<1000)return realSetTimeout(fn,ms,...rest);waits.push(ms);due.push(fn);return due.length};
 s.run("$('settings-open').onclick()");
 await settleSoon();
 assert.equal(s.run('roomStore.getState().facts.voiceCatalogue.checking'),true,'the transient state is shown as checking');
 for(let i=0;i<2;i++){due.shift()();await settleSoon()}
 assert.equal(s.run('roomStore.getState().facts.voiceCatalogue.checking'),false);
 assert.deepEqual(plain(s.run("voiceCatalogue.catalogs.find(c=>c.id==='elevenlabs').models.map(m=>m.id)")),['eleven_flash_v2_5']);
 assert.deepEqual(waits,[1000,2000],'the pause grows');
});
test('In an app that holds the call link, the call opens through it and never opens a websocket of its own',async()=>{
 const s=setup(),opened=[];
 s.context.WebSocket=class{constructor(){throw new Error('the page opened its own socket')}};
 const socket={readyState:0,sent:[],closes:[],onopen:null,onmessage:null,onerror:null,onclose:null,send(text){this.sent.push(JSON.parse(text))},close(...args){this.closes.push(args);this.readyState=3}};
 s.context.window.__sidevoiceHost={host:{callLink:{open:(url,protocols)=>{opened.push([url,[...protocols]]);return socket}}}};
 const joining=s.run('joinRoom(connectEpoch,{})');
 assert.equal(opened.length,1);
 assert.equal(opened[0][0],'wss://room.example/api/presentation/ws');
 assert.equal(opened[0][1][0],'sidevoice');
 assert.ok(opened[0][1][1].startsWith('sidevoice.token.'));
 socket.readyState=1;socket.onopen();
 assert.equal(socket.sent[0].type,'client-ready','the hello goes through the app');
 socket.onmessage({data:JSON.stringify({type:'voice-session',data:{session_id:'s2',resumed:false,resume:{token:'r',seconds:60}}})});
 const session=await joining;
 assert.equal(session.session_id,'s2');
 assert.equal(s.run('state.ws'),socket);
 // What the outbox sends goes over the app's socket, which the page reads as open.
 s.run("reportClientError({kind:'test',message:'x'})");
 assert.equal(socket.sent.at(-1).type,'voice-client-error');
 // Leaving the page parks the call: a close without a code, never a hang-up (1000), whoever holds the socket.
 s.handlers.beforeunload();
 assert.deepEqual(socket.closes,[[]]);
});

// ----- a call the page lost is joined again by itself (sidevoice-desktop's `rejoin` command) -----
test('The turns the app carried over are said to the room as turns of the call, once it is joined again',async()=>{
 const c=await callOnRoom();const {s,first}=c;
 s.run("sayCarriedTurns(carriedTurnEvents([{turn_id:'c1',text:'Hola de nuevo',language:'es',started_at:5,ended_at:9},{turn_id:'c2',text:'  '}]),'fp-mac|a')");
 assert.deepEqual(plain(sentOf(c,first,'voice-user-turn').map(d=>[d.phase,d.turn_id,d.offline,d.session_id])),[['started','c1',null,'s1'],['finished','c1',null,'s1']],'a normal start and end, none for what had no words');
 assert.equal(turnSent(c,first,'c1','finished')[0].text,'Hola de nuevo');
 assert.equal(s.run('history.at(-1).text'),'Hola de nuevo');
 // Said to another conversation than the one the call is on, they are not said here.
 s.run("people=[...people,{node:'fp-mac',thread_id:'z',title:'Z',available:true,reach:{state:'listening'}}]");
 s.run("sayCarriedTurns(carriedTurnEvents([{turn_id:'c3',text:'Otra'}]),'fp-mac|z')");
 assert.equal(turnSent(c,first,'c3','finished').length,0);
 await s.run('toggleCall')();
});
test('A rejoin never touches a call that is on already',async()=>{
 const c=await callOnRoom();const {s,sockets}=c;
 await s.run('window.sidevoiceActions.rejoinCall')({threadId:'fp-mac|a',turns:[{turn_id:'c1',text:'Hola'}]});
 assert.equal(sockets.length,1,'no second join');
 assert.equal(s.run('state.sessionId'),'s1');
 await s.run('toggleCall')();
});
test('A rejoin joins the call as a join does, saying «reconnecting» the whole way',async()=>{
 const next=setup(),{sockets}=joining(next);
 const lines=[];
 next.run("roomStore.subscribe(()=>{})");
 const done=next.run('window.sidevoiceActions.rejoinCall')({threadId:'fp-mac|t-1',turns:[]});
 const socket=await firstSocket(sockets);socket.readyState=1;socket.onopen();
 lines.push(next.run('state.joinStep'));
 socket.onmessage({data:JSON.stringify({type:'voice-session',data:{session_id:'s1',resume:{token:'tok-b',seconds:60},resumed:false}})});
 await done;
 assert.deepEqual(lines,['reconnect']);
 assert.equal(next.run('sessionId'),'s1','the call is on again');
 assert.equal(next.run('state.connecting'),false);
});

// ----- a call the page lost: the turns follow the call, not the page -----
test('A rejoin the room refuses is a failed join: the call is over and the turns are not kept for later',async()=>{
 const next=setup({strictDOM:true});
 const room=joining(next,{admission:{admitted:false,reason:'room_is_full',message:'full',clients:8,max:8}});
 const done=next.run('window.sidevoiceActions.rejoinCall')({threadId:'fp-mac|t-1',turns:[{turn_id:'c1',text:'Hola'}]});
 const socket=await firstSocket(room.sockets);socket.onerror();socket.onclose({code:1006});
 await done;
 assert.equal(next.run('state.ws'),null);
 assert.equal(next.run('pendingCarried'),null,'nothing waits for a call that is over');
 assert.notEqual(next.run('state.joinFailure'),'');
});
test('A rejoin whose room is away keeps the turns until the call reconnects, and drops them if the person hangs up',async()=>{
 const turns=[{turn_id:'c1',text:'Hola',started_at:1,ended_at:2}];
 const gone=setup({strictDOM:true});
 const away=joining(gone,{admission:'unreachable'});
 const done=gone.run('window.sidevoiceActions.rejoinCall')({threadId:'fp-mac|t-1',turns});
 const lost=await firstSocket(away.sockets);lost.onerror();lost.onclose({code:1006});
 await done;
 assert.equal(gone.run('state.reconnecting'),true);
 assert.equal(gone.run('pendingCarried.carried.length'),1,'kept while the call reconnects');
 await gone.run('toggleCall')();
 assert.equal(gone.run('pendingCarried'),null,'a hang-up ends them');
});
test('A rejoin never opens the pairing dialog by itself',async()=>{
 const s=setup({paired:false});
 await s.run('window.sidevoiceActions.rejoinCall')({threadId:'fp-mac|a',turns:[{turn_id:'c1',text:'Hola'}]});
 assert.equal(s.run('roomStore.getState().facts?.pairingOpen??state.pairingOpen'),false);
 assert.equal(s.run('pendingCarried'),null);
});
test('A rejoin on a call the person joined by themselves merges the turns on the same conversation and drops them on another',async()=>{
 const c=await callOnRoom();const {s,first}=c;
 await s.run('window.sidevoiceActions.rejoinCall')({threadId:'fp-mac|a',turns:[{turn_id:'m1',text:'Merged'}]});
 assert.equal(turnSent(c,first,'m1','finished')[0].text,'Merged');
 await s.run('window.sidevoiceActions.rejoinCall')({threadId:'fp-mac|z',turns:[{turn_id:'m2',text:'Elsewhere'}]});
 assert.equal(turnSent(c,first,'m2','finished').length,0);
 assert.equal(s.run('pendingCarried'),null);
 await s.run('toggleCall')();
});
test('A carried turn whose start the old page had told goes as its end only, never a second start',async()=>{
 const c=await callOnRoom();const {s,first}=c;
 s.run("sayCarriedTurns(carriedTurnEvents([{turn_id:'t1',text:'Hola',started_at:5,ended_at:9,started_told:true}]),'fp-mac|a')");
 assert.equal(turnSent(c,first,'t1','started').length,0);
 assert.equal(turnSent(c,first,'t1','finished')[0].offline,true,'words said while away');
 await s.run('toggleCall')();
});
test('The app giving a lost call up ends it on the page with the words of a call that could not be resumed',async()=>{
 const s=setup({strictDOM:true});
 s.run('window.sidevoiceActions.callLost()');
 assert.equal(s.run('roomStore.getState().callEnded?.detail??state.callEnded?.detail'),"The call couldn't be resumed.");
});
test('The app aborting a rejoin (the person hung up meanwhile) ends the join and a late joined report starts nothing',async()=>{
 const turns=[{turn_id:'c1',text:'Hola',started_at:1,ended_at:2}];
 const next=setup({strictDOM:true});
 const room=joining(next);
 const done=next.run('window.sidevoiceActions.rejoinCall')({threadId:'fp-mac|t-1',turns});
 const socket=await firstSocket(room.sockets);socket.readyState=1;socket.onopen();
 next.run('window.sidevoiceActions.abortRejoin()');
 socket.onmessage({data:JSON.stringify({type:'voice-session',data:{session_id:'s1',resume:{token:'tok-b',seconds:60},resumed:false}})});
 await done;
 assert.equal(next.run('state.ws'),null,'no call is on');
 assert.equal(next.run('pendingCarried'),null,'nothing carried is said');
 // With no rejoin under way it does nothing.
 next.run('window.sidevoiceActions.abortRejoin()');
});
test('The text box keeps its normal placeholder while a spoken message is being transcribed',()=>{
 const s=setup();
 s.run("outboxReady=true;ws={};roomBinding.binding_id='binding-a';updateComposer()");
 const box=s.elements.get('text-message');
 assert.equal(box.placeholder,'Send a message');
 s.run("keepMessage('user-turn','voice-user-turn',{type:'voice-user-turn',data:{phase:'started',turn_id:'t1',revision:1,thread_id:'a',session_id:'s'}});updateComposer()");
 assert.equal(s.run("outbox.list().some(entry=>entry.kind==='user-turn')"),true,'the spoken turn is held');
 assert.equal(s.run("takesTextNow(composerFor())"),false,'typed text still queues behind it');
 assert.equal(box.placeholder,'Send a message','but the placeholder is the same');
 s.run("queueText(composerFor(),'hola');updateComposer()");
 assert.equal(box.placeholder,'Send a message','typed text queued: same placeholder');
 s.run("roomStore.patch({participants:[{threadId:composerFor(),reach:'offline'}]});updateComposer()");
 assert.equal(box.placeholder,'Send a message','offline: same placeholder');
 s.run("ws=null;reconnecting=false;updateComposer()");
 assert.equal(box.disabled,true);
 assert.equal(box.placeholder,'Send a message','disabled: same placeholder');
});

// ----- renaming a conversation (sidevoice-web#158; sidevoice-core `/api/presentation/rename`) -----
/** A machine with one conversation `a` ("Old name") that the page has asked for, and every request to it, rename answers held to the test's hand. */
async function renamingRoom(){
 const node=await fakeNode();node.tokens.add('tok-1');node.people=[{thread_id:'a',title:'Old name',available:true}];
 const s=setup({paired:false,stored:{pairings:[pairingOf(node,{})]}});s.context.__fp=node.fp;
 s.run("const link=linkOf(__fp);link.base='http://127.0.0.1:8768';link.reach='ok';publishLinks()");
 const net=network({at:{'http://127.0.0.1:8768':node}});
 const renames=[];
 s.context.fetch=(url,init={})=>{
  if(!url.endsWith('/api/presentation/rename'))return net.get(url,init);
  const body=JSON.parse(init.body),held={body,answer:null,signal:init.signal};
  renames.push(held);
  return new Promise((resolve,reject)=>{
   held.ok=title=>{node.people=node.people.map(p=>p.thread_id===body.thread_id?{...p,title}:p);resolve({ok:true,status:200,json:async()=>({status:'renamed',title})})};
   held.refuse=(status,detail)=>resolve({ok:false,status,json:async()=>({detail})});
   held.fail=error=>reject(error);
   held.answer=resolve;
   init.signal?.addEventListener?.('abort',()=>reject(Object.assign(new Error('aborted'),{name:'AbortError'})));
  });
 };
 await s.run('refreshPeople(__fp)');
 const titles=()=>plain(s.run('roomStore.getState().participants.map(p=>p.title)'));
 const rename=(title,thread='a')=>s.run('window.sidevoiceActions.renameParticipant')(node.fp+'|'+thread,title);
 return {s,node,net,renames,titles,rename};
}

test('A rename shows at once, is asked of the machine trimmed, and is the machine\'s name once it answers',async()=>{
 const {s,node,net,renames,titles,rename}=await renamingRoom();
 assert.deepEqual(titles(),['Old name']);
 const done=rename('  New   name ');
 await Promise.resolve();
 assert.equal(renames.length,1);
 assert.deepEqual(renames[0].body,{thread_id:'a',title:'New name'});
 assert.equal(net.asked.at(-1).auth,'Bearer tok-1','the device\'s own token goes with it');
 assert.deepEqual(titles(),['New name'],'at once, before the machine has answered');
 // A poll that was asked before the room had the name says the old one: it does not take the new one off the row.
 await s.run('refreshPeople(__fp)');
 assert.deepEqual(titles(),['New name'],'a poll while it is on its way does not undo it');
 const before=net.asked.length;
 renames[0].ok('New name');
 await done;
 assert.deepEqual(titles(),['New name']);
 assert.ok(net.asked.slice(before).some(r=>r.url.includes('/api/presentation/participants')),'the machine is asked for its conversations again at once');
 assert.equal(s.run('linkOf(__fp).renaming.size'),0);
});

test('The name on the row is the machine\'s answer, however it cleaned what was sent',async()=>{
 const {s,renames,titles,rename}=await renamingRoom();
 const done=rename('Name');
 await Promise.resolve();
 renames[0].ok('Name (cleaned)');
 await done;
 assert.deepEqual(titles(),['Name (cleaned)']);
});

test('A refused rename puts the old name back and says why in this page\'s words, never the machine\'s sentence',async()=>{
 const {s,renames,titles,rename}=await renamingRoom();
 const bn=bannerOf(s);
 let done=rename('Nope');
 await Promise.resolve();
 assert.deepEqual(titles(),['Nope']);
 renames[0].refuse(400,{key:'room.title_invalid',message:'Ein Name braucht 1 bis 80 Zeichen.'});
 await done;
 assert.deepEqual(titles(),['Old name'],'the old name is back');
 assert.equal(s.run('linkOf(__fp).renaming.size'),0);
 assert.match(bn.now(),/A name needs 1 to 80 characters, with no hidden or control characters\./);
 assert.doesNotMatch(bn.now().replace(/"details":"[^"]*"/,''),/Ein Name/,'the machine\'s own sentence is only behind Details');
 // The conversation is gone from the machine (404), or it could not be saved (500).
 done=rename('Again');await Promise.resolve();
 renames[1].refuse(404,{key:'room.thread_unknown',message:'That conversation was not found.'});
 await done;
 assert.match(bn.now(),/no longer has that conversation/);
 done=rename('Again');await Promise.resolve();
 renames[2].refuse(500,{key:'room.state_save_failed',message:'could not save'});
 await done;
 assert.match(bn.now(),/could not save the change/);
 assert.deepEqual(titles(),['Old name']);
});

test('A rename that never gets a proper answer (an older machine with no such route, a dropped connection) goes back and says so',async()=>{
 const {s,renames,titles,rename}=await renamingRoom();
 const bn=bannerOf(s);
 let done=rename('Nope');await Promise.resolve();
 renames[0].answer({ok:false,status:404,json:async()=>{throw new SyntaxError('Unexpected end of JSON input')}});
 await done;
 assert.deepEqual(titles(),['Old name']);
 assert.match(bn.now(),/Could not rename the conversation\./);
 done=rename('Nope');await Promise.resolve();
 renames[1].fail(new TypeError('Failed to fetch'));
 await done;
 assert.deepEqual(titles(),['Old name']);
 assert.match(bn.now(),/Could not rename the conversation\./);
});

test('A name the machine would refuse is never sent, and nothing changes',async()=>{
 const {s,renames,titles,rename}=await renamingRoom();
 for(const bad of ['','   ','a'.repeat(81),'bell\u0007'])await rename(bad);
 assert.equal(renames.length,0);
 assert.deepEqual(titles(),['Old name']);
 await s.run('window.sidevoiceActions.renameParticipant')('nobody|zzz','Name');
 assert.equal(renames.length,0,'a conversation this page does not hold is not asked about');
});

test('A machine that cannot be reached is not asked: the row keeps its name and the page says why',async()=>{
 const {s,renames,titles,rename}=await renamingRoom();
 const bn=bannerOf(s);
 s.run("linkOf(__fp).base=null");
 await rename('Name');
 assert.equal(renames.length,0);
 assert.deepEqual(titles(),['Old name']);
 assert.match(bn.now(),/not connected right now/);
});

test('A second rename of the same conversation owns the row and the banner: the first one refused later puts nothing back and says nothing',async()=>{
 const {s,node,renames,titles,rename}=await renamingRoom();
 const bn=bannerOf(s);
 const first=rename('First');await Promise.resolve();
 const second=rename('Second');await Promise.resolve();
 assert.deepEqual(titles(),['Second']);
 renames[1].ok('Second');
 await second;
 renames[0].refuse(500,{key:'room.state_save_failed',message:'x'});
 await first;
 assert.equal(node.people[0].title,'Second');
 assert.deepEqual(titles(),['Second']);
 assert.doesNotMatch(bn.all(),/could not save the change|Could not rename/,'the row is right, so no banner says a rename failed');
});

const aborted=()=>Object.assign(new Error('aborted'),{name:'AbortError'});
test('A rename is not waited for for ever: its request carries a signal the page aborts after its wait',async()=>{
 const {renames,rename}=await renamingRoom();
 const done=rename('Slow');await Promise.resolve();
 assert.equal(renames[0].signal?.aborted,false);
 renames[0].fail(aborted());
 await done;
});

test('A rename whose answer never came, though the machine took it, keeps the new name and says nothing',async()=>{
 const {s,node,renames,titles,rename}=await renamingRoom();
 const bn=bannerOf(s);
 const done=rename('Slow');await Promise.resolve();
 assert.deepEqual(titles(),['Slow']);
 node.people=[{thread_id:'a',title:'Slow',available:true}];
 renames[0].fail(aborted());
 await done;
 assert.deepEqual(titles(),['Slow'],'what the machine lists is the name');
 assert.doesNotMatch(bn.all(),/Could not rename/,'no error for a rename the room has');
 assert.equal(s.run('linkOf(__fp).renaming.size'),0);
});

test('A rename whose answer never came, and that the machine did not take, goes back and says so once the machine has been read',async()=>{
 const {s,renames,titles,rename}=await renamingRoom();
 const bn=bannerOf(s);
 const done=rename('Slow');await Promise.resolve();
 renames[0].fail(aborted());
 await done;
 assert.deepEqual(titles(),['Old name']);
 assert.match(bn.now(),/Could not rename the conversation\./);
 assert.equal(s.run('linkOf(__fp).renaming.size'),0);
});

test('A rename whose answer never came, with the machine out of reach to be read, goes back and says so',async()=>{
 const {s,renames,titles,rename}=await renamingRoom();
 const bn=bannerOf(s);
 const done=rename('Slow');await Promise.resolve();
 assert.deepEqual(titles(),['Slow']);
 s.run("linkOf(__fp).base=null");
 renames[0].fail(new TypeError('Failed to fetch'));
 await done;
 assert.deepEqual(titles(),['Old name']);
 assert.match(bn.now(),/Could not rename the conversation\./);
});

test('A rename with no answer and another rename after it: the later one owns the row and the banner',async()=>{
 const {s,node,renames,titles,rename}=await renamingRoom();
 const bn=bannerOf(s);
 const first=rename('First');await Promise.resolve();
 const second=rename('Second');await Promise.resolve();
 renames[1].ok('Second');
 await second;
 renames[0].fail(aborted());
 await first;
 assert.equal(node.people[0].title,'Second');
 assert.deepEqual(titles(),['Second']);
 assert.doesNotMatch(bn.all(),/Could not rename/);
});

test('A renamed conversation keeps its name in the cards this device remembers while its machine does not answer',async()=>{
 const {s,renames,rename}=await renamingRoom();
 const done=rename('Kept');await Promise.resolve();
 renames[0].ok('Kept');
 await done;
 assert.equal(JSON.parse(s.saved['sidevoice.conversation-cards.v1']).find(card=>card.thread_id==='a').title,'Kept');
});

test('A machine\'s addresses are edited in place and persisted; a new one is kept only once it proves the machine, and no token goes before that',async()=>{
 const node=await fakeNode(),squatter=await fakeNode('squatter');node.tokens.add('tok-1');
 const s=setup({paired:false,stored:{pairings:[pairingOf(node,{urls:['https://mac.example','http://127.0.0.1:8768']})]}});s.context.__fp=node.fp;
 const net=network({at:{'https://mac.example':node,'https://nas.example':node,'https://home.example':node,'https://proxy.example':squatter}});s.context.fetch=net.get;
 // Proven: kept, after the first address, persisted where the pairing is kept.
 const added=await s.run("addMachineAddress(__fp,'nas.example')");
 assert.deepEqual(plain(added),{url:'https://nas.example'});
 assert.deepEqual(plain(stored(s).pairings[0].urls),['https://mac.example','http://127.0.0.1:8768','https://nas.example']);
 // Not proven (somebody else answers): refused, and nothing is kept anywhere, not even apart.
 await assert.rejects(s.run("addMachineAddress(__fp,'proxy.example')"),{code:'machine-untrusted'});
 assert.equal(stored(s).pairings[0].urls.includes('https://proxy.example'),false);
 assert.equal(JSON.stringify(stored(s)).includes('unproven'),false,'no unproven field anywhere');
 // No token went to the address that is not the machine.
 await settleSoon();
 assert.ok(net.asked.filter(r=>r.url.startsWith('https://proxy.example')).every(r=>r.auth==null&&r.url.includes('/api/device/identity')),'the one that is not the machine is only asked who it is');
 assert.ok(net.asked.filter(r=>r.url.startsWith('https://nas.example')&&r.auth==null).every(r=>r.url.includes('/api/device/identity')),'a new address is asked who it is before anything');
 // Edited in place: same position in the list.
 await s.run("addMachineAddress(__fp,'https://home.example',{replacing:'https://nas.example'})");
 assert.deepEqual(plain(stored(s).pairings[0].urls),['https://mac.example','http://127.0.0.1:8768','https://home.example']);
 // Removed; the last one the person can see is refused.
 await s.run("addMachineAddress(__fp,'nas.example')");
 await s.run("removeMachineAddress(__fp,'https://nas.example')");
 await s.run("removeMachineAddress(__fp,'https://home.example')");
 await assert.rejects(s.run("removeMachineAddress(__fp,'https://mac.example')"),{code:'address-last'});
 assert.deepEqual(plain(stored(s).pairings[0].urls),['https://mac.example','http://127.0.0.1:8768']);
 // The view shows them without loopback.
 assert.deepEqual(plain(s.run('roomStore.getState().machines[0].addresses')),['https://mac.example']);
});

test('A machine behind a proxy that does not pass its name on is refused as host-mismatch, saying both names, and nothing is kept',async()=>{
 const node=await fakeNode();node.tokens.add('tok-1');
 const s=setup({paired:false,stored:{pairings:[pairingOf(node,{urls:['https://mac.example'],last_url:'https://mac.example'})]}});s.context.__fp=node.fp;
 const behind=await fakeNode();Object.assign(behind,{public_key:node.public_key,fp:node.fp,signHost:node.signHost,tokens:node.tokens,sees:()=>'internal.lan'});
 const net=network({at:{'https://mac.example':node,'https://proxy.example':behind}});s.context.fetch=net.get;
 await assert.rejects(s.run("addMachineAddress(__fp,'proxy.example')"),{code:'host-mismatch',signedHost:'internal.lan',usedHost:'proxy.example'});
 assert.equal(stored(s).pairings[0].urls.includes('https://proxy.example'),false,'nothing is kept');
 await settleSoon();
 assert.ok(net.asked.filter(r=>r.url.startsWith('https://proxy.example')).every(r=>r.auth==null&&r.url.includes('/api/device/identity')),'the proxy is only asked who it is');
});

test('Undo restores the exact entry removed, in its place and with its last-answered mark, without asking the machine again',async()=>{
 const node=await fakeNode();node.tokens.add('tok-1');
 const s=setup({paired:false,stored:{pairings:[pairingOf(node,{urls:['https://a.example','http://127.0.0.1:8768','https://b.example','https://c.example'],last_url:'https://b.example'})]}});s.context.__fp=node.fp;
 // Only b answers: removing it, nothing else takes the last-answered mark meanwhile.
 const net=network({at:{'https://b.example':node}});s.context.fetch=net.get;
 const before=plain(stored(s).pairings[0]);
 const removed=await s.run("removeMachineAddress(__fp,'https://b.example')");
 assert.deepEqual(plain(removed),{url:'https://b.example',index:2,last:true});
 assert.equal(stored(s).pairings[0].urls.includes('https://b.example'),false);
 assert.equal(stored(s).pairings[0].last_url,undefined);
 // Nothing is proven again: no request to the address goes out for the restoration itself.
 await settleSoon();
 const asked=net.asked.length;
 s.context.__removed=removed;
 await s.run("restoreMachineAddress(__fp,__removed)");
 assert.deepEqual(plain(stored(s).pairings[0]),before,'the stored entry is exactly as it was');
 assert.ok(net.asked.slice(asked).every(r=>r.auth==null),'no token goes anywhere');
});

test('A reconnection writing last_url during an edit does not lose either',async()=>{
 const node=await fakeNode();node.tokens.add('tok-1');
 const s=setup({paired:false,stored:{pairings:[pairingOf(node,{urls:['https://mac.example']})]}});s.context.__fp=node.fp;
 s.context.fetch=network({at:{'https://mac.example':node,'https://nas.example':node}}).get;
 await Promise.all([s.run("addMachineAddress(__fp,'nas.example')"),s.run("keepPairings(current=>withLastUrl(current,__fp,'https://mac.example'))")]);
 const pairing=stored(s).pairings[0];
 assert.deepEqual(plain(pairing.urls),['https://mac.example','https://nas.example']);
 assert.equal(pairing.last_url,'https://mac.example');
 // An address no longer listed is not remembered as the one that answered last.
 await s.run("keepPairings(current=>withLastUrl(current,__fp,'https://gone.example'))");
 assert.equal(stored(s).pairings[0].last_url,'https://mac.example');
});
test('Revoked while an address is being tried: nothing is kept and the person is told',async()=>{
 const node=await fakeNode();node.tokens.add('tok-1');
 const s=setup({paired:false,stored:{pairings:[pairingOf(node,{urls:['https://mac.example']})]}});s.context.__fp=node.fp;
 s.context.fetch=network({at:{'https://mac.example':node,'https://nas.example':node}}).get;
 const adding=s.run("addMachineAddress(__fp,'nas.example')");
 await s.run("keepPairings(current=>revokedPairing(current,__fp))");
 await assert.rejects(adding,{code:'pairing-unavailable'});
 assert.deepEqual(plain(stored(s).pairings[0].urls),['https://mac.example']);
});
