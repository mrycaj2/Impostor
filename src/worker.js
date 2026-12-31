import {DurableObject} from 'cloudflare:workers';
import {DEFAULTS,clean,deal,rnd} from '../public/words.js';

const AB='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',CODE=/^[A-HJ-NP-Z2-9]{4}$/;
const MAX=20,WEEK=7*864e5,STALE=75e3,HOST_GONE=15e3;

const tidy=(x,n)=>typeof x==='string'?[...x.replace(/[\p{C}\s]+/gu,' ').trim()].slice(0,n).join('').trim():'';

export default{async fetch(req,env){
  const path=new URL(req.url).pathname;
  if(path==='/api/rooms'&&req.method==='POST'){
    for(let i=0;i<20;i++){const code=Array.from({length:4},()=>AB[rnd(32)]).join('');if(await env.ROOMS.getByName(code).create(code))return Response.json({code})}
    return new Response('Brak wolnych kodów',{status:503})}
  const code=path.match(/^\/api\/rooms\/([^/]+)$/)?.[1];
  if(code&&CODE.test(code)&&req.headers.get('Upgrade')==='websocket')return env.ROOMS.getByName(code).fetch(req);
  return new Response('Nie ma tu nic',{status:404})}};

// Jeden pokój = jeden obiekt. Tylko on zna hasło i impostorów; każdy telefon dostaje wyłącznie swoją kartę.
export class Room extends DurableObject{
  constructor(ctx,env){super(ctx,env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping','pong'));
    ctx.blockConcurrencyWhile(async()=>{this.s=await ctx.storage.get('s')||null;
      const g=this.s?.g;if(g&&!g.order)this.table(g)})}

  async create(code){if(this.s)return false;
    this.s={code,phase:'lobby',round:0,opts:{...DEFAULTS},host:null,seq:0,players:[],g:null,used:[],wipe:0};await this.save();return true}

  async save(){if(this.s.wipe<Date.now()+WEEK-36e5){this.s.wipe=Date.now()+WEEK;await this.ctx.storage.setAlarm(this.s.wipe)}
    await this.ctx.storage.put('s',this.s)}
  async alarm(){for(const w of this.ctx.getWebSockets()){this.send(w,{t:'none'});w.close(1000)}this.s=null;await this.ctx.storage.deleteAll()}

  fetch(){const[a,b]=Object.values(new WebSocketPair());this.ctx.acceptWebSocket(b);b.serializeAttachment({at:Date.now()});return new Response(null,{status:101,webSocket:a})}

  send(w,m){try{w.send(JSON.stringify(m))}catch{}}
  id(w){return w.deserializeAttachment()?.id}
  online(skip){const on=new Set,now=Date.now();
    for(const w of this.ctx.getWebSockets()){if(w===skip||w.readyState!==1)continue;const a=w.deserializeAttachment();
      const seen=Math.max(a?.at||0,+(this.ctx.getWebSocketAutoResponseTimestamp(w)||0));if(a?.id&&now-seen<STALE)on.add(a.id)}
    return on}
  view(id,on){const s=this.s,g=s.g,host=s.players.find(p=>p.id===s.host);
    const v={t:'state',code:s.code,phase:s.phase,round:s.round,opts:s.opts,me:id,host:s.host,
      hostGone:host&&!on.has(host.id)?Math.max(0,HOST_GONE-(Date.now()-(host.off||0))):null,
      players:s.players.map(p=>({id:p.id,name:p.name,on:on.has(p.id),wait:!!g&&!g.ids.includes(p.id)}))};
    if(g){const here=x=>s.players.some(p=>p.id===x),n=g.order.length,i=[...Array(n).keys()].map(i=>(g.at+1+i)%n).find(i=>here(g.order[i]));
      v.start=g.names[g.start];v.turn={id:g.order[g.at],name:g.names[g.order[g.at]],k:g.k,lap:g.lap,next:i===undefined||i===g.at?'':g.names[g.order[i]]};
      v.table=g.ids.filter(here).map(id=>({id,name:g.names[id]}));v.max=g.imps.length;
      v.says=g.says.map(x=>({...x,name:g.names[x.id]}));v.votes=g.votes;
      v.card=!g.ids.includes(id)?null:g.imps.includes(id)?{imp:true,hint:g.hints[id]||''}:{word:g.word,cat:g.cat};
      if(s.phase==='end')v.result={word:g.word,imps:g.imps.map(i=>g.names[i])}}
    return v}
  all(skip){const on=this.online(skip);for(const w of this.ctx.getWebSockets()){const id=this.id(w);if(id&&w!==skip)this.send(w,this.view(id,on))}}

  // Kolejka mówienia: zaczyna wylosowana osoba, dalej po kolei według listy graczy.
  table(g){const i=Math.max(0,g.ids.indexOf(g.start));Object.assign(g,{order:[...g.ids.slice(i),...g.ids.slice(0,i)],at:0,k:0,lap:1,says:[],votes:{}})}
  advance(){const g=this.s.g;g.k++;for(let i=0;i<g.order.length;i++){if(++g.at>=g.order.length){g.at=0;g.lap++}if(this.s.players.some(p=>p.id===g.order[g.at]))return}}

  newRound(){const s=this.s;if(s.players.length<3)return false;
    const{used,...g}=deal(s.opts,s.players.map(p=>p.id),s.used);
    s.used=used;s.g={...g,names:Object.fromEntries(s.players.map(p=>[p.id,p.name]))};this.table(s.g);s.round++;s.phase='play';return true}
  remove(id,why){const s=this.s;s.players=s.players.filter(p=>p.id!==id);
    for(const w of this.ctx.getWebSockets())if(this.id(w)===id){w.serializeAttachment({});this.send(w,{t:'bye',why});w.close(1000)}
    if(s.host===id){const on=this.online();s.host=(s.players.find(p=>on.has(p.id))||s.players[0])?.id||null}
    const g=s.g;if(g){delete g.votes[id];for(const v in g.votes)g.votes[v]=g.votes[v].filter(x=>x!==id);if(g.order[g.at]===id)this.advance()}}

  async webSocketMessage(w,raw){
    if(typeof raw!=='string'||raw.length>1000)return;
    let m;try{m=JSON.parse(raw)}catch{return}
    if(!m||typeof m!=='object')return;
    const s=this.s;if(!s){this.send(w,{t:'none'});return}
    if(m.t==='hello')return this.hello(w,m);
    const id=this.id(w),me=s.players.find(p=>p.id===id);if(!me)return;
    w.serializeAttachment({id,at:Date.now()});
    if(m.t==='sync')return this.send(w,this.view(id,this.online()));
    if(m.t==='leave')this.remove(id,'left');
    else if(m.t==='claim'){const h=s.players.find(p=>p.id===s.host);
      if(h&&(this.online().has(h.id)||Date.now()-(h.off||0)<HOST_GONE))return;s.host=id}
    else if(m.t==='say'||m.t==='skip'){const g=s.g;
      // k = numer kolejki; spóźnione albo podwójne dotknięcie nie zabierze głosu następnej osobie
      if(s.phase!=='play'||s.opts.type===0||m.k!==g.k||id!==g.order[g.at]&&!(m.t==='skip'&&id===s.host))return;
      if(m.t==='say'){const w=tidy(m.w,30);if(!w)return;g.says.push({id,w});if(g.says.length>100)g.says.shift()}
      this.advance()}
    else if(m.t==='vote'){const g=s.g;if(s.phase!=='vote'||m.r!==s.round||!g.ids.includes(id)||!Array.isArray(m.ids))return;
      g.votes[id]=[...new Set(m.ids)].filter(x=>x!==id&&g.ids.includes(x)&&s.players.some(p=>p.id===x)).slice(0,g.imps.length)}
    else{
      if(id!==s.host)return;
      const other=s.players.find(p=>p.id===m.id&&p.id!==id);
      if(m.t==='opts'&&s.phase==='lobby')s.opts=clean({...s.opts,...m.o});
      else if(m.t==='kick'&&other)this.remove(other.id,'kicked');
      else if(m.t==='give'&&other)s.host=other.id;
      // numer rundy w poleceniu chroni przed przeskoczeniem rundy podwójnym dotknięciem
      else if(m.t==='next'&&m.r===s.round){if(!this.newRound())return}
      else if(m.t==='reveal'&&m.r===s.round&&(s.phase==='play'||s.phase==='vote'))s.phase='end';
      else if(m.t==='voting'&&m.r===s.round&&s.phase==='play'){s.phase='vote';s.g.votes={}}
      else if(m.t==='talk'&&m.r===s.round&&s.phase==='vote'){s.phase='play';s.g.votes={}}
      else if(m.t==='lobby'){s.phase='lobby';s.g=null}
      else return}
    await this.save();this.all()}

  async hello(w,m){const s=this.s,key=typeof m.key==='string'&&m.key.length>=16?m.key.slice(0,64):null;if(!key)return;
    let p=s.players.find(p=>p.key===key);
    if(!p){
      let name=tidy(m.name,16);
      if(!name)return this.send(w,{t:'who',code:s.code,names:s.players.map(p=>p.name)});
      if(s.players.length>=MAX)return this.send(w,{t:'full'});
      const taken=n=>s.players.some(p=>p.name.toLocaleLowerCase('pl')===n.toLocaleLowerCase('pl')),base=name;
      for(let i=2;taken(name);i++)name=base+' '+i;
      p={id:++s.seq,key,name,off:0};s.players.push(p);if(s.host===null)s.host=p.id}
    p.off=0;w.serializeAttachment({id:p.id,at:Date.now()});await this.save();this.all()}

  async gone(w){const id=this.id(w),s=this.s;if(!s||!id)return;w.serializeAttachment({});
    const p=s.players.find(p=>p.id===id);if(!p||this.online(w).has(id))return;
    p.off=Date.now();await this.save();this.all(w)}
  webSocketClose(w){return this.gone(w)}
  webSocketError(w){return this.gone(w)}
}
