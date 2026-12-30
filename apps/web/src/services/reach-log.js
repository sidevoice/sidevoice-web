/* Why a machine cannot be reached, as a line in the host's log (a machine that cannot be located used to leave no trace:
 * every machine "Offline" and nothing said why). Same road as call-end.js: `console.warn`, which the app's log forwarder
 * writes with every string as `[string]` and lets only a dotted code through. So the reason travels as the `code` of an
 * object (`app.reach.http_status`); each address tried goes along as a
 * route: its kind (loopback, lan, public, local_host, same_origin), why it failed, an http status, and, for a loopback or LAN
 * route only, its IP address and port. The host of a public address is never written, nor the name of a machine on a LAN.
 * The machine is its fingerprint's first eight digits, and the step that failed is closed (locate, admission, socket, pairing). Never a token, a secret, a nonce, a
 * path or a message: a reason outside the list is `unknown`, never free text. Nothing here decides anything. */

/** Why one address did not prove it is the machine. A new one is added here, and nowhere else. */
export const REACH_WHY=Object.freeze(['fetch_failed','timeout','http_status','bad_json','missing_fields','fingerprint_mismatch','bad_signature','host_mismatch','untrusted','uncertified','unencrypted','error']);

/** The kinds of route a log line names. A new one is added here, and nowhere else. */
export const ROUTE_KINDS=Object.freeze(['loopback','lan','public','local_host','same_origin']);

/** The steps of reaching a machine and joining its room that a failure names. */
export const REACH_STEPS=Object.freeze(['locate','admission','socket','pairing']);

function hostnameOf(base){
 try{return new URL(base).hostname.replace(/^\[|\]$/g,'').toLowerCase()}catch{return ''}
}

/** What kind of route an address is: this computer's own, a private network's, or the internet's. A page served by the machine itself (no http address) is same_origin. */
export function routeKind(base){
 if(typeof base!=='string'||!/^https?:\/\//.test(base))return 'same_origin';
 const host=hostnameOf(base);
 if(host==='localhost'||/^127\./.test(host)||host==='::1')return 'loopback';
 const v4=/^(\d{1,3})\.(\d{1,3})\./.exec(host);
 if(v4){const a=Number(v4[1]),b=Number(v4[2]);if(a===10||a===192&&b===168||a===172&&b>=16&&b<=31||a===169&&b===254||a===100&&b>=64&&b<=127)return 'lan'}
 if(/^(fe80|fc|fd)/.test(host)&&host.includes(':')||host.endsWith('.local'))return 'lan';
 return 'public';
}

/** The IP address (or localhost) and port of a loopback or LAN address, for the local log; nothing for any other, and never a name. */
export function addrOf(base){
 const kind=routeKind(base);
 if(kind!=='loopback'&&kind!=='lan')return undefined;
 try{
  const {hostname,port}=new URL(base),host=hostname.toLowerCase();
  if(host!=='localhost'&&!/^(\d{1,3}(\.\d{1,3}){3}|\[[0-9a-f:.]+\])$/.test(host))return undefined;
  return host+(port?':'+port:'');
 }catch{return undefined}
}

/** The first eight digits of a machine's fingerprint: enough to tell machines apart in a log, not the fingerprint. */
export function shortFp(fp){
 const hex=typeof fp==='string'?fp.toLowerCase().replace(/[^0-9a-f]/g,''):'';
 return hex.length>=8&&hex.length===fp.length?hex.slice(0,8):undefined;
}

/** The host of an address, and nothing else of it: a path or a query may name a node or carry a nonce. Only for telling two outcomes apart: never logged. */
export function hostOf(base){
 if(typeof base!=='string'||!/^https?:\/\//.test(base))return 'same-origin';
 try{return new URL(base).host}catch{return 'invalid'}
}

/**
 * One address's outcome, as the log keeps it.
 * @param {{base:string}} candidate
 * @param {{ok:boolean,reason?:string,why?:string,status?:number,errorName?:string,signedHost?:string}} proof the proof's `signedHost` (a host-mismatch) is not logged: only its reason is
 */
export function reachOutcome(candidate,proof){
 const why=REACH_WHY.includes(proof?.why)?proof.why:proof?.reason==='error'?'error':'unknown';
 const addr=addrOf(candidate?.base);
 return {host:hostOf(candidate?.base),kind:routeKind(candidate?.base),...(addr?{addr}:{}),why,...(why==='http_status'&&Number.isInteger(proof.status)?{status:proof.status}:{}),
  ...(why==='fetch_failed'&&typeof proof.errorName==='string'?{errorName:proof.errorName}:{})};
}

const signature=outcomes=>outcomes.map(o=>o.host+' '+o.why+' '+(o.status??'')+' '+(o.errorName??'')).join('|')||'none';
const codeOf=why=>'app.reach.'+(REACH_WHY.includes(why)?why:'unknown');
const routeOf=o=>({kind:ROUTE_KINDS.includes(o.kind)?o.kind:'public',why:REACH_WHY.includes(o.why)?o.why:'unknown',...(o.status!=null?{status:o.status}:{}),...(o.addr?{addr:o.addr}:{})});
function lineOf(message,head,step,fp,outcomes,warn){
 const fpShort=shortFp(fp);
 try{warn(message,{code:head,step,...(fpShort?{fp:fpShort}:{}),routes:outcomes.map(routeOf)})}catch{/* the log never reaches a machine or fails a pairing */}
}

/**
 * The reach log: one WARN line when a machine cannot be located, with each address tried and why it failed, written when
 * that picture changes and not on every beat; one more when a failed pairing is told. It also keeps, per machine, the step
 * that last failed and the routes that failed, for the line of a call that ends (`detail`).
 * @param {(...args: unknown[]) => void} [warn]
 */
export function createReachLog(warn=(...args)=>console.warn(...args)){
 const told=new Map(),last=new Map();
 return {
  /** @param {string} fp @param {ReturnType<typeof reachOutcome>[]} outcomes @param {boolean} [searchFailed] the search itself threw */
  located(fp,outcomes,searchFailed=false){
   const list=searchFailed?[...outcomes,{host:'search',kind:'public',why:'error'}]:outcomes,sign=signature(list);
   last.set(fp,{step:'locate',routes:list.map(routeOf)});
   if(told.get(fp)===sign)return;
   told.set(fp,sign);
   lineOf('A machine could not be located.',list.length?'app.reach.locate_failed':'app.reach.no_candidates','locate',fp,list,warn);
  },
  /** The machine answered: its next failure is news again. */
  recovered(fp){told.delete(fp);last.delete(fp)},
  /** The step a join of this machine's room is at (`admission`, `socket`): a failure from here on is this step's, not the locate's. */
  stage(fp,step){if(REACH_STEPS.includes(step))last.set(fp,{step,routes:[]})},
  /** What a call that ends on this machine says of why: the step that failed, the machine and the routes that failed (if the locate did). Said once. */
  detail(fp){
   const seen=last.get(fp);last.delete(fp);
   const fpShort=shortFp(fp);
   return {...(seen?.step?{step:seen.step}:{}),...(fpShort?{fp:fpShort}:{}),...(seen?.routes?.length?{routes:seen.routes}:{})};
  },
  /** A pairing attempt that failed: which addresses were tried, and the code it failed with. */
  pairing(outcomes,error){
   const code=typeof error?.code==='string'&&/^[a-z0-9_-]{1,32}$/.test(error.code)?error.code.replace(/-/g,'_'):'other';
   lineOf('A pairing attempt failed.','app.pairing.failed.'+code,'pairing',undefined,outcomes,warn);
  },
 };
}
