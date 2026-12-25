const $=i=>document.getElementById(i),num=n=>Math.round(n).toLocaleString('fr-FR');
const G=[['Réglages',null,[['taux','Taux (FC pour 1 $)'],['pc','Prix d’une unité de crédit'],['pm','Prix d’un mouchoir']]],
['📱 Mobile money','mob',[['mpu','M-Pesa ($)'],['mpf','M-Pesa (FC)'],['omu','Orange Money ($)'],['omf','Orange Money (FC)'],['amu','Airtel Money ($)'],['amf','Airtel Money (FC)']]],
['💵 Caisse','cai',[['cu','Dollars ($)'],['cf','Francs (FC)']]],['📶 Crédits (unités)','cre',[['vod','Vodacom'],['ora','Orange'],['air','Airtel'],['afr','Africell']]],
['🧻 Mouchoirs','mou',[['mi','Stock initial'],['mr','Stock restant']]],['🎧 Accessoires (FC)','acc',[['ai','Stock initial'],['av','Montant vendu']]]];
let days={},user,d,dirty=false,shown;const admin=()=>user.role==='admin';
function el(t,p,par){const e=Object.assign(document.createElement(t),p);par.append(e);return e}
function view(id){document.querySelectorAll('.view').forEach(v=>v.hidden=v.id!==id);if(id==='charts')charts()}
async function api(url,opt={}){const r=await fetch(url,{...opt,headers:{'Content-Type':'application/json'}}),j=await r.json();if(!r.ok){if(r.status===401&&user){user=null;view('login')}throw new Error(j.error)}return j}
async function load(){const j=await api('/api/data');user=j.user;days=j.days;$('hello').textContent='Bonjour '+user.name;$('role').textContent=admin()?'Administrateur':'Lecture seule';
$('save').hidden=!admin();$('date').value=Object.keys(days).sort().pop()&&!admin()?Object.keys(days).sort().pop():new Date().toLocaleDateString('en-CA');open_();history_();view('home')}
function field(par,o,k,type,ph){el('input',{type,step:'any',placeholder:ph||'',value:o[k]??'',disabled:!admin(),oninput:e=>{o[k]=e.target.value;dirty=true;totals()}},par)}
function open_(){const k=$('date').value,last=days[Object.keys(days).filter(x=>x<k).sort().pop()]||{};
d=days[k]?structuredClone(days[k]):{taux:last.taux||2300,pc:last.pc||30,pm:last.pm||500,det:structuredClone(last.det||[])};d.det=d.det||[];shown=k;dirty=false;
$('msg').textContent=days[k]?'Journée enregistrée.':'Nouvelle journée : soldes vides. Clients et dettes conservés.';build()}
function build(){const f=$('form');f.textContent='';
for(const[t,key,fields]of G){const s=el('section',{},f),h=el('h2',{textContent:t},s);if(key)el('span',{id:'s_'+key},h);for(const[k,n]of fields)field(el('label',{textContent:n},s),d,k,'number')}
const s=el('section',{},f),h=el('h2',{textContent:'👥 Dettes (nom, dette, payé)'},s);el('span',{id:'s_det'},h);
d.det.forEach((x,i)=>{const r=el('div',{className:'row'},s);field(r,x,'n','text','Nom');field(r,x,'i','number','Dette');field(r,x,'p','number','Payé');if(admin())el('button',{textContent:'✕',onclick:()=>{if(confirm('Supprimer ce client ?')){d.det.splice(i,1);dirty=true;build()}}},r)});
if(admin())el('button',{textContent:'+ Ajouter un client',onclick:()=>{d.det.push({});dirty=true;build()}},s);totals()}
function totals(){const r=calc(d);$('tfc').textContent=num(r.tot)+' FC';$('tusd').textContent=r.usd.toLocaleString('fr-FR',{maximumFractionDigits:2})+' $';for(const k of['mob','cai','cre','mou','acc','det'])$('s_'+k).textContent=num(r[k])+' FC'}
function history_(){const t=$('hist');t.textContent='';Object.keys(days).sort().reverse().forEach(k=>{const tr=el('tr',{},t),r=calc(days[k]);
el('button',{textContent:k.split('-').reverse().join('/'),onclick:()=>{if(leave()){$('date').value=k;open_();scrollTo(0,0)}}},el('td',{},tr));el('td',{textContent:num(r.tot)+' FC / '+num(r.usd)+' $'},tr)})}
function charts(){const w=$('what').value,s=$('sort').value,a=Object.keys(days).sort().map(k=>[k,calc(days[k])[w]]);
if(s==='new')a.reverse();if(s==='high')a.sort((x,y)=>y[1]-x[1]);if(s==='low')a.sort((x,y)=>x[1]-y[1]);
const max=Math.max(1,...a.map(x=>Math.abs(x[1]))),b=$('bars');b.textContent=a.length?'':'Aucune journée enregistrée.';
a.forEach(([k,v])=>{const r=el('p',{className:'bar'},b),h=el('div',{},r);el('span',{textContent:k.split('-').reverse().join('/')},h);el('b',{textContent:num(v)+(w==='usd'?' $':' FC')},h);el('i',{},r).style.width=Math.abs(v)/max*100+'%'})}
const leave=()=>!dirty||confirm('Abandonner les changements non enregistrés ?');
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>view(b.dataset.go));
$('what').onchange=$('sort').onchange=charts;
$('date').onchange=()=>{if($('date').value&&leave())open_();else $('date').value=shown};
$('go').onclick=async()=>{try{await api('/api/login',{method:'POST',body:JSON.stringify({name:$('name').value,password:$('pass').value})});$('pass').value='';$('lmsg').textContent='';await load()}catch(e){$('lmsg').textContent=e.message}};
$('pass').onkeydown=e=>{if(e.key==='Enter')$('go').click()};
$('save').onclick=async()=>{const empty=G.slice(1).some(g=>g[2].some(([k])=>(d[k]??'')===''));if(empty&&!confirm('Des cases sont vides et compteront pour 0. Enregistrer ?'))return;
try{await api('/api/days/'+shown,{method:'PUT',body:JSON.stringify(d)});days[shown]=structuredClone(d);dirty=false;history_();$('msg').textContent='Journée enregistrée.'}catch(e){$('msg').textContent='Échec : '+e.message}};
$('xls').onclick=()=>location.href='/api/excel';
$('out').onclick=async()=>{await api('/api/logout',{method:'POST'});location.reload()};
const root=document.documentElement;root.dataset.theme=localStorage.getItem('theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
$('theme').onclick=()=>{root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';localStorage.setItem('theme',root.dataset.theme)};
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
load().catch(()=>view('login'));
