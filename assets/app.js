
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
let current=null,view='public',opened=null;
function maskWallet(w){return w&&w.length>10?w.slice(0,6)+'••••'+w.slice(-4):'••••••••';}
function render(){
 if(!current)return;
 const r=current;
 $('rNo').textContent=r.id;$('rAction').textContent=r.action;
 $('rTime').textContent=new Date(r.created).toUTCString().slice(0,25)+' UTC';
 $('rCommit').textContent=r.commitment.slice(0,18)+'…';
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
 document.querySelectorAll('.viewtabs button').forEach(b=>b.classList.toggle('on',b.dataset.view===view));
}
function saveAll(list){localStorage.setItem('lusentinel-receipts',JSON.stringify(list));}
function loadAll(){try{return JSON.parse(localStorage.getItem('lusentinel-receipts')||'[]');}catch(e){return[];}}
function renderSaved(){
 const list=loadAll(),box=$('saved');
 if(!list.length){box.innerHTML='No saved receipts in this browser yet.';return;}
 box.innerHTML=list.map((r,i)=>r.id+' · '+r.action+' · '+new Date(r.created).toISOString().slice(0,10)+' <button data-load="'+i+'">LOAD</button>').join('<br>');
 box.querySelectorAll('button').forEach(b=>b.onclick=()=>{current=loadAll()[+b.dataset.load];opened=null;view='public';render();document.getElementById('receiptAnchor').scrollIntoView({behavior:'smooth'});});
}
async function sealReceipt(){
 const agent=$('fAgent').value.trim()||'Unnamed agent';
 const data={agent,action:$('fAction').value,amount:$('fAmount').value.trim()||'0',counterparty:$('fCounter').value.trim()||'0x0000000000000000000000000000000000000000',strategy:$('fStrategy').value.trim()||'Sealed strategy',created:Date.now()};
 const pass=$('fPass').value;
 if(pass.length<4){$('status').textContent='OWNER PASSPHRASE NEEDS 4+ CHARACTERS';$('fPass').focus();return;}
 $('status').textContent='SENTINEL PRESSING GOLD WAX…';
 document.body.classList.remove('pressing');void document.body.offsetWidth;document.body.classList.add('pressing');
 const salt=crypto.getRandomValues(new Uint8Array(16));
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const key=await keyFrom(pass,salt);
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(data)));
 const commitment=await shaHex(JSON.stringify(data)+b64(cipher));
 current={id:'LS-'+commitment.slice(0,4).toUpperCase(),action:data.action,agentPublic:agent,created:data.created,commitment,salt:b64(salt),iv:b64(iv),cipher:b64(cipher),chain:'BNB Chain'};
 opened=null;view='public';
 const list=loadAll();list.unshift(current);saveAll(list.slice(0,24));
 setTimeout(()=>{render();renderSaved();},900);
}
async function openReceipt(){
 if(!current){$('status').textContent='SEAL A RECEIPT FIRST';return;}
 const pass=$('fPass').value;
 try{
  const key=await keyFrom(pass,unb64(current.salt));
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(current.iv)},key,unb64(current.cipher));
  opened=JSON.parse(dec.decode(plain));view='owner';render();
 }catch(e){$('status').textContent='WRONG PASSPHRASE · SEAL HOLDS';}
}
function exportReceipt(){
 if(!current){$('status').textContent='SEAL A RECEIPT FIRST';return;}
 const blob=new Blob([JSON.stringify(current,null,2)],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=current.id.toLowerCase()+'-receipt.json';a.click();
 $('status').textContent='SEALED RECEIPT EXPORTED · DETAILS STAY ENCRYPTED';
}
document.addEventListener('DOMContentLoaded',()=>{
 if(!$('sealBtn'))return;
 $('sealBtn').onclick=sealReceipt;
 $('openBtn').onclick=openReceipt;
 $('exportBtn').onclick=exportReceipt;
 document.querySelectorAll('.viewtabs button').forEach(b=>b.onclick=()=>{
   if(b.dataset.view==='owner'){openReceipt();return;}
   view=b.dataset.view;render();
 });
 $('waxBtn').onclick=()=>{if(view==='owner'){view='public';opened=null;render();}else openReceipt();};
 const wrap=$('wrap'),rec=$('receipt');
 if(wrap&&rec){
  wrap.addEventListener('pointermove',e=>{const r=wrap.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;rec.style.transform='rotateY('+(x*7)+'deg) rotateX('+(-y*6)+'deg)';});
  wrap.addEventListener('pointerleave',()=>rec.style.transform='');
 }
 const list=loadAll();
 if(list.length){current=list[0];render();}
 renderSaved();
 const c=$('dust');if(!c)return;const x2=c.getContext('2d');let W,H,P=[];
 function size(){W=c.width=innerWidth;H=c.height=innerHeight;P=Array.from({length:70},()=>({x:Math.random()*W,y:Math.random()*H,r:Math.random()*1.9+.4,s:Math.random()*.35+.08,o:Math.random()*.7+.15,ph:Math.random()*6.28}));}
 size();addEventListener('resize',size);
 (function tick(t){x2.clearRect(0,0,W,H);
  for(const p of P){p.y-=p.s;p.x+=Math.sin(t/1400+p.ph)*.18;if(p.y<-4){p.y=H+4;p.x=Math.random()*W;}
  const tw=.55+.45*Math.sin(t/700+p.ph);
  x2.beginPath();x2.arc(p.x,p.y,p.r,0,6.29);x2.fillStyle='rgba(255,205,90,'+(p.o*tw)+')';x2.fill();}
  requestAnimationFrame(tick);})(0);
});

// v2 interactivity
function toast(msg){const t=document.getElementById('toast');if(!t)return;t.textContent=msg;t.classList.add('show');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('show'),2600);}
document.addEventListener('DOMContentLoaded',()=>{
 const bar=document.getElementById('progress'),nav=document.querySelector('nav');
 addEventListener('scroll',()=>{const h=document.documentElement;const p=h.scrollTop/(h.scrollHeight-h.clientHeight||1);if(bar)bar.style.width=(p*100)+'%';if(nav)nav.classList.toggle('scrolled',h.scrollTop>40);},{passive:true});
 const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);}}),{threshold:.12});
 document.querySelectorAll('.band,.form,.steps div,.ledger div,details.faq').forEach((el,i)=>{el.classList.add('reveal');el.style.transitionDelay=(i%4*70)+'ms';io.observe(el);});
 const clock=document.getElementById('utcClock');
 if(clock)setInterval(()=>{clock.textContent=new Date().toUTCString().slice(17,25)+' UTC';},1000);
 document.querySelectorAll('#amountChips button').forEach(b=>b.onclick=()=>{document.querySelectorAll('#amountChips button').forEach(x=>x.classList.remove('on'));b.classList.add('on');const f=document.getElementById('fAmount');if(f)f.value=b.dataset.amt;toast('Amount set · '+b.dataset.amt+' BNB');});
 const pass=document.getElementById('fPass'),meter=document.getElementById('passMeter'),pl=document.getElementById('passLabel');
 if(pass)pass.addEventListener('input',()=>{const v=pass.value;let sc=Math.min(100,v.length*9+(/[A-Z]/.test(v)?14:0)+(/[0-9]/.test(v)?14:0)+(/[^A-Za-z0-9]/.test(v)?18:0));if(meter)meter.style.width=sc+'%';if(pl)pl.textContent='SEAL STRENGTH · '+(sc===0?'EMPTY':sc<35?'LIGHT WAX':sc<70?'FIRM SEAL':'PRESS GRADE');});
 const act=document.getElementById('fAction'),ra=document.getElementById('rAction');
 if(act&&ra)act.addEventListener('change',()=>{ra.textContent=act.value;ra.closest('.rrow').classList.add('flash');setTimeout(()=>ra.closest('.rrow').classList.remove('flash'),600);});
 const copy=document.getElementById('copyBtn');
 if(copy)copy.onclick=async()=>{const c=document.getElementById('rCommit');try{await navigator.clipboard.writeText(current?current.commitment:(c?c.textContent:''));toast('Commitment copied');}catch(e){toast('Copy blocked by browser');}};
 document.querySelectorAll('.steps div').forEach(d=>d.onclick=()=>{const f=document.getElementById('seal');if(f)f.scrollIntoView({behavior:'smooth'});});
 const spec=document.querySelector('.specimen'),eye=document.querySelector('.eye');
 if(spec&&matchMedia('(pointer:fine)').matches){spec.addEventListener('pointermove',e=>{const r=spec.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;spec.style.transform='perspective(1000px) rotateY('+(x*3)+'deg) rotateX('+(-y*3)+'deg)';if(eye)eye.style.translate=(x*10)+'px '+(y*8)+'px';});spec.addEventListener('pointerleave',()=>{spec.style.transform='';if(eye)eye.style.translate='';});}
 const seal=document.getElementById('sealBtn');
 if(seal){const old=seal.onclick;seal.onclick=async()=>{await old();setTimeout(()=>toast('Receipt sealed in gold wax'),950);};}

 const mbar=document.createElement('div');mbar.className='mobile-bar';
 mbar.innerHTML='<a href="/#seal">Seal a receipt</a><span>Demo live<br>BNB Chain</span>';
 document.body.appendChild(mbar);
 const exhibit=document.getElementById('seal');
 if(exhibit&&matchMedia('(max-width:899px)').matches){
  new IntersectionObserver(es=>es.forEach(e=>mbar.classList.toggle('hide',e.isIntersecting)),{threshold:.08}).observe(exhibit);
 }
});
