const $=i=>document.getElementById(i),num=n=>Math.round(n).toLocaleString('fr-FR');
const G=[['Réglages',null,[['taux','Taux (FC pour 1 $)'],['pc','Prix d’une unité de crédit'],['pm','Prix d’un mouchoir']]],
['Mobile money','mob',[['mpu','M-Pesa ($)'],['mpf','M-Pesa (FC)'],['omu','Orange Money ($)'],['omf','Orange Money (FC)'],['amu','Airtel Money ($)'],['amf','Airtel Money (FC)']]],
['Caisse','cai',[['cu','Dollars ($)'],['cf','Francs (FC)']]],['Crédits (unités)','cre',[['vod','Vodacom'],['ora','Orange'],['air','Airtel'],['afr','Africell']]],
['Mouchoirs','mou',[['mi','Stock initial'],['mr','Stock restant']]],['Accessoires (FC)','acc',[['ai','Stock initial'],['av','Montant vendu']]]];
let days={},user,d,dirty=false,shown;function popup(text,ask){return new Promise(ok=>{const p=el('dialog',{},document.body);el('p',{textContent:text},p);
const done=v=>{p.close();p.remove();ok(v)};if(ask)el('button',{textContent:'Annuler',onclick:()=>done(false)},p);
el('button',{textContent:ask?'Confirmer':'OK',onclick:()=>done(true)},p);p.oncancel=e=>{e.preventDefault();done(false)};p.showModal()})}
const admin=()=>user.role==='admin';
function el(t,p,par){const e=Object.assign(document.createElement(t),p);par.append(e);return e}
function view(id){document.querySelectorAll('.view').forEach(v=>v.hidden=v.id!==id);if(id==='charts')charts()}
async function api(url,opt={}){const r=await fetch(url,{...opt,headers:{'Content-Type':'application/json'}}),j=await r.json();if(!r.ok){if(r.status===401&&user){user=null;view('login')}throw new Error(j.error)}return j}
async function load(){const j=await api('/api/data');user=j.user;days=j.days;$('hello').textContent='Bonjour '+user.name;$('role').textContent=admin()?'Administrateur':'Lecture seule';
$('save').hidden=$('jbtn').hidden=!admin();$('date').value=Object.keys(days).sort().pop()&&!admin()?Object.keys(days).sort().pop():new Date().toLocaleDateString('en-CA');open_();history_();view('home')}
function field(par,o,k,type,ph){el('input',{type,step:'any',placeholder:ph||'',value:o[k]??'',disabled:!admin(),oninput:e=>{o[k]=e.target.value;dirty=true;totals()}},par)}
function open_(){const k=$('date').value,last=days[Object.keys(days).filter(x=>x<k).sort().pop()]||{};
d=days[k]?structuredClone(days[k]):{taux:last.taux||2300,pc:last.pc||30,pm:last.pm||500,det:[]};d.det=d.det||[];shown=k;dirty=false;prevDebts=last.det||[];
$('msg').textContent=days[k]?'Journée enregistrée.':'Nouvelle journée : tout est à zéro.';build();}
let prevDebts=[];
const ICONS={"Mobile money": "<rect x=\"6\" y=\"2\" width=\"12\" height=\"20\" rx=\"2\"/><path d=\"M11 18h2\"/>", "Caisse": "<rect x=\"2\" y=\"6\" width=\"20\" height=\"12\" rx=\"2\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>", "Crédits (unités)": "<path d=\"M4 20v-4M10 20v-8M16 20V8M22 20V4\"/>", "Mouchoirs": "<path d=\"M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8\"/>", "Accessoires (FC)": "<path d=\"M4 18v-6a8 8 0 0116 0v6M4 14h4v5H4zM16 14h4v5h-4z\"/>", "Dettes (nom, dette, payé)": "<circle cx=\"9\" cy=\"8\" r=\"4\"/><path d=\"M2 21a7 7 0 0114 0M17 5a4 4 0 010 7\"/>"};
function icon(h,t){if(ICONS[t])h.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" aria-hidden="true">'+ICONS[t]+'</svg>')}
function build(){const f=$('form');f.textContent='';
for(const[t,key,fields]of G){const s=el('section',{},f),h=el('h2',{textContent:t},s);icon(h,t);if(key)el('span',{id:'s_'+key},h);for(const[k,n]of fields)field(el('label',{textContent:n},s),d,k,'number')}
const s=el('section',{},f),h=el('h2',{textContent:'Dettes (nom, dette, payé)'},s);icon(h,'Dettes (nom, dette, payé)');el('span',{id:'s_det'},h);
d.det.forEach((x,i)=>{const r=el('div',{className:'row'},s);field(r,x,'n','text','Nom');field(r,x,'i','number','Dette');field(r,x,'p','number','Payé');if(admin())el('button',{textContent:'✕',onclick:()=>{if(confirm('Supprimer ce client ?')){d.det.splice(i,1);dirty=true;build()}}},r)});
if(admin()&&!days[shown]&&!d.det.length)el('button',{textContent:'Reprendre les clients précédents',onclick:e=>{if(!prevDebts.length)return popup('Aucun client à reprendre.');d.det=structuredClone(prevDebts);dirty=true;build()}},s);
if(admin())el('button',{textContent:'+ Ajouter un client',onclick:()=>{d.det.push({});dirty=true;build()}},s);totals()}
function count(e,to,unit){const from=e.v||0,t0=performance.now();e.v=to;cancelAnimationFrame(e.raf);
const step=t=>{const p=Math.max(0,Math.min(1,(t-t0)/600));e.textContent=(from+(to-from)*(1-(1-p)**3)).toLocaleString('fr-FR',{maximumFractionDigits:unit===' $'?2:0})+unit;if(p<1)e.raf=requestAnimationFrame(step)};step(t0)}
function line(vals){const g=$('line');if(vals.length<2){g.innerHTML='';return}const min=Math.min(0,...vals),span=Math.max(...vals)-min||1;
const p=vals.map((v,i)=>[6+i*288/(vals.length-1),112-(v-min)/span*100]),pts=p.map(q=>q.join(',')).join(' ');
g.innerHTML=`<polygon class="area" points="6,116 ${pts} 294,116"/><polyline pathLength="1" points="${pts}"/>`+p.map(q=>`<circle cx="${q[0]}" cy="${q[1]}" r="3.5"/>`).join('')}
function totals(){const r=calc(d);count($('tfc'),r.tot,' FC');count($('tusd'),r.usd,' $');for(const k of['mob','cai','cre','mou','acc','det'])$('s_'+k).textContent=num(r[k])+' FC'}
function history_(){const t=$('hist');t.textContent='';Object.keys(days).sort().reverse().forEach(k=>{const tr=el('tr',{},t),r=calc(days[k]);
el('button',{textContent:k.split('-').reverse().join('/'),onclick:()=>{if(leave()){$('date').value=k;open_();scrollTo(0,0)}}},el('td',{},tr));el('td',{textContent:num(r.tot)+' FC / '+num(r.usd)+' $'},tr);
if(admin())el('button',{textContent:'✕',ariaLabel:'Supprimer cette journée',onclick:()=>remove(k)},el('td',{},tr))})}
async function remove(k){const day=k.split('-').reverse().join('/');if(!await popup('Supprimer définitivement la journée du '+day+' ?',true))return;
try{await api('/api/days/'+k,{method:'DELETE'});delete days[k];history_();if(k===shown)open_();else totals();await popup('✅ Journée supprimée.')}catch(e){await popup('❌ Non supprimée : '+e.message)}}
function charts(){const w=$('what').value,s=$('sort').value,a=Object.keys(days).sort().map(k=>[k,calc(days[k])[w]]);
line(a.map(x=>x[1]));if(s==='new')a.reverse();if(s==='high')a.sort((x,y)=>y[1]-x[1]);if(s==='low')a.sort((x,y)=>x[1]-y[1]);
const max=Math.max(1,...a.map(x=>Math.abs(x[1]))),b=$('bars');b.textContent=a.length?'':'Aucune journée enregistrée.';
a.forEach(([k,v],n)=>{const r=el('p',{className:'bar'},b),h=el('div',{},r);el('span',{textContent:k.split('-').reverse().join('/')},h);el('b',{textContent:num(v)+(w==='usd'?' $':' FC')},h);const i=el('i',{},r);i.style.width=Math.abs(v)/max*100+'%';i.style.animationDelay=n*70+'ms'})}
const leave=()=>!dirty||confirm('Abandonner les changements non enregistrés ?');
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>view(b.dataset.go));
$('what').onchange=$('sort').onchange=charts;
$('date').onchange=()=>{if($('date').value&&leave())open_();else $('date').value=shown};
$('go').onclick=async()=>{try{await api('/api/login',{method:'POST',body:JSON.stringify({name:$('name').value,password:$('pass').value})});$('pass').value='';$('lmsg').textContent='';await load()}catch(e){$('lmsg').textContent=e.message}};
$('pass').onkeydown=e=>{if(e.key==='Enter')$('go').click()};
function popup(text,ask){$('ptext').textContent=text;$('pno').hidden=!ask;$('pyes').textContent=ask?'Confirmer':'OK';const p=$('pop');p.returnValue='';p.showModal();return new Promise(ok=>p.onclose=()=>ok(p.returnValue==='oui'))}
$('save').onclick=async()=>{const empty=G.slice(1).some(g=>g[2].some(([k])=>(d[k]??'')===''));const k=shown,copy=structuredClone(d);
if(!await popup('Enregistrer la journée du '+k.split('-').reverse().join('/')+' ?'+(empty?' Attention : des cases vides compteront pour 0.':''),true))return;
$('save').disabled=true;
try{await api('/api/days/'+k,{method:'PUT',body:JSON.stringify(copy)});days[k]=copy;dirty=false;history_();$('msg').textContent='Journée enregistrée.';await popup('✅ Journée enregistrée.')}
catch(e){await popup('❌ Non enregistrée : '+e.message)}finally{$('save').disabled=false}};
$('jbtn').onclick=async()=>{try{const l=await api('/api/logs'),t=$('logs');t.textContent='';l.forEach(x=>{const tr=el('tr',{},t);el('td',{textContent:new Date(x.quand).toLocaleString('fr-FR')},tr);el('td',{textContent:x.who+' : '+x.action},tr)});view('journal')}catch(e){popup(e.message)}};
$('xls').onclick=()=>location.href='/api/excel';
$('out').onclick=async()=>{await api('/api/logout',{method:'POST'});location.reload()};
const root=document.documentElement;root.dataset.theme=localStorage.getItem('theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
$('theme').onclick=()=>{root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';localStorage.setItem('theme',root.dataset.theme)};
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
load().catch(()=>view('login'));
