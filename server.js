const express=require('express'),crypto=require('crypto'),fs=require('fs'),path=require('path'),ExcelJS=require('exceljs');
const calc=require('./public/calc.js');
const USERS={justice:{name:'Justice',role:'admin',pass:process.env.PASS_JUSTICE},delice:{name:'Delice',role:'lecture',pass:process.env.PASS_DELICE},christian:{name:'Christian',role:'lecture',pass:process.env.PASS_CHRISTIAN}};
const SECRET=process.env.SESSION_SECRET||crypto.randomBytes(32).toString('hex');
if(process.env.RENDER&&!process.env.DATA_DIR)throw new Error('DATA_DIR manquant : ajoutez un disque persistant');
const FILE=path.join(process.env.DATA_DIR||__dirname,'data.json');
const read=()=>{try{return JSON.parse(fs.readFileSync(FILE,'utf8'))}catch(e){if(e.code==='ENOENT')return{};throw e}};
const db={init:async()=>{},all:async()=>read(),
set:async(k,v)=>{const tmp=FILE+'.tmp';fs.writeFileSync(tmp,JSON.stringify({...read(),[k]:v},null,2));fs.renameSync(tmp,FILE)},
del:async k=>{const all=read();delete all[k];const tmp=FILE+'.tmp';fs.writeFileSync(tmp,JSON.stringify(all,null,2));fs.renameSync(tmp,FILE)}};
const log=(...m)=>console.log(new Date().toISOString(),...m);
const LOG=path.join(process.env.DATA_DIR||__dirname,'logs.json');
const logs=()=>{try{return JSON.parse(fs.readFileSync(LOG,'utf8'))}catch(e){return[]}};
function journal(who,action){const l={quand:new Date().toISOString(),who:String(who).slice(0,30),action};console.log(l.quand,l.who,l.action);
try{fs.writeFileSync(LOG,JSON.stringify([...logs(),l].slice(-500)))}catch(e){console.error(e)}}
for(const u of Object.values(USERS))if(!u.pass)console.warn('Mot de passe non défini pour '+u.name);
const hmac=s=>crypto.createHmac('sha256',SECRET).update(s).digest('base64url');
const same=(a,b)=>crypto.timingSafeEqual(Buffer.from(hmac(a)),Buffer.from(hmac(b)));
function auth(req,res,next){const t=/(?:^|; )s=([^;]+)/.exec(req.headers.cookie||'');const[id,exp,sig]=t?t[1].split('.'):[];
if(!sig||!USERS[id]||+exp<Date.now()||!same(sig,hmac(id+'.'+exp)))return res.status(401).json({error:'Connectez-vous'});req.user=USERS[id];next()}
const cookie=(res,v,age)=>res.set('Set-Cookie',`s=${v}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${process.env.RENDER?'; Secure':''}`);
const app=express(),tries={};app.use(express.json({limit:'200kb'}));app.use(express.static('public'));
app.use('/api',(q,res,next)=>{const t=Date.now(),url=q.originalUrl;res.on('finish',()=>log(q.method,url,res.statusCode,(q.user?q.user.name:'-'),(Date.now()-t)+'ms'));next()});
const wrap=f=>(q,r,n)=>f(q,r).catch(n);
app.post('/api/login',(req,res)=>{const id=String(req.body.name||'').trim().toLowerCase(),u=USERS[id],t=tries[id]||{n:0,until:0};
if(t.until>Date.now())return void journal(id,'connexion bloquée')|| res.status(429).json({error:'Trop d’essais. Attendez 5 minutes.'});
if(!u||!u.pass||!same(String(req.body.password||''),u.pass)){if(u){t.n++;if(t.n>=5){t.n=0;t.until=Date.now()+3e5}tries[id]=t}journal(id,'connexion refusée');return res.status(401).json({error:'Nom ou mot de passe incorrect.'})}
delete tries[id];journal(u.name,'connexion');req.user=u;const v=id+'.'+(Date.now()+288e5);cookie(res,v+'.'+hmac(v),28800);res.json({name:u.name,role:u.role})});
app.post('/api/logout',(q,res)=>{cookie(res,'',0);res.json({})});
app.get('/api/data',auth,wrap(async(req,res)=>res.json({user:{name:req.user.name,role:req.user.role},days:await db.all()})));
app.put('/api/days/:date',auth,wrap(async(req,res)=>{if(req.user.role!=='admin')return void journal(req.user.name,'écriture refusée')||res.status(403).json({error:'Lecture seule'});
if(!/^\d{4}-\d{2}-\d{2}$/.test(req.params.date))return res.status(400).json({error:'Date invalide'});await db.set(req.params.date,req.body);log('ENREGISTRÉ',req.params.date,'par',req.user.name);journal(req.user.name,'journée '+req.params.date+' enregistrée');res.json({})}));
app.delete('/api/days/:date',auth,wrap(async(req,res)=>{if(req.user.role!=='admin')return void res.status(403).json({error:'Lecture seule'});
await db.del(req.params.date);journal(req.user.name,'journée '+req.params.date+' supprimée');res.json({})}));
app.get('/api/excel',auth,wrap(async(req,res)=>{const days=await db.all(),wb=new ExcelJS.Workbook();
const paint=c=>({type:'pattern',pattern:'solid',fgColor:{argb:'FF'+c}});
function sheet(name,cols){const ws=wb.addWorksheet(name,{views:[{state:'frozen',xSplit:1,ySplit:1}]});ws.columns=cols.map(h=>({header:h,width:19}));
const h=ws.getRow(1);h.height=34;h.eachCell(c=>{c.fill=paint('17224D');c.font={bold:true,color:{argb:'FFFFFFFF'}};c.alignment={wrapText:true,vertical:'middle'}});ws.autoFilter={from:{row:1,column:1},to:{row:1,column:cols.length}};return ws}
const b=sheet('Bilan',['Date','Mobile money FC','Caisse FC','Crédits FC','Mouchoirs FC','Accessoires FC','Dettes FC','TOTAL FC','Taux','TOTAL $']);
const d=sheet('Dettes',['Date','Client','Dette','Payé','Reste']),colors=['DDEBF7','E2F0D9','FFF2CC','FCE4D6','EDE2F6','FADBD8','FFD966','FFFFFF','C6EFCE'];
const style=(row,cs)=>row.eachCell((c,i)=>{if(cs)c.fill=paint(cs[i-2]||'F2F2F2');c.numFmt='#,##0'});
Object.keys(days).sort().forEach(k=>{const o=days[k],r=calc(o),n=b.rowCount+1;
const row=b.addRow([k,r.mob,r.cai,r.cre,r.mou,r.acc,r.det,{formula:`SUM(B${n}:G${n})`,result:r.tot},+o.taux,{formula:`IF(I${n}>0,H${n}/I${n},0)`,result:r.usd}]);style(row,colors);row.getCell(10).numFmt='#,##0.00 "$"';
(o.det||[]).forEach(x=>{const m=d.rowCount+1;style(d.addRow([k,String(x.n||''),+x.i||0,+x.p||0,{formula:`C${m}-D${m}`,result:(+x.i||0)-(+x.p||0)}]))})});
journal(req.user.name,'export Excel');res.attachment('Shop_Maajabu.xlsx');await wb.xlsx.write(res);res.end()}));
app.get('/api/logs',auth,(req,res)=>req.user.role==='admin'?res.json(logs().reverse()):res.status(403).json({error:'Réservé à l’administrateur'}));
app.use((e,q,res,n)=>{log('ERREUR',q.method,q.originalUrl,e.code||'',e.message);res.status(500).json({error:'Erreur du serveur'+(e.code?' ('+e.code+')':'')})});
(async()=>{await db.init();log('Fichier de données :',FILE);if(process.env.SEED&&!Object.keys(await db.all()).length)for(const[k,v]of Object.entries(JSON.parse(process.env.SEED)))await db.set(k,v);
app.listen(process.env.PORT||8000,()=>console.log('http://localhost:'+(process.env.PORT||8000)))})();
