
const $=id=>document.getElementById(id);
const enc=new TextEncoder(),dec=new TextDecoder();
const b64=buf=>btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer;
async function keyFrom(pass,salt){
 const base=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:120000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function shaHex(text){
 const h=await crypto.subtle.digest('SHA-256',enc.encode(text));
 return [...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
let current=null,view='public',opened=null,anomaIdentity=null,anomaRecipient=null,pendingSeal=null;
function sealMessage(agent,wallet,action,txHash,commitment){return 'Lusentinel seal\nAgent: '+agent+'\nWallet: '+String(wallet).toLowerCase()+'\nAction: '+action+'\nTx: '+String(txHash).toLowerCase()+'\nCommitment: '+String(commitment).toLowerCase();}
function validSignature(sig){return /^0x[0-9a-fA-F]{130}$/.test(String(sig||'').trim());}
function showSigProof(){
 const m=$('sigMessage'),st=$('sigStatus');if(!m||!pendingSeal)return;
 m.textContent=pendingSeal.message;
 if(st){st.textContent='SIGNATURE PROOF REQUIRED · SIGN WITH AGENT WALLET OR PASTE SIGNATURE FROM AGENT';st.classList.remove('ok');}
 const sb=$('sealBtn');if(sb)sb.textContent='Register with signature proof';
}
function clearSigProof(){
 pendingSeal=null;
 const m=$('sigMessage');if(m)m.textContent='Press Seal first. Canonical message appears here after commitment calculation.';
 const st=$('sigStatus');if(st){st.textContent='SIGNATURE PROOF · AWAITING COMMITMENT';st.classList.remove('ok');}
 const sb=$('sealBtn');if(sb)sb.textContent='Seal a receipt';
}
async function completeRegistration(){
 if(!pendingSeal)return false;
 const sig=($('fSignature')?$('fSignature').value.trim():'');
 if(!validSignature(sig)){
  $('status').textContent='SIGNATURE PROOF REQUIRED · REGISTRY NOT CALLED';
  toast('Signature proof required');showSigProof();
  const f=$('fSignature');if(f)f.focus();
  return false;
 }
 const pend=pendingSeal;
 const ok=await registerSeal(pend.rec,pend.agent,sig);
 if(ok){clearSigProof();const f=$('fSignature');if(f)f.value='';}
 return ok;
}
async function signProof(){
 if(!pendingSeal){$('status').textContent='PRESS SEAL FIRST · COMMITMENT COMES BEFORE SIGNING';toast('Press Seal first');return;}
 if(!window.ethereum||!window.ethereum.request){
  $('status').textContent='NO WALLET FOUND · PASTE SIGNATURE FROM AGENT';
  toast('No wallet found · paste signature');
  const f=$('fSignature');if(f)f.focus();
  return;
 }
 try{
  const accounts=await window.ethereum.request({method:'eth_requestAccounts'});
  const account=String((accounts&&accounts[0])||'').toLowerCase();
  if(account&&account!==pendingSeal.rec.wallet){
   $('status').textContent='SIGNER WALLET MISMATCH · SWITCH WALLET TO AGENT WALLET';
   toast('Signer wallet mismatch');return;
  }
  const hex='0x'+[...enc.encode(pendingSeal.message)].map(x=>x.toString(16).padStart(2,'0')).join('');
  const sig=await window.ethereum.request({method:'personal_sign',params:[hex,account||pendingSeal.rec.wallet]});
  if(!validSignature(sig)){$('status').textContent='WALLET RETURNED INVALID SIGNATURE';toast('Invalid signature');return;}
  $('fSignature').value=sig;
  const st=$('sigStatus');if(st){st.textContent='SIGNATURE PROOF READY · REGISTERING';st.classList.add('ok');}
  await completeRegistration();
 }catch(e){
  $('status').textContent='SIGNING REFUSED · SIGNATURE PROOF REQUIRED';
  toast('Signing refused');
 }
}
function maskWallet(w){return w&&w.length>10?w.slice(0,6)+'••••'+w.slice(-4):'••••••••';}
function render(){
 if(!current)return;
 const r=current;
 $('rNo').textContent=r.id;$('rAction').textContent=r.action;
 $('rTime').textContent=new Date(r.created).toUTCString().slice(0,25)+' UTC';
 $('rCommit').textContent=r.commitment.slice(0,18)+'…';
 const ra=$('rAnoma');if(ra)ra.textContent=(view==='owner'&&opened&&opened.payAddress)?opened.payAddress.slice(0,14)+'…'+opened.payAddress.slice(-8):(r.payFingerprint?('FP '+r.payFingerprint):'Fingerprint pending');
 if(view==='owner'&&opened){
   $('rAmount').textContent=opened.amount+' BNB';
   $('rCounter').textContent=opened.counterparty;
   $('rStrategy').textContent=opened.strategy;
   $('rAgent').textContent=opened.agent;
   $('rValid').textContent='Valid · opened by owner';
   $('rstatus').textContent='OPENED';
   $('status').textContent='OPENED BY OWNER · FULL RECEIPT VISIBLE';
   document.body.classList.add('open');
 }else if(view==='auditor'){
   $('rAmount').textContent='•••••• BNB';
   $('rCounter').textContent='0x••••••••';
   $('rStrategy').textContent='Sealed';
   $('rAgent').textContent=r.agentPublic;
   $('rValid').textContent='Valid · commitment verified';
   $('rstatus').textContent='AUDITOR';
   $('status').textContent='AUDITOR VIEW · VALIDITY SHOWN, DETAILS SEALED';
   document.body.classList.remove('open');
 }else{
   $('rAmount').textContent='•••••• BNB';
   $('rCounter').textContent='0x••••••••';
   $('rStrategy').textContent='Sealed';
   $('rAgent').textContent=r.agentPublic;
   $('rValid').textContent='Sealed proof';
   $('rstatus').textContent='SEALED';
   $('status').textContent='SEALED · PUBLIC SEES VALIDITY ONLY';
   document.body.classList.remove('open');
 }
 document.querySelectorAll('.viewtabs button').forEach(b=>{b.classList.toggle('on',b.dataset.view===view);b.setAttribute('aria-pressed',b.dataset.view===view?'true':'false');});syncButtons();
}
function syncButtons(){const has=!!current;['openBtn','exportBtn','copyBtn'].forEach(id=>{const b=$(id);if(b)b.disabled=!has;});const w=$('waxBtn');if(w)w.setAttribute('aria-label',view==='owner'?'Seal receipt again':'Open sealed receipt');}
function saveAll(list){localStorage.setItem('lusentinel-receipts',JSON.stringify(list));}
function loadAll(){try{return JSON.parse(localStorage.getItem('lusentinel-receipts')||'[]');}catch(e){return[];}}
function renderSaved(){
 const list=loadAll(),box=$('saved');
 if(!list.length){box.innerHTML='No saved receipts in this browser yet.';return;}
 const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));box.innerHTML=list.map((r,i)=>esc(r.id)+' · '+esc(r.action)+' · '+new Date(r.created).toISOString().slice(0,10)+' <button type="button" data-load="'+i+'">LOAD</button>').join('<br>');
 box.querySelectorAll('button').forEach(b=>b.onclick=()=>{current=loadAll()[+b.dataset.load];opened=null;view='public';render();document.getElementById('receiptAnchor').scrollIntoView({behavior:'smooth'});});
}
async function sealReceipt(){
 if(pendingSeal){await completeRegistration();return;}
 const agent=$('fAgent').value.trim()||'Unnamed agent';
 const wallet=($('fWallet')?$('fWallet').value.trim().toLowerCase():'');const txHash=($('fTx')?$('fTx').value.trim().toLowerCase():'');
 if(!/^0x[0-9a-f]{40}$/.test(wallet)){$('status').textContent='AGENT WALLET REQUIRED · 0X + 40 HEX';toast('Agent wallet required');$('fWallet').focus();return;}
 if(!/^0x[0-9a-f]{64}$/.test(txHash)){$('status').textContent='REAL TX HASH REQUIRED · NO TX, NO SCORE';toast('Real tx hash required');$('fTx').focus();return;}
 const data={agent,wallet,txHash,action:$('fAction').value,amount:$('fAmount').value.trim()||'0',counterparty:$('fCounter').value.trim()||'0x0000000000000000000000000000000000000000',strategy:$('fStrategy').value.trim()||'Sealed strategy',created:Date.now()};
 const pass=$('fPass').value;
 const recipRaw=($('fRecipient')?$('fRecipient').value.trim():'');
 if(recipRaw){
   const v=await window.LusentinelAnoma.validate(recipRaw);
   if(!v.valid){$('status').textContent='RECIPIENT PAY ADDRESS INVALID · SEAL REFUSED';toast('Recipient Pay Address invalid');$('fRecipient').focus();return;}
   anomaRecipient={payAddress:recipRaw,fingerprint:v.fingerprint};
 } else anomaRecipient=null;
 if(!anomaIdentity&&pass.length>=4){
   try{anomaIdentity=await window.LusentinelAnoma.identityFromPassphrase(pass);renderAnoma();}catch(e){}
 }
 data.payAddress=anomaIdentity?anomaIdentity.payAddress:null;
 data.payFingerprint=anomaIdentity?anomaIdentity.fingerprint:null;
 data.recipientPayAddress=anomaRecipient?anomaRecipient.payAddress:null;
 data.recipientFingerprint=anomaRecipient?anomaRecipient.fingerprint:null;
 const amt=parseFloat(data.amount);if(!isFinite(amt)||amt<=0){$('status').textContent='AMOUNT NEEDS A NUMBER ABOVE ZERO';toast('Amount needs a number above zero');$('fAmount').focus();return;}
 if(pass.length<4){$('status').textContent='OWNER PASSPHRASE NEEDS 4+ CHARACTERS';toast('Owner passphrase needs 4+ characters');$('fPass').focus();return;}
 const sb=$('sealBtn');if(sb)sb.disabled=true;
 $('status').textContent='SENTINEL PRESSING GOLD WAX…';
 document.body.classList.remove('pressing');void document.body.offsetWidth;document.body.classList.add('pressing');
 const salt=crypto.getRandomValues(new Uint8Array(16));
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const key=await keyFrom(pass,salt);
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(data)));
 const commitment=await shaHex(JSON.stringify(data)+b64(cipher));
 current={id:'LS-'+commitment.slice(0,4).toUpperCase(),action:data.action,wallet:data.wallet,txHash:data.txHash,agentPublic:agent,created:data.created,commitment,salt:b64(salt),iv:b64(iv),cipher:b64(cipher),chain:'BNB Chain',payFingerprint:data.payFingerprint,recipientFingerprint:data.recipientFingerprint,anomaSdk:'2.0.1'};
 opened=null;view='public';
 const list=loadAll();list.unshift(current);saveAll(list.slice(0,24));
 pendingSeal={rec:current,agent,message:sealMessage(agent,data.wallet,data.action,data.txHash,commitment)};
 const fs=$('fSignature');if(fs)fs.value='';
 showSigProof();
 setTimeout(()=>{render();renderSaved();const sb=$('sealBtn');if(sb)sb.disabled=false;showSigProof();$('status').textContent='SIGNATURE PROOF REQUIRED · RECEIPT SEALED LOCALLY, REGISTRY WAITING';const sp=$('sigPanel');if(sp)sp.scrollIntoView({behavior:'smooth',block:'center'});},900);
}
async function openReceipt(){
 if(!current){$('status').textContent='SEAL A RECEIPT FIRST';toast('Seal a receipt first');return;}
 const pass=$('fPass').value;
 try{
  const key=await keyFrom(pass,unb64(current.salt));
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(current.iv)},key,unb64(current.cipher));
  opened=JSON.parse(dec.decode(plain));view='owner';render();
 }catch(e){$('status').textContent='WRONG PASSPHRASE · SEAL HOLDS';toast('Wrong passphrase · seal holds');}
}
function exportReceipt(){
 if(!current){$('status').textContent='SEAL A RECEIPT FIRST';toast('Seal a receipt first');return;}
 const blob=new Blob([JSON.stringify(current,null,2)],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=current.id.toLowerCase()+'-receipt.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
 $('status').textContent='SEALED RECEIPT EXPORTED · DETAILS STAY ENCRYPTED';
}
function renderAnoma(){
 const a=$('anomaAddr'),s=$('anomaStatus');if(!a||!s)return;
 if(anomaIdentity){a.textContent='Pay Address · '+anomaIdentity.payAddress;s.textContent='ANOMAPAY IDENTITY READY · FP '+anomaIdentity.fingerprint+' · SETTLEMENT PENDING HELIAX CREDENTIALS';s.classList.add('ok');}
}
async function deriveAnoma(){
 const pass=$('fPass').value;
 if(pass.length<4){toast('Owner passphrase needs 4+ characters');$('fPass').focus();return;}
 const b=$('anomaBtn');if(b)b.disabled=true;
 try{anomaIdentity=await window.LusentinelAnoma.identityFromPassphrase(pass);renderAnoma();toast('AnomaPay identity derived locally');}
 catch(e){const s=$('anomaStatus');if(s)s.textContent='ANOMAPAY SDK FAILED TO DERIVE IDENTITY';}
 if(b)b.disabled=false;
}
document.addEventListener('DOMContentLoaded',()=>{
 if(!$('sealBtn'))return;
 const ab=$('anomaBtn');if(ab)ab.onclick=deriveAnoma;
 const ac=$('anomaCopy');if(ac)ac.onclick=async()=>{if(!anomaIdentity){toast('Derive identity first');return;}try{await navigator.clipboard.writeText(anomaIdentity.payAddress);toast('Pay Address copied');}catch(e){toast('Copy blocked by browser');}};
 const fr=$('fRecipient');if(fr)fr.addEventListener('input',async()=>{const s=$('anomaStatus');const v=fr.value.trim();if(!v){renderAnoma();return;}const r=await window.LusentinelAnoma.validate(v);if(s){s.textContent=r.valid?('RECIPIENT PAY ADDRESS VALID · FP '+r.fingerprint):'RECIPIENT PAY ADDRESS INVALID';s.classList.toggle('ok',r.valid);}});
 $('sealBtn').onclick=sealReceipt;
 const sgb=$('signBtn');if(sgb)sgb.onclick=signProof;
 ['fAgent','fAction','fAmount','fWallet','fTx','fCounter','fStrategy','fPass','fRecipient'].forEach(id=>{const el=$(id);if(el)el.addEventListener('input',()=>{if(pendingSeal)clearSigProof();});});
 const fa=$('fAction');if(fa)fa.addEventListener('change',()=>{if(pendingSeal)clearSigProof();});
 $('openBtn').onclick=openReceipt;
 $('exportBtn').onclick=exportReceipt;
 document.querySelectorAll('.viewtabs button').forEach(b=>b.onclick=()=>{
   if(b.dataset.view==='owner'){openReceipt();return;}
   view=b.dataset.view;render();
 });
 $('waxBtn').onclick=()=>{if(view==='owner'){view='public';opened=null;render();}else openReceipt();};
 const list=loadAll();
 if(list.length){current=list[0];render();}
 renderSaved();syncButtons();
 const c=$('dust');if(!c)return;const x2=c.getContext('2d');let W,H,P=[];
 function size(){W=c.width=innerWidth;H=c.height=innerHeight;P=Array.from({length:70},()=>({x:Math.random()*W,y:Math.random()*H,r:Math.random()*1.9+.4,s:Math.random()*.35+.08,o:Math.random()*.7+.15,ph:Math.random()*6.28}));}
 size();addEventListener('resize',size);
 (function tick(t){x2.clearRect(0,0,W,H);
  for(const p of P){p.y-=p.s;p.x+=Math.sin(t/1400+p.ph)*.18;if(p.y<-4){p.y=H+4;p.x=Math.random()*W;}
  const tw=.55+.45*Math.sin(t/700+p.ph);
  x2.beginPath();x2.arc(p.x,p.y,p.r,0,6.29);x2.fillStyle='rgba(255,205,90,'+(p.o*tw)+')';x2.fill();}
  requestAnimationFrame(tick);})(0);
});


// v8 agent registry: score, quota, public page. Public data only, details stay sealed.
const REGISTRY='https://lusentinel-registry.houseartbase.workers.dev';
function agentSlug(n){return String(n||'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,48);}
function renderTrust(d){
 const sc=$('trustScore');if(!sc||!d)return;
 sc.innerHTML=d.score+'<i>/100</i>';
 $('trustMeta').textContent=d.agent+' · '+d.scoredReceipts+' SCORED · '+d.pendingReceipts+' QUEUED · NEXT UPDATE '+String(d.nextScoreUpdate||'').slice(0,16).replace('T',' ')+' UTC';
 $('quotaBar').style.width=Math.min(100,d.receipts)+'%';
 $('quotaMeta').innerHTML='<b>'+d.freeRemaining+' / 100</b> FREE SEALS LEFT';
 $('feeMeta').textContent=d.freeRemaining>0?'FREE QUOTA ACTIVE · NO FEE DUE':'FREE QUOTA USED · FEE ≈0.000037 BNB PER SEAL · PAYMENT CONTRACT NOT LIVE · NOTHING CHARGED';
 const link=location.origin+'/agent?id='+encodeURIComponent(d.id);
 $('agentLink').textContent=link;
 const sb=$('shareBtn');if(sb){sb.disabled=false;sb.onclick=async()=>{try{await navigator.clipboard.writeText(link);toast('Agent page link copied');}catch(e){toast('Copy blocked by browser');}};}
 const av=$('agentViewBtn');if(av){av.href='/agent?id='+encodeURIComponent(d.id);}
}
async function registerSeal(rec,agent,signature){
 if(!validSignature(signature)){
  $('status').textContent='SIGNATURE PROOF REQUIRED · REGISTRY NOT CALLED';
  toast('Signature proof required');
  return false;
 }
 try{
  const r=await fetch(REGISTRY+'/seal',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({agent,action:rec.action,commitment:rec.commitment,fingerprint:rec.payFingerprint,wallet:rec.wallet,txHash:rec.txHash,signature:String(signature).trim()})});
  const d=await r.json();
  if(r.ok){renderTrust(d);toast('Tx verified on-chain · queued · score updates '+String(d.nextScoreUpdate||'').slice(0,16).replace('T',' ')+' UTC');return true;}
  if(d.score!==undefined)renderTrust(d);
  const q=$('quotaMeta');if(q)q.textContent='SEAL REFUSED · '+String(d.error||'verification failed').toUpperCase();
  toast('Verification refused · no score');
  return false;
 }catch(e){const q=$('quotaMeta');if(q)q.textContent='REGISTRY UNREACHABLE · RECEIPT STILL SEALED LOCALLY';return false;}
}
async function loadAgentPage(){
 const box=$('agentPage');if(!box)return;
 const id=new URLSearchParams(location.search).get('id')||'';
 if(!id){box.innerHTML='<p>Open an agent page from a sealed receipt on home page.</p>';return;}
 try{
  const r=await fetch(REGISTRY+'/agent/'+encodeURIComponent(id));
  const d=await r.json();
  if(!r.ok){box.innerHTML='<p>No public record found for agent id <b>'+id+'</b> yet. Seal a first receipt on home page.</p>';return;}
  const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  box.innerHTML='<div class="trust-grid"><div class="trust-score"><div class="big">'+d.score+'<i>/100</i></div><div class="cap">Trust score<br>'+esc(d.agent)+'</div></div>'
   +'<div class="quota"><div class="qhead"><span>Verified receipts</span><b>'+d.receipts+'</b></div>'
   +'<div class="qhead"><span>Scored · Queued</span><b>'+d.scoredReceipts+' · '+d.pendingReceipts+'</b></div>'
   +'<div class="qhead"><span>Next score update</span><b>'+esc(String(d.nextScoreUpdate||'').slice(0,16).replace('T',' '))+' UTC</b></div>'
   +'<div class="qhead"><span>Agent wallet</span><b>'+esc(d.wallet||'pending')+'</b></div>'
   +'<div class="qhead"><span>Free seals left</span><b>'+d.freeRemaining+' / 100</b></div>'
   +'<div class="qhead"><span>Actions proven</span><b>'+esc((d.actions||[]).join(' · '))+'</b></div>'
   +'<div class="qhead"><span>AnomaPay fingerprint</span><b>'+esc(d.fingerprint||'pending')+'</b></div>'
   +'<p>Score counts signature-proven, on-chain verified receipts only, capped at 10 points per day, and updates once daily at 00:00 UTC. Tx age window is 7 days max. Unclassified seals earn receipt points only, never variety. Amount, counterparty and strategy stay sealed.</p>'
   +'<div class="cta"><button class="primary" id="shareBtn2" type="button">Copy agent page link</button><a class="ghost" href="/#seal">Seal a receipt</a></div></div></div>'
   +'<div class="agent-entries">'+(d.entries||[]).map(e=>'<div><b>'+esc(e.id)+' · '+esc(e.action.toUpperCase())+' · '+esc(String(e.status||'').toUpperCase())+'</b><span><a href="'+esc(e.bscscan||'#')+'" target="_blank" rel="noopener">'+esc(e.txShort||e.commitment)+'</a></span><span>'+new Date(e.ts).toISOString().slice(0,10)+' · '+esc(e.fee.toUpperCase())+'</span></div>').join('')+'</div>';
  const b=$('shareBtn2');if(b)b.onclick=async()=>{try{await navigator.clipboard.writeText(location.href);toast('Agent page link copied');}catch(e){toast('Copy blocked by browser');}};
 }catch(e){box.innerHTML='<p>Registry unreachable right now. Try again shortly.</p>';}
}
document.addEventListener('DOMContentLoaded',loadAgentPage);

// v2 interactivity
function toast(msg){const t=document.getElementById('toast');if(!t)return;t.textContent=msg;t.classList.add('show');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('show'),2600);}
document.addEventListener('DOMContentLoaded',()=>{
 const bar=document.getElementById('progress'),nav=document.querySelector('nav');
 addEventListener('scroll',()=>{const h=document.documentElement;const p=h.scrollTop/(h.scrollHeight-h.clientHeight||1);if(bar)bar.style.width=(p*100)+'%';if(nav)nav.classList.toggle('scrolled',h.scrollTop>40);},{passive:true});
 const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);}}),{threshold:.12});
 document.querySelectorAll('.band,.form,.steps div,.ledger div,details.faq').forEach((el,i)=>{el.classList.add('reveal');el.style.transitionDelay=(i%4*70)+'ms';io.observe(el);});
 const clock=document.getElementById('utcClock');
 if(clock)setInterval(()=>{clock.textContent=new Date().toUTCString().slice(17,25)+' UTC';},1000);
 document.querySelectorAll('#amountChips button').forEach(b=>b.onclick=()=>{document.querySelectorAll('#amountChips button').forEach(x=>x.classList.remove('on'));b.classList.add('on');const f=document.getElementById('fAmount');if(f)f.value=b.dataset.amt;if(pendingSeal)clearSigProof();toast('Amount set · '+b.dataset.amt+' BNB');});
 const pass=document.getElementById('fPass'),meter=document.getElementById('passMeter'),pl=document.getElementById('passLabel');
 if(pass)pass.addEventListener('input',()=>{const v=pass.value;let sc=Math.min(100,v.length*9+(/[A-Z]/.test(v)?14:0)+(/[0-9]/.test(v)?14:0)+(/[^A-Za-z0-9]/.test(v)?18:0));if(meter)meter.style.width=sc+'%';if(pl)pl.textContent='SEAL STRENGTH · '+(sc===0?'EMPTY':sc<35?'LIGHT WAX':sc<70?'FIRM SEAL':'PRESS GRADE');});
 const act=document.getElementById('fAction'),ra=document.getElementById('rAction');
 if(act&&ra)act.addEventListener('change',()=>{ra.textContent=act.value;ra.closest('.rrow').classList.add('flash');setTimeout(()=>ra.closest('.rrow').classList.remove('flash'),600);});
 const copy=document.getElementById('copyBtn');
 if(copy)copy.onclick=async()=>{if(!current){toast('Seal a receipt first');return;}const c=document.getElementById('rCommit');try{await navigator.clipboard.writeText(current?current.commitment:(c?c.textContent:''));toast('Commitment copied');}catch(e){toast('Copy blocked by browser');}};
 document.querySelectorAll('.steps div').forEach(d=>d.onclick=()=>{const f=document.getElementById('seal');if(f)f.scrollIntoView({behavior:'smooth'});});
 const seal=document.getElementById('sealBtn');
 if(seal){const old=seal.onclick;seal.onclick=async()=>{await old();setTimeout(()=>toast(pendingSeal?'Signature proof required':'Receipt sealed in gold wax'),950);};}

});
document.querySelectorAll('[data-matrix]').forEach(c=>c.addEventListener('click',()=>{
 document.querySelectorAll('[data-matrix]').forEach(x=>x.classList.toggle('on',x===c));
 const v=c.dataset.matrix,tab=document.querySelector('.viewtabs button[data-view="'+v+'"]');
 if(tab)tab.click();
 const ex=document.getElementById('seal'); if(ex)ex.scrollIntoView({behavior:'smooth',block:'start'});
}));

