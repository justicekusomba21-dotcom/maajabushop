const $=i=>document.getElementById(i),KEY='maajabu',fc=n=>Math.round(n).toLocaleString('fr-FR')+' FC';
const G=[['Réglages',null,[['taux','Taux (FC pour 1 $)',2300],['pc','Prix d’une unité de crédit',30],['pm','Prix d’un mouchoir',500]]],
['Mobile money','mob',[['mpu','M-Pesa ($)'],['mpf','M-Pesa (FC)'],['omu','Orange Money ($)'],['omf','Orange Money (FC)'],['amu','Airtel Money ($)'],['amf','Airtel Money (FC)']]],
['Caisse','cai',[['cu','Dollars ($)'],['cf','Francs (FC)']]],
['Crédits (unités)','cre',[['vod','Vodacom'],['ora','Orange'],['air','Airtel'],['afr','Africell']]],
['Mouchoirs','mou',[['mi','Stock initial'],['mr','Stock restant']]],
['Accessoires (FC)','acc',[['ai','Stock initial'],['av','Montant vendu']]]];
let days={},d,dirty=false;
try{days=JSON.parse(localStorage.getItem(KEY))||{}}catch(e){$('msg').textContent='Lecture des données impossible.'}
const n=(o,k)=>+o[k]||0;
function calc(o){const t=n(o,'taux'),r={mob:(n(o,'mpu')+n(o,'omu')+n(o,'amu'))*t+n(o,'mpf')+n(o,'omf')+n(o,'amf'),cai:n(o,'cu')*t+n(o,'cf'),
cre:(n(o,'vod')+n(o,'ora')+n(o,'air')+n(o,'afr'))*n(o,'pc'),mou:n(o,'mr')*n(o,'pm'),acc:n(o,'ai')-n(o,'av'),det:(o.det||[]).reduce((s,x)=>s+(+x.i||0)-(+x.p||0),0)};
r.tot=r.mob+r.cai+r.cre+r.mou+r.acc+r.det;return r}
function el(t,p,par){const e=Object.assign(document.createElement(t),p);par.append(e);return e}
function input(parent,obj,k,type,ph){return el('input',{type,placeholder:ph||'',value:obj[k]??'',step:'any',oninput:e=>{obj[k]=e.target.value;dirty=true;totals()}},parent)}
function build(){const f=$('form');f.textContent='';
for(const[t,key,fields]of G){const s=el('section',{},f),h=el('h2',{textContent:t},s);if(key)el('span',{id:'s_'+key},h);
for(const[k,name]of fields)input(el('label',{textContent:name},s),d,k,'number')}
const s=el('section',{},f),h=el('h2',{textContent:'Dettes clients'},s);el('span',{id:'s_det'},h);el('p',{textContent:'Nom, dette initiale, montant payé'},s);
d.det.forEach((x,i)=>{const r=el('div',{className:'row'},s);input(r,x,'n','text','Nom');input(r,x,'i','number','Dette');input(r,x,'p','number','Payé');
el('button',{textContent:'✕',onclick:()=>{if(confirm('Supprimer ce client ?')){d.det.splice(i,1);dirty=true;build()}}},r)});
el('button',{textContent:'Ajouter un client',onclick:()=>{d.det.push({});dirty=true;build()}},s);totals()}
function totals(){const r=calc(d);$('total').textContent=fc(r.tot);for(const k of['mob','cai','cre','mou','acc','det'])$('s_'+k).textContent=fc(r[k]);
const prev=Object.keys(days).filter(k=>k<$('date').value).sort().pop();$('delta').textContent=prev?'Écart : '+fc(r.tot-calc(days[prev]).tot):''}
function history(){const t=$('hist');t.textContent='';Object.keys(days).sort().reverse().forEach(k=>{const tr=el('tr',{},t);
el('button',{textContent:k.split('-').reverse().join('/'),onclick:()=>{if(leave()){$('date').value=k;open_();scrollTo(0,0)}}},el('td',{},tr));el('td',{textContent:fc(calc(days[k]).tot)},tr)})}
const leave=()=>!dirty||confirm('Abandonner les changements non enregistrés ?');
function open_(){const k=$('date').value,last=Object.keys(days).filter(x=>x<k).sort().pop(),base=days[k]||days[last]||{taux:2300,pc:30,pm:500};
d=JSON.parse(JSON.stringify(base));d.det=d.det||[];dirty=false;build();$('msg').textContent=days[k]?'Journée enregistrée.':'Nouvelle journée.';shown=k}
function store(){try{localStorage.setItem(KEY,JSON.stringify(days));return true}catch(e){$('msg').textContent='Échec de l’enregistrement.';return false}}
let shown;$('date').value=new Date().toLocaleDateString('en-CA');
$('date').onchange=()=>{if($('date').value&&leave())open_();else $('date').value=shown};
$('save').onclick=()=>{days[$('date').value]=JSON.parse(JSON.stringify(d));if(store()){dirty=false;history();totals();$('msg').textContent='Journée enregistrée.'}};
$('exp').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(days)],{type:'application/json'}));a.download='maajabu-sauvegarde.json';a.click()};
$('imp').onchange=async e=>{try{const x=JSON.parse(await e.target.files[0].text());if(!confirm('Importer ? Les journées de même date seront remplacées.'))return;Object.assign(days,x);if(store()){history();open_()}}catch(err){$('msg').textContent='Fichier non valide.'}e.target.value=''};
open_();history();
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
