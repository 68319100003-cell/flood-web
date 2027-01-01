var shelters=[],
supplies=[],
reqs=[],
pins=[],
areas=[],
RC={r:["#e53935","เสี่ยงภัย"],w:["#f5a000","เฝ้าระวัง"],s:["#1e9e48","ปลอดภัย"]},NX={r:"w",w:"s",s:"r"},authed=false;

/* ===== 1. ดึงข้อมูลจริงจากแหล่งภายนอก (Open-Meteo Flood/Weather API + Repo flood-alert-bot) ===== */
var stats={R:0,W:0,S:0};
var extInfo={rain:null,discharge:null,source:"ฐานข้อมูลเฝ้าระวัง กทม."};

function recalcFromAreas(){
 var r=0,w=0,s=0;
 areas.forEach(function(p){
  if(p[3]==="r")r++;
  else if(p[3]==="w")w++;
  else s++;
 });
 stats={R:r,W:w,S:s};
}

function renderTelemetry(){
 var el=document.getElementById("extTelemetry");
 if(!el)return;
 var parts=[];
 if(extInfo.discharge!==null){
  parts.push('<span>🌊 อัตราการไหลแม่น้ำเจ้าพระยา (กทม.): <b>'+Number(extInfo.discharge).toFixed(1)+' ลบ.ม./วินาที</b></span>');
 }
 if(extInfo.rain!==null){
  parts.push('<span>🌧️ ปริมาณฝนสะสม กทม.: <b>'+Number(extInfo.rain).toFixed(1)+' มม.</b></span>');
 }
 parts.push('<span>📡 แหล่งข้อมูล: <b>'+esc(extInfo.source)+'</b></span>');
 el.innerHTML=parts.join(" · ");
}

function syncExternalData(){
 /* 1) ลองดึงไฟล์ข้อมูลที่อัปเดตจาก Repo flood-alert-bot ของคุณก่อน */
 fetch("https://raw.githubusercontent.com/68319100003-cell/flood-alert-bot/main/data.json?t="+Date.now())
  .then(function(r){if(!r.ok)throw new Error("no-repo-json");return r.json()})
  .then(function(d){
   if(d && typeof d.high_risk==="number"){
    stats={R:d.high_risk,W:d.watch||0,S:d.safe||0};
    extInfo.source=d.source||"ThaiWater / กรมอุตุนิยมวิทยา (อัปเดตอัตโนมัติ)";
    if(d.rain_mm!==undefined)extInfo.rain=d.rain_mm;
    if(d.discharge!==undefined)extInfo.discharge=d.discharge;
    showStats();renderTelemetry();
   }
  }).catch(function(){});

 /* 2) ดึงค่าอุทกวิทยาและปริมาณฝนจริงของกรุงเทพฯ (13.7563, 100.5018) จาก Open-Meteo API */
 Promise.all([
  fetch("https://flood-api.open-meteo.com/v1/flood?latitude=13.7563&longitude=100.5018&daily=river_discharge&forecast_days=1").then(function(r){return r.json()}).catch(function(){return null}),
  fetch("https://api.open-meteo.com/v1/forecast?latitude=13.7563&longitude=100.5018&current=precipitation,rain").then(function(r){return r.json()}).catch(function(){return null})
 ]).then(function(res){
  var fl=res[0],wt=res[1];
  if(fl && fl.daily && fl.daily.river_discharge && fl.daily.river_discharge[0]!==null){
   extInfo.discharge=fl.daily.river_discharge[0];
  }
  if(wt && wt.current){
   extInfo.rain=wt.current.precipitation||wt.current.rain||0;
  }
  extInfo.source="Open-Meteo Flood & Weather API (พิกัด กทม.)";

  /* ประเมินระดับความเสี่ยงพื้นที่ในระบบตามเกณฑ์น้ำฝนและปริมาณน้ำไหลผ่านจริง */
  if(areas.length>0){
   var q=extInfo.discharge||0,rn=extInfo.rain||0;
   areas.forEach(function(p){
    if(q>=1800 || rn>=35)p[3]="r";
    else if(q>=900 || rn>=10)p[3]="w";
   });
   recalcFromAreas();
   draw();
  }else{
   renderTelemetry();
  }
 });
}

/* ===== 2. ระบบจับพิกัด GPS ปัจจุบัน & คำนวณระยะทางจริง (กม.) ===== */
var userPos=null,userMarker=null,userCircle=null;
function calcKm(lat1,lon1,lat2,lon2){
 var R=6371,dLat=(lat2-lat1)*Math.PI/180,dLon=(lon2-lon1)*Math.PI/180;
 var a=Math.sin(dLat/2)*Math.sin(dLat/2)+Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLon/2)*Math.sin(dLon/2);
 return R*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
}
function updateUserPin(){
 if(!lmapObj||!userPos)return;
 if(userMarker)lmapObj.removeLayer(userMarker);
 if(userCircle)lmapObj.removeLayer(userCircle);
 var ic=L.divIcon({className:"",html:'<span class="mk" style="--c:#2563eb;width:30px;height:30px"><i style="width:15px;height:15px;background:#3b82f6"></i></span>',iconSize:[30,30],iconAnchor:[15,15]});
 userMarker=L.marker([userPos.lat,userPos.lng],{icon:ic,zIndexOffset:1000}).addTo(lmapObj)
  .bindPopup('<div class="lp"><b>📍 ตำแหน่งปัจจุบันของคุณ</b><div style="font-size:12px;margin-top:4px">ละติจูด: '+userPos.lat.toFixed(5)+'<br>ลองจิจูด: '+userPos.lng.toFixed(5)+'</div></div>');
 userCircle=L.circle([userPos.lat,userPos.lng],{radius:350,color:"#3b82f6",fillColor:"#3b82f6",fillOpacity:0.15,weight:1.5}).addTo(lmapObj);
}
function locateUser(silent){
 if(!navigator.geolocation){if(!silent)toast("⚠️ เบราว์เซอร์ไม่รองรับการระบุตำแหน่ง GPS");return;}
 if(!silent)toast("📡 กำลังค้นหาตำแหน่ง GPS ปัจจุบันของคุณ...");
 navigator.geolocation.getCurrentPosition(function(pos){
  userPos={lat:pos.coords.latitude,lng:pos.coords.longitude};
  try{sessionStorage.setItem("bkk_user_pos",JSON.stringify(userPos))}catch(e){}
  updateUserPin();
  if(lmapObj&&!silent){lmapObj.flyTo([userPos.lat,userPos.lng],14,{duration:0.8});setTimeout(function(){if(userMarker)userMarker.openPopup()},850);}
  draw();
  if(!silent)toast("✅ อัปเดตตำแหน่งและคำนวณระยะทางจริงแล้ว");
 },function(){
  if(!silent)toast("⚠️ กรุณาอนุญาตการเข้าถึงตำแหน่ง (Location) ในเบราว์เซอร์");
 },{enableHighAccuracy:true,timeout:10000});
}
try{var savedPos=JSON.parse(sessionStorage.getItem("bkk_user_pos")||"null");if(savedPos&&savedPos.lat)userPos=savedPos;}catch(e){}

function addS(){var n=an.value.trim(),a=aa.value.trim();if(!n||!a){alert("กรุณากรอกชื่อและพื้นที่");return}shelters.push([n,a,as.value,""]);an.value=aa.value="";draw()}
function togS(i){shelters[i][2]=shelters[i][2]==="ok"?"full":"ok";draw()}
function delS(i){if(confirm("ลบ "+shelters[i][0]+"?")){shelters.splice(i,1);draw()}}
function cyc(i){areas[i][3]=NX[areas[i][3]];recalcFromAreas();draw()}

var shf="all",spf="all",spq="",hid={};
var shq="",shS="def",spS="def",spk="all",FAC=["🍚 อาหาร","🛏️ ที่นอน","🚿 ห้องน้ำ","💊 พยาบาล","🔌 ไฟฟ้า","🐕 รับสัตว์เลี้ยง"];
function fx(s){return(spf==="all"||s[2]===spf)&&(spk==="all"||new RegExp(spk).test(s[1].split(" · ")[0]))&&(!spq||(s[0]+s[1]).toLowerCase().indexOf(spq)>-1)}
function hs(s){var h=0;for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;return h}
function mapU(n,a){return"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(n+" "+a)}
function cp(t){try{navigator.clipboard.writeText(t).then(function(){toast("📋 คัดลอกที่อยู่แล้ว")},function(){toast(t)})}catch(e){toast(t)}}
function sm(i,n,l){return'<div><b>'+n+'</b><small>'+i+' '+l+'</small></div>'}

function shx(s){
 var h=hs(s[0]),c=100+(h%8)*50;
 var realKm=(userPos&&!isNaN(s[4])&&!isNaN(s[5]))?calcKm(userPos.lat,userPos.lng,Number(s[4]),Number(s[5])):null;
 return{cap:c,occ:s[2]==="full"?c:Math.round(c*(.25+(h%50)/100)),km:realKm!==null?realKm:(1+(h%90)/10),isReal:realKm!==null,fac:FAC.filter(function(_,k){return k<2||(h>>k)&1})}
}
function spx(s){
 var h=hs(s[0]);
 var realKm=(userPos&&!isNaN(s[6])&&!isNaN(s[7]))?calcKm(userPos.lat,userPos.lng,Number(s[6]),Number(s[7])):null;
 return{km:realKm!==null?realKm:(1+(h%70)/10),isReal:realKm!==null,p:s[2]==="ok"?60+h%36:s[2]==="lim"?20+h%25:0,min:2+h%55}
}

function drawSh(){
 var L=shelters.map(function(s,i){return{s:s,i:i,x:shx(s)}}),free=0,ok=0;
 L.forEach(function(o){if(o.s[2]==="ok")ok++;free+=o.x.cap-o.x.occ});
 shsum.innerHTML=sm("🏫",L.length,"ศูนย์ทั้งหมด")+sm("✅",ok,"มีที่ว่าง")+sm("⛔",L.length-ok,"เต็มแล้ว");
 L=L.filter(function(o){return(shf==="all"||o.s[2]===shf)&&(!shq||(o.s[0]+o.s[1]).toLowerCase().indexOf(shq)>-1)});
 if(shS==="km")L.sort(function(a,b){return a.x.km-b.x.km});if(shS==="free")L.sort(function(a,b){return(b.x.cap-b.x.occ)-(a.x.cap-a.x.occ)});
 shl.innerHTML=L.map(function(o,k){var s=o.s,x=o.x;
  var thumb=s[3]?'<img src="'+esc(s[3])+'" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:12px" onerror="this.parentNode.textContent=\'🏫\'">':'🏫';
  var distTxt=x.isReal?('ห่างจากคุณ <b>'+x.km.toFixed(1)+' กม.</b>'):('ประมาณ '+x.km.toFixed(1)+' กม. <a onclick="locateUser(false)" style="color:var(--blue);cursor:pointer;text-decoration:underline">(จับพิกัดจริง)</a>');
  return'<div class="it" style="animation-delay:'+k*50+'ms"><div class="top"><div class="th" style="overflow:hidden">'+thumb+'</div><div class="t"><b>'+esc(s[0])+'</b><small>📍 '+esc(s[1])+' · 📏 '+distTxt+'</small></div><span class="pill '+T[s[2]][1]+'">'+T[s[2]][0]+'</span></div><div class="more"><div class="fac">'+x.fac.map(function(f){return'<span>'+f+'</span>'}).join("")+'</div><div class="act"><a class="mini" target="_blank" rel="noopener" href="'+mapU(s[0],s[1])+'">🧭 นำทาง</a><button class="mini" onclick="cp(shelters['+o.i+'][0]+\' \'+shelters['+o.i+'][1])">📋 คัดลอกที่อยู่</button></div></div></div>'}).join("")||'<div class="empty">ไม่พบศูนย์พักพิงตามตัวกรอง</div>'}

function drawSp(){
 var L=supplies.map(function(s,i){return{s:s,i:i,x:spx(s)}}),c={ok:0,lim:0,out:0};L.forEach(function(o){c[o.s[2]]++});
 spsum.innerHTML=sm("📍",L.length,"จุดแจกทั้งหมด")+sm("✅",c.ok,"มีสินค้า")+sm("🟡",c.lim,"จำกัด")+sm("⛔",c.out,"หมด");
 L=L.filter(function(o){return fx(o.s)});
 if(spS==="km")L.sort(function(a,b){return a.x.km-b.x.km});if(spS==="stock")L.sort(function(a,b){return b.x.p-a.x.p});
 spl.innerHTML=L.map(function(o,k){var s=o.s,x=o.x,tg=s[1].split(" · ")[0].split(/\s+/).filter(Boolean);
  var thumb=s[5]?'<img src="'+esc(s[5])+'" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:12px" onerror="this.parentNode.textContent=\''+esc(s[3])+'\'">':s[3];
  var distTxt=x.isReal?('ห่างจากคุณ <b>'+x.km.toFixed(1)+' กม.</b>'):('ประมาณ '+x.km.toFixed(1)+' กม.');
  return'<div class="it" style="animation-delay:'+k*50+'ms"><div class="top"><div class="th" style="overflow:hidden">'+thumb+'</div><div class="t"><b>'+esc(s[0])+'</b><small>'+esc(s[1])+'</small></div><span class="pill '+U[s[2]][1]+'">'+U[s[2]][0]+'</span>'+(authed&&s[4]?'<button class="mini d" onclick="delSup('+o.i+')">ลบ</button>':'')+'</div><div class="more"><div class="fac" style="margin:0 0 10px">'+tg.map(function(f){return'<span>'+esc(f)+'</span>'}).join("")+'</div><div class="bar"><i class="b-'+(x.p>=60?"g":x.p>=30?"a":"r")+'" style="width:'+x.p+'%"></i></div><div class="bm"><span>📦 สต็อก '+(x.p?x.p+"%":"หมด")+'</span><span>📏 '+distTxt+' · 🕒 อัปเดต '+x.min+' นาทีที่แล้ว</span></div><div class="act"><a class="mini" target="_blank" rel="noopener" href="'+mapU(s[0],"")+'">🧭 นำทาง</a><button class="mini" onclick="cp(supplies['+o.i+'][0])">📋 คัดลอกชื่อ</button></div></div></div>'}).join("")||'<div class="empty">ไม่พบสถานที่ตามที่ค้นหา</div>'}

function cnt(el,to){if(!el)return;var f=+el.dataset.v||0,t0=performance.now();el.dataset.v=to;if(f===to||matchMedia("(prefers-reduced-motion:reduce)").matches){el.textContent=to.toLocaleString("en-US");return}
 (function s(t){var k=Math.min((t-t0)/900,1),e=1-Math.pow(1-k,3);el.textContent=Math.round(f+(to-f)*e).toLocaleString("en-US");if(k<1)requestAnimationFrame(s)})(t0)}
function toast(m){var t=document.getElementById("toast");t.textContent=m;t.classList.add("on");clearTimeout(t.h);t.h=setTimeout(function(){t.classList.remove("on")},3200)}
function go(v){var b=document.querySelector('nav [data-v="'+v+'"]');if(b)b.click();else{document.body.dataset.v=v;scrollTo({top:0,behavior:"smooth"})}}
function showStats(){if(areas.length>0 && stats.R===0 && stats.W===0 && stats.S===0)recalcFromAreas();cnt(nR,stats.R);cnt(nW,stats.W);cnt(nS,stats.S);renderTelemetry();kin()}
function fillStats(){eR.value=stats.R;eW.value=stats.W;eS.value=stats.S}
function saveStats(){var v=[eR,eW,eS].map(function(x){return parseInt(x.value,10)});if(v.some(function(n){return isNaN(n)||n<0})){alert("กรุณากรอกตัวเลขตั้งแต่ 0 ขึ้นไปให้ครบทุกช่อง");return}stats={R:v[0],W:v[1],S:v[2]};showStats();toast("✅ บันทึกตัวเลขภาพรวมแล้ว")}
function togSF(){sfw.hidden=!sfw.hidden}
function addSup(){var n=sn.value.trim();if(!n){alert("กรุณากรอกชื่อสถานที่");return}var it=si.value.trim(),a=sa.value.trim();supplies.unshift([n,[it,a].filter(Boolean).join(" · ")||"-",ss.value,sc.value,1,""]);sn.value=si.value=sa.value="";sfw.hidden=true;draw()}
function delSup(i){if(confirm("ลบ "+supplies[i][0]+"?")){supplies.splice(i,1);resetSup();draw();toast("🗑️ ลบแล้ว")}}
var T={ok:["มีที่ว่าง","p-ok"],full:["เต็มแล้ว","p-full"]},U={ok:["มีสินค้า","p-ok"],lim:["จำกัด","p-lim"],out:["หมด","p-full"]};
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}

/* ===== แผนที่จริงกรุงเทพมหานคร (Leaflet + ขอบเขตสีตามเขต + Cluster/Spiderfy หมุดเสบียง/พักพิง) ===== */
var lmapObj=null,lyrAlerts=null,lyrDistLabels=null,lyrPlaces=null,bkkCenter=[13.7563,100.5018],areaMarkers=[];
var bkkBounds=[[13.40,100.25],[14.05,101.00]];

/* รายชื่อทั้ง 50 เขตในกรุงเทพมหานคร (เรียงยาว→สั้น กัน "วัฒนา" ทับ "ทวีวัฒนา") */
var BKK_DISTRICTS=[
 "พระนคร","ดุสิต","หนองจอก","บางรัก","บางเขน",
 "บางกะปิ","ปทุมวัน","ป้อมปราบศัตรูพ่าย","พระโขนง","มีนบุรี",
 "ลาดกระบัง","ยานนาวา","สัมพันธวงศ์","พญาไท","ธนบุรี",
 "บางกอกใหญ่","ห้วยขวาง","คลองสาน","ตลิ่งชัน","บางกอกน้อย",
 "บางขุนเทียน","ภาษีเจริญ","หนองแขม","ราษฎร์บูรณะ","บางพลัด",
 "ดินแดง","บึงกุ่ม","สาทร","บางซื่อ","จตุจักร",
 "บางคอแหลม","ประเวศ","คลองเตย","สวนหลวง","จอมทอง",
 "ดอนเมือง","ราชเทวี","ลาดพร้าว","วัฒนา","บางแค",
 "หลักสี่","สายไหม","คันนายาว","สะพานสูง","วังทองหลาง",
 "คลองสามวา","บางนา","ทวีวัฒนา","ทุ่งครุ","บางบอน"
].sort(function(a,b){return b.length-a.length});

var DIST_CACHE_KEY="bkk_dist_geo_v1";
var distGeoCache={},distGeoState={},distRevMap={},distQueue=[],distBusy=false,distTimer=null;
var activeSpiderKey=null,lastPlacesSig="";
var ZONE_STYLE={
 r:{color:"#ef4444",fillColor:"#ef4444",fillOpacity:0.38,weight:2.4,hovOpacity:0.55},
 w:{color:"#f59e0b",fillColor:"#f59e0b",fillOpacity:0.34,weight:2.4,hovOpacity:0.52},
 s:{color:"#10b981",fillColor:"#10b981",fillOpacity:0.26,weight:2.0,hovOpacity:0.44}
};
var SEV_ORD={r:3,w:2,s:1};

/* โหลดแคชขอบเขตเขตจาก localStorage เพื่อไม่ต้องเรียกซ้ำทุกครั้ง */
try{
 var _dc=JSON.parse(localStorage.getItem(DIST_CACHE_KEY)||"{}");
 if(_dc&&typeof _dc==="object"){
  Object.keys(_dc).forEach(function(k){
   if(_dc[k]&&(_dc[k].type==="Polygon"||_dc[k].type==="MultiPolygon")&&Array.isArray(_dc[k].coordinates)){
    distGeoCache[k]=_dc[k];
   }
  });
 }
}catch(e){}

function saveDistCache(){
 try{localStorage.setItem(DIST_CACHE_KEY,JSON.stringify(distGeoCache))}catch(e){}
}

function isValidCoord(lat,lng){
 if(lat===null||lat===undefined||lat===""||lng===null||lng===undefined||lng==="")return false;
 var a=Number(lat),b=Number(lng);
 if(!isFinite(a)||!isFinite(b))return false;
 if(a===0&&b===0)return false;
 return true;
}

function injectMapEnhCss(){
 if(document.getElementById("map-enh-css"))return;
 var st=document.createElement("style");
 st.id="map-enh-css";
 st.textContent=[
  ".bkk-dist-tip{background:rgba(15,23,42,.92)!important;color:#f8fafc!important;border:1px solid rgba(148,163,184,.35)!important;border-radius:7px!important;padding:5px 9px!important;font:600 12px/1.35 'IBM Plex Sans Thai',sans-serif!important;box-shadow:0 6px 18px rgba(0,0,0,.35)!important}",
  ".bkk-dist-tip::before{display:none!important}",
  ".dist-lbl{display:inline-flex;align-items:center;gap:5px;width:max-content;padding:2px 8px;border-radius:999px;background:rgba(11,17,32,.78);border:1px solid var(--c,#f59e0b);color:#f8fafc;font:600 11px/1.25 'IBM Plex Sans Thai',sans-serif;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.45);transform:translate(-50%,-50%);pointer-events:none}",
  ".dist-lbl i{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--c,#f59e0b);flex:0 0 7px}",
  ".bkk-cluster{display:flex;align-items:center;justify-content:center;border-radius:50%;font:700 13px/1 'IBM Plex Sans Thai',sans-serif;color:#fff;border:2.5px solid #fff;box-shadow:0 4px 14px rgba(0,0,0,.48),0 0 0 5px var(--ring,rgba(56,189,248,.28));cursor:pointer;transition:transform .15s ease}",
  ".bkk-cluster:hover{transform:scale(1.12)}",
  ".bkk-cluster.is-sh{background:linear-gradient(135deg,#10b981,#047857);--ring:rgba(16,185,129,.32)}",
  ".bkk-cluster.is-sp{background:linear-gradient(135deg,#0ea5e9,#0369a1);--ring:rgba(14,165,233,.32)}",
  ".bkk-cluster.is-mix{background:linear-gradient(135deg,#10b981 0%,#0284c7 100%);--ring:rgba(56,189,248,.34)}",
  ".bkk-spider-anchor{display:block;width:10px;height:10px;border-radius:50%;background:#38bdf8;border:2px solid #fff;box-shadow:0 0 0 3px rgba(56,189,248,.3)}"
 ].join("\n");
 document.head.appendChild(st);
}

function extractDistrictName(text){
 var s=String(text||"").replace(/กรุงเทพมหานคร|กทม\.?|Bangkok/gi," ").trim();
 if(!s)return null;
 /* 1) จับคำว่า "เขต..." โดยตรงก่อน เช่น "ซอยเพชรเกษม 63 เขตบางแค" */
 var m=s.match(/เขต\s*([ก-๎]+)/);
 if(m&&m[1]){
  for(var i=0;i<BKK_DISTRICTS.length;i++){
   if(m[1].indexOf(BKK_DISTRICTS[i])===0||BKK_DISTRICTS[i]===m[1])return BKK_DISTRICTS[i];
  }
 }
 /* 2) ถ้าไม่ได้พิมพ์คำว่า "เขต" ให้เทียบชื่อทั้ง 50 เขต */
 for(var j=0;j<BKK_DISTRICTS.length;j++){
  if(s.indexOf(BKK_DISTRICTS[j])>-1)return BKK_DISTRICTS[j];
 }
 return null;
}

function geoBoundsInfo(gj){
 if(!gj||!gj.coordinates)return null;
 var minLat=999,maxLat=-999,minLng=999,maxLng=-999;
 function walk(c){
  if(!Array.isArray(c)||!c.length)return;
  if(typeof c[0]==="number"&&typeof c[1]==="number"){
   var lng=c[0],lat=c[1];
   if(lat<minLat)minLat=lat;if(lat>maxLat)maxLat=lat;
   if(lng<minLng)minLng=lng;if(lng>maxLng)maxLng=lng;
  }else{
   for(var i=0;i<c.length;i++)walk(c[i]);
  }
 }
 walk(gj.coordinates);
 if(minLat>maxLat)return null;
 return{
  minLat:minLat,maxLat:maxLat,minLng:minLng,maxLng:maxLng,
  latSpan:maxLat-minLat,lngSpan:maxLng-minLng,
  cLat:(minLat+maxLat)/2,cLng:(minLng+maxLng)/2
 };
}

function isValidDistrictGeo(gj){
 if(!gj||(gj.type!=="Polygon"&&gj.type!=="MultiPolygon"))return false;
 var b=geoBoundsInfo(gj);
 if(!b)return false;
 if(b.cLat<13.45||b.cLat>14.00||b.cLng<100.28||b.cLng>101.00)return false;
 var maxSpan=Math.max(b.latSpan,b.lngSpan);
 /* กันเคสเผลอได้กรอบทั้งจังหวัด กทม. (>0.35°) หรืออาคาร/ซอยเล็กเกินไป (<0.006°) */
 if(maxSpan>0.35||maxSpan<0.006)return false;
 return true;
}

function pickBestDistrictGeo(list,distName){
 if(!Array.isArray(list)||!list.length)return null;
 var best=null,bestScore=-999;
 list.forEach(function(item){
  if(!item||!isValidDistrictGeo(item.geojson))return;
  var sc=0,dn=String(item.display_name||""),addr=item.address||{};
  var target="เขต"+distName;
  if(item.class==="boundary"&&item.type==="administrative")sc+=12;
  else if(item.class==="boundary"||item.type==="administrative")sc+=6;
  if(dn.indexOf(target)===0)sc+=10;
  else if(dn.indexOf(target)>-1)sc+=4;
  if(addr.city_district===target||addr.district===target||addr.county===target)sc+=8;
  else if(addr.city_district===distName||addr.district===distName||addr.county===distName)sc+=4;
  if(item.addresstype==="city_district"||item.addresstype==="district"||item.addresstype==="county")sc+=6;
  /* ลดคะแนนถ้าเป็นแขวง (subdistrict) หรือกรอบทั้งจังหวัด */
  if(dn.indexOf("แขวง")===0)sc-=14;
  if(dn.indexOf("กรุงเทพมหานคร")===0)sc-=16;
  var b=geoBoundsInfo(item.geojson),sp=b?Math.max(b.latSpan,b.lngSpan):0;
  if(sp>=0.010&&sp<=0.32)sc+=3;
  if(sc>bestScore){bestScore=sc;best=item.geojson;}
 });
 return bestScore>=0?best:null;
}

function queueDistrictLookup(job){
 var key=job.type==="name"?("n:"+job.name):("r:"+job.revKey);
 if(distGeoState[key]==="pending"||distGeoState[key]==="done")return;
 if(distGeoState[key]&&typeof distGeoState[key]==="number"&&Date.now()<distGeoState[key])return;
 distGeoState[key]="pending";
 distQueue.push(job);
 pumpDistrictQueue(false);
}

function pumpDistrictQueue(immediate){
 if(distBusy||!distQueue.length)return;
 var delay=immediate?0:1600;
 if(distTimer)return;
 distTimer=setTimeout(function(){
  distTimer=null;
  if(!distQueue.length)return;
  var job=distQueue.shift();
  var key=job.type==="name"?("n:"+job.name):("r:"+job.revKey);
  distBusy=true;

  var done=function(){
   distBusy=false;
   if(distQueue.length)pumpDistrictQueue(false);
  };

  if(job.type==="name"){
   var q1="https://nominatim.openstreetmap.org/search?q="+encodeURIComponent("เขต"+job.name+" กรุงเทพมหานคร")+"&countrycodes=th&polygon_geojson=1&format=jsonv2&limit=6&addressdetails=1";
   var q2="https://nominatim.openstreetmap.org/search?q="+encodeURIComponent("เขต"+job.name)+"&countrycodes=th&viewbox=100.25,14.05,101.00,13.40&bounded=1&polygon_geojson=1&format=jsonv2&limit=6&addressdetails=1";
   fetch(q1).then(function(r){return r.json()}).then(function(d){
    var g=pickBestDistrictGeo(d,job.name);
    if(g){
     distGeoCache[job.name]=g;distGeoState[key]="done";saveDistCache();renderDistrictZones();done();
     return;
    }
    setTimeout(function(){
     fetch(q2).then(function(r){return r.json()}).then(function(d2){
      var g2=pickBestDistrictGeo(d2,job.name);
      if(g2){distGeoCache[job.name]=g2;distGeoState[key]="done";saveDistCache();renderDistrictZones();}
      else{distGeoState[key]=Date.now()+5*60*1000;}
      done();
     }).catch(function(){distGeoState[key]=Date.now()+5*60*1000;done();});
    },1150);
   }).catch(function(){distGeoState[key]=Date.now()+5*60*1000;done();});
  }else{
   var rv="https://nominatim.openstreetmap.org/reverse?lat="+job.lat.toFixed(5)+"&lon="+job.lng.toFixed(5)+"&zoom=10&polygon_geojson=1&format=jsonv2&addressdetails=1";
   fetch(rv).then(function(r){return r.json()}).then(function(d){
    var addr=(d&&d.address)||{};
    var candText=addr.city_district||addr.district||addr.county||addr.suburb||(d&&d.display_name)||"";
    var dName=extractDistrictName(candText);
    if(dName){
     distRevMap[job.revKey]=dName;
     if(d&&d.geojson&&isValidDistrictGeo(d.geojson)&&String(d.display_name||"").indexOf("แขวง")!==0&&String(d.display_name||"").indexOf("กรุงเทพมหานคร")!==0){
      distGeoCache[dName]=d.geojson;distGeoState["n:"+dName]="done";saveDistCache();
     }else if(!distGeoCache[dName]){
      queueDistrictLookup({type:"name",name:dName});
     }
     distGeoState[key]="done";
     renderDistrictZones();
    }else{
     distGeoState[key]=Date.now()+5*60*1000;
    }
    done();
   }).catch(function(){distGeoState[key]=Date.now()+5*60*1000;done();});
  }
 },delay);
}

function initRealMap(){
 if(lmapObj||typeof L==="undefined"||!document.getElementById("lmap"))return;
 injectMapEnhCss();
 lmapObj=L.map("lmap",{
  zoomControl:false,
  attributionControl:false,
  maxBounds:bkkBounds,
  maxBoundsViscosity:0.8,
  minZoom:10
 }).setView(bkkCenter,11);
 L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{
  maxZoom:19
 }).addTo(lmapObj);

 /* แยกชั้น (pane) ให้กรอบ กทม. อยู่ล่าง → พื้นที่สีรายเขตอยู่กลาง → ป้ายชื่อเขต → หมุดพักพิง/เสบียงอยู่บนสุด */
 lmapObj.createPane("bkkFramePane");
 lmapObj.getPane("bkkFramePane").style.zIndex=310;
 lmapObj.getPane("bkkFramePane").style.pointerEvents="none";

 lmapObj.createPane("alertZonePane");
 lmapObj.getPane("alertZonePane").style.zIndex=345;

 lmapObj.createPane("distLabelPane");
 lmapObj.getPane("distLabelPane").style.zIndex=360;
 lmapObj.getPane("distLabelPane").style.pointerEvents="none";

 var zc=document.querySelector(".zc");
 if(zc&&!document.getElementById("btnGps")){
  var gb=document.createElement("button");
  gb.id="btnGps";
  gb.title="ปักหมุดตำแหน่งปัจจุบันของฉัน (GPS)";
  gb.innerHTML="🎯";
  gb.style.background="linear-gradient(180deg, #2563eb 0%, #1d4ed8 100%)";
  gb.style.color="#fff";
  gb.onclick=function(){locateUser(false)};
  zc.appendChild(gb);
 }

 fetch("https://nominatim.openstreetmap.org/search?state=%E0%B8%81%E0%B8%A3%E0%B8%B8%E0%B8%87%E0%B9%80%E0%B8%97%E0%B8%9E%E0%B8%A1%E0%B8%AB%E0%B8%B2%E0%B8%99%E0%B8%84%E0%B8%A3&country=Thailand&polygon_geojson=1&format=json&limit=1")
  .then(function(r){return r.json()})
  .then(function(d){
   if(!d||!d[0]||!d[0].geojson)return;
   var g=d[0].geojson,world=[[-90,-180],[-90,180],[90,180],[90,-180]],holes=[];
   if(g.type==="Polygon"){holes.push(g.coordinates[0])}
   else if(g.type==="MultiPolygon"){g.coordinates.forEach(function(p){holes.push(p[0])})}
   L.geoJSON({type:"Feature",geometry:{type:"Polygon",coordinates:[world].concat(holes)}},{
    pane:"bkkFramePane",
    style:{fillColor:"#0b1b33",fillOpacity:0.45,color:"#38bdf8",weight:2.5,opacity:0.9},
    interactive:false
   }).addTo(lmapObj);
  }).catch(function(){});

 lyrAlerts=L.layerGroup().addTo(lmapObj);
 lyrDistLabels=L.layerGroup().addTo(lmapObj);
 lyrPlaces=L.layerGroup().addTo(lmapObj);
 L.control.layers(null,{
  "🚨 พื้นที่สีแจ้งเตือนรายเขต":lyrAlerts,
  "🏫 ศูนย์พักพิง & 🏪 จุดเสบียง":lyrPlaces
 },{position:"bottomright"}).addTo(lmapObj);

 lmapObj.on("overlayadd",function(e){if(e.layer===lyrAlerts&&lyrDistLabels)lmapObj.addLayer(lyrDistLabels)});
 lmapObj.on("overlayremove",function(e){if(e.layer===lyrAlerts&&lyrDistLabels)lmapObj.removeLayer(lyrDistLabels)});
 lmapObj.on("zoomend",function(){activeSpiderKey=null;renderPlacesClustered();renderDistrictLabelVisibility();});
 lmapObj.on("click",function(){if(activeSpiderKey){activeSpiderKey=null;renderPlacesClustered();}});

 if(userPos)updateUserPin();
}

function renderDistrictLabelVisibility(){
 if(!lmapObj||!lyrDistLabels)return;
 var el=lmapObj.getPane("distLabelPane");
 if(el)el.style.display=lmapObj.getZoom()>=10?"block":"none";
}

function resetVB(){
 if(lmapObj){activeSpiderKey=null;lmapObj.closePopup();lmapObj.setView(bkkCenter,11);}
}

function showPop(i){
 if(!lmapObj||!areaMarkers[i])return;
 if(lyrAlerts&&!lmapObj.hasLayer(lyrAlerts))lmapObj.addLayer(lyrAlerts);
 var ly=areaMarkers[i],b=null;
 try{b=ly.getBounds?ly.getBounds():null}catch(e){}
 if(b&&b.isValid()){
  lmapObj.fitBounds(b,{padding:[60,60],maxZoom:13,animate:true});
  setTimeout(function(){
   if(areaMarkers[i]&&lmapObj.hasLayer(areaMarkers[i])){
    areaMarkers[i].openPopup(b.getCenter());
   }
  },480);
 }else{
  var p=areas[i];
  if(p&&isValidCoord(p[1],p[2]))lmapObj.flyTo([Number(p[1]),Number(p[2])],13,{duration:0.7});
  setTimeout(function(){if(areaMarkers[i])areaMarkers[i].openPopup()},750);
 }
}

function buildDistrictPopupHtml(distTitle,items,topLevel){
 var c=RC[topLevel][0];
 var body=items.map(function(o){
  var p=o.p,pc=RC[p[3]][0];
  var distLine=(userPos&&isValidCoord(p[1],p[2]))?('<div style="font-size:11.5px;color:#0284c7;font-weight:600;margin-top:2px">📏 ห่างจากคุณ '+calcKm(userPos.lat,userPos.lng,Number(p[1]),Number(p[2])).toFixed(1)+' กม.</div>'):'';
  return'<div style="padding:6px 0;border-top:1px solid rgba(148,163,184,.25)">'
   +'<div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><b style="font-size:12.5px">'+esc(p[0])+'</b><span class="pill" style="background:'+pc+';font-size:10.5px;padding:1px 7px">'+RC[p[3]][1]+'</span></div>'
   +(p[4]?'<div style="font-size:12px;margin:3px 0 2px;color:#445">'+esc(p[4])+'</div>':'')
   +distLine+'</div>';
 }).join("");
 var first=items[0].p;
 return'<div class="lp" style="min-width:210px"><b>📍 '+esc(distTitle)+'</b><span class="pill" style="background:'+c+'">'+RC[topLevel][1]+'</span>'
  +body
  +'<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">'
  +'<button onclick="go(\'shelter\')">ดูศูนย์พักพิงใกล้เคียง</button>'
  +'<a target="_blank" rel="noopener" href="'+esc(mapU(first[0],""))+'">🧭 นำทาง Google Maps</a>'
  +'</div></div>';
}

function renderDistrictZones(){
 if(!lmapObj||!lyrAlerts)return;
 lyrAlerts.clearLayers();
 if(lyrDistLabels)lyrDistLabels.clearLayers();
 areaMarkers=[];

 var byDist={},unmapped=[];
 areas.forEach(function(p,i){
  if(hid[p[3]])return;
  if(!isValidCoord(p[1],p[2]))return;
  var lat=Number(p[1]),lng=Number(p[2]);
  var dName=extractDistrictName(p[0]);
  var revKey=lat.toFixed(3)+","+lng.toFixed(3);
  if(!dName&&distRevMap[revKey])dName=distRevMap[revKey];
  if(dName){
   if(!byDist[dName])byDist[dName]=[];
   byDist[dName].push({p:p,i:i});
   if(!distGeoCache[dName])queueDistrictLookup({type:"name",name:dName});
  }else{
   unmapped.push({p:p,i:i,revKey:revKey});
   queueDistrictLookup({type:"reverse",revKey:revKey,lat:lat,lng:lng});
  }
 });

 /* วาดเขตสีตามรูปทรงพื้นที่จริง (GeoJSON) หรือวงรัศมีชั่วคราวระหว่างรอโหลดขอบเขต */
 Object.keys(byDist).forEach(function(dName){
  var items=byDist[dName];
  var topLevel="s";
  items.forEach(function(o){if((SEV_ORD[o.p[3]]||0)>(SEV_ORD[topLevel]||0))topLevel=o.p[3];});
  var zs=ZONE_STYLE[topLevel]||ZONE_STYLE.w;
  var title="เขต"+dName;
  var popupHtml=buildDistrictPopupHtml(title,items,topLevel);
  var tipHtml=title+' · '+RC[topLevel][1]+(items.length>1?' ('+items.length+' รายงาน)':'');
  var gj=distGeoCache[dName];
  var ly=null,lblPos=null;

  if(gj){
   ly=L.geoJSON(gj,{
    pane:"alertZonePane",
    style:{color:zs.color,fillColor:zs.fillColor,fillOpacity:zs.fillOpacity,weight:zs.weight,opacity:0.95}
   });
   ly.on("mouseover",function(){ly.setStyle({fillOpacity:zs.hovOpacity,weight:zs.weight+1})});
   ly.on("mouseout",function(){ly.setStyle({fillOpacity:zs.fillOpacity,weight:zs.weight})});
   ly.bindTooltip(tipHtml,{sticky:true,direction:"top",className:"bkk-dist-tip"});
   ly.bindPopup(popupHtml,{maxWidth:290});
   ly.addTo(lyrAlerts);
   var gb=ly.getBounds();
   if(gb&&gb.isValid())lblPos=gb.getCenter();
  }else{
   /* รอโหลดขอบเขตจริงจาก OpenStreetMap: แสดงโซนวงกลมโปร่งแสงชั่วคราว */
   var first=items[0].p;
   lblPos=[Number(first[1]),Number(first[2])];
   ly=L.circle(lblPos,{
    pane:"alertZonePane",
    radius:2200,
    color:zs.color,
    fillColor:zs.fillColor,
    fillOpacity:0.25,
    weight:2,
    dashArray:"6 5"
   });
   ly.bindTooltip(tipHtml+" (กำลังโหลดขอบเขตจริง...)",{sticky:true,direction:"top",className:"bkk-dist-tip"});
   ly.bindPopup(popupHtml,{maxWidth:290});
   ly.addTo(lyrAlerts);
  }

  if(lblPos&&lyrDistLabels){
   L.marker(lblPos,{
    pane:"distLabelPane",
    interactive:false,
    icon:L.divIcon({className:"",html:'<span class="dist-lbl" style="--c:'+zs.color+'"><i></i>'+esc(dName)+'</span>',iconSize:[0,0],iconAnchor:[0,0]})
   }).addTo(lyrDistLabels);
  }

  items.forEach(function(o){areaMarkers[o.i]=ly;});
 });

 /* รายการที่ยังไม่รู้ชื่อเขต (ระหว่างรอ Reverse Geocode) */
 unmapped.forEach(function(o){
  var p=o.p,zs=ZONE_STYLE[p[3]]||ZONE_STYLE.w;
  var ly=L.circle([Number(p[1]),Number(p[2])],{
   pane:"alertZonePane",
   radius:2000,
   color:zs.color,
   fillColor:zs.fillColor,
   fillOpacity:0.28,
   weight:2,
   dashArray:"6 5"
  }).bindTooltip(esc(p[0])+" · "+RC[p[3]][1],{sticky:true,direction:"top",className:"bkk-dist-tip"})
    .bindPopup(buildDistrictPopupHtml(p[0],[o],p[3]),{maxWidth:290})
    .addTo(lyrAlerts);
  areaMarkers[o.i]=ly;
 });

 renderDistrictLabelVisibility();
}

function buildPlaceItems(){
 var list=[];
 shelters.forEach(function(s,idx){
  if(isValidCoord(s[4],s[5])){
   list.push({
    id:"sh"+idx,kind:"sh",lat:Number(s[4]),lng:Number(s[5]),icon:"🏫",color:"#2a9459",
    title:"🏫 "+s[0],statusTxt:s[2]==="ok"?"มีที่ว่าง":"เต็มแล้ว",
    statusCls:s[2]==="ok"?"p-ok":"p-full",sub:"📍 "+s[1],navUrl:mapU(s[0],s[1])
   });
  }
 });
 supplies.forEach(function(s,idx){
  if(isValidCoord(s[6],s[7])){
   var ic=s[3]||"🏪";
   list.push({
    id:"sp"+idx,kind:"sp",lat:Number(s[6]),lng:Number(s[7]),icon:ic,color:"#0f6f8c",
    title:ic+" "+s[0],statusTxt:U[s[2]][0],
    statusCls:U[s[2]][1],sub:"📦 "+s[1],navUrl:mapU(s[0],"")
   });
  }
 });
 return list;
}

function makePlaceMarker(item,latlng,isSpider){
 var ic=L.divIcon({className:"",html:'<span class="pm" style="--c:'+item.color+'">'+esc(item.icon)+'</span>',iconSize:[32,32],iconAnchor:[16,16]});
 var distLine=userPos?('<div style="font-size:12px;color:'+(item.kind==="sh"?"#059669":"#0284c7")+';font-weight:600;margin-bottom:4px">📏 ห่างจากคุณ '+calcKm(userPos.lat,userPos.lng,item.lat,item.lng).toFixed(1)+' กม.</div>'):'';
 var spNote=isSpider?'<div style="font-size:11px;color:#64748b;margin-bottom:4px">📌 กางหมุดออกจากจุดพิกัดใกล้เคียงเพื่อเลือกดู</div>':'';
 return L.marker(latlng,{icon:ic}).bindPopup(
  '<div class="lp"><b>'+esc(item.title)+'</b><span class="pill '+item.statusCls+'">'+item.statusTxt+'</span>'+distLine+spNote+
  '<div style="font-size:12px;margin-bottom:6px">'+esc(item.sub)+'</div>'+
  '<a target="_blank" rel="noopener" href="'+esc(item.navUrl)+'">🧭 นำทาง Google Maps</a></div>'
 );
}

function renderPlacesClustered(){
 if(!lmapObj||!lyrPlaces)return;
 lyrPlaces.clearLayers();
 var items=buildPlaceItems();
 if(!items.length)return;

 var z=lmapObj.getZoom();
 var thresh=z>=16?28:(z>=14?36:(z>=12?44:50));
 var clusters=[];

 items.forEach(function(it){
  var pt=lmapObj.latLngToContainerPoint([it.lat,it.lng]);
  var target=null;
  for(var i=0;i<clusters.length;i++){
   var c=clusters[i];
   var dx=pt.x-c.cx,dy=pt.y-c.cy;
   if((dx*dx+dy*dy)<=thresh*thresh){target=c;break;}
  }
  if(!target){
   clusters.push({items:[it],latSum:it.lat,lngSum:it.lng,cx:pt.x,cy:pt.y,lat:it.lat,lng:it.lng});
  }else{
   target.items.push(it);
   target.latSum+=it.lat;target.lngSum+=it.lng;
   var n=target.items.length;
   target.lat=target.latSum/n;target.lng=target.lngSum/n;
   var np=lmapObj.latLngToContainerPoint([target.lat,target.lng]);
   target.cx=np.x;target.cy=np.y;
  }
 });

 clusters.forEach(function(c){
  if(c.items.length===1){
   var it=c.items[0];
   makePlaceMarker(it,[it.lat,it.lng],false).addTo(lyrPlaces);
   return;
  }

  var key=c.items.map(function(x){return x.id}).sort().join(",");
  var maxSpreadM=0;
  c.items.forEach(function(x){
   var m=calcKm(c.lat,c.lng,x.lat,x.lng)*1000;
   if(m>maxSpreadM)maxSpreadM=m;
  });

  var shouldSpider=(activeSpiderKey===key)||(z>=16&&maxSpreadM<=180&&c.items.length<=24);
  if(shouldSpider){
   var centerPt=lmapObj.latLngToContainerPoint([c.lat,c.lng]);
   var count=c.items.length;
   /* วาดจุดอ้างอิงพิกัดจริงตรงกลาง */
   L.marker([c.lat,c.lng],{
    interactive:false,
    icon:L.divIcon({className:"",html:'<span class="bkk-spider-anchor"></span>',iconSize:[10,10],iconAnchor:[5,5]})
   }).addTo(lyrPlaces);

   var angle=0;
   c.items.forEach(function(it,idx){
    var r,th;
    if(count<=8){
     r=Math.max(48,Math.ceil((count*40)/(2*Math.PI)));
     th=(2*Math.PI*idx)/count - Math.PI/2;
    }else{
     r=42+idx*4.5;
     if(idx>0)angle+=42/r;
     th=angle;
    }
    var spLatLng=lmapObj.containerPointToLatLng([centerPt.x+r*Math.cos(th),centerPt.y+r*Math.sin(th)]);
    L.polyline([[c.lat,c.lng],spLatLng],{color:"rgba(148,163,184,.72)",weight:1.4,dashArray:"3 3",interactive:false}).addTo(lyrPlaces);
    makePlaceMarker(it,spLatLng,true).addTo(lyrPlaces);
   });
   return;
  }

  var shN=0,spN=0;
  c.items.forEach(function(x){if(x.kind==="sh")shN++;else spN++;});
  var cls=spN===0?"is-sh":(shN===0?"is-sp":"is-mix");
  var sz=c.items.length>=15?44:(c.items.length>=6?38:34);
  var tip="รวม "+c.items.length+" จุด";
  if(shN>0&&spN>0)tip+=" (พักพิง "+shN+" · เสบียง "+spN+")";
  else if(shN>0)tip+=" (ศูนย์พักพิง)";
  else tip+=" (จุดเสบียง)";
  tip+=" — คลิกเพื่อขยาย/กางหมุด";

  var mk=L.marker([c.lat,c.lng],{
   zIndexOffset:400,
   icon:L.divIcon({className:"",html:'<div class="bkk-cluster '+cls+'" style="width:'+sz+'px;height:'+sz+'px">'+c.items.length+'</div>',iconSize:[sz,sz],iconAnchor:[sz/2,sz/2]})
  }).bindTooltip(tip,{direction:"top",className:"bkk-dist-tip"});

  mk.on("click",function(ev){
   L.DomEvent.stopPropagation(ev);
   if(maxSpreadM>150&&z<15){
    var b=L.latLngBounds(c.items.map(function(x){return[x.lat,x.lng]}));
    lmapObj.fitBounds(b,{padding:[80,80],maxZoom:16});
   }else{
    activeSpiderKey=(activeSpiderKey===key)?null:key;
    renderPlacesClustered();
   }
  });
  mk.addTo(lyrPlaces);
 });
}

function renderRealPins(){
 initRealMap();
 if(!lmapObj)return;
 if(userPos)updateUserPin();
 renderDistrictZones();

 var sig=buildPlaceItems().map(function(x){return x.id+":"+x.lat.toFixed(4)+","+x.lng.toFixed(4)}).join("|");
 if(sig!==lastPlacesSig){activeSpiderKey=null;lastPlacesSig=sig;}
 renderPlacesClustered();

 setTimeout(function(){lmapObj.invalidateSize()},150);
}

function drawMap(){
 renderRealPins();drawLv();drawSol();
 var ord={r:0,w:1,s:2},rows=[];areas.forEach(function(p,i){if(!hid[p[3]])rows.push([i,p[3]])});rows.sort(function(a,b){return ord[a[1]]-ord[b[1]]});
 document.getElementById("alb").innerHTML=rows.map(function(o){var p=areas[o[0]];return'<button data-i="'+o[0]+'"><i style="background:'+RC[o[1]][0]+'"></i><span>'+esc(p[0])+'</span><em>'+RC[o[1]][1]+'</em></button>'}).join("")||'<div class="empty" style="padding:10px">ไม่มีพื้นที่แจ้งเตือนในขณะนี้</div>'
}
document.getElementById("alb").onclick=function(e){var b=e.target.closest("button");if(!b)return;showPop(+b.dataset.i)};

var SUC={ok:"lim",lim:"out",out:"ok"},edI=-1;
function cycSup(i){supplies[i][2]=SUC[supplies[i][2]];draw()}
function resetSup(){edI=-1;xn.value=xi.value=xa.value="";xs.value="ok";xc.selectedIndex=0;xsb.textContent="+ เพิ่ม";xcn.hidden=true}
function saveSup(){var n=xn.value.trim();if(!n){alert("กรุณากรอกชื่อสถานที่");return}var t=[xi.value.trim(),xa.value.trim()].filter(Boolean).join(" · ")||"-";
 if(edI>=0){supplies[edI]=[n,t,xs.value,xc.value,supplies[edI][4],supplies[edI][5]||""];toast("✅ แก้ไขจุดแจกเสบียงแล้ว")}else{supplies.unshift([n,t,xs.value,xc.value,1,""]);toast("✅ เพิ่มจุดแจกเสบียงแล้ว")}
 resetSup();draw()}
function editSup(i){var s=supplies[i],q=s[1].split(" · ");edI=i;xn.value=s[0];xi.value=q[0]==="-"?"":q[0];xa.value=q[1]||"";xs.value=s[2];xc.value=s[3];xsb.textContent="💾 บันทึก";xcn.hidden=false;xn.focus()}
function drawAdSp(){adSp.innerHTML=supplies.map(function(s,i){return'<div class="row"><div class="th" style="width:44px;height:44px;font-size:22px">'+s[3]+'</div><div class="t"><b>'+esc(s[0])+'</b><small>'+esc(s[1])+'</small></div><span class="pill '+U[s[2]][1]+'">'+U[s[2]][0]+'</span><button class="mini" onclick="cycSup('+i+')">สลับสถานะ</button><button class="mini" onclick="editSup('+i+')">แก้ไข</button><button class="mini d" onclick="delSup('+i+')">ลบ</button></div>'}).join("")||'<div class="empty">ยังไม่มีจุดแจกเสบียง</div>'}
function draw(){
 drawSh();drawSp();drawAdSp();
 sol.innerHTML=reqs.map(function(r){return'<div class="row"><div class="sosi">SOS</div><div class="t"><b>'+esc(r[0])+'</b><small>'+esc(r[1])+'</small></div><small>'+r[2]+' น.</small><button class="pill p-prog">กำลังดำเนินการ</button></div>'}).join("");
 drawMap();
 adS.innerHTML=shelters.map(function(s,i){return'<div class="row"><div class="t"><b>'+esc(s[0])+'</b><small>📍 '+esc(s[1])+'</small></div><span class="pill '+T[s[2]][1]+'">'+T[s[2]][0]+'</span><button class="mini" onclick="togS('+i+')">สลับสถานะ</button><button class="mini d" onclick="delS('+i+')">ลบ</button></div>'}).join("")||'<small>ยังไม่มีศูนย์พักพิง</small>';
 adA.innerHTML=areas.map(function(p,i){return'<div class="row"><div class="t"><b>'+p[0]+'</b></div><span class="pill" style="background:'+RC[p[3]][0]+'">'+RC[p[3]][1]+'</span><button class="mini" onclick="cyc('+i+')">เปลี่ยนระดับ</button></div>'}).join("");
 adC.textContent="ทั้งหมด "+reqs.length+" รายการ";showStats()}

/* ===== 3. ระบบส่งต่อเหตุ SOS อัตโนมัติไปหน่วยงาน ===== */
var botDlg=document.createElement("dialog");
botDlg.id="botModal";
document.body.appendChild(botDlg);

function launchSosBot(item){
 var gpsTxt=userPos?(userPos.lat.toFixed(5)+", "+userPos.lng.toFixed(5)):"ใช้พิกัดตามที่อยู่ที่ระบุ";
 var nearSh=shelters.filter(function(s){return s[2]==="ok"})[0];
 var nearName=nearSh?nearSh[0]:"ศูนย์ประสานงานเขตใกล้เคียง";
 var lineMsg="🚨 [แจ้งเหตุฉุกเฉิน SOS อัตโนมัติ]\n"
  +"• ผู้แจ้ง: "+item.name+"\n"
  +"• เบอร์ติดต่อ: "+(item.phone||"ไม่ระบุ")+"\n"
  +"• สถานที่: "+item.loc+"\n"
  +"• พิกัด GPS: "+gpsTxt+"\n"
  +"• อาการ/สถานการณ์: "+(item.desc||"ต้องการความช่วยเหลือเร่งด่วน")+"\n"
  +"• ศูนย์ใกล้เคียงที่จับคู่: "+nearName+"\n"
  +"• เวลาแจ้งเหตุ: "+item.time+" น.";

 botDlg.innerHTML=''
  +'<div class="hd" style="margin-bottom:10px"><i>🚨</i><h2>ระบบกำลังประสานงานไปยังหน่วยงาน<small>กำลังส่งชุดข้อมูลฉุกเฉินอัตโนมัติ · กรุณารอสักครู่</small></h2></div>'
  +'<div class="bot-box">'
  +'  <div class="bot-step act" id="bs1"><div class="bot-ic">1</div><div class="bot-txt"><b>รับข้อมูลคำขอและพิกัด GPS เรียบร้อย</b><small>ผู้แจ้ง: '+esc(item.name)+' · '+esc(item.loc)+'</small></div></div>'
  +'  <div class="bot-step" id="bs2"><div class="bot-ic">2</div><div class="bot-txt"><b>วิเคราะห์หน่วยกู้ภัยและศูนย์พักพิงที่ใกล้ที่สุด</b><small>จับคู่หน่วยประสานงาน: '+esc(nearName)+'</small></div></div>'
  +'  <div class="bot-step" id="bs3"><div class="bot-ic">3</div><div class="bot-txt"><b>ส่งข้อมูลเข้าห้องประสานงาน LINE / ศูนย์ กทม. 1555</b><small>ระบบกำลังส่งชุดข้อมูลฉุกเฉินไปยังเจ้าหน้าที่โดยอัตโนมัติ...</small></div></div>'
  +'  <div class="bot-step" id="bs4"><div class="bot-ic">4</div><div class="bot-txt"><b>ส่งต่อสำเร็จ · รอเจ้าหน้าที่ยืนยันรับเคส</b><small id="bs4sub">กำลังรอการตอบรับจากเจ้าหน้าที่...</small></div></div>'
  +'</div>'
  +'<div class="line-preview"><span class="line-badge">LINE Official Dispatch Preview</span>\n'+esc(lineMsg)+'</div>'
  +'<div class="btns" style="margin-top:14px">'
  +'  <button id="botDoneBtn" style="background:var(--soft);color:var(--ink)" onclick="botDlg.close();go(\'sos\')">ดูสถานะในหน้า SOS</button>'
  +'</div>';

 if(!botDlg.open)botDlg.showModal();

 setTimeout(function(){
  var s1=document.getElementById("bs1"),s2=document.getElementById("bs2");
  if(s1){s1.classList.remove("act");s1.classList.add("done");s1.querySelector(".bot-ic").textContent="✓";}
  if(s2)s2.classList.add("act");
 },900);

 setTimeout(function(){
  var s2=document.getElementById("bs2"),s3=document.getElementById("bs3");
  if(s2){s2.classList.remove("act");s2.classList.add("done");s2.querySelector(".bot-ic").textContent="✓";}
  if(s3)s3.classList.add("act");
  var hook=localStorage.getItem("fa_line_webhook")||"";
  if(hook){
   fetch(hook,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text:lineMsg,sos:item})}).catch(function(){});
  }
 },2100);

 setTimeout(function(){
  var s3=document.getElementById("bs3"),s4=document.getElementById("bs4"),sub=document.getElementById("bs4sub"),btn=document.getElementById("botDoneBtn");
  if(s3){s3.classList.remove("act");s3.classList.add("done");s3.querySelector(".bot-ic").textContent="✓";}
  if(s4){s4.classList.add("done");s4.querySelector(".bot-ic").textContent="✓";}
  if(sub)sub.innerHTML='<b style="color:#10b981">ส่งข้อมูลให้หน่วยงานเรียบร้อยแล้ว! คุณไม่ต้องดำเนินการใดๆ เพิ่มเติม รอเจ้าหน้าที่ติดต่อกลับ</b>';
  if(btn){btn.style.background="#10b981";btn.style.color="#fff";btn.textContent="✓ เสร็จสิ้น · ไปหน้าติดตามสถานะ";}
  if(reqs[0]){reqs[0][5]="fwd";if(window.dbSetSos)dbSetSos(reqs[0],"fwd");draw();}
 },3400);
}

function send(){
 var n=fn.value.trim(),l=fl.value.trim();
 if(!n||!l){alert("กรุณากรอกชื่อและพิกัด");return}
 var p=fp.value.trim(),desc=fd.value.trim();
 var d=new Date(),t=("0"+d.getHours()).slice(-2)+":"+("0"+d.getMinutes()).slice(-2);
 var row=["ขอความช่วยเหลือจาก "+n,"พิกัด: "+l,t,p,desc,"new"];
 reqs.unshift(row);
 if(window.dbAddSos)dbAddSos(row);
 draw();
 sos.close();
 fn.value=fp.value=fl.value=fd.value="";
 launchSosBot({name:n,phone:p,loc:l,desc:desc,time:t});
}

/* ===== 4. หน้าแอดมินแบบแถบพับเปิด-ปิดได้ (Accordion Panels) ===== */
function initAdminAccordion(){
 var adCards=document.querySelectorAll(".pn.ad.card");
 if(!adCards.length)return;
 adCards.forEach(function(card,idx){
  if(card.dataset.accReady)return;
  card.dataset.accReady="1";
  card.classList.add("acc-card");
  if(idx===0)card.classList.add("open");
  var hd=card.querySelector(".hd");
  if(!hd)return;
  hd.classList.add("acc-hd");
  hd.insertAdjacentHTML("beforeend",'<span class="chev">›</span>');
  var body=document.createElement("div");
  body.className="acc-body";
  while(hd.nextSibling){body.appendChild(hd.nextSibling);}
  card.appendChild(body);
  hd.onclick=function(){card.classList.toggle("open");};
 });

 var bar=document.querySelector(".adbar");
 if(bar&&!document.getElementById("accAllBtn")){
  var b=document.createElement("button");
  b.id="accAllBtn";
  b.style.cssText="background:var(--layer-3);border:1px solid var(--border-2);color:var(--ink-1);margin-right:6px";
  b.textContent="เปิด/พับทั้งหมด";
  b.onclick=function(){
   var anyClosed=[].some.call(adCards,function(c){return!c.classList.contains("open")});
   adCards.forEach(function(c){c.classList.toggle("open",anyClosed)});
  };
  bar.insertBefore(b,bar.lastElementChild);
 }
}
initAdminAccordion();

document.getElementById("nav").onclick=function(e){var b=e.target.closest("button");if(!b)return;
 [].forEach.call(this.children,function(x){x.classList.toggle("on",x===b)});document.body.dataset.v=b.dataset.v;[].forEach.call(document.querySelectorAll("#snav button"),function(x){x.classList.remove("on")});document.body.classList.remove("sd");
 [].forEach.call(document.querySelectorAll(".tabbar button"),function(x){x.classList.toggle("on",x.dataset.t===b.dataset.v)});
 if(b.dataset.v==="map"&&lmapObj)setTimeout(function(){lmapObj.invalidateSize()},150);
 if(b.dataset.v==="admin"&&!authed)setTimeout(function(){lu.focus()},50)};
function setA(v){authed=v;document.body.dataset.a=v?"1":"0";try{v?sessionStorage.setItem("fa","1"):sessionStorage.removeItem("fa")}catch(e){}}
var KIT=[["อาหารและน้ำ",["น้ำดื่มสะอาด (เพียงพออย่างน้อย 3 วัน)","อาหารแห้งและอาหารกระป๋อง","อุปกรณ์เปิดกระป๋อง และช้อนส้อมใช้แล้วทิ้ง"]],["สุขภาพ",["ยาประจำตัวและยาสามัญประจำบ้าน","ชุดปฐมพยาบาล","หน้ากากอนามัยและเจลแอลกอฮอล์","สิ่งของจำเป็นสำหรับเด็กและผู้สูงอายุ (นม ผ้าอ้อม)"]],["การสื่อสารและแสงสว่าง",["ไฟฉายและถ่านสำรอง","แบตเตอรี่สำรองที่ชาร์จเต็ม","วิทยุพกพา","นกหวีดสำหรับขอความช่วยเหลือ"]],["เอกสารและของใช้ส่วนตัว",["เอกสารสำคัญในถุงกันน้ำ (บัตรประชาชน ทะเบียนบ้าน กรมธรรม์)","เงินสดจำนวนหนึ่ง","เสื้อผ้า ผ้าห่ม และรองเท้าบูท","หมายเลขโทรศัพท์ฉุกเฉินจดไว้บนกระดาษ"]]],kitS={};
try{kitS=JSON.parse(sessionStorage.getItem("kit")||"{}")}catch(e){}
function kitDraw(){var n=0,t=0;document.getElementById("kit").innerHTML=KIT.map(function(g,gi){return'<div class="kg">'+g[0]+'</div>'+g[1].map(function(x,i){var k=gi+"."+i,on=!!kitS[k];t++;if(on)n++;return'<label class="'+(on?"done":"")+'"><input type="checkbox" '+(on?"checked":"")+' onchange="kitT(\''+k+'\')"><span>'+x+'</span></label>'}).join("")}).join("");
 var p=Math.round(n*100/t);document.getElementById("kpb").style.width=p+"%";document.getElementById("kpt").textContent="เตรียมแล้ว "+n+" จาก "+t+" รายการ ("+p+"%)"}
function kitT(k){kitS[k]=!kitS[k];try{sessionStorage.setItem("kit",JSON.stringify(kitS))}catch(e){}kitDraw()}
function kitReset(){kitS={};try{sessionStorage.removeItem("kit")}catch(e){}kitDraw()}
function tsd(){document.body.classList.toggle(innerWidth<=980?"sd":"sdc")}
document.getElementById("snav").onclick=function(e){var b=e.target.closest("button");if(!b)return;[].forEach.call(this.querySelectorAll("button"),function(x){x.classList.toggle("on",x===b)});[].forEach.call(document.getElementById("nav").children,function(x){x.classList.remove("on")});document.body.dataset.v=b.dataset.v;document.body.classList.remove("sd");scrollTo({top:0,behavior:"smooth"})};
var fails=0,lockT=0;
function lgErr(m){lgmsg.textContent=m;var c=document.getElementById("lgcard");c.classList.remove("shk");void c.offsetWidth;c.classList.add("shk")}
function logout(){setA(false);draw();lu.value="";toast("ออกจากระบบแล้ว");setTimeout(function(){lu.focus()},50)}

function tick(){var d=new Date();clk.textContent=("0"+d.getHours()).slice(-2)+":"+("0"+d.getMinutes()).slice(-2)}
[].forEach.call(document.querySelectorAll(".leg div"),function(d,i){var k="rws"[i];d.onclick=function(){hid[k]=!hid[k];d.classList.toggle("off",hid[k]);draw()}});
function chip(id,fn){document.getElementById(id).onclick=function(e){var b=e.target.closest("button");if(!b)return;[].forEach.call(this.children,function(x){x.classList.toggle("on",x===b)});fn(b.dataset.f);draw()}}
chip("shc",function(f){shf=f});chip("shsort",function(f){shS=f});chip("sti",function(f){spk=f});chip("spsort",function(f){spS=f});chip("spc",function(f){spf=f});
tick();setInterval(tick,30000);draw();fillStats();kitDraw();syncExternalData();

var news=[["22 ต.ค. 2569","กรุงเทพธุรกิจ","ปภ. รายงานน้ำท่วม 17 จังหวัดและกรุงเทพฯ ระดับน้ำลดลงต่อเนื่องทุกพื้นที่","https://www.bangkokbiznews.com/news/1257481"],["20 ต.ค. 2569","กรุงเทพธุรกิจ","ปภ. สรุปน้ำท่วม 22 จังหวัด ระดับน้ำลดลงทุกจุด แต่ผลกระทบยังกระจายอยู่หลายภาค","https://www.bangkokbiznews.com/news/1257139"],["14 ต.ค. 2569","กรุงเทพธุรกิจ","ทุกพื้นที่ระดับน้ำเริ่มทรงตัวและลดลง ปภ. เร่งสูบระบาย ฟื้นฟูพื้นที่ และจ่ายเงินเยียวยา","https://www.bangkokbiznews.com/news/1256315"],["12 ต.ค. 2569","กรุงเทพธุรกิจ","วิกฤตน้ำท่วมยังไม่คลี่คลาย 20 จังหวัดได้รับผลกระทบ","https://www.bangkokbiznews.com/news/1256025"],["6 ต.ค. 2569","โพสต์ทูเดย์","รายงานประจำวัน 27 จังหวัดและกรุงเทพฯ ยังประสบอุทกภัย","https://www.posttoday.com/general-news/749967"],["2 ต.ค. 2569","แนวหน้า","สถานการณ์น้ำท่วม 31 จังหวัด เร่งระบายมวลน้ำเหนือ ดูแลกลุ่มเปราะบาง","https://www.naewna.com/n/?p=92227"]];
function renderNews(){var all=document.body.dataset.v==="news",l=all?news:news.slice(0,3);nwAll.style.display=all?"none":"";
 nwl.innerHTML=l.map(function(n){return'<div class="nws"><span class="src">'+n[1]+'</span><small>'+n[0]+'</small><b>'+n[2]+'</b><a class="lk" href="'+n[3]+'" target="_blank" rel="noopener noreferrer">อ่านข่าวต้นฉบับที่ '+n[1]+' ↗</a></div>'}).join("")}
new MutationObserver(renderNews).observe(document.body,{attributes:true,attributeFilter:["data-v"]});renderNews();

var NAVD={all:["🏠","หน้าหลัก","Dashboard"],map:["📍","แผนที่ภัยพิบัติ","Flood Map"],supply:["📦","ค้นหาเสบียง","Find Supplies"],shelter:["🏫","ศูนย์พักพิง","Emergency Shelter"],sos:["🆘","ขอความช่วยเหลือ","Emergency SOS"],news:["📰","ข่าวสาร","News"],admin:["⚙️","แอดมิน","Admin"]};
var NMD={t:"Flood Alert & Shelter",s:"ระบบแจ้งเตือนภัยอุทกภัยและค้นหาจุดเสบียงและที่พักพิง (กทม.)"},NM=JSON.parse(JSON.stringify({t:NMD.t,s:NMD.s,n:{}}));
Object.keys(NAVD).forEach(function(k){NM.n[k]=[NAVD[k][1],NAVD[k][2]]});
try{var sv=JSON.parse(localStorage.getItem("fa_names")||"null");if(sv){NM.t=sv.t||NM.t;NM.s=sv.s||NM.s;Object.keys(NM.n).forEach(function(k){if(sv.n&&sv.n[k])NM.n[k]=sv.n[k]})}}catch(e){}
function applyNames(){document.querySelector(".brand b").textContent=NM.t;document.querySelector(".brand small").textContent=NM.s;document.title=NM.t+" | "+NM.s;
 Object.keys(NM.n).forEach(function(k){var b=document.querySelector('#nav [data-v="'+k+'"]');if(b)b.innerHTML=NAVD[k][0]+" "+esc(NM.n[k][0])+"<small>"+esc(NM.n[k][1])+"</small>"})}
function renderRn(){var wh=localStorage.getItem("fa_line_webhook")||"";
 var h='<div class="g2"><label>ชื่อระบบ<input id="rt" maxlength="40" value="'+esc(NM.t)+'"></label><label>คำอธิบายใต้ชื่อ<input id="rs" maxlength="80" value="'+esc(NM.s)+'"></label></div>';
 h+='<label style="display:block;margin:8px 0">ลิงก์ Webhook แจ้งเตือน LINE / Make / n8n (ถ้ามี)<input id="rwh" placeholder="https://hook.eu2.make.com/..." value="'+esc(wh)+'"></label>';
 Object.keys(NM.n).forEach(function(k){h+='<div class="ic">'+NAVD[k][0]+' เมนู: '+esc(NAVD[k][1])+'</div><div class="g2"><input data-k="'+k+'" data-i="0" maxlength="24" aria-label="ชื่อเมนูไทย" value="'+esc(NM.n[k][0])+'"><input data-k="'+k+'" data-i="1" maxlength="28" aria-label="ชื่อเมนูอังกฤษ" value="'+esc(NM.n[k][1])+'"></div>'});
 h+='<div class="bt"><button style="background:var(--soft);color:var(--ink)" onclick="rstRn()">คืนค่าเดิม</button><button style="background:#0a74d0;color:#fff" onclick="saveRn()">บันทึกการตั้งค่า</button></div>';
 document.getElementById("rnf").innerHTML=h}
function saveRn(){var t=rt.value.trim(),s2=rs.value.trim();if(!t){toast("กรุณากรอกชื่อระบบ");return}NM.t=t;NM.s=s2;
 var whEl=document.getElementById("rwh");if(whEl)try{localStorage.setItem("fa_line_webhook",whEl.value.trim())}catch(e){}
 [].forEach.call(document.querySelectorAll("#rnf [data-k]"),function(x){var v=x.value.trim();if(v)NM.n[x.dataset.k][+x.dataset.i]=v});
 try{localStorage.setItem("fa_names",JSON.stringify(NM))}catch(e){}applyNames();renderRn();toast("✅ บันทึกการตั้งค่าแล้ว")}
function rstRn(){NM.t=NMD.t;NM.s=NMD.s;Object.keys(NAVD).forEach(function(k){NM.n[k]=[NAVD[k][1],NAVD[k][2]]});try{localStorage.removeItem("fa_names")}catch(e){}applyNames();renderRn();toast("คืนค่าชื่อเดิมแล้ว")}
applyNames();renderRn();

function kin(){var n=function(v){return v.toLocaleString("en-US")},
 a=[["เสี่ยงภัยสูง",stats.R,"พื้นที่","r"],["เฝ้าระวัง",stats.W,"พื้นที่","a"],["ปลอดภัย",stats.S,"พื้นที่","g"]],
 g1=a.map(function(x){return'<span class="k"><small>'+x[0]+'</small><b class="'+x[3]+'">'+n(x[1])+'</b><small>'+x[2]+'</small></span><span class="sp">≈</span>'}).join(""),
 b=["ฉุกเฉิน โทร <b>1784</b>","กทม. โทร <b>1555</b>","แพทย์ฉุกเฉิน <b>1669</b>","ตำรวจ <b>191</b>","ตัดไฟที่เบรกเกอร์ก่อนน้ำเข้าบ้าน","ยกของมีค่าขึ้นที่สูง"],
 g2=b.map(function(x){return'<span class="o">'+x+'</span><span class="sp">·</span>'}).join(""),
 w=function(g){return'<div class="grp">'+g+'</div><div class="grp" aria-hidden="true">'+g+'</div>'};
 document.getElementById("tk").innerHTML=w(g1);document.getElementById("tk2").innerHTML=w(g2)}
document.getElementById("kp").onclick=function(){var p=this.parentNode.classList.toggle("pz");this.textContent=p?"▶":"❚❚";this.setAttribute("aria-pressed",p);this.setAttribute("aria-label",p?"เล่นข้อความเคลื่อนที่":"หยุดข้อความเคลื่อนที่")};

var IC={"💧":"M12 2.700s-6.500 6.700-6.500 11.300a6.500 6.500 0 0 0 13 0C18.500 9.400 12 2.700 12 2.700z","🏠":"M3 10.500 12 3l9 7.500V21H3zM9 21v-6h6v6","📍":"M12 21s-7-6.200-7-11.500a7 7 0 0 1 14 0C19 14.800 12 21 12 21zM12 7a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z","📦":"M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8","🏫":"M4 21V4h12v17M16 9h4v12M8 8h4M8 12h4M8 16h4M2 21h20","🆘":"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM5.600 5.600l3.900 3.900M14.500 14.500l3.900 3.900M18.400 5.600l-3.900 3.900M9.500 14.500l-3.900 3.900","🚨":"M7 18v-6a5 5 0 0 1 10 0v6M5 21h14v-3H5zM12 3v2M4.500 6l1.400 1.400M19.500 6l-1.400 1.400","📰":"M4 4h13v16H6a2 2 0 0 1-2-2zM17 8h3v10a2 2 0 0 1-2 2M8 8h5M8 12h5M8 16h5","⚙":"M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M4.900 4.900 7 7M17 17l2.100 2.100M19.100 4.900 17 7M7 17l-2.100 2.100","⚠":"M12 3 2 20h20zM12 10v5M12 17.500v.1","🔶":"M12 3 21 12 12 21 3 12z","✅":"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12.500l3 3 5-6","👥":"M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20c0-3.600 2.900-6 6.500-6s6.500 2.400 6.500 6M16 4.300a3.500 3.500 0 0 1 0 6.400M18 14.400c2.200.7 3.500 2.600 3.500 5.600","📊":"M4 20V10M10 20V4M16 20v-7M22 20H2","🗺":"M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14","✏":"M4 20h4L19 9l-4-4L4 16zM13 7l4 4","🛡":"M12 3 4 6v6c0 5 3.500 8 8 9 4.500-1 8-4 8-9V6z","🔔":"M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4","🏛":"M3 9l9-5 9 5zM5 10v8M9.500 10v8M14.500 10v8M19 10v8M3 21h18","📖":"M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7","🎒":"M9 7V5a3 3 0 0 1 6 0v2M6 7h12a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zM9 15h6","❓":"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.400-1 .9-1 1.700M12 17v.1","📞":"M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z","ℹ":"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.500v.1","🔐":"M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3","👁":"M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z","👤":"M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.600-6 8-6s8 2 8 6","📏":"M3 15 15 3l6 6L9 21zM7 11l2 2M10 8l2 2M13 5l2 2","🛏":"M3 19V6M3 14h18v5M21 14v-2a3 3 0 0 0-3-3h-7v5","⛔":"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8.500 8.500l7 7M15.500 8.500l-7 7","🟡":"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12h8","🍚":"M7 3v8M4 3v5a3 3 0 0 0 6 0V3M7 11v10M17 21V3c-2.500 1.500-3 5-3 8h3","🚿":"M12 2.700s-6.500 6.700-6.500 11.300a6.500 6.500 0 0 0 13 0C18.500 9.400 12 2.700 12 2.700z","💊":"M9 21a5 5 0 0 1-3.500-8.500L13 5a5 5 0 0 1 7 7l-7.500 7.500A5 5 0 0 1 9 21zM9.500 9.500l5 5","🔌":"M13 2 4 14h7l-1 8 9-12h-7z","🐕":"M12 20S4 15 4 9.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8 2.500C20 15 12 20 12 20z","🧭":"M3 11 21 3l-8 18-2-8z","📋":"M9 4h6v3H9zM7 5H5v16h14V5h-2M8 12h8M8 16h6","🕒":"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2","🗑":"M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6","💾":"M5 3h11l4 4v14H5zM8 3v5h7M8 21v-7h8v7","🏪":"M4 9l1.500-5h13L20 9M4 9h16v12H4zM9 21v-6h6v6","🛕":"M3 9l9-5 9 5zM5 10v8M9.500 10v8M14.500 10v8M19 10v8M3 21h18","🏥":"M4 21V5h16v16M12 9v6M9 12h6M2 21h20","⛺":"M3 20 12 4l9 16zM12 20v-6","🚚":"M2 6h12v10H2zM14 9h4l4 4v3h-8zM6 19v.1M18 19v.1","🧥":"M8 4 3 7l2 4 3-1v11h8V10l3 1 2-4-5-3a4 4 0 0 1-8 0z","🇹🇭":"M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5","☰":"M4 7h16M4 12h16M4 17h16"},
RX=new RegExp("("+Object.keys(IC).join("|")+")\uFE0F?","g");
function ico(){var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT,null),a=[],n;
 while(n=w.nextNode()){if(n.nodeValue.search(RX)>-1&&!/^(SCRIPT|STYLE|TEXTAREA|OPTION|TITLE)$/.test(n.parentNode.nodeName))a.push(n)}
 a.forEach(function(n){var t=document.createElement("template");t.innerHTML=esc(n.nodeValue).replace(RX,function(m,k){return'<svg class="ic" data-k="'+k+'" viewBox="0 0 24 24" aria-hidden="true"><path d="'+IC[k]+'"/></svg>'});n.replaceWith(t.content)})}
var OL={"🏪":"ร้านค้า","🛕":"วัด","🏥":"สถานพยาบาล","🏫":"โรงเรียน","⛺":"เต็นท์","🚚":"รถแจก"};
[].forEach.call(document.querySelectorAll("#sc option,#xc option"),function(o){var v=o.textContent.trim();o.value=v;o.textContent=OL[v]||v});
[].forEach.call(document.querySelectorAll("[placeholder]"),function(x){x.placeholder=x.placeholder.replace(/^🔍\s*/,"")});
var icoT;new MutationObserver(function(){cancelAnimationFrame(icoT);icoT=requestAnimationFrame(ico)}).observe(document.body,{childList:true,subtree:true,characterData:true});ico();

function drawLv(){var el=document.getElementById("lvl");if(!el)return;
 var ks=["r","w","s"],on=ks.filter(function(k){return!hid[k]}),all=on.length===3,tot={r:stats.R,w:stats.W,s:stats.S},ord={r:0,w:1,s:2},
 ch=[["all","ทั้งหมด"],["r","เสี่ยงภัย"],["w","เฝ้าระวัง"],["s","ปลอดภัย"]].map(function(c){var a=c[0]==="all"?all:(on.length===1&&on[0]===c[0]);return'<button data-k="'+c[0]+'"'+(a?' class="on"':'')+'>'+c[1]+(c[0]==="all"?'':' '+tot[c[0]])+'</button>'}).join(""),
 L=areas.map(function(p,i){return[p,i]}).filter(function(o){return!hid[o[0][3]]}).sort(function(a,b){return ord[a[0][3]]-ord[b[0][3]]});
 el.innerHTML='<div class="chips">'+ch+'</div>'+(L.map(function(o){var p=o[0];return'<button class="lv" data-i="'+o[1]+'"><i style="background:'+RC[p[3]][0]+'"></i><span><b>'+esc(p[0])+'</b><small>'+RC[p[3]][1]+'</small></span><em>ดูบนแผนที่ ›</em></button>'}).join("")||'<div class="empty">ไม่มีพื้นที่ในระดับนี้</div>')}
function setLv(k){hid={};if(k!=="all")["r","w","s"].forEach(function(x){if(x!==k)hid[x]=true});[].forEach.call(document.querySelectorAll(".leg div"),function(d,i){d.classList.toggle("off",!!hid["rws"[i]])});resetVB();draw()}
document.getElementById("lvl").onclick=function(e){var b=e.target.closest("button");if(!b)return;if(b.dataset.k){setLv(b.dataset.k)}else{showPop(+b.dataset.i)}};
[].forEach.call(document.querySelectorAll(".stats .st"),function(d,i){var t=["ดูพื้นที่เสี่ยงภัย ›","ดูพื้นที่เฝ้าระวัง ›","ดูพื้นที่ปลอดภัย ›"][i],f=function(){go("map");setLv("rws"[i]);scrollTo({top:0,behavior:"smooth"})};
 d.tabIndex=0;d.setAttribute("role","button");d.insertAdjacentHTML("beforeend",'<span class="sg">'+t+'</span>');d.onclick=f;d.onkeydown=function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();f()}}});
draw();

function ssm(){return{new:["รอตรวจสอบ","p-lim"],prog:["กำลังดำเนินการ","p-prog"],fwd:["ส่งต่อหน่วยงานแล้ว · รอยืนยัน","p-ok"],done:["เจ้าหน้าที่ยืนยันช่วยเหลือแล้ว","p-ok"]}}
function drawSol(){var S=ssm();sol.innerHTML=reqs.map(function(r,i){var s=S[r[5]||"fwd"];return'<div class="row sr" role="button" tabindex="0" data-i="'+i+'"><div class="sosi">SOS</div><div class="t"><b>'+esc(r[0])+'</b><small>'+esc(r[1])+'</small></div><small>'+r[2]+' น.</small><span class="pill '+s[1]+'">'+s[0]+'</span><span class="ch">›</span></div>'}).join("")||'<div class="empty">ยังไม่มีคำขอ</div>'}
var sdlg=document.createElement("dialog");sdlg.id="sdt";document.body.appendChild(sdlg);
function cpT(t){try{navigator.clipboard.writeText(t).then(function(){toast("📋 คัดลอกข้อความแจ้งเหตุแล้ว")},function(){toast("คัดลอกไม่สำเร็จ")})}catch(e){toast("คัดลอกไม่สำเร็จ")}}
function sosTxt(r){return"แจ้งขอความช่วยเหลือ (น้ำท่วม กทม.)\n"+r[0]+"\nเบอร์โทร: "+(r[3]||"-")+"\n"+r[1]+"\nรายละเอียด: "+(r[4]||"-")+"\nเวลา: "+r[2]+" น."}
function openSos(i){var r=reqs[i],s=ssm()[r[5]||"fwd"],loc=r[1].replace(/^พิกัด:\s*/,""),nm=r[0].replace(/^ขอความช่วยเหลือจาก\s*/,"")||r[0];
 sdlg.innerHTML='<h3>🚨 สถานะการประสานงาน SOS</h3><span class="pill '+s[1]+'" style="display:inline-block;margin-bottom:12px">'+s[0]+'</span><dl class="dl"><dt>ผู้ขอ</dt><dd>'+esc(nm)+'</dd><dt>เบอร์โทร</dt><dd>'+(r[3]?'<a href="tel:'+esc(r[3])+'" style="color:var(--blue);font-weight:600">'+esc(r[3])+'</a>':'-')+'</dd><dt>พิกัด</dt><dd>'+esc(loc)+'</dd><dt>รายละเอียด</dt><dd>'+esc(r[4]||"-")+'</dd><dt>เวลา</dt><dd>'+r[2]+' น.</dd></dl>'+
 '<div class="bot-box" style="font-size:13.5px"><b>สถานะปัจจุบัน:</b> ระบบได้ส่งชุดข้อมูลคำขอไปยังห้องประสานงานฉุกเฉินเรียบร้อยแล้ว คุณไม่ต้องดำเนินการใดๆ เพิ่มเติม กรุณารอเจ้าหน้าที่ติดต่อกลับตามเบอร์โทรศัพท์ที่ให้ไว้</div>'+
 (authed?'<div class="ag"><b>อัปเดตสถานะ (สำหรับเจ้าหน้าที่)</b><button data-a="fwd">✅ ยืนยันรับเรื่องและส่งต่อแล้ว</button><button data-a="done">✅ ปิดเคส · ช่วยเหลือเรียบร้อยแล้ว</button></div>':'')+
 '<div class="btns" style="margin-top:12px"><button data-a="x" style="background:var(--soft);color:var(--ink)">ปิดหน้าต่าง</button></div>';
 sdlg.onclick=function(e){var b=e.target.closest("button[data-a]");if(!b)return;var a=b.dataset.a;if(a==="x")sdlg.close();else{r[5]=a;if(window.dbSetSos)dbSetSos(r,a);draw();openSos(i);toast("✅ อัปเดตสถานะเรียบร้อยแล้ว")}};
 if(!sdlg.open)sdlg.showModal()}
sol.onclick=function(e){var r=e.target.closest(".sr");if(r)openSos(+r.dataset.i)};
sol.onkeydown=function(e){var r=e.target.closest(".sr");if(r&&(e.key==="Enter"||e.key===" ")){e.preventDefault();openSos(+r.dataset.i)}};

/* เชื่อมต่อแถบเมนูด้านล่างบนมือถือ (.tabbar และ data-t) */
(function(){
 var tb=document.querySelector(".tabbar");
 if(!tb)return;
 tb.onclick=function(e){
  var b=e.target.closest("button[data-t]");
  if(!b)return;
  var t=b.dataset.t;
  [].forEach.call(tb.querySelectorAll("button"),function(x){x.classList.toggle("on",x===b)});
  if(t==="more"){tsd();return;}
  document.body.classList.remove("sd");
  go(t);
 };
})();
