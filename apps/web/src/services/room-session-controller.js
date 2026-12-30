import {createRoomSessionStore,speechSegment,recordReceipt,recordReply,RECONNECT_GRACE_MS,noMachine,reachNote,unreached,conversationKey,conversationOf,personKey,focusedThread,viewedThread as viewedOf,reachOf,NO_VIEW} from '../state/room-session-state.js';
import {pageTarget,targetAnswers,routeUrl,callSocketUrl,isNodePath,askTarget} from './rendezvous.js';
import {projectPairings,withPairing,withoutPairing,revokedPairing,pairingSummary,candidateBases,firstProven,hostMismatchOf,redeemPairingCode,withLastUrl,proveNewAddress,withAddressList,withoutAddress,withRestoredAddress,withoutPlainAddresses,reachableRevokes,answeredInstead,pairingError,VERIFIED_FOR_MS} from './device-pairing.js';
import {normalizeLocalHostPairing,localHostLocator} from './desktop-host.ts';
import {host as pageHost} from '../host/index.ts';
import {createHostAgentsController} from './host-agents.ts';
import {isHostPath} from './host-path.ts';
import {withoutLost} from './audio-choice.ts';
import {currentDeviceName} from '../state/device-name.ts';
import {translator,setUiLanguage,onUiLanguage,uiLanguage,UI_LANGUAGES} from '../i18n/translator.ts';
import {voiceFailure,roomFailure,worded,errorLine} from '../features/settings/error-message.ts';
import {failureCode} from './failure-code.js';
import {createReachLog,reachOutcome} from './reach-log.js';
import {logCallEnd,logCallParked,logCallRejoin} from './call-end.js';
import {carriedTurnEvents} from './carried-turns.js';
import {probeSiteStorage} from './site-storage.js';
import {tryTranscription,tryVoice,tryEndOfTurn} from './voice-trial.js';
import {systemLanguage,SPEECH_LANGUAGES} from './system-language.js';
import {createOutbox,resendDelay} from './outbox.js';
import {readCallPreferences,withSpeakingStyle,subscribeCallPreferences} from './call-preferences.ts';
import {primeThinkingSound} from './thinking-sound.ts';
import {clampDeviceName,deviceNameProblem} from './device-name-rules.js';
import {normalizeConversationTitle,conversationTitleProblem} from './conversation-title.js';
import {readDeleteUnused,writeDeleteUnused,staleModels} from './model-housekeeping.js';
import {readVoiceSettings,writeVoiceSettings,editVoiceSettings,recommendationLanguages,recommendedPatch,recommendedSetupPatch,installTarget,modelToInstall,keepsVoiceSettings,defaultVoiceSettings,remoteProviders,voiceSettingsHere,voiceSettingsToLoad,endOfTurnModel,readyVoiceSettings,modelReady,voiceHalves,voiceInput,voiceOutput} from './voice-settings.js';
import {createInstallQueue} from './voice-install-queue.ts';
import {createTurnRelay} from './turn-relay.js';
import {turnMessage,playbackReport,sayingRange} from './voice-room.js';
import {replyEligibility} from './reply-eligibility.js';
import {playbackHearing,writtenReplyHearing} from './reply-hearing-policy.js';
import {refusalError,shouldRejoin,DEVICE_ABSENT} from './refusals.js';
import {followWorking} from './working-clock.ts';
import {holdPressed} from '../state/shortcuts.ts';
import {rememberServiceVersion} from './service-version.ts';
import {watchAudioDeviceRefresh} from './audio-device-refresh.ts';
import {createMicrophoneAccess} from './microphone-access.ts';
import {audioDiagnostics} from './audio-diagnostics.ts';
// `readyState` of an open call socket, a browser's or an app's (host `CallSocket`).
const SOCKET_OPEN=1;
// Always-on audio facts for sidevoice-web#341: it only watches getUserMedia, the audio contexts and devicechange.
const audioLog=audioDiagnostics();
let lastMicLevel=0,lastPlaybackLevel=0;
const roomStore=window.sidevoiceUI?.store||createRoomSessionStore();
const state=roomStore.facts;
// What this browser speaks in a call: the language of its system, among those the voice handles.
roomStore.patch({speechLanguage:systemLanguage(SPEECH_LANGUAGES),inApp:pageHost().voice.runs==='app'});
// Whether this browser lets the page keep anything: when it does not, one message says so, rather than each store
// failing on its own (`site-storage.js`).
void probeSiteStorage().then(probe=>roomStore.patch({storageBlocked:probe.blocked}),()=>{});
// Browser room orchestration. Loaded once after React mounts the stable UI shell.
const $=id=>document.getElementById(id);
// The room's error above the stage: a failure as people read it (`ErrorMessage`, error-message.ts), never a raw text.
function setRoomError(message){const value=message||null;if(window.sidevoiceUI)window.sidevoiceUI.setBootError(value);else $("error").textContent=value?typeof value==='string'?value:errorLine(value):""}
/* One quiet line from the tap until this browser is in the room, naming the step the join is on.
 * It reuses the events that already existed — the voice starting, the room's hello, the conversation this tab goes
 * back to — and measures nothing of its own. A step that fails leaves its reason, and what to do about it, in the
 * same place. */
function joinStatus(step,{detail='',progress=null,subject=''}={}){roomStore.patch({joinStep:step,joinFailure:'',joinFailureDetails:'',joinDetail:detail?String(detail).slice(0,80):'',joinProgress:progress==null?null:Number(progress),joinSubject:subject})}
function clearJoinStatus(){roomStore.patch({joinStep:null,joinFailure:'',joinFailureDetails:'',joinDetail:'',joinProgress:null,joinSubject:''})}
// A join that failed, in words (`ErrorMessage`): its sentence on the join line, what was raw about it behind Details.
// `ended`: the call ended by itself, as it should (nobody there): said as a notice, not as a failure.
function failJoin(message,{ended=false}={}){roomStore.patch({joinStep:null,joinEnded:ended,joinFailure:message?errorLine(message):'',joinFailureDetails:message?.details||'',joinDetail:'',joinProgress:null,joinSubject:''})}
// Why a call ended without the person ending it, for the desktop card's exit notice (FLOATING-CARD-SPEC FC7): idle,
// its machine gone (`detail`: the conversation's title) or refused (`detail`: the sentence the join line shows). Said
// before the call ends, so the snapshot that says the call is over already says why; cleared as a call starts; a hang-up
// never sets it.
function callEndedBy(reason,detail){roomStore.patch({callEnded:{reason,detail:detail||''}})}
// What this tab already calls the conversation it is going back to; the room is not asked again for a title.
// As every surface shows it: as the room sends it.
function conversationTitle(id){const p=state.people.find(p=>personKey(p)===id);return p?.title||state.history.find(r=>r.thread===id)?.name||''}
/* What failed in the voice, its models or the room, as the person reads it (error-message.ts): a known code in the
 * words the bundles give it, any other one a generic line about what failed — never the engine's, the browser's or a
 * machine's own text, which goes behind Details with the code. A provider's own words, when it is the one refusing,
 * follow the sentence. `what` names what failed. */
// The call's own error rides on every refresh: it is said once, so closing it keeps it closed. It is said again when the
// error differs, a join starts (the retry) or the audio devices change.
let sayCallError=null;
function raiseCallError(call){if(!call?.error){sayCallError=null;return}const key=`${call.id}:${JSON.stringify(call.error)}`;if(key===sayCallError)return;sayCallError=key;setRoomError(roomError(call.error,'call'))}
function voiceError(error,what='voice'){return voiceFailure(error,{what,inApp:!!state.inApp,t:translator()})}
function roomError(error,what='room',generic){return roomFailure(error,{what,generic,t:translator()})}
// A sentence of this page's bundle, as a failure.
const bundled=(key,params)=>({text:translator()(key,params)});
function joinError(step,error){return step==='voice'?voiceError(error):roomError(error)}
// A failure of the voice handed to the interface: its code kept (for what the interface does about it), its words
// with it (`words`, what error-message.ts says of it).
function voiceRefused(error,what='voice'){const words=voiceError(error,what);return Object.assign(Error(words.text),{code:failureCode(error,''),words})}
// A download of a model that failed, as the slot's install says it (`voiceInstall`): its sentence, and its Details.
function installFailure(error){const words=voiceError(error,'download');return {error:errorLine(words),details:words.details||''}}

// The room holds several browsers at once, so every question this page asks the
// room carries its own session: the answer is about this browser and no other. Only the call's machine knows it.
function roomQuery(path,fp=state.callNode){return state.sessionId&&fp===state.callNode?path+(path.includes('?')?'&':'?')+'session_id='+encodeURIComponent(state.sessionId):path}
/* Where each request goes (`rendezvous.js`, `device-pairing.js`): a conversation's, the call and this device's own
 * pairing to the machine it belongs to. Every paired machine is reached at once, each at its
 * own node base: an address that proved — with the key pinned when pairing — that it is that machine. Until one has
 * there is none, null, and nothing of that machine is asked: every such request carries that pairing's token. */
const target=pageTarget();
// What a machine is asked with, wherever it is: the host's way to it (an app's checks that the other end is that machine before
// it says anything). Every request that carries a pairing's token or secret goes by it, but for this computer's own core's.
// This computer's own core is no other machine: the page asks it itself, at the address the app gave for this launch alone.
const machineFetch=fp=>(url,options)=>localPairing?.fp===fp&&String(url).startsWith(localPairing.urls[0]+'/')?fetch(url,options):pageHost().machines.fetch(fp)(url,options);
// What the target is: asked only of a server that may answer (`targetAnswers`); a static site's origin is none.
const describeTarget=()=>targetAnswers(target)?askTarget(target,fetch):Promise.resolve(null);
// This device's pairings, every one of them live, kept across tabs and reloads. The tokens stay in here and in
// storage; the store the interface reads gets everything else.
function pageStorage(){try{return localStorage}catch{return null}}
// Remember only card labels while a paired machine cannot answer. Credentials and transcripts have separate stores.
const CARDS_KEY='sidevoice.conversation-cards.v1',MAX_CARDS=256;
function cardOf(person,fp){
 const thread=person?.thread_id,title=person?.title;
 if(typeof fp!=='string'||!fp||fp.length>128||typeof thread!=='string'||!thread||thread.length>256)return null;
 return {node:fp,thread_id:thread,title:typeof title==='string'?title.slice(0,256):''};
}
function readCards(){
 try{const rows=JSON.parse(pageStorage()?.getItem(CARDS_KEY)||'[]');return Array.isArray(rows)?rows.slice(-MAX_CARDS).map(row=>cardOf(row,row?.node)).filter(Boolean):[]}
 catch{return []}
}
let rememberedCards=readCards();
function saveCards(){try{pageStorage()?.setItem(CARDS_KEY,JSON.stringify(rememberedCards.slice(-MAX_CARDS)))}catch{}}
function rememberCards(fp,people){
 const byKey=new Map(rememberedCards.map(row=>[conversationKey(row.node,row.thread_id),row]));
 for(const person of people){const row=cardOf(person,fp);if(row&&!removing(fp,row.thread_id))byKey.set(conversationKey(fp,row.thread_id),row)}
 rememberedCards=[...byKey.values()].slice(-MAX_CARDS);saveCards();
}
function forgetCard(fp,thread){
 rememberedCards=rememberedCards.filter(row=>row.node!==fp||row.thread_id!==thread);saveCards();
}
/* A removal made on this device: kept first, then everything local is done, then it is sent. Removing a conversation only
 * removes it from this device; the machine closes it for good once no device shows it any more (sidevoice-core). The
 * entry is kept even when the machine is on and answers at once, so every tab converges on it; it is `taken` once the
 * machine has it (or refused it), and leaves the store only when a participants answer asked after that settles it. The
 * store is never trimmed, and a removal that cannot be kept is refused rather than hidden. Every change reads the store
 * again under one lock, so a tab working from an old copy cannot overwrite another tab's entry. */
const REMOVALS_KEY='sidevoice.pending-removals.v1',REMOVALS_LOCK='sidevoice.pending-removals',MAX_REMOVALS=256;
const REMOVAL_RETRY_MS=2000,REMOVAL_RETRY_MAX_MS=300000,REMOVAL_SEND_MS=8000;
// The removals a stored text says, in the one shape they are kept in; what does not parse says none.
function parseRemovals(text){
 try{
  const rows=JSON.parse(text||'[]');
  return Array.isArray(rows)?rows.map(row=>{const card=cardOf(row,row?.node);return card&&{node:card.node,thread_id:card.thread_id,...(typeof row.id==='string'?{id:row.id}:{}),...(row.taken===true?{taken:true}:{})}}).filter(Boolean):[];
 }catch{return []}
}
// A store that cannot be read says none, and takes no change (`changeRemovals`): a removal is never kept over what is unknown.
const readRemovalsStrict=()=>parseRemovals(pageStorage()?.getItem(REMOVALS_KEY));
function readRemovals(){try{return readRemovalsStrict()}catch{return []}}
const removalKey=row=>row.node+'\0'+row.thread_id+'\0'+(row.id??'');
let pendingRemovals=readRemovals();
const removing=(fp,thread)=>pendingRemovals.some(row=>row.node===fp&&row.thread_id===thread);
// The durable state, as another tab left it: read where a send or a pick is about to be allowed.
const syncRemovals=()=>{pendingRemovals=readRemovals()};
/* The conversations of each machine this device keeps closed for itself because they were removed on it, also once their
 * removal is settled, each with when it was removed; `link.removed` holds them in each tab. Shared by every tab and kept
 * across loads: a call taken back after a reload, in this tab or another, may find the room's focus still on one, and leaves
 * it rather than going back to it. A conversation leaves the set once its machine, asked after it was removed, lists it for
 * this device again (its agent connected anew) or reports it closed for every device. Changed under one lock, as the
 * removals are: each change is applied to what the store holds then, so a tab cannot put back what another took out, nor
 * take out a removal made again since its answer was asked.
 * Bounded at a machine's newest MAX_REMOVED_HERE, far more than can matter: an entry is needed while a call may still be on
 * its conversation, which a live tab leaves within a beat of hearing of it (the event, else its next answer) and a reload
 * takes back only within its resume ticket's minute, so the oldest of 512 removals is long past needing it. */
const REMOVED_HERE_KEY='sidevoice.removed-here.v1',REMOVED_HERE_LOCK='sidevoice.removed-here',MAX_REMOVED_HERE=512;
// What orders a removal against an answer asked before or after it: the wall clock, which the tabs share and a reload keeps,
// never read the same twice on this tab, as both can fall within one of its milliseconds (web#375).
let lastStamp=0;
const orderStamp=()=>lastStamp=Math.max(Date.now(),lastStamp+1);
function storedRemovedHere(){
 try{const rows=JSON.parse(pageStorage()?.getItem(REMOVED_HERE_KEY)||'{}');return rows&&typeof rows==='object'&&!Array.isArray(rows)?rows:{}}
 catch{return {}}
}
// A machine's entries, thread → when it was removed, oldest first.
function removedHereOf(fp){
 const rows=storedRemovedHere()[fp];
 return newestRemoved(new Map(rows&&typeof rows==='object'&&!Array.isArray(rows)?Object.entries(rows).filter(([thread,at])=>thread&&Number.isFinite(at)):[]));
}
function newestRemoved(map){
 const rows=[...map].sort((a,b)=>a[1]-b[1]).slice(-MAX_REMOVED_HERE);
 map.clear();for(const [thread,at] of rows)map.set(thread,at);
 return map;
}
// `add` is kept as removed now; `drop` is taken out only where it was removed before `before`. 'stored' or 'failed'.
function changeRemovedHere(fp,add,drop,before=Infinity){
 if(!add.length&&!drop.length)return Promise.resolve('stored');
 return pageHost().exclusive(REMOVED_HERE_LOCK,()=>{
  const store=pageStorage();if(!store)return 'failed';
  const rows=storedRemovedHere(),next=removedHereOf(fp),now=orderStamp();
  for(const thread of drop)if(next.get(thread)<before)next.delete(thread);
  for(const thread of add)next.set(thread,now);
  newestRemoved(next);
  if(next.size)rows[fp]=Object.fromEntries(next);else delete rows[fp];
  if(Object.keys(rows).length)store.setItem(REMOVED_HERE_KEY,JSON.stringify(rows));else store.removeItem(REMOVED_HERE_KEY);
  return 'stored';
 }).catch(()=>'failed');
}
// What any tab of this device keeps closed for it is closed on this tab's link too, at once: a call on one leaves it.
function takeRemovedHere(fp,link){
 for(const [thread,at] of removedHereOf(fp)){if(!(link.removed.get(thread)>=at))link.removed.set(thread,at);link.closed.add(thread)}
 newestRemoved(link.removed);
}
// One removal is its machine, its thread and the id it was made under: a later removal of the same conversation is another.
const sameRemoval=(fp,thread,id)=>row=>row.node===fp&&row.thread_id===thread&&(id===undefined||row.id===id);
// 'stored' (written and read back), 'refused' (`change` said no) or 'failed' (the browser kept nothing).
function changeRemovals(change){
 return pageHost().exclusive(REMOVALS_LOCK,()=>{
  const next=change(readRemovalsStrict());if(next==null)return 'refused';
  const store=pageStorage();if(!store)return 'failed';
  const text=JSON.stringify(next);
  if(next.length)store.setItem(REMOVALS_KEY,text);else store.removeItem(REMOVALS_KEY);
  if(JSON.stringify(readRemovals())!==text)return 'failed';
  pendingRemovals=next;return 'stored';
 }).catch(()=>'failed');
}
// What removing a conversation does on this tab, whichever tab removed it: its row, card and queued texts go, a pick of it is
// let go of, and its call is stopped. Again on a tab that only hears of it, and on a load that finds it kept.
function hideRemoved(fp,thread){
 const key=conversationKey(fp,thread);
 if(pick.op?.key===key)letGoOfSelect();
 if(rememberedThread()===key)rememberThread(null);
 forgetCard(fp,thread);
 // Its texts that never left this device never will, under this conversation or a later one: they stay as not sent.
 failTexts(entry=>entry.node===fp&&entry.payload.data.thread===thread);
 const link=links.get(fp);
 if(link){link.closed=new Set([...(link.closed||[]),thread]);link.removed.set(thread,orderStamp());newestRemoved(link.removed);link.peopleAsked++;link.people=link.people.filter(person=>person.thread_id!==thread);mergePeople()}
 void changeRemovedHere(fp,[thread],[]);
 return disposeConversation(key).catch(()=>{});
}
// Each removal is applied once on a tab, by its id: an event delivered late, about one this tab already applied (and which may
// have been settled, and the conversation revived and written to since), changes nothing.
const appliedRemovals=new Set();
// Bounded, and never at the cost of a removal still in the store: only the oldest ids the store no longer holds are let go of.
function trimApplied(){
 if(appliedRemovals.size<=4096)return;
 const live=new Set(pendingRemovals.map(removalKey));
 for(const key of appliedRemovals){if(appliedRemovals.size<=2048)break;if(!live.has(key))appliedRemovals.delete(key)}
}
function applyRemoval(row){
 if(!row)return;
 const key=removalKey(row);
 if(appliedRemovals.has(key))return;
 appliedRemovals.add(key);
 trimApplied();
 void hideRemoved(row.node,row.thread_id);
}
function hideAllRemoved(){for(const row of pendingRemovals)applyRemoval(row)}
// A tab that was suspended hears each change in turn: what the event says it was and became is applied, not only what the
// store holds now, which another tab may have settled and deleted since.
window.addEventListener('storage',event=>{
 if(event.key===REMOVED_HERE_KEY){for(const [fp,link] of links)takeRemovedHere(fp,link);return}
 if(event.key!==REMOVALS_KEY)return;
 syncRemovals();
 for(const row of [...parseRemovals(event.oldValue),...parseRemovals(event.newValue)])applyRemoval(row);
 hideAllRemoved();
});
// One removal to its machine: 'done' (taken, or a thread that can never be: nothing is left to send), 'later' (the machine
// did not answer in time, or may when asked again) or 'refused' (it said no).
async function sendRemoval(fp,thread){
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),REMOVAL_SEND_MS);
 try{
  const r=await request('/api/presentation/remove',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({thread_id:thread}),signal:abort.signal},fp);
  if(r.ok)return {answer:'done'};
  const d=await r.json().catch(()=>null);
  if(r.status===400&&d?.detail?.key==='room.thread_invalid')return {answer:'done'};
  return {answer:r.status>=500||[401,408,429].includes(r.status)?'later':'refused',error:refusalError(d?.detail)};
 }catch(error){return {answer:'later',error}}
 finally{clearTimeout(timer)}
}
// The machine has this removal (or will never take it): not sent again; it stays until an answer asked after this says so.
// Once the machine has it (or has refused it for good) it is `taken`: not sent again, and settled by an answer to a request that
// was issued after that (`refreshPeople`).
function takeRemoval(fp,thread,id){
 return changeRemovals(list=>list.map(row=>sameRemoval(fp,thread,id)(row)&&!row.taken?{...row,taken:true}:row));
}
// The shared gate: passes once no tab, this one or another, is in the middle of telling the machine its removals, and reads what
// they left. Sends to and picks of a machine go through it.
const removalsOpen=fp=>removalFlights.has(fp)||pendingRemovals.some(row=>row.node===fp&&!row.taken);
async function removalGate(fp){
 if(removalFlights.has(fp))await removalFlights.get(fp);
 await pageHost().exclusive(`${REMOVALS_LOCK}.flush.${fp}`,()=>{});
 syncRemovals();
}
// While a machine's removals are being sent it is not reconciled: its texts and the call's moves onto it wait for the round.
const removalFlights=new Map(),removalBackoff=new Map();
function flushRemovals(fp){
 if(removalFlights.has(fp))return removalFlights.get(fp);
 syncRemovals();
 if(linkBase(fp)==null||!pendingRemovals.some(row=>row.node===fp&&!row.taken))return Promise.resolve();
 const flight=(async()=>{
  try{
   // One tab sends at a time. A tab that finds another's round going waits for it to end and reads what it left, instead of
   // resuming with what it had.
   const ran=await pageHost().exclusive(`${REMOVALS_LOCK}.flush.${fp}`,async()=>{
    syncRemovals();
    for(const row of readRemovals().filter(row=>row.node===fp&&!row.taken)){
     if(linkBase(fp)==null)break;
     const key=conversationKey(fp,row.thread_id),wait=removalBackoff.get(key);
     if(wait&&Date.now()<wait.until)continue;
     const {answer,error}=await sendRemoval(fp,row.thread_id);
     if(answer==='later'){const delay=Math.min((wait?.delay||REMOVAL_RETRY_MS/2)*2,REMOVAL_RETRY_MAX_MS);removalBackoff.set(key,{delay,until:Date.now()+delay});continue}
     removalBackoff.delete(key);
     // The machine said no for good: nothing to retry; the next answer shows whether it still lists the conversation.
     if(answer==='refused')setRoomError(roomError(error));
     await takeRemoval(fp,row.thread_id,row.id);
    }
    return true;
   },{ifAvailable:true});
   if(!ran)await pageHost().exclusive(`${REMOVALS_LOCK}.flush.${fp}`,()=>{});
  }catch{}
  finally{syncRemovals();removalFlights.delete(fp);void flushTexts()}
 })();
 removalFlights.set(fp,flight);return flight;
}
// The removal kept before anything is hidden: null, with the reason said, when it could not be (the store is full, or the
// browser kept nothing), and then the row stays. An older entry is never dropped to make room.
async function queueRemoval(to){
 const outcome=await changeRemovals(list=>list.some(sameRemoval(to.node,to.thread))?list:list.length>=MAX_REMOVALS?null:[...list,{node:to.node,thread_id:to.thread,id:crypto.randomUUID()}]);
 if(outcome==='stored')return 'queued';
 setRoomError(bundled(outcome==='refused'?'room.failure.removalsFull':'room.failure.removalNotKept').text);
 return null;
}
/* A conversation renamed from this device (sidevoice-web#158): the name is the room's, one for every device, so it is asked
 * of the machine (`/api/presentation/rename`) and the machine's answer is the name. Until it answers the row shows the new
 * name at once (`link.renaming` keeps it over any answer of the participants asked before the room had it). Refused by the
 * room (a refusal with its key), the row goes back to what it said and the reason is said. A machine that did not answer in
 * time, or a connection that dropped, does not say whether the room took it: nothing is said and nothing goes back until the
 * room is asked for its conversations (it may well have taken it), and what it lists decides — the old name back with the
 * reason only if it still has the old one. Either way the machine is asked for its conversations again at once, so what every
 * device shows is what the room says. A later rename of the same conversation owns the row and the banner. */
const RENAME_SEND_MS=8000;
function showTitle(fp,thread,title){
 const link=links.get(fp);if(!link)return;
 link.people=link.people.map(person=>person.thread_id===thread?{...person,title}:person);
 rememberCards(fp,link.people);mergePeople();
}
async function renameParticipant(key,title){
 const to=conversationOf(key),link=to&&links.get(to.node);
 const text=normalizeConversationTitle(title),before=link?.people.find(person=>person.thread_id===to.thread);
 // The interface says why a name is not taken before it gets here; nothing invalid is ever sent.
 if(!link||!before||conversationTitleProblem(text)||removing(to.node,to.thread))return;
 if(linkBase(to.node)==null){setRoomError(bundled('room.failure.machineAway').text);return}
 const renaming=link.renaming||(link.renaming=new Map()),attempt={title:text};
 renaming.set(to.thread,attempt);
 showTitle(to.node,to.thread,text);
 // A later rename of the same conversation owns the row: this one's answer, or its failure, changes nothing on it, says nothing.
 const current=()=>renaming.get(to.thread)===attempt;
 const say=error=>setRoomError(roomError(error,'room',translator()('sidebar.renameFailed')));
 // Not waited for for ever: a machine that does not answer is read below, for what it did.
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),RENAME_SEND_MS);
 let failure=null;
 try{
  const answer=await post('/api/presentation/rename',{thread_id:to.thread,title:text},to.node,abort.signal);
  if(current()){renaming.delete(to.thread);showTitle(to.node,to.thread,typeof answer?.title==='string'&&answer.title?answer.title:text)}
 }catch(error){failure=error}finally{clearTimeout(timer)}
 if(failure&&current()){
  if(failure.key){renaming.delete(to.thread);showTitle(to.node,to.thread,before.title);say(failure)}
  else{
   // No word from the room: what it lists says. The row keeps the new name meanwhile, but not over that answer.
   attempt.settled=true;
   const read=await refreshPeople(to.node);
   if(current()){
    renaming.delete(to.thread);
    const listed=links.get(to.node)?.people.find(person=>person.thread_id===to.thread)?.title;
    if(!read){showTitle(to.node,to.thread,before.title);say(failure)}
    else if(listed===before.title)say(failure);
   }
   return;
  }
 }
 await refreshPeople(to.node);
}
// The machines this device keeps: the app's, read and written asynchronously, or this browser's own storage, read at
// once and written as well as it can be (host/browser-storage.ts).
const hostStorage=pageHost().storage;
const pageBook=hostStorage.page??null,nativeData=pageBook?null:hostStorage;
const storedPairingState={list:pageBook?withoutPlainAddresses(pageBook.readState().list):[]};
let nativePairingsReady=!nativeData,nativePendingRevokes=[];
let nativeTransactionQueue=Promise.resolve();
function nativeTransaction(action){
 const running=nativeTransactionQueue.then(action,action);
 nativeTransactionQueue=running.catch(()=>{});
 return running;
}
let localPairing=null;
let pairings={list:storedPairingState.list};
const desktopLocalHost=pageHost().localHost;
roomStore.patch({localHostAvailable:!!desktopLocalHost});
// What this device calls a machine, if the person renamed it here (a hostname they would rather not read): this
// device's alone, shown everywhere here in place of the machine's own name, which stays as `machine_host`.
const ALIASES_KEY='sidevoice.machine-aliases';
function machineAliases(){try{const kept=JSON.parse(pageStorage()?.getItem(ALIASES_KEY)||'{}');return kept&&typeof kept==='object'&&!Array.isArray(kept)?kept:{}}catch{return {}}}
function aliased(summary){const alias=machineAliases()[summary.fp];return typeof alias==='string'&&alias.trim()?{...summary,host:alias.trim(),machine_host:summary.host,alias:true}:summary}
function publishPairings(){roomStore.patch({pairings:pairings.list.map(pairingSummary).map(aliased),machinesAt:Date.now()})}
/** Renames a machine on this device only; null goes back to the machine's own name. */
function renameMachine(fp,name){
 const next={...machineAliases()},text=typeof name==='string'?clampDeviceName(name):'';
 if(text)next[fp]=text;else delete next[fp];
 try{pageStorage()?.setItem(ALIASES_KEY,JSON.stringify(next))}catch{}
 publishPairings();
}
/** This device's name, as machines list it: kept for the next pairing, and asked of each machine it is paired with now
 *  (renaming this device in their lists). Resolves with how many could not be told. */
async function setDeviceName(name){
 const text=clampDeviceName(name||'');
 // One a machine would refuse is not kept, nor sent (the field says why).
 if(text&&deviceNameProblem(text))throw Object.assign(Error('device.name_invalid'),{key:'device.name_invalid'});
 try{if(text)pageStorage()?.setItem('sidevoice.deviceName',text);else pageStorage()?.removeItem('sidevoice.deviceName')}catch{}
 roomStore.patch({deviceName:text||null});
 if(!text)return 0;
 const asked=pairings.list.filter(p=>!p.revoked&&p.device_id).map(p=>p.local
  ?renameLocalHostDevice(p.device_id,text):renameMachineDevice(p.fp,p.device_id,text));
 const results=await Promise.allSettled(asked);
 return results.filter(r=>r.status==='rejected').length;
}
async function writePairingProjection(projected=pairings,pending=nativePendingRevokes){
 if(nativeData){
  if(!nativePairingsReady)throw Object.assign(Error('data.pairings-read'),{key:'data.pairings-read'});
  const value={pairings:projected.list.filter(p=>!p.local),pendingRevokes:pending};
  try{await nativeData.pairings.write(value)}
  catch{setRoomError(translator()('data.pairingsWriteFailed'));throw Object.assign(Error('data.pairings-write'),{key:'data.pairings-write'})}
 }else if(pageBook&&!pageBook.write(projected)){setRoomError(translator()('data.pairingsWriteFailed'))}
}
async function persistPairingProjection(){
 if(nativeData)await nativeTransaction(()=>writePairingProjection(pairings,nativePendingRevokes));
 else await writePairingProjection();
 publishPairings();
}
async function keepPairings(change){
 const transact=async()=>{
  if(nativeData&&!nativePairingsReady)throw Object.assign(Error('data.pairings-read'),{key:'data.pairings-read'});
  const previous=pairings,projected=projectPairings(change(previous),localPairing);
  await writePairingProjection(projected,nativePendingRevokes);
  pairings=projected;storedPairingState.list=projected.list.filter(p=>!p.local);
  publishPairings();discardChangedHostAgents(previous,projected);syncLinks();
 };
 return nativeData?nativeTransaction(transact):transact();
}
// The local host's fingerprint, kept while the app says it has one even when it does not answer for a while (its core
// restarting): its conversations stay listed, unreachable, rather than vanishing and coming back.
let localFp=null;
function setLocalPairing(value){
 const next=normalizeLocalHostPairing(value),duplicates=next?storedPairingState.list.filter(p=>p.fp===next.fp):[];
 const previousLocal=localPairing,previous=pairings;
 localPairing=next;
 if(next)localFp=next.fp;else if(state.localHostStatus?.state==='absent')localFp=null;
 const projected=projectPairings(storedPairingState,localPairing);
 storedPairingState.list=projected.list.filter(p=>!p.local);
 pairings=projected;
 discardChangedHostAgents(previous,projected);
 // Status changes do not rewrite the remote credential store. Only removing a duplicate needs a write.
 if(duplicates.length)void persistPairingProjection().catch(()=>{});else publishPairings();
 // An unreachable report invalidates the app-owned per-launch proxy immediately. Never keep its URL or
 // session secret around to be reused after native starts a new core.
 if(previousLocal&&previousLocal.fp!==next?.fp)settleLink(previousLocal.fp,null,'away');
 if(next){hostAgentBases.set(next.fp,next.urls[0]);void locate(next.fp,{move:true,fresh:true})}
 syncLinks();
 // A stale code pairing for the same fingerprint is removed from storage, then revoked at an address which
 // proves itself as that host. The app-owned local pairing always remains the one in the machine list.
 for(const pairing of duplicates)void revokePairingCopy(pairing);
}
async function revokePairingCopy(pairing){
 try{const place=await firstProven(candidateBases(pairing,{target,about:targetAbout,origin:location.origin}),pairing,{get:machineFetch(pairing.fp),origin:location.origin});
  if(place)await machineFetch(pairing.fp)(place.base+'/api/device/devices/'+encodeURIComponent(pairing.device_id),withToken({method:'DELETE'},pairing.token))}catch{}
}
function setLocalHostStatus(status){
 if(!status||typeof status!=='object'||typeof status.state!=='string')return;
 roomStore.patch({localHostStatus:status});
}
let localHostEpoch=0;
// What a paired machine says of its Sidevoice — its version — for its page's card and its row: asked of it with this
// device's pairing (core GET /api/host/status). Unknown stays unknown. Whether
// it is out of date is the page's to judge, against the minor it pins (services/service-version.ts); the version it says is
// kept, to say again when the machine does not answer.
// One question per machine at a time: every place asking while it is out (its page's card, each place the updates
// show) shares its answer.
const machineInfoLoads=new Map();
function loadMachineInfo(fp){
 let load=machineInfoLoads.get(fp);
 if(!load){load=readMachineInfo(fp).finally(()=>machineInfoLoads.delete(fp));machineInfoLoads.set(fp,load)}
 return load;
}
async function readMachineInfo(fp){
 try{
  const answer=await hostApi(fp,'/api/host/status',{headers:{accept:'application/json'},cache:'no-store'});
  const info=answer&&typeof answer==='object'?answer:{};
  const version=typeof info.version==='string'&&/^\d+\.\d+\.\d+/.test(info.version)?info.version:null;
  if(version)rememberServiceVersion(fp,version);
  roomStore.patch({remoteHostStatus:{...state.remoteHostStatus,[fp]:{...state.remoteHostStatus?.[fp],version}}});
 }catch{}
}
async function refreshLocalHost(){
 if(!desktopLocalHost){
  pairings=projectPairings(storedPairingState,null);storedPairingState.list=pairings.list;
  roomStore.patch({machinesReady:true,localHostStatus:{state:'absent'}});publishPairings();return
 }
 const epoch=++localHostEpoch;
 const status=await Promise.resolve().then(()=>desktopLocalHost.state()).catch(()=>({state:'failed',failure:{key:'start.failed'}}));
 if(epoch!==localHostEpoch)return;
 setLocalHostStatus(status);
 if(status.reachable!==true){setLocalPairing(null);roomStore.patch({machinesReady:true});return}
 const pairing=await Promise.resolve().then(()=>desktopLocalHost.pairing()).catch(()=>null);
 if(epoch!==localHostEpoch)return;
 setLocalPairing(pairing);roomStore.patch({machinesReady:true});
}
function subscribeLocalHost(){if(desktopLocalHost){
 try{desktopLocalHost.subscribe(status=>{
  const epoch=++localHostEpoch;
  setLocalHostStatus(status);
  roomStore.patch({machinesReady:true});
  if(status.reachable!==true){setLocalPairing(null);return}
  void Promise.resolve().then(()=>desktopLocalHost.pairing()).then(pairing=>{
   if(epoch===localHostEpoch){setLocalPairing(pairing);roomStore.patch({machinesReady:true})}
  }).catch(()=>{if(epoch===localHostEpoch){setLocalPairing(null);roomStore.patch({machinesReady:true})}});
 })}catch{}
}}
if(!nativeData)subscribeLocalHost();
/* ----- every paired machine at once: one link each -----
 * A link is how this page reaches one machine: the node base that proved itself, how (directly or through the room
 * it links with), and the conversations it last listed. Every pairing has one, up to MAX_LINKS — the local host
 * first, then the newest — and the call's machine always; past the bound a machine is listed, not watched. A link
 * that loses its machine keeps its conversations, shown unreachable, until the machine is forgotten. */
const MAX_LINKS=6;
const links=new Map();
// A new link starts with what this device keeps closed for itself on that machine: its removals still to be taken, and the
// settled ones (`removedHereOf`), so a call taken back after a reload, in any tab, never lands on one.
function linkOf(fp){let link=links.get(fp);if(!link){
 const removed=removedHereOf(fp);
 for(const row of pendingRemovals)if(row.node===fp&&!removed.has(row.thread_id))removed.set(row.thread_id,orderStamp());
 link={fp,base:null,reach:'checking',via:'',asked:0,applied:0,doubted:null,removed,closed:new Set(removed.keys()),
 people:rememberedCards.filter(row=>row.node===fp&&!removing(fp,row.thread_id)).map(row=>({...row,available:false,reach:{state:'offline'}})),peopleAnswered:false};links.set(fp,link)}return link}
function linkBase(fp){return fp!=null&&links.has(fp)?links.get(fp).base:null}
/** The machines this page watches now: unrevoked pairings in the list's order, bounded, and the call's. */
function liveMachines(){
 const live=pairings.list.filter(p=>!p.revoked).slice(0,MAX_LINKS).map(p=>p.fp);
 if(state.callNode&&!live.includes(state.callNode)&&pairings.list.some(p=>p.fp===state.callNode&&!p.revoked))live.push(state.callNode);
 return live;
}
// A machine no longer paired leaves with everything this page knew of it; the call's stays while the call is on it.
function syncLinks(){
 const keep=new Set(pairings.list.map(p=>p.fp));
 if(state.callNode)keep.add(state.callNode);
 if(localFp)keep.add(localFp);
 for(const fp of [...links.keys()])if(!keep.has(fp)){links.delete(fp);forgetMachineState(fp)}
 publishLinks();
}
function forgetMachineState(fp){
 rememberedCards=rememberedCards.filter(row=>row.node!==fp);saveCards();void changeRemovedHere(fp,[],[...removedHereOf(fp).keys()]);
 // Nothing is left to tell a machine this device no longer pairs with.
 void changeRemovals(list=>list.filter(row=>row.node!==fp));
 for(const key of [...removalBackoff.keys()])if(conversationOf(key)?.node===fp)removalBackoff.delete(key);
 roomStore.batch(()=>{
  state.people=state.people.filter(p=>p.node!==fp);
  state.history=state.history.filter(r=>conversationOf(r.thread)?.node!==fp);save();
  if(conversationOf(state.viewedThread)?.node===fp)state.viewedThread=null;
 });
}
function publishLinks(){
 const next={};
 for(const p of pairings.list){
  const link=links.get(p.fp);
  // A revoked pairing says so before anything else; a machine found under another name says whose name, and which it was asked under.
  next[p.fp]={reach:p.revoked?'revoked':link?.reach||'checking',via:link?.via||'',...(!p.revoked&&link?.reach==='mismatch'&&link.mismatch?{mismatch:link.mismatch}:{})};
 }
 if(localFp&&!next[localFp]){const link=links.get(localFp);if(link)next[localFp]={reach:link.reach,via:link.via}}
 roomStore.patch({machineLinks:next});
}
// Every link's conversations, in the order of the machines: the page's one list.
function mergePeople(){
 const order=[...new Set([...pairings.list.map(p=>p.fp),...links.keys()])];
 state.people=order.flatMap(fp=>links.get(fp)?.people||[]);
 leaveGoneViewed();
}
// The conversation on screen is one the list no longer holds (closed here or elsewhere, its machine having answered):
// nothing of it stays on screen. The view moves to the next conversation that listens, or to none (sidevoice-web#351).
// The call's conversation when the screen was last made empty: a binding gap in between does not hide a move to another.
let callBeforeEmptyView=null;
function leaveGoneViewed(){
 const gone=state.viewedThread;if(!gone||gone===targetId())return;
 const to=conversationOf(gone),link=to&&links.get(to.node);
 if(!link||!(link.peopleAnswered||link.closed?.has(to.thread))||state.people.some(person=>personKey(person)===gone))return;
 const next=state.people.find(person=>person.available&&reachOf(state,person)==='listening');
 // With none, the screen is empty: not the call's conversation, which the call stays on.
 state.viewedThread=next?personKey(next):targetId()?NO_VIEW:null;
 if(state.viewedThread===NO_VIEW)callBeforeEmptyView=targetId();markHistorySeen();updateComposer();
}
/* Which address each machine answers at is asked when it matters: on load, on the beat while it has none or its
 * proof is old, before a join that has none, and before each reconnection attempt after the first. An address that
 * proved itself is trusted for a few minutes. The call's machine is never moved by it while the call is on — only
 * its reconnection moves it (`move`). A reconnecting call (`hold`) keeps the address it had while that one's proof is
 * recent: the machine may be restarting, and the socket is the better probe. */
const verified=new Map(),hostAgentBases=new Map(),reachLog=createReachLog();
let settingsAgentRequestId=0;
let targetAbout=null,reachFailure=null;
const inCallNow=()=>!!(state.ws||state.connecting||state.reconnecting);
// A pairing is the same one across an update of its book (a saved last_url makes a new object): its device and token say so.
// A revoked one is not: its device and token are kept, but nothing may be written onto it.
const samePairing=(a,b)=>!!a&&!!b&&!a.revoked&&a.device_id===b.device_id&&a.token===b.token;
async function locate(fp,{move=!(fp===state.callNode&&inCallNow()),fresh=false,hold=false}={}){
 if(!move||fp==null)return;
 const pairing=pairings.list.find(p=>p.fp===fp);
 if(!pairing){settleLink(fp,null,'away');return}
 if(pairing.revoked){settleLink(fp,null,'revoked');return}
 // Native verified the local identity over the peer-checked socket. Its per-launch proxy is the locator: never
 // send the app's session secret to the core's TCP listener or probe another address with it.
 if(pairing.local){
  const local=localHostLocator(pairing,state.localHostStatus);
  settleLink(fp,local,local?'ok':'away');
  return;
 }
 const link=linkOf(fp),recent=base=>base!=null&&Date.now()-(verified.get(base)||0)<VERIFIED_FOR_MS;
 if(!fresh&&link.reach==='ok'&&recent(link.base)&&link.doubted!==link.base)return;
 const asked=++link.asked,deps={get:machineFetch(fp),origin:location.origin},started=new Map(),aborts=new Map();
 let found=null,reach='away',searchFailed=false,candidates=[];
 const outcomes=[],proofs=new Map();
 try{
  // The pairing's own addresses are asked while the target says what it is: its answer can only add one more.
  void firstProven(candidateBases(pairing,{origin:location.origin}),pairing,{...deps,abort:false,aborts},started).catch(()=>{});
  const about=await describeTarget();
  if(about)targetAbout=about;
  candidates=candidateBases(pairing,{target,about,origin:location.origin});
  found=await firstProven(candidates,pairing,{...deps,aborts,observe:(candidate,proof)=>{proofs.set(candidate.base,proof);if(!proof.ok)outcomes.push(reachOutcome(candidate,proof))}},started);
 }catch{searchFailed=true}
 if(asked<link.applied||links.get(fp)!==link||!samePairing(pairings.list.find(p=>p.fp===fp),pairing))return;
 link.applied=asked;
 // The page follows the build of whoever serves it: a server of a kind this
 // version does not know yet serving this page says which, when it says it.
 if(target===''&&targetAbout?.kind==='unknown')followServedBuild(targetAbout.build);
 if(found)reachLog.recovered(fp);else reachLog.located(fp,outcomes,searchFailed);
 if(found){
  verified.set(found.base,Date.now());hostAgentBases.set(fp,found.base);if(link.doubted===found.base)link.doubted=null;
  // A call keeps the address its socket is on.
  if(!(fp===state.callNode&&state.ws)||found.base===link.base)settleLink(fp,found,'ok');
  // The next reconnection asks the address that answered first.
  if(found.base!==pairings.list.find(p=>p.fp===fp)?.last_url&&/^https?:\/\//.test(found.base))void keepPairings(current=>withLastUrl(current,fp,found.base)).catch(()=>{});
  return;
 }
 if(hold&&fp===state.callNode&&recent(link.base))return;
 // No address proved, and one answered, correctly signed, under another name than the one asked (a proxy that does not pass the
 // Host on): that is said, not that the machine cannot be reached.
 // Nor when something answered in its place: it could not prove it is the machine, or it spoke without encryption.
 const mismatch=hostMismatchOf(candidates,proofs,location.origin);
 settleLink(fp,null,mismatch?'mismatch':answeredInstead(proofs)??reach,mismatch);
}
function settleLink(fp,found,reach,mismatch=null){
 const link=linkOf(fp),base=found?.base??null,moved=base!==link.base;
 link.base=base;link.reach=found?'ok':reach;link.via=found?'node':'';link.mismatch=!found&&reach==='mismatch'?mismatch:null;
 if(found&&reachFailure&&(reachFailure.node==null||reachFailure.node===fp)&&state.joinFailure===reachFailure.text){roomStore.patch({joinFailure:'',joinFailureDetails:''});reachFailure=null}
 publishLinks();
 if(moved&&base!=null){for(const key of [...removalBackoff.keys()])if(conversationOf(key)?.node===fp)removalBackoff.delete(key);void flushRemovals(fp);if(fp===state.callNode)void refresh();void refreshPeople(fp);void refreshHistory(fp)}
}
function routed(path,fp){const url=routeUrl(path,target,linkBase(fp));if(url==null)throw worded(unreached(roomStore.getState().facts,fp));return url}
// A request with the token is never redirected: the node base proved itself, wherever a redirect points did not.
function withToken(options,token){return {...options,redirect:'error',headers:{...(options?.headers||{}),Authorization:'Bearer '+token}}}
// The one answer that unpairs: the core says the device was removed, by key (a 401 body, a call socket's close reason).
// Any other refusal (a restarting core, a proxy, an older core with no key) is a connection problem and keeps the pairing.
const DEVICE_REMOVED='device.removed';
const removedAnswer=async response=>(await response.clone().json().catch(()=>null))?.error===DEVICE_REMOVED;
// Every request to a machine carries the token of that machine's pairing — never another's; one the machine refuses
// means that pairing is gone. An address that stops answering is looked at again on the next beat.
const request=async(path,options,fp=state.callNode)=>{
 const url=routed(path,fp);if(!isNodePath(path))return fetch(url,options);
 const pairing=pairings.list.find(p=>p.fp===fp),link=links.get(fp),base=link?.base;if(!pairing||pairing.revoked)throw worded(noMachine());
 let response;
 try{response=await machineFetch(fp)(url,withToken(options,pairing.token))}catch(error){if(link&&link.base===base)link.doubted=base;throw error}
 if(response.status===401&&await removedAnswer(response))void pairingRefused(fp,{token:pairing.token}).catch(()=>{});
 return response;
};
// Which conversation this tab talks to is this tab's own state: the room routes, it never chooses for anyone. It is
// kept by its key — the machine and the thread — so a reload goes back to the same machine too.
const SELECTED_KEY='sidevoice.selected';
function rememberedThread(){try{return sessionStorage.getItem(SELECTED_KEY)||null}catch{return null}}
function rememberThread(id){try{if(id)sessionStorage.setItem(SELECTED_KEY,id);else sessionStorage.removeItem(SELECTED_KEY)}catch{}}
let connectEpoch=0;
// What a dropped call hands the room to be taken back as it was (`resumeTicket`): the room's newest single-use token
// for its session, and the last numbered frame this page handled. Kept per tab as well, so a reload takes the call
// back too: written as the token rotates and, at most once a second, as the numbering advances; gone on a hang-up.
const RESUME_KEY='sidevoice.resume';
let resumeToken=null,lastSeq=0,ticketTimer=null;
function keepTicket(now=false){
 if(!now){if(!ticketTimer)ticketTimer=setTimeout(()=>keepTicket(true),1000);return}
 clearTimeout(ticketTimer);ticketTimer=null;
 try{const ticket=resumeTicket();if(ticket)sessionStorage.setItem(RESUME_KEY,JSON.stringify({...ticket,node:state.callNode}));else sessionStorage.removeItem(RESUME_KEY)}catch{}
}
// A join finds the ticket an earlier load of this tab kept, and takes that call back with it: only on the machine
// that call was with — a ticket is that machine's to honour, and no other's to see.
function storedTicket(fp){
 try{const {node,...ticket}=JSON.parse(sessionStorage.getItem(RESUME_KEY)||'null')||{};
  if(node!==fp||typeof ticket.session_id!=='string'||typeof ticket.token!=='string'||!Number.isInteger(ticket.last_seq))return null;
  resumeToken=ticket.token;lastSeq=ticket.last_seq;return ticket}catch{return null}
}
window.sidevoiceSessionId=()=>state.sessionId;
let holding=false,spaceDown=false;
// The key that is down for hold to talk (its release is looked for by it, whatever the key is bound to by then), and the host's
// own hold (the global shortcut), which the page losing focus does not release: the person is in another app.
let heldKey=null,hostHold=false;
// Say one thing: the microphone opened for exactly one turn; null when it is not. `spoke`: a turn began since.
let oneTurnOpen=null;
// How long a call may go without a sign of a person before it asks, and then leaves.
var IDLE_MS=15*60*1000,IDLE_WARN_MS=60*1000,lastPersonSignal=Date.now(),idleWarned=false,idleTimer=null;
let screenHeld=false,wakeRequest=null,wakeEpoch=0,wakeRetries=0,stopWatchingLock=null;
/* ----- the call's voice (`host().voice`): it hears the person and says the replies; the page only carries what it
 * reports to the room, and hands it what the room sends ----- */
let voice=null;
let voiceOwner=null;
const conversationCalls=new Map();
const relay=createTurnRelay();
// The voice listens only when the person wants it and there is a conversation to say it to: in a call with none
// selected nothing is heard (2026-09-26).
// Nor while the call moves to another machine (`moveCall`): nobody is there to hear it.
let moving=false;
function applyMicState(){for(const entry of conversationCalls.values())entry.call.mute(!state.micEnabled)}
function showScreenLock(lockState,note){state.screenLock={state:lockState,note}}
async function keepScreenAwake(){
 // Asked for while connecting too: Safari grants the lock to the tap that started the
 // call, and by the end of the preparation chain that gesture has expired.
 if(!(state.ws||state.connecting)||document.hidden||screenHeld||wakeRequest)return;
 // Settings → Advanced may leave the screen to the system: a call that goes on with it off.
 if(!readCallPreferences().keepAwake)return;
 // Where the host decides (an app keeps its computer awake as any app does) there is nothing to hold here.
 const awake=pageHost().presence.screenAwake;
 if(!awake)return;
 const epoch=wakeEpoch;
 const request=(async()=>{
  const outcome=await awake.acquire();
  if(outcome==='unsupported'){showScreenLock('off','session.screen.unsupported');return}
  if(outcome==='failed'){showScreenLock('off','session.screen.failed');return}
  // Released while it was asking: the host let that lock go itself, and what it released is not this call's to use.
  if(epoch!==wakeEpoch)return;
  if(document.hidden){awake.release();return}
  screenHeld=true;wakeRetries=0;showScreenLock('on','session.screen.on');
  // The system takes the lock back on its own — a screen that locked once, a route change. While the call is up and
  // the room is on screen, ask again.
  stopWatchingLock??=awake.onReleased(()=>{
   if(!screenHeld)return;
   screenHeld=false;showScreenLock('off','session.screen.released');
   if(state.ws&&!document.hidden&&wakeRetries<3){++wakeRetries;setTimeout(()=>{if(state.ws&&!document.hidden)keepScreenAwake()},1000)}
  });
 })();
 wakeRequest=request;
 try{await request}finally{if(wakeRequest===request)wakeRequest=null}
}
function releaseScreenWakeLock(){
 ++wakeEpoch;screenHeld=false;wakeRequest=null;wakeRetries=0;
 pageHost().presence.screenAwake?.release();
 showScreenLock('','');
}
let textAttempt=null;
try{state.roomSeen=JSON.parse(sessionStorage.getItem('voice-room-seen')||'{}')}catch{}
try{state.history=JSON.parse(sessionStorage.getItem('voice-room-transcript')||'[]');if(!Array.isArray(state.history))state.history=[]}catch{}
// Kept per machine too: the newest rows of each, so a reload finds every machine's conversations, not the busiest's.
const SAVED_PER_MACHINE=300;
function save(){try{sessionStorage.setItem('voice-room-transcript',JSON.stringify(newestPerMachine(state.history,SAVED_PER_MACHINE)))}catch{}}
function newestPerMachine(rows,limit){
 const counts=new Map(),kept=[];
 for(let i=rows.length-1;i>=0;i--){const row=rows[i],node=conversationOf(row.thread)?.node||'',n=(counts.get(node)||0)+1;counts.set(node,n);if(n<=limit||row.role==='assistant'&&['partial','not_heard'].includes(row.hearing))kept.push(row)}
 return kept.length===rows.length?rows:kept.reverse();
}
// The conversation the call talks to, by its key (machine and thread); the room's own name for it is `targetThread`.
function targetId(){return conversationKey(state.callNode,state.roomBinding?.thread_id)}
function targetThread(){return state.roomBinding?.thread_id||null}
function historyThreadId(){return viewedOf(state)}

// A refusal is a sentence, or a key with its sentence (sidevoice-core's refusals): rejected with both, for `roomError`
// to say by its key — the sentence, in whatever language it came, only behind Details.
async function api(path,options,fp=state.callNode){const lived=state.sessionId,token=pairings.list.find(p=>p.fp===fp)?.token,r=await request(path,options,fp);
 // A 401 that says the device was removed is said at once, not once the pairing is saved as revoked (a pairing replaced meanwhile is not accused); any other is a machine that cannot be reached.
 if(r.status===401)throw worded(unreached(roomStore.getState().facts,fp,pairings.list.find(p=>p.fp===fp)?.token===token&&await removedAnswer(r)));const d=await r.json();if(!r.ok)throw refusedRequest(d.detail,fp,lived);return d}
// The room no longer has this device in the call (`room.browser_absent`): its session was dropped, the machine restarted
// or the call moved to no conversation. The call is taken again the way a dropped socket's is, on a new session; what the
// refused request says meanwhile is this page's own sentence, never the machine's.
function refusedRequest(detail,fp,lived){
 const refusal=refusalError(detail);
 if(refusal.key!==DEVICE_ABSENT)return refusal;
 const rejoin=shouldRejoin(refusal,{inCall:fp===state.callNode&&!!state.ws&&!!state.sessionId&&!state.connecting,sameSession:lived===state.sessionId,reconnecting:state.reconnecting});
 if(!rejoin)return refusal;
 rejoinAbsent();
 return worded(bundled('room.failure.deviceAbsentRejoining').text);
}
function rejoinAbsent(){
 const epoch=connectEpoch,socket=state.ws;
 // The old session is gone for the room: nothing to resume, and its socket is let go as a hang-up.
 resumeToken=null;state.ws=null;
 if(socket){socket.onclose=socket.onmessage=socket.onerror=null;try{socket.close(1000)}catch{}}
 void lostConnection(null,epoch);
}
const post=(path,body,fp=state.callNode,signal)=>api(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),...(signal?{signal}:{})},fp);
/* ----- what the call owes its machine: the outbox (`outbox.js`) -----
 * A turn of the person's and what became of a reply are each one message with its own `client_msg_id`, which the machine
 * remembers: sent twice it is taken once and acknowledged either way. So each waits here until acknowledged, and is
 * said again on every socket the call gets until then, and on the same socket after a backoff (`resendDelay`: 1 s, 2 s, 5 s, 10 s,
 * then every 15 s) while it stays unacknowledged. Per tab: another tab's call is another call. */
const OUTBOX_SCOPE_KEY='sidevoice.outbox-scope';
function outboxScope(){try{let scope=sessionStorage.getItem(OUTBOX_SCOPE_KEY);if(!scope){scope=crypto.randomUUID();sessionStorage.setItem(OUTBOX_SCOPE_KEY,scope)}return scope}catch{return 'page'}}
const outbox=createOutbox({scope:outboxScope(),orderStore:(()=>{try{return globalThis.localStorage??null}catch{return null}})()});
// What an earlier load of this tab kept may come back after the call has already flushed: it goes once it is here.
// flushOutbox sends only on the open socket of the current session, so a hang-up or a new session meanwhile is safe.
// Nothing goes before they are: a message said now must not pass one kept before the reload.
let outboxReady=false;
outbox.ready.then(()=>{outboxReady=true;hideAllRemoved();flushOutbox()},()=>{outboxReady=true});
// While a new session's room has not said which conversation this browser is on, nothing goes on its socket.
let outboxHold=null;
// The page's clock for the resend backoff, and the one timer that wakes the outbox when its oldest entry is due again.
let resendClock=()=>Date.now(),resendTimer=null,textTimer=null,textTries=0;
// A text posted straight to the room, still on its way: it is a text ahead of every turn said meanwhile.
// Each is bounded: a request that hangs lets go after DIRECT_TEXT_MS, and a hang-up or a move lets go of all of them.
const directBarrier=new Set();let DIRECT_TEXT_MS=30000,DIRECT_ABORT_GRACE_MS=2000;
// When the texts' backoff is up, and a count that makes a request of an earlier session or socket ignored when it answers.
let textDue=0,textGen=0;
function armResend(socket){
 clearTimeout(resendTimer);resendTimer=null;
 // The oldest entry said on this socket: one still held (a turn the room had no room for) never keeps a later one from its retry.
 const head=outbox.list().find(entry=>entry.sentOn===socket);
 if(!head)return;
 // Never sooner than a beat: a timer re-arming at once with nothing to say would spin.
 resendTimer=setTimeout(()=>{resendTimer=null;flushOutbox()},Math.max(100,head.resendAt-resendClock()));
 // A retry never keeps a process alive by itself (a browser's timer has no such method; node's, under test, does).
 resendTimer?.unref?.();
}
// A message for the room, kept under the `client_msg_id` the page gives it.
// Null when the outbox is full (a bound no person reaches): that message is refused, never an older one let go.
function keepMessage(kind,type,data,id=crypto.randomUUID()){
 const entry=outbox.add({id,kind,session_id:state.sessionId,node:state.callNode,payload:{type,data}});
 if(!entry)reportClientError({kind:'outbox-full',message:'refused '+kind});
 return entry;
}
/* Everything waiting, in order, on the socket the call has now, under the session it has now. A turn belongs to the
 * conversation, not to the session that heard it: the room knows it by its `turn_id` on the session that took its start,
 * and as words said while away when this session never took that start (`turn-relay.js`). One socket keeps them in
 * order, so nothing waits for the room's answers. An entry still unacknowledged on this socket when its backoff is up is
 * said again, and with it every entry after it, in order: the oldest unacknowledged one is never passed. Anything for
 * another machine is let go. */
function flushOutbox(socket=state.ws){
 // A socket carries nothing until the room has answered its hello with the session it speaks for, nor before the outbox is back.
 if(!outboxReady||outboxHold||!socket||socket.readyState!==SOCKET_OPEN||!state.sessionId||socket.session!==state.sessionId)return;
 void flushTexts();
 const first=outbox.list().find(entry=>entry.sentOn===socket);
 const redo=!!first&&resendClock()>=first.resendAt,gone=new Set();
 for(let again=true;again;){
  again=false;
  // A text and the turns are one order: a turn written after a text waits until the text is taken (it is kept until then).
  let textAhead=directBarrier.size>0;
  for(const entry of outbox.list()){
   if(entry.kind==='text'){textAhead=true;continue}
   if(textAhead&&entry.kind==='user-turn')continue;
   if(gone.has(entry.id)||(entry.sentOn===socket&&!redo))continue;
   if(entry.node!==state.callNode){outbox.remove(entry.id);continue}
   // What a reply of another call became is that call's. A reply of an earlier session of this call is reported on: the
   // room counts what this device says for the earlier session it was sent to.
   if((entry.kind==='speech'&&entry.session_id!==state.sessionId)||((entry.kind==='playback'||entry.kind==='hearing')&&!callSessions.has(entry.session_id))){outbox.remove(entry.id);continue}
   let data=entry.payload.data;
   if(entry.kind==='user-turn'){
    // A start made for a session the room has replaced is never answered there: the room takes each message once
    // per device, so sent again it is only acknowledged. Its turn's end goes as words said while away.
    if(data.phase==='started'&&entry.session_id!==state.sessionId){outbox.remove(entry.id);continue}
    const route=relay.route(data,resendClock()-entry.created);
    if(route.hold)continue;
    if(route.drop){outbox.remove(entry.id);continue}
    data=route.send;
    if(data.offline)nameOfflineRow(data.turn_id,state.sessionId+':user-turn:'+data.turn_id);
   }
   try{socket.send(JSON.stringify({type:entry.payload.type,data:{...(entry.kind==='user-turn'?withSpeakingStyle(data):data),session_id:state.sessionId,client_msg_id:entry.id}}))}catch{return}
   // Said again on the same socket: the relay knows it already, and a start it held was said as a message of its own.
   const again_=entry.sentOn===socket;
   entry.sentOn=socket;gone.add(entry.id);
   entry.sends=again_?(entry.sends||1)+1:1;entry.resendAt=resendClock()+resendDelay(entry.sends);
   if(again_||entry.kind!=='user-turn')continue;
   // A held turn's start went: its words, earlier in the outbox, go on the next pass.
   if(data.phase==='started'){if(relay.sent(data.turn_id,entry.id,data))again=true;continue}
   // A turn of this session ended: a start the room had no room for is said again, after it, as a new message.
   const retry=data.offline?null:relay.ended(data.turn_id,entry.id,entry.payload.data);
   if(retry){if(!keepMessage('user-turn','voice-user-turn',retry))return;again=true;break}
  }
 }
 // An entry that was due but did not go (one held behind its start, say) waits its next backoff like the others.
 if(redo)for(const entry of outbox.list())if(entry.sentOn===socket&&!gone.has(entry.id))entry.resendAt=resendClock()+resendDelay(entry.sends||1);
 armResend(socket);
 // A turn let go above may have been what an older-turn text was waiting behind.
 if(queuedTexts().length)void flushTexts();
}
// Words said while away become the room's own row: the bubble takes that row's id, so history and receipts find it.
function nameOfflineRow(turnId,id){
 const mine=r=>r.turn_id===turnId&&r.segment!==id;if(!state.history.some(mine))return;
 state.history=state.history.map(r=>mine(r)?{...r,segment:id,offline:true,delivery:takeReceipt(id)||r.delivery}:r);save();markHistorySeen();
}

/* Refusals of one of this page's own messages that give the person nothing to do, so they raise no banner: the room
 * keeps the message for later (`room.turns_full`, `room.input_ended`), or has nothing to apply it to. The latter is
 * `room.stale_utterance`: a report of how a reply played or was heard (`voice-playback`, `reply-hearing`), about a reply
 * the room no longer knows — it restarted, or the reply's call or row is gone. Expected, and a second try would be
 * refused the same way. */
const QUIET_REFUSALS=new Set(['room.turns_full','room.input_ended','room.stale_utterance']);

/* ----- the replies being said -----
 * The voice says a reply as something of its own (a handle); the room names it by its `utterance_id`. While a reply
 * lives the page keeps one for the other: the room may withdraw it (`voice-reply-withdrawn`), and how it ended is the
 * room's `voice-playback`. Where its reader is lights the reply's bubble. */
const replies=new Map(); // core utterance_id → queued or active reply
// The sessions the room has given this call so far. The call is one for as long as the person stays in it: a reply sent
// to an earlier session of it is still this call's to play, and its reports go to the room under the current one.
const callSessions=new Set();
const replyQueue=[];
const threadEpochs=new Map();
function acceptEpoch(thread,epoch){if(Number.isInteger(epoch))threadEpochs.set(thread,Math.max(epoch,threadEpochs.get(thread)??epoch))}
/* Whether a reply is late is the room's alone: it withdraws what a turn with words made late (`voice-reply-withdrawn`),
 * and it says so ahead of acknowledging those words (sidevoice-core#248). So a turn holds what waits in this page's
 * queue from its start until the room has taken its end: `closingTurns`, by turn, with the end's message once kept.
 * A turn that came to nothing withdraws nothing, and all of it plays on. */
const closingTurns=new Map(); // wire turn id → {thread, id: the end's outbox id, or null until it is kept}
function closingThreads(){
 const kept=new Set(outbox.list().map(entry=>entry.id));
 for(const [turn,closing] of closingTurns)if(closing.id&&!kept.has(closing.id))closingTurns.delete(turn);
 return [...closingTurns.values()].map(closing=>closing.thread);
}
const openVoiceTurns=new Map();
const awaitingTurnAck=new Map();
const startMessageTurns=new Map();
const turnWireIds=new Map(),usedWireIds=new Set();
let callGeneration=0;
function clearTurnLifecycle(){
 ++callGeneration;turnNodes.clear();openVoiceTurns.clear();replyQueue.length=0;
 turnWireIds.clear();usedWireIds.clear();
 awaitingTurnAck.clear();startMessageTurns.clear();threadEpochs.clear();closingTurns.clear();turnSend=Promise.resolve();turnSendPending=0;
}
let speechOutput='on';
let stoppingReplies=false;
// Only the conversation in focus sounds, connected or not: with the window shown the one on screen, minimised the one
// selected on the call card (`focusedThread`). The call's voice is its conversation's, so it sounds only while the
// call is on the one in focus; the focus leaving it, by a pick or by the window going away, stops what it says at once.
function callInFocus(){const focused=focusedThread(state,document.hidden);return focused===targetId()||!targetId()&&isLeaving(conversationOf(focused)?.thread)}
let inFocus=true;
function followFocus(){const now=callInFocus(),lost=inFocus&&!now;inFocus=now;if(lost)stopReplies('focus_changed')}
function reportPlayback(said,data){
 if(said.terminal)return;
 if(data.status!=='playing')said.terminal=true;
 keepMessage('playback','voice-playback',{utterance_id:said.reply.utterance_id,...data});flushOutbox();
}
function reportHearing(said,data){
 const reply=said.reply;
 keepMessage('hearing','reply-hearing',{history_id:reply.history_id,utterance_id:reply.utterance_id,
  ...playbackHearing(data,reply.text,said.action??said.withdrawn??data.reason)});
 flushOutbox();
}
/* An agent that leaves (disconnect, archive) while the person is in its conversation and its reply sounds or waits to:
 * the reply is heard to its end, the conversation stays on screen LEAVE_GRACE_MS more (as gone, nothing can be sent to
 * it: the room closed it already), then it closes as any other. With nobody in it, or no voice to hear it, it closes at once. */
let LEAVE_GRACE_MS=5000;
const pendingReplies=thread=>[...replies.values()].filter(said=>said.reply.thread_id===thread&&!said.terminal);
const isLeaving=thread=>!!thread&&!!links.get(state.callNode)?.leaving?.has(thread);
// The longest a closed conversation is kept for its replies: one held behind an open turn would keep it for ever.
let LEAVE_HOLD_MAX_MS=60000;
function startLeaving(fp,link,thread){
 if(link.closed?.has(thread)||link.graced?.has(thread)||fp!==state.callNode||!state.ws||speechOutput!=='on')return false;
 if(!conversationCalls.has(conversationKey(fp,thread))||!pendingReplies(thread).length)return false;
 const leave={timer:null,cap:null};
 leave.cap=setTimeout(()=>endLeaving(fp,link,thread,leave),LEAVE_HOLD_MAX_MS);
 (link.leaving||(link.leaving=new Map())).set(thread,leave);
 // What was written to it and never left this device never will.
 failTexts(entry=>entry.node===fp&&entry.payload.data.thread===thread);
 updateComposer();
 return true;
}
// The grace is over (or the hold ran out): the conversation closes as any other, by the participants' next answer.
function endLeaving(fp,link,thread,leave){
 if(link.leaving?.get(thread)!==leave)return;
 clearTimeout(leave.timer);clearTimeout(leave.cap);
 link.leaving.delete(thread);(link.graced||(link.graced=new Set())).add(thread);
 void refreshPeople(fp).then(updateComposer);
}
// A hang-up or a left session ends every hold: nothing of a conversation gone is kept for a call that is over.
function clearLeaving(){
 for(const link of links.values()){
  for(const leave of link.leaving?.values()||[]){clearTimeout(leave.timer);clearTimeout(leave.cap)}
  link.leaving?.clear();
 }
}
function graceLeaving(thread){
 const fp=state.callNode,link=links.get(fp),leave=link?.leaving?.get(thread);
 if(!leave||leave.timer||pendingReplies(thread).length)return;
 leave.timer=setTimeout(()=>endLeaving(fp,link,thread,leave),LEAVE_GRACE_MS);
}
function finishReply(said,data){
 if(replies.get(said.reply.utterance_id)!==said)return;
 if(data.reason==='user_interrupted'||data.reason==='newer_turn')audioLog.record('barge-in',{reason:data.reason,heard_chars:data.heard_chars??null,mic_level:lastMicLevel,playback_level:lastPlaybackLevel,mic_state:state.voiceState?.microphone??null});
 reportPlayback(said,data);
 reportHearing(said,data);
 replies.delete(said.reply.utterance_id);
 graceLeaving(said.reply.thread_id);
 if(state.karaokeState?.segment===speechSegment(said.reply))state.karaokeState=null;
 if(!stoppingReplies)drainReplies();
}
function stopReplies(reason,stops=()=>true){
 stoppingReplies=true;
 for(const said of [...replies.values()]){
  if(!stops(said))continue;
  if(said.action!=='user_skipped')said.action=reason;
  if(said.saying)said.saying.cancel();
  else finishReply(said,{status:'unplayed',...(reason==='user_skipped'?{}:{reason})});
 }
 stoppingReplies=false;
 drainReplies();
}
function drainReplies(){
 if([...replies.values()].some(said=>said.saying&&!said.terminal))return;
 while(replyQueue.length){
  const said=replyQueue[0];
  if(replies.get(said.reply.utterance_id)!==said){replyQueue.shift();continue}
  const reply=said.reply;
  const openHere=new Set([...openVoiceTurns.values(),...awaitingTurnAck.values(),...closingThreads()].filter(thread=>thread===reply.thread_id));
  const eligibility=moving?'focus_changed':replyEligibility(reply,{sessionId:state.sessionId,earlierSessions:callSessions,threadId:isLeaving(reply.thread_id)?reply.thread_id:targetThread(),focused:callInFocus(),epoch:threadEpochs.get(reply.thread_id),openTurns:openHere,output:speechOutput});
  if(eligibility==='hold')return;
  replyQueue.shift();
  if(eligibility!=='play'){finishReply(said,{status:'unplayed',reason:eligibility});continue}
  const saying=conversationCalls.get(conversationKey(state.callNode,reply.thread_id))?.call.say(reply.text,reply.language?{language:reply.language}:undefined);
  if(!saying){finishReply(said,{status:'unplayed',reason:'voice_off'});continue}
  said.saying=saying;
  saying.onEvent(event=>{
   if(replies.get(reply.utterance_id)!==said)return;
   if(event.type==='playing'){said.playing=true;state.karaokeState={segment:speechSegment(reply),from:0,to:0};reportPlayback(said,{status:'playing'})}
   else if(event.type==='progress'){said.held=false;state.karaokeState={segment:speechSegment(reply),...sayingRange(event,reply.text)}}
   // The person spoke over it: it waits for their turn, lit up to what was heard. Their words end it (its `done`); a
   // turn that comes to nothing lets it go on, and the room hears nothing of the pause.
   else if(event.type==='held'){said.held=true;state.karaokeState={segment:speechSegment(reply),...sayingRange({sounding:null,heard_chars:event.heard_chars},reply.text)}}
   else if(event.type==='done')finishReply(said,playbackReport(event.outcome,reply.text,said.withdrawn,said.action));
  });
  void saying.outcome.then(outcome=>finishReply(said,playbackReport(outcome,reply.text,said.withdrawn,said.action))).catch(()=>{});
  return;
 }
}
// Skipping what sounds now, without saying anything: only this device stops hearing it, the reply stays written, and
// what is queued after it plays on.
function skipReply(){for(const said of replies.values())if(said.playing){said.action='user_skipped';said.saying.cancel();return}}
// The room took back replies it sent and this call has not finished: each is cancelled, and its end says why.
function withdrawReplies(d){
 if(d.session_id!==state.sessionId)return;
 for(const id of d.utterance_ids||[]){const said=replies.get(id);if(!said)continue;said.withdrawn=d.reason;if(said.saying)said.saying.cancel();else finishReply(said,{status:'unplayed',reason:d.reason})}
}
function markHistorySeen() {
    const id = historyThreadId(), seen = Math.max(state.roomSeen[id] || 0, ...state.history.filter(r => r.thread === id).map(r => r.seq || 0));
    if (seen !== (state.roomSeen[id] || 0)) {
        state.roomSeen = { ...state.roomSeen, [id]: seen };
        try {
            sessionStorage.setItem('voice-room-seen', JSON.stringify(state.roomSeen));
        }
        catch { }
    }
}
function add(role, text, segment, thread = targetId(), metadata = {}) { // thread: the conversation's key
 if (!text?.trim())
    return; const key = metadata.history_id || (segment == null ? null : state.sessionId + ':' + segment), node = conversationOf(thread)?.node; const existing = key && state.history.find(r => r.segment === key && conversationOf(r.thread)?.node === node); if (existing) {
    state.history = state.history.map(r => r === existing ? { ...r, text, ...metadata } : r);
    save();
    markHistorySeen();
    return;
} state.history = [...state.history, { segment: key, thread, role, text, session: state.sessionId, revision: segment?.toString().startsWith('user-turn:') ? Number(segment.slice(10)) : undefined, ...metadata, name: role === 'user' ? '' : state.people.find(p => personKey(p) === thread)?.title || state.roomBinding?.title || '', time: metadata.time || Date.now() }]; capHistory(); save(); markHistorySeen(); }
// What this page keeps of each machine's conversations: its newest rows, so a busy machine never pushes another's out.
const HISTORY_PER_MACHINE=1000;
function capHistory(){const kept=newestPerMachine(state.history,HISTORY_PER_MACHINE);if(kept!==state.history)state.history=kept}
function cancelCurrentInput(){if(!state.userTurn||state.cancelledInput)return;conversationCalls.get(state.userTurn.thread)?.call.cancelInput();cancelDraft(state.userTurn);if(oneTurnOpen)closeOneTurn()}

function cancelDraft(turn){state.cancelledInput=true;state.history=state.history.filter(r=>!(r.segment===turn.segment&&r.thread===turn.thread));save();partial('');markHistorySeen()}
function partial(text){state.pendingUserText=text||''}
// The text box comes and goes with the call view: with none mounted there is nothing to update.
/* The conversation the text box writes to, or none: the one in view while the call is up (even when the room is away, or
 * the agent is, or no conversation has been chosen on the room yet) — never held back by whether anything answers. */
function composerFor(){
 const viewed=historyThreadId();
 if(!(state.ws||state.reconnecting)||!viewed||state.switching||isLeaving(conversationOf(viewed)?.thread))return null;
 return (targetId()?viewed===targetId():conversationOf(viewed)?.node===state.callNode)?viewed:null;
}
const queuedTexts=()=>outbox.list().filter(entry=>entry.kind==='text');
// Whether the room can take text now: the call is on it with this conversation chosen, its machine answers, and nothing older is waiting.
function takesTextNow(viewed){return !!state.ws&&!!state.sessionId&&outboxReady&&targetId()===viewed&&linkBase(state.callNode)!=null&&!outbox.list().some(entry=>entry.kind==='text'||entry.kind==='user-turn')}
function updateComposer(){const input=$('text-message'),send=$('text-send');if(!input||!send)return;const viewed=composerFor(),ready=!!viewed;input.disabled=!ready;send.disabled=!ready||state.textSending;input.placeholder=translator()('transcript.placeholder');}
/* Text the room cannot take now waits in the outbox under the id it will go with, its bubble pending, and goes once the room is
 * back (`flushTexts`); a hang-up or a move first leaves it unsent (`failTexts`), the mark every message that never arrived has. */
function queueText(viewed,text,id=crypto.randomUUID()){
 const entry=keepMessage('text','text',{thread:conversationOf(viewed).thread,text},id);
 // A full outbox refuses it: its bubble says so, the mark every message that never arrived has.
 add('user',text,null,viewed,{history_id:'queued:'+id,draft:false,delivery:entry?'pending':'not_sent'});
}
// The rows of turns whose words never reached the machine say so (`not_sent`), as a text's bubble does: a hang-up or a move
// lets go of them, and they would otherwise stay pending for ever.
// `not_sent` for a turn never put on a socket, `uncertain` for one that was but never acknowledged (the room may have it).
function failTurnRows(turns,mark='not_sent'){
 const ids=new Set(turns);if(!ids.size)return;
 state.history=state.history.map(r=>r.turn_id&&ids.has(r.turn_id)&&(r.delivery==='pending'||r.delivery==null)?{...r,delivery:mark}:r);save();
}
const unsentTurns=which=>outbox.list().filter(entry=>entry.kind==='user-turn'&&entry.payload.data.phase==='finished'&&which(entry)).map(entry=>entry.payload.data.turn_id);
function markLetGoTurns(which){
 failTurnRows(unsentTurns(entry=>which(entry)&&!entry.sentOn));
 failTurnRows(unsentTurns(entry=>which(entry)&&!!entry.sentOn),'uncertain');
}
// The text backoff belongs to the texts that wait: with none left, or on a new socket, it starts again.
function clearDirectTexts(){for(const direct of directBarrier){clearTimeout(direct.timer);clearTimeout(direct.fallback);try{direct.abort?.abort()}catch{}}directBarrier.clear()}
function resetTextBackoff(){clearTimeout(textTimer);textTimer=null;textTries=0;textDue=0;textGen++}
function failTexts(which=()=>true){
 const gone=queuedTexts().filter(which);
 for(const entry of gone)outbox.remove(entry.id);
 if(!queuedTexts().length)resetTextBackoff();
 if(!gone.length)return;
 const ids=new Set(gone.map(entry=>'queued:'+entry.id));
 state.history=state.history.map(r=>ids.has(r.segment)?{...r,delivery:'not_sent'}:r);save();
}
// One queued text to the room, by its id (which the room takes once): 'sent', 'later' (the machine did not answer, or the call
// changed under it, or the room is busy) or 'refused' (it said no, and will again).
async function deliverText(entry){
 const {thread,text}=entry.payload.data;
 syncRemovals();
 if(removing(entry.node,thread))return 'refused';
 try{
  // A request that hangs is stopped after DIRECT_TEXT_MS and tried again under the same id (the room takes each once).
  const abort=new AbortController(),timer=setTimeout(()=>{try{abort.abort()}catch{}},DIRECT_TEXT_MS);
  try{
   const r=await request('/api/presentation/text',{method:'POST',headers:{'Content-Type':'application/json'},signal:abort.signal,body:JSON.stringify(withSpeakingStyle({text,thread_id:thread,session_id:state.sessionId,binding_id:state.roomBinding.binding_id,message_id:entry.id}))},entry.node);
   return r.ok?'sent':r.status>=500||[401,408,409,429].includes(r.status)?'later':'refused';
  }finally{clearTimeout(timer)}
 }catch{return 'later'}
}
// Oldest first, one at a time, and only on the conversation each was written for, once the call is on the room with it chosen.
let flushingTexts=false;
async function flushTexts(){
 if(flushingTexts||directBarrier.size>0||!queuedTexts().length||resendClock()<textDue)return;
 flushingTexts=true;
 let sent=false,failed=false;
 try{
  for(const entry of queuedTexts()){
   syncRemovals();
   if(removalsOpen(entry.node))await removalGate(entry.node);
   const socket=state.ws;
   if(!outbox.get(entry.id))continue;
   if(entry.node!==state.callNode){failTexts(item=>item===entry);failed=true;continue}
   if(removing(entry.node,entry.payload.data.thread)){failTexts(item=>item===entry);failed=true;continue}
   if(removalFlights.has(entry.node))break;
   // A turn said before this text goes first, and is taken (acknowledged) before the text follows it.
   {const kept=outbox.list();if(kept.some((other,at)=>other.kind==='user-turn'&&at<kept.indexOf(entry)))break}
   if(outboxHold||!socket||socket.readyState!==SOCKET_OPEN||socket.session!==state.sessionId||state.roomBinding?.thread_id!==entry.payload.data.thread)break;
   const gen=textGen,answer=await deliverText(entry);
   if(answer==='later'){
    // An answer of an earlier session or socket (a hang-up, a move, a new socket meanwhile) arms nothing.
    if(gen!==textGen)break;
    clearTimeout(textTimer);const wait=resendDelay(++textTries);textDue=resendClock()+wait;textTimer=setTimeout(()=>{textTimer=null;flushOutbox()},wait);textTimer?.unref?.();break}
   textTries=0;
   if(answer==='refused'){failTexts(item=>item===entry);failed=true;continue}
   outbox.remove(entry.id);sent=true;
   // Its bubble gives way to the room's own row, which the history brings.
   await refreshHistory(entry.node);
   state.history=state.history.filter(r=>r.segment!=='queued:'+entry.id);save();
  }
 }finally{flushingTexts=false}
 if(!queuedTexts().length)resetTextBackoff();
 if(sent||failed)flushOutbox();
}
async function sendText(){personSignal();const input=$('text-message'),text=input?.value;if(text==null)return;let viewed=composerFor();if(state.textSending||!text.trim()||!viewed)return;syncRemovals();if(removalsOpen(conversationOf(viewed).node)){state.textSending=true;updateComposer();try{await removalGate(conversationOf(viewed).node)}finally{state.textSending=false}if(composerFor()!==viewed||input.value!==text){updateComposer();return}}if(removing(conversationOf(viewed).node,conversationOf(viewed).thread)){updateComposer();return}if(!takesTextNow(viewed)){queueText(viewed,text);input.value='';updateComposer();return}const destination=targetThread(),key=JSON.stringify([state.sessionId,targetId(),text]);if(textAttempt?.key!==key)textAttempt={key,id:crypto.randomUUID()};const attempt=textAttempt;state.textSending=true;// It has its place in the outbox from the start (under the id it goes with), so what is said after it waits behind it, and a hung request leaves it there.
const kept=keepMessage('text','text',{thread:conversationOf(viewed).thread,text},attempt.id);
if(!kept){state.textSending=false;updateComposer();setRoomError(bundled('room.failure.textNotSent').text);return}
const direct={id:attempt.id,abort:new AbortController()};directBarrier.add(direct);direct.timer=setTimeout(()=>{direct.timedOut=true;try{direct.abort.abort()}catch{}
 // Should the request ignore the abort, the barrier is let go all the same a moment later.
 direct.fallback=setTimeout(()=>{if(directBarrier.delete(direct))flushOutbox()},DIRECT_ABORT_GRACE_MS)},DIRECT_TEXT_MS);updateComposer();setRoomError('');try{await post('/api/presentation/text',withSpeakingStyle({text,thread_id:destination,session_id:state.sessionId,binding_id:state.roomBinding.binding_id,message_id:attempt.id}),state.callNode,direct.abort.signal);if(input.value===text)input.value='';outbox.remove(attempt.id);if(textAttempt===attempt)textAttempt=null;await refreshHistory(state.callNode)}catch(e){
 // A request that hung past its time is stopped and the text kept: it goes from the queue under the very id it had (the room
 // takes each once), in its place, and its bubble waits as a queued text's does.
 if(direct.timedOut&&outbox.get(attempt.id)){add('user',text,null,viewed,{history_id:'queued:'+attempt.id,draft:false,delivery:'pending'});if(textAttempt===attempt)textAttempt=null;if(input.value===text)input.value=''}
 else{outbox.remove(attempt.id);setRoomError(roomError(e,'room',bundled('room.failure.textNotSent').text))}
}finally{state.textSending=false;clearTimeout(direct.timer);clearTimeout(direct.fallback);directBarrier.delete(direct);updateComposer();flushOutbox()}}
// Taken where they bubble to, not on the box itself, so a box mounted after this runs sends too.
document.addEventListener('submit',event=>{if(event.target?.id!=='text-composer')return;event.preventDefault();return sendText()});
document.addEventListener('keydown',event=>{if(event.target?.id==='text-message'&&event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();$('text-composer')?.requestSubmit()}});
// A box mounted later renders disabled: it is brought up to date as it appears.
let composerBox=$('text-message');
// Its placeholder is written here, so it is written again in a language chosen later.
onUiLanguage(updateComposer);
new MutationObserver(()=>{const box=$('text-message');if(box===composerBox)return;composerBox=box;updateComposer()}).observe(document.body,{childList:true,subtree:true});
function updateMic(){updateComposer()}
function setMic(enabled,{keepOneTurn=false}={}){if(!keepOneTurn)oneTurnOpen=null;personSignal();state.micEnabled=enabled;applyMicState();updateMic();syncNowPlaying();if(enabled)void askMicrophone()}
function setSpeechOutput(next){
 if(next===speechOutput)return;
 speechOutput=next;state.speechOutput=next;
 if(next!=='on')stopReplies(next);
 if(state.sessionId){keepMessage('speech','voice-speech',next==='on'?{on:true}:{on:false,reason:next});flushOutbox()}
 if(next!=='on')acknowledgeDisplayedHistory();
 if(next==='on')drainReplies();
}
function releaseHold(){spaceDown=false;heldKey=null;state.holding=false;if(holding){holding=false;setMic(false)}}
// ----- the host's global hold to talk, and Say one thing -----
// The desktop app calls these from its global shortcuts and the headset's buttons (window.sidevoiceActions), whatever the page
// has focus on. Hold to talk is the Space key's hold, kept down by the host and not let go of by the page losing focus.
function holdStart(){
 if(!voice||hostHold)return;
 hostHold=true;personSignal();
 if(!state.micEnabled){holding=true;setMic(true);state.holding=true}
}
function holdEnd(){if(!hostHold)return;hostHold=false;releaseHold()}
// Say one thing: the microphone opens for one turn, and mutes again when that turn is told or taken back. A second press while
// it is open ends it (what was said is sent; nothing said, the microphone is muted at once). With the microphone already open,
// a press changes nothing: it was opened by the person, who closes it.
function oneTurn(){
 if(!voice)return;
 if(oneTurnOpen){
  if(state.userTurn){for(const entry of conversationCalls.values())void entry.call.endInput?.()}
  else closeOneTurn();
  return;
 }
 if(state.micEnabled)return;
 holding=false;oneTurnOpen={spoke:false,key:targetId(),generation:callGeneration,call:conversationCalls.get(targetId())?.call.id??'local',turn:null};setMic(true,{keepOneTurn:true});
}
function closeOneTurn(){if(!oneTurnOpen)return;oneTurnOpen=null;setMic(false)}
// The voice's turns, as they begin and end: the one turn is the first that starts in the conversation and the call it was
// opened for, and it is over when that very turn is told (sent) or cancelled. A turn of another conversation, or of another
// call (a late one of a call since replaced), is not it: the call is the instance the key was pressed on, by its own id: it neither takes it nor ends it.
function oneTurnSeen(event,source){
 const open=oneTurnOpen;
 if(!open||source.generation!==open.generation||open.generation!==callGeneration||conversationKey(source.node,source.thread_id)!==open.key||source.call.id!==open.call)return;
 const id=source.call.id+'\0'+event.turn_id;
 if(event.phase==='started'){if(!open.turn){open.turn=id;open.spoke=true}}
 else if(open.turn===id)closeOneTurn();
}

document.addEventListener('click',event=>{for(const menu of document.querySelectorAll('.participant-menu[open],.call-menu[open]'))if(!menu.contains(event.target))menu.open=false});
document.addEventListener('keydown',event=>{if(event.key==='Escape')for(const menu of document.querySelectorAll('.participant-menu[open],.call-menu[open]'))menu.open=false});
// A conversation, by its key, for the call: on the call's machine the room is asked to move the binding; on another
// machine the call moves there (`moveCall`).
/* ----- the call's pick: one state, one owner -----
 * The person's latest pick is the conversation this tab remembers (`rememberThread`); `pick.revision` counts the picks.
 * Asking the room for it is one operation at a time, `pick.op`: its id, the call it was asked in (connect epoch, session,
 * machine) and the pick it asked for. `state.switching` is that operation being on its way. An answer is applied only
 * while its operation is still `pick.op`: a hang-up, a move, a new session or a close of its conversation let go of it
 * (`letGoOfSelect`), and then its answer changes nothing. `pick.answered` is the pick the room said yes to in this
 * session: it is not asked for again by itself (a room whose binding does not follow would be asked on every beat). */
const pick={revision:0,op:null,ops:0,answered:null,leftAt:0};
const answeredKey=(session,revision,key)=>session+'\0'+revision+'\0'+key;
function letGoOfSelect(){if(!pick.op)return;pick.op=null;state.switching=false;applyMicState()}
/* A select this page let go of that the room took all the same, in the same session: the room's focus moved where the
 * person no longer wants it. What the room said yes to is forgotten (`pick.answered`) and the call is refreshed, which
 * leaves a closed focus (`settleOnOpen`) and asks for the latest pick. */
async function settleLetGo(op){
 if(op.session!==state.sessionId||op.node!==state.callNode)return;
 pick.answered=null;
 await refresh();await reselectRemembered();
}
// Whether conversation `key` is one the room said was closed.
function closedPick(key){const to=conversationOf(key);return !!to&&!!links.get(to.node)?.closed?.has(to.thread)}
/* The one rule for where the call settles: never on a conversation the room said was closed (the room takes a select
 * of one, so a late or another device's answer can put the call there). Checked on every refresh. When the latest pick
 * is open and another conversation, selecting it is what moves the call off the closed one (`reselectRemembered`).
 * Otherwise the call leaves that focus, as one operation of the pick's (`pick.op`), and is then brought to the latest
 * open pick, or to none. A leave that fails is tried again at most once a call beat (`pick.leftAt`), never at once.
 * Returns whether the call is to wait for a leave rather than ask for the pick. */
const LEAVE_EVERY_MS=1500;
function settleOnOpen(fp){
 const key=targetId(),binding=state.roomBinding?.binding_id;
 if(pick.op)return !!pick.op.leave;
 if(!key||!closedPick(key)||!binding||!state.sessionId)return false;
 const wanted=pickOn(fp);
 if(wanted&&conversationKey(wanted.node,wanted.thread)!==key)return false;
 if(Date.now()-pick.leftAt<LEAVE_EVERY_MS)return true;
 pick.leftAt=Date.now();
 const op={id:++pick.ops,key,leave:true,session:state.sessionId,node:fp,epoch:connectEpoch,revision:pick.revision};
 pick.op=op;state.switching=true;applyMicState();
 void post('/api/presentation/leave',{session_id:op.session,binding_id:binding},fp).then(async()=>{
  if(pick.op!==op)return;
  pick.op=null;pick.answered=null;state.switching=false;applyMicState();
  if(op.session===state.sessionId&&op.node===state.callNode){await refresh();await reselectRemembered()}
 },()=>{
  if(pick.op!==op)return;
  pick.op=null;state.switching=false;applyMicState();
  // Not tried again now: the next call beat does. A newer open pick made meanwhile is asked for at once instead.
  const wanted=pickOn(op.node);
  if(wanted&&conversationKey(wanted.node,wanted.thread)!==op.key&&op.session===state.sessionId)void reselectRemembered();
 });
 return true;
}
async function select(key){
 const to=conversationOf(key);
 if(!to||state.switching||key===targetId()||!state.sessionId)return;
 // A machine is not moved onto while its removals are being told to it.
 syncRemovals();
 if(removing(to.node,to.thread))return;
 if(removalsOpen(to.node))await removalGate(to.node);
 if(removing(to.node,to.thread)||state.switching||!conversationOf(key)||key===targetId()||!state.sessionId)return;
 if(to.node!==state.callNode)return moveCall(to.node,to.thread);
 const op={id:++pick.ops,key,session:state.sessionId,node:state.callNode,epoch:connectEpoch,revision:pick.revision};
 const mine=()=>pick.op===op&&op.epoch===connectEpoch&&op.session===state.sessionId&&op.node===state.callNode;
 pick.op=op;state.switching=true;applyMicState();
 let newer=false;
 try{
  await post('/api/presentation/select',{thread_id:to.thread,session_id:op.session},op.node);
  if(!mine()){void settleLetGo(op);return}
  pick.answered=answeredKey(op.session,op.revision,key);
  // A pick made while this one was on its way is the newer: it is kept, and asked for as soon as this one is done.
  if(pick.revision===op.revision)rememberThread(key);else newer=true;
  await refresh();
 }catch(e){
  if(!mine())return;
  // A machine that is away, or did not answer, is asked again on the beat. A room that refuses the pick (its refusal
  // names a key) leaves the call where it is, and the screen goes back to the conversation the call is on: what is on
  // screen is never another than the one the microphone talks to because of a refusal.
  if(!machineAway(e)){
   setRoomError(roomError(e));
   // It falls back to where the call is, unless that is closed: then to no conversation, and the call leaves it.
   if(e?.key&&pick.revision===op.revision){rememberThread(closedPick(targetId())?null:targetId());if(state.viewedThread===key)state.viewedThread=null;markHistorySeen();updateComposer()}
  }
 }finally{if(pick.op===op){pick.op=null;state.switching=false;applyMicState()}}
 if(newer&&pick.op===null&&op.session===state.sessionId)await reselectRemembered();
}
// Answers can arrive out of order, and one asked before this page had a session describes nobody: either
// would read as the binding changing and cancel a reply just handed to this page.
let refreshAsked=0,refreshApplied=0;
/* A page older than the one the room serves keeps its old behaviour until somebody reloads it, and an iPhone
 * kept the old one through reloads (2026-09-26). Out of a call it reloads itself — under an address naming
 * the new build, so no cache can answer with the old one; in a call it says so and waits for the hang-up. */
function followServedBuild(served){
 const page=window.sidevoiceBuildId||'dev';
 if(!served||page==='dev'||served===page)return;
 // In a call it waits, said in the updates' list too (webUpdate, whose Reload loads it at once), and loads after the hang-up.
 if(state.ws||state.connecting||state.reconnecting){if(state.webUpdate!==served)roomStore.patch({webUpdate:served});return}
 try{if(sessionStorage.getItem('sidevoice.reloadedFor')===served)return;sessionStorage.setItem('sidevoice.reloadedFor',served)}catch{}
 const query=new URLSearchParams(location.search);query.set('v',served);
 location.replace(location.pathname+'?'+query);
}
async function refresh(){const fp=state.callNode;if(linkBase(fp)==null)return;const asked=++refreshAsked,session=state.sessionId;try{
 const d=await api(roomQuery('/api/presentation',fp),undefined,fp);
 if(asked<refreshApplied||session!==state.sessionId||fp!==state.callNode)return;
 const nextThread=d.binding?.thread_id||null;
 const onCall=nextThread?conversationCalls.get(conversationKey(fp,nextThread)):null;
 if(nextThread!==targetThread()||d.binding?.binding_id!==state.roomBinding?.binding_id||nextThread&&(voice!==onCall?.call||stoppedByVoice(onCall))){
  try{await routeConversation(fp,nextThread,d.binding?.binding_id)}catch(error){voiceFailed(error)}
  if(asked<refreshApplied||session!==state.sessionId||fp!==state.callNode)return;
 }
 // A call that lost its microphone and has none yet is given it again at the beat, where one can be had.
 const listening=nextThread?conversationCalls.get(conversationKey(fp,nextThread)):null;
 if(listening&&microphoneConfirmed())giveMicrophone(listening);
 refreshApplied=asked;
 const previousThread=targetId(),changed=state.roomBinding?.binding_id!==d.binding?.binding_id;roomStore.batch(()=>{state.roomBinding=d.binding;
  // The call's conversation is the pick when there is none, unless it is closed (here, for this device): the call leaves it.
  if(d.binding?.thread_id&&!rememberedOn(fp)&&!closedPick(targetId()))rememberThread(targetId());
  if(d.binding?.thread_id)acceptEpoch(d.binding.thread_id,d.binding.epoch);
 // An explicitly empty view survives the call's binding being replaced or lost on the same conversation; only the call
 // moving to another conversation puts the view back on the call.
 if(changed){if(state.viewedThread!==NO_VIEW||targetId()&&(callBeforeEmptyView||previousThread)&&targetId()!==(callBeforeEmptyView||previousThread))state.viewedThread=null;state.turns={};if(previousThread!==targetId())state.harness=Object.fromEntries(Object.entries(state.harness).filter(([id])=>id!==previousThread));
  // A new binding on the same conversation is a rejoin, not a move: what is playing for it goes on, and whether it
  // plays is its voice's to say (`applyRoute`).
  state.pendingUserText='';state.userLive=false;markHistorySeen()}
 updateComposer();
 const call=d.call?.id===state.sessionId?d.call:null;raiseCallError(call);});
 applyMicState();
 // Only the call moving to another conversation stops what it says. The room losing the conversation for a while (its
 // machine restarting) or giving it back is no move: what the voice already says for it plays to its end (#220).
 const now=targetId();
 if(now&&previousThread!==now)stopReplies('focus_changed',said=>!(said.saying&&said.thread===now));else drainReplies();
 // The page follows the build of whoever serves it: this answer's only when the machine itself served the page.
 if(target===''&&linkBase(fp)==='')followServedBuild(d.room?.web_build);
 // The conversations (and each one's model and effort) come on a slower beat: the first answer asks for them at once, so
 // the stage is whole from the start rather than six seconds later.
 if(!links.get(fp)?.peopleAnswered)void refreshPeople(fp);
 // A pick the room has not taken yet (it was on its way to another, or the machine did not answer) is asked again,
 // once the conversations have said which ones were closed. A binding that has just gone (a close, the machine
 // restarting) is left to the conversations' next answer, which says whether it was closed.
 const link=links.get(fp);
 // Asked at once, not at the next slower beat, so the pick is not held longer than the answer takes.
 if(link&&previousThread&&!now){link.goneAt=link.peopleAsked||0;void refreshPeople(fp)}
 if(!settleOnOpen(fp)&&link?.peopleAnswered)void reselectRemembered();
}catch{}}
const HISTORY_ROLES=new Set(['user','assistant']);
function readableHistoryRow(r){return !!r&&typeof r==='object'&&typeof r.id==='string'&&!!r.id&&typeof r.text==='string'&&HISTORY_ROLES.has(r.role)}
// Recent history omits an older miss once it is heard elsewhere. Resolve only retained misses absent from
// the projection: an explicit row or missing ID is authoritative, while ordinary absence is not.
async function resolveProtectedHistory(fp,messages,link,base){
 const seen=new Set(messages.filter(readableHistoryRow).map(row=>row.thread+'\0'+row.id));
 const byThread=new Map();
 for(const row of state.history){
  const source=conversationOf(row.thread);
  if(source?.node!==fp||row.role!=='assistant'||!['partial','not_heard'].includes(row.hearing)||!row.segment||seen.has(source.thread+'\0'+row.segment))continue;
  if(!byThread.has(source.thread))byThread.set(source.thread,[]);
  byThread.get(source.thread).push(row.segment);
 }
 for(const [thread,ids] of byThread){
  for(let i=0;i<ids.length;i+=64){
   const batch=ids.slice(i,i+64),wanted=new Set(batch);
   const path='/api/presentation/history?thread_id='+encodeURIComponent(thread)+batch.map(id=>'&resolve_id='+encodeURIComponent(id)).join('');
   const answer=await api(roomQuery(path,fp),undefined,fp);
   if(links.get(fp)!==link||link.base!==base)return;
   if(!Array.isArray(answer?.resolved)||!Array.isArray(answer?.missing_ids))throw Error('history resolution missing');
   const resolved=[];
   const missing=new Set();
   for(const row of answer.resolved)if(readableHistoryRow(row)&&row.thread===thread&&wanted.has(row.id))resolved.push(row);
   for(const id of answer.missing_ids)if(wanted.has(id))missing.add(thread+'\0'+id);
   mergeHistoryRows(fp,resolved,missing);
  }
 }
}
// Each machine's history: its rows carry the conversation's key, so the same thread name on two machines is two
// conversations. The call's machine is asked on the call's beat, every other one on the machines' beat.
const writtenHearing=new Map();
function acknowledgeWrittenReply(fp,r){
 if(fp!==state.callNode||!state.sessionId||r.role!=='assistant'||typeof r.id!=='string')return;
 const marker=':voice:',at=r.id.lastIndexOf(marker);
 if(at<0||r.hearing==='heard')return;
 const key=state.sessionId+'\0'+r.id;
 const decision=writtenReplyHearing(r,{outputMuted:speechOutput!=='on',displayed:historyThreadId()===conversationKey(fp,r.thread)});
 if(!decision)return;
 const previous=writtenHearing.get(key);
 if(previous==='heard'||previous===decision.outcome)return;
 writtenHearing.set(key,decision.outcome);
 keepMessage('hearing','reply-hearing',{history_id:r.id,utterance_id:r.id.slice(at+marker.length),...decision});
 flushOutbox();
}
function acknowledgeDisplayedHistory(){
 const viewed=historyThreadId();
 for(const row of state.history){
  if(row.thread!==viewed||row.role!=='assistant')continue;
  const to=conversationOf(row.thread);
  if(to?.node===state.callNode)acknowledgeWrittenReply(to.node,{id:row.segment,thread:to.thread,role:row.role,status:row.audio,hearing:row.hearing});
 }
}
function mergeHistoryRows(fp,rows,missing=new Set()){
    let changed = false;
    for (const r of rows) {
        // A row this page cannot draw — no id, no text, or a role it does not know (sidevoice-core#112) — is left out,
        // not the rest of the history with it.
        if (!readableHistoryRow(r)) continue;
        const thread = conversationKey(fp, r.thread), marker = ':voice:', suffix = r.role === 'assistant' && r.id.includes(marker) ? r.id.slice(r.id.lastIndexOf(marker)) : null;
        let row = state.history.find(h => h.segment === r.id && h.thread === thread);
        const aliases = suffix ? state.history.filter(h => h !== row && h.role === 'assistant' && h.segment?.endsWith(suffix) && h.thread === thread && h.text === r.text) : [];
        if (!row && aliases.length) {
            row = aliases.shift();
            changed = true;
        }
        if (aliases.length) {
            state.history = state.history.filter(h => !aliases.includes(h));
            changed = true;
        }
        const patch = { segment: r.id, thread, role: r.role, text: r.text, name: r.role === 'user' ? '' : state.people.find(p => personKey(p) === thread)?.title || r.name, time: r.time, seq: r.seq, session: r.session, revision: r.revision, epoch: r.epoch, audio_reason: r.audio_reason, heard_chars: r.heard_chars, hearing:r.hearing, hearing_unconfirmed:!!r.hearing_unconfirmed, globally_heard: r.globally_heard, offline: r.offline, interrupted: ['interrupted', 'disconnected'].includes(r.status), replayable: !!r.replayable, draft: false, delivery: r.role === 'user' ? r.status : undefined, audio: r.role === 'assistant' ? r.status : undefined };
        if(row?.hearing==='heard'&&patch.hearing!=='heard'){
            // A receipt confirmed after this snapshot was taken cannot be undone by it.
            Object.assign(patch,{hearing:'heard',hearing_unconfirmed:false,globally_heard:true,audio:row.audio,audio_reason:row.audio_reason,replayable:false,interrupted:row.interrupted});
        }
        if(Number.isInteger(row?.heard_chars)&&row.hearing!=null){
            const newer=Math.max(row.heard_chars,Number.isInteger(patch.heard_chars)?patch.heard_chars:0);
            if(newer>0&&patch.hearing!=='heard')patch.hearing='partial';
            patch.heard_chars=newer;
        }
        if (!row) {
            state.history = [...state.history, patch];
            changed = true;
        }
        else if (JSON.stringify({ ...row, ...patch }) !== JSON.stringify(row)) {
            state.history = state.history.map(r => r === row ? { ...r, ...patch } : r);
            changed = true;
        }
        acknowledgeWrittenReply(fp,r);
    }
    if(missing.size){
        const kept=state.history.filter(row=>!missing.has(conversationOf(row.thread)?.thread+'\0'+row.segment)||conversationOf(row.thread)?.node!==fp);
        if(kept.length!==state.history.length){state.history=kept;changed=true}
    }
    if (changed) {
        capHistory();
        save();
        markHistorySeen();
    }
    if (fp !== state.callNode) return;
    for (const r of state.history) {
        if (conversationOf(r.thread)?.node !== fp) continue;
        const turn = (r.session || state.sessionId) + ':user-turn:' + r.revision;
        if (state.turns[turn] && r.delivery && r.delivery !== state.turns[turn].status)
            presenceReceipt(turn, r.delivery);
    }
}
async function refreshHistory(fp=state.callNode) { const link = links.get(fp), base = link?.base; if (base == null) return; const asked=link.historyAsked=(link.historyAsked||0)+1; try {
    const data = await api(roomQuery('/api/presentation/history', fp), undefined, fp);
    if (links.get(fp) !== link || link.base !== base || asked<(link.historyApplied||0) || !Array.isArray(data?.messages)) return;
    link.historyApplied=asked;
    // Recent messages should render without waiting for older IDs, which may need several slow queries.
    mergeHistoryRows(fp,data.messages);
    if(!link.historyResolution){
        const resolution=resolveProtectedHistory(fp,data.messages,link,base).catch(()=>{});
        link.historyResolution=resolution;
        void resolution.finally(()=>{if(link.historyResolution===resolution)link.historyResolution=null});
    }
    await link.historyResolution;
}
catch { } }
// Joining a room lands on a conversation of the machine joined: the one this tab remembers, else the first one
// listening in the list. With none at all, the list opens by itself — empty, which says so — once per call (2026-09-26).
let emptyListShownFor=null;
async function selectOnlyListeningConversation(){
 if(targetId()||state.switching||!state.ws)return false;
 const listening=state.people.filter(person=>person.node===state.callNode&&person.available&&person.reach?.state==='listening');
 if(!listening.length){
  if(emptyListShownFor!==state.sessionId){emptyListShownFor=state.sessionId;window.dispatchEvent(new Event('sidevoice-conversations-open'))}
  return false;
 }
 await select(personKey(listening[0]));return true;
}
// A machine's conversations, each row the room's own with the machine it came from. An answer from a link that has
// moved since describes nobody it can talk to. Resolves whether an answer was applied (false: none came, or a newer ask
// superseded this one).
async function refreshPeople(fp=state.callNode){
 const link=links.get(fp),base=link?.base;if(base==null)return;
 const asked=link.peopleAsked=(link.peopleAsked||0)+1,session=state.sessionId,askedAt=orderStamp();
 let applied=false;
 // The removals the machine had acknowledged when this was asked: only an answer to a request issued after the
 // acknowledgement says anything of it, so only these can be settled by this answer.
 syncRemovals();
 const acknowledged=new Set(pendingRemovals.filter(row=>row.node===fp&&row.taken).map(removalKey));
 try{
  const data=await api(roomQuery('/api/presentation/participants',fp),undefined,fp);
  if(links.get(fp)!==link||link.base!==base||asked!==link.peopleAsked||fp===state.callNode&&session!==state.sessionId||!Array.isArray(data?.participants))return;
  link.peopleAnswered=true;
  // Only an explicit leave reported by the paired Core retires a remembered card. Missing rows alone are not a
  // closure: the connector may still be registering after Core restart, or the response may be partial.
  const reported=new Set((Array.isArray(data.closed_threads)?data.closed_threads:[]).filter(thread=>typeof thread==='string'));
  // A conversation the room reports closed (an agent that left or was archived registers its thread there) while its last
  // reply sounds or waits to is closed on screen only after it has been heard and kept a moment more (`startLeaving`); until then it is not among the closed ones, and shows as gone.
  const leaving=link.leaving||(link.leaving=new Map()),graced=link.graced||(link.graced=new Set());
  for(const [thread,leave] of [...leaving])if(!reported.has(thread)){clearTimeout(leave.timer);clearTimeout(leave.cap);leaving.delete(thread)}
  for(const thread of [...graced])if(!reported.has(thread))graced.delete(thread);
  const closed=new Set([...reported].filter(thread=>!leaving.has(thread)&&!startLeaving(fp,link,thread)));
  for(const thread of closed)forgetCard(fp,thread);
  // What this device removed and its machine has not taken yet stays out of the list, whatever the answer says.
  // A removal the machine has taken is settled by an answer asked after it: one that still lists the conversation means the
  // machine shows it again (its agent connected anew), so it is shown; one that does not list it is what the machine does
  // for a conversation this device removed, and the removal is let go of.
  syncRemovals();
  const listedNow=new Set(data.participants.map(person=>person.thread_id));
  const removedHere=new Set(pendingRemovals.filter(row=>row.node===fp).map(row=>row.thread_id));
  // A removal is let go of only once what keeps it closed for this device afterwards is safely kept (`removedHereOf`),
  // unless the answer has it back or closed for every device: until then its row here is what protects it.
  const stored=removedHereOf(fp);
  const settled=pendingRemovals.filter(row=>row.node===fp&&row.taken&&acknowledged.has(removalKey(row))
   &&(stored.has(row.thread_id)||listedNow.has(row.thread_id)||reported.has(row.thread_id)));
  if(settled.length){
   // Settled, they are applied as far as this tab is concerned: an event about them arriving late must not apply them
   // to the conversation as the revival shows it.
   for(const row of settled)appliedRemovals.add(removalKey(row));
   // Only the removals read, under the id they were read with: one made again since is another and stays.
   void changeRemovals(list=>list.filter(row=>!settled.some(done=>sameRemoval(done.node,done.thread_id,done.id)(row)&&row.taken)));
  }
  const revived=new Set(settled.filter(row=>listedNow.has(row.thread_id)).map(row=>row.thread_id));
  // A conversation removed on this device is closed for this device, past its removal being settled: the machine keeps it
  // open while another device shows it, and leaves this device's call on it. So the call leaves it and never goes back to it
  // (`settleOnOpen`, `pickOn`), until the machine, asked after the removal, lists it for this device again (its agent connected
  // anew) or closes it for every device, which takes every call off it. What another tab kept is read again here, for a tab
  // that missed its event; only a removal still to be settled is written from here, and only what this answer lets go of is
  // taken out (`changeRemovedHere`: not one made again since it was asked).
  const removed=link.removed,dropped=[];
  for(const [thread,at] of stored)if(!(removed.get(thread)>=at))removed.set(thread,at);
  for(const thread of removedHere)if(!removed.has(thread))removed.set(thread,orderStamp());
  for(const [thread,at] of [...removed])if(revived.has(thread)||!removedHere.has(thread)&&at<askedAt&&(reported.has(thread)||listedNow.has(thread))){removed.delete(thread);dropped.push(thread)}
  newestRemoved(removed);
  void changeRemovedHere(fp,[...removedHere].filter(thread=>removed.has(thread)&&!stored.has(thread)),dropped,askedAt);
  for(const thread of removed.keys())closed.add(thread);
  link.closed=closed;
  const hidden=thread=>closed.has(thread)||removedHere.has(thread)&&!revived.has(thread);
  // A select of a conversation closed elsewhere is let go of, as one closed here (`closeParticipant`).
  if(pick.op?.node===fp&&!pick.op.leave&&closed.has(conversationOf(pick.op.key)?.thread))letGoOfSelect();
  // Only an answer asked after a binding went says whether it was closed (`goneAt`).
  if(link.goneAt!=null&&asked>link.goneAt)link.goneAt=null;
  const reachable=new Set(link.people.filter(person=>person.available).map(person=>person.thread_id));
  const merged=new Map(link.people.filter(person=>!hidden(person.thread_id))
   .map(person=>[person.thread_id,{...person,available:false,reach:{state:'offline'}}]));
  // One row per binding: a thread with a live binding is not made offline by another binding's row, whatever the order.
  const answered=new Map();
  for(const person of data.participants){
   if(hidden(person.thread_id))continue;
   if(answered.get(person.thread_id)?.available&&!person.available)continue;
   answered.set(person.thread_id,person);merged.set(person.thread_id,{...person,node:fp});
  }
  // A rename still on its way keeps its new name over whatever this answer says: it may have been asked before the room had it.
  for(const [thread,attempt] of link.renaming||[]){const row=!attempt.settled&&merged.get(thread);if(row)merged.set(thread,{...row,title:attempt.title})}
  link.people=[...merged.values()];applied=true;rememberCards(fp,link.people);
  void flushRemovals(fp);
  // The pick's agent coming back is the room getting a binding for it: a pick the room said yes to without the call
  // landing on it is asked for again then (an older room that focuses only a conversation it holds).
  const picked=pickOn(fp);
  if(picked&&!reachable.has(picked.thread)&&link.people.some(person=>person.thread_id===picked.thread&&person.available))pick.answered=null;
  const open=new Set(link.people.map(person=>conversationKey(fp,person.thread_id)));
  for(const entry of [...conversationCalls.values()])if(entry.node===fp&&!open.has(entry.key)&&entry.key!==targetId()&&!leaving.has(conversationOf(entry.key)?.thread))void disposeConversation(entry.key).catch(()=>{});
  if(fp===state.callNode)for(const person of data.participants)acceptEpoch(person.thread_id,person.epoch);
  mergePeople();
  const activity={...state.harness};
  for(const person of data.participants){const key=conversationKey(fp,person.thread_id);
   if(typeof person.working==='boolean')activity[key]=person.working;
   else delete activity[key];
  }
  state.harness=activity;drainReplies();
  // A pick this tab has on the call's machine is never replaced by the first conversation that listens: not while it is
  // asked for, not while the room's answer is still to be seen, not while a closure is still to be confirmed.
  if(fp===state.callNode)await reselectRemembered()||!pickOn(fp)&&await selectOnlyListeningConversation();
 }catch{}
 return applied;
}
/* The machines' beat: every live machine is located while it has no address (or its proof is old), and asked for its
 * conversations — and, unless the call is on it, its history — once it has one. The call's machine also has the call's
 * own quicker beat (`callBeat`). */
const beatLocates=new Map();
function locateOnBeat(fp){
 if(beatLocates.has(fp))return;
 const pending=Promise.resolve().then(()=>locate(fp)).finally(()=>{if(beatLocates.get(fp)===pending)beatLocates.delete(fp)});
 beatLocates.set(fp,pending);
}
function machinesBeat(){
 roomStore.patch({machinesAt:Date.now()});
 for(const fp of liveMachines()){
  const link=links.get(fp),fresh=link?.base!=null&&Date.now()-(verified.get(link.base)||0)<VERIFIED_FOR_MS&&link.doubted!==link.base;
  if(!link||link.base==null||!fresh&&!pairings.list.find(p=>p.fp===fp)?.local)locateOnBeat(fp);
  if(link?.base!=null){void refreshPeople(fp);if(fp!==state.callNode)void refreshHistory(fp)}
 }
}
function callBeat(){if(state.callNode==null)return;void refresh();void refreshHistory(state.callNode);void flushTexts()}
/* ----- pairing this device with a machine (`device-pairing.js`) ----- */
function openPairing(note=''){roomStore.patch({pairingOpen:true,pairingNote:note})}
function closePairing(){roomStore.patch({pairingOpen:false,pairingNote:''})}
// A machine no longer knows this device's token: the pairing is kept, saying so, and its conversations with it. When it
// is the call's machine the call ends. A new code is asked for only when the refusal answers something the person did
// on that machine — the call, or an action on its page (`asked`): one the page met while merely watching it says so in
// its row, and asks nothing of a person who may be busy with another.
// `token`: the credential that was refused — one a pairing made since has replaced is not this pairing's to lose.
// Resolves true when it ended the call, false when it left the call alone (the caller of a refused call then ends it).
// Only for the core's own word that the device was removed (DEVICE_REMOVED); callers check it.
async function pairingRefused(fp,{call=false,token=null,asked=false}={}){
 const pairing=pairings.list.find(p=>p.fp===fp);if(!pairing||pairing.revoked||token!=null&&pairing.token!==token)return;
 let revoked=false;
 await keepPairings(current=>{
  const latest=current.list.find(p=>p.fp===fp);
  if(!latest||latest.revoked||token!=null&&latest.token!==token)return current;
  revoked=true;return revokedPairing(current,fp);
 });
 if(!revoked)return;
 settleLink(fp,null,'revoked');
 const onCall=fp===state.callNode&&(call||inCallNow());
 if(!onCall&&!asked)return;
 // Said of the machine that refused, whichever one the call is on.
 const text=reachNote({...roomStore.getState().facts,callNode:fp});
 if(onCall){callEndedBy('failed',text);disconnect('pairing_revoked');reachFailure={text,node:fp};failJoin({text})}
 openPairing(text);
 return onCall;
}
// A code, redeemed where the machine proves it is itself: from then on one more machine, live at once, call or not.
async function pairDevice(code,name,address=''){
 const about=await describeTarget();if(about)targetAbout=about;
 const defaultName=currentDeviceName();
 const outcomes=[];
 let redeemed;
 try{redeemed=await redeemPairingCode(code,{name:name||defaultName,address,target,about,origin:location.origin,observe:(candidate,proof)=>{if(!proof.ok)outcomes.push(reachOutcome(candidate,proof))}})}
 catch(error){reachLog.pairing(outcomes,error);throw error}
 const {pairing,base}=redeemed;
 if(localPairing?.fp===pairing.fp){
  try{await machineFetch(pairing.fp)(base.base+'/api/device/devices/'+encodeURIComponent(pairing.device_id),withToken({method:'DELETE'},pairing.token))}catch{}
  closePairing();return {host:localPairing.host};
 }
 await keepPairings(current=>withPairing(current,pairing));
 void hostAgentsController.load(pairing.fp);
 verified.set(base.base,Date.now());hostAgentBases.set(pairing.fp,base.base);
 if(!(pairing.fp===state.callNode&&state.ws))settleLink(pairing.fp,base,'ok');
 closePairing();
 return {host:pairing.host};
}
// A machine's addresses, edited by the person: this app's own list, kept on the pairing where the pairing is kept. A new
// one joins the list the machine is reached by only once it answers there as itself (identity proof); one that does not is
// refused, and nothing is ever kept unproven. The proof is bound to the name asked (host-bound, web#669): a proxy that does not
// pass the name on is refused as `host-mismatch`. The editable pairing is a remote one.
function editablePairing(fp){const pairing=pairings.list.find(p=>p.fp===fp);if(!pairing||pairing.local||pairing.revoked)throw pairingError('unavailable','pairing-unavailable');return pairing}
const unavailable=()=>pairingError('unavailable','pairing-unavailable');
async function addMachineAddress(fp,text,{replacing=null}={}){
 const pairing=editablePairing(fp);
 const found=await proveNewAddress(pairing,text,{origin:location.origin,replacing});
 let saved=false;
 await keepPairings(current=>{
  const latest=current.list.find(p=>p.fp===fp);
  if(!latest||!samePairing(latest,pairing))return current;
  saved=true;
  const urls=(latest.urls||[]).filter(url=>url!==replacing&&url!==found.url);
  // In place when it takes the place of one, else at the end.
  const had=(latest.urls||[]).indexOf(replacing);
  had>=0?urls.splice(had,0,found.url):urls.push(found.url);
  return withAddressList(current,fp,{urls});
 });
 // Revoked or paired again while it was being tried: nothing was kept, and the person is told.
 if(!saved)throw unavailable();
 void locate(fp,{fresh:true});
 return found;
}
// Resolves with what Undo needs to put the entry back exactly as it was (restoreMachineAddress): its place, and whether it answered last.
async function removeMachineAddress(fp,url){
 const pairing=editablePairing(fp);
 let removed=null;
 await keepPairings(current=>{
  const latest=current.list.find(p=>p.fp===fp);
  if(!latest||!samePairing(latest,pairing))return current;
  removed={url,index:(latest.urls||[]).indexOf(url),last:latest.last_url===url};
  return withoutAddress(current,fp,url);
 });
 if(!removed)throw unavailable();
 void locate(fp,{fresh:true});
 return removed;
}
// Undo of a removal: the stored entry back, without asking the machine again (it proved itself when it was kept).
async function restoreMachineAddress(fp,entry){
 const pairing=editablePairing(fp);
 let restored=false;
 await keepPairings(current=>{const latest=current.list.find(p=>p.fp===fp);if(!latest||!samePairing(latest,pairing))return current;restored=true;return withRestoredAddress(current,fp,entry)});
 if(!restored)throw unavailable();
 void locate(fp,{fresh:true});
}
// Forgotten here at once; the machine is asked to revoke the token too, only at an address that proves it is that
// machine — the token goes nowhere else — and without waiting on it: it is a courtesy, not a condition.
async function forgetMachine(fp){
 if(pairings.list.some(p=>p.fp===fp&&p.local))return;
 const pairing=pairings.list.find(p=>p.fp===fp);if(!pairing)return;
 const known=linkBase(fp);
 // The call ends only when it is with the machine forgotten.
 if(fp===state.callNode&&inCallNow())disconnect('forgotten');
 await keepPairings(current=>withoutPairing(current,fp));
 if(pairing.revoked)return;
 // Gone from here at once; the machine is told now if it answers, else whenever it does (pendingRevokes).
 const told=await revokeOn(pairing,known!=null&&Date.now()-(verified.get(known)||0)<VERIFIED_FOR_MS?known:null);
 if(!told)await keepPendingRevoke(pairing);
}
// A forgotten machine that could not be told: its token is still good there until it is. What is needed to tell it is
// kept (this device's storage, as the pairing was) and tried again — on start, and every few minutes — until it hears.
function pendingRevokes(){return nativeData?nativePendingRevokes:reachableRevokes(pageBook.readRevokes())}
async function writePendingRevokes(list){
 if(nativeData)return nativeTransaction(async()=>{
  const next=typeof list==='function'?list(nativePendingRevokes):list;
  await writePairingProjection(pairings,next);
  nativePendingRevokes=next;publishPairings();
 });
 if(typeof list==='function')list=list(pendingRevokes());
 pageBook.writeRevokes(list);
}
async function keepPendingRevoke(pairing){
 const {fp,device_id,token,urls,public_key,host}=pairing;
 await writePendingRevokes(previous=>[...previous.filter(p=>p.fp!==fp),{fp,device_id,token,urls,public_key,host}]);
}
/** Tells a machine this device is gone (its token revoked there), at an address that proves it is that machine. */
async function revokeOn(pairing,knownBase=null){
 try{
  // The page's own origin is the base '', which is known all the same.
  const place=knownBase!=null?{base:knownBase}:await firstProven(candidateBases(pairing,{target,about:targetAbout,origin:location.origin}),pairing,{get:machineFetch(pairing.fp),origin:location.origin});
  if(!place)return false;
  const response=await machineFetch(pairing.fp)(place.base+'/api/device/devices/'+encodeURIComponent(pairing.device_id),withToken({method:'DELETE'},pairing.token));
  // Gone there already (401/404) is as good as told.
  return response.ok||response.status===401||response.status===404;
 }catch{return false}
}
let revokingPending=false;
async function retryPendingRevokes(){
 if(revokingPending||nativeData&&!nativePairingsReady)return;revokingPending=true;
 try{
  const left=[];
  for(const pending of pendingRevokes()){
   // Paired again since: nothing to revoke.
   if(pairings.list.some(p=>p.fp===pending.fp))continue;
   if(!await revokeOn(pending))left.push(pending);
  }
  await writePendingRevokes(left);
 }finally{revokingPending=false}
}
// (Never holding a process open where timers can: the runtime's tests.)
if(typeof setInterval==='function'){setTimeout(()=>void retryPendingRevokes(),5000)?.unref?.();setInterval(()=>void retryPendingRevokes(),5*60*1000)?.unref?.()}
async function localHostApi(path,options={}){
 const pairing=localPairing;
 if(!pairing||!pairing.urls[0])throw Error('local-host-unavailable');
 const response=await fetch(pairing.urls[0]+path,withToken({...options,redirect:'error'},pairing.token));
 if(!response.ok)throw Error('local-host-request-failed');
 return response;
}
// Where a paired machine is reached now, proved: its pairing and the base its requests go to.
async function hostPlace(fp){
 const pairing=pairings.list.find(item=>item.fp===fp);
 if(!pairing||pairing.revoked)throw Object.assign(Error('unreachable'),{key:'unreachable'});
 let base=pairing.local?pairing.urls[0]:hostAgentBases.get(fp);
 if(base==null||!pairing.local&&Date.now()-(verified.get(base)||0)>=VERIFIED_FOR_MS){
  if(pairing.local)base=pairing.urls[0];
  else{
   let place=null;
   try{place=await firstProven(candidateBases(pairing,{target,about:targetAbout,origin:location.origin}),pairing,{get:machineFetch(fp),origin:location.origin})}catch{}
   if(!place)throw Object.assign(Error('unreachable'),{key:'unreachable'});
   base=place.base;verified.set(base,Date.now());hostAgentBases.set(fp,base);
   // A machine found here is found for its conversations too — one watched, still paired as it was asked, and not
   // the call's on another address.
   if(linkBase(fp)==null&&liveMachines().includes(fp)&&samePairing(pairings.list.find(p=>p.fp===fp),pairing)&&!(fp===state.callNode&&state.ws))settleLink(fp,place,'ok');
  }
 }
 // The page's own origin is a valid, empty prefix. Keep it distinct from a missing base so a node
 // served by this page can be proved and its authenticated API can use root-relative paths.
 if(typeof base!=='string')throw Object.assign(Error('unreachable'),{key:'unreachable'});
 return {pairing,base};
}
// A request to a paired machine with its token, as the machine answered it. The caller owns the timeout: a long poll holds
// for longer than hostApi waits.
async function hostFetch(fp,path,options={}){
 // The token goes to the machine named by the base: a path that could name another host is never sent with it.
 if(!isHostPath(path))throw Object.assign(Error('request_invalid'),{key:'request_invalid'});
 const {pairing,base}=await hostPlace(fp);
 let response;
 try{response=await machineFetch(fp)(base+path,withToken({...options,redirect:'error'},pairing.token))}
 catch(error){if(error?.name==='AbortError')throw error;throw Object.assign(Error('unreachable'),{key:'unreachable'})}
 if(response.status===401)void pairingRefused(fp,{token:pairing.token,asked:true}).catch(()=>{});
 return response;
}
async function hostApi(fp,path,options={}){
 const {pairing,base}=await hostPlace(fp);
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),23000);
 let response;
 try{response=await machineFetch(fp)(base+path,withToken({...options,signal:abort.signal,redirect:'error'},pairing.token))}
 catch(error){throw Object.assign(Error('unreachable'),{key:error?.name==='AbortError'?'timeout':'unreachable'})}
 finally{clearTimeout(timer)}
 let data=null;
 try{data=await response.json()}catch{}
 // Asked of the machine from its page — its agents, its devices, its card: the person's own act on it.
 if(response.status===401){if(data?.error===DEVICE_REMOVED)void pairingRefused(fp,{token:pairing.token,asked:true}).catch(()=>{});throw Object.assign(Error('unreachable'),{key:'unreachable'})}
 if(!response.ok){
  const failure=data?.error&&typeof data.error==='object'?data.error:data;
  const key=typeof failure?.key==='string'&&/^[a-z0-9._-]+$/.test(failure.key)?failure.key:response.status===503?'no-connector':'request-failed';
  const params=failure?.params&&typeof failure.params==='object'?Object.fromEntries(Object.entries(failure.params).filter(([,value])=>typeof value==='string'||typeof value==='number'&&Number.isFinite(value))):undefined;
  throw Object.assign(Error(key),{key,params});
 }
 return data;
}
function hostAgentState(fp){return state.hostAgents[fp]}
function setHostAgentState(fp,next){roomStore.patch({hostAgents:{...state.hostAgents,[fp]:next}})}
const hostAgentsController=createHostAgentsController({request:hostApi,
 hasHost:fp=>pairings.list.some(pairing=>pairing.fp===fp&&!pairing.revoked),getState:hostAgentState,setState:setHostAgentState,
 removeState:fp=>{const next={...state.hostAgents};delete next[fp];roomStore.patch({hostAgents:next})}});
function discardHostAgents(fp){
 hostAgentsController.invalidate(fp);
 hostAgentBases.delete(fp);
}
function discardChangedHostAgents(previous,next){
 for(const old of previous.list){
  const current=next.list.find(pairing=>pairing.fp===old.fp);
  if(!current||current.revoked||current.token!==old.token)discardHostAgents(old.fp);
 }
}
function scanPairedAgents(rescan=false){
 for(const pairing of pairings.list)if(!pairing.revoked)void hostAgentsController.load(pairing.fp,{rescan});
}
// This device in a section of its own, in the desktop app only: its agents and its preparing are asked for
// there, not under Remote machines.
function ownComputerSection(){return !!(state.inApp&&state.localHostAvailable)}
function openAgentSettings(fp){
 settingsSection(ownComputerSection()&&localPairing?.fp===fp?'this-computer':'machines');
 roomStore.patch({settingsAgentRequest:{fp,id:++settingsAgentRequestId}});
}
function deviceRows(data){
 const rows=Array.isArray(data)?data:Array.isArray(data?.devices)?data.devices:[];
 return rows.filter(row=>row&&(typeof row.device_id==='string'||typeof row.id==='string')).map(row=>({device_id:row.device_id||row.id,name:row.name||null,kind:row.kind||'code',current:!!row.current,
  created_at:row.created_at??row.created??null,last_seen_at:row.last_seen_at??row.last_seen??null}));
}
async function localHostDevices(){
 return deviceRows(await(await localHostApi('/api/device/devices',{headers:{accept:'application/json'},cache:'no-store'})).json());
}
async function revokeLocalHostDevice(id){
 await localHostApi('/api/device/devices/'+encodeURIComponent(id),{method:'DELETE',headers:{accept:'application/json'}});
}
// Any paired machine's devices, asked of it with this device's own pairing: every paired device may list them and
// revoke another (never itself: that is forgetting the machine).
async function machineDevices(fp){return deviceRows(await hostApi(fp,'/api/device/devices',{headers:{accept:'application/json'},cache:'no-store'}))}
async function revokeMachineDevice(fp,id){await hostApi(fp,'/api/device/devices/'+encodeURIComponent(id),{method:'DELETE',headers:{accept:'application/json'}})}
// A device renamed in a machine's list: the machine keeps its name (PATCH, sidevoice-web #75; a contract gap in core).
const renameBody=name=>({method:'PATCH',headers:{'Content-Type':'application/json',accept:'application/json'},body:JSON.stringify({name:clampDeviceName(name)})});
async function renameMachineDevice(fp,id,name){await hostApi(fp,'/api/device/devices/'+encodeURIComponent(id),renameBody(name))}
async function renameLocalHostDevice(id,name){await localHostApi('/api/device/devices/'+encodeURIComponent(id),renameBody(name))}
// Browsers cannot set headers on a WebSocket: the token travels as the second subprotocol, the node answers with the first.
function callProtocols(fp){const pairing=pairings.list.find(p=>p.fp===fp);if(!pairing?.token||pairing.revoked)throw worded(noMachine());return ['sidevoice','sidevoice.token.'+pairing.token]}
// The pick this tab has on machine `fp`, unless the room said it was closed.
function pickOn(fp){const to=conversationOf(rememberedThread());return to?.node===fp&&!links.get(fp)?.closed?.has(to.thread)?to:null}
async function reselectRemembered(){
 // After a reload or a reconnect this tab goes back to the conversation it was on, unless the room says it was closed.
 // Its agent may be away, and the room may not list it at all (a restart lost its binding, its agent has not come back
 // yet): the room takes the pick all the same, and what is said to it waits there for its agent. The hello named it
 // already, but the room honours a hello only for a conversation it holds a binding for (sidevoice-core focus.rs).
 // So does a call that is on another conversation than the latest pick: the pick is the person's, the room never chooses.
 const wanted=rememberedThread(),to=conversationOf(wanted);
 if(!wanted||targetId()===wanted||state.switching||!state.ws||!state.sessionId||to?.node!==state.callNode)return false;
 if(pick.answered===answeredKey(state.sessionId,pick.revision,wanted))return false;
 // A binding that has just gone (a close, here or on another device; the machine restarting) waits for the
 // conversations' next answer, asked after it went, which says whether it was closed.
 if(links.get(to.node)?.goneAt!=null)return false;
 if(links.get(to.node)?.closed?.has(to.thread))return false;
 await select(wanted);return true;
}
// Stats poll only while the modal is open; each opening owns its requests.
let statsEpoch=0,statsTimer=null,statsRequest=null;
const statsNumber=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
function statsDuration(value){return statsNumber(value)?(value<1000?Math.round(value)+' ms':(value/1000).toFixed(2)+' s'):'—'}
function statsMedian(values){
 const sorted=values.filter(statsNumber).sort((a,b)=>a-b),n=sorted.length;
 return n?(sorted[Math.floor((n-1)/2)]+sorted[Math.floor(n/2)])/2:null;
}
function statsCell(tag,value){const node=document.createElement(tag);node.textContent=String(value??'—');return node}
function renderLatencyStats(snapshot,thread){
 const measured=(Array.isArray(snapshot?.replies)?snapshot.replies:[]).filter(Boolean);
 const replies=measured.filter(r=>r.thread_id===thread);
 const firstReplies=new Map();
 for(const reply of replies){const key=reply.reply_revision,value=reply.server_ms?.input_queued_to_reply_received_ms;
  if(statsNumber(value)&&(!firstReplies.has(key)||value<firstReplies.get(key)))firstReplies.set(key,value)}
 $('stats-recognition').textContent=statsDuration(statsMedian(replies.map(r=>r.input_ms?.recognition_ms)));
 $('stats-response').textContent=statsDuration(statsMedian([...firstReplies.values()]));
 const t=translator(),states=['queued','playing','playback_finished','interrupted','failed'];
 const rows=replies.slice(-12).reverse().map(r=>{
  const row=document.createElement('tr'),input=r.input_ms||{},server=r.server_ms||{};
  row.append(statsCell('td',r.reply_revision),...[
   input.endpoint_silence_ms,input.recognition_ms,
   server.input_queued_to_reply_received_ms,server.reply_received_to_dispatched_ms
  ].map(value=>statsCell('td',statsDuration(value))),statsCell('td',states.includes(r.status)?t('stats.reply.'+r.status):r.status||'—'));
  return row;
 });
 $('stats-rows').replaceChildren(...rows);
 $('stats-empty').textContent=replies.length?'':t('stats.noRepliesConversation');
 renderLatencyStages(replies.at(-1));
 renderLatencyAggregates(measured);
}
// The last turn, stage by stage in the order they happen; each measured on its own clock, so bars compare, they do not add up.
// The second entry is the stage's stable name: it identifies the row in the aggregates and is what a metric will be called.
// Its label is the key `stats.stage.<name>`.
const LATENCY_STAGES=[
 [r=>r.input_ms?.endpoint_silence_ms,'endpoint_silence'],
 [r=>r.input_ms?.recognition_ms,'recognition'],
 [r=>r.input_ms?.transcript_to_delivery_ms,'transcript_to_delivery'],
 [r=>r.server_ms?.delivery_accepted_to_read_ms??r.server_ms?.input_queued_to_read_ms,'delivery_to_read'],
 [r=>r.server_ms?.read_to_reply_received_ms,'read_to_reply'],
 [r=>r.server_ms?.input_queued_to_reply_received_ms,'input_queued_to_reply'],
 [r=>r.server_ms?.reply_received_to_dispatched_ms,'reply_to_dispatch'],
];
function renderLatencyStages(reply){
 const list=$('stats-stages');if(!list)return;list.replaceChildren();
 const t=translator();
 if(!reply){$('stats-stages-note').textContent=t('stats.noTurn');return}
 const values=LATENCY_STAGES.map(([pick,key])=>[t('stats.stage.'+key),pick(reply)]),max=Math.max(1,...values.map(([,v])=>statsNumber(v)?v:0));
 for(const [label,value] of values){const item=document.createElement('li');const name=document.createElement('span');name.textContent=label;const bar=document.createElement('i');if(statsNumber(value))bar.style.width=Math.max(1,Math.round(value/max*100))+'%';else bar.hidden=true;const amount=document.createElement('b');amount.textContent=statsDuration(value);item.append(name,bar,amount);list.append(item)}
 $('stats-stages-note').textContent=t('stats.stagesScale',{n:reply.reply_revision});
}
// Aggregates over the whole call, from the same snapshot the dialog already polls. Percentiles are
// nearest-rank: every number shown is a measurement that happened, never an interpolation between two.
// A stage nobody measured keeps its row with no numbers; a missing observation is never a zero.
function statsPercentile(sorted,fraction){
 return sorted.length?sorted[Math.min(sorted.length-1,Math.max(0,Math.ceil(fraction*sorted.length)-1))]:null;
}
function statsSummary(values){
 const sample=(Array.isArray(values)?values:[]).filter(statsNumber).sort((a,b)=>a-b),count=sample.length;
 if(!count)return {count:0,mean:null,p50:null,p90:null,max:null};
 return {count,mean:sample.reduce((total,value)=>total+value,0)/count,p50:statsPercentile(sample,0.5),p90:statsPercentile(sample,0.9),max:sample[count-1]};
}
function statsAggregate(replies,stages=LATENCY_STAGES){
 const measured=(Array.isArray(replies)?replies:[]).filter(Boolean);
 const t=translator();
 return stages.map(([pick,key])=>({key,label:t('stats.stage.'+key),...statsSummary(measured.map(reply=>pick(reply)))}));
}
const aggregateColumns=()=>{const t=translator();return [t('stats.column.stage'),'n',t('stats.column.mean'),'p50','p90',t('stats.column.max')]};
function statsThreads(replies){return [...new Set(replies.map(reply=>reply.thread_id).filter(Boolean))]}
function statsConversationName(threadId){const p=state.people.find(person=>person.node===state.callNode&&person.thread_id===threadId);return p?.title||threadId}
function statsAggregateCaption(count){return translator()(count===1?'stats.measured.one':'stats.measured.other',{n:count})}
function statsAggregateTable(caption,rows){
 const wrap=document.createElement('div');wrap.className='stats-table-wrap';
 const table=document.createElement('table');table.className='stats-table';
 const title=document.createElement('caption');title.textContent=caption;
 const head=document.createElement('thead'),headRow=document.createElement('tr');
 headRow.append(...aggregateColumns().map(text=>statsCell('th',text)));head.append(headRow);
 const body=document.createElement('tbody');
 for(const row of rows){
  const line=document.createElement('tr');
  line.append(statsCell('td',row.label),statsCell('td',row.count||'—'),...[row.mean,row.p50,row.p90,row.max].map(value=>statsCell('td',statsDuration(value))));
  body.append(line);
 }
 table.append(title,head,body);wrap.append(table);return wrap;
}
// Whatever the dialog is aggregating right now, so the copy button and the tables never disagree.
let statsReplies=[];
function renderLatencyAggregates(replies){
 const host=$('stats-aggregates');if(!host)return;
 statsReplies=(Array.isArray(replies)?replies:[]).filter(Boolean);
 $('stats-aggregates-copy').disabled=!statsReplies.length;
 const t=translator();
 if(!statsReplies.length){host.replaceChildren();$('stats-aggregates-note').textContent=t('stats.noRepliesCall');return}
 const threads=statsThreads(statsReplies);
 const tables=[statsAggregateTable(t('stats.wholeSession',{measured:statsAggregateCaption(statsReplies.length)}),statsAggregate(statsReplies))];
 // The agent side dominates and differs per harness, so a call that talked to two conversations gets one table each.
 if(threads.length>1)for(const thread of threads){
  const own=statsReplies.filter(reply=>reply.thread_id===thread);
  tables.push(statsAggregateTable(statsConversationName(thread)+' · '+statsAggregateCaption(own.length),statsAggregate(own)));
 }
 host.replaceChildren(...tables);
 $('stats-aggregates-note').textContent=t('stats.aggregatesOver',{measured:statsAggregateCaption(statsReplies.length)});
}
function statsTextTable(caption,rows){
 const columns=aggregateColumns(),cells=[columns,...rows.map(row=>[row.label,row.count?String(row.count):'—',statsDuration(row.mean),statsDuration(row.p50),statsDuration(row.p90),statsDuration(row.max)])];
 const widths=columns.map((_,column)=>Math.max(...cells.map(row=>row[column].length)));
 const line=row=>row.map((cell,column)=>column?cell.padStart(widths[column]):cell.padEnd(widths[column])).join('  ').trimEnd();
 return [caption,line(cells[0]),widths.map(width=>'-'.repeat(width)).join('  '),...cells.slice(1).map(line)].join('\n');
}
function statsAggregatesText(replies){
 const measured=(Array.isArray(replies)?replies:[]).filter(Boolean),threads=statsThreads(measured);
 const t=translator(),blocks=[statsTextTable(t('stats.wholeSession',{measured:statsAggregateCaption(measured.length)}),statsAggregate(measured))];
 if(threads.length>1)for(const thread of threads){
  const own=measured.filter(reply=>reply.thread_id===thread);
  blocks.push(statsTextTable(statsConversationName(thread)+' · '+statsAggregateCaption(own.length),statsAggregate(own)));
 }
 // The audio log goes with the latency tables it is read beside (sidevoice-web#341): technical lines, not translated.
 const audio=audioLog.dump();
 if(audio)blocks.push('Sidevoice · audio diagnostics (last events, oldest first)\n'+audio);
 return [t('stats.copyHeading'),...blocks].join('\n\n');
}
// What the dialog's copy button copies (a CopyButton, the one copy action: it writes, and says how that went): nothing
// while nothing is measured, when its button is disabled too.
function latencyAggregatesText(){return statsReplies.length?statsAggregatesText(statsReplies):''}

/* ----- the turn in the conversation's hands -----
 * Receipts and replies record turn work; the store derives from them, and from what the harness reports, whether the
 * conversation is working on what this browser said. */
let presenceTimer=null;
function presenceReceipt(id,status){
 roomStore.batch(()=>{state.now=Date.now();state.turns=recordReceipt(state,id,status,state.now)});
}
// The timer contributes a clock fact; the store derives everything else from it on every transition.
let receiptDeadline=null;
let playbackThread=null;
function reconcileSession(view){
 const thread=targetId();
 if(thread!==playbackThread){playbackThread=thread;window.sidevoiceUI?.playbackLevel?.clear?.()}
 const deadlines=Object.values(state.turns).filter(t=>!t.settled&&['delivered','unconfirmed'].includes(t.status)&&t.readyAt>state.now).map(t=>t.readyAt);
 const deadline=deadlines.length?Math.min(...deadlines):null;
 if(deadline!==receiptDeadline){clearTimeout(presenceTimer);receiptDeadline=deadline;
  if(deadline!==null)presenceTimer=setTimeout(()=>{receiptDeadline=null;state.now=Math.max(Date.now(),deadline)},Math.max(0,deadline-state.now));
 }
 publishSessionView(view);
}

// ----- uncaught errors: nobody can read a phone's console while driving -----
// An uncaught error in the interface unmounts React and leaves a blank room, and the person it
// happens to is the one who cannot look. The room keeps the last few reports next to the audio ones,
// so the reason is read from the server. Never any transcript text: the message and the stack only.
function reportClientError(report){
 const entry={kind:String(report?.kind||'error').slice(0,40),message:String(report?.message||'').slice(0,400),
  stack:String(report?.stack||'').slice(0,2000),component:String(report?.component||'').slice(0,1000),
  build:String(window.sidevoiceBuildId||'').slice(0,40)};
 if(state.ws?.readyState===SOCKET_OPEN&&state.sessionId){
  try{state.ws.send(JSON.stringify({type:'voice-client-error',data:{session_id:state.sessionId,...entry}}));return}catch{}
 }
 // Before the call exists, or once its socket is gone, a request that outlives the page still reaches the machine.
 // Not a beacon: a beacon cannot carry this device's token.
 // The call's machine, else the first one this page reaches.
 const fp=state.callNode??[...links.values()].find(link=>link.base!=null)?.fp;
 if(fp==null)return;
 request('/api/presentation/client-error',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify(entry)},fp).catch(()=>{});
}
window.sidevoiceReportError=reportClientError;
for(const queued of window.sidevoiceClientErrors||[])reportClientError(queued);
window.sidevoiceClientErrors=[];
function forgetThread(threadId){state.history=state.history.filter(r=>r.thread!==threadId);save();if(state.viewedThread===threadId)state.viewedThread=null;markHistorySeen()}
function versionFacts(){
 const page=window.sidevoiceBuildId||'dev',served=state.roomInfo?.web_build||null;
 const stale=served&&page!=='dev'&&served!==page;
 const t=translator();
 return [[t('stats.fact.pageVersion'),page],[t('stats.fact.servedVersion'),served?t(stale?'stats.served.stale':'stats.served.current',{build:served}):'—'],[t('stats.fact.server'),state.roomInfo?.version||'—']];
}
const MIC_STATES=['idle','muted','listening','speaking'],SPEAKER_STATES=['idle','synthesizing','playing'],SOCKET_STATES=['connecting','open','closing','closed'];
function renderConnectionStats(data,roundTrip){
 const call=state.sessionId&&data?.call?.id===state.sessionId?data.call:null,voiceState=state.voiceState;
 const t=translator(),socket=t('stats.socket.'+(SOCKET_STATES[state.ws?.readyState]||'closed'));
 const facts=[
  ...versionFacts(),
  ['WebSocket',socket],
  [t('stats.fact.http'),statsDuration(roundTrip)],
  [t('stats.fact.session'),state.sessionId||t('stats.noCall')],
  [t('stats.fact.serverAndDevice'),call?t('stats.sameSession'):state.sessionId?t('stats.sessionUnconfirmed'):t('stats.noCall')],
  [t('stats.fact.voice'),t(state.inApp?'stats.voice.app':'stats.voice.page')],
  [t('stats.fact.microphone'),t('stats.mic.'+(MIC_STATES.includes(voiceState?.listening)?voiceState.listening:'idle'))],
  [t('stats.fact.transcribing'),voiceState?String(voiceState.recognising):'—'],
  [t('stats.fact.speaker'),SPEAKER_STATES.includes(voiceState?.playback)?t('stats.speaker.'+voiceState.playback):'—'],
  [t('stats.fact.unacknowledged'),String(outbox.size)],
  [t('stats.fact.screen'),t(screenHeld?'stats.enabled':'stats.unconfirmed')]
 ];
 $('stats-connection').replaceChildren(...facts.flatMap(([label,value])=>[statsCell('dt',label),statsCell('dd',value)]));
}
function resetStats(){renderLatencyStats(null,null);$('stats-connection').replaceChildren();$('stats-updated').textContent=''}
async function refreshConnectionStats(){
 if(!$('connection-stats').open||statsRequest)return;
 const epoch=statsEpoch,callId=state.sessionId,thread=targetThread(),controller=new AbortController();
 statsRequest=controller;$('stats-refresh').disabled=true;
 const timeout=setTimeout(()=>controller.abort(),5000);
 const started=latencyNow();
 try{
  const [connection,latency]=await Promise.allSettled([
   api(roomQuery('/api/presentation'),{signal:controller.signal}).then(data=>({data,elapsed:latencyNow()-started})),
   request(roomQuery('/api/presentation/latency'),{signal:controller.signal}).then(async response=>{
    if(response.status===404)return {unavailable:true};
    if(!response.ok)throw Error('latency request failed: '+response.status);
    return response.json();
   })
  ]);
  if(epoch!==statsEpoch||!$('connection-stats').open)return;
  const t=translator();
  if(callId!==state.sessionId||thread!==targetThread()){resetStats();$('stats-status').textContent=t('stats.status.changed');return}
  if(connection.status==='fulfilled')renderConnectionStats(connection.value.data,connection.value.elapsed);
  else renderConnectionStats(null,null);
  const snapshot=latency.status==='fulfilled'?latency.value:null;
  const matches=!!callId&&snapshot?.session_id===callId;
  renderLatencyStats(matches?snapshot:null,thread);
  $('stats-status').textContent=t(connection.status==='rejected'||latency.status==='rejected'?'stats.status.retrying'
   :snapshot?.unavailable?'stats.status.unavailable':!callId?'stats.status.join':!matches?'stats.status.waiting':'stats.status.live');
  $('stats-updated').textContent=new Date().toLocaleTimeString(document.documentElement?.lang||undefined);
 }finally{
  clearTimeout(timeout);
  if(statsRequest===controller){statsRequest=null;$('stats-refresh').disabled=false}
  if(epoch===statsEpoch&&$('connection-stats').open){clearTimeout(statsTimer);statsTimer=setTimeout(refreshConnectionStats,2000)}
 }
}
function stopConnectionStats(){
 ++statsEpoch;clearTimeout(statsTimer);statsTimer=null;statsRequest?.abort();statsRequest=null;$('stats-refresh').disabled=false;
}
function openConnectionStats(){
 stopConnectionStats();const menu=$('call-menu');if(menu)menu.open=false;resetStats();
 $('stats-status').textContent=translator()('stats.collecting');
 if(!$('connection-stats').open)$('connection-stats').showModal();
 return refreshConnectionStats();
}
$('stats-open').onclick=openConnectionStats;
$('stats-close').onclick=()=>$('connection-stats').close();
$('stats-refresh').onclick=()=>{clearTimeout(statsTimer);return refreshConnectionStats()};
$('connection-stats').addEventListener('close',stopConnectionStats);
$('connection-stats').addEventListener('cancel',stopConnectionStats);
// A backdrop click closes the modal without swallowing clicks inside its scroll area.
$('connection-stats').addEventListener('click',event=>{if(event.target!==$('connection-stats'))return;const box=event.target.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)event.target.close()});
function latencyNow(){return globalThis.performance?.now?.()}
// `socket` is the one the frame came in on: during a transcription swap this page holds two, and an
// answer belongs to the socket that asked, not to whichever one the call is using.
function message(raw,socket){return roomStore.batch(()=>recordMessage(raw,socket))}
function recordMessage(raw, socket) {
    let m;
    try {
        m = JSON.parse(raw);
    }
    catch {
        return;
    }
    const t = m.type, d = m.data || {};
    // Every frame of a session is numbered: one already handled — a resumed call's replay reaching back past the
    // drop — is not handled twice.
    if (Number.isInteger(m.seq)) {
        if (m.seq <= lastSeq)
            return;
        lastSeq = m.seq;
        keepTicket();
    }
    if (t === 'voice-ack') {
        outbox.remove(d.client_msg_id);
        armResend(socket||state.ws);
        if(queuedTexts().length)void flushTexts();
        // A turn's end taken: what the room withdrew for it came first, and what it left plays on.
        if(closingTurns.size)drainReplies();
        // Core acknowledges transport before it can accept or refuse the start.
        return;
    }
    // The room asks whether anyone is still here, because a closed tab behind a tunnel leaves its
    // socket up and its seat taken. The page keeps no clock of its own for this: a background
    // tab's timers are throttled, but the frame that arrives still wakes this handler, and a muted
    // browser sends no audio the room could have taken for an answer.
    // Where an app holds the link (host `callLink`), it answers the ping itself and this page never sees one: it goes on
    // while the system freezes the page.
    if (t === 'voice-ping') {
        const link = socket || state.ws;
        try { link?.send(JSON.stringify({ type: 'voice-pong', data: { session_id: d.session_id || state.sessionId } })); } catch { }
        return;
    }
    if (t === 'voice-user-turn' && d.session_id && d.session_id !== state.sessionId)
        return;
    // A reply to say: written in the conversation at once, and handed to the voice, which decides when it sounds.
    if (t === 'voice-reply') {
        receiveReply(d);
        return;
    }
    if (t === 'voice-reply-withdrawn') {
        withdrawReplies(d);
        return;
    }
    // The room's answer to a turn this page said started, by the turn's name: the conversation it goes to is the one the
    // room captured.
    if (t === 'voice-user-turn' && d.phase === 'started') {
        state.roomRevision = Math.max(state.roomRevision, d.revision);
        acceptEpoch(d.thread_id,d.epoch);
        awaitingTurnAck.delete(d.turn_id);
        for(const [id,turn] of startMessageTurns)if(turn===d.turn_id)startMessageTurns.delete(id);
        if (state.userTurn?.id === d.turn_id)
            state.userTurn = { ...state.userTurn, thread: conversationKey(state.callNode, d.thread_id) };
        drainReplies();
        return;
    }
    if (t === 'voice-input-receipt') {
        const receiptId = d.history_id || (d.session_id || state.sessionId) + ':user-turn:' + d.turn_id;
        const row = state.history.find(r => r.thread === conversationKey(state.callNode, d.thread_id) && r.segment === receiptId);
        if (row) {
            state.history = state.history.map(r => r === row ? { ...r, delivery: d.status } : r);
            save();
            markHistorySeen();
        }
        else
            state.inputReceipts = { ...state.inputReceipts, [receiptId]: d.status };
        if ((d.session_id || state.sessionId) === state.sessionId && conversationKey(state.callNode, d.thread_id) === targetId())
            presenceReceipt((d.session_id || state.sessionId) + ':user-turn:' + d.revision, d.status);
    }
    if (t === 'voice-conversation' && d.thread_id) {
        const key = conversationKey(state.callNode, d.thread_id);
        if (typeof d.working === 'boolean') {
            state.harness = { ...state.harness, [key]: d.working };
            if (d.turn_phase === 'end' && d.session_id === state.sessionId && key === targetId()
                    && Number.isInteger(d.revision)) {
                const id = d.session_id + ':user-turn:' + d.revision;
                const previous = state.turns[id] || {};
                state.turns = { ...state.turns, [id]: { ...previous, session: d.session_id,
                    thread: key, settled: true, harnessEnded: true } };
            }
        }
    }
    if (t === 'error') {
        // The room no longer has this session: the call is taken again on a new one, not failed.
        const absent=shouldRejoin(d,{inCall:socket===state.ws&&!!state.sessionId&&!state.connecting,sameSession:true,reconnecting:state.reconnecting});
        // A refusal of one of this page's own messages is about that message (`turn-relay.js`): a turn the room has no
        // room for yet (`room.turns_full`) is kept, words and all, and started again once another ends; any other
        // refused start makes its turn's words go as said while away; the rest is the room keeping its own books.
        if (d.client_msg_id) {
            // An end refused because its start was: its words go again, as the start now allows.
            const words = relay.refusedMessage(d.client_msg_id, d.key);
            const turnId=startMessageTurns.get(d.client_msg_id);
            if(turnId){startMessageTurns.delete(d.client_msg_id);if(d.key!=='room.turns_full')awaitingTurnAck.delete(turnId)}
            if (words)
                keepMessage('user-turn', 'voice-user-turn', words);
            flushOutbox();
            drainReplies();
            if(absent)rejoinAbsent();
            else if(!QUIET_REFUSALS.has(d.key)&&!machineAway(d))setRoomError(roomError(refusalError(d)));
            return;
        }
        if(absent)rejoinAbsent();
        else if(!machineAway(d))setRoomError(roomError(refusalError(d)));
    }
}
/* ----- the voice's reports -----
 * The person's turn, as the voice heard it: a draft bubble while it is open, the words once it is finished, and the
 * message itself in the outbox for the room. */
// Which machine each of the voice's turns was said to. What the voice reports of a turn after the call moved to another
// machine (its words, transcribed late; its cancellation) is that machine's no longer, and goes nowhere.
const turnNodes=new Map();
let routing=Promise.resolve(),routeVersion=0,desiredRouteKey=null;
/* A call the voice ended by itself: started once, it says it is idle again because its speaker failed (an output that went
 * away, a lane that broke), and it neither hears nor speaks. A call that stopped is over, and the page makes another
 * for the conversation whenever it gives it the microphone; the call beat does so for the conversation the call is on:
 * the person is heard again without hanging up (web#190, web#192). A microphone that goes away is no such end: the call
 * goes on speaking, without its input half (`listening: 'off'`), and takes it back when a microphone can be had
 * (`giveMicrophone`). */
function stoppedByVoice(entry){return !!entry?.started&&entry.state?.listening==='idle'}
/* What a call is given: its output always, since it speaks; its input unless this device is known to have no
 * microphone it may use (blocked, or none plugged in), when the call joins to listen only and takes the input once it
 * can (`giveMicrophones`). A microphone that is wanted and cannot be opened is no failure of the call either: the voice
 * says why and goes on speaking. */
function microphoneUsable(){const reading=microphone.getSnapshot().state;return reading!=='denied'&&reading!=='missing'}
/* The beat retries a lost input only on the platform's word that it can be had (allowed, or an app that asks for itself): an open that failed while the permission was still to be asked is not tried again every beat. The page's explicit gestures and a grant (`microphoneChanged`, `askMicrophone`) give it on their own. */
function microphoneConfirmed(){const reading=microphone.getSnapshot().state;return reading==='granted'||reading==='none'}
function callSettings(){return voiceHalves(handed??voiceSettingsToLoad(state.voiceSettings,state.voiceCatalogue.catalogs),{input:microphoneUsable()})}
async function prepareConversationCall(node,thread_id,binding_id){
 if(!thread_id)return null;
 const key=conversationKey(node,thread_id);
 let entry=conversationCalls.get(key);
 if(stoppedByVoice(entry)){await within(forgetConversation(entry),3000).catch(()=>{});entry=null}
 if(!entry){
  const owner=voiceOwner??await voiceHost();
  const settings=callSettings();
  // The call is returned at once and works when `ready` says so: its models load, each slot on its own, and the
  // microphone opens, only for the halves it was given.
  const call=owner.start(settings);
  entry={call,key,node,thread_id,activations:[],generation:callGeneration,listeners:[],started:false,giving:null};
  conversationCalls.set(key,entry);
  entry.listeners.push(call.onTurn(turn=>voiceTurn(turn,entry)),call.onState(next=>{entry.state=next;if(voice===call)voiceStateChanged(next)}),
   call.onLevel(level=>{if(voice===call)voiceLevel(level)}),call.onError(voiceFailed),
   call.onPlaybackLevel(level=>voicePlaybackLevel(level,entry)));
  call.mute(!state.micEnabled||!binding_id);
  try{
   await call.ready;
   entry.started=true;
   if(conversationCalls.get(key)!==entry||entry.generation!==callGeneration){await call.stop().catch(()=>{});return null}
  }
  catch(error){
   const left=conversationCalls.get(key)!==entry||entry.generation!==callGeneration;
   if(conversationCalls.get(key)===entry)conversationCalls.delete(key);
   for(const stop of entry.listeners)stop();
   await call.stop().catch(()=>{});
   // A call the page itself let go of before it worked is none to report.
   if(left&&error?.code==='stopped')return null;
   throw error;
  }
 }
 return entry;
}
/* Each time a conversation's call is given the microphone, the binding it is given it under: speech the call hears
 * from then on is that binding's. The voice stamps a turn's start (`started_at`) as it hears it, before any delayed
 * forwarding, so a late `started` still finds the activation it was heard in, not a later rebind. */
function activate(entry,binding_id){
 entry.activations.push({binding_id,from:Date.now()});
 if(entry.activations.length>16)entry.activations.shift();
}
function bindingHeard(entry,at){
 const heard=entry.activations.findLast(activation=>activation.from<=at)??entry.activations[0];
 return heard?.binding_id??null;
}
function routeConversation(node,thread_id,binding_id){
 const version=++routeVersion;
 desiredRouteKey=thread_id&&binding_id?conversationKey(node,thread_id):null;
 const operation=routing.then(async()=>{
  if(version!==routeVersion)return;
  const owner=voiceOwner??await voiceHost();
  try{
   const entry=binding_id?await prepareConversationCall(node,thread_id,binding_id):null;
   if(version!==routeVersion)return;
   entry?.call.mute(!state.micEnabled);
   if(entry)activate(entry,binding_id);
   await owner.routeInput(entry?.call??null);
   if(version!==routeVersion)return;
   applyRoute(entry);
  }catch(error){
   // The new conversation could not take the microphone: nobody has it (never the previous one, which the focus left),
   // and a later refresh tries again.
   if(version===routeVersion){await owner.routeInput(null).catch(()=>{});applyRoute(null)}
   throw error;
  }
 });
 routing=operation.catch(()=>{});
 return operation;
}
function applyRoute(entry){
 voice=entry?.call??null;
 // The focused call's state is the one shown: the last one it told, not the previous call's; with none, nobody speaks.
 if(entry)voiceStateChanged(entry.state??null);
 else{voiceLevel(0);state.botLive=false;window.sidevoiceUI?.playbackLevel?.clear?.()}
}
async function disposeConversation(key){
 const entry=conversationCalls.get(key);if(!entry)return;
 if(voice===entry.call){
  if(!desiredRouteKey||desiredRouteKey===key)await routeConversation(null,null,null);
  else voice=null;
 }
 await forgetConversation(entry);
}
/* A conversation's call let go of: stopped, and no longer the page's. */
async function forgetConversation(entry){
 if(conversationCalls.get(entry.key)===entry)conversationCalls.delete(entry.key);
 // Its listeners stay until the call is gone: stopping it ends its open turns, and those ends go to the room.
 try{await entry.call.stop()}
 finally{
  for(const stop of entry.listeners)stop();
  // A turn the call never ended (its stop failed, or said nothing) is cancelled here, once.
  const prefix=entry.call.id+'\0';
  for(const open of [...turnWireIds.keys()])if(open.startsWith(prefix))voiceTurn({phase:'cancelled',turn_id:open.slice(prefix.length),merged:false},entry);
 }
}
let turnSend=Promise.resolve();
let turnSendPending=0;
function voiceTurn(event,entry=null){
 const source=entry??{call:{id:'local'},node:state.callNode,thread_id:targetThread(),binding_id:state.roomBinding?.binding_id,generation:callGeneration};
 oneTurnSeen(event,source);
 const key=source.call.id+'\0'+event.turn_id;
 if(event.phase==='started'){
  let id=event.turn_id;
  if(usedWireIds.has(id)){
   id=source.call.id+':'+event.turn_id;
   for(let suffix=2;usedWireIds.has(id);suffix++)id=source.call.id+':'+event.turn_id+':'+suffix;
  }
  usedWireIds.add(id);turnWireIds.set(key,id);
 }
 const turn={...event,turn_id:turnWireIds.get(key)??event.turn_id};
 // A turn with words ends the replies the voice held for it; anything else comes to nothing, and they play on.
 const words=turn.phase==='finished'&&!!turn.text?.trim()&&!turn.merged;
 if(event.phase!=='started')turnWireIds.delete(key);
 if(turn.phase==='started'){
  turnNodes.set(turn.turn_id,{node:source.node,thread_id:source.thread_id,binding_id:source.activations?bindingHeard(source,event.started_at):source.binding_id,generation:source.generation});
 }
 const target=turnNodes.get(turn.turn_id);
 if(turn.phase!=='started')turnNodes.delete(turn.turn_id);
 if(!target||target.node!==state.callNode||target.generation!==callGeneration)return;
 if(turn.phase==='started'){
  // The voice holds what it says over the turn, and what waits in this page's queue waits for the turn too. Neither is
  // retired here: only the room withdraws a reply, and a turn that comes to nothing lets every one of them play on.
  openVoiceTurns.set(turn.turn_id,target.thread_id);
 }
 else{
  openVoiceTurns.delete(turn.turn_id);
  closingTurns.set(turn.turn_id,{thread:target.thread_id,id:null});
 }
 roomStore.batch(()=>{
  if(turn.phase==='started'){
   personSignal();
   state.cancelledInput=false;
   // The row's id is the room's for this turn (`session:user-turn:turn_id`) from the start.
   if(conversationKey(target.node,target.thread_id)===targetId()){
    state.userTurn={id:turn.turn_id,segment:state.sessionId+':user-turn:'+turn.turn_id,thread:conversationKey(target.node,target.thread_id)};
    state.pendingPhase='listening';partial('');
   }
  }else if(state.userTurn?.id===turn.turn_id){
   const thread=state.userTurn.thread,segment=state.userTurn.segment;
   state.pendingPhase='';partial('');state.userTurn=null;
   if(turn.phase==='finished'&&turn.text?.trim()){
    state.history=state.history.filter(r=>!(r.segment===segment&&r.thread===thread));
    add('user',turn.text,null,thread,{history_id:segment,turn_id:turn.turn_id,draft:false,time:Date.now(),delivery:thread?takeReceipt(segment)||'pending':'not_sent'});
   }else state.history=state.history.filter(r=>!(r.segment===segment&&r.thread===thread));
   markHistorySeen();
  }else if(turn.phase==='finished'&&turn.text?.trim()){
   // Another conversation's call ended its turn after the focus moved on: its words are that conversation's.
   const thread=conversationKey(target.node,target.thread_id),segment=state.sessionId+':user-turn:'+turn.turn_id;
   add('user',turn.text,null,thread,{history_id:segment,turn_id:turn.turn_id,draft:false,time:Date.now(),delivery:takeReceipt(segment)||'pending'});
  }
 });
 // A carried turn whose start the page that went had told (or that is older than the room's resume window) is only a local
 // start: its end goes as words said while away, never a second start of the same turn.
 if(turn.phase==='started'&&turn.local_only)return;
 const payload=turnMessage(turn,target);
 // A final turn frame cannot outrun the terminal playback evidence it caused. A turn that came to nothing caused none
 // to a reply held for it (no words, cancelled, or merged into the next): that reply goes on, and the frame goes now.
 const active=turn.phase==='started'?[]:[...replies.values()].filter(said=>said.reply.thread_id===target.thread_id&&said.saying&&!(!words&&said.held));
 const generation=callGeneration;
 const send=()=>{
  const closing=turn.phase==='started'?null:closingTurns.get(turn.turn_id);
  // An end that never goes holds nothing.
  const release=()=>{if(closing&&closingTurns.get(turn.turn_id)===closing){closingTurns.delete(turn.turn_id);drainReplies()}};
  if(generation!==callGeneration||target.node!==state.callNode||!state.sessionId){release();return}
  const entry=keepMessage('user-turn','voice-user-turn',payload);
  if(!entry){failTurnRows([turn.turn_id]);release();return}
  if(turn.phase==='started'){awaitingTurnAck.set(turn.turn_id,target.thread_id);startMessageTurns.set(entry.id,turn.turn_id)}
  else if(closing)closing.id=entry.id;
  flushOutbox();drainReplies();
 };
 if(!turnSendPending&&!active.length)send();
 else{
  ++turnSendPending;
  turnSend=turnSend.then(async()=>{await Promise.allSettled(active.map(said=>said.saying.outcome));send()}).finally(()=>{if(generation===callGeneration)--turnSendPending});
 }
}
// A receipt the room sent before this page had the row it is about: handed over once, then forgotten.
function takeReceipt(segment){const status=state.inputReceipts[segment];if(status==null)return null;const {[segment]:_,...rest}=state.inputReceipts;state.inputReceipts=rest;return status}
// Why the voice could not do something (a reply it could not say, a transcription that failed) stays here, where it can
// be acted on, and in the machine's log.
function voiceFailed(error){window.sidevoiceUI?.playbackLevel?.clear?.();setRoomError(voiceError(error));reportClientError({kind:'voice',message:failureCode(error,'')})}
function voiceStateChanged(next){
 if(next?.microphone!==state.voiceState?.microphone)audioLog.record('mic-state',{microphone:next?.microphone??null});
 if(next?.playback!=='playing')window.sidevoiceUI?.playbackLevel?.clear?.();
 roomStore.batch(()=>{
  state.voiceState=next;
  state.userLive=next?.listening==='speaking';
  state.botLive=next?.playback==='playing';
  if(state.userTurn&&next?.listening!=='speaking'&&next?.recognising>0)state.pendingPhase='transcribing';
  // Speaking again while the turn is transcribed: listening wins, the waveform moves again (operator, 2026-10-19).
  if(state.userTurn&&next?.listening==='speaking')state.pendingPhase='listening';
  if(next?.listening==='speaking')state.userQuietAt=0;
 });
}
// The microphone's level for whoever shows it: the meter, the bubble's waveform, and outside this page the desktop
// app's call controls card (state/mic-level.ts). From 0 to 100, as the meter's scale.
const waveLevels=new Float32Array(256);
function voiceLevel(level){
 const value=Math.max(0,Math.min(100,Math.round(Number(level)*100)||0));
 lastMicLevel=value;
 waveLevels.copyWithin(0,1);waveLevels[waveLevels.length-1]=value/100;
 $('mic-control')?.style.setProperty('--mic-level',String(value/100));
 $('mic-level-meter')?.setAttribute('aria-valuenow',String(value));
 const channel=window.sidevoiceUI?.micLevel;if(typeof channel?.publish==='function')channel.publish(value);
}
// This is the speaker's level, never the microphone's. A host without the optional output channel leaves it at rest.
function voicePlaybackLevel(level,entry){
 lastPlaybackLevel=Math.max(0,Math.min(100,Math.round(Number(level)*100)||0));
 if(!entry||!conversationCalls.has(entry.key))return;
 // The host's level has no reply id. Use the replies whose handles say they are playing, not the binding at callback
 // time: a prior reply may still sound after a same-machine conversation switch. Mixed threads are ambiguous.
 const sounding=[...replies.values()].filter(said=>said.playing&&said.thread===entry.key);
 if(!sounding.length)return;
 window.sidevoiceUI?.playbackLevel?.publish?.(level,entry.key);
}
// The bubble of the turn being recorded draws the level the voice reports, as a waveform of the last moments.
// `level`: the microphone's level now, 0 to 1, as the meter shows it (the bubble's bars follow it frame by frame).
window.sidevoiceAudio={readWaveform(){return voice?waveLevels.map((value,index)=>value*(index%2?1:-1)):null},level(){return voice?waveLevels[waveLevels.length-1]:0}};
// A reply to say: written in the conversation, and said after what is being said. Which replies are stale is the
// room's to say (`voice-reply-withdrawn`); one this page already says is not said twice.
function receiveReply(d){
 if(d.session_id!==state.sessionId||replies.has(d.utterance_id))return;
 state.roomRevision=Math.max(state.roomRevision,d.revision);
 if(!d.replay)state.turns=recordReply(state,d);
 add('assistant',d.text,'voice:'+d.utterance_id,conversationKey(state.callNode,d.thread_id),{history_id:d.history_id,session:d.session_id,revision:d.revision});
 const said={reply:d,saying:null,withdrawn:null,action:null,terminal:false,playing:false,thread:conversationKey(state.callNode,d.thread_id)};
 replies.set(d.utterance_id,said);replyQueue.push(said);
 drainReplies();
}
function roomSocketUrl(fp){const base=linkBase(fp);if(base==null)throw worded(unreached(roomStore.getState().facts,fp));return callSocketUrl(base,location)}
/* Why the room refused, asked of the room itself over an ordinary request.
 * The room says it twice on the socket — an error frame, then the close code 1013 — and a tunnel
 * can lose both: a phone read only «La sala rechazó la conexión» while the room had written that it
 * was full, and restarting the room was what let it in. An HTTP request is the one path no
 * proxy rewrites. `null` means the room could not be reached at all, which is a different sentence.
 * A seat freed between the refusal and this question makes the room say it would admit us now; that
 * is a truthful answer to a question asked a moment too late, and it costs only the generic line. */
async function roomRefusal(){reachLog.stage(state.callNode,'admission');try{const answer=await request('/api/presentation/admission',{cache:'no-store'});if(!answer.ok)return null;const admission=await answer.json();return admission&&typeof admission==='object'?admission:{}}catch{return null}}
const NODE_AWAY=new Set(['node_offline','node_unreachable','node_timeout','choose_node']);
// A machine that is not there is not a banner: its conversations show it, as the wanted poster, from its reach (participantsView).
const machineAway=refusal=>NODE_AWAY.has(refusal?.reason||refusal?.key);
// Why the room refused, in this page's words: its reason by its key; a refusal this page has no words for is the room
// refusing, its own sentence behind Details.
function admissionFailure(admission,broken){
 if(admission===null)return bundled('room.failure.unreachable');
 if(admission.reason==='room_is_full')return bundled('room.failure.full');
 if(admission.admitted===false&&(admission.message||admission.key||admission.reason))return refusedBy(refusalError(admission));
 return bundled(broken?'room.failure.unreachable':'room.failure.rejected');
}
const refusedBy=refusal=>roomError(refusal,'room',bundled('room.failure.refused').text);
// The room speaks first: its call id and how this call is resumed. Anything else arriving meanwhile is an ordinary room event.
function openSession(socket,hello={},fp=state.callNode,token=null){return new Promise((resolve,reject)=>{const fail=(words,forGood=false)=>{clearTimeout(timer);reject(Object.assign(Error(words.text),{words,refused:forGood}))};let timer=setTimeout(()=>lateFail(),25000),refusal=null,refused=null,broken=false;const lateFail=()=>{
  // Asking why keeps the same short patience as after a close: a room that never answered the hello may not answer this either.
  timer=setTimeout(()=>fail(bundled('room.failure.slow')),3000);
  roomRefusal().then(admission=>fail(admission&&admission.admitted?bundled('room.failure.slow'):admissionFailure(admission,false),admission?.admitted===false))};socket.onopen=()=>socket.send(JSON.stringify({label:'rtvi-ai',type:'client-ready',id:crypto.randomUUID(),data:hello}));
 // An error event is always followed by a close event, and the close is the one that can find out
 // why: failing here would answer «no se pudo conectar» to a room that knows it is full.
 socket.onerror=()=>{broken=true};
 socket.onclose=event=>{clearTimeout(timer);timer=null;
  // The machine refused this device's token: final either way (insisting would not change it). Only its word that the device
  // was removed unpairs; any other refusal is said as a connection problem and the pairing stays.
  if(event?.code===4401){const removed=event.reason===DEVICE_REMOVED;if(removed)void pairingRefused(fp,{call:true,token}).catch(()=>{});return fail({text:unreached(roomStore.getState().facts,fp,removed)},true)}
  // However the reason arrived — the close code, the frame's own name for it, the frame's sentence —
  // the person reads one sentence for one reason.
  // A room that answered and said no is not a room that is away: these are the refusals a reconnection
  // must not insist on. Everything else — no answer at all — is worth another try.
  // A room whose relay cannot reach the machine says so with the same close code as a full room, and a
  // machine that is restarting is not a refusal: its own sentence, and the next attempt may find it back.
  if(NODE_AWAY.has(refused))return fail(bundled('room.failure.machineAway'),false);
  // A frame that named another reason is that reason, whatever the close code: 1013 alone means full.
  if(refused==='room_is_full'||event?.code===1013&&!refused)return fail(bundled('room.failure.full'),true);
  // Any other reason is said in the room's own sentence, and whether it is final is the close code's to say
  // (sidevoice-core#112): one a reconnection must not insist on (shouldReconnect) is; a reason this page does not know
  // yet, on any other close, is worth another try.
  if(refusal)return fail(refusedBy(refusal),!shouldReconnect(event));
  // The question keeps a short patience of its own: a room that does not answer it cannot say why
  // either, and nobody is left looking at a join line while a request hangs.
  timer=setTimeout(()=>fail(bundled('room.failure.rejected')),3000);
  roomRefusal().then(admission=>fail(admissionFailure(admission,broken),admission?.admitted===false))};
 socket.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch{return}if(m.type!=='voice-session'){if(m.type==='error'){refusal=m.data?refusalError(m.data):refusal;refused=m.data?.reason||refused}message(e.data,socket);return}state.roomInfo=m.data?.room||state.roomInfo;clearTimeout(timer);resolve(m.data)}})}
// `reason` is why the call ends, one of CALL_END_REASONS (call-end.js): one log line per end, whichever path it took.
function disconnect(reason='unknown') {
    logCallEnd(reason,undefined,reachLog.detail(state.callNode));
    dropCarriedTurns();
    audioLog.callEnded();
    clearLeaving();
    // A deliberate hang-up is this app's not-heard choice for replies still pending. Offer the
    // semantic frames on the live socket before closing it; a lost frame remains unconfirmed.
    for(const said of replies.values())if(!said.terminal){if(said.action!=='user_skipped')said.action='call_ended';reportHearing(said,{status:'unplayed'})}
    // A hang-up ends what the call still owed its session; text that never reached it is left as unsent.
    failTexts();
    markLetGoTurns(()=>true);
    outbox.clear();
    clearTimeout(resendTimer);resendTimer=null;resetTextBackoff();clearDirectTexts();
    writtenHearing.clear();
    clearTurnLifecycle();
    resumeToken = null;
    lastSeq = 0;
    keepTicket(true);
    outboxHold = null;
    relay.reset();
    stopIdleWatch();
    ++connectEpoch;
    state.connecting = false;
    releaseScreenWakeLock();
    roomStore.patch({ harness: {}, turns: {} });
    clearJoinStatus();
    const socket = state.ws;
    state.ws = null;
    voice = null;
    ++routeVersion;
    desiredRouteKey=null;
    void voiceOwner?.routeInput(null).catch(()=>{});
    for(const entry of conversationCalls.values()){
     for(const stop of entry.listeners)stop();
     void entry.call.stop().catch(()=>{});
    }
    conversationCalls.clear();
    window.sidevoiceUI?.playbackLevel?.clear?.();
    // The call owns these handles; their hearing choices were offered above before the socket closes.
    replies.clear();
    callSessions.clear();
    // 1000 is a hang-up: any other close the room takes for a drop, and parks the call for its return.
    socket?.close(1000);
    state.sessionId = null;
    state.userLive = state.botLive = holding = spaceDown = hostHold = false;
    heldKey = null;
    oneTurnOpen = null;
    state.userTurn = null;
    state.pendingPhase = '';
    state.voiceState = null;
    state.karaokeState = null;
    partial('');
    state.holding = false;
    // The call's machine is no longer the call's: the conversation it was on stays on screen, as one looked at.
    if (state.viewedThread === null)
        state.viewedThread = targetId();
    state.roomBinding = null;
    state.callNode = null;
    pick.op = null;
    state.switching = state.reconnecting = state.reconnectShown = moving = false;
    voiceLevel(0);
    updateMic();
    applyLockScreen(false);
    syncLinks();
}
/* The microphone and the speaker the voice uses (the same seam on the web and in the desktop app): this device's
 * choices, kept here and given to the voice when it is made, and its list followed as it changes. A chosen device that
 * goes away leaves the system's default in use: the choice is dropped, and said once (audioLost). */
const AUDIO_KEY='sidevoice.audio-devices';
function storedAudio(){try{const kept=JSON.parse(localStorage.getItem(AUDIO_KEY)||'{}');return kept&&typeof kept==='object'?kept:{}}catch{return {}}}
function keepAudio(choice){try{localStorage.setItem(AUDIO_KEY,JSON.stringify(choice))}catch{}}
let audioWatched=null;
async function watchAudioDevices(host){
 if(audioWatched===host)return;audioWatched=host;
 if(typeof host.audioDevices!=='function'){roomStore.patch({audioDevices:null});return}
 host.onAudioDevices(audioDevicesChanged);
 const kept=storedAudio();
 let devices=null;
 try{devices=Object.keys(kept).length?await host.setAudioDevices(kept):await host.audioDevices()}
 catch{devices=await host.audioDevices().catch(()=>null)}
 if(devices)audioDevicesChanged(devices);
}
let deviceSet=null;
function audioDevicesChanged(devices){
 const set=JSON.stringify([devices.inputs,devices.outputs,devices.input,devices.output]);if(set!==deviceSet){deviceSet=set;sayCallError=null}
 if(devices.lost)audioLog.record('device-lost',{input:!!devices.lost.input,output:!!devices.lost.output});
 if(devices.lost)keepAudio(withoutLost(storedAudio(),devices.lost));
 roomStore.patch({audioDevices:{inputs:devices.inputs||[],outputs:devices.outputs||[],input:devices.input??null,output:devices.output??null,outputSelectable:!!devices.outputSelectable},
  ...(devices.lost?{audioLost:devices.lost}:{})});
}
async function setAudioDevices(choice){
 const host=await voiceHost();
 let devices;
 try{devices=await host.setAudioDevices(choice)}catch(error){throw voiceRefused(error,'devices')}
 // Kept for this device; the system's default keeps nothing.
 const kept=storedAudio();
 for(const kind of ['input','output'])if(kind in choice){if(choice[kind]==null)delete kept[kind];else kept[kind]=choice[kind]}
 keepAudio(kept);audioDevicesChanged(devices);return devices;
}
async function refreshAudioDevices(){
 // Focus, permission and section changes must never start the voice just to read this list. In an app the host is the
 // app's own, already there and free to ask: its list is the only true one (the webview's cannot choose a speaker).
 const opening=voiceHostOpening??(pageHost().voice.runs==='app'?voiceHost():null);
 if(!opening){
  const media=globalThis.navigator?.mediaDevices;
  if(typeof media?.enumerateDevices!=='function')return;
  const listed=await media.enumerateDevices().catch(()=>null);
  if(!listed||voiceHostOpening)return;
  const devices=kind=>listed.filter(device=>device.kind===kind&&device.deviceId&&device.deviceId!=='default'&&device.deviceId!=='communications')
   .map(device=>({id:device.deviceId,label:device.label||''}));
  const inputs=devices('audioinput'),outputs=devices('audiooutput'),kept=storedAudio();
  audioDevicesChanged({inputs,outputs,input:inputs.some(device=>device.id===kept.input)?kept.input:null,
   output:outputs.some(device=>device.id===kept.output)?kept.output:null,
   outputSelectable:typeof globalThis.AudioContext?.prototype?.setSinkId==='function'});
  return;
 }
 const host=await opening;
 await watchAudioDevices(host);
 if(typeof host.audioDevices==='function')audioDevicesChanged(await host.audioDevices());
}
// The list stays fresh by itself: the permission changing and the window coming back read it again (the host tells of
// devices plugged in or out), whatever Settings or the panel did or did not do at load.
/* Whether this page may use the microphone, as the platform says it (microphone-access.ts); the device list's refresh
 * follows the same reader. A microphone that becomes usable — allowed now, or plugged in — is given to the calls that
 * joined without one. */
const microphone=createMicrophoneAccess(window);
watchAudioDeviceRefresh({refresh:refreshAudioDevices,access:microphone});
let microphoneWas=microphone.getSnapshot().state;
function microphoneChanged(){
 const now=microphone.getSnapshot().state,before=microphoneWas;microphoneWas=now;
 if(now==='granted'&&before!=='granted')giveMicrophones();
}
microphone.subscribe(microphoneChanged);
/* A grant made outside the page (the browser's site settings, the system's) or a microphone plugged in tells the page
 * through the permission's `change` and the devices' `devicechange`, though the reader above keeps the permission query
 * as a hint only (WebKit's is not to be trusted): the calls without their input half try it once. A hint is taken at
 * most every few seconds, so a device list that changes as a stream opens and is let go cannot make it a loop. */
let hintedAt=0;
function microphoneHint(granted){
 const at=Date.now();if(at-hintedAt<3000)return;
 if(!granted&&!microphoneUsable())return;
 hintedAt=at;giveMicrophones();
}
try{
 window.navigator?.mediaDevices?.addEventListener?.('devicechange',()=>microphoneHint(false));
 window.navigator?.permissions?.query?.({name:'microphone'}).then(status=>status?.addEventListener?.('change',()=>{if(status.state==='granted')microphoneHint(true)}),()=>{});
}catch{}
/* A call without its input half takes it back live (the voice's `update`), without rejoining: the microphone it was
 * missing can be had. The change comes at the next turn; the mute the person chose stays. */
function giveMicrophone(entry){
 if(!entry.started||entry.giving||entry.state?.listening!=='off')return;
 entry.giving=Promise.resolve().then(()=>entry.call.update({input:voiceInput(handed??voiceSettingsToLoad(state.voiceSettings,state.voiceCatalogue.catalogs))}))
  .catch(()=>{}).finally(()=>{entry.giving=null;applyMicState()});
}
function giveMicrophones(){for(const entry of conversationCalls.values())giveMicrophone(entry)}
/* The person turning the microphone on while a call has none is the gesture that may ask for it (the browser's prompt,
 * the system's); an answer that changes what the page can use gives it to the calls on its own (above), one that does
 * not (an app that asks for itself) is tried here. */
async function askMicrophone(){
 if(![...conversationCalls.values()].some(entry=>entry.state?.listening==='off'))return;
 const before=microphone.getSnapshot().state;
 await microphone.request().catch(()=>{});
 if(microphone.getSnapshot().state===before&&microphoneUsable())giveMicrophones();
}
// Joining and leaving are the same button, and it belongs to React: this is what it calls.
/* Which machine a join goes to: the one of the conversation being looked at (or the one this tab remembers) — and
 * then that one or none, so the call never lands somewhere the person did not pick —, else the first watched machine
 * with a conversation listening, else the first that answers. One with no address yet is looked for first. */
async function callMachine(epoch){
 const live=liveMachines(),wanted=conversationOf(state.viewedThread||rememberedThread())?.node;
 if(wanted&&pairings.list.some(p=>p.fp===wanted)){if(linkBase(wanted)==null)await locate(wanted,{move:true,fresh:true});return wanted}
 const listening=fp=>links.get(fp)?.people.some(p=>p.available&&p.reach?.state==='listening');
 const pick=()=>live.filter(fp=>linkBase(fp)!=null).sort((a,b)=>Number(listening(b))-Number(listening(a)))[0]??null;
 if(pick()==null)await Promise.all(live.map(fp=>locate(fp,{move:true,fresh:true})));
 return epoch===connectEpoch?pick()??wanted??live[0]??null:null;
}
// `rejoin`: the call is joined again after the page that held it was lost (`rejoinCall`): the same join, whose line says «reconnecting»
// the whole way, and which never ends a call that is already on.
async function toggleCall(options={}){const rejoin=options?.rejoin===true;if(state.ws||state.connecting||state.reconnecting){if(!rejoin)disconnect('user');return}
 const step=(name,more)=>rejoin?joinStatus('reconnect'):joinStatus(name,more);
 // Nothing to join without a machine this device is paired with: the tap asks for a code instead.
 if(!pairings.list.some(p=>!p.revoked)){if(rejoin){logCallRejoin('failed');return}openPairing(pairings.list.length?reachNote(state):'');return}
 personSignal();primeNowPlaying();primeBreath();state.callEnded=null;state.connecting=true;const epoch=++connectEpoch;keepScreenAwake();sayCallError=null;setRoomError('');step('voice');
 // Whether Smart's model is on disk is the catalogue's to say (voiceSettingsToLoad): read in the background, never waited
 // for (a remote provider's listing can take minutes). The call starts with the last catalogue known, and the settings
 // are corrected (`applyVoiceSettings`) once it has been read.
 if(state.voiceCatalogue.state!=='ready')void loadVoiceCatalogue();
 try{
  const fp=await callMachine(epoch);if(epoch!==connectEpoch)return;
  // From here the call is this machine's: what the voice reports is kept for it, and its reach is the one said. A machine this
  // device is not paired with (any more) is none to call; one that is merely away is not that (below).
  state.callNode=fp;
  const pairing=pairings.list.find(p=>p.fp===fp);
  if(!pairing||pairing.revoked){const text=reachNote(state)||NO_MACHINE;reachFailure={text,node:fp};throw worded(text)}
  const owner=await voiceHost();if(epoch!==connectEpoch)return;voiceOwner=owner;
  handed=voiceSettingsToLoad(state.voiceSettings,state.voiceCatalogue.catalogs);
  if(epoch!==connectEpoch)return;
  if(rememberedOn(fp))await prepareConversationCall(fp,rememberedOn(fp),null);
  if(epoch!==connectEpoch)return;
  applyMicState();applyLockScreen(true);
  /* The call is the person's own audio, and no machine's: one that is away or does not answer yet does not keep it from
   * starting. It goes on as after a drop (`lostConnection`) — the join line says why, what is written meanwhile waits —
   * and joins the room when the machine is back. Only a room that answers and refuses this device ends the join. */
  let session=null;
  if(linkBase(fp)!=null){step('room');try{session=await joinRoom(epoch,{resume:storedTicket(fp)})}catch(e){if(refusedForGood(e))throw e}}
  if(epoch!==connectEpoch)return;
  if(!session){clearJoinStatus();void lostConnection(null,epoch);return}
  updateMic();
  const remembered=rememberedThread();if(rememberedOn(fp))step('conversation',{subject:conversationTitle(remembered)});
  await refresh();await refreshPeople(fp);
  if(epoch===connectEpoch){clearJoinStatus();flushCarriedTurns();flushOutbox()}
 }catch(e){if(epoch===connectEpoch){const failed=state.joinStep;disconnect('join_failed');failJoin(joinError(failed,e))}}
 finally{if(epoch===connectEpoch){state.connecting=false;applyMicState()}}
}
/* ----- a call the page lost: joined again by itself -----
 * The page can go while the person is in a call they did not end: it reloads, or the system ends the phone's web view. The
 * app (sidevoice-desktop's `rejoin` command) says so to the page that loads next, with the conversation the call was on and
 * the turns the person finished saying while no page heard them. The call is joined as `toggleCall` joins one, with the
 * resume ticket this tab kept (`storedTicket`: inside the room's resume window it is the same session again, past it a new one
 * on the same conversation), and its line says «reconnecting». The turns are then said to the room as turns of the person's,
 * for the conversation they were said to. If the join fails the call is over as any failed join is, and the turns are not
 * said (the log says how many, never what). */
const REJOIN_PAIRINGS_WAIT_MS=10000;
// The turns the app carried over that wait for the call to be on: handed over by `rejoinCall`, said once the join worked
// (`flushCarriedTurns`, before anything new goes out) or, if the call is reconnecting, once it is back. Any end of the call
// without it drops them, with their count in the log.
let pendingCarried=null;
function holdCarriedTurns(carried,threadId){
 if(!carried.length)return;
 const known=new Set((pendingCarried?.carried||[]).map(([started])=>started.turn_id));
 pendingCarried={threadId:pendingCarried?.threadId??threadId,carried:[...(pendingCarried?.carried||[]),...carried.filter(([started])=>!known.has(started.turn_id))]};
}
function flushCarriedTurns(){
 if(!pendingCarried||!state.ws||!state.sessionId)return;
 const {carried,threadId}=pendingCarried;pendingCarried=null;sayCarriedTurns(carried,threadId);
}
function dropCarriedTurns(){
 if(!pendingCarried)return;
 const count=pendingCarried.carried.length;pendingCarried=null;logCallRejoin('turns_lost',count);
}
// The join this page is making of a call it lost, if one is under way: aborted by the app when the person hangs up meanwhile.
let activeRejoin=null;
function abortRejoin(){
 const rejoin=activeRejoin;if(!rejoin||rejoin.aborted)return;
 rejoin.aborted=true;
 dropCarriedTurns();
 if(state.ws||state.connecting||state.reconnecting)disconnect('user');
}
async function rejoinCall({threadId=null,turns=[]}={}){
 const carried=carriedTurnEvents(turns);
 logCallRejoin('started',carried.length);
 // A call that is on already (the person joined by themselves meanwhile) is never touched. The turns are for the conversation
 // they were said to: merged into the call when it is on that one, dropped (and counted) when it is not.
 const mine={aborted:false};const aborted=()=>mine.aborted;
 const merge=()=>{
  if(!(state.ws||state.connecting||state.reconnecting))return false;
  const on=state.callNode&&targetThread()?conversationKey(state.callNode,targetThread()):null;
  if(threadId&&on&&on!==threadId){if(carried.length)logCallRejoin('turns_lost',carried.length);return true}
  holdCarriedTurns(carried,threadId);flushCarriedTurns();return true;
 };
 if(merge())return;
 activeRejoin=mine;
 // A phone reads its pairings from the app before the page knows any machine: a join before then would ask for a code.
 for(let waited=0;nativeData&&!nativePairingsReady&&waited<REJOIN_PAIRINGS_WAIT_MS;waited+=100)await new Promise(resolve=>setTimeout(resolve,100));
 if(merge())return;
 if(aborted())return;
 if(typeof threadId==='string'&&threadId){rememberThread(threadId);state.viewedThread=threadId}
 holdCarriedTurns(carried,threadId);
 await toggleCall({rejoin:true});
 if(aborted())return;
 if(state.ws&&state.sessionId){logCallRejoin('joined',carried.length);flushCarriedTurns();return}
 // A join whose room is away goes on as a reconnection: the turns wait for it (`lostConnection`), and are dropped if the call ends.
 if(state.reconnecting||state.connecting){logCallRejoin('joined',carried.length);return}
 logCallRejoin('failed',carried.length);dropCarriedTurns();
}
// The turns, as the call's own: a start and an end each, for the conversation the call is on now, when it is the one they were said to.
function sayCarriedTurns(carried,threadId){
 if(!carried.length)return;
 const to=threadId?conversationOf(threadId):null,thread=targetThread();
 if(!thread||(to&&(to.node!==state.callNode||to.thread!==thread))){logCallRejoin('turns_lost',carried.length);return}
 const source={call:{id:'carried'},node:state.callNode,thread_id:thread,binding_id:state.roomBinding?.binding_id,generation:callGeneration};
 for(const [started,finished] of carried){voiceTurn(started,source);voiceTurn(finished,source)}
}
// ----- the socket: opened on join, reopened by itself when the room goes away -----
// A room restart or a network blip must not end the call: the microphone permission, the media stream
// and the unlocked output all survive it; only the socket needs reopening, with the same hello.
// Quick at first, then every five seconds for as long as it takes: a tunnel, a garage or a lift must not
// end the call (2026-09-26, driving). Only the person hanging up, or the room refusing this browser, stops it.
const RECONNECT_DELAYS_MS=[1000,2000,5000];

function shouldReconnect(event){return ![1008,1013].includes(event?.code)}   // refused by policy or full: do not insist
// A room that answers and refuses this browser is not a room that is away: insisting would never end.
function refusedForGood(error){return error?.refused===true}
// The conversation this tab goes back to on a machine, by the room's own name for it: none of another machine's.
function rememberedOn(fp){const wanted=conversationOf(rememberedThread());return wanted?.node===fp?wanted.thread:null}
async function joinRoom(epoch,context){
 const fp=state.callNode,protocols=callProtocols(fp);
 reachLog.stage(fp,'socket');
 // The host's link to the room: an app's where it holds it (it goes on while the system freezes this page), else this
 // page's own websocket. Either is driven the same way, and the room sees the same protocol from both.
 const socket=pageHost().callLink.open(roomSocketUrl(fp),protocols,fp===localPairing?.fp?null:fp);
 // The credential this socket carries, to tell its refusal from one of a pairing made since.
 socket.token=protocols[1].slice('sidevoice.token.'.length);
 state.ws=socket;
 let session;
 try{session=await openSession(socket,{conversation:rememberedOn(fp),ui_language:devicePreferences().ui_language,speech:speechOutput==='on'?{on:true}:{on:false,reason:speechOutput},...(context.resume?{resume:context.resume}:{})},fp,socket.token)}
 // A join that failed leaves nothing behind. A room that is not told keeps the seat for the length of its keepalive
 // budget while the page tries again, so one local failure became a reconnect loop that ate the room's seats one every
 // thirty seconds (2026-09-22).
 catch(error){socket.onclose=socket.onmessage=socket.onerror=null;try{socket.close(1000)}catch{}if(state.ws===socket)state.ws=null;throw error}
 if(epoch!==connectEpoch){socket.close(1000);return null}
 socket.onerror=null;
 if(socket.readyState!==SOCKET_OPEN)throw worded(bundled('room.failure.dropped').text);
 socket.onclose=event=>{if(state.ws===socket)lostConnection(event,epoch,socket.token)};
 socket.onmessage=e=>{if(state.ws===socket)message(e.data,socket)};
 // Every session and every resume hands over a fresh single-use token: the newest is the one a drop will name.
 resumeToken=session.resume?.token||null;
 // Taken back as it was: the same session, its turn and its history, and every frame after `last_seq` on its way. A
 // new session knows none of the last one's turns.
 if(!resumedSession(session,context.resume)||state.sessionId!==session.session_id){
  if(!resumedSession(session,context.resume)){lastSeq=0;state.roomRevision=0}
  state.sessionId=session.session_id;letGoOfSelect();relay.reset();awaitingTurnAck.clear();startMessageTurns.clear();threadEpochs.clear();
 }
 callSessions.add(session.session_id);
 audioLog.callStarted();
 keepTicket(true);
 // From here this socket speaks for the session: the outbox may use it.
 socket.session=state.sessionId;
 resetTextBackoff();
 return session;
}
// The room took the call back only when it says so for the very session this page asked for.
function resumedSession(session,ticket){return !!ticket&&session?.resumed===true&&session.session_id===ticket.session_id}
function resumeTicket(){return resumeToken&&state.sessionId?{session_id:state.sessionId,token:resumeToken,last_seq:lastSeq}:null}
// A promise with a patience of its own: past `ms` nobody waits for it any more (it is not cancelled).
function within(promise,ms,code){let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(Error(code||'timeout'),code?{code}:{})),ms)})]).finally(()=>clearTimeout(timer))}
// One attempt — the machine located, the room answering the hello — has a deadline past the room's own patience with
// a hello (25 s, and 3 more to ask why): nothing it waits on keeps the call from the next attempt.
const RECONNECT_ATTEMPT_MS=35000,REJOIN_STEP_MS=5000;
// What a rejoin still asks — the output unlocked, the binding, the conversations — never holds the call in
// «reconnecting»: each question has its own patience, and only a catch-up the outbox holds for them waits.
async function settleRejoin(epoch,hold){
 try{for(const step of [refresh,refreshPeople]){await within(Promise.resolve().then(step),REJOIN_STEP_MS).catch(()=>{});if(epoch!==connectEpoch)return}}
 finally{if(hold&&outboxHold===hold){outboxHold=null;flushOutbox()}}
}
async function lostConnection(event,epoch,token=null){
 if(epoch!==connectEpoch||state.reconnecting)return;
 state.ws=null;keepTicket(true);
 // Nothing the call is doing stops with its socket: the voice goes on hearing and speaking — a reply already here plays
 // to its end however long the room is away (#220) — and what it reports waits in the outbox. The room parks the
 // session meanwhile, so its turn and its history stay as they are here too.
 if(event?.code===4401&&event.reason===DEVICE_REMOVED){
  // A refusal pairingRefused does not act on (a token a newer pairing replaced, a pairing already revoked or gone) would leave
  // a call with no socket and no reconnect: it ends here, with the same reason.
  void pairingRefused(state.callNode,{call:true,token}).catch(()=>false).then(ended=>{
   if(ended||epoch!==connectEpoch||state.ws||state.reconnecting)return;
   const message=bundled('room.failure.closed');callEndedBy('failed',message.text);disconnect('pairing_revoked');failJoin(message)});
  return}
 if(!shouldReconnect(event)){const message=bundled('room.failure.closed');callEndedBy('failed',message.text);disconnect(event?.code===1013?'room_full':'refused');failJoin(message);return}
 state.reconnecting=true;
 // The first seconds of a drop are the network's, not the person's: no line, no control held. One that outlasts the
 // grace is said.
 const grace=setTimeout(()=>{if(epoch!==connectEpoch||!state.reconnecting)return;roomStore.batch(()=>{state.reconnectShown=true;joinStatus('reconnect')})},RECONNECT_GRACE_MS);
 try{
  for(let attempt=0,current=0;;attempt++){
   if(state.reconnectShown)joinStatus('reconnect',{detail:String(attempt+1)});
   await new Promise(resolve=>setTimeout(resolve,RECONNECT_DELAYS_MS[Math.min(attempt,RECONNECT_DELAYS_MS.length-1)]));
   if(epoch!==connectEpoch)return;
   // An attempt past its deadline is let go, and its socket with it: a late answer to it changes nothing.
   const ticket=resumeTicket(),mine=++current;
   let session;
   try{session=await within((async()=>{await locate(state.callNode,{move:true,fresh:attempt>0,hold:true});return epoch===connectEpoch&&mine===current?joinRoom(epoch,{resume:ticket}):null})(),RECONNECT_ATTEMPT_MS)}
   catch(e){
    if(epoch!==connectEpoch)return;
    ++current;const pending=state.ws;state.ws=null;try{pending?.close()}catch{}
    if(refusedForGood(e)){const message=roomError(e,'room',bundled('room.failure.refused').text);callEndedBy('failed',message.text);disconnect('refused');failJoin(message);return}
    continue;
   }
   if(epoch!==connectEpoch||!session)return;
   let hold=null;
   if(!resumedSession(session,ticket)){
    // A new session: the room lost the old one. What the voice reported meanwhile goes to the new one once the room
    // has said which conversation this browser is on, so the outbox holds it until then.
    roomStore.patch({harness:{},turns:{}});state.userLive=false;state.pendingUserText='';state.pendingPhase='';markHistorySeen();
    hold=outboxHold={};
   }
   // The same session again: what waited in the outbox goes now, not at the next thing the voice says.
   flushCarriedTurns();
   if(!hold)flushOutbox();
   void settleRejoin(epoch,hold);
   // Time spent in a tunnel is not time spent away: the idle clock starts again with the call.
   personSignal();
   setRoomError('');clearJoinStatus();
   return;
  }
 }finally{clearTimeout(grace);if(epoch===connectEpoch)roomStore.batch(()=>{state.reconnecting=false;state.reconnectShown=false})}
}
/* ----- the call follows the conversation: moving it to another machine -----
 * One call, one voice, with one machine at a time. Picking a conversation of another machine moves the call there and
 * keeps the voice (no new microphone prompt, no model loaded again, nothing that needs the tap's gesture):
 *  - what the person was saying was for the conversation being left: the open turn is cancelled;
 *  - the replies of the machine left that are queued or sounding are stopped, and what became of them (how much was
 *    heard) is told to that machine, so its room records them unheard — they are never said later;
 *  - what that machine is still owed is given MOVE_DRAIN_MS to be acknowledged on its socket, then the socket is closed
 *    as a hang-up (1000) and its resume ticket forgotten; anything left unacknowledged is let go, and reported;
 *  - a new session on the other machine, with the conversation picked.
 * A machine that cannot be reached, or refuses, ends the call with its reason, as a join that failed. */
var MOVE_DRAIN_MS=3000;
async function moveCall(fp,thread){
 if(!state.ws&&!state.reconnecting)return;
 const from=state.callNode,epoch=++connectEpoch,socket=state.ws;
 // From here the call is the move's: a join or a reconnection still on its way is not any more.
 roomStore.batch(()=>{state.switching=true;state.connecting=state.reconnecting=state.reconnectShown=false;state.movingTo=conversationKey(fp,thread)});
 moving=true;applyMicState();
 joinStatus('conversation',{subject:conversationTitle(conversationKey(fp,thread))});
 try{
  cancelCurrentInput();
  stopReplies('focus_changed');
  await drainOutbox(from,MOVE_DRAIN_MS,()=>epoch===connectEpoch&&state.ws===socket);
  if(epoch!==connectEpoch)return;
  leaveSession();
  rememberThread(conversationKey(fp,thread));
  state.callNode=fp;syncLinks();
  await routeConversation(null,null,null);
  if(linkBase(fp)==null)await locate(fp,{move:true,fresh:true});
  if(epoch!==connectEpoch)return;
  if(linkBase(fp)==null){const text=reachNote(state)||NO_MACHINE;reachFailure={text,node:fp};throw worded(text)}
  const session=await joinRoom(epoch,{});
  if(epoch!==connectEpoch||!session)return;
  // In the call again: what the room still has to say of it (the binding, the conversations) never holds it in a move.
  moving=false;state.switching=false;applyMicState();clearJoinStatus();
  void settleRejoin(epoch,null);
 }catch(e){
  if(epoch!==connectEpoch)return;
  const message=joinError('room',e),gone=reachFailure?.node===fp;callEndedBy(gone?'offline':'failed',gone?conversationTitle(conversationKey(fp,thread)):message.text);disconnect(gone?'unreachable':'move_failed');failJoin(message)
 }
 finally{if(epoch===connectEpoch){state.switching=false;moving=false;state.movingTo=null;applyMicState()}}
}
// What the call still owes a machine it is leaving, given a moment to be acknowledged on its open socket: the
// person's finished turns, and what became of each reply stopped. A stopped reply reports itself as it ends.
// `mine`: whether the move still owns the call — a hang-up or another join meanwhile, and the drain lets everything be.
async function drainOutbox(node,ms,mine){
 const owed=()=>outbox.list().some(entry=>entry.node===node)||replies.size>0;
 const until=Date.now()+ms;
 if(mine())flushOutbox();
 while(mine()&&owed()&&Date.now()<until&&state.ws?.readyState===SOCKET_OPEN){await new Promise(resolve=>setTimeout(resolve,50));if(mine())flushOutbox()}
 if(!mine())return;
 failTexts(entry=>entry.node===node);
 const left=outbox.list().filter(entry=>entry.node===node);
 markLetGoTurns(entry=>entry.node===node);
 for(const entry of left)outbox.remove(entry.id);
 armResend(state.ws);
 if(left.length)reportClientError({kind:'move',message:'unacknowledged '+left.map(entry=>entry.kind).join(',')});
}
// The call's session ends, its voice does not: the socket is closed as a hang-up, and nothing of that session stays.
function leaveSession(){
 clearTimeout(resendTimer);resendTimer=null;resetTextBackoff();clearDirectTexts();
 clearLeaving();
 // A select on its way is the session left's: the move owns `switching` now.
 pick.op=null;
 clearTurnLifecycle();
 ++routeVersion;
 void voiceOwner?.routeInput(null).catch(()=>{});
 for(const entry of conversationCalls.values()){
  for(const stop of entry.listeners)stop();
  void entry.call.stop().catch(()=>{});
 }
 conversationCalls.clear();voice=null;
 writtenHearing.clear();
 const socket=state.ws;
 if(socket){socket.onclose=socket.onmessage=socket.onerror=null;try{socket.close(1000)}catch{}}
 audioLog.callEnded();
 resumeToken=null;lastSeq=0;keepTicket(true);outboxHold=null;relay.reset();replies.clear();callSessions.clear();
 roomStore.batch(()=>{
  state.ws=null;state.sessionId=null;state.roomBinding=null;state.roomRevision=0;
  state.harness={};state.turns={};state.userTurn=null;state.pendingPhase='';state.pendingUserText='';
  state.karaokeState=null;state.userLive=state.botLive=false;
 });
}
async function replayReply(historyId){
 if(!historyId||!state.sessionId)return;
 // A reply is said again by the call's session: only one of the call's machine can be.
 if(!state.history.some(r=>r.segment===historyId&&conversationOf(r.thread)?.node===state.callNode))return;
 try{await post('/api/presentation/replay',{session_id:state.sessionId,history_id:historyId})}
 catch(error){setRoomError(roomError(error,'room',bundled('room.failure.replay').text))}
}

/* ----- the voice's settings and the remote providers' keys: this device's, never the room's -----
 * One voice for the page, and the engine's catalogues it chooses models from (`host().voice`): the settings pane
 * lists the catalogues and keeps keys with the engine, and every call of this page drives the voice. A key goes from
 * the pane to the engine's host and nowhere else (the desktop app keeps it in the system keychain, a browser in this
 * page's storage), and the engine hands it to the provider. */
let voiceHostOpening=null,catalogsOpening=null;
function voiceHost(){return voiceHostOpening??=pageHost().voice.host().then(host=>{void watchAudioDevices(host).catch(()=>{});return host}).catch(error=>{voiceHostOpening=null;throw error})}
async function trialVoiceHost(ms){const opening=voiceHost();try{return await within(opening,ms,'trial-preparation-timeout')}catch(error){if(error?.code==='trial-preparation-timeout'&&voiceHostOpening===opening)voiceHostOpening=null;throw error}}
function modelCatalogs(){return catalogsOpening??=pageHost().voice.catalogs().catch(error=>{catalogsOpening=null;throw error})}
async function keptProviderKeys(models,catalogs){return Object.fromEntries(await Promise.all(remoteProviders(catalogs).map(async({id})=>[id,await models.hasCredential(id).catch(()=>null)])))}
// The engine answers a catalogue from its cache and lists in the background (sidevoice-engine#176): on a cold start a provider
// with a key comes back with no models and `provider-unreachable` until its first listing lands, and nothing says when. Such a
// catalogue is read again quietly, with a growing pause (1 s, 2 s, 4 s ... up to 30 s) for as long as REPOLL_MS; the pane
// shows that provider as checking meanwhile (`voiceCatalogue.checking`). Reading it by hand starts the wait again.
const REPOLL_FIRST_MS=1000,REPOLL_MAX_MS=30000,REPOLL_MS=5*60*1000;
let repollTimer=null,repollDelay=REPOLL_FIRST_MS,repollUntil=0;
function stopRepoll(){if(repollTimer!=null)clearTimeout(repollTimer);repollTimer=null}
function listingPending(catalogs,keys){return remoteProviders(catalogs).some(({id})=>keys[id]===true&&catalogs.find(c=>c.id===id)?.models.length===0&&catalogs.find(c=>c.id===id)?.status?.reason?.code==='provider-unreachable')}
function planRepoll(pending,quiet){
 stopRepoll();
 if(pending&&!quiet){repollDelay=REPOLL_FIRST_MS;repollUntil=Date.now()+REPOLL_MS}
 const again=pending&&Date.now()<repollUntil;
 if(again){repollTimer=setTimeout(()=>{repollTimer=null;void loadVoiceCatalogue({quiet:true})},repollDelay);repollDelay=Math.min(repollDelay*2,REPOLL_MAX_MS)}
 return again;
}
// Reads overlap (the stage asks for one as it first shows, Settings as it opens, a download as it ends): only the latest one's
// answer is kept (`catalogueAsked`), so the catalogue is ready once that one has landed and an older one never replaces it.
// Whoever asked for an older one waits for the latest (`catalogueReading`). A quiet read gives way to one already on its way.
let catalogueAsked=0,catalogueReading=null;
function loadVoiceCatalogue({quiet=false}={}){
 if(quiet&&catalogueReading&&state.voiceCatalogue.state==='loading')return catalogueReading;
 if(!quiet)roomStore.patch({voiceCatalogue:{...state.voiceCatalogue,state:'loading',error:''}});
 return catalogueReading=readVoiceCatalogue(++catalogueAsked,quiet);
}
async function readVoiceCatalogue(asked,quiet){
 try{const models=await modelCatalogs();const catalogs=await models.catalogs();const providerKeys=await keptProviderKeys(models,catalogs);
  if(asked!==catalogueAsked)return catalogueReading;
  const checking=planRepoll(listingPending(catalogs,providerKeys),quiet);
  roomStore.patch({voiceCatalogue:{state:'ready',catalogs,error:'',checking},modelsRemovable:typeof models.uninstall==='function',providerKeys});
  // A model chosen while it was not here yet is put in use once it is; Smart's too, kept from before (`handed`).
  void applyVoiceSettings();
  void recommendModels(models);
  void deleteUnusedModels(models,catalogs)}
 catch(error){if(asked!==catalogueAsked)return catalogueReading;if(quiet)return;stopRepoll();const words=voiceError(error,'models');roomStore.patch({voiceCatalogue:{state:'failed',catalogs:[],error:errorLine(words),details:words.details||''}})}
}
// What the engine recommends here, for the language in use (sidevoice-engine#124): said with «Recomendado» where a model
// is chosen. A device that keeps no voice settings yet starts on it, once a session: preselected in the draft, never
// downloaded unasked. An engine that cannot say (the page's, today) recommends nothing.
// Asked again as the catalogue is read again and as the language to recommend for changes; only the latest question's
// answer is kept (`recommendAsked`), so an older one that arrives late never replaces it.
let recommendedOnce=false,recommendAsked=0;
// It returns what the engine answered (null where it cannot say), even when a newer question has taken its place as the
// room's fact: whoever asked reads its own answer.
async function recommendModels(models){
 const asked=++recommendAsked;
 const settings=state.voiceDraft||state.voiceSettings;
 if(typeof models.recommend!=='function'||!settings){roomStore.patch({voiceRecommendation:null});return null}
 const recommendation=await models.recommend(recommendationLanguages(settings,uiLanguage())).catch(()=>null);
 if(asked!==recommendAsked)return recommendation;
 roomStore.patch({voiceRecommendation:recommendation});
 if(!recommendation||recommendedOnce||keepsVoiceSettings(pageStorage()))return recommendation;
 recommendedOnce=true;
 const patch=recommendedPatch(state.voiceDraft||state.voiceSettings,recommendation);
 if(patch)editVoice(patch);
 return recommendation;
}
// With transcription on Automatic the language to recommend for is the interface's: another one asks again (once the
// catalogue has been read: before, the read itself asks).
onUiLanguage(()=>{const settings=state.voiceDraft||state.voiceSettings;if(settings&&settings.stt.language==null&&state.voiceCatalogue.state==='ready')void modelCatalogs().then(recommendModels).catch(()=>{})});
// Settings apply as they change (there is no Save): the draft is what was chosen, and what of it is ready is put in use
// at once; a model still to download waits in the draft, the one in use stays, and it switches once it is ready (the
// catalogues read again after its install). A download cancelled or failed leaves the one in use as it was.
function editVoice(patch){
 roomStore.patch({voiceDraft:editVoiceSettings(state.voiceDraft||state.voiceSettings,patch,state.voiceCatalogue.catalogs,state.voiceRecommendation)});
 // Another language to transcribe in is another language to recommend for.
 if(patch.stt&&'language' in patch.stt)void modelCatalogs().then(recommendModels).catch(()=>{});
 // A try of the end of turn that runs takes a change of it at once, before the voice is given the settings to keep.
 if(turnTry&&TURN_FIELDS.some(key=>key in patch))retuneTurnTry();
 void applyVoiceSettings();
}
let applying=Promise.resolve();
function applyVoiceSettings(){
 applying=applying.then(saveVoiceSettings).catch(error=>{roomStore.patch({settingsError:voiceError(error)})});
 return applying;
}
// The calls take the settings as they change (the voice's `update`: the input half at the next turn, the output half at
// the next utterance, nothing playing cut), and a model that cannot load is that call's error, with the call going on as
// it was. It is given them as voiceSettingsToLoad has them; `handed` is what it was last given (a call's start, a
// change), which Smart's model coming onto disk changes while the settings stay as they were. A model just chosen, or
// just downloaded, is warmed into the voice (`warmVoice`).
let handed=null;
async function saveVoiceSettings(){
 const saved=state.voiceSettings,draft=state.voiceDraft||saved;if(!draft||!saved)return;
 const catalogs=state.voiceCatalogue.catalogs;
 const next=readyVoiceSettings(draft,saved,catalogs),load=voiceSettingsToLoad(next,catalogs);
 const changed=JSON.stringify(next)!==JSON.stringify(saved);
 if(!changed&&handed&&JSON.stringify(load)===JSON.stringify(handed))return;
 const before=handed??voiceSettingsToLoad(saved,catalogs);
 // Not waited for: a call still loading its models takes the change once it works, and the settings apply meanwhile.
 for(const entry of conversationCalls.values())void updateCall(entry,load);
 handed=load;
 if(changed){writeVoiceSettings(pageStorage(),next);roomStore.patch({voiceSettings:next,settingsSavedAt:Date.now(),settingsError:null})}
 void warmVoice(warmTasks(before,load),load);
}
/* A running call, given the settings: its output always, its input only where it has one (a call that joined without
 * a microphone stays so until `giveMicrophone`). A call not working yet takes them as it does. */
function updateCall(entry,load){
 return entry.call.ready.then(()=>entry.call.update(voiceHalves(load,{input:entry.state?.listening!=='off'}))).catch(()=>{});
}
/* A model just chosen, or just downloaded, loaded into the voice now (the host's `preload`), so the first try or call
 * with it does not wait for it (web#160): only the slots whose choice changed, only a model that is ready, and quietly
 * — it is a hint: nothing fails for it, and the try or call that needs the model says why it cannot load. The voice
 * lets it go `idle_unload_minutes` after nothing uses it. */
const sameChoice=(a,b)=>a.catalog===b.catalog&&a.model===b.model&&a.build===b.build;
function warmTasks(before,after){
 const tasks=[];
 if(!sameChoice(before.stt,after.stt))tasks.push('stt');
 if(!sameChoice(before.tts,after.tts))tasks.push('tts');
 if(after.end_of_turn==='smart-turn'&&(before.end_of_turn!=='smart-turn'||before.turn_model!==after.turn_model))tasks.push('end-of-turn');
 return tasks;
}
async function warmVoice(tasks,settings){
 const catalogs=state.voiceCatalogue.catalogs;
 const ready=tasks.filter(task=>(task!=='end-of-turn'||settings.end_of_turn==='smart-turn')&&modelReady(settings,task,catalogs));
 if(!ready.length)return;
 const smart=ready.includes('end-of-turn');
 const input=smart||ready.includes('stt'),output=ready.includes('tts');
 try{
  const host=await voiceHost();
  if(typeof host.preload!=='function')return;
  await host.preload({...(input?{input:voiceInput(settings,smart?undefined:{kind:'silence'})}:{}),...(output?{output:voiceOutput(settings)}:{}),idle_unload_minutes:settings.idle_unload_minutes});
 }catch{}
}
// A try of the settings being edited (`voice-trial.js`), through the page's voice and outside any call: never during
// one, since it would take that call's voice. Settings that work are this device's from then on. As it goes it tells
// whoever shows it (room-types.ts TrialProgress): transcription, that the voice listens and the microphone's level;
// the voice, the part of `text` sounding, in the page's offsets into it as the room's karaoke has them (`sayingRange`).
// A try that records the person hands its take (`onTake`) to whoever shows it, and keeps nothing.
let voiceTry=null;
// Never during a call: the try would take its voice.
function refuseTryInCall(){
 if(state.ws||state.connecting||state.reconnecting)throw voiceRefused({code:'trial-in-call'},'try');
}
async function tryVoiceSettings(task,{text='',language=null,keep=true,onListening,onLevel,onProgress,onTranscribing,onTake}={}){
 refuseTryInCall();
 const preparationMs=task==='stt'?(state.voiceDraft||state.voiceSettings)?.stt?.catalog==='local'?90000:20000:0;
 const preparationDeadline=Date.now()+preparationMs;
 const activation=task==='stt'?pageHost().voice.activate(state.audioDevices?.input??null):null;
 voiceTry?.abort();const abort=voiceTry=new AbortController();
 // Stop on a transcription try ends its take with what was said (finishVoiceTry), rather than dropping it.
 const finish=voiceTryFinish=new AbortController();
 const settings=voiceSettingsHere(state.voiceDraft||state.voiceSettings,state.voiceCatalogue.catalogs);
 try{
  const host=task==='stt'?await trialVoiceHost(preparationMs):await voiceHost();
  if(activation)host.activateAudio?.(activation);
  const trial=routedTrial(host);
  try{
  // What each phase took, for the try to say how quick it was.
  let timings=null;const onTimings=value=>{timings=value};
  const result=task==='stt'?{text:await tryTranscription(trial,settings,{signal:abort.signal,finish:finish.signal,timeoutMs:Math.max(1,preparationDeadline-Date.now()),onTimings,onListening,onLevel,onTranscribing,onTake,fence:()=>trial.unroute()})}
   // A voice try asks for the output half alone: no microphone is opened or routed, so nothing on it — the room, the
   // speaker's own echo — can take a turn over the sentence and cut it short as a barge-in, and a blocked one cannot fail it.
   :(await tryVoice(host,settings,text,{language,signal:abort.signal,onTimings,onProgress:onProgress&&(progress=>onProgress(sayingRange(progress,text)))}),{});
  result.timings=timings;
  if(keep){writeVoiceSettings(pageStorage(),settings);roomStore.patch({voiceSettings:settings})}
  return result;
  }finally{await within(trial.unroute(),1000).catch(()=>{})}
 }catch(error){throw voiceRefused(error,'try')}
 finally{activation?.release();if(voiceTry===abort)voiceTry=null;if(voiceTryFinish===finish)voiceTryFinish=null}
}
/* The calls a try starts take the microphone once they work (`ready`: their models loaded, their input open), and each
 * time a call starts again (a retune stops the call, which lets the microphone go): only a working call can be given
 * it. `unroute` takes it from the try's newest call. */
function routedTrial(host){
 let current=null;
 return {
  start(settings,options){
   const call=host.start(settings,options);current=call;
   const ready=call.ready.then(async()=>{if(current!==call)return;routeOwner=call;await host.routeInput(call)});
   ready.catch(()=>{});
   return Object.create(call,{ready:{value:ready}});
  },
  unroute:()=>current?unroute(host,current):Promise.resolve(),
  reroute:async()=>{const call=current;if(!call)return;routeOwner=call;await host.routeInput(call)},
 };
}
/* Whose the microphone is among the tries: a try that is replaced while it closes its take (its fence, its last release)
 * must not take the microphone from the one that replaced it, which routed itself while the first was still closing. */
let routeOwner=null;
async function unroute(host,call){
 if(routeOwner!==call)return;
 routeOwner=null;
 await host.routeInput(null);
}
let voiceTryFinish=null;
function cancelVoiceTry(){voiceTry?.abort()}
// Stop on a try that records: its take ends with what was said, and is transcribed; any other try is cancelled.
function finishVoiceTry(){if(voiceTryFinish)voiceTryFinish.abort();else cancelVoiceTry()}
// A try of the end of turn being edited (`voice-trial.js` tryEndOfTurn), as `tryVoiceSettings` tries the rest: through
// the page's voice, outside any call, in the same place (one try at a time, stopped by `cancelVoiceTry`). It listens
// until stopped, 30 s with no speech or a failure of the voice, telling whoever shows it each step of the person's
// turns (TrialProgress `onTurnStep`) and the microphone's level. A change of the end of turn while it runs (`editVoice`)
// restarts it with the change; the smart one without its model ready stops it, and never starts: the voice would
// download its model, which only End of turn's Download does (the try's button says why it waits). It keeps nothing:
// settings apply as they change.
const TURN_FIELDS=['patience','end_of_turn','turn_model','turn'];
let turnTry=null;
const turnTrySettings=()=>voiceSettingsHere(state.voiceDraft||state.voiceSettings,state.voiceCatalogue.catalogs);
async function tryTurnSettings({onLevel,onTurnStep,onTake}={}){
 refuseTryInCall();
 voiceTry?.abort();const abort=voiceTry=new AbortController();
 try{
  const host=await voiceHost();
  const trial=routedTrial(host);
  const settings=turnTrySettings();if(!modelReady(settings,'end-of-turn',state.voiceCatalogue.catalogs))abort.abort();
  const run=tryEndOfTurn(trial,settings,{signal:abort.signal,closeMic:()=>trial.unroute(),openMic:()=>trial.reroute(),onLevel,onTurnStep,onTake});
  turnTry={abort,run};
  try{await run.done}finally{await trial.unroute().catch(()=>{})}
 }catch(error){throw voiceRefused(error,'try')}
 finally{if(voiceTry===abort)voiceTry=null;if(turnTry?.abort===abort)turnTry=null}
}
function retuneTurnTry(){
 const settings=turnTrySettings();
 if(!modelReady(settings,'end-of-turn',state.voiceCatalogue.catalogs)){turnTry.abort.abort();return}
 void turnTry.run.retune(settings);
}
// A model of this device's catalogue the slot names but that is not on disk: installed on this device (the build the
// slot names, else its recommended one), its progress in `voiceInstall` for whatever shows it, and the catalogues read again once it is there.
// The engine installs one model at a time, so downloads wait their turn in a queue (voice-install-queue.ts) the page reads
// (`voiceQueue`): what waits is shown as waiting, and asking again for a model on its way does nothing.
const installs=createInstallQueue({
 model:task=>{const settings=state.voiceDraft||state.voiceSettings;return settings?installTarget(settings,task,state.voiceCatalogue.catalogs):null},
 publish:queue=>roomStore.patch({voiceQueue:queue}),
 async run({task,model:id,signal,waiting}){
  // The end of turn has no slot: its model is this device's end-of-turn model.
  const slot=task==='end-of-turn'?{catalog:'local',model:id}:(state.voiceDraft||state.voiceSettings)?.[task];
  const model=state.voiceCatalogue.catalogs.find(c=>c.id===slot?.catalog)?.models.find(m=>m.id===slot?.model);
  // Only a build that runs here is downloaded: the one chosen when it does, else the recommended one, else the first. With
  // none, the refusal is said as a failed install (the slot shows it), never silence.
  const chosen=slot?.build?model?.builds?.find(b=>b.id===slot.build):undefined;
  const build=(chosen?.available?chosen:undefined)??model?.builds?.find(b=>b.id===model.recommendedBuild&&b.available)??model?.builds?.find(b=>b.available);
  const failed=error=>{const words=installFailure(error);roomStore.patch({voiceInstall:{task,model:id,state:'failed',fraction:null,...words}});return{result:'failed',error:words.error,details:words.details}};
  if(model?.builds&&!build)return failed(Object.assign(Error('no-build-available'),{code:'no-build-available'}));
  const at=fraction=>{if(!signal.aborted)roomStore.patch({voiceInstall:{task,model:id,state:'running',fraction,error:''}})};
  // Out of the queue and into `voiceInstall` in one step: the model is never seen as neither.
  roomStore.patch({voiceQueue:waiting,voiceInstall:{task,model:id,state:'running',fraction:null,error:''}});
  try{
   const models=await modelCatalogs();
   await models.install(id,{build:build?.id??null,engine:build?.backend??null,signal,onProgress:progress=>at(progress.fraction)});
   roomStore.patch({voiceInstall:null});await loadVoiceCatalogue();
   // Downloaded: loaded into the voice now (when it is the choice in use, which the catalogue read just put there).
   await applying;void warmVoice([task],voiceSettingsToLoad(state.voiceSettings,state.voiceCatalogue.catalogs));
   return{result:'done'};
  }catch(error){
   if(failureCode(error,'')==='install-cancelled'){roomStore.patch({voiceInstall:null});return{result:'cancelled'}}
   return failed(error);
  }
 },
});
const installVoiceModel=task=>installs.add([task]);
// What Recommended is in the first-run setup: this device's models as the engine recommends them (the defaults where it
// cannot say), put in the settings and downloaded one after the other, the end of turn's first (the smallest). Done once
// the settings are those and the downloads are asked for, not once they end (the queue is what shows how they go). Asked
// again — the setup comes back to it after a reload — it only adds what is not on its way already. Resolves whether it could
// (false: the catalogue could not be read, so nothing was decided; the setup asks again once it is).
async function setUpRecommendedVoice(){
 // What is recommended is known once the catalogue has been read, and the recommendation with it.
 if(state.voiceCatalogue.state!=='ready')await loadVoiceCatalogue();
 if(state.voiceCatalogue.state!=='ready')return false;
 let recommendation=null;
 try{recommendation=await recommendModels(await modelCatalogs())}catch{/* the defaults then */}
 const settings=state.voiceDraft||state.voiceSettings;if(!settings)return false;
 const patch=recommendedSetupPatch(settings,recommendation);
 if(patch)editVoice(patch);
 // Only what is not on this device: a model already there is not downloaded again.
 void installs.add(['end-of-turn','stt','tts'].filter(task=>modelToInstall(state.voiceDraft||state.voiceSettings,task,state.voiceCatalogue.catalogs)));
 return true;
}
function cancelVoiceInstall(){installs.cancel()}
// Models not used for as long as the person chose (model-housekeeping.js), deleted where the engine can: none in use,
// none the engine says nothing about; the catalogues read again once one went.
async function deleteUnusedModels(models,catalogs){
 if(typeof models.uninstall!=='function')return;
 const stale=staleModels(catalogs,state.voiceSettings,state.deleteUnusedDays,Date.now(),state.voiceDraft);if(!stale.length)return;
 for(const model of stale)await models.uninstall(model).catch(()=>undefined);
 await loadVoiceCatalogue();
}
async function setDeleteUnusedModels(days){
 writeDeleteUnused(pageStorage(),days);roomStore.patch({deleteUnusedDays:readDeleteUnused(pageStorage())});
 if(state.voiceCatalogue.state==='ready')await deleteUnusedModels(await modelCatalogs(),state.voiceCatalogue.catalogs);
}
// A model taken off this device, every build of it, where the engine can (`modelsRemovable`); the catalogues read again.
// Its code stays on what it throws, for the pane to say a model in use as such.
async function uninstallVoiceModel(model){
 const models=await modelCatalogs();
 try{await models.uninstall(model)}catch(error){throw voiceRefused(error,'delete')}
 await loadVoiceCatalogue();
}
// A key changes what a provider lists: its catalogue is read again with it.
// A provider's key tested: the provider asked again, and the catalogues read with what it said. A host without a way to
// ask again (an older desktop app) reads them as they are.
async function testProviderKey(provider){
 const models=await modelCatalogs();
 await models.refresh?.(provider).catch(()=>undefined);
 const catalogs=await models.catalogs();
 roomStore.patch({voiceCatalogue:{state:'ready',catalogs,error:''},providerKeys:await keptProviderKeys(models,catalogs)});
}
// Only a key the provider takes is kept: tried first where the host can (`testCredential`), else kept, checked, and
// taken back when it was not taken and there was none before. A key the provider refuses, or one it could not be asked
// about (unreachable), throws its code and the provider's words; one taken that hits a limit (no credit, too many
// requests) is kept, and the provider's card says it.
const KEY_REFUSALS=new Set(['credential-rejected','listing-not-permitted','provider-unreachable','listing-failed']);
async function connectProviderKey(provider,key){
 const refused=reason=>Object.assign(Error(reason.code),{code:reason.code,detail:reason.detail??''});
 const models=await modelCatalogs();
 if(models.testCredential){
  const reason=await models.testCredential(provider,key);
  if(reason&&KEY_REFUSALS.has(reason.code))throw refused(reason);
  await saveProviderKey(provider,key);return;
 }
 const had=state.providerKeys[provider]===true;
 await saveProviderKey(provider,key);
 const status=state.voiceCatalogue.catalogs.find(catalog=>catalog.id===provider)?.status;
 if(status?.reason&&KEY_REFUSALS.has(status.reason.code)){if(!had)await saveProviderKey(provider,null);throw refused({...status.reason,detail:status.detail})}
}
async function saveProviderKey(provider,key){
 // What the engine refuses goes as it is, its code and a provider's words with it: the dialog says it (ProviderConnect).
 const models=await modelCatalogs();await models.setCredential(provider,key||null);
 // A key just given is checked with the provider at once, past any list kept from the key before.
 if(key)await models.refresh?.(provider).catch(()=>undefined);
 const catalogs=await models.catalogs().catch(()=>null);
 if(catalogs)roomStore.patch({voiceCatalogue:{state:'ready',catalogs,error:''},providerKeys:await keptProviderKeys(models,catalogs)});
}
roomStore.patch({voiceSettings:readVoiceSettings(pageStorage()),deleteUnusedDays:readDeleteUnused(pageStorage())});

$('settings-open').onclick=()=>{try{
 // Every opening reads each paired machine's agents again.
 scanPairedAgents(true);
 // Opened with no machine reachable, it shows where to get one; pressed again while open (Advanced › Reset), it stays
 // where it is.
 if(!$('language-settings').open&&![...links.values()].some(link=>link.base!=null))settingsSection(ownComputerSection()&&!localPairing?'this-computer':'machines');
 // What was chosen and is still on its way stays chosen across openings.
 roomStore.patch({voiceDraft:state.voiceDraft||state.voiceSettings});void loadVoiceCatalogue();
 const p=devicePreferences();setUiLanguage(p.ui_language);
 // Empty is Automatic: the system's language, followed as it is rather than kept.
 roomStore.patch({uiLanguage:storedPreferences().ui_language||''});
 roomStore.patch({settingsError:null});
 if(!$('language-settings').open)$('language-settings').showModal();
}catch(e){const words=roomError(e,'settings');roomStore.patch({settingsError:words});setRoomError(words)}};
// Which section Settings shows is the page's (SettingsDialog): asked for here when Settings opens on the machines
// (no machine yet) or on an agent waiting to be connected — that section's own page on a phone, not the list of them.
function settingsSection(name){roomStore.patch({settingsSection:name,settingsLevel:'page'})}
// Every setting back to its default: Settings › Advanced asks first (its question), then calls it (`resetSettings`).
function resetSettings(){try{localStorage.removeItem(SETTINGS_KEY)}catch{}$('settings-open').onclick();saveLanguage('');
 roomStore.patch({voiceDraft:defaultVoiceSettings()});void applyVoiceSettings();const note=$('reset-settings-note');if(note)note.textContent=translator()('session.settingsReset')}
$('settings-close').onclick=()=>$('language-settings').close();
// Every setting belongs to this device, and the room keeps no copy: what this browser saved wins over what its system
// says. Only the settings of today's shape are read back.
const SETTINGS_KEY='sidevoice.settings';
const DEVICE_KEYS=['ui_language'];
function readStored(key){try{const stored=JSON.parse(localStorage.getItem(key)||'null');return stored&&typeof stored==='object'?stored:{}}catch{return {}}}
function storedPreferences(){const stored=readStored(SETTINGS_KEY);return Object.fromEntries(DEVICE_KEYS.filter(key=>key in stored).map(key=>[key,stored[key]]))}
function storePreferences(p){try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(Object.fromEntries(DEVICE_KEYS.filter(key=>key in p).map(key=>[key,p[key]]))))}catch{}}
function devicePreferences(){return {ui_language:systemLanguage(UI_LANGUAGES),...storedPreferences()}}
// The interface's language is this device's: saved here as it is chosen ('' is Automatic), said to the call in
// progress, applied at once; Settings shows it from the store.
function saveLanguage(chosen){
 // Automatic keeps no language: the system's is read again at each start.
 storePreferences(chosen?{ui_language:chosen}:{});
 const p={ui_language:systemLanguage(UI_LANGUAGES),...(chosen?{ui_language:chosen}:{})};setUiLanguage(p.ui_language);
 if(state.ws&&state.ws.readyState===SOCKET_OPEN&&state.sessionId)state.ws.send(JSON.stringify({type:'voice-settings',data:{session_id:state.sessionId,ui_language:p.ui_language}}));
 roomStore.patch({uiLanguage:chosen,settingsSavedAt:Date.now()});
}
// Nothing to submit: every setting applies as it changes. Enter in a field submits nothing.
$('language-form').onsubmit=e=>e.preventDefault();
window.sidevoiceActions={
 // The app gave up the call its page lost (the page kept going): it ended, as any call the room cannot keep.
 callLost:()=>{callEndedBy('failed',bundled('room.failure.callNotResumed').text);logCallRejoin('failed')},
 // The person ended the call (or the app gave it up) while this page was joining it again: the join stops, and a report of it
 // that comes late is none (`abortRejoin`).
 abortRejoin,
 cancelInput:cancelCurrentInput,
 skipReply,
 setSpeechOutput,
 editVoice,
 saveProviderKey,
 connectProviderKey,
 setAudioDevices,
 refreshAudioDevices,
 // The interface's language, as the first-run setup asks it: '' is Automatic.
 interfaceLanguage:()=>storedPreferences().ui_language||'',
 // The newer build the room serves, loaded now (the updates' Reload), in a call or not: the person said so.
 reloadToUpdate(){
  const served=state.webUpdate;if(!served)return;
  const query=new URLSearchParams(location.search);query.set('v',served);location.replace(location.pathname+'?'+query);
 },
 setInterfaceLanguage(value){saveLanguage(value||'')},
 resetSettings,
 testProviderKey,
 loadVoiceCatalogue,
 replayReply,
 toggleMic,
 holdStart,
 holdEnd,
 oneTurn,
 toggleCall,
 // The app tells the page that loads after one lost in a call to join it again, with the turns said meanwhile (`rejoinCall`).
 rejoinCall,
 // A sign of the person: the desktop card's Keep on the idle warning (its `keep-alive`).
 keepVoiceOn:()=>personSignal(),
 // A conversation picked, by its key: looked at at once; the call goes to it when it can hear — on its machine, moving
 // the call there when it is another's. Out of a call it is the one the next join goes to. Picked while a join is still
 // on its way to another machine, that join is left and the call joined afresh, inside the person's own tap.
 selectParticipant(key){
  window.sidevoiceUI?.playbackLevel?.clear?.();
  const to=conversationOf(key);
  state.viewedThread=key;markHistorySeen();acknowledgeDisplayedHistory();
  // The pick is what the call goes to: out of a call the next join, in one on the call's machine the room is asked now
  // and, until it has it (another pick still on its way, the machine not answering for a moment), again on the beat.
  if(!state.sessionId||to?.node===state.callNode){rememberThread(key);++pick.revision}
  // Only a machine that has proved where it is: one being looked for again is not reachable until it answers. An agent that
  // is away does not keep the call from its conversation: what is sent to it waits there until it is back.
  const hears=state.machineLinks?.[to?.node]?.reach==='ok'&&linkBase(to?.node)!=null;
  if(state.connecting&&!state.sessionId&&to&&to.node!==state.callNode){if(hears){disconnect('switch_machine');state.viewedThread=key;void toggleCall()}}
  else if(hears)void select(key);
  updateComposer();
 },
 async closeParticipant(key){
  const to=conversationOf(key);if(!to)return;
  // Removing a conversation takes it off this device first, whatever its machine is doing, and the same way on every tab: kept
  // durably, hidden, its texts cancelled, its call let go of. Only then is the machine told (`flushRemovals`), now when it
  // answers and later when it does not; it closes the conversation for good once no device shows it.
  if(await queueRemoval(to)==null)return;
  applyRemoval(readRemovals().find(sameRemoval(to.node,to.thread)));
  await flushRemovals(to.node);
  if(linkBase(to.node)!=null){if(to.node===state.callNode)await refresh();await refreshPeople(to.node);await refreshHistory(to.node)}
 },
 renameParticipant,
 tryVoiceSettings,
 tryTurnSettings,
 cancelVoiceTry,finishVoiceTry,
 installVoiceModel,
 setUpRecommendedVoice,
 cancelVoiceInstall,
 uninstallVoiceModel,
 setDeleteUnusedModels,
 loadHostAgents:(fp,options={})=>hostAgentsController.load(fp,options),
 hostFetch,
 hostAgentAction:(fp,id,action)=>hostAgentsController.act(fp,id,action),
 openAgentSettings,
 showSettingsSection:settingsSection,
 forgetMachine,
 addMachineAddress,
 removeMachineAddress,
 restoreMachineAddress,
 pairDevice,
 localHostDevices,
 revokeLocalHostDevice,
 renameLocalHostDevice,
 renameMachineDevice,
 renameMachine,
 setDeviceName,
 loadMachineInfo,
 machineDevices,
 revokeMachineDevice,
 openPairing:()=>openPairing(),
 statsAggregatesText:latencyAggregatesText,
 closePairing,
};
// ----- the lock screen and the headphones' button (sidevoice/sidevoice-web#8) -----
// The host supplies the tile and the button (host/browser-presence.ts: the Media Session and, on iOS, a faint looping
// element that owns the tile). Here is what the call decides: when it shows there, and what a click does to it.
// What this page has made on the lock screen, whoever owns it by the time the call ends: the app may be found after the
// loop was made, and a hang-up stops what exists.
let usedRemote=null;
function primeNowPlaying(){
 // Created and started inside the Join click. Not where the app owns the lock screen (the Mac app): the app is the Now
 // Playing app there, and this element would compete with it.
 const remote=pageHost().presence.remote;
 if(remote){usedRemote=remote;remote.prime()}
}
// The thinking sound's Web Audio, begun in the Join tap too: a browser starts a page's audio only from a gesture, and the
// breath starts when the agent works, never in one (services/thinking-sound.ts, sidevoice-web#439). Where the app runs the
// voice, its webview starts a page's audio at any time, and nothing is made until a breath plays.
function primeBreath(){if(pageHost().voice.runs==='page')primeThinkingSound()}
function micLive(){return !!voice&&state.micEnabled}
let lockScreenOn=false,lockScreenTitle='',stopRemote=null;
// The tile reads as playing while the microphone is open and as paused while it is muted.
function syncNowPlaying(){
 if(lockScreenOn)pageHost().presence.remote?.show({title:'Sidevoice',subtitle:lockScreenTitle,live:micLive()});
}
// What the lock screen or the headset asks is a state it wants: "play" always means open the microphone; "pause"
// toggles it, because a click may reach us as pause even while muted.
function remoteCommand(command){
 if(command.type==='set-muted')setMic(!command.muted);
 else if(command.type==='toggle-muted')setMic(!micLive());
 else if(command.type==='hang-up'&&(state.ws||state.connecting||state.reconnecting))disconnect('user');
}
function applyLockScreen(on){
 lockScreenOn=on;
 // Where the app owns the lock screen it answers the headset's buttons itself (sidevoice-desktop src/headset.rs): handlers
 // here too would toggle the microphone twice on one click.
 const remote=pageHost().presence.remote;
 stopRemote?.();stopRemote=null;
 if(!on){for(const made of new Set([remote,usedRemote]))made?.clear();usedRemote=null;return}
 if(!remote)return;
 usedRemote=remote;
 lockScreenTitle=conversationTitle(targetId())||translator()('stage.label');
 stopRemote=remote.onCommand(remoteCommand);
 syncNowPlaying();
}
function toggleMic(){holding=false;hostHold=false;setMic(!state.micEnabled)}
function typing(e){return e.target instanceof Element&&!!e.target.closest('input,textarea,select,[contenteditable=true],[role=menu],[role=menuitem],[data-radix-popper-content-wrapper]')}
// The room's other keys (mute, skip, cancel, the call, the panels) are the key handler's, in React (use-room-shortcuts.ts):
// only the held one is here, for its release. Its key is the table's (state/shortcuts.ts), read as it is pressed: the person may change it.
window.addEventListener('keydown',e=>{personSignal();
 if(typing(e)||e.altKey)return;
 if(voice&&holdPressed(e)&&!e.target.closest('summary')){
  e.preventDefault();
  if(spaceDown)return;
  spaceDown=true;heldKey=e.code;
  if(!state.micEnabled){holding=true;setMic(true);state.holding=true}
 }
},true);
window.addEventListener('keyup',e=>{if(spaceDown&&e.code===heldKey){e.preventDefault();releaseHold()}},true);
// Leaving the page lets go of a held key, not of the host's hold: its person is in another app by then, talking.
window.addEventListener('blur',()=>{if(!hostHold)releaseHold()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&!hostHold)releaseHold()});
// A page going away is not a hang-up: its call is parked, and the ticket kept here lets the next load take it back.
window.addEventListener('pagehide',()=>keepTicket(true));
window.addEventListener('beforeunload',()=>{if(state.ws||state.connecting||state.reconnecting)logCallParked();keepTicket(true);state.ws?.close();void voice?.stop().catch(()=>{})});updateMic();
// Discover the desktop-owned host first: it is one more machine, listed first. Pairing remains an explicit action:
// an unpaired browser shows setup guidance, and an unpaired desktop does not open a modal by itself.
setUiLanguage(devicePreferences().ui_language);
// The conversation this tab was looking at is looked at again: the next join goes to its machine.
if(rememberedThread())state.viewedThread=rememberedThread();
function startInitialLocate(){
 publishPairings();
 for(const fp of liveMachines())linkOf(fp);
 mergePeople();
 scanPairedAgents();
 void Promise.allSettled(liveMachines().map(fp=>locate(fp))).finally(()=>setUiLanguage(devicePreferences().ui_language));
}
async function loadPairingsBeforeDiscovery(){
 try{
  const saved=await nativeData.pairings.read();
  if(!Array.isArray(saved.pairings)||saved.pendingRevokes!=null&&!Array.isArray(saved.pendingRevokes))throw Error('invalid pairings');
  storedPairingState.list=withoutPlainAddresses(saved.pairings);
  nativePendingRevokes=reachableRevokes(saved.pendingRevokes);
  pairings=projectPairings(storedPairingState,null);
  nativePairingsReady=true;
 }catch{
  setRoomError(translator()('data.pairingsReadFailed'));
  setTimeout(()=>void loadPairingsBeforeDiscovery(),2000)?.unref?.();
  return;
 }
 subscribeLocalHost();
 if(desktopLocalHost)void refreshLocalHost().finally(startInitialLocate);
 else{void refreshLocalHost();startInitialLocate()}
}
if(nativeData)void loadPairingsBeforeDiscovery();
else if(desktopLocalHost)void refreshLocalHost().finally(startInitialLocate);
else{void refreshLocalHost();startInitialLocate()}
setInterval(callBeat,1500);setInterval(machinesBeat,6000);
window.addEventListener('online',machinesBeat);
window.addEventListener('pageshow',machinesBeat);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){machinesBeat();if(state.ws)keepScreenAwake()}});
// Choosing to keep the screen on, or not to, in the middle of a call takes effect at once.
let keepAwakeChosen=readCallPreferences().keepAwake;
function callPreferencesChanged(){
 const chosen=readCallPreferences().keepAwake;
 if(chosen===keepAwakeChosen)return;
 keepAwakeChosen=chosen;
 if(!(state.ws||state.connecting))return;
 if(chosen)keepScreenAwake();else releaseScreenWakeLock();
}
subscribeCallPreferences(callPreferencesChanged);
setupIdleWatch();

// ----- a call nobody is using ends itself, for this browser only -----
// The room went on hearing a room nobody was talking to, for a long while, and delivering what it heard. A
// browser that gives no sign of a person — no speech, nothing typed, no touch, no key — for IDLE_MS is asked
// "¿sigues ahí?" with a sound, and if nothing answers within IDLE_WARN_MS it leaves the call, the way a
// video call does. The conversations stay in the room; re-entering is one tap. The agent's replies are not
// a sign of anybody: an agent can talk to an empty car for ever.
function personSignal(){
 lastPersonSignal=Date.now();
 if(idleWarned){idleWarned=false;roomStore.patch({callIdleWarning:false})}
}
function checkIdle(){
 if(!state.ws){idleWarned=false;return}
 const quiet=Date.now()-lastPersonSignal;
 if(quiet>=IDLE_MS){
  idleWarned=false;callEndedBy('idle','');disconnect('idle');
  failJoin(bundled('room.failure.idle',{minutes:Math.round(IDLE_MS/60000)}),{ended:true});
  return;
 }
 if(!idleWarned&&quiet>=IDLE_MS-IDLE_WARN_MS){
  idleWarned=true;
  // Said in the room's line, and shown on the desktop card with its Keep (FLOATING-CARD-SPEC FC6).
  state.callIdleWarning=true;
 }
}
function setupIdleWatch(){
 // Keys and touches are counted where the page already listens for them (the keyboard shortcuts and the
 // output owner), so no second listener competes with those.
 idleTimer=setInterval(checkIdle,5000);
}
function stopIdleWatch(){lastPersonSignal=Date.now();idleWarned=false;if(state.callIdleWarning)state.callIdleWarning=false}


let lastBridge=null,lastJoin;
function publishSessionView(view = roomStore.getState()) {
    const ui = window.sidevoiceUI;
    if (ui && ui.store !== roomStore) {
        ui.setConversation?.(view.conversation);
        ui.setParticipants?.(view.participants);
        const key = JSON.stringify(view.join);
        if (ui !== lastBridge || key !== lastJoin) {
            lastBridge = ui;
            lastJoin = key;
            ui.setJoinStatus?.(view.join);
        }
    }
    // The join line has one owner: JoinStatus renders it from this same store. Writing its textContent
    // from here removed React's own children, and the next render threw NotFoundError trying to replace
    // a node that was no longer there — which unmounts the whole root and leaves the room blank.
    // The badge, the echo light and the notes are React's, rendered from this same store.
    updateComposer();
}
roomStore.subscribe(reconcileSession);
roomStore.subscribe(followFocus);
document.addEventListener('visibilitychange',followFocus);
reconcileSession(roomStore.getState());
// Working shows once a conversation has been busy for a while (WORKING_SHOWN_AFTER_MS): this keeps its start and clock.
followWorking(roomStore);
