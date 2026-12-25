function calc(o){const n=k=>+o[k]||0,t=n('taux'),r={mob:(n('mpu')+n('omu')+n('amu'))*t+n('mpf')+n('omf')+n('amf'),cai:n('cu')*t+n('cf'),
cre:(n('vod')+n('ora')+n('air')+n('afr'))*n('pc'),mou:n('mr')*n('pm'),acc:n('ai')-n('av'),det:(o.det||[]).reduce((s,x)=>s+(+x.i||0)-(+x.p||0),0)};
r.tot=r.mob+r.cai+r.cre+r.mou+r.acc+r.det;r.usd=t?r.tot/t:0;return r}
if(typeof module!=='undefined')module.exports=calc;
