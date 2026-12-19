/* KHI Alert: app logic.
   1) data layer (Supabase live, or local demo mode)   2) map   3) screens   4) events */

var T = {
  gutter:{e:'🌊',n:'Gutter overflow',h:24,o:'KWSC (water and sewerage)',c:'#1D7FC4'},
  manhole:{e:'🕳️',n:'Missing manhole cover',h:96,o:'KWSC (water and sewerage)',c:'#D64545'},
  garbage:{e:'🗑️',n:'Garbage heap',h:48,o:'SSWMB (solid waste board)',c:'#2E8B57'},
  road:{e:'🚧',n:'Dug-up or broken road',h:96,o:'Town / union committee',c:'#F2A900'},
  power:{e:'⚡',n:'Power cut',h:6,o:'K-Electric',c:'#1F2933'},
  light:{e:'💡',n:'Streetlight out',h:72,o:'K-Electric / town committee',c:'#F2A900'},
  wire:{e:'⚠️',n:'Live wire',h:24,o:'K-Electric',c:'#D64545'},
  block:{e:'⛔',n:'Blocked lane',h:12,o:'Town / union committee',c:'#1F2933'}
};
var LV = [['New Neighbour',0],['Gali Guide',20],['Block Captain',60],['City Hero',150]];
var H = 3600000, KHI = [67.0011, 24.8607];
var cfg = window.KHI_CONFIG || {};
var sb = (cfg.url && cfg.key && window.supabase) ? supabase.createClient(cfg.url, cfg.key) : null;
var A = [], W = [], sel = null, hid = null, markers = [], spotMk = null;
function $(i){return document.getElementById(i)}
function now(){return Date.now()}
function esc(s){var d=document.createElement('div');d.textContent=s;return d.innerHTML}
function toast(m){var t=$('toast');t.textContent=m;t.className='show';clearTimeout(toast.k);toast.k=setTimeout(function(){t.className=''},2600)}
function ts(x){return Date.parse(x)}
function ago(t){var m=Math.round((now()-t)/60000);if(m<2)return'just now';if(m<60)return m+' minutes ago';var h=Math.round(m/60);if(h<48)return h+' hours ago';return Math.round(h/24)+' days ago'}
function dist(a,b,c,d){var r=Math.PI/180,x=(c-a)*r,y=(d-b)*r*Math.cos(a*r);return 6371000*Math.sqrt(x*x+y*y)}
function fail(e){console.error(e);toast('Could not reach the server. Try again.');return false}

/* ---------- player (always on this device) ---------- */
var P;
(function(){try{P=JSON.parse(localStorage.getItem('khi.player'))}catch(e){}
 if(!P)P={pts:0,quest:0,seen:{},rep:0,light:0,block:'Your block',dev:Math.random().toString(36).slice(2),msgs:[],recent:[]}})();
function saveP(){try{localStorage.setItem('khi.player',JSON.stringify(P))}catch(e){}}
function ls(k,d){try{return JSON.parse(localStorage.getItem('khi.'+k))||d}catch(e){return d}}
function lsSet(k,v){try{localStorage.setItem('khi.'+k,JSON.stringify(v))}catch(e){}}

/* ---------- data layer: same functions, two back ends ---------- */
function seed(){var n=now(),iso=function(h){return new Date(n-h*H).toISOString()};
 return [
  {id:'s1',type:'manhole',lat:24.8625,lng:67.0040,gali:'Lane 4',note:'Cover missing near the corner shop',created_at:iso(30),last_confirmed:iso(20),confirms:3,flags:0,fixed:false},
  {id:'s2',type:'gutter',lat:24.8590,lng:66.9985,gali:'Lane 2',note:'Overflowing since morning',created_at:iso(5),last_confirmed:iso(3),confirms:2,flags:0,fixed:false},
  {id:'s3',type:'power',lat:24.8610,lng:67.0075,gali:'Main gali',note:'Load shedding',created_at:iso(2),last_confirmed:iso(1),confirms:4,flags:0,fixed:false}]}
var db = {
  alerts: async function(){
    if(sb){var r=await sb.from('alerts').select('*').eq('fixed',false).lt('flags',3).order('created_at',{ascending:false}).limit(300);return r.error?(fail(r.error),A):r.data}
    var l=ls('alerts',null);if(!l){l=seed();lsSet('alerts',l)}return l.filter(function(a){return !a.fixed&&a.flags<3})},
  water: async function(){
    if(sb){var r=await sb.from('water_logs').select('*').order('created_at',{ascending:false}).limit(200);return r.error?(fail(r.error),W):r.data}
    return ls('water',[])},
  addAlert: async function(a){
    if(sb){var r=await sb.from('alerts').insert(a);return r.error?fail(r.error):true}
    var l=ls('alerts',seed()),n=new Date().toISOString();a.id='L'+now();a.created_at=n;a.last_confirmed=n;a.confirms=1;a.flags=0;a.fixed=false;l.push(a);lsSet('alerts',l);return true},
  change: async function(id,fn,field){ // fn: 'confirm_alert' | 'fix_alert' | 'flag_alert'
    if(sb){var r=await sb.rpc(fn,{p_id:id});return r.error?fail(r.error):true}
    var l=ls('alerts',seed());l.forEach(function(a){if(a.id!==id)return;
      if(fn==='confirm_alert'){a.confirms++;a.last_confirmed=new Date().toISOString()}
      if(fn==='fix_alert')a.fixed=true;if(fn==='flag_alert')a.flags++});lsSet('alerts',l);return true},
  addWater: async function(gali,arrived){
    if(sb){var r=await sb.from('water_logs').insert({gali:gali,arrived:arrived,device:P.dev});return r.error?fail(r.error):true}
    var l=ls('water',[]);l.unshift({gali:gali,arrived:arrived,created_at:new Date().toISOString()});lsSet('water',l);return true}
};
var rt; function refresh(){clearTimeout(rt);rt=setTimeout(async function(){A=await db.alerts();W=await db.water();draw()},150)}

/* ---------- freshness ---------- */
function health(a){return Math.max(0,1-(now()-ts(a.last_confirmed))/(T[a.type].h*H))}
function live(){return A.filter(function(a){return !a.fixed&&health(a)>0})}

/* ---------- map ---------- */
var map = new maplibregl.Map({
  container:'map', center:KHI, zoom:14.5,
  style:{version:8,sources:{osm:{type:'raster',tileSize:256,maxzoom:19,tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],attribution:'© OpenStreetMap contributors'}},layers:[{id:'osm',type:'raster',source:'osm'}]}
});
map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right');
map.addControl(new maplibregl.GeolocateControl({positionOptions:{enableHighAccuracy:true},trackUserLocation:false}),'top-right');
map.on('click',function(e){
  sel={lat:e.lngLat.lat,lng:e.lngLat.lng};
  $('spot').textContent='Spot chosen. Step 2: fill in the details and press Post alert.';$('hint').style.display='none';
  if(spotMk)spotMk.remove();var d=document.createElement('div');d.className='mk-spot';
  spotMk=new maplibregl.Marker({element:d}).setLngLat([sel.lng,sel.lat]).addTo(map)});
function drawMap(){
  markers.forEach(function(m){m.remove()});markers=[];
  live().forEach(function(a){
    var el=document.createElement('button');el.type='button';el.className='mk'+(a.id===hid?' sel':'');
    el.style.background=T[a.type].c;el.style.opacity=(.45+.55*health(a)).toFixed(2);el.textContent=T[a.type].e;
    el.setAttribute('aria-label',T[a.type].n+', '+a.gali);
    el.onclick=function(e){e.stopPropagation();hid=a.id;drawList();drawMap();var c=$('al'+a.id);if(c)c.scrollIntoView({block:'nearest'})};
    markers.push(new maplibregl.Marker({element:el}).setLngLat([a.lng,a.lat]).addTo(map))})}

/* ---------- screens ---------- */
function drawList(){var L=$('list');L.innerHTML='';var a=live().sort(function(p,q){return health(p)-health(q)});
 if(!a.length)L.innerHTML='<div class="al">All quiet. Tap the map to report something.</div>';
 a.forEach(function(x){var h=health(x),d=document.createElement('div');d.className='al'+(x.id===hid?' on':'');d.id='al'+x.id;
  d.innerHTML='<div style="display:flex;gap:8px;align-items:center"><span style="width:12px;height:12px;border-radius:6px;background:'+T[x.type].c+'"></span><b>'+T[x.type].n+'</b></div><span style="font-size:13px">'+esc(x.gali)+' · '+x.confirms+' neighbour'+(x.confirms>1?'s':'')+' confirmed · '+ago(ts(x.created_at))+'</span>'+(x.note?'<span style="font-size:14px">'+esc(x.note)+'</span>':'')+'<div class="bar" title="Freshness"><div style="width:'+Math.round(h*100)+'%;background:'+T[x.type].c+'"></div></div><div class="acts"><button style="background:#0F5C63" data-a="confirm_alert">Still there</button><button style="background:#2E8B57" data-a="fix_alert">Fixed 🎉</button><button style="background:#D64545" data-a="flag_alert">Flag</button></div>';
  d.querySelectorAll('button').forEach(function(b){b.onclick=function(e){e.stopPropagation();act(x,b.dataset.a)}});
  d.onclick=function(){hid=x.id;map.flyTo({center:[x.lng,x.lat],zoom:16.5});drawList();drawMap()};L.appendChild(d)})}
function lvl(){var i=0;LV.forEach(function(l,j){if(P.pts>=l[1])i=j});return i}
function drawScout(){var i=lvl(),nx=LV[i+1];$('pts').textContent=LV[i][0]+' · '+P.pts+' pts';$('lvl').textContent=LV[i][0];
 if(nx){$('lvlbar').style.width=Math.round((P.pts-LV[i][1])/(nx[1]-LV[i][1])*100)+'%';$('lvlnext').textContent=(nx[1]-P.pts)+' more points to '+nx[0]}else{$('lvlbar').style.width='100%';$('lvlnext').textContent='Top level reached. City Hero!'}
 $('quest').textContent=P.quest;var wc=W.filter(function(w){return w.device===P.dev}).length+(sb?0:W.length);
 var B=[['Paani Watcher 💧',wc>=3],['Khadda Spotter 🕳️',P.rep>=3],['Night Light Guardian 💡',P.light>=1]];
 $('badges').innerHTML=B.map(function(b){return'<span class="badge'+(b[1]?' got':'')+'">'+b[0]+'</span>'}).join('')}
function drawBoard(){var R=[['Block 3',140],['Block C',95],['Gali 4 area',60],[P.block,P.pts]].sort(function(a,b){return b[1]-a[1]}),mx=Math.max(R[0][1],1);
 $('lb').innerHTML=R.map(function(r,i){return'<div><b>'+(i+1)+'. '+esc(r[0])+'</b> <span style="font-size:13px">'+r[1]+' pts</span><div class="bar"><div style="width:'+Math.round(r[1]/mx*100)+'%;background:'+(r[0]===P.block?'#F2A900':'#1D7FC4')+'"></div></div></div>'}).join('')}
function drawWater(){var g=($('wg').value||'').trim().toLowerCase(),w=W.filter(function(x){return !g||x.gali.toLowerCase()===g});
 if(!w.length){$('wsum').textContent=g?'No water logs for this gali yet. Be the first!':'Type your gali, then log the water.';$('wlog').innerHTML='';return}
 var l=w[0],t=l.arrived?'Water arrived '+ago(ts(l.created_at))+' 💧':'Water stopped '+ago(ts(l.created_at)),ar=w.filter(function(z){return z.arrived});
 if(ar.length>=2){var av=Math.round(ar.reduce(function(a,z){return a+new Date(z.created_at).getHours()},0)/ar.length);t+=' · usually around '+((av%12)||12)+(av<12?' am':' pm')}
 $('wsum').textContent=t;$('wlog').innerHTML=w.slice(0,8).map(function(z){return'<li>'+(z.arrived?'💧 Water arrived':'🚫 Water stopped')+' · '+new Date(z.created_at).toLocaleString([], {weekday:'short',hour:'numeric',minute:'2-digit'})+'</li>'}).join('')}
function draw(){drawMap();drawList();drawScout();drawBoard();drawWater()}
function pts(p,msg){P.pts+=p;saveP();toast(msg+(p?' +'+p+' pts':''));drawScout();drawBoard()}

/* ---------- actions ---------- */
async function act(a,fn){
  var ok=await db.change(a.id,fn);if(!ok)return;
  if(fn==='confirm_alert'){if(!P.seen[a.id]){P.seen[a.id]=1;P.quest=Math.min(3,P.quest+1)}pts(2,'Thanks for confirming')}
  else if(fn==='fix_alert')pts(3,'Fixed! Shabash 🎉');else pts(0,'Flagged for review');
  refresh()}
$('rep').addEventListener('click',async function(){
  if(!sel){toast('Tap the map first to choose the spot');return}
  var g=$('gali').value.trim();if(!g){toast('Please add the gali or lane name');$('gali').focus();return}
  var t=$('type').value;
  if(live().some(function(a){return a.type===t&&dist(a.lat,a.lng,sel.lat,sel.lng)<30})){toast('Same alert is already here. Please confirm it instead');return}
  P.recent=(P.recent||[]).filter(function(x){return now()-x<600000});
  if(P.recent.length>=3){toast('Slow down: max 3 reports per 10 minutes');return}
  var ok=await db.addAlert({type:t,lat:sel.lat,lng:sel.lng,gali:g,note:$('note').value.trim()||null,device:P.dev});if(!ok)return;
  P.recent.push(now());P.rep++;if(t==='light')P.light++;P.block=g;
  sel=null;if(spotMk){spotMk.remove();spotMk=null}$('note').value='';$('spot').textContent='Step 1: tap the map to choose the spot.';
  pts(5,'Alert posted');refresh()});
async function water(on){var g=$('wg').value.trim();if(!g){toast('Please type your gali first');$('wg').focus();return}
  if(await db.addWater(g,on)){pts(1,'Paani logged');refresh()}}
$('wy').onclick=function(){water(true)};$('wn').onclick=function(){water(false)};
$('wg').addEventListener('input',drawWater);
$('bw').onclick=function(){$('paani').scrollIntoView()};
$('br').onclick=function(){$('rf').scrollIntoView();setTimeout(function(){$('gali').focus({preventScroll:true})},500)};
$('ur').onclick=function(e){e.preventDefault();toast('Urdu version coming soon, inshallah')};

/* complaint file */
function file(){var t=$('ctype').value,a=A.filter(function(x){return x.type===t&&!x.fixed});if(!a.length)return'No open "'+T[t].n+'" alerts to report right now.';
 var s='To: '+T[t].o+'\nSubject: '+T[t].n+', Karachi (reported via KHI Alert)\nDate: '+new Date().toLocaleDateString()+'\n\nAssalam o Alaikum,\nResidents have reported the following. Neighbours confirmed each one:\n\n';
 a.forEach(function(x,i){s+=(i+1)+'. '+x.gali+(x.note?' ('+x.note+')':'')+'\n   Location: https://www.openstreetmap.org/?mlat='+x.lat.toFixed(5)+'&mlon='+x.lng.toFixed(5)+'\n   First reported: '+new Date(x.created_at).toLocaleString()+'\n   Confirmed by '+x.confirms+' resident(s). Last confirmed '+ago(ts(x.last_confirmed))+'.\n'});
 return s+'\nPlease inspect and fix at the earliest. Photos available on request.\nComplaint no. (if any): ______\n\nShukriya,\nResidents via KHI Alert'}
$('mk').onclick=function(){$('cout').value=file();$('wa').href='https://wa.me/?text='+encodeURIComponent($('cout').value);toast('Complaint file ready')};
$('cp').onclick=function(){var o=$('cout');if(!o.value)o.value=file();o.select();try{navigator.clipboard.writeText(o.value).then(function(){toast('Copied')},function(){document.execCommand('copy');toast('Copied')})}catch(e){document.execCommand('copy');toast('Copied')}};
$('sendsalam').addEventListener('click',function(){var n=$('cn').value.trim(),m=$('cm').value.trim();if(!n||!m){toast('Please add your name and a message');return}
 P.msgs.push({n:n,e:$('ce').value.trim(),m:m,t:now()});saveP();$('cn').value=$('ce').value=$('cm').value='';toast('Salam received. Shukriya!')});

/* ---------- start ---------- */
var o=Object.keys(T).map(function(k){return'<option value="'+k+'">'+T[k].e+' '+T[k].n+'</option>'}).join('');$('type').innerHTML=o;$('ctype').innerHTML=o;
$('mode').textContent=sb?'🟢 Live: alerts from every neighbour appear instantly':'🟡 Demo mode: data stays on this device (add Supabase keys in config.js)';
$('wg').value=P.block==='Your block'?'':P.block;
refresh();
if(sb){sb.channel('khi-live').on('postgres_changes',{event:'*',schema:'public',table:'alerts'},refresh).on('postgres_changes',{event:'*',schema:'public',table:'water_logs'},refresh).subscribe()}
setInterval(function(){drawMap();drawList()},60000);
