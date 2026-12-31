import {CATS,DEFAULTS,clean,pool,maxImp,deal} from './words.js';
import qrcode from './qr.js';

const $=i=>document.getElementById(i),all=q=>document.querySelectorAll(q);
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const btn=(x,f,c)=>{const b=el('button',c,x);b.type='button';b.onclick=f;return b};
const mem={get(k){try{return JSON.parse(localStorage.getItem('impostor-'+k))}catch{return null}},set(k,v){try{v==null?localStorage.removeItem('impostor-'+k):localStorage.setItem('impostor-'+k,JSON.stringify(v))}catch{}}};
const people=n=>n+(n===1?' gracz':' graczy');
const FACE='<svg viewBox="0 0 120 62" aria-hidden="true"><g stroke="#2a0711" stroke-width="6" fill="#fff"><circle cx="34" cy="22" r="18"/><circle cx="86" cy="22" r="18"/><path d="M52 20h16" fill="none"/></g><circle cx="39" cy="24" r="7" fill="#2a0711"/><circle cx="91" cy="24" r="7" fill="#2a0711"/><path d="M60 42C46 32 26 38 14 54C32 62 52 60 60 51C68 60 88 62 106 54C94 38 74 32 60 42Z" fill="#2a0711"/></svg>';

// Tajny klucz telefonu: po nim serwer poznaje gracza po odświeżeniu strony albo zgubieniu zasięgu.
let key=mem.get('key');if(!key){key=[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('');mem.set('key',key)}

let view='home',R=null,open=false,ask=false,sel=0,solo=mem.get('solo'),inSolo=false;
const show=v=>{if(view!==v){view=v;scrollTo(0,0)}for(const s of all('section'))s.hidden=s.id!==v};

// ---------- połączenie ----------
let ws=null,code=null,tries=0,retry=0,pong=0,goneT=0,lock=null;
const send=m=>{if(ws?.readyState===1)ws.send(JSON.stringify(m));else connect()};
const net=on=>{$('net').hidden=!on};
const drop=()=>{clearTimeout(retry);clearTimeout(pong);clearTimeout(goneT);const w=ws;ws=null;w?.close()};
function connect(){if(!code)return;drop();net(true);
  const w=ws=new WebSocket(location.origin.replace(/^http/,'ws')+'/api/rooms/'+code);
  const again=()=>{if(ws!==w)return;ws=null;clearTimeout(pong);net(true);retry=setTimeout(connect,Math.min(8000,400*2**tries++))};
  pong=setTimeout(()=>{if(ws===w){again();w.close()}},8000);
  w.onopen=()=>w.send(JSON.stringify({t:'hello',key}));
  w.onclose=w.onerror=again;
  w.onmessage=e=>{if(ws!==w)return;clearTimeout(pong);tries=0;net(false);if(e.data!=='pong')got(JSON.parse(e.data))}}
const beat=ms=>{if(!code)return;const w=ws;if(w?.readyState!==1){if(!w)connect();return}
  w.send('ping');clearTimeout(pong);pong=setTimeout(()=>{if(ws===w)connect()},ms)};
let n=0;setInterval(()=>{if(document.hidden)return;beat(6000);if(R&&++n%2===0&&ws?.readyState===1)send({t:'sync'})},15000);
const wake=async()=>{if(document.hidden||!R)return;try{if(!lock||lock.released)lock=await navigator.wakeLock?.request('screen')}catch{}};
addEventListener('visibilitychange',()=>{if(!document.hidden){beat(2500);if(R)send({t:'sync'});wake()}});
addEventListener('online',()=>{if(code)connect()});

function got(m){
  if(m.t==='state'){
    if(!R)wake();
    if(R&&(R.round!==m.round||R.phase!==m.phase)){open=ask=false;if(R.round!==m.round||m.phase==='vote'||m.phase==='end')scrollTo(0,0)}
    R=m;mem.set('last',m.code);clearTimeout(goneT);if(m.hostGone>0)goneT=setTimeout(()=>send({t:'sync'}),m.hostGone+300);
    drawRoom()}
  else if(m.t==='who'){R=null;$('who').textContent=m.names.length?'W pokoju: '+m.names.join(', '):'Wchodzisz jako pierwsza osoba, więc to ty prowadzisz grę.';
    if(view!=='name'){$('nick').value=mem.get('nick')||'';show('name')}}
  else if(m.t==='none')home('Tego pokoju już nie ma. Załóż nowy albo sprawdź kod.',true);
  else if(m.t==='full')home('W tym pokoju nie ma już miejsc.');
  else if(m.t==='bye')home(m.why==='kicked'?'Gospodarz usunął cię z pokoju. Możesz wrócić przez ten sam link.':'',true)}

function home(err='',forget){drop();net(false);code=R=null;inSolo=false;open=ask=false;try{lock?.release()}catch{}
  if(forget)mem.set('last',null);if(location.pathname!=='/')history.pushState(null,'','/');
  const l=mem.get('last');$('bBack').hidden=!l;$('bNew').className=l?'':'go';if(l){$('bBack').textContent='Wróć do pokoju '+l;$('bBack').onclick=()=>enter(l)}
  $('homeErr').textContent=err;show('home')}
function enter(c){inSolo=false;R=null;code=c;tries=0;if(location.pathname!=='/'+c)history.pushState(null,'','/'+c);connect()}
const parse=x=>{const c=x.toUpperCase().replace(/[^A-Z0-9]/g,'');return/^[A-HJ-NP-Z2-9]{4}$/.test(c)?c:null};
const route=()=>{const c=parse(location.pathname.slice(1));if(c)enter(c);else home()};
addEventListener('popstate',route);

// ---------- wspólne kawałki ----------
function drawOpts(box,o,n,set){const g=(t,kids,s)=>{const f=el('fieldset');f.append(el('legend','',t));const p=el('div','pick');p.append(...kids);f.append(p);if(s)f.append(el('small','',s));return f};
  const pick=(x,on,f)=>{const b=btn(x,f);b.setAttribute('aria-pressed',on);return b},m=maxImp(n),imp=Math.min(o.imp,m);
  box.replaceChildren(
    g('Ilu impostorów?',[1,2,3].map(i=>{const b=pick(i,imp===i,()=>set({imp:i}));b.disabled=i>m;return b}),m<3?`Dwóch od 5 graczy, trzech od 7.`:imp>1?'Nie wiedzą o sobie nawzajem, a każdy dostaje inne skojarzenie.':''),
    g('Z czego hasła?',CATS.map((c,i)=>pick(c.name,!!(o.cats>>i&1),()=>{const x=o.cats^1<<i;if(x)set({cats:x})})),'Haseł w puli: '+pool(o).length),
    g('Poziom haseł',[pick('Proste słowa',!!o.easy,()=>set({easy:1})),pick('Wszystkie',!o.easy,()=>set({easy:0}))],o.easy?'Tylko łatwe hasła z jednego słowa, np. dom, pizza, bałwan.':'Także dłuższe i trudniejsze.'),
    g('Podpowiedź dla impostora',[pick('Dostaje dalekie skojarzenie',!!o.hint,()=>set({hint:1})),pick('Nie dostaje nic',!o.hint,()=>set({hint:0}))]),
    ...(box.id==='lobbyOpts'?[g('Wpisywanie słów',[pick('Z wpisywaniem',o.type!==0,()=>set({type:1})),pick('Tylko na głos',o.type===0,()=>set({type:0}))],o.type===0?'Mówicie bez telefonów. Gra pokazuje tylko, kto zaczyna.':'Gra pilnuje kolejki, a każdy wpisuje swoje słowo albo je pomija.')]:[]))}

let invited='';
function drawInvite(){if(invited===R.code)return;invited=R.code;const url=location.origin+'/'+R.code,q=qrcode(0,'M');q.addData(url);q.make();
  for(const b of all('[data-invite]')){
    const c=q.getModuleCount();let d='';for(let y=0;y<c;y++)for(let x=0;x<c;x++)if(q.isDark(y,x))d+=`M${x+4} ${y+4}h1v1h-1z`;
    const t=document.createElement('div');t.innerHTML=`<svg class="qr" viewBox="0 0 ${c+8} ${c+8}" role="img" aria-label="Kod QR z linkiem do pokoju" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${c+8}v${c+8}H0z"/><path fill="#1c0009" d="${d}"/></svg>`;
    const s=btn('Wyślij link',async()=>{
      if(navigator.share)try{await navigator.share({title:'Impostor',text:'Wejdź do mojego pokoju',url});return}catch(e){if(e.name==='AbortError')return}
      try{await navigator.clipboard.writeText(url);s.textContent='Link skopiowany'}catch{s.textContent='Przepisz link ręcznie'}setTimeout(()=>s.textContent='Wyślij link',1800)});
    b.replaceChildren(el('p','','Zeskanuj aparatem, żeby dołączyć'),t.firstChild,el('div','big',R.code),el('small','',url.replace(/^https?:\/\//,'')),s)}}

function drawList(){const boss=R.me===R.host;
  for(const ul of all('[data-list]'))ul.replaceChildren(...R.players.map(p=>{const li=el('li',p.on?'':'off'),can=boss&&p.id!==R.me,r=el(can?'button':'div','row');
    r.append(el('i'),el('b','',p.name+(p.id===R.me?' (ty)':'')),el('span','',[p.id===R.host&&'prowadzi',!p.on&&'offline',p.wait&&'od następnej rundy'].filter(Boolean).join(', ')));li.append(r);
    if(can){r.setAttribute('aria-expanded',sel===p.id);r.onclick=()=>{sel=sel===p.id?0:p.id;drawList()};
      if(sel===p.id){const a=el('div','act');a.append(btn('Oddaj prowadzenie',()=>{sel=0;send({t:'give',id:p.id})}),btn('Usuń z pokoju',()=>{sel=0;send({t:'kick',id:p.id})}));li.append(a)}}
    return li}))}

// ---------- kolejka i głosowanie ----------
const TINT=['#ffd83d','#35b6bd','#ff8fab','#f59a4a','#b9e08a','#c5b3ff','#ffffff','#8ec9ff'];
const initials=()=>{const t=R.table,low=x=>[...x][0].toLocaleUpperCase('pl'),o={};
  for(const p of t){const a=low(p.name),same=t.filter(q=>low(q.name)===a).length>1;o[p.id]=a+(same?p.name.match(/ (\d+)$/)?.[1]||[...p.name][1]||'':'')}return o};
const avatar=(id,ini)=>{const a=el('span','av',ini[id]||'?');a.style.background=TINT[id%TINT.length];a.title=R.table.find(p=>p.id===id)?.name||'';return a};
let turnK='';
function drawTalk(){const on=R.phase==='play'&&R.opts.type!==0;$('talk').hidden=!on;if(!on)return;const t=R.turn,mine=t.id===R.me;
  $('turnT').textContent=mine?'Twoja kolej':'Teraz mówi '+t.name;
  $('turnS').textContent=(mine?'Powiedz jedno słowo na głos i wpisz je tutaj. ':'')+`Kółko ${t.lap}`+(t.next?`, następna osoba: ${t.next===R.players.find(p=>p.id===R.me)?.name?'ty':t.next}`:'');
  const k=R.code+R.round+':'+t.k;if(k!==turnK){turnK=k;$('word').value='';if(mine)navigator.vibrate?.(80)}
  $('sayForm').hidden=!mine;
  $('says').replaceChildren(...R.says.map(x=>{const l=el('li');l.append(el('b','',x.name),document.createTextNode(' '+x.w));return l}))}
let voteK='';
function drawVote(){const live=R.phase==='vote',any=Object.values(R.votes).some(v=>v.length);$('vote').hidden=!(live||R.phase==='end'&&any);if($('vote').hidden){voteK='';return}
  const box=$('votes'),mine=R.votes[R.me]||[],can=live&&R.table.some(p=>p.id===R.me),ini=initials(),done=R.table.filter(p=>R.votes[p.id]?.length===Math.min(R.max,R.table.length-1)).length;
  $('voteT').textContent=live?'Kto jest impostorem?':'Kto na kogo głosował';
  $('voteS').textContent=live?`${can?R.max>1?`Masz ${R.max} głosy: ${mine.length} z ${R.max} oddane. `:'Masz jeden głos. ':'Głosujesz od następnej rundy. '}Zagłosowało ${done} z ${R.table.length}.`:'';
  // Przyciski zostają te same, zmienia się tylko ich treść. Inaczej cudzy głos mógłby połknąć twoje dotknięcie.
  const k=R.code+R.round+':'+R.table.map(p=>p.id);
  if(k!==voteK){voteK=k;box.replaceChildren(...R.table.map(p=>{const b=btn('',()=>{const now=R.votes[R.me]||[];
    const ids=now.includes(p.id)?now.filter(x=>x!==p.id):[...now,p.id].slice(-R.max);R.votes[R.me]=ids;drawVote();send({t:'vote',r:R.round,ids})},'cand');b.dataset.id=p.id;return b}))}
  for(const b of box.children){const id=+b.dataset.id,p=R.table.find(p=>p.id===id),from=R.table.filter(v=>R.votes[v.id]?.includes(id)).map(v=>v.id);
    b.disabled=!can||id===R.me;b.setAttribute('aria-pressed',mine.includes(id));
    const t=el('span','who');t.append(el('b','',p.name+(id===R.me?' (ty)':'')));const w=R.says.filter(x=>x.id===id).map(x=>x.w).join(', ');if(w)t.append(el('span','',w));
    const v=el('span','from');v.append(...from.map(i=>avatar(i,ini)));
    b.setAttribute('aria-label',`${p.name}, głosy: ${from.length}${from.length?' od '+from.map(i=>R.table.find(p=>p.id===i).name).join(', '):''}`);
    b.replaceChildren(avatar(id,ini),t,el('strong','',from.length||''),v)}}

const fit=c=>{const b=c.querySelector('.big');if(!b||c.hidden)return;for(let z=52;z>20;z-=2){b.style.fontSize=z+'px';if(b.scrollWidth<=c.clientWidth-40&&b.offsetHeight<z*1.15*3.5)break}};
const result=(word,imps)=>{const r=el('div','col res');r.innerHTML=FACE;r.append(el('p','','Hasło'),el('div','big',word),el('p','',imps.length>1?'Impostorzy':'Impostor'),el('div','big',imps.join(', ')));return r};
const revealBtn=(f,redraw)=>btn(ask?'Na pewno? Dotknij jeszcze raz':'Po głosowaniu: pokaż impostora',()=>{if(ask){ask=false;f()}else{ask=true;redraw()}},'go');
function face(card,c){if(!c)return card.append(el('span','big','Zaraz grasz'),el('span','','Ta runda już trwa. Kartę dostaniesz w następnej.'));
  if(c.imp)card.append(el('span','','Nie znasz hasła'),el('span','big','Jesteś impostorem'),el('span','',c.hint?'Skojarzenie z hasłem: '+c.hint:'Słuchaj uważnie i ściemniaj'),el('span','','Dotknij, żeby schować'));
  else card.append(el('span','',c.cat),el('span','big',c.word),el('span','','Dotknij, żeby schować'))}

// ---------- pokój ----------
let belowK='';
function drawRoom(){const boss=R.me===R.host,host=R.players.find(p=>p.id===R.host)?.name||'gospodarz',off=R.players.filter(p=>!p.on&&p.id!==R.me).map(p=>p.name);
  drawInvite();drawList();
  const claim=()=>R.hostGone===0&&!boss?[el('p','say',`${host} jest offline.`),btn('Przejmij prowadzenie',()=>send({t:'claim'}),'go')]:[];
  if(R.phase==='lobby'){show('lobby');$('lobbyN').textContent=`W pokoju: ${R.players.length}`;const few=3-R.players.length,b=$('lobbyBar');
    if(boss){const s=btn('Zaczynamy',()=>send({t:'next',r:R.round}),'go');s.disabled=few>0;b.replaceChildren(s);
      if(few>0)b.append(el('p','say',few===1?'Brakuje jeszcze 1 osoby':`Brakuje jeszcze ${few} osób`))}
    else b.replaceChildren(el('p','say',`Czekamy, aż ${host} zacznie grę`),...claim());
    $('lobbySet').hidden=!boss;if(boss)drawOpts($('lobbyOpts'),R.opts,R.players.length,x=>{R.opts=clean({...R.opts,...x});send({t:'opts',o:x});drawRoom()});
    return}
  show('game');$('gameList').hidden=false;$('gT').textContent='Runda '+R.round;$('gS').textContent=`Pokój ${R.code}, ${people(R.players.length)}`;
  const card=$('card'),below=$('below');card.hidden=R.phase!=='play';drawTalk();drawVote();card.className=open&&R.card?'w':'';card.replaceChildren();
  if(!R.card||open)face(card,R.card);
  else card.append(el('span','','Zasłoń ekran przed sąsiadem'),el('span','big','Pokaż kartę'),el('span','','Dotknij, żeby zobaczyć'));
  fit(card);card.onclick=()=>{if(R.card){open=!open;drawRoom()}};
  const voting=R.phase==='vote',cur=R.turn,sig=JSON.stringify([R.code,R.round,R.phase,boss,host,ask,cur,off,R.hostGone===0,R.players.length,R.me]);
  if(sig===belowK)return;belowK=sig;below.replaceChildren();
  if(R.result)$('resBox').replaceChildren(result(R.result.word,R.result.imps));else $('resBox').replaceChildren();
  if(R.phase==='play'&&R.opts.type===0)below.append(el('p','say','Zaczyna '+R.start));
  if(boss){const next=(t,c)=>{const b=btn(t,()=>send({t:'next',r:R.round}),c);b.disabled=R.players.length<3;return b},w=el('div','two');
    below.append(R.result?next('Następna runda','go'):voting?revealBtn(()=>send({t:'reveal',r:R.round}),drawRoom):btn('Głosowanie',()=>send({t:'voting',r:R.round}),'go'));
    if(R.phase==='play'&&R.opts.type!==0&&cur.id!==R.me)below.append(btn(`Pomiń kolej: ${cur.name}`,()=>send({t:'skip',k:cur.k})));
    if(voting)w.append(btn('Wróć do mówienia',()=>send({t:'talk',r:R.round}),'link'));else if(!R.result)w.append(next('Pomiń rundę','link'));w.append(btn('Do poczekalni','','link'));w.lastChild.onclick=()=>send({t:'lobby'});if(R.result)w.className='col';below.append(w);
    if(R.players.length<3)below.append(el('p','say','Do następnej rundy trzeba 3 osób'));
    if(off.length)below.append(el('small','',`Offline: ${off.join(', ')}. Karta czeka, aż wrócą. Kto już nie gra, tego usuń z listy poniżej.`))}
  else below.append(el('small','',R.result?`Następną rundę włącza ${host}. Karta pojawi się sama.`:`Grę prowadzi ${host}.`),...claim())}

// ---------- jeden telefon ----------
const soloSave=()=>mem.set('solo',solo);
function drawSolo(){solo={n:5,o:{...DEFAULTS},used:[],r:0,g:null,...solo};soloSave();
  if(!inSolo){show('solo');$('n').textContent=solo.n;$('nM').disabled=solo.n<=3;$('nP').disabled=solo.n>=20;
    drawOpts($('soloOpts'),solo.o,solo.n,x=>{solo.o=clean({...solo.o,...x});drawSolo()});return}
  show('game');belowK=voteK='';$('talk').hidden=$('vote').hidden=true;$('resBox').replaceChildren();const g=solo.g,card=$('card'),below=$('below'),done=solo.at>solo.n;
  $('gameList').hidden=true;$('gT').textContent='Runda '+solo.r;$('gS').textContent=`Jeden telefon, ${people(solo.n)}`;
  card.hidden=done;card.className=open?'w':'';card.replaceChildren();below.replaceChildren();
  if(!done){if(open)face(card,g.imps.includes(solo.at)?{imp:true,hint:g.hints[solo.at]}:g);
    else card.append(el('span','','Podaj telefon'),el('span','big','Gracz '+solo.at),el('span','','Reszta nie patrzy. Dotknij, żeby zobaczyć.'));
    fit(card);card.onclick=()=>{if(open)solo.at++;open=!open;drawSolo()};return}
  if(solo.end)below.append(result(g.word,[...g.imps].sort((a,b)=>a-b).map(i=>'Gracz '+i)),btn('Następna runda',soloNext,'go'));
  else below.append(el('p','say','Zaczyna gracz '+g.start),revealBtn(()=>{solo.end=true;drawSolo()},drawSolo),btn('Pomiń rundę',soloNext,'link'))}
function soloNext(){const{used,...g}=deal(solo.o,Array.from({length:solo.n},(_,i)=>i+1),solo.used);Object.assign(solo,{used,g,at:1,end:false});solo.r++;open=ask=false;inSolo=true;drawSolo();scrollTo(0,0)}

// ---------- przyciski ----------
$('bNew').onclick=async e=>{const b=e.currentTarget;b.disabled=true;$('homeErr').textContent='';
  try{const r=await fetch('/api/rooms',{method:'POST'});if(!r.ok)throw 0;enter((await r.json()).code)}catch{$('homeErr').textContent='Nie udało się założyć pokoju. Sprawdź internet i spróbuj jeszcze raz.'}b.disabled=false};
$('sayForm').onsubmit=e=>{e.preventDefault();const w=$('word').value.trim();if(!w)return $('word').focus();$('word').blur();send({t:'say',k:R.turn.k,w})};
$('bSkip').onclick=()=>send({t:'skip',k:R.turn.k});
$('bJoin').onclick=()=>{$('codeErr').textContent='';$('code').value='';show('join');$('code').focus()};
$('bSolo').onclick=()=>{inSolo=false;drawSolo()};
$('bSoloGo').onclick=()=>{solo.r=0;soloNext()};
$('nM').onclick=()=>{solo.n--;drawSolo()};$('nP').onclick=()=>{solo.n++;drawSolo()};
$('codeForm').onsubmit=e=>{e.preventDefault();const c=parse($('code').value);if(!c){$('codeErr').textContent='Kod ma 4 znaki. Sprawdź każdy z nich.';return}$('code').blur();enter(c)};
$('nameForm').onsubmit=e=>{e.preventDefault();const name=$('nick').value.trim();if(!name)return $('nick').focus();mem.set('nick',name);$('nick').blur();send({t:'hello',key,name})};
for(const b of all('[data-home]'))b.onclick=()=>home();
for(const b of all('[data-leave]'))b.onclick=()=>{if(inSolo){inSolo=false;drawSolo();return}
  if(!b.classList.contains('sure')){b.classList.add('sure');b.textContent='Wyjść?';setTimeout(()=>{b.classList.remove('sure');b.textContent='✕'},2500);return}
  if(ws?.readyState===1)send({t:'leave'});else home('',true)};
route();
