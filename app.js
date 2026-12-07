var shelters=[],
supplies=[],
reqs=[],
pins=[],
areas=[],
RC={r:["#e53935","เสี่ยงภัย"],w:["#f5a000","เฝ้าระวัง"],s:["#1e9e48","ปลอดภัย"]},NX={r:"w",w:"s",s:"r"},authed=false;

function addS(){var n=an.value.trim(),a=aa.value.trim();if(!n||!a){alert("กรุณากรอกชื่อและพื้นที่");return}shelters.push([n,a,as.value,""]);an.value=aa.value="";draw()}
function togS(i){shelters[i][2]=shelters[i][2]==="ok"?"full":"ok";draw()}
function delS(i){if(confirm("ลบ "+shelters[i][0]+"?")){shelters.splice(i,1);draw()}}
function cyc(i){areas[i][3]=NX[areas[i][3]];draw()}

var stats={R:0,W:0,S:0,A:0};
var shf="all",spf="all",spq="",hid={};
var shq="",shS="def",spS="def",spk="all",FAC=["🍚 อาหาร","🛏️ ที่นอน","🚿 ห้องน้ำ","💊 พยาบาล","🔌 ไฟฟ้า","🐕 รับสัตว์เลี้ยง"];
function fx(s){return(spf==="all"||s[2]===spf)&&(spk==="all"||new RegExp(spk).test(s[1].split(" · ")[0]))&&(!spq||(s[0]+s[1]).toLowerCase().indexOf(spq)>-1)}
function hs(s){var h=0;for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;return h}
function mapU(n,a){return"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(n+" "+a)}
function cp(t){try{navigator.clipboard.writeText(t).then(function(){toast("📋 คัดลอกที่อยู่แล้ว")},function(){toast(t)})}catch(e){toast(t)}}
function sm(i,n,l){return'<div><b>'+n+'</b><small>'+i+' '+l+'</small></div>'}
function shx(s){var h=hs(s[0]),c=100+(h%8)*50;return{cap:c,occ:s[2]==="full"?c:Math.round(c*(.25+(h%50)/100)),km:1+(h%90)/10,fac:FAC.filter(function(_,k){return k<2||(h>>k)&1})}}
function spx(s){var h=hs(s[0]);return{km:1+(h%70)/10,p:s[2]==="ok"?60+h%36:s[2]==="lim"?20+h%25:0,min:2+h%55}}

function drawSh(){
 var L=shelters.map(function(s,i){return{s:s,i:i,x:shx(s)}}),free=0,ok=0;
 L.forEach(function(o){if(o.s[2]==="ok")ok++;free+=o.x.cap-o.x.occ});
 shsum.innerHTML=sm("🏫",L.length,"ศูนย์ทั้งหมด")+sm("✅",ok,"มีที่ว่าง")+sm("⛔",L.length-ok,"เต็มแล้ว");
 L=L.filter(function(o){return(shf==="all"||o.s[2]===shf)&&(!shq||(o.s[0]+o.s[1]).toLowerCase().indexOf(shq)>-1)});
 if(shS==="km")L.sort(function(a,b){return a.x.km-b.x.km});if(shS==="free")L.sort(function(a,b){return(b.x.cap-b.x.occ)-(a.x.cap-a.x.occ)});
 shl.innerHTML=L.map(function(o,k){var s=o.s,x=o.x;
  var thumb=s[3]?'<img src="'+esc(s[3])+'" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:12px" onerror="this.parentNode.textContent=\'🏫\'">':'🏫';
  return'<div class="it" style="animation-delay:'+k*50+'ms"><div class="top"><div class="th" style="overflow:hidden">'+thumb+'</div><div class="t"><b>'+esc(s[0])+'</b><small>📍 '+esc(s[1])+' · 📏 '+x.km.toFixed(1)+' กม.</small></div><span class="pill '+T[s[2]][1]+'">'+T[s[2]][0]+'</span></div><div class="more"><div class="fac">'+x.fac.map(function(f){return'<span>'+f+'</span>'}).join("")+'</div><div class="act"><a class="mini" target="_blank" rel="noopener" href="'+mapU(s[0],s[1])+'">🧭 นำทาง</a><button class="mini" onclick="cp(shelters['+o.i+'][0]+\' \'+shelters['+o.i+'][1])">📋 คัดลอกที่อยู่</button></div></div></div>'}).join("")||'<div class="empty">ไม่พบศูนย์พักพิงตามตัวกรอง</div>'}

function drawSp(){
 var L=supplies.map(function(s,i){return{s:s,i:i,x:spx(s)}}),c={ok:0,lim:0,out:0};L.forEach(function(o){c[o.s[2]]++});
 spsum.innerHTML=sm("📍",L.length,"จุดแจกทั้งหมด")+sm("✅",c.ok,"มีสินค้า")+sm("🟡",c.lim,"จำกัด")+sm("⛔",c.out,"หมด");
 L=L.filter(function(o){return fx(o.s)});
 if(spS==="km")L.sort(function(a,b){return a.x.km-b.x.km});if(spS==="stock")L.sort(function(a,b){return b.x.p-a.x.p});
 spl.innerHTML=L.map(function(o,k){var s=o.s,x=o.x,tg=s[1].split(" · ")[0].split(/\s+/).filter(Boolean);
  var thumb=s[5]?'<img src="'+esc(s[5])+'" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:12px" onerror="this.parentNode.textContent=\''+esc(s[3])+'\'">':s[3];
  return'<div class="it" style="animation-delay:'+k*50+'ms"><div class="top"><div class="th" style="overflow:hidden">'+thumb+'</div><div class="t"><b>'+esc(s[0])+'</b><small>'+esc(s[1])+'</small></div><span class="pill '+U[s[2]][1]+'">'+U[s[2]][0]+'</span>'+(authed&&s[4]?'<button class="mini d" onclick="delSup('+o.i+')">ลบ</button>':'')+'</div><div class="more"><div class="fac" style="margin:0 0 10px">'+tg.map(function(f){return'<span>'+esc(f)+'</span>'}).join("")+'</div><div class="bar"><i class="b-'+(x.p>=60?"g":x.p>=30?"a":"r")+'" style="width:'+x.p+'%"></i></div><div class="bm"><span>📦 สต็อก '+(x.p?x.p+"%":"หมด")+'</span><span>📏 '+x.km.toFixed(1)+' กม. · 🕒 อัปเดต '+x.min+' นาทีที่แล้ว</span></div><div class="act"><a class="mini" target="_blank" rel="noopener" href="'+mapU(s[0],"")+'">🧭 นำทาง</a><button class="mini" onclick="cp(supplies['+o.i+'][0])">📋 คัดลอกชื่อ</button></div></div></div>'}).join("")||'<div class="empty">ไม่พบสถานที่ตามที่ค้นหา</div>'}

function cnt(el,to){var f=+el.dataset.v||0,t0=performance.now();el.dataset.v=to;if(f===to||matchMedia("(prefers-reduced-motion:reduce)").matches){el.textContent=to.toLocaleString("en-US");return}
 (function s(t){var k=Math.min((t-t0)/900,1),e=1-Math.pow(1-k,3);el.textContent=Math.round(f+(to-f)*e).toLocaleString("en-US");if(k<1)requestAnimationFrame(s)})(t0)}
function toast(m){var t=document.getElementById("toast");t.textContent=m;t.classList.add("on");clearTimeout(t.h);t.h=setTimeout(function(){t.classList.remove("on")},3200)}
function go(v){document.querySelector('nav [data-v="'+v+'"]').click()}
function showStats(){cnt(nR,stats.R);cnt(nW,stats.W);cnt(nS,stats.S);cnt(nA,stats.A);kin()}
function fillStats(){eR.value=stats.R;eW.value=stats.W;eS.value=stats.S;eA.value=stats.A}
function saveStats(){var v=[eR,eW,eS,eA].map(function(x){return parseInt(x.value,10)});if(v.some(function(n){return isNaN(n)||n<0})){alert("กรุณากรอกตัวเลขตั้งแต่ 0 ขึ้นไปให้ครบทุกช่อง");return}stats={R:v[0],W:v[1],S:v[2],A:v[3]};showStats();toast("✅ บันทึกตัวเลขภาพรวมแล้ว")}
function togSF(){sfw.hidden=!sfw.hidden}
function addSup(){var n=sn.value.trim();if(!n){alert("กรุณากรอกชื่อสถานที่");return}var it=si.value.trim(),a=sa.value.trim();supplies.unshift([n,[it,a].filter(Boolean).join(" · ")||"-",ss.value,sc.value,1,""]);sn.value=si.value=sa.value="";sfw.hidden=true;draw()}
function delSup(i){if(confirm("ลบ "+supplies[i][0]+"?")){supplies.splice(i,1);resetSup();draw();toast("🗑️ ลบแล้ว")}}
var T={ok:["มีที่ว่าง","p-ok"],full:["เต็มแล้ว","p-full"]},U={ok:["มีสินค้า","p-ok"],lim:["จำกัด","p-lim"],out:["หมด","p-full"]};
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}

var lmapObj=null,lyrAlerts=null,lyrPlaces=null,bkkCenter=[13.7563,100.5018],areaMarkers=[];
function initRealMap(){
 if(lmapObj||typeof L==="undefined"||!document.getElementById("lmap"))return;
 lmapObj=L.map("lmap",{zoomControl:false,attributionControl:false}).setView(bkkCenter,11);
 L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{
  maxZoom:19
 }).addTo(lmapObj);
 lyrAlerts=L.layerGroup().addTo(lmapObj);
 lyrPlaces=L.layerGroup().addTo(lmapObj);
 L.control.layers(null,{
  "🚨 จุดเสี่ยงภัย/ระดับน้ำ":lyrAlerts,
  "🏫 ศูนย์พักพิง & 🏪 จุดเสบียง":lyrPlaces
 },{position:"bottomright"}).addTo(lmapObj);
}
function resetVB(){
 if(lmapObj){lmapObj.closePopup();lmapObj.setView(bkkCenter,11);}
}
function showPop(i){
 if(!lmapObj||!areaMarkers[i])return;
 var p=areas[i];
 lmapObj.flyTo([p[1],p[2]],14,{duration:0.8});
 setTimeout(function(){if(areaMarkers[i])areaMarkers[i].openPopup()},850);
}
function renderRealPins(){
 initRealMap();
 if(!lmapObj)return;
 lyrAlerts.clearLayers();
 lyrPlaces.clearLayers();
 areaMarkers=[];

 areas.forEach(function(p,i){
  if(hid[p[3]])return;
  var c=RC[p[3]][0];
  var ic=L.divIcon({className:"",html:'<span class="mk '+p[3]+'" style="--c:'+c+'"><i></i></span>',iconSize:[26,26],iconAnchor:[13,13]});
  var mk=L.marker([p[1],p[2]],{icon:ic}).bindPopup(
   '<div class="lp"><b>📍 '+esc(p[0])+'</b><span class="pill" style="background:'+c+'">'+RC[p[3]][1]+'</span>'+
   (p[4]?'<div style="font-size:12px;margin:4px 0 8px;color:#445">'+esc(p[4])+'</div>':'')+
   '<button onclick="go(\'shelter\')">ดูศูนย์พักพิงใกล้เคียง</button>'+
   '<a target="_blank" rel="noopener" href="'+mapU(p[0],"")+'">🧭 นำทาง Google Maps</a></div>'
  );
  mk.addTo(lyrAlerts);
  areaMarkers[i]=mk;
 });

 shelters.forEach(function(s){
  var lat=s[4],lng=s[5];
  if(!isNaN(lat)&&!isNaN(lng)){
   var ic=L.divIcon({className:"",html:'<span class="pm" style="--c:#2a9459">🏫</span>',iconSize:[32,32],iconAnchor:[16,16]});
   L.marker([lat,lng],{icon:ic}).bindPopup(
    '<div class="lp"><b>🏫 '+esc(s[0])+'</b><span class="pill '+(s[2]==="ok"?"p-ok":"p-full")+'">'+(s[2]==="ok"?"มีที่ว่าง":"เต็มแล้ว")+'</span>'+
    '<div style="font-size:12px;margin-bottom:6px">📍 '+esc(s[1])+'</div>'+
    '<a target="_blank" rel="noopener" href="'+mapU(s[0],s[1])+'">🧭 นำทาง Google Maps</a></div>'
   ).addTo(lyrPlaces);
  }
 });

 supplies.forEach(function(s){
  var lat=s[6],lng=s[7];
  if(!isNaN(lat)&&!isNaN(lng)){
   var ic=L.divIcon({className:"",html:'<span class="pm" style="--c:#0f6f8c">'+esc(s[3]||"🏪")+'</span>',iconSize:[32,32],iconAnchor:[16,16]});
   L.marker([lat,lng],{icon:ic}).bindPopup(
    '<div class="lp"><b>'+esc(s[3]||"🏪")+' '+esc(s[0])+'</b><span class="pill '+U[s[2]][1]+'">'+U[s[2]][0]+'</span>'+
    '<div style="font-size:12px;margin-bottom:6px">📦 '+esc(s[1])+'</div>'+
    '<a target="_blank" rel="noopener" href="'+mapU(s[0],"")+'">🧭 นำทาง Google Maps</a></div>'
   ).addTo(lyrPlaces);
  }
 });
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
function send(){var n=fn.value.trim(),l=fl.value.trim();if(!n||!l){alert("กรุณากรอกชื่อและพิกัด");return}
 var d=new Date(),t=("0"+d.getHours()).slice(-2)+":"+("0"+d.getMinutes()).slice(-2);
 reqs.unshift(["ขอความช่วยเหลือจาก "+n,"พิกัด: "+l,t,fp.value.trim(),fd.value.trim(),"new"]);draw();sos.close();fn.value=fp.value=fl.value=fd.value="";toast("🚨 ส่งคำขอแล้ว ทีมจะติดต่อกลับโดยเร็ว · ฉุกเฉินโทร 1555 / 1784")}
document.getElementById("nav").onclick=function(e){var b=e.target.closest("button");if(!b)return;
 [].forEach.call(this.children,function(x){x.classList.toggle("on",x===b)});document.body.dataset.v=b.dataset.v;[].forEach.call(document.querySelectorAll("#snav button"),function(x){x.classList.remove("on")});document.body.classList.remove("sd");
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
tick();setInterval(tick,30000);draw();fillStats();kitDraw();

var news=[["22 ต.ค. 2569","กรุงเทพธุรกิจ","ปภ. รายงานน้ำท่วม 17 จังหวัดและกรุงเทพฯ ผู้ได้รับผลกระทบกว่า 1.16 ล้านคน ระดับน้ำลดลงต่อเนื่องทุกพื้นที่","https://www.bangkokbiznews.com/news/1257481"],["20 ต.ค. 2569","กรุงเทพธุรกิจ","ปภ. สรุปน้ำท่วม 22 จังหวัด ระดับน้ำลดลงทุกจุด แต่ผลกระทบยังกระจายอยู่หลายภาค","https://www.bangkokbiznews.com/news/1257139"],["14 ต.ค. 2569","กรุงเทพธุรกิจ","ทุกพื้นที่ระดับน้ำเริ่มทรงตัวและลดลง ปภ. เร่งสูบระบาย ฟื้นฟูพื้นที่ และจ่ายเงินเยียวยา","https://www.bangkokbiznews.com/news/1256315"],["12 ต.ค. 2569","กรุงเทพธุรกิจ","วิกฤตน้ำท่วมยังไม่คลี่คลาย 20 จังหวัดได้รับผลกระทบ ราว 2.4 ล้านคน","https://www.bangkokbiznews.com/news/1256025"],["6 ต.ค. 2569","โพสต์ทูเดย์","รายงานประจำวัน 27 จังหวัดและกรุงเทพฯ ยังประสบอุทกภัย ผู้ได้รับผลกระทบกว่า 3.1 ล้านคน","https://www.posttoday.com/general-news/749967"],["2 ต.ค. 2569","แนวหน้า","สถานการณ์น้ำท่วม 31 จังหวัด เร่งระบายมวลน้ำเหนือ ดูแลกลุ่มเปราะบาง","https://www.naewna.com/n/?p=92227"]];
function renderNews(){var all=document.body.dataset.v==="news",l=all?news:news.slice(0,3);nwAll.style.display=all?"none":"";
 nwl.innerHTML=l.map(function(n){return'<div class="nws"><span class="src">'+n[1]+'</span><small>'+n[0]+'</small><b>'+n[2]+'</b><a class="lk" href="'+n[3]+'" target="_blank" rel="noopener noreferrer">อ่านข่าวต้นฉบับที่ '+n[1]+' ↗</a></div>'}).join("")}
new MutationObserver(renderNews).observe(document.body,{attributes:true,attributeFilter:["data-v"]});renderNews();

var NAVD={all:["🏠","หน้าหลัก","Dashboard"],map:["📍","แผนที่ภัยพิบัติ","Flood Map"],supply:["📦","ค้นหาเสบียง","Find Supplies"],shelter:["🏫","ศูนย์พักพิง","Emergency Shelter"],sos:["🆘","ขอความช่วยเหลือ","Emergency SOS"],news:["📰","ข่าวสาร","News"],admin:["⚙️","แอดมิน","Admin"]};
var NMD={t:"Flood Alert & Shelter",s:"ระบบแจ้งเตือนภัยอุทกภัยและค้นหาจุดเสบียงและที่พักพิง (กทม.)"},NM=JSON.parse(JSON.stringify({t:NMD.t,s:NMD.s,n:{}}));
Object.keys(NAVD).forEach(function(k){NM.n[k]=[NAVD[k][1],NAVD[k][2]]});
try{var sv=JSON.parse(localStorage.getItem("fa_names")||"null");if(sv){NM.t=sv.t||NM.t;NM.s=sv.s||NM.s;Object.keys(NM.n).forEach(function(k){if(sv.n&&sv.n[k])NM.n[k]=sv.n[k]})}}catch(e){}
function applyNames(){document.querySelector(".brand b").textContent=NM.t;document.querySelector(".brand small").textContent=NM.s;document.title=NM.t;
 Object.keys(NM.n).forEach(function(k){var b=document.querySelector('#nav [data-v="'+k+'"]');if(b)b.innerHTML=NAVD[k][0]+" "+esc(NM.n[k][0])+"<small>"+esc(NM.n[k][1])+"</small>"})}
function renderRn(){var h='<div class="g2"><label>ชื่อระบบ<input id="rt" maxlength="40" value="'+esc(NM.t)+'"></label><label>คำอธิบายใต้ชื่อ<input id="rs" maxlength="80" value="'+esc(NM.s)+'"></label></div>';
 Object.keys(NM.n).forEach(function(k){h+='<div class="ic">'+NAVD[k][0]+' เมนู: '+esc(NAVD[k][1])+'</div><div class="g2"><input data-k="'+k+'" data-i="0" maxlength="24" aria-label="ชื่อเมนูไทย" value="'+esc(NM.n[k][0])+'"><input data-k="'+k+'" data-i="1" maxlength="28" aria-label="ชื่อเมนูอังกฤษ" value="'+esc(NM.n[k][1])+'"></div>'});
 h+='<div class="bt"><button style="background:var(--soft);color:var(--ink)" onclick="rstRn()">คืนค่าเดิม</button><button style="background:#0a74d0;color:#fff" onclick="saveRn()">บันทึกชื่อ</button></div>';
 document.getElementById("rnf").innerHTML=h}
function saveRn(){var t=rt.value.trim(),s2=rs.value.trim();if(!t){toast("กรุณากรอกชื่อระบบ");return}NM.t=t;NM.s=s2;
 [].forEach.call(document.querySelectorAll("#rnf [data-k]"),function(x){var v=x.value.trim();if(v)NM.n[x.dataset.k][+x.dataset.i]=v});
 try{localStorage.setItem("fa_names",JSON.stringify(NM))}catch(e){}applyNames();renderRn();toast("✅ บันทึกชื่อแล้ว")}
function rstRn(){NM.t=NMD.t;NM.s=NMD.s;Object.keys(NAVD).forEach(function(k){NM.n[k]=[NAVD[k][1],NAVD[k][2]]});try{localStorage.removeItem("fa_names")}catch(e){}applyNames();renderRn();toast("คืนค่าชื่อเดิมแล้ว")}
applyNames();renderRn();

function kin(){var n=function(v){return v.toLocaleString("en-US")},
 a=[["เสี่ยงภัยสูง",stats.R,"พื้นที่","r"],["เฝ้าระวัง",stats.W,"พื้นที่","a"],["ปลอดภัย",stats.S,"พื้นที่","g"]],
 g1=a.map(function(x){return'<span class="k"><small>'+x[0]+'</small><b class="'+x[3]+'">'+n(x[1])+'</b><small>'+x[2]+'</small></span><span class="sp">≈</span>'}).join(""),
 b=["ฉุกเฉิน โทร <b>1784</b>","กทม. โทร <b>1555</b>","แพทย์ฉุกเฉิน <b>1669</b>","ตำรวจ <b>191</b>","ตัดไฟที่เบรกเกอร์ก่อนน้ำเข้าบ้าน","ยกของมีค่าขึ้นที่สูง"],
 g2=b.map(function(x){
