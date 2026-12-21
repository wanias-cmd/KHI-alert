/* KHI Alert v2. The database enforces the rules (see supabase.sql); this file shows the data and calls it.
   Sections: 1 setup  2 helpers  3 data  4 map  5 screens  6 actions  7 start */

/* ---------- 1. setup ---------- */
var T = {
  flood:{e:'🌧️',n:'Flooded lane',o:'KWSC (water and sewerage)',c:'#1D7FC4'},
  gutter:{e:'🌊',n:'Gutter overflow',o:'KWSC (water and sewerage)',c:'#1D7FC4'},
  manhole:{e:'🕳️',n:'Missing manhole cover',o:'KWSC (water and sewerage)',c:'#D64545'},
  garbage:{e:'🗑️',n:'Garbage heap',o:'SSWMB (solid waste board)',c:'#2E8B57'},
  road:{e:'🚧',n:'Dug-up or broken road',o:'Town / union committee',c:'#F2A900'},
  power:{e:'⚡',n:'Power cut',o:'K-Electric',c:'#1F2933'},
  light:{e:'💡',n:'Streetlight out',o:'K-Electric / town committee',c:'#F2A900'},
  wire:{e:'⚠️',n:'Live wire',o:'K-Electric',c:'#D64545'},
  block:{e:'⛔',n:'Blocked lane',o:'Town / union committee',c:'#1F2933'}
};
var LV = [['New Neighbour',0],['Gali Guide',20],['Block Captain',75],['City Hero',200]];
var KHI = [67.0011, 24.8607];
var cfg = window.KHI_CONFIG || {};
var sb = (cfg.url && cfg.key && window.supabase) ? supabase.createClient(cfg.url, cfg.key) : null;
var me = null, A = [], sel = null, hid = null, markers = [], spotMk = null;
var P = ls('player', {pts:0,quest:0,seen:{},rep:0,light:0,water:0,block:'Your block',msgs:[]});

/* ---------- 2. helpers ---------- */
function $(i){return document.getElementById(i)}
function esc(s){var d=document.createElement('div');d.textContent=s;return d.innerHTML}
function ls(k,d){try{return JSON.parse(localStorage.getItem('khi.'+k))||d}catch(e){return d}}
function saveP(){try{localStorage.setItem('khi.player',JSON.stringify(P))}catch(e){}}
function toast(m){var t=$('toast');t.textContent=m;t.className='show';clearTimeout(toast.k);toast.k=setTimeout(function(){t.className=''},3200)}
function ago(t){var m=Math.round((Date.now()-Date.parse(t))/60000);if(m<2)return'just now';if(m<60)return m+' minutes ago';var h=Math.round(m/60);if(h<48)return h+' hours ago';return Math.round(h/24)+' days ago'}
function here(){return new Promise(function(res,rej){
  if(!navigator.geolocation)return rej(new Error('This phone cannot share its location'));
  navigator.geolocation.getCurrentPosition(function(p){res({lat:p.coords.latitude,lng:p.coords.longitude})},
    function(){rej(new Error('Please allow location access to do this'))},{enableHighAccuracy:true,timeout:12000})})}
function shrink(file){ // resize + re-encode: also strips hidden GPS data from the photo
  return new Promise(function(res,rej){var img=new Image(),u=URL.createObjectURL(file);
    img.onload=function(){var k=Math.min(1,1000/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=img.width*k;c.height=img.height*k;
      c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(function(b){b?res(b):rej(new Error('Photo failed'))},'image/jpeg',.7)};
    img.onerror=function(){rej(new Error('Could not read that photo'))};img.src=u})}
function photoUrl(p){return sb.storage.from('alert-photos').getPublicUrl(p).data.publicUrl}

/* ---------- 3. data (all from Supabase) ---------- */
async function signIn(){
  var s=(await sb.auth.getSession()).data.session;
  if(!s){var r=await sb.auth.signInAnonymously();if(r.error)throw r.error;s=r.data.session}
  me=s.user.id}
async function loadPoints(){var r=await sb.from('profiles').select('points').eq('id',me).maybeSingle();if(r.data){P.pts=r.data.points;saveP()}drawScout();drawBoard()}
var rt;function refresh(){clearTimeout(rt);rt=setTimeout(async function(){
  var r=await sb.from('alerts_live').select('*').gt('freshness',0.15).order('created_at',{ascending:false}).limit(300);
  if(r.error){toast('Could not load alerts. Check your connection.');return}
  A=r.data;draw()},150)}
async function drawWaterGuess(){var c=map.getCenter(),r=await sb.rpc('water_usual',{p_lng:c.lng,p_lat:c.lat}),d=r.data&&r.data[0];
  $('wsum').textContent=(d&&d.n>=3)?'Water here usually arrives around '+fmtMin(d.median_minutes)+' (from '+d.n+' neighbour taps in 14 days) 💧':'Not enough taps near this spot yet. Be the first to log the water!'}
function fmtMin(m){var h=Math.floor(m/60),mm=m%60;return((h%12)||12)+':'+(mm<10?'0':'')+mm+(h<12?' am':' pm')}

/* ---------- 4. map ---------- */
var map = new maplibregl.Map({
  container:'map', center:KHI, zoom:15,
  style:{version:8,sources:{osm:{type:'raster',tileSize:256,maxzoom:19,tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],attribution:'© OpenStreetMap contributors'}},layers:[{id:'osm',type:'raster',source:'osm'}]}
});
map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right');
map.addControl(new maplibregl.GeolocateControl({positionOptions:{enableHighAccuracy:true},trackUserLocation:false}),'top-right');
map.on('click',function(e){
  sel={lat:e.lngLat.lat,lng:e.lngLat.lng};
  $('spot').textContent='Spot chosen. Step 2: fill in the details and press Post alert.';$('hint').style.display='none';
  if(spotMk)spotMk.remove();var d=document.createElement('div');d.className='mk-spot';
  spotMk=new maplibregl.Marker({element:d}).setLngLat([sel.lng,sel.lat]).addTo(map)});
var wt;map.on('moveend',function(){clearTimeout(wt);wt=setTimeout(function(){if(me)drawWaterGuess()},600)});
function drawMap(){markers.forEach(function(m){m.remove()});markers=[];
  A.forEach(function(a){var el=document.createElement('button');el.type='button';el.className='mk'+(a.id===hid?' sel':'');
    el.style.background=T[a.slug].c;el.style.opacity=(.4+.6*a.freshness).toFixed(2);el.textContent=T[a.slug].e;el.setAttribute('aria-label',T[a.slug].n+', '+a.gali);
    el.onclick=function(e){e.stopPropagation();hid=a.id;drawList();drawMap();var c=$('al'+a.id);if(c)c.scrollIntoView({block:'nearest'})};
    markers.push(new maplibregl.Marker({element:el}).setLngLat([a.lng,a.lat]).addTo(map))})}

/* ---------- 5. screens ---------- */
function drawList(){var L=$('list');L.innerHTML='';
  if(!A.length)L.innerHTML='<div class="al">All quiet. Tap the map to report something.</div>';
  A.slice().sort(function(p,q){return p.freshness-q.freshness}).forEach(function(x){
    var d=document.createElement('div');d.className='al'+(x.id===hid?' on':'');d.id='al'+x.id;
    d.innerHTML='<div style="display:flex;gap:8px;align-items:center"><span style="width:12px;height:12px;border-radius:6px;background:'+T[x.slug].c+'"></span><b>'+T[x.slug].n+'</b></div>'+
      '<span style="font-size:13px">'+esc(x.gali)+' · '+x.confirms+' confirmed · '+ago(x.created_at)+'</span>'+(x.note?'<span style="font-size:14px">'+esc(x.note)+'</span>':'')+
      (x.photo_path?'<img src="'+photoUrl(x.photo_path)+'" alt="Photo of the problem" loading="lazy" style="width:100%;max-height:140px;object-fit:cover;border-radius:10px">':'')+
      '<div class="bar" title="Freshness"><div style="width:'+Math.round(x.freshness*100)+'%;background:'+T[x.slug].c+'"></div></div>'+
      '<div class="acts"><button style="background:#0F5C63" data-a="still_there">Still there</button><button style="background:#2E8B57" data-a="fixed">Fixed 🎉</button><button style="background:#D64545" data-a="flag">Flag</button></div>';
    d.querySelectorAll('button').forEach(function(b){b.onclick=function(e){e.stopPropagation();act(x,b.dataset.a)}});
    d.onclick=function(){hid=x.id;map.flyTo({center:[x.lng,x.lat],zoom:17});drawList();drawMap()};L.appendChild(d)})}
function drawScout(){var i=0;LV.forEach(function(l,j){if(P.pts>=l[1])i=j});var nx=LV[i+1];
  $('pts').textContent=LV[i][0]+' · '+P.pts+' pts';$('lvl').textContent=LV[i][0];
  if(nx){$('lvlbar').style.width=Math.round((P.pts-LV[i][1])/(nx[1]-LV[i][1])*100)+'%';$('lvlnext').textContent=(nx[1]-P.pts)+' more points to '+nx[0]}else{$('lvlbar').style.width='100%';$('lvlnext').textContent='Top level reached. City Hero!'}
  $('quest').textContent=P.quest;
  var B=[['Paani Watcher 💧',P.water>=3],['Khadda Spotter 🕳️',P.rep>=3],['Night Light Guardian 💡',P.light>=1]];
  $('badges').innerHTML=B.map(function(b){return'<span class="badge'+(b[1]?' got':'')+'">'+b[0]+'</span>'}).join('')}
function drawBoard(){var R=[['Block 3',140],['Block C',95],['Gali 4 area',60],[P.block,P.pts]].sort(function(a,b){return b[1]-a[1]}),mx=Math.max(R[0][1],1);
  $('lb').innerHTML=R.map(function(r,i){return'<div><b>'+(i+1)+'. '+esc(r[0])+'</b> <span style="font-size:13px">'+r[1]+' pts</span><div class="bar"><div style="width:'+Math.round(r[1]/mx*100)+'%;background:'+(r[0]===P.block?'#F2A900':'#1D7FC4')+'"></div></div></div>'}).join('')}
function draw(){drawMap();drawList();drawScout();drawBoard()}

/* ---------- 6. actions ---------- */
async function act(a,k){
  try{
    if(k==='flag'){var f=await sb.rpc('flag_alert',{p_alert:a.id});if(f.error)throw f.error;toast('Flagged. Three flags hide an alert.')}
    else{var p=await here(),r=await sb.rpc('cast_vote',{p_alert:a.id,p_type:k,p_lng:p.lng,p_lat:p.lat});if(r.error)throw r.error;
      if(k==='still_there'){if(!P.seen[a.id]){P.seen[a.id]=1;P.quest=Math.min(3,P.quest+1);saveP()}toast('Thanks for confirming!')}
      else toast('Noted. Two different people must say Fixed to close it 🎉')}
  }catch(e){toast(e.message||'Something went wrong')}
  loadPoints();refresh()}
$('rep').addEventListener('click',async function(){
  if(!me){toast('Still connecting. Try again in a moment');return}
  if(!sel){toast('Tap the map first to choose the spot');return}
  var g=$('gali').value.trim();if(!g){toast('Please add the gali or lane name');$('gali').focus();return}
  var btn=$('rep');btn.disabled=true;
  try{
    var path=null,f=$('photo').files[0];
    if(f){var blob=await shrink(f);path=me+'/'+Date.now()+'.jpg';var u=await sb.storage.from('alert-photos').upload(path,blob,{contentType:'image/jpeg'});if(u.error)throw u.error}
    var r=await sb.rpc('report_alert',{p_slug:$('type').value,p_lng:sel.lng,p_lat:sel.lat,p_gali:g,p_note:$('note').value.trim(),p_photo:path});
    if(r.error)throw r.error;
    P.rep++;if($('type').value==='light')P.light++;P.block=g;saveP();
    sel=null;if(spotMk){spotMk.remove();spotMk=null}$('note').value='';$('photo').value='';$('spot').textContent='Step 1: tap the map to choose the spot.';
    toast('Alert posted. Shukriya!');
  }catch(e){toast(e.message||'Could not post the alert')}
  btn.disabled=false;loadPoints();refresh()});
async function water(ev){try{var p=await here(),r=await sb.rpc('report_water',{p_event:ev,p_lng:p.lng,p_lat:p.lat});if(r.error)throw r.error;P.water++;saveP();toast('Paani logged. +1 pt');
  map.flyTo({center:[p.lng,p.lat]})}catch(e){toast(e.message||'Could not log water')}loadPoints();drawScout()}
$('wy').onclick=function(){water('started')};$('wn').onclick=function(){water('stopped')};
$('bw').onclick=function(){$('paani').scrollIntoView()};
$('br').onclick=function(){$('rf').scrollIntoView();setTimeout(function(){$('gali').focus({preventScroll:true})},500)};
$('ur').onclick=function(e){e.preventDefault();toast('Urdu version coming soon, inshallah')};

function file(){var t=$('ctype').value,a=A.filter(function(x){return x.slug===t});if(!a.length)return'No open "'+T[t].n+'" alerts to report right now.';
  var s='To: '+T[t].o+'\nSubject: '+T[t].n+', Karachi (reported via KHI Alert)\nDate: '+new Date().toLocaleDateString()+'\n\nAssalam o Alaikum,\nResidents have reported the following. Each alert was confirmed by neighbours who were physically near the spot:\n\n';
  a.forEach(function(x,i){s+=(i+1)+'. '+x.gali+(x.note?' ('+x.note+')':'')+'\n   Location: https://www.openstreetmap.org/?mlat='+x.lat.toFixed(5)+'&mlon='+x.lng.toFixed(5)+'\n   First reported: '+new Date(x.created_at).toLocaleString()+'\n   Confirmed by '+x.confirms+' resident(s). Last confirmed '+ago(x.last_confirmed_at)+'.\n'+(x.photo_path?'   Photo: '+photoUrl(x.photo_path)+'\n':'')});
  return s+'\nPlease inspect and fix at the earliest.\nComplaint no. (if any): ______\n\nShukriya,\nResidents via KHI Alert'}
$('mk').onclick=function(){$('cout').value=file();$('wa').href='https://wa.me/?text='+encodeURIComponent($('cout').value);toast('Complaint file ready')};
$('cp').onclick=function(){var o=$('cout');if(!o.value)o.value=file();o.select();try{navigator.clipboard.writeText(o.value).then(function(){toast('Copied')},function(){document.execCommand('copy');toast('Copied')})}catch(e){document.execCommand('copy');toast('Copied')}};
$('sendsalam').addEventListener('click',function(){var n=$('cn').value.trim(),m=$('cm').value.trim();if(!n||!m){toast('Please add your name and a message');return}
  P.msgs.push({n:n,e:$('ce').value.trim(),m:m,t:Date.now()});saveP();$('cn').value=$('ce').value=$('cm').value='';toast('Salam received. Shukriya!')});

/* ---------- 7. start ---------- */
var o=Object.keys(T).map(function(k){return'<option value="'+k+'">'+T[k].e+' '+T[k].n+'</option>'}).join('');$('type').innerHTML=o;$('ctype').innerHTML=o;
drawScout();drawBoard();
if(!sb){$('mode').textContent='🔴 Not connected: add your Supabase URL and key in config.js';toast('Add your Supabase keys in config.js')}
else{signIn().then(function(){
    $('mode').textContent='🟢 Live: alerts from every neighbour appear instantly';
    refresh();loadPoints();drawWaterGuess();
    sb.channel('khi-live').on('postgres_changes',{event:'*',schema:'public',table:'alerts'},refresh).subscribe();
    setInterval(refresh,60000);
  }).catch(function(e){console.error(e);$('mode').textContent='🔴 Could not sign in. In Supabase turn on Authentication > Sign In / Providers > Anonymous.'})}
