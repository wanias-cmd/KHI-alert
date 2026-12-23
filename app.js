/* KHI Alert v2. The database enforces the rules (see supabase.sql); this file shows the data and calls it.
   Sections: 1 setup  2 helpers  3 data  4 map  5 screens  6 actions  7 start */

/* ---------- 1. setup ---------- */
// Simple consistent inline SVG icons (24x24 viewBox, 2px stroke) for map pins and list cards.
var ICONS = {
  flood:'<path d="M7 14a4 4 0 0 1-.4-7.97A5.5 5.5 0 0 1 17 7a3.5 3.5 0 0 1 .5 6.96"/><path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3"/>',
  gutter:'<path d="M3 9c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M3 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
  manhole:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" stroke-dasharray="2 2"/>',
  garbage:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  road:'<path d="M12 4l6 15H6L12 4z"/><path d="M8.5 13h7M4 19h16"/>',
  power:'<path d="M13 2L4 14h7l-1 8 10-12h-7l0-8z"/>',
  light:'<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.7.6 1 1.3 1 2.1h5c0-.8.3-1.5 1-2.1A6 6 0 0 0 12 3z"/>',
  wire:'<path d="M12 3L2.5 20h19L12 3z"/><path d="M12 9v5M12 17h.01"/>',
  block:'<circle cx="12" cy="12" r="9"/><path d="M7 12h10"/>',
  generic:'<circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/>'
};
var ICON_KEYS = ['generic','flood','gutter','manhole','garbage','road','power','light','wire','block'];
var BUILTIN_ORDER = ['flood','gutter','manhole','garbage','road','power','light','wire','block'];
// Fixed neutral color pair for all user-added custom types (no color columns in DB).
var CUSTOM_COLOR = '#52606D', CUSTOM_ICON_COLOR = '#fff';
function iconSvg(key){
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(ICONS[key]||ICONS.generic)+'</svg>';
}
// tc = icon stroke color (dark on yellow pins for readable contrast, white on all other colors).
var T = {
  flood:{n:'Flooded lane',icon:'flood',o:'KWSC (water and sewerage)',c:'#1D7FC4',tc:'#fff',builtin:true},
  gutter:{n:'Gutter overflow',icon:'gutter',o:'KWSC (water and sewerage)',c:'#1D7FC4',tc:'#fff',builtin:true},
  manhole:{n:'Missing manhole cover',icon:'manhole',o:'KWSC (water and sewerage)',c:'#D64545',tc:'#fff',builtin:true},
  garbage:{n:'Garbage heap',icon:'garbage',o:'SSWMB (solid waste board)',c:'#2E8B57',tc:'#fff',builtin:true},
  road:{n:'Dug-up or broken road',icon:'road',o:'Town / union committee',c:'#F2A900',tc:'#1F2933',builtin:true},
  power:{n:'Power cut',icon:'power',o:'K-Electric',c:'#1F2933',tc:'#fff',builtin:true},
  light:{n:'Streetlight out',icon:'light',o:'K-Electric / town committee',c:'#F2A900',tc:'#1F2933',builtin:true},
  wire:{n:'Live wire',icon:'wire',o:'K-Electric',c:'#D64545',tc:'#fff',builtin:true},
  block:{n:'Blocked lane',icon:'block',o:'Town / union committee',c:'#1F2933',tc:'#fff',builtin:true}
};
var demoCustomCount = 0;
function typeInfo(slug){
  return T[slug] || {n:slug,icon:'generic',o:'Concerned local authority',c:CUSTOM_COLOR,tc:CUSTOM_ICON_COLOR,builtin:false};
}
// Order: built-in types first (original order), then custom types alphabetically.
function orderedTypeSlugs(){
  var builtins = BUILTIN_ORDER.filter(function(k){return !!T[k]});
  var customs = Object.keys(T).filter(function(k){return !T[k].builtin}).sort(function(a,b){
    return T[a].n.toLowerCase().localeCompare(T[b].n.toLowerCase());
  });
  return builtins.concat(customs);
}
var LV = [['New Neighbour',0],['Gali Guide',20],['Block Captain',75],['City Hero',200]];
var KHI = [67.0011, 24.8607];
var cfg = window.KHI_CONFIG || {};
var urlProblem = '';
(function(){ // clean the URL: keep only https://xxxx.supabase.co and remove spaces, quotes, extra paths
  try{ var u = new URL(String(cfg.url||'').trim().replace(/^["']|["']$/g,'')); cfg.url = u.origin;
       if(!/\.supabase\.(co|in|net)$/.test(u.hostname)) urlProblem = 'The URL in config.js ('+u.hostname+') is not a Supabase project URL. It should look like https://abcdxyz.supabase.co';
  }catch(e){ cfg.url = ''; }
  cfg.key = String(cfg.key||'').trim().replace(/^["']|["']$/g,'');
})();
var sb = (cfg.url && cfg.key && window.supabase) ? supabase.createClient(cfg.url, cfg.key) : null;
var demoMode = !sb;
var me = null, meName = '', authTab = 'login', A = [], sel = null, hid = null, markers = [], spotMk = null, boardRows = [];
var P = ls('player', {pts:0,quest:0,seen:{},rep:0,light:0,water:0,block:''});
if(P&&'msgs' in P){delete P.msgs;saveP()}
// Cached copy of get_my_stats(); database is always the source of truth.
var myStats = ls('stats', null);

// Local sample alerts used when config.js has no Supabase keys (offline demo mode).
function defaultDemoAlerts(){
  var now = Date.now(), h = 3600000;
  return [
    {id:'d1',slug:'manhole',lat:24.8625,lng:67.0040,gali:'Lane 4',note:'Cover missing near the corner shop',photo_path:null,created_at:new Date(now-5*h).toISOString(),last_confirmed_at:new Date(now-5*h).toISOString(),confirms:2,freshness:0.92,reporter_id:'seed',reporter_name:'Bilal'},
    {id:'d2',slug:'gutter',lat:24.8590,lng:66.9985,gali:'Lane 2',note:'Overflowing since morning',photo_path:null,created_at:new Date(now-3*h).toISOString(),last_confirmed_at:new Date(now-3*h).toISOString(),confirms:1,freshness:0.94,reporter_id:'seed',reporter_name:'Sana'},
    {id:'d3',slug:'power',lat:24.8610,lng:67.0075,gali:'Main gali',note:'Load shedding',photo_path:null,created_at:new Date(now-1*h).toISOString(),last_confirmed_at:new Date(now-1*h).toISOString(),confirms:3,freshness:0.84,reporter_id:null,reporter_name:null},
    {id:'d4',slug:'garbage',lat:24.8575,lng:67.0020,gali:'Block C',note:'Heap near the park gate',photo_path:null,created_at:new Date(now-20*h).toISOString(),last_confirmed_at:new Date(now-20*h).toISOString(),confirms:1,freshness:0.82,reporter_id:'seed',reporter_name:'Ahmed'},
    {id:'d5',slug:'light',lat:24.8645,lng:67.0055,gali:'Lane 7',note:'Streetlight out, very dark',photo_path:null,created_at:new Date(now-23*h).toISOString(),last_confirmed_at:new Date(now-23*h).toISOString(),confirms:1,freshness:0.91,reporter_id:null,reporter_name:null},
    {id:'d6',slug:'road',lat:24.8630,lng:66.9965,gali:'Lane 1',note:'Road dug up for pipe repair',photo_path:null,created_at:new Date(now-24*h).toISOString(),last_confirmed_at:new Date(now-24*h).toISOString(),confirms:2,freshness:0.90,reporter_id:'seed',reporter_name:'Hina'}
  ];
}
var demoAlerts = ls('demoAlerts', null) || defaultDemoAlerts();
var demoFlags = ls('demoFlags', {});
var demoFixed = ls('demoFixed', {});
function saveDemo(){try{localStorage.setItem('khi.demoAlerts',JSON.stringify(demoAlerts));localStorage.setItem('khi.demoFlags',JSON.stringify(demoFlags));localStorage.setItem('khi.demoFixed',JSON.stringify(demoFixed))}catch(e){}}

/* ---------- 2. helpers ---------- */
function $(i){return document.getElementById(i)}
// Escape HTML special chars including quotes and ampersand so values are safe inside text and attributes.
function esc(s){
  return String(s==null?'':s)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;')
    .replace(/'/g,'&#39;');
}
function ls(k,d){try{return JSON.parse(localStorage.getItem('khi.'+k))||d}catch(e){return d}}
function saveP(){try{localStorage.setItem('khi.player',JSON.stringify(P))}catch(e){}}
function toast(m){var t=$('toast');t.textContent=m;t.className='show';clearTimeout(toast.k);toast.k=setTimeout(function(){t.className=''},3200)}
function ago(t){var m=Math.round((Date.now()-Date.parse(t))/60000);if(m<2)return'just now';if(m<60)return m+(m===1?' minute ago':' minutes ago');var h=Math.round(m/60);if(h<48)return h+(h===1?' hour ago':' hours ago');var d=Math.round(h/24);return d+(d===1?' day ago':' days ago')}
function here(){return new Promise(function(res,rej){
  if(!navigator.geolocation)return rej(new Error('This phone cannot share its location'));
  navigator.geolocation.getCurrentPosition(function(p){res({lat:p.coords.latitude,lng:p.coords.longitude})},
    function(){rej(new Error('Please allow location access to do this'))},{enableHighAccuracy:true,timeout:12000})})}
function encodeJpeg(canvas, quality){
  return new Promise(function(res,rej){
    canvas.toBlob(function(b){b?res(b):rej(new Error('Photo failed'))},'image/jpeg',quality);
  });
}
function shrink(file){ // resize + re-encode as JPEG under 2 MB (also strips hidden GPS data)
  return new Promise(function(res,rej){var img=new Image(),u=URL.createObjectURL(file);
    img.onload=async function(){
      try{
        var k=Math.min(1,1000/Math.max(img.width,img.height)),c=document.createElement('canvas');
        c.width=Math.max(1,Math.round(img.width*k));c.height=Math.max(1,Math.round(img.height*k));
        c.getContext('2d').drawImage(img,0,0,c.width,c.height);
        URL.revokeObjectURL(u);
        var b=await encodeJpeg(c,0.7);
        if(b.size>2097152){b=await encodeJpeg(c,0.45)}
        if(b.size>2097152){return rej(new Error('Photo is too large (max 2 MB)'))}
        res(b);
      }catch(err){rej(err)}
    };
    img.onerror=function(){URL.revokeObjectURL(u);rej(new Error('Could not read that photo'))};img.src=u})}
function photoUrl(p){
  if(!p||!sb)return '';
  var base=cfg.url+'/storage/v1/object/public/alert-photos/';
  var url=sb.storage.from('alert-photos').getPublicUrl(p).data.publicUrl||'';
  return url.indexOf(base)===0?url:'';
}

/* ---------- 3. auth & data (Supabase, or local demo mode if no keys) ---------- */
function drawAuth(){
  var pts=$('pts'), ptsN=$('ptsName'), ptsV=$('ptsVal'), inB=$('loginBtn'), outB=$('logoutBtn'), dashB=$('dashBtn');
  if(me){
    var nm=meName||'Neighbour';
    if(ptsN)ptsN.textContent=nm;
    if(ptsV)ptsV.textContent=P.pts+' pts';
    pts.title=nm+' · '+P.pts+' pts';
    pts.setAttribute('aria-label',nm+', '+P.pts+' points');
    pts.style.background='#F2A900';pts.style.color='#1F2933';
    if(dashB){dashB.style.background='#1E7FC4';dashB.style.color='#FFFFFF'}
    if(outB){outB.style.background='#D64545';outB.style.color='#FFFFFF'}
    pts.hidden=false; outB.hidden=false; dashB.hidden=false; inB.hidden=true;
    if($('contactAs'))$('contactAs').textContent=tr('Sending as')+' '+nm;
  }else{
    pts.hidden=true; outB.hidden=true; dashB.hidden=true; inB.hidden=false;
    if($('contactAs'))$('contactAs').textContent=tr('Log in to send a message');
  }
}
function setAuthTab(tab){
  authTab=tab;
  var isUp=tab==='signup';
  $('tabLogin').classList.toggle('active',!isUp);
  $('tabSignup').classList.toggle('active',isUp);
  $('tabLogin').setAttribute('aria-selected',String(!isUp));
  $('tabSignup').setAttribute('aria-selected',String(isUp));
  $('authNameWrap').hidden=!isUp;
  $('authName').required=isUp;
  $('authTitle').textContent=isUp?'Sign up':'Log in';
  $('authSubmit').textContent=isUp?'Create account':'Log in';
  $('authPass').autocomplete=isUp?'new-password':'current-password';
  $('authMsg').textContent=''; $('authMsg').className='auth-msg';
}
function openAuth(tab, msg){
  setAuthTab(tab||'login');
  if(msg){$('authMsg').textContent=msg}
  var dlg=$('authDlg');
  if(dlg.showModal)dlg.showModal(); else dlg.setAttribute('open','');
}
function closeAuth(){
  var dlg=$('authDlg');
  if(dlg.close)dlg.close(); else dlg.removeAttribute('open');
}
// Gate write actions behind login: prompt the login modal if signed out.
function requireLogin(){
  if(me)return true;
  openAuth('login','Please log in first to do this.');
  return false;
}
async function loadProfile(user){
  if(demoMode){
    var u=ls('demoUser',null);
    if(u){me=u.id;meName=u.name}else{me=null;meName=''}
    drawAuth();drawScout();drawBoard();
    if(me)loadMyStats(true);
    return;
  }
  if(!me){meName='';P.pts=0;myStats=null;try{localStorage.removeItem('khi.stats')}catch(e){}drawAuth();drawScout();drawBoard();return}
  // If we don't have the auth user object yet, fetch it so we can read user_metadata.name as a fallback.
  var metaName=(user&&user.user_metadata&&user.user_metadata.name)||'';
  if(!metaName){
    var uRes=await sb.auth.getUser();
    if(uRes.data&&uRes.data.user&&uRes.data.user.user_metadata){
      metaName=uRes.data.user.user_metadata.name||'';
    }
  }
  var [r, bRes] = await Promise.all([
    sb.from('profiles').select('display_name,points').eq('id',me).maybeSingle(),
    sb.rpc('get_my_block')
  ]);
  if(r.error){
    console.error('Could not load profile:', r.error);
  }
  if(r.data){
    meName=r.data.display_name||metaName||'Neighbour';
    P.pts=r.data.points||0;
    if(myStats)myStats.points=P.pts;
    saveP();
  }else{
    // No profiles row yet (e.g. trigger missing or different project): show name from auth metadata.
    meName=metaName||'Neighbour';
  }
  if(!bRes.error){
    P.block=bRes.data||'';
    if($('myBlock'))$('myBlock').value=P.block;
    saveP();
  }
  drawAuth();drawScout();loadBoard();
  await loadMyStats(true);
}
// Translate helper for JS-rendered strings.
function tr(s){
  if(lang==='en')return s;
  var dict=(window.I18N&&window.I18N.X)||{};var source=dict[s]||X[s];
  return source?source[lang==='ro'?0:1]:s;
}
function buildDemoStats(){
  var myReports=demoAlerts.filter(function(x){return x.reporter_id===me});
  var repTotal=Math.max(P.rep||0,myReports.length);
  var lightTotal=Math.max(P.light||0,myReports.filter(function(x){return x.slug==='light'}).length);
  var confirms=Object.keys(P.seen||{}).length;
  var waterTaps=P.water||0;
  var fixesHelped=0;
  Object.keys(demoFixed||{}).forEach(function(id){if((demoFixed[id]||[]).indexOf(me)>=0)fixesHelped++});
  return {
    display_name:meName||'Neighbour',
    points:P.pts||0,
    member_since:new Date().toISOString(),
    reports_total:repTotal,
    reports_active:myReports.length,
    light_reports:lightTotal,
    confirmations_given:confirms,
    fixes_closed:fixesHelped,
    water_taps:waterTaps,
    weekly_quest:Math.min(3,P.quest||0),
    badges:[
      {key:'paani_watcher',label:'Paani Watcher',icon:'flood',earned:waterTaps>=3,progress:Math.min(waterTaps,3),target:3,hint:'Log 3 water taps'},
      {key:'khadda_spotter',label:'Khadda Spotter',icon:'manhole',earned:repTotal>=3,progress:Math.min(repTotal,3),target:3,hint:'Report 3 problems'},
      {key:'night_light_guardian',label:'Night Light Guardian',icon:'light',earned:lightTotal>=1,progress:Math.min(lightTotal,1),target:1,hint:'Report 1 streetlight out'}
    ]
  };
}
function renderDashboard(st){
  if(!st)return;
  var i=0;LV.forEach(function(l,j){if((st.points||0)>=l[1])i=j});
  var nx=LV[i+1];
  $('dashName').textContent=st.display_name||'Neighbour';
  var dSince=st.member_since?new Date(st.member_since).toLocaleDateString():'';
  $('dashSince').textContent=dSince?(tr('Member since')+' '+dSince):'';
  $('dashLvl').textContent=tr(LV[i][0]);
  $('dashPts').textContent=(st.points||0)+' pts';
  if(nx){
    $('dashBar').style.width=Math.round(((st.points||0)-LV[i][1])/(nx[1]-LV[i][1])*100)+'%';
    $('dashNext').textContent=(nx[1]-(st.points||0))+' '+tr('more points to')+' '+tr(nx[0]);
  }else{
    $('dashBar').style.width='100%';
    $('dashNext').textContent=tr('Top level reached. City Hero!');
  }
  var cards=[
    {icon:'manhole',color:'#D64545',tc:'#fff',val:st.reports_total||0,lbl:'Reports'},
    {icon:'generic',color:'#0F5C63',tc:'#fff',val:st.confirmations_given||0,lbl:'Confirmations'},
    {icon:'block',color:'#2E8B57',tc:'#fff',val:st.fixes_closed||0,lbl:'Fixes helped'},
    {icon:'flood',color:'#1D7FC4',tc:'#fff',val:st.water_taps||0,lbl:'Water taps'},
    {icon:'wire',color:'#F2A900',tc:'#1F2933',val:st.reports_active||0,lbl:'Active alerts'}
  ];
  var sBox=$('dashStats'); sBox.innerHTML='';
  cards.forEach(function(c){
    var el=document.createElement('div'); el.className='stat-card';
    var ic=document.createElement('span'); ic.className='al-icon'; ic.style.background=c.color; ic.style.color=c.tc; ic.innerHTML=iconSvg(c.icon);
    var wrap=document.createElement('div');
    var v=document.createElement('div'); v.className='stat-val'; v.textContent=String(c.val);
    var l=document.createElement('div'); l.className='stat-lbl'; l.textContent=tr(c.lbl);
    wrap.appendChild(v); wrap.appendChild(l); el.appendChild(ic); el.appendChild(wrap); sBox.appendChild(el);
  });
  var bBox=$('dashBadges'); bBox.innerHTML='';
  (st.badges||[]).forEach(function(b){
    var row=document.createElement('div'); row.className='dash-badge'+(b.earned?' got':'');
    var ic=document.createElement('span'); ic.className='al-icon';
    ic.style.background=b.earned?'#F2A900':'#CBD2D9';
    ic.style.color=b.earned?'#1F2933':'#52606D';
    ic.innerHTML=iconSvg(b.icon||'generic');
    var info=document.createElement('div'); info.className='dash-badge-info';
    var nm=document.createElement('b'); nm.textContent=tr(b.label);
    var hn=document.createElement('span'); hn.className='field-hint'; hn.style.marginTop='0'; hn.textContent=tr(b.hint);
    info.appendChild(nm); info.appendChild(hn);
    var pr=document.createElement('span'); pr.className='dash-badge-prog';
    pr.textContent=(b.progress||0)+' / '+(b.target||1);
    row.appendChild(ic); row.appendChild(info); row.appendChild(pr); bBox.appendChild(row);
  });
  var q=Math.min(3,st.weekly_quest||0);
  $('dashQuestText').textContent=tr('Confirm 3 alerts reported by others in the last 7 days')+': '+q+' / 3';
  $('dashQuestBar').style.width=Math.round(q/3*100)+'%';
}
async function loadMyStats(silent){
  if(!me)return;
  var dlg=$('dashDlg'), status=$('dashStatus'), body=$('dashBody');
  var pageOpen=location.hash==='#dashboard';
  if(!silent&&(dlg&&dlg.open||pageOpen)){
    status.textContent=tr('Loading your dashboard...');
    status.className='dash-status'; status.hidden=false; body.hidden=true;
  }
  if(demoMode){
    myStats=buildDemoStats();
    try{localStorage.setItem('khi.stats',JSON.stringify(myStats))}catch(e){}
    if(dlg&&dlg.open||pageOpen){status.hidden=true;body.hidden=false;renderDashboard(myStats);buildDashboardHQ()}
    drawScout();return;
  }
  try{
    var r=await sb.rpc('get_my_stats');
    if(r.error)throw r.error;
    myStats=r.data;
    if(myStats){
      meName=myStats.display_name||meName||'Neighbour';
      P.pts=myStats.points||0;
      P.quest=myStats.weekly_quest||0;
      saveP();
      try{localStorage.setItem('khi.stats',JSON.stringify(myStats))}catch(e){}
    }
    drawAuth();drawScout();drawBoard();
    if(dlg&&dlg.open||pageOpen){status.hidden=true;body.hidden=false;renderDashboard(myStats);buildDashboardHQ()}
  }catch(err){
    console.error('Could not load dashboard stats:',err);
    if(dlg&&dlg.open||pageOpen){
      status.textContent=tr('Could not load your dashboard. Please try again.');
      status.className='dash-status err'; status.hidden=false; body.hidden=true;
    }
  }
}
function openDashboard(){
  if(!requireLogin())return;
  var dlg=$('dashDlg');
  if(dlg.showModal)dlg.showModal();else dlg.setAttribute('open','');
  loadMyStats(false);
}
function closeDashboard(){
  var dlg=$('dashDlg');
  if(dlg.close)dlg.close(); else dlg.removeAttribute('open');
  if($('dashBtn')&&!$('dashBtn').hidden)$('dashBtn').focus();
}
async function loadTypes(){
  if(demoMode){fillOptions();return}
  var r=await sb.from('alert_types').select('slug,label_en,icon,agency,is_builtin');
  if(r.error){console.error('Could not load alert types:',r.error);fillOptions();return}
  (r.data||[]).forEach(function(row){
    if(T[row.slug]&&row.is_builtin){
      T[row.slug].n=row.label_en||T[row.slug].n;
      T[row.slug].icon=row.icon||T[row.slug].icon;
      T[row.slug].o=row.agency||T[row.slug].o;
      T[row.slug].builtin=true;
    }else if(!T[row.slug]){
      T[row.slug]={
        n:row.label_en||row.slug,
        icon:row.icon||'generic',
        o:row.agency||'Concerned local authority',
        c:CUSTOM_COLOR,
        tc:CUSTOM_ICON_COLOR,
        builtin:!!row.is_builtin
      };
    }
  });
  fillOptions();
  draw();
}
var rt;function refresh(){clearTimeout(rt);rt=setTimeout(async function(){
  if(demoMode){
    var cutoff=Date.now()-24*3600000;
    A=demoAlerts.filter(function(x){return x.freshness>0.15&&Date.parse(x.last_confirmed_at)>cutoff});
    draw();return;
  }
  var r=await sb.from('alerts_live').select('*').gt('freshness',0.15).order('created_at',{ascending:false}).limit(300);
  if(r.error){toast('Could not load alerts. Check your connection.');return}
  A=r.data;draw()},150)}
function setMode(kind, text){
  var el=$('mode');
  el.innerHTML='';
  var dot=document.createElement('span');
  dot.className='mode-dot '+kind;
  dot.setAttribute('aria-hidden','true');
  var span=document.createElement('span');
  span.textContent=text;
  el.appendChild(dot);
  el.appendChild(span);
}
async function drawWaterGuess(){
  if(demoMode){
    $('wsum').textContent='Demo mode: tap Paani aa gaya or Paani chala gaya to test local water logs.';
    return;
  }
  var c=map.getCenter(),r=await sb.rpc('water_usual',{p_lng:c.lng,p_lat:c.lat}),d=r.data&&r.data[0];
  $('wsum').textContent=(d&&d.n>=3)?'Water here usually arrives around '+fmtMin(d.median_minutes)+' (from '+d.n+' neighbour taps in 14 days)':'Not enough taps near this spot yet. Be the first to log the water!'}
function fmtMin(m){var h=Math.floor(m/60),mm=m%60;return((h%12)||12)+':'+(mm<10?'0':'')+mm+(h<12?' am':' pm')}

/* ---------- 4. map ---------- */
var map = new maplibregl.Map({
  container:'map', center:KHI, zoom:15,
  style:{version:8,sources:{osm:{type:'raster',tileSize:256,maxzoom:19,tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],attribution:'© OpenStreetMap contributors'}},layers:[{id:'osm',type:'raster',source:'osm'}]}
});
map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right');
map.addControl(new maplibregl.GeolocateControl({positionOptions:{enableHighAccuracy:true},trackUserLocation:false}),'top-right');
// Karachi bounding box (must match report_alert in supabase.sql / migrations/02_alert_address.sql).
function inKarachi(lat, lng){
  return typeof lat === 'number' && typeof lng === 'number' &&
         !isNaN(lat) && !isNaN(lng) &&
         lat >= 24.4 && lat <= 25.5 && lng >= 66.5 && lng <= 67.6;
}
function clearSpot(){
  sel=null;
  $('lat').value='';$('lng').value='';
  if(spotMk){spotMk.remove();spotMk=null}
}
// Place a draggable pin at [lng, lat] and fly the map there. Rejects anything outside Karachi.
function placePin(lat, lng, note){
  if(!inKarachi(lat, lng)){
    clearSpot();
    $('spot').textContent='That location is outside Karachi. Please search a Karachi road.';
    toast('That spot is outside Karachi');
    return false;
  }
  sel={lat:lat,lng:lng};
  $('lat').value=String(lat);$('lng').value=String(lng);
  $('hint').style.display='none';
  $('spot').textContent=(note||'Pin placed.')+' Drag the yellow pin to fine-tune.';
  if(spotMk)spotMk.remove();
  var d=document.createElement('div');d.className='mk-spot';
  spotMk=new maplibregl.Marker({element:d,draggable:true}).setLngLat([lng,lat]).addTo(map);
  spotMk.on('dragend',function(){
    var p=spotMk.getLngLat();
    if(!inKarachi(p.lat,p.lng)){
      clearSpot();
      $('spot').textContent='Pin moved outside Karachi. Please find a Karachi address or use your location again.';
      toast('That spot is outside Karachi. Cannot post outside Karachi.');
      return;
    }
    sel={lat:p.lat,lng:p.lng};
    $('lat').value=String(p.lat);$('lng').value=String(p.lng);
    $('spot').textContent='Pin updated. Press Post alert when ready.';
  });
  map.flyTo({center:[lng,lat],zoom:16});
  return true;
}
var wt;map.on('moveend',function(){clearTimeout(wt);wt=setTimeout(function(){drawWaterGuess()},600)});
var activePopup = null;
function buildPopupEl(a){
  var box=document.createElement('div'); box.className='mk-pop';
  var title=document.createElement('b'); title.textContent=tn(a.slug);
  var sub=document.createElement('span'); sub.textContent=a.gali;
  box.appendChild(title); box.appendChild(sub);
  if(a.reporter_name){
    var rep=document.createElement('span');
    rep.className='al-rep';
    rep.textContent='Reported by '+a.reporter_name;
    box.appendChild(rep);
  }
  return box;
}
function drawMap(){markers.forEach(function(m){m.remove()});markers=[];
  A.forEach(function(a){var info=typeInfo(a.slug);var el=document.createElement('button');el.type='button';el.className='mk'+(a.id===hid?' sel':'');
    el.style.background=info.c;el.style.color=info.tc;el.style.opacity=(.4+.6*a.freshness).toFixed(2);el.innerHTML=iconSvg(info.icon);el.setAttribute('aria-label',tn(a.slug)+', '+a.gali);
    el.onclick=function(e){
      e.stopPropagation();hid=a.id;
      if(activePopup)activePopup.remove();
      activePopup=new maplibregl.Popup({offset:18,closeButton:true}).setLngLat([a.lng,a.lat]).setDOMContent(buildPopupEl(a)).addTo(map);
      drawList();drawMap();var c=$('al'+a.id);if(c)c.scrollIntoView({block:'nearest'});
    };
    markers.push(new maplibregl.Marker({element:el}).setLngLat([a.lng,a.lat]).addTo(map))})}

/* ---------- 5. screens ---------- */
function drawList(){var L=$('list');L.innerHTML='';
  if(!A.length)L.innerHTML='<div class="al">All quiet. Find an address below to report something.</div>';
  // Sort freshest alerts first (descending) so active problems appear at the top.
  A.slice().sort(function(p,q){return q.freshness-p.freshness}).forEach(function(x){
    var info=typeInfo(x.slug);
    var d=document.createElement('div');d.className='al'+(x.id===hid?' on':'');d.id='al'+x.id;
    d.innerHTML='<div style="display:flex;gap:8px;align-items:center"><span class="al-icon" style="background:'+info.c+';color:'+info.tc+'">'+iconSvg(info.icon)+'</span><b>'+esc(tn(x.slug))+'</b></div>'+
      '<span style="font-size:13px">'+esc(x.gali)+' · '+x.confirms+' confirmed · '+ago(x.created_at)+'</span>'+(x.note?'<span style="font-size:14px">'+esc(x.note)+'</span>':'')+
      '<div class="bar" title="Freshness"><div style="width:'+Math.round(x.freshness*100)+'%;background:'+info.c+'"></div></div>'+
      '<div class="acts"><button class="alert-action alert-still" data-a="still_there">Still there</button><button class="alert-action alert-fixed" data-a="fixed">Fixed</button><button class="alert-action alert-flag" data-a="flag">Flag</button></div>';
    // Build photo <img> via DOM property (never innerHTML) after validating Supabase storage base URL.
    if(x.photo_path){
      var pUrl=photoUrl(x.photo_path);
      if(pUrl){
        var img=document.createElement('img');
        img.src=pUrl;
        img.alt='Photo of the problem';
        img.loading='lazy';
        img.style.cssText='width:100%;max-height:140px;object-fit:cover;border-radius:10px';
        d.insertBefore(img,d.querySelector('.bar'));
      }
    }
    // Show address safely using textContent (never raw innerHTML).
    if(x.address){
      var addrEl=document.createElement('span');
      addrEl.className='al-addr';
      addrEl.textContent=x.address;
      d.insertBefore(addrEl,d.querySelector('.bar'));
    }
    // Show reporter name safely using textContent. Hidden when reporter_name is null.
    if(x.reporter_name){
      var repEl=document.createElement('span');
      repEl.className='al-rep';
      repEl.textContent='Reported by '+x.reporter_name;
      d.insertBefore(repEl,d.querySelector('.bar'));
    }
    d.querySelectorAll('button').forEach(function(b){b.onclick=function(e){e.stopPropagation();act(x,b.dataset.a)}});
    d.onclick=function(){hid=x.id;map.flyTo({center:[x.lng,x.lat],zoom:17});drawList();drawMap()};L.appendChild(d)})}
function drawScout(){
  var ptsVal=(me&&myStats)?(myStats.points||0):P.pts;
  var i=0;LV.forEach(function(l,j){if(ptsVal>=l[1])i=j});var nx=LV[i+1];
  var sn=$('scoutName');
  if(sn)sn.textContent=me?(meName||'Neighbour'):tr('Log in to see your scout card');
  if(me){
    var nm=meName||'Neighbour';
    if($('ptsName'))$('ptsName').textContent=nm;
    if($('ptsVal'))$('ptsVal').textContent=ptsVal+' pts';
    $('pts').title=nm+' · '+ptsVal+' pts';
    $('pts').setAttribute('aria-label',nm+', '+ptsVal+' points');
    if($('contactAs'))$('contactAs').textContent=tr('Sending as')+' '+nm;
  }else if($('contactAs')){
    $('contactAs').textContent=tr('Log in to send a message');
  }
  $('lvl').textContent=tr(LV[i][0]);
  if(nx){$('lvlbar').style.width=Math.round((ptsVal-LV[i][1])/(nx[1]-LV[i][1])*100)+'%';$('lvlnext').textContent=(nx[1]-ptsVal)+' '+tr('more points to')+' '+tr(nx[0])}
  else{$('lvlbar').style.width='100%';$('lvlnext').textContent=tr('Top level reached. City Hero!')}
  var qVal=(me&&myStats)?(myStats.weekly_quest||0):0;
  $('quest').textContent=qVal;
  var badges=(me&&myStats&&myStats.badges)?myStats.badges:[
    {label:'Paani Watcher',earned:false},
    {label:'Khadda Spotter',earned:false},
    {label:'Night Light Guardian',earned:false}
  ];
  $('badges').innerHTML=badges.map(function(b){return'<span class="badge'+(b.earned?' got':'')+'">'+esc(tr(b.label))+'</span>'}).join('')}
var boardState = 'idle'; // 'idle' | 'loading' | 'error'
async function loadBoard(){
  if(demoMode){boardState='idle';drawBoard();return}
  boardState='loading';
  if(!boardRows.length)drawBoard();
  var r=await sb.rpc('get_block_leaderboard');
  if(r.error){
    console.error('Could not load leaderboard:',r.error);
    boardState='error';
    drawBoard();return;
  }
  boardState='idle';
  boardRows=Array.isArray(r.data)?r.data:[];
  drawBoard();
}
function drawBoard(){
  var myB=(P.block||'').trim().toLowerCase();
  var rows;
  if(demoMode){
    rows=[{block_name:'Block 3',total_points:140,member_count:3},{block_name:'Block C',total_points:95,member_count:2},{block_name:'Gali 4 area',total_points:60,member_count:2}];
    if(myB){
      var found=rows.find(function(r){return r.block_name.toLowerCase()===myB});
      if(found)found.total_points+=P.pts;
      else rows.push({block_name:P.block.trim(),total_points:P.pts,member_count:2});
    }
    rows.sort(function(a,b){return b.total_points-a.total_points});
  }else{
    if(boardState==='loading'&&!boardRows.length){
      $('lb').innerHTML='<div style="font-size:13px;color:#52606D">'+esc(tr('Loading leaderboard...'))+'</div>';
      return;
    }
    if(boardState==='error'&&!boardRows.length){
      $('lb').innerHTML='<div style="font-size:13px;color:#D64545;font-weight:700">'+esc(tr('Could not load leaderboard. Please try again.'))+'</div>';
      return;
    }
    rows=boardRows||[];
  }
  if(!rows.length){
    $('lb').innerHTML='<div style="font-size:13px;color:#52606D">'+esc(tr('No block has 2 members yet. Ask a neighbour to join your block.'))+'</div>';
    return;
  }
  var mx=Math.max(Number(rows[0].total_points)||1,1);
  $('lb').innerHTML=rows.map(function(r,i){
    var mine=myB&&r.block_name.toLowerCase()===myB;
    var pts=Number(r.total_points)||0;
    var mc=Number(r.member_count||0);
    return '<div class="lb-row"><div class="lb-head"><b class="lb-name" title="'+esc(r.block_name)+'">'+(i+1)+'. '+esc(r.block_name)+'</b><span class="lb-meta">'+pts+' pts · '+mc+' '+esc(tr(mc===1?'member':'members'))+'</span></div><div class="bar"><div style="width:'+Math.round(pts/mx*100)+'%;background:'+(mine?'#F2A900':'#1D7FC4')+'"></div></div></div>';
  }).join('');
}
function draw(){drawMap();drawList();drawScout();drawBoard();applyText()}

/* ---------- 6. actions ---------- */
async function act(a,k){
  if(!requireLogin())return;
  if(demoMode){
    if(k==='flag'){
      var fl=demoFlags[a.id]||[];
      if(fl.indexOf(me)<0)fl.push(me);
      demoFlags[a.id]=fl;
      if(fl.length>=3)demoAlerts=demoAlerts.filter(function(x){return x.id!==a.id});
      saveDemo();toast('Demo: flagged ('+fl.length+'/3 flags hide an alert).');
    }else if(k==='still_there'){
      if(a.reporter_id===me){toast(tr('You cannot confirm your own alert'));return}
      a.confirms++;a.freshness=1.0;a.last_confirmed_at=new Date().toISOString();
      if(!P.seen[a.id]){P.seen[a.id]=1;P.quest=Math.min(3,P.quest+1)}
      P.pts+=1;saveP();saveDemo();toast('Demo: thanks for confirming! +1 pt');
    }else{
      var fx=demoFixed[a.id]||[];
      if(fx.indexOf(me)<0)fx.push(me);
      demoFixed[a.id]=fx;
      if(fx.length>=2){demoAlerts=demoAlerts.filter(function(x){return x.id!==a.id});P.pts+=1;saveP()}
      saveDemo();toast('Demo: noted ('+fx.length+'/2 needed to close)');
    }
    loadProfile();refresh();return;
  }
  try{
    if(k==='flag'){var f=await sb.rpc('flag_alert',{p_alert:a.id});if(f.error)throw f.error;toast('Flagged. Three flags hide an alert.')}
    else{var p=await here(),r=await sb.rpc('cast_vote',{p_alert:a.id,p_type:k,p_lng:p.lng,p_lat:p.lat});if(r.error)throw r.error;
      if(k==='still_there'){if(!P.seen[a.id]){P.seen[a.id]=1;P.quest=Math.min(3,P.quest+1);saveP()}toast('Thanks for confirming!')}
      else toast('Noted. Two different people must say Fixed to close it.')}
  }catch(e){toast(tr(e.message||'Something went wrong'))}
  await loadProfile();refresh()}
// Geocode a road address with Nominatim (ONE request only when "Find on map" is clicked).
$('findAddr').addEventListener('click',async function(){
  var q=$('addr').value.trim();
  var list=$('addrResults');
  list.innerHTML=''; list.hidden=true;
  if(!q){toast('Please enter a road or street address');$('addr').focus();return}
  var btn=$('findAddr');
  btn.disabled=true; btn.textContent='Searching...';
  try{
    var url='https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=pk&viewbox=66.5,25.5,67.6,24.4&bounded=1&q='+encodeURIComponent(q);
    var res=await fetch(url);
    if(!res.ok)throw new Error('Address search failed');
    var data=await res.json();
    // Filter out any result outside Karachi bounds before showing it.
    var matches=(data||[]).filter(function(item){
      return inKarachi(parseFloat(item.lat), parseFloat(item.lon));
    });
    if(!matches.length){
      $('spot').textContent='No match in Karachi, try a nearby road';
      toast('No match in Karachi, try a nearby road');
      return;
    }
    matches.slice(0,5).forEach(function(item){
      var li=document.createElement('li');
      var opt=document.createElement('button');
      opt.type='button';
      opt.className='addr-opt';
      opt.setAttribute('role','option');
      opt.textContent=item.display_name;
      opt.onclick=function(){
        $('addr').value=item.display_name.slice(0,200);
        list.innerHTML=''; list.hidden=true;
        placePin(parseFloat(item.lat), parseFloat(item.lon), 'Pin placed.');
      };
      li.appendChild(opt);
      list.appendChild(li);
    });
    list.hidden=false;
    $('spot').textContent='Pick a matching address below.';
  }catch(e){
    toast('Could not search address. Check your connection or use your location.');
  }finally{
    btn.disabled=false; btn.textContent='Find on map';
  }
});
// Fallback: place the draggable pin at the user's GPS location.
$('useLoc').addEventListener('click',async function(){
  $('addrResults').innerHTML=''; $('addrResults').hidden=true;
  try{
    var p=await here();
    if(placePin(p.lat, p.lng, 'Using your location.')){
      toast('Location found. Drag the pin to fine-tune.');
    }
  }catch(e){
    toast(e.message||'Could not get your location');
  }
});
$('rep').addEventListener('click',async function(){
  if(!requireLogin())return;
  if(!sel){toast('Find an address or use your location first');return}
  if(!inKarachi(sel.lat,sel.lng)){clearSpot();toast('That spot is outside Karachi');return}
  var g=$('gali').value.trim();if(!g){toast('Please add the gali or lane name');$('gali').focus();return}
  var addr=$('addr').value.trim().slice(0,200);
  var btn=$('rep');btn.disabled=true;
  if(demoMode){
    var now=new Date().toISOString();
    demoAlerts.unshift({id:'d'+Date.now(),slug:$('type').value,lat:sel.lat,lng:sel.lng,gali:g,address:addr||null,note:$('note').value.trim(),photo_path:null,created_at:now,last_confirmed_at:now,confirms:1,freshness:1.0,reporter_id:me,reporter_name:meName||null});
    P.rep++;if($('type').value==='light')P.light++;saveP();saveDemo();
    clearSpot();$('addr').value='';$('addrResults').innerHTML='';$('addrResults').hidden=true;$('note').value='';$('photo').value='';$('spot').textContent='Find an address or use your location to place the pin.';
    toast('Demo: alert posted locally. Shukriya!');
    btn.disabled=false;loadProfile();refresh();return;
  }
  try{
    var path=null,f=$('photo').files[0];
    if(f){var blob=await shrink(f);path=me+'/'+Date.now()+'.jpg';var u=await sb.storage.from('alert-photos').upload(path,blob,{contentType:'image/jpeg'});if(u.error)throw u.error}
    var r=await sb.rpc('report_alert',{p_slug:$('type').value,p_lng:sel.lng,p_lat:sel.lat,p_gali:g,p_note:$('note').value.trim(),p_photo:path,p_address:addr});
    if(r.error)throw r.error;
    P.rep++;if($('type').value==='light')P.light++;saveP();
    clearSpot();$('addr').value='';$('addrResults').innerHTML='';$('addrResults').hidden=true;$('note').value='';$('photo').value='';$('spot').textContent='Find an address or use your location to place the pin.';
    toast('Alert posted. Shukriya!');
  }catch(e){toast(e.message||'Could not post the alert')}
  btn.disabled=false;await loadProfile();refresh()});
async function water(ev){
  if(!requireLogin())return;
  if(demoMode){P.water++;P.pts++;saveP();toast('Demo: Paani logged. +1 pt');loadProfile();return}
  try{var p=await here(),r=await sb.rpc('report_water',{p_event:ev,p_lng:p.lng,p_lat:p.lat});if(r.error)throw r.error;P.water++;saveP();toast('Paani logged. +1 pt');
    map.flyTo({center:[p.lng,p.lat]})}catch(e){toast(e.message||'Could not log water')}await loadProfile()}

// Save user's block name via set_my_block RPC (login required).
if($('saveBlock'))$('saveBlock').addEventListener('click',async function(){
  if(!requireLogin())return;
  var raw=($('myBlock')?$('myBlock').value:'').trim().replace(/\s+/g,' ');
  if(raw&&(raw.length<3||raw.length>30)){toast('Block name must be 3 to 30 characters');return}
  if(raw&&!/^[A-Za-z0-9 -]+$/.test(raw)){toast('Use only letters, numbers, spaces and hyphens');return}
  if(demoMode){
    P.block=raw;saveP();drawBoard();
    toast(raw?'Demo: block saved ('+raw+')':'Demo: block cleared');return;
  }
  var btn=$('saveBlock');btn.disabled=true;
  try{
    var r=await sb.rpc('set_my_block',{p_name:raw});
    if(r.error)throw r.error;
    P.block=r.data||'';if($('myBlock'))$('myBlock').value=P.block;saveP();
    await loadBoard();
    toast(P.block?'Block saved: '+P.block:'Block cleared');
  }catch(e){toast(e.message||'Could not save block')}
  btn.disabled=false;
});
// Login / Sign up modal & Dashboard modal events
$('pts').onclick=openDashboard;
$('dashBtn').onclick=openDashboard;
if($('dashClose'))$('dashClose').onclick=closeDashboard;
if($('dashLogout'))$('dashLogout').onclick=function(){closeDashboard();if($('logoutBtn'))$('logoutBtn').click()};
if($('dashDlg')){$('dashDlg').addEventListener('click',function(e){if(e.target===$('dashDlg'))closeDashboard()});$('dashDlg').addEventListener('cancel',function(e){e.preventDefault();closeDashboard()})}
$('loginBtn').onclick=function(){openAuth('login')};
$('authClose').onclick=closeAuth;
$('tabLogin').onclick=function(){setAuthTab('login')};
$('tabSignup').onclick=function(){setAuthTab('signup')};
$('authDlg').addEventListener('click',function(e){if(e.target===$('authDlg'))closeAuth()});
$('logoutBtn').onclick=async function(){
  if(demoMode){
    localStorage.removeItem('khi.demoUser');
    me=null;meName='';P.pts=0;saveP();drawAuth();drawScout();drawBoard();
    toast('Logged out (demo mode)');return;
  }
  await sb.auth.signOut();
  toast('Logged out');
};
$('authForm').addEventListener('submit',async function(e){
  e.preventDefault();
  var email=$('authEmail').value.trim(), pass=$('authPass').value, name=$('authName').value.trim()||'Neighbour';
  var msg=$('authMsg'), sub=$('authSubmit');
  msg.textContent=''; msg.className='auth-msg'; sub.disabled=true;
  if(demoMode){
    var u={id:'demo-'+Date.now(),name:authTab==='signup'?name:(email.split('@')[0]||'Neighbour'),email:email};
    localStorage.setItem('khi.demoUser',JSON.stringify(u));
    me=u.id;meName=u.name;
    closeAuth();drawAuth();drawScout();drawBoard();
    toast('Demo mode: signed in as '+meName);
    sub.disabled=false;return;
  }
  try{
    if(authTab==='signup'){
      // Pass display name in user metadata so handle_new_user() trigger saves it to profiles.
      var r=await sb.auth.signUp({email:email,password:pass,options:{data:{name:name}}});
      if(r.error)throw r.error;
      if(r.data.session){
        me=r.data.session.user.id;
        closeAuth();await loadProfile(r.data.session.user);toast('Welcome, '+name+'!');
      }else{
        msg.className='auth-msg ok';
        msg.textContent='Account created! Check your email to confirm, then log in.';
      }
    }else{
      var l=await sb.auth.signInWithPassword({email:email,password:pass});
      if(l.error)throw l.error;
      me=l.data.session.user.id;
      closeAuth();await loadProfile(l.data.session.user);toast('Welcome back!');
    }
  }catch(err){
    msg.textContent=err.message||'Could not complete sign in';
  }
  sub.disabled=false;
});
$('wy').onclick=function(){water('started')};$('wn').onclick=function(){water('stopped')};
if($('ur'))$('ur').onclick=function(e){e.preventDefault();lang={en:'ro',ro:'ur',ur:'en'}[lang];localStorage.setItem('khi.lang',JSON.stringify(lang));setLang()};

function file(){var t=$('ctype').value,a=A.filter(function(x){return x.slug===t});if(!a.length)return'No open "'+T[t].n+'" alerts to report right now.';
  var s='To: '+T[t].o+'\nSubject: '+T[t].n+', Karachi (reported via KHI Alert)\nDate: '+new Date().toLocaleDateString()+'\n\nAssalam o Alaikum,\nResidents have reported the following. Each alert was confirmed by neighbours who were physically near the spot:\n\n';
  a.forEach(function(x,i){s+=(i+1)+'. '+x.gali+(x.note?' ('+x.note+')':'')+'\n'+(x.address?'   Address: '+x.address+'\n':'')+'   Location: https://www.openstreetmap.org/?mlat='+x.lat.toFixed(5)+'&mlon='+x.lng.toFixed(5)+'\n   First reported: '+new Date(x.created_at).toLocaleString()+'\n   Confirmed by '+x.confirms+' resident(s). Last confirmed '+ago(x.last_confirmed_at)+'.\n'+(x.photo_path?'   Photo: '+photoUrl(x.photo_path)+'\n':'')});
  return s+'\nPlease inspect and fix at the earliest.\nComplaint no. (if any): ______\n\nShukriya,\nResidents via KHI Alert'}
function ensureComplaint(){
  var text=file();
  if(/^No open /.test(text)){toast('There are no open alerts for this problem type.');return null}
  $('cout').value=text;
  return text;
}
$('ctype').addEventListener('change',function(){$('cout').value=''});
$('mk').onclick=function(){ensureComplaint();if($('cout').value)toast('Complaint file ready')};
$('cp').onclick=async function(){var text=ensureComplaint();if(!text)return;try{await navigator.clipboard.writeText(text);toast('Copied')}catch(e){$('cout').select();document.execCommand('copy');toast('Copied')}};

function shareDialogOpen(){
  var text=ensureComplaint();if(!text)return;
  $('sharePreview').value=text;
  var dlg=$('shareDlg');if(dlg.showModal)dlg.showModal();else dlg.setAttribute('open','');
}
$('shareOpen').onclick=shareDialogOpen;
$('shareClose').onclick=function(){$('shareDlg').close()};
$('shareDlg').addEventListener('cancel',function(e){e.preventDefault();$('shareDlg').close()});
$('shareDlg').addEventListener('click',function(e){if(e.target===$('shareDlg'))$('shareDlg').close()});
function copyText(text){return navigator.clipboard?navigator.clipboard.writeText(text):Promise.reject(new Error('Clipboard unavailable'))}
function openEncoded(url){window.open(url,'_blank','noopener,noreferrer')}
$('shareDlg').addEventListener('click',async function(e){
  var b=e.target.closest('[data-share]');if(!b)return;
  var text=ensureComplaint();if(!text)return;
  var site=location.origin+location.pathname;
  var kind=b.dataset.share;
  try{
    if(kind==='copy'||kind==='shareCopy'||b.id==='shareCopy'){await copyText(text);toast('Copied')}
    else if(kind==='whatsapp')openEncoded('https://wa.me/?text='+encodeURIComponent(text));
    else if(kind==='telegram')openEncoded('https://telegram.me/share/url?url='+encodeURIComponent(site)+'&text='+encodeURIComponent(text));
    else if(kind==='x'){var s=(T[$('ctype').value].n+', Karachi - KHI Alert complaint').slice(0,180)+' '+site;if(s.length>280){await copyText(s+'\\n'+text);toast('Link text was too long; copied summary and complaint')}else openEncoded('https://twitter.com/intent/tweet?text='+encodeURIComponent(s))}
    else if(kind==='facebook'){await copyText(text);openEncoded('https://www.facebook.com/sharer/sharer.php?u='+encodeURIComponent(site));toast('Text copied. Paste it into Facebook.')}
    else if(kind==='email')openEncoded('mailto:?subject='+encodeURIComponent('KHI Alert complaint')+'&body='+encodeURIComponent(text));
    else if(kind==='instagram'){await copyText(text);toast('Text copied. Paste it into Instagram.')}
    else if(kind==='more'){if(navigator.share){await navigator.share({title:'KHI Alert complaint',text:text})}else toast('Share is not supported on this device')}
  }catch(err){toast(err.message||'Could not share')}
});
if(!navigator.share){var more=$('shareMore');if(more)more.hidden=true}
$('pr').onclick=function(){
  var text=ensureComplaint();if(!text)return;
  if(!window.jspdf||!window.jspdf.jsPDF){toast('PDF library could not load');return}
  var slug=$('ctype').value||'problem';
  var d=new Date(),date=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  var doc=new window.jspdf.jsPDF();
  doc.setFont('helvetica','normal');doc.setFontSize(11);
  if(/[^\u0000-\u007F]/.test(text))toast('Urdu or non-English text may not display in this PDF font.');
  var lines=doc.splitTextToSize(text,180),y=18;
  lines.forEach(function(line){
    if(y>280){doc.addPage();y=18}
    doc.text(line,15,y);y+=6;
  });
  doc.save((T[slug].n.replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$|-/g,'')||'complaint')+'-'+date+'.pdf');
};
function updateCmCount(){
  if($('cm')&&$('cmCount'))$('cmCount').textContent=$('cm').value.length+'/500';
}
if($('cm'))$('cm').addEventListener('input',updateCmCount);
$('contactForm').addEventListener('submit',async function(e){
  e.preventDefault();
  if(!requireLogin())return;
  var raw=$('cm').value;
  var msg=raw.replace(/\s+/g,' ').trim();
  if(/[\x00-\x1F\x7F]/.test(msg)){toast(tr('Message contains invalid characters'));return}
  if(msg.length<2||msg.length>500){toast(tr('Message must be 2 to 500 characters'));return}
  var btn=$('sendsalam');btn.disabled=true;
  if(demoMode){
    $('cm').value='';updateCmCount();
    btn.disabled=false;
    toast(tr('Message sent. Thank you.'));return;
  }
  try{
    var r=await sb.rpc('send_contact_message',{p_message:raw});
    if(r.error)throw r.error;
    $('cm').value='';updateCmCount();
    toast(tr('Message sent. Thank you.'));
  }catch(err){
    toast(tr(err.message||'Could not send message. Please try again.'));
  }
  btn.disabled=false;
});

/* ---------- 7. start ---------- */
/* ---------- language: English, Roman Urdu, Urdu ---------- */
var lang = ls('lang','en');
var TL = {flood:['Sailaabi gali','سیلاب زدہ گلی'],gutter:['Gutter ubalna','گٹر کا ابلنا'],manhole:['Manhole ka dhakkan ghaib','مین ہول کا ڈھکن غائب'],garbage:['Kachray ka dher','کچرے کا ڈھیر'],road:['Khudi ya tooti sarak','کھدی یا ٹوٹی سڑک'],power:['Bijli band','بجلی بند'],light:['Streetlight band','اسٹریٹ لائٹ بند'],wire:['Khula bijli ka taar','کھلا بجلی کا تار'],block:['Gali band','گلی بند']};
var X = { // English text on the page : [Roman Urdu, Urdu]. Add more lines here to translate more.
 'What’s happening in your gali?':['Aapki gali mein kya ho raha hai?','آپ کی گلی میں کیا ہو رہا ہے؟'],
 'Paani aaya?':['Paani aaya?','پانی آیا؟'],'+ Report a problem':['+ Masla batayein','+ مسئلہ بتائیں'],'Report a problem':['Masla batayein','مسئلہ بتائیں'],
 'What do you see?':['Aap ko kya nazar aa raha hai?','آپ کو کیا نظر آ رہا ہے؟'],'Gali / lane name':['Gali ka naam','گلی کا نام'],
 'Short note (optional)':['Chhota note (zaroori nahi)','مختصر نوٹ (اختیاری)'],'Photo (optional)':['Tasveer (zaroori nahi)','تصویر (اختیاری)'],
 'Post alert':['Alert lagayein','الرٹ لگائیں'],'Step 1: tap the map to choose the spot.':['Qadam 1: jagah chunne ke liye map par tap karein.','پہلا قدم: جگہ چننے کے لیے نقشے پر ٹیپ کریں۔'],
 'Tap the map to choose a spot':['Jagah chunne ke liye map par tap karein','جگہ چننے کے لیے نقشے پر ٹیپ کریں'],'Near you':['Aap ke qareeb','آپ کے قریب'],
 'Paani aaya?':['Paani aaya?','پانی آیا؟'],
 'Tap when water arrives or stops (uses your location). Every tap helps your neighbours know when to expect it.':['Paani aaye ya jaye to tap karein (aap ki location istemal hoti hai). Har tap parosiyon ki madad karta hai.','پانی آئے یا جائے تو ٹیپ کریں (آپ کی لوکیشن استعمال ہوتی ہے)۔ ہر ٹیپ پڑوسیوں کی مدد کرتا ہے۔'],
 'Paani aa gaya':['Paani aa gaya','پانی آ گیا'],'Paani chala gaya':['Paani chala gaya','پانی چلا گیا'],
 'Mohalla Scout':['Mohalla Scout','محلہ اسکاؤٹ'],'Block leaderboard':['Block ki ranking','بلاک رینکنگ'],
 'Complaint file':['Shikayat file','شکایت فائل'],'Create file':['File banayein','فائل بنائیں'],'Copy':['Copy karein','کاپی کریں'],
 'Share on WhatsApp':['WhatsApp par bhejein','واٹس ایپ پر بھیجیں'],'Print / Save as PDF':['Print / PDF banayein','پرنٹ / پی ڈی ایف'],'Problem':['Masla','مسئلہ'],
 'Still there':['Abhi bhi hai','ابھی بھی ہے'],'Fixed':['Theek ho gaya','ٹھیک ہو گیا'],'Flag':['Report karein','رپورٹ کریں'],
 'Name':['Naam','نام'],'Email':['Email','ای میل'],'Message':['Paigham','پیغام'],'Send salam':['Salam bhejein','سلام بھیجیں'],
 'The gali has spoken':['Gali ne bol diya','گلی بول پڑی'],'Sample voices until real neighbours join':['Asli parosiyon ke aane tak namoona aawazein','اصلی پڑوسیوں کے آنے تک نمونہ آوازیں'],
 'My dashboard':['Mera dashboard','میرا ڈیش بورڈ'],'Log in to see your scout card':['Scout card dekhne ke liye log in karein','اسکاؤٹ کارڈ دیکھنے کے لیے لاگ ان کریں'],
 'Your participation':['Aap ki shirkat','آپ کی شرکت'],'Badges':['Badges','بیجز'],'Weekly quest':['Haftawar quest','ہفتہ وار کویسٹ'],
 'Reports':['Reports','رپورٹس'],'Confirmations':['Tasdeeqain','تصدیقیں'],'Fixes helped':['Theek karne mein madad','درست کرنے میں مدد'],
 'Water taps':['Paani ke taps','پانی کے ٹیپس'],'Active alerts':['Faal alerts','فعال الرٹس'],
 'Paani Watcher':['Paani Watcher','پانی واچر'],'Khadda Spotter':['Khadda Spotter','کھڈا اسپاٹر'],'Night Light Guardian':['Night Light Guardian','نائٹ لائٹ گارڈین'],
 'Log 3 water taps':['3 baar paani log karein','3 بار پانی لاگ کریں'],'Report 3 problems':['3 maslay report karein','3 مسائل رپورٹ کریں'],
 'Report 1 streetlight out':['1 band streetlight report karein','1 بند اسٹریٹ لائٹ رپورٹ کریں'],
 'Confirm 3 alerts reported by others in the last 7 days':['Pichle 7 din mein doosron ke 3 alerts ki tasdeeq karein','پچھلے 7 دن میں دوسروں کے 3 الرٹس کی تصدیق کریں'],
 'Member since':['Shamil honay ki tareekh','شامل ہونے کی تاریخ'],'more points to':['mazeed points chahiye','مزید پوائنٹس درکار ہیں'],
 'Top level reached. City Hero!':['Aala darja hasil. City Hero!','اعلیٰ درجہ حاصل۔ سٹی ہیرو!'],
 'New Neighbour':['Naya Parosi','نیا پڑوسی'],'Gali Guide':['Gali Guide','گلی گائیڈ'],'Block Captain':['Block Captain','بلاک کیپٹن'],'City Hero':['City Hero','سٹی ہیرو'],
 'Loading your dashboard...':['Dashboard load ho raha hai...','ڈیش بورڈ لوڈ ہو رہا ہے...'],
 'Could not load your dashboard. Please try again.':['Dashboard load nahi ho saka. Dobara koshish karein.','ڈیش بورڈ لوڈ نہیں ہو سکا۔ دوبارہ کوشش کریں۔'],
 'You cannot confirm your own alert':['Aap apne hi alert ki tasdeeq nahi kar sakte','آپ اپنے ہی الرٹ کی تصدیق نہیں کر سکتے'],
 'Your block (3 to 30 chars)':['Aap ka block (3 se 30 haroof)','آپ کا بلاک (3 سے 30 حروف)'],
 'Save block':['Block save karein','بلاک محفوظ کریں'],
 'No block has 2 members yet. Ask a neighbour to join your block.':['Abhi kisi block mein 2 log nahi. Apne parosi ko apna block join karne ko kahein.','ابھی کسی بلاک میں 2 افراد نہیں۔ اپنے پڑوسی کو اپنا بلاک جوائن کرنے کو کہیں۔'],
 'Loading leaderboard...':['Leaderboard load ho raha hai...','لیڈر بورڈ لوڈ ہو رہا ہے...'],
 'Could not load leaderboard. Please try again.':['Leaderboard load nahi ho saka. Dobara koshish karein.','لیڈر بورڈ لوڈ نہیں ہو سکا۔ دوبارہ کوشش کریں۔'],
 'member':['fard','فرد'],
 'members':['afraad','افراد'],
 'Sending as':['Bhejne wala:','بھیجنے والا:'],
 'Log in to send a message':['Paigham bhejne ke liye log in karein','پیغام بھیجنے کے لیے لاگ ان کریں'],
 'Message sent. Thank you.':['Paigham bhej diya gaya. Shukriya.','پیغام بھیج دیا گیا۔ شکریہ۔'],
 'Message must be 2 to 500 characters':['Paigham 2 se 500 haroof ka hona chahiye','پیغام 2 سے 500 حروف کا ہونا چاہیے'],
 'Message contains invalid characters':['Paigham mein ghalat characters hain','پیغام میں غلط حروف ہیں'],
 'Daily message limit reached (max 3 per 24 hours)':['Aaj ke paighamat ki hadd poori ho gayi (24 ghante mein 3)','آج کے پیغامات کی حد پوری ہو گئی (24 گھنٹوں میں 3)'],
 'You already sent that message recently':['Aap yehi paigham abhi bhej chuke hain','آپ یہی پیغام ابھی بھیج چکے ہیں'],
 'Could not send message. Please try again.':['Paigham nahi bheja ja saka. Dobara koshish karein.','پیغام نہیں بھیجا جا سکا۔ دوبارہ کوشش کریں۔']};
var PH = {'e.g. Lane 4, Block C':['masalan Gali 4, Block C','مثلاً گلی 4، بلاک سی'],'Roman Urdu is fine':['Roman Urdu theek hai','رومن اردو ٹھیک ہے']};
function tn(s){return (lang==='ro'&&TL[s])?TL[s][0]:(lang==='ur'&&TL[s])?TL[s][1]:typeInfo(s).n}
var pickedIcon = 'generic';
function renderTypeBtn(){
  var slug=$('type').value||'flood', info=typeInfo(slug), btn=$('typeBtn');
  if(!btn)return;
  btn.innerHTML='';
  var ic=document.createElement('span');
  ic.className='al-icon';
  ic.style.background=info.c; ic.style.color=info.tc;
  ic.innerHTML=iconSvg(info.icon);
  var tx=document.createElement('span');
  tx.textContent=tn(slug);
  var caret=document.createElement('span');
  caret.className='type-caret'; caret.setAttribute('aria-hidden','true'); caret.textContent='v';
  btn.appendChild(ic); btn.appendChild(tx); btn.appendChild(caret);
}
function closeTypeMenu(focusBtn){
  var m=$('typeMenu'), b=$('typeBtn');
  if(m)m.hidden=true;
  if(b){b.setAttribute('aria-expanded','false'); if(focusBtn)b.focus()}
}
function openTypeMenu(focusLast){
  var m=$('typeMenu'), b=$('typeBtn');
  if(!m||!b)return;
  m.hidden=false; b.setAttribute('aria-expanded','true');
  var opts=m.querySelectorAll('[role="option"]');
  if(opts.length){
    var selOpt=m.querySelector('[aria-selected="true"]');
    (focusLast?opts[opts.length-1]:(selOpt||opts[0])).focus();
  }
}
function selectType(slug){
  if(!T[slug])return;
  $('type').value=slug;
  renderTypeBtn();
  fillTypeMenu();
}
function fillTypeMenu(){
  var menu=$('typeMenu'), cur=$('type').value||'flood';
  if(!menu)return;
  menu.innerHTML='';
  orderedTypeSlugs().forEach(function(slug){
    var info=typeInfo(slug);
    var li=document.createElement('li');
    var opt=document.createElement('button');
    opt.type='button'; opt.className='type-opt'; opt.setAttribute('role','option');
    opt.setAttribute('aria-selected',String(slug===cur));
    opt.dataset.slug=slug;
    var ic=document.createElement('span');
    ic.className='al-icon'; ic.style.background=info.c; ic.style.color=info.tc;
    ic.innerHTML=iconSvg(info.icon);
    var tx=document.createElement('span');
    tx.textContent=tn(slug);
    opt.appendChild(ic); opt.appendChild(tx);
    opt.onclick=function(){selectType(slug);closeTypeMenu(true)};
    li.appendChild(opt); menu.appendChild(li);
  });
  // Last option: open the small "Add a new problem" form.
  var addLi=document.createElement('li');
  var addBtn=document.createElement('button');
  addBtn.type='button'; addBtn.className='type-opt type-add'; addBtn.setAttribute('role','option');
  addBtn.setAttribute('aria-selected','false'); addBtn.textContent='+ Add a new problem';
  addBtn.onclick=function(){
    closeTypeMenu(false);
    if(!requireLogin())return;
    $('addTypeMsg').textContent=''; $('addTypeMsg').className='auth-msg';
    $('addTypeBox').hidden=false; $('newTypeLabel').focus();
  };
  addLi.appendChild(addBtn); menu.appendChild(addLi);
}
function buildIconPicker(){
  var box=$('iconPicker'); if(!box)return;
  box.innerHTML='';
  pickedIcon='generic';
  ICON_KEYS.forEach(function(key){
    var b=document.createElement('button');
    b.type='button'; b.className='icon-pick'; b.title=key;
    b.setAttribute('aria-label',key);
    b.setAttribute('aria-pressed',String(key===pickedIcon));
    b.innerHTML=iconSvg(key);
    b.onclick=function(){
      pickedIcon=key;
      box.querySelectorAll('.icon-pick').forEach(function(el){
        el.setAttribute('aria-pressed',String(el.dataset.icon===key));
      });
    };
    b.dataset.icon=key;
    box.appendChild(b);
  });
}
function wireTypeDropdown(){
  var btn=$('typeBtn'), menu=$('typeMenu');
  if(!btn||!menu)return;
  btn.onclick=function(){if(menu.hidden)openTypeMenu(false);else closeTypeMenu(false)};
  btn.addEventListener('keydown',function(e){
    if(e.key==='ArrowDown'){e.preventDefault();openTypeMenu(false)}
    else if(e.key==='ArrowUp'){e.preventDefault();openTypeMenu(true)}
    else if(e.key==='Escape'){closeTypeMenu(false)}
  });
  menu.addEventListener('keydown',function(e){
    var opts=Array.prototype.slice.call(menu.querySelectorAll('[role="option"]'));
    var idx=opts.indexOf(document.activeElement);
    if(e.key==='ArrowDown'){e.preventDefault();opts[(idx+1)%opts.length].focus()}
    else if(e.key==='ArrowUp'){e.preventDefault();opts[(idx-1+opts.length)%opts.length].focus()}
    else if(e.key==='Escape'){e.preventDefault();closeTypeMenu(true)}
  });
  document.addEventListener('click',function(e){
    if(!e.target.closest||!e.target.closest('#typeDd'))closeTypeMenu(false);
  });
  $('cancelType').onclick=function(){$('addTypeBox').hidden=true;$('newTypeLabel').value='';$('addTypeMsg').textContent=''};
  $('saveType').onclick=async function(){
    if(!requireLogin())return;
    var label=$('newTypeLabel').value.trim().replace(/\s+/g,' ');
    var msg=$('addTypeMsg'), btnSave=$('saveType');
    msg.textContent=''; msg.className='auth-msg';
    if(label.length<3||label.length>30){msg.textContent='Problem name must be 3 to 30 characters.';return}
    if(!/^[A-Za-z0-9 -]+$/.test(label)){msg.textContent='Use only letters, numbers, spaces and hyphens.';return}
    var slug=label.toLowerCase().replace(/[ -]+/g,'_').replace(/^_+|_+$/g,'');
    if(demoMode){
      var exist=Object.keys(T).find(function(k){return k===slug||T[k].n.toLowerCase()===label.toLowerCase()});
      if(exist){
        selectType(exist);$('addTypeBox').hidden=true;$('newTypeLabel').value='';
        toast('Already exists. Selected "'+T[exist].n+'".');return;
      }
      if(demoCustomCount>=3){msg.textContent='Daily limit reached: max 3 new types in 24 hours.';return}
      demoCustomCount++;
      T[slug]={n:label,icon:pickedIcon,o:'Concerned local authority',c:CUSTOM_COLOR,tc:CUSTOM_ICON_COLOR,builtin:false};
      fillOptions();selectType(slug);$('addTypeBox').hidden=true;$('newTypeLabel').value='';
      toast('Demo: added "'+label+'"');return;
    }
    btnSave.disabled=true;
    try{
      var r=await sb.rpc('add_alert_type',{p_label:label,p_icon:pickedIcon});
      if(r.error)throw r.error;
      var savedSlug=r.data;
      var existed=!!T[savedSlug];
      await loadTypes();
      selectType(savedSlug);
      $('addTypeBox').hidden=true; $('newTypeLabel').value='';
      toast(existed?'Already exists. Selected "'+typeInfo(savedSlug).n+'".':'Added "'+typeInfo(savedSlug).n+'".');
    }catch(err){
      msg.textContent=err.message||'Could not add problem type';
    }finally{
      btnSave.disabled=false;
    }
  };
}
function fillOptions(){
  renderTypeBtn();
  fillTypeMenu();
  var el=$('ctype'), v=el.value||'flood';
  if(v&&T[v])el.value=v;
  var btn=$('complaintTypeBtn'),menu=$('complaintTypeMenu');
  if(!btn||!menu)return;
  var info=typeInfo(v);
  btn.innerHTML='<span class="al-icon" style="background:'+info.c+';color:'+info.tc+'">'+iconSvg(info.icon)+'</span><span>'+esc(tn(v))+'</span><span class="type-caret" aria-hidden="true">v</span>';
  menu.innerHTML='';
  orderedTypeSlugs().forEach(function(slug){
    var item=typeInfo(slug),li=document.createElement('li'),opt=document.createElement('button');
    opt.type='button';opt.className='type-opt';opt.setAttribute('role','option');opt.setAttribute('aria-selected',String(slug===v));
    opt.innerHTML='<span class="al-icon" style="background:'+item.c+';color:'+item.tc+'">'+iconSvg(item.icon)+'</span><span>'+esc(tn(slug))+'</span>';
    opt.onclick=function(){el.value=slug;$('cout').value='';fillOptions();menu.hidden=true;btn.setAttribute('aria-expanded','false')};
    li.appendChild(opt);menu.appendChild(li);
  });
}
function applyText(){var i=lang==='ro'?0:1,dict=(window.I18N&&window.I18N.X)||{},w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n;
  while((n=w.nextNode())){var p=n.parentNode;if(!p||/SCRIPT|STYLE|TEXTAREA|OPTION/.test(p.nodeName))continue;
    if(n._o===undefined)n._o=n.nodeValue.trim();
    var source=dict[n._o]||X[n._o];if(source)n.nodeValue=lang==='en'?n._o:source[i]}
  document.querySelectorAll('[placeholder]').forEach(function(el){if(!el._o)el._o=el.placeholder;if(PH[el._o])el.placeholder=lang==='en'?el._o:PH[el._o][i]})}
function setLang(){document.documentElement.lang=lang==='ur'?'ur':'en';document.documentElement.dir=lang==='ur'?'rtl':'ltr';
  document.body.classList.toggle('ur',lang==='ur');
  var lb=document.querySelector('.lang-menu-button');if(lb){lb.innerHTML=(lang==='en'?'EN':lang==='ro'?'Roman':'اردو')+' <svg class="nav-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>'}
  if($('ur'))$('ur').textContent={en:'EN',ro:'Roman',ur:'اردو'}[lang];fillOptions();draw();if($('dashDlg')&&$('dashDlg').open&&myStats)renderDashboard(myStats)}

/* ---------- 7. start ---------- */
function setupViewsAndNavigation(){
  var root=document.querySelector('[data-document-role="page"]');
  var header=document.querySelector('header');
  var hero=document.querySelector('body > [data-document-role="page"] > section');
  var main=document.querySelector('main');
  var footer=document.querySelector('footer');
  if(!root||!header||!hero||!main||!footer)return;
  function updateHeader(){
    header.classList.toggle('scrolled',window.scrollY>20);
  }
  updateHeader();
  window.addEventListener('scroll',updateHeader,{passive:true});
  main.style.maxWidth='none';
  main.style.margin='0';
  main.style.padding='0';
  main.style.width='100%';

  function view(id){var el=document.createElement('section');el.id=id+'View';el.className='app-view';el.dataset.view=id;main.appendChild(el);return el}
  var home=view('home'), mapV=view('map'), paaniV=view('paani'), questsV=view('quests'), boardV=view('leaderboard'), complaintV=view('complaint'), contactV=view('contact');
  home.appendChild(hero);
  // Keep the hero to its headline, short description and actions; guidance lives below it.
  hero.querySelectorAll(':scope > span').forEach(function(el){if(/Breaking:/i.test(el.textContent))el.remove()});
  Array.prototype.forEach.call(hero.children,function(el){
    if(el.tagName==='P'&&/Spoiler:/i.test(el.textContent))el.classList.add('hero-spoiler');
  });
  hero.querySelectorAll('section').forEach(function(el){el.remove()});
  Array.prototype.forEach.call(hero.children,function(el){
    if(el.tagName==='P'&&/KHI Alert is not an emergency/i.test(el.textContent))el.remove();
  });

  // Build guidance below the hero.
  var guidance=document.createElement('section');
  guidance.className='gali-roadmap';
  guidance.innerHTML=
    '<div class="roadmap-heading"><p class="eyebrow">Neighbour action road</p><h2>How a gali problem gets fixed</h2></div>'+
    '<ol class="roadmap" aria-label="How KHI Alert works">'+
    '<svg class="road-svg" viewBox="0 0 1000 230" preserveAspectRatio="none" aria-hidden="true"><path class="road-base" d="M70 170 C170 55 270 55 360 145 S560 210 640 105 S820 35 930 145 C955 145 975 145 990 145"/><path class="road-dashes" d="M70 170 C170 55 270 55 360 145 S560 210 640 105 S820 35 930 145 C955 145 975 145 990 145"/></svg>'+
    '<li class="road-stop stop-1"><span class="stop-num">1</span><span class="stop-icon" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s6-7 6-12a6 6 0 1 0-12 0c0 5 6 12 6 12z"/><circle cx="12" cy="9" r="2"/></svg></span><b>Check the map</b><small>See what neighbours reported.</small></li>'+
    '<li class="road-stop stop-2"><span class="stop-num">2</span><span class="stop-icon" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 4-6 8-6s8 2 8 6"/></svg></span><b>Log in (free)</b><small>Make a free account.</small></li>'+
    '<li class="road-stop stop-3"><span class="stop-num">3</span><span class="stop-icon" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg></span><b>Report a problem</b><small>Add the spot and details.</small></li>'+
    '<li class="road-stop stop-4"><span class="stop-num">4</span><span class="stop-icon" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 13l4 4L19 7"/></svg></span><b>Neighbours confirm</b><small>Local checks keep alerts fresh.</small></li>'+
    '<li class="road-stop stop-5"><span class="stop-num">5</span><span class="stop-icon" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-5"/></svg></span><b>Mark it fixed</b><small>Close the loop for the gali.</small></li>'+
    '</ol>';
  var safety=document.createElement('div');safety.className='safety-banner';safety.innerHTML='<span class="safety-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3L2.5 20h19L12 3z"/><path d="M12 9v5M12 18h.01"/></svg></span><div class="safety-viewport"><div class="safety-track"><span>KHI Alert is not an emergency or government service. For live wires or danger, stay away and contact the relevant authority.</span><span aria-hidden="true">KHI Alert is not an emergency or government service. For live wires or danger, stay away and contact the relevant authority.</span></div></div>';
  home.appendChild(safety);home.appendChild(guidance);

  var mapHead=$('map-sec');
  var mapLayout=mapHead&&mapHead.nextElementSibling;
  if(mapHead)mapV.appendChild(mapHead);
  if(mapLayout)mapV.appendChild(mapLayout);
  var paani=$('paani'); if(paani)paaniV.appendChild(paani);
  var quests=$('quests'), board=$('board');
  if(quests)paaniV.parentNode.insertBefore(questsV,paaniV.nextSibling);
  if(quests)questsV.appendChild(quests);
  if(board)boardV.appendChild(board);
  var complaint=$('complaint'); if(complaint)complaintV.appendChild(complaint);

  var fs=Array.prototype.slice.call(footer.querySelectorAll(':scope > section'));
  if(fs[0]){home.appendChild(fs[0])}
  if(fs[1])contactV.appendChild(fs[1]);
  var stripe=Array.prototype.find.call(footer.children,function(el){return el.getAttribute&&el.getAttribute('aria-hidden')==='true'&&el.style.height==='16px'});
  var rickshaw=Array.prototype.find.call(footer.children,function(el){return el.style&&el.style.height==='150px'});
  footer.innerHTML='';
  footer.id='siteFooter';footer.className='site-footer';
  root.appendChild(footer);
  var top=document.createElement('div');top.className='festival-footer-top';
  top.innerHTML='<div class="footer-brand"><div class="footer-logo-panel"><img src="logo.png" alt="KHI Alert"></div><p>A neighbourhood alert map made for Karachi.</p><div class="footer-social">'+
    '<button type="button" data-demo-social="Facebook" aria-label="Facebook demo account"><svg viewBox="0 0 24 24"><path d="M14 8h3V4h-3c-3 0-5 2-5 5v3H6v4h3v5h4v-5h3l1-4h-4V9c0-.6.4-1 1-1z"/></svg></button>'+
    '<button type="button" data-demo-social="Instagram" aria-label="Instagram demo account"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/></svg></button>'+
    '<button type="button" data-demo-social="X" aria-label="X demo account"><svg viewBox="0 0 24 24"><path d="M4 4l16 16M20 4L4 20"/></svg></button>'+
    '<button type="button" data-demo-social="LinkedIn" aria-label="LinkedIn demo account"><svg viewBox="0 0 24 24"><rect x="3" y="9" width="4" height="12"/><circle cx="5" cy="5" r="2"/><path d="M11 21V9h4v2c1-2 6-3 6 3v7h-4v-6c0-2-2-2-2 0v6z"/></svg></button></div><small>@khialert.demo · Demo accounts</small></div>'+
    '<div class="footer-column"><h3>Explore</h3><a href="#home">Home</a><a href="#map">Map</a><a href="game.html">Play Gali Scout</a></div>'+
    '<div class="footer-column"><h3>Community</h3><a href="#paani">Paani</a><a href="#quests">Quests</a><a href="#leaderboard">Leaderboard</a></div>'+
    '<div class="footer-column"><h3>Get in touch</h3><p>hello@khialert.example</p><p>Karachi, Pakistan</p><small>Demo details</small></div>';
  footer.appendChild(top);
  var watermark=document.createElement('div');watermark.className='footer-watermark';watermark.setAttribute('aria-hidden','true');watermark.innerHTML='<span>KHI ALERT</span>';footer.appendChild(watermark);
  if(stripe)footer.appendChild(stripe.cloneNode(true));else{var s=document.createElement('div');s.className='truck-stripe';footer.appendChild(s)}
  if(rickshaw)footer.appendChild(rickshaw.cloneNode(true));
  var bottom=document.createElement('div');bottom.className='footer-bottom';bottom.innerHTML='<span>© 2026 KHI Alert · Phir milenge, inshallah khadda ke baghair.</span><a href="#top" class="back-top">Back to top ↑</a>';footer.appendChild(bottom);
  bottom.querySelector('.back-top').addEventListener('click',function(e){
    e.preventDefault();
    window.scrollTo({top:0,left:0,behavior:'smooth'});
  });
  footer.addEventListener('click',function(e){
    var b=e.target.closest('[data-demo-social]');if(!b)return;
    var key=b.dataset.demoSocial+' is a demo account (@khialert.demo). Demo account.';
    toast(tr(key));
  });

  var complaintBtn=$('complaintTypeBtn'),complaintMenu=$('complaintTypeMenu');
  if(complaintBtn&&complaintMenu){
    complaintBtn.onclick=function(){var open=complaintMenu.hidden!==false;complaintMenu.hidden=!open;complaintBtn.setAttribute('aria-expanded',String(open))};
  }

  var nav=header.querySelector('nav');
  var logo=header.querySelector('img');
  if(logo&&!logo.parentElement.matches('a')){
    var logoLink=document.createElement('a');logoLink.href='#home';logoLink.className='home-logo';logoLink.setAttribute('aria-label','KHI Alert Home');logo.parentNode.insertBefore(logoLink,logo);logoLink.appendChild(logo);
  }
  if(nav){
    nav.innerHTML='';
    nav.className='main-nav';
    function dropdown(title,icon,items){
      var wrap=document.createElement('div');wrap.className='nav-dropdown';
      var button=document.createElement('button');button.type='button';button.className='nav-drop-button';button.setAttribute('aria-expanded','false');button.innerHTML='<span class="nav-drop-icon">'+icon+'</span>'+title+' <svg class="nav-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
      var panel=document.createElement('div');panel.className='nav-drop-panel';
      items.forEach(function(item){
        var a=document.createElement('a');a.href=item[0];if(item[0].charAt(0)==='#')a.dataset.route=item[0].slice(1);a.innerHTML='<span class="drop-icon">'+item[1]+'</span><span><b>'+item[2]+'</b><small>'+item[3]+'</small></span>';panel.appendChild(a);
      });
      wrap.appendChild(button);wrap.appendChild(panel);nav.appendChild(wrap);
      button.addEventListener('click',function(e){e.stopPropagation();var open=!wrap.classList.contains('open');closeDropdowns();wrap.classList.toggle('open',open);button.setAttribute('aria-expanded',String(open))});
    }
    var pin='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s6-7 6-12a6 6 0 1 0-12 0c0 5 6 12 6 12z"/><circle cx="12" cy="9" r="2"/></svg>';
    var alert='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3L2.5 20h19L12 3z"/><path d="M12 9v5M12 18h.01"/></svg>';
    var drop='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3S6 10 6 15a6 6 0 0 0 12 0c0-5-6-12-6-12z"/></svg>';
    var doc='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2h9l3 3v17H6z"/><path d="M9 10h6M9 14h6M9 18h4"/></svg>';
    var star='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l3 6 6 1-4 4 1 6-6-3-6 3 1-6-4-4 6-1z"/></svg>';
    var medal='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="14" r="6"/><path d="M8 8l-2-6h12l-2 6M12 11v6"/></svg>';
    var bars='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20V10h4v10M10 20V4h4v16M16 20v-7h4v7"/></svg>';
    var envelope='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 7 9-7"/></svg>';
    dropdown('Map','',[['#map',pin,'Map','Live alerts'],['#map',alert,'Report a problem','Add an alert'],['#paani',drop,'Paani','Water arrivals and stops'],['#complaint',doc,'Complaint file','Create a complaint'],['#contact',envelope,'Contact','Talk to KHI Alert']]);
    dropdown('Quests','',[['#quests',star,'Weekly quests','Check neighbour alerts'],['#badges',medal,'My badges','Scout badges']]);
    dropdown('Leaderboard','',[['#leaderboard',bars,'Block rankings','Compare blocks']]);
    var gameLink=document.createElement('a');gameLink.href='game.html';gameLink.className='nav-game';gameLink.textContent='Play Gali Scout';nav.appendChild(gameLink);
    var badgesLink=nav.querySelector('a[href="#badges"]');
    if(badgesLink)badgesLink.addEventListener('click',function(e){
      e.preventDefault();closeDropdowns();
      if(!requireLogin())return;
      var dlg=$('dashDlg');if(dlg.showModal)dlg.showModal();else dlg.setAttribute('open','');
      loadMyStats(false);setTimeout(function(){var b=$('dashBadges');if(b)b.scrollIntoView({block:'start'})},100);
    });
  }
  function closeDropdowns(){document.querySelectorAll('.nav-dropdown.open').forEach(function(w){w.classList.remove('open');var b=w.querySelector('.nav-drop-button');if(b)b.setAttribute('aria-expanded','false')})}
  document.addEventListener('click',closeDropdowns);
  document.addEventListener('keydown',function(e){if(e.key==='Escape'){var wasLang=langs.contains(document.activeElement);closeDropdowns();if(wasLang)langButton.focus()}});
  var menu=document.createElement('button');
  menu.type='button';menu.id='menuButton';menu.className='menu-button';menu.setAttribute('aria-expanded','false');menu.textContent='Menu';
  header.insertBefore(menu,header.querySelector('nav'));

  var langs=document.createElement('div');
  langs.id='langSwitcher';langs.className='nav-dropdown';
  var langButton=document.createElement('button');langButton.type='button';langButton.className='nav-drop-button lang-menu-button';langButton.setAttribute('aria-expanded','false');
  var langPanel=document.createElement('div');langPanel.className='nav-drop-panel lang-drop-panel';
  function langLabel(){return lang==='en'?'EN':lang==='ro'?'Roman':'اردو'}
  function renderLangButton(){langButton.innerHTML=langLabel()+' <svg class="nav-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>'}
  renderLangButton();
  [['en','English'],['ro','Roman'],['ur','اردو']].forEach(function(l){
    var a=document.createElement('a');a.href='#';a.textContent=l[1];a.onclick=function(e){e.preventDefault();lang=l[0];localStorage.setItem('khi.lang',JSON.stringify(lang));renderLangButton();closeDropdowns();setLang()};
    langPanel.appendChild(a);
  });
  langButton.onclick=function(e){e.stopPropagation();var open=!langs.classList.contains('open');closeDropdowns();langs.classList.toggle('open',open);langButton.setAttribute('aria-expanded',String(open))};
  langs.appendChild(langButton);langs.appendChild(langPanel);
  header.insertBefore(langs,header.querySelector('.auth-box'));

  function show(hash){
    var id=(hash||'#home').slice(1);
    if(!['home','map','paani','quests','leaderboard','complaint','contact'].includes(id))id='home';
    Array.prototype.forEach.call(main.querySelectorAll('.app-view'),function(v){v.hidden=v.dataset.view!==id});
    if(footer)footer.hidden=false;
    nav.querySelectorAll('[data-route]').forEach(function(a){var on=a.dataset.route===id;a.classList.toggle('active',on);if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
    menu.setAttribute('aria-expanded','false');nav.classList.remove('open');
    document.documentElement.style.scrollBehavior='auto';
    window.scrollTo({top:0,left:0,behavior:'instant'});
    setTimeout(function(){window.scrollTo({top:0,left:0,behavior:'instant'})},0);
    requestAnimationFrame(function(){window.scrollTo({top:0,left:0,behavior:'instant'})});
    setTimeout(function(){window.scrollTo({top:0,left:0,behavior:'instant'})},50);
    setTimeout(function(){window.scrollTo({top:0,left:0,behavior:'instant'})},250);
    setTimeout(function(){document.documentElement.style.scrollBehavior=''},300);
    if(id==='map'&&window.map){setTimeout(function(){map.resize()},50)}
  }
  menu.addEventListener('click',function(){var open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',String(open))});
  nav.addEventListener('click',function(e){var a=e.target.closest('[data-route]');if(a){menu.setAttribute('aria-expanded','false');nav.classList.remove('open')}});
  window.addEventListener('hashchange',function(){show(location.hash)});
  if(!location.hash)history.replaceState(null,'','#home');
  show(location.hash);
  window.KHIShowView=show;
  var near=$('homeMapBtn');
  if(near)near.addEventListener('click',function(){setTimeout(function(){var loc=$('useLoc');if(loc)loc.click()},100)});
  var report=$('homeReportBtn');
  if(report)report.addEventListener('click',function(){setTimeout(function(){var rf=$('rf');if(rf)rf.scrollIntoView({block:'start'})},100)});
}

setupViewsAndNavigation();
function setupGaliDots(){
  var section=document.querySelector('.gali-voices'),canvas=section&&section.querySelector('.gali-dots');
  if(!section||!canvas)return;
  var ctx=canvas.getContext('2d'),dots=[],visible=true,raf=0,reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function resize(){
    var r=section.getBoundingClientRect(),d=devicePixelRatio||1;
    canvas.width=Math.max(1,r.width*d);canvas.height=Math.max(1,r.height*d);canvas.style.width=r.width+'px';canvas.style.height=r.height+'px';
    ctx.setTransform(d,0,0,d,0,0);
    var count=Math.max(8,Math.round(r.width/55)*(matchMedia('(max-width:900px)').matches?.5:1));
    dots=Array.from({length:count},function(_,i){return{x:Math.random()*r.width,y:30+Math.random()*Math.max(80,r.height-60),r:2+Math.random()*5,v:.08+Math.random()*.16,c:['rgba(255,255,255,.16)','rgba(250,247,240,.18)','rgba(15,92,99,.16)'][i%3]}});
  }
  function draw(){
    raf=0;
    var r=section.getBoundingClientRect();ctx.clearRect(0,0,r.width,r.height);
    dots.forEach(function(p){p.y-=p.v;if(p.y<-10)p.y=r.height+10;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fillStyle=p.c;ctx.fill()});
    if(visible&&!reduced)raf=requestAnimationFrame(draw);
  }
  resize();draw();
  var observer=new IntersectionObserver(function(entries){visible=entries[0].isIntersecting;if(visible&&!reduced&&!raf){draw()}else if(!visible&&raf){cancelAnimationFrame(raf);raf=0}});
  observer.observe(section);addEventListener('resize',resize);
}
setupGaliDots();
function buildDashboardHQ(){
  var host=$('dashboardView');if(!host)return;
  var st=myStats||buildDemoStats();
  var name=st.display_name||meName||'Neighbour';
  var reports=Number(st.reports_total||0),confirms=Number(st.confirmations_given||0),fixes=Number(st.fixes_closed||0);
  var water=Number(st.water_taps||0),active=Number(st.reports_active||0),quest=Number(st.weekly_quest||0);
  var initials=name.split(/\s+/).map(function(p){return p[0]||''}).join('').slice(0,2).toUpper();
  var level=LV[0][0];LV.forEach(function(l){if((st.points||P.pts||0)>=l[1])level=l[0]});
  var today=new Date().toLocaleDateString(lang==='ur'?'ur-PK':lang==='ro'?'en-PK':'en-PK',{weekday:'long',year:'numeric',month:'long',day:'numeric'});
  var trText=function(en,ro,ur){return lang==='ur'?ur:lang==='ro'?ro:en};
  var pulse=(A||[]).slice(0,5);
  var timeline=pulse.length?pulse.map(function(a){
    var info=typeInfo(a.slug);return '<li><span class="pulse-bar" style="background:'+info.c+'"></span><div><b>'+esc(tn(a.slug))+'</b><small>'+esc(ago(a.created_at))+'</small></div></li>';
  }).join(''):'<li class="hq-empty"><div><b>'+trText('No recent alerts','Abhi koi haal ki alert nahi','ابھی کوئی حالیہ alert نہیں')+'</b><small>'+trText('Check the map for the next update.','Agla update ke liye map dekhein.','اگلا اپ ڈیٹ دیکھنے کے لیے نقشہ دیکھیں۔')+'</small></div></li>';
  var badges=(st.badges||[]).map(function(b){
    var earned=!!b.earned;return '<div class="hq-badge '+(earned?'earned':'locked')+'"><span>'+iconSvg(b.icon||'generic')+'</span><b>'+esc(tr(b.label))+'</b><small>'+ (earned?trText('Unlocked','Khol diya','کھیل دیا') : trText('Unlock: '+(b.hint||''),'Unlock: '+(b.hint||''),'کھولنے کا طریقہ: '+(b.hint||'')))+'</small></div>';
  }).join('');
  if(!badges)badges='<div class="hq-empty">'+trText('Badges will appear as you take part.','Shirkat se badges zahir honge.','شرکت کرنے پر بیجز نظر آئیں گے۔')+'</div>';
  host.innerHTML='<div class="hq-shell"><aside class="hq-sidebar"><div class="hq-avatar">'+esc(initials)+'</div><h2>'+esc(name)+'</h2><span class="hq-level">'+esc(tr(level))+'</span><nav class="hq-nav"><a href="#dashboard" class="active">'+trText('Overview','Overview','جائزہ')+'</a><a href="#map">'+trText('My reports','Meri reports','میری رپورٹس')+'</a><a href="#dashboard">'+trText('Badges','Badges','بیجز')+'</a><a href="#map">'+trText('Map','Map','نقشہ')+'</a><button type="button" id="hqLogout">'+trText('Log out','Log out','لاگ آؤٹ')+'</button></nav><div class="hq-rickshaw" aria-hidden="true"><svg viewBox="0 0 240 90"><path d="M20 60h150v20H20zM35 60V35h110v25M45 35l15-12h70l15 12" fill="#0F5C63" stroke="#1F2933" stroke-width="3"/><circle cx="55" cy="82" r="12" fill="#1F2933"/><circle cx="150" cy="82" r="12" fill="#1F2933"/></svg></div></aside>'+
    '<main class="hq-main"><div class="hq-welcome"><div><p>'+trText('My Gali HQ','Mera Gali HQ','میرا گلی HQ')+'</p><h1>'+trText('Salam, ','Salam, ','السلام، ') +esc(name)+'</h1><small>'+esc(today)+'</small></div><a class="hq-report" href="#map">'+trText('Report a problem','Masla report karein','مسئلہ رپورٹ کریں')+'</a></div>'+
    '<div class="hq-stat-grid"><article class="hq-stat teal"><small>'+trText('Reports','Reports','رپورٹس')+'</small><strong>'+reports+'</strong><span>'+ (reports?trText('Your reported alerts','Aap ke reported alerts','آپ کے رپورٹ شدہ الرٹس'):trText('Your first report starts here','Aapki pehli report yahan shuru','آپ کی پہلی رپورٹ یہاں شروع') )+'</span></article><article class="hq-stat blue"><small>'+trText('Confirmations','Tasdeeqain','تصدیقیں')+'</small><strong>'+confirms+'</strong><span>'+ (confirms?trText('Neighbour checks','Parosi checks','پڑوسی چیکس'):trText('Confirm an alert to start','Alert ki tasdeeq se shuru','الرٹ کی تصدیق سے شروع') )+'</span></article><article class="hq-stat green"><small>'+trText('Fixes helped','Fixes helped','ٹھیک کرانے میں مدد')+'</small><strong>'+fixes+'</strong><span>'+ (fixes?trText('Fixes you helped close','Aap ne band karne mein madad','آپ نے بند کرنے میں مدد'):trText('Mark a fixed alert','Fixed alert mark karein','ٹھیک alert نشان لگائیں') )+'</span></article></div>'+
    '<section class="hq-road"><div><b>'+trText('Next level road','Agli level ki road','اگلی لیول کی روڈ')+'</b><small>'+trText('Progress uses your saved points.','Progress saved points se hai.','پیش رفت saved points پر ہے۔')+'</small></div><div class="hq-road-line"><span style="width:'+Math.min(100,(P.pts||0)/200*100)+'%"></span><svg viewBox="0 0 60 30"><path d="M5 22h35v5H5zM12 22V10h22v12M18 10l5-5h8l5 5" fill="#F2A900"/><circle cx="16" cy="27" r="5"/><circle cx="38" cy="27" r="5"/></svg></div></section>'+
    '<section class="hq-missions"><h2>'+trText("Today's missions","Aaj ke missions","آج کی مشنز")+'</h2><label><input type="checkbox" disabled '+(quest>=1?'checked':'')+'> '+trText('Confirm alerts','Alerts tasdeeq karein','الرٹس تصدیق کریں')+' <b>'+quest+'/3</b></label><label><input type="checkbox" disabled '+(water>=1?'checked':'')+'> '+trText('Log Paani','Paani log karein','پانی لاگ کریں')+' <b>'+water+'</b></label></section>'+
    '<div class="hq-small-grid"><article><small>'+trText('Water taps','Paani taps','پانی ٹیپس')+'</small><strong>'+water+'</strong></article><article><small>'+trText('Active alerts','Faal alerts','فعال الرٹس')+'</small><strong>'+active+'</strong></article></div>'+
    '<section class="hq-badges"><h2>'+trText('Truck-art stickers','Truck-art stickers','ٹرک آرٹ اسٹیکرز')+'</h2><div>'+badges+'</div></section></main>'+
    '<aside class="hq-pulse"><h2>'+trText('Gali pulse','Gali pulse','گلی پلز')+'</h2><ol>'+timeline+'</ol></aside></div>';
  var out=$('hqLogout');if(out)out.onclick=function(){if($('logoutBtn'))$('logoutBtn').click()};
}
buildIconPicker();
wireTypeDropdown();
fillOptions();
drawAuth();drawScout();drawBoard();setLang();
if(demoMode){
  setMode('demo','Demo mode: sample alerts stay on this device (add keys in config.js for live data)');
  loadProfile();refresh();drawWaterGuess();
}else{
  setMode('live','Live: alerts from every neighbour appear instantly');
  // Browsing is open to everyone — load types, alerts, leaderboard and water guess before checking auth.
  loadTypes().then(function(){refresh();drawWaterGuess();loadBoard()});
  sb.channel('khi-live').on('postgres_changes',{event:'*',schema:'public',table:'alerts'},refresh).subscribe();
  setInterval(function(){refresh();loadBoard()},60000);
  // Restore any logged-in session and keep header updated on login / logout.
  sb.auth.getSession().then(function(res){
    var s=res.data&&res.data.session;
    me=s?s.user.id:null;
    loadProfile(s?s.user:null);
  }).catch(function(e){
    console.error(e);
    setMode('err',urlProblem||('Could not connect: '+(e.message||e)));
  });
  sb.auth.onAuthStateChange(function(_event, session){
    me=session?session.user.id:null;
    loadProfile(session?session.user:null);
  });
}
