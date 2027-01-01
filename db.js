/* เชื่อมเว็บกับ Supabase (REST) — กรองเฉพาะกรุงเทพมหานคร และส่งพิกัดจริงเข้าแผนที่ Leaflet */
(function(){
var EXPIRE_H=24;
var URL_="https://upcmlypifefriqedcmww.supabase.co",KEY="sb_publishable_PdHBvfdcG4QAZYUXhIKaeA_zshBt7km",S=null,Q=[];
var KI={"ร้านค้า":"🏪","วัด":"🛕","สถานพยาบาล":"🏥","โรงเรียน":"🏫","เต็นท์":"⛺","รถแจก":"🚚"};
var SOS_COOLDOWN_MS=3*60*1000,SOS_LAST_KEY="bkk_sos_last_sent";
var sosPin=null,sosMap=null,sosMarker=null,sosCircle=null,sosCode="",pendingSos=null,sosSending=false,cdTimer=null;

function byId(id){return document.getElementById(id)}
function toast(m){if(typeof window.toast==="function"){window.toast(m);return}var e=byId("toast");if(e){e.textContent=m;e.classList.add("on");setTimeout(function(){e.classList.remove("on")},3500)}}
function api(p,o,tok){o=o||{};var h={apikey:KEY,"Content-Type":"application/json"};if(tok)h.Authorization="Bearer "+tok;if(o.prefer)h.Prefer=o.prefer;
 return fetch(URL_+p,{method:o.method||"GET",headers:h,body:o.body?JSON.stringify(o.body):undefined}).then(function(r){
  if(!r.ok)return r.text().then(function(t){throw new Error(r.status+" "+t)});
  return r.status===204?null:r.text().then(function(t){return t?JSON.parse(t):null})})}
function loc(a,p){return(a||"")+(p?" "+p:"")}
function fail(e){
 console.error("Supabase Error:", e);
 var msg = (e && e.message) ? e.message : "";
 if(/^401/.test(msg)){logout();toast("หมดเวลาเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่")}
 else{toast("ทำรายการไม่สำเร็จ: " + msg.slice(0,90))}
}

function load(){return Promise.all([
 api("/rest/v1/alerts?select=*&status=eq.approved&province=eq.กรุงเทพมหานคร&order=created_at.desc"),
 api("/rest/v1/shelters?select=*&status=eq.approved&province=eq.กรุงเทพมหานคร&order=created_at.desc"),
 api("/rest/v1/supply_points?select=*&status=eq.approved&province=eq.กรุงเทพมหานคร&order=created_at.desc")]).then(function(r){
 var K={high:"r",watch:"w",safe:"s"},c={r:0,w:0,s:0};
 areas.length=pins.length=shelters.length=supplies.length=0;

 r[0].forEach(function(a){
  var k=K[a.level]||"w";c[k]++;
  var lat=parseFloat(a.lat),lng=parseFloat(a.lng);
  if(!isNaN(lat)&&!isNaN(lng)){
   areas.push([loc(a.area_name,a.province),lat,lng,k,a.detail||""]);
   pins.push([lat,lng,RC[k][0]]);
  }
 });

 r[1].forEach(function(s){
  shelters.push([s.name,loc(s.area,s.province),s.availability==="full"?"full":"ok",s.image_url||"",parseFloat(s.lat),parseFloat(s.lng)]);
 });

 r[2].forEach(function(s){
  supplies.push([s.name,s.items||"-",{ok:"ok",limited:"lim",out:"out"}[s.availability]||"ok",KI[s.kind]||"🏪",0,s.image_url||"",parseFloat(s.lat),parseFloat(s.lng)]);
 });

 stats={R:c.r,W:c.w,S:c.s,A:0};draw();showStats()}).catch(function(err){console.error(err);toast("โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่")})}

/* ===== ระบบปักหมุดตำแหน่งปัจจุบัน + ตรวจสอบกันการปั่น/ก่อกวนสำหรับ SOS ===== */
function setBoxMsg(id,msg,cls){
 var el=byId(id);if(!el)return;
 if(!msg){el.hidden=true;el.textContent="";return}
 el.hidden=false;el.textContent=msg;if(cls)el.className=cls;
}
function getCooldownLeft(){
 try{var last=parseInt(localStorage.getItem(SOS_LAST_KEY)||"0",10);if(!last)return 0;var diff=SOS_COOLDOWN_MS-(Date.now()-last);return diff>0?diff:0}catch(e){return 0}
}
function updateCooldownUI(){
 var box=byId("sosCooldown"),btn=byId("sosNextBtn"),left=getCooldownLeft();
 if(!box||!btn)return;
 if(left>0){
  var sec=Math.ceil(left/1000),mm=Math.floor(sec/60),ss=("0"+(sec%60)).slice(-2);
  box.hidden=false;
  box.innerHTML='เพิ่งส่งคำขอไปเพื่อป้องกันการกดซ้ำ กรุณารอ <b>'+mm+':'+ss+' นาที</b> · หากเป็นเหตุเร่งด่วนโทร <a href="tel:1555">1555</a> / <a href="tel:1784">1784</a> / <a href="tel:1669">1669</a> ได้ทันที';
  btn.disabled=true;
 }else{
  box.hidden=true;box.innerHTML="";
  btn.disabled=false;
  if(cdTimer){clearInterval(cdTimer);cdTimer=null}
 }
}
function startCooldownWatch(){
 updateCooldownUI();
 if(!cdTimer&&getCooldownLeft()>0){cdTimer=setInterval(updateCooldownUI,1000)}
}
function mapsUrl(lat,lng){
 return "https://www.google.com/maps?q="+lat.toFixed(5)+","+lng.toFixed(5);
}
function buildSosLocText(){
 if(!sosPin)return"";
 var coord=sosPin.lat.toFixed(5)+", "+sosPin.lng.toFixed(5);
 var tag=sosPin.src==="gps"?(sosPin.acc?" (GPS ±"+sosPin.acc+" ม.)":" (GPS)"):" (ปักหมุดบนแผนที่)";
 var noteEl=byId("flNote"),note=noteEl?noteEl.value.trim():"";
 return coord+tag+(note?" | จุดสังเกต: "+note:"")+" | "+mapsUrl(sosPin.lat,sosPin.lng);
}
function updatePinUI(){
 var st=byId("sosPinStat"),flEl=byId("fl");
 if(flEl)flEl.value=buildSosLocText();
 if(!st||!sosPin)return;
 var coord=sosPin.lat.toFixed(5)+", "+sosPin.lng.toFixed(5);
 var url=mapsUrl(sosPin.lat,sosPin.lng);
 var srcTxt=sosPin.src==="gps"?("ปักหมุดจาก GPS แล้ว"+(sosPin.acc?" (คลาดเคลื่อนประมาณ ±"+sosPin.acc+" ม.)":"")):"ปักหมุดบนแผนที่แล้ว";
 var warn=(sosPin.src==="gps"&&sosPin.acc&&sosPin.acc>500)?" · ความแม่นยำต่ำ แนะนำลากหมุดให้ตรงบ้าน":"";
 st.className="ok";
 st.innerHTML='<b>'+srcTxt+'</b><br>พิกัด: '+coord+warn+' · <a href="'+url+'" target="_blank" rel="noopener">ตรวจบน Google Maps ↗</a>';
 setBoxMsg("sosErr","");
}
function placeSosMarker(lat,lng,acc,src){
 if(!sosMap||typeof L==="undefined")return;
 if(!sosMarker){
  var ic=L.divIcon({className:"",html:'<span style="display:block;width:20px;height:20px;border-radius:50%;background:#dc2626;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.45)"></span>',iconSize:[20,20],iconAnchor:[10,10]});
  sosMarker=L.marker([lat,lng],{draggable:true,icon:ic}).addTo(sosMap);
  sosMarker.on("dragend",function(){
   var p=sosMarker.getLatLng();
   if(sosCircle){sosMap.removeLayer(sosCircle);sosCircle=null}
   sosPin={lat:p.lat,lng:p.lng,acc:null,src:"manual"};
   updatePinUI();
  });
 }else{
  sosMarker.setLatLng([lat,lng]);
 }
 if(sosCircle){sosMap.removeLayer(sosCircle);sosCircle=null}
 if(src==="gps"&&acc&&acc<=2000){
  sosCircle=L.circle([lat,lng],{radius:acc,color:"#ef4444",fillColor:"#ef4444",fillOpacity:0.14,weight:1.5}).addTo(sosMap);
 }
 sosPin={lat:lat,lng:lng,acc:acc||null,src:src};
 updatePinUI();
}
function ensureSosMap(centerLat,centerLng,zoom){
 var wrap=byId("sosMapWrap");if(!wrap||typeof L==="undefined")return false;
 wrap.hidden=false;
 if(!sosMap){
  sosMap=L.map("sosMap",{
   zoomControl:true,
   attributionControl:false,
   maxBounds:[[5.5,97.3],[20.5,105.7]],
   minZoom:6
  }).setView([centerLat,centerLng],zoom);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{
   maxZoom:19,
   className:"bkk-dark-tiles"
  }).addTo(sosMap);
  sosMap.on("click",function(e){
   placeSosMarker(e.latlng.lat,e.latlng.lng,null,"manual");
  });
 }else{
  sosMap.setView([centerLat,centerLng],zoom);
 }
 setTimeout(function(){if(sosMap)sosMap.invalidateSize()},100);
 setTimeout(function(){if(sosMap)sosMap.invalidateSize()},300);
 return true;
}
window.sosPinGps=function(){
 var btn=byId("btnPinSos"),st=byId("sosPinStat");
 if(!navigator.geolocation){
  if(st){st.className="err";st.textContent="เบราว์เซอร์ไม่รองรับ GPS กรุณากด “เลือกบนแผนที่เอง” เพื่อแตะปักหมุดครับ"}
  window.sosOpenManualMap();return;
 }
 if(btn){btn.disabled=true;btn.textContent="กำลังค้นหาตำแหน่ง GPS..."}
 if(st){st.className="";st.textContent="กำลังจับพิกัดปัจจุบัน กรุณารอสักครู่และกดอนุญาตสิทธิ์ตำแหน่ง (Location)..."}
 navigator.geolocation.getCurrentPosition(function(pos){
  if(btn){btn.disabled=false;btn.textContent="📍 อัปเดตตำแหน่ง GPS ปัจจุบันอีกครั้ง"}
  var lat=pos.coords.latitude,lng=pos.coords.longitude,acc=Math.round(pos.coords.accuracy||0);
  if(ensureSosMap(lat,lng,16)){
   placeSosMarker(lat,lng,acc,"gps");
  }else{
   sosPin={lat:lat,lng:lng,acc:acc,src:"gps"};
   updatePinUI();
  }
 },function(err){
  if(btn){btn.disabled=false;btn.textContent="📍 ลองปักหมุด GPS อีกครั้ง"}
  var m="จับพิกัดไม่ได้ กรุณากด “เลือกบนแผนที่เอง” เพื่อแตะปักหมุดครับ";
  if(err&&err.code===1)m="เบราว์เซอร์ยังไม่อนุญาตตำแหน่ง (Location) กรุณาเปิดสิทธิ์ หรือกด “เลือกบนแผนที่เอง” เพื่อแตะปักหมุดครับ";
  else if(err&&err.code===3)m="ค้นหาสัญญาณ GPS นานเกินไป (ลองออกไปที่โล่งหรือกดเลือกบนแผนที่เองครับ)";
  if(st){st.className="err";st.textContent=m}
  window.sosOpenManualMap(true);
 },{enableHighAccuracy:true,timeout:12000,maximumAge:0});
};
window.sosOpenManualMap=function(keepMsg){
 var lat=sosPin?sosPin.lat:(typeof userPos!=="undefined"&&userPos&&userPos.lat?userPos.lat:13.7563);
 var lng=sosPin?sosPin.lng:(typeof userPos!=="undefined"&&userPos&&userPos.lng?userPos.lng:100.5018);
 var zoom=sosPin?16:(typeof userPos!=="undefined"&&userPos&&userPos.lat?14:11);
 ensureSosMap(lat,lng,zoom);
 var st=byId("sosPinStat");
 if(!keepMsg&&!sosPin&&st){st.className="";st.textContent="แตะลงบนแผนที่ตรงตำแหน่งของคุณเพื่อวางหมุดสีแดง"}
};
function validName(raw){
 var s=String(raw||"").trim();
 if(s.length<2)return false;
 if(s.replace(/[^ก-๎a-zA-Z]/g,"").length<2)return false;
 if(/(.)\1{4,}/.test(s))return false;
 return true;
}
function validThaiPhone(raw){
 var s=String(raw||"").trim().replace(/[\s\-().]/g,"");
 if(s.indexOf("+66")===0)s="0"+s.slice(3);
 else if(s.indexOf("66")===0&&s.length>=11)s="0"+s.slice(2);
 if(!/^(0[689]\d{8}|0[23457]\d{7})$/.test(s))return null;
 if(/^(\d)\1+$/.test(s.slice(2)))return null;
 if(/^(\d)\1{6,}$/.test(s.slice(1)))return null;
 var bad={"0812345678":1,"0912345678":1,"0612345678":1,"0987654321":1,"0898765432":1,"021234567":1};
 if(bad[s])return null;
 return s;
}
function resetSosForm(){
 ["fn","fp","fl","flNote","fd","fhp","scCodeIn"].forEach(function(id){var e=byId(id);if(e)e.value=""});
 var chk=byId("fverify");if(chk)chk.checked=false;
 var btn=byId("btnPinSos");if(btn){btn.disabled=false;btn.textContent="📍 กดปักหมุดตำแหน่งปัจจุบัน (GPS)"}
 var st=byId("sosPinStat");if(st){st.className="";st.textContent="กดปุ่มด้านบนเพื่อปักหมุดตำแหน่งของคุณโดยอัตโนมัติ (ไม่ต้องพิมพ์พิกัด)"}
 var wrap=byId("sosMapWrap");if(wrap)wrap.hidden=true;
 if(sosMap&&sosMarker){sosMap.removeLayer(sosMarker);sosMarker=null}
 if(sosMap&&sosCircle){sosMap.removeLayer(sosCircle);sosCircle=null}
 sosPin=null;pendingSos=null;sosCode="";
 setBoxMsg("sosErr","");setBoxMsg("scErr","");
}

/* ขั้นที่ 1: ตรวจข้อมูลแล้วเปิดหน้าต่างสรุปยืนยัน */
window.send=function(){
 setBoxMsg("sosErr","");
 var hpEl=byId("fhp");
 if(hpEl&&hpEl.value.trim()!==""){setBoxMsg("sosErr","ไม่สามารถส่งคำขอได้ กรุณาลองใหม่อีกครั้ง");return}
 if(getCooldownLeft()>0){startCooldownWatch();setBoxMsg("sosErr","เพิ่งส่งคำขอไป กรุณารอให้หมดเวลาก่อนส่งซ้ำ หรือโทรสายด่วนด้านบนครับ");return}
 var nEl=byId("fn"),pEl=byId("fp"),dEl=byId("fd"),vEl=byId("fverify");
 var n=nEl?nEl.value.trim():"",pRaw=pEl?pEl.value.trim():"",d=dEl?dEl.value.trim():"";
 if(!validName(n)){setBoxMsg("sosErr","กรุณากรอกชื่อ-นามสกุลจริงของผู้ติดต่อ (อย่างน้อย 2 ตัวอักษร)");if(nEl)nEl.focus();return}
 var cleanPhone=validThaiPhone(pRaw);
 if(!cleanPhone){setBoxMsg("sosErr","กรุณากรอกเบอร์โทรศัพท์ไทยที่ติดต่อได้จริง (มือถือ 10 หลัก หรือเบอร์บ้าน 9 หลัก)");if(pEl)pEl.focus();return}
 if(!sosPin){setBoxMsg("sosErr","กรุณากดปุ่ม “ปักหมุดตำแหน่งปัจจุบัน (GPS)” หรือแตะเลือกตำแหน่งบนแผนที่ก่อนครับ");return}
 if(!vEl||!vEl.checked){setBoxMsg("sosErr","กรุณาติ๊กช่องยืนยันว่าข้อมูลเป็นเหตุฉุกเฉินจริง ไม่ใช่การแจ้งเท็จหรือก่อกวน");if(vEl)vEl.focus();return}

 var locTxt=buildSosLocText(),flEl=byId("fl");
 if(flEl)flEl.value=locTxt;
 sosCode=String(Math.floor(1000+Math.random()*9000));
 pendingSos={name:n,phone:cleanPhone,location_text:locTxt,detail:d,lat:sosPin.lat,lng:sosPin.lng};

 byId("scName").textContent=n;
 byId("scPhone").textContent=cleanPhone;
 byId("scLoc").textContent=sosPin.lat.toFixed(5)+", "+sosPin.lng.toFixed(5)+(sosPin.src==="gps"?" (GPS)":" (ปักบนแผนที่)")+((byId("flNote")&&byId("flNote").value.trim())?" · "+byId("flNote").value.trim():"");
 byId("scMapLink").href=mapsUrl(sosPin.lat,sosPin.lng);
 byId("scDetail").textContent=d||"ต้องการความช่วยเหลือ (ไม่ได้ระบุรายละเอียดเพิ่มเติม)";
 byId("scCode").textContent=sosCode;
 byId("scCodeIn").value="";
 setBoxMsg("scErr","");
 var sb=byId("scSubmitBtn");if(sb){sb.disabled=false;sb.textContent="ยืนยันส่งคำขอฉุกเฉิน"}

 var dlg=byId("sos"),cfm=byId("sosConfirm");
 if(dlg&&dlg.open)dlg.close();
 if(cfm&&!cfm.open)cfm.showModal();
 setTimeout(function(){var ci=byId("scCodeIn");if(ci)ci.focus()},80);
};

window.backToSosForm=function(){
 var cfm=byId("sosConfirm"),dlg=byId("sos");
 if(cfm&&cfm.open)cfm.close();
 if(dlg&&!dlg.open)dlg.showModal();
};

/* ขั้นที่ 2: ตรวจรหัส 4 หลักแล้วส่งเข้า Supabase */
window.confirmSendSos=function(){
 if(sosSending||!pendingSos)return;
 setBoxMsg("scErr","");
 if(getCooldownLeft()>0){setBoxMsg("scErr","เพิ่งส่งคำขอไป กรุณารอสักครู่หรือโทร 1555 / 1784");return}
 var inp=byId("scCodeIn"),code=(inp?inp.value.trim():"");
 if(code!==sosCode){setBoxMsg("scErr","รหัสยืนยัน 4 หลักไม่ถูกต้อง กรุณากรอกเลข "+sosCode+" อีกครั้งครับ");if(inp)inp.focus();return}

 sosSending=true;
 var sb=byId("scSubmitBtn");if(sb){sb.disabled=true;sb.textContent="กำลังส่งคำขอ..."}
 var bodyDetail=(pendingSos.detail||"ต้องการความช่วยเหลือ")+"\n[ยืนยันเหตุจริงและรหัสตรวจสอบแล้ว]";

 api("/rest/v1/sos_requests",{method:"POST",prefer:"return=minimal",body:{
  name:pendingSos.name,
  phone:pendingSos.phone,
  location_text:pendingSos.location_text,
  detail:bodyDetail
 }}).then(function(){
  try{localStorage.setItem(SOS_LAST_KEY,String(Date.now()))}catch(e){}
  var cfm=byId("sosConfirm");if(cfm&&cfm.open)cfm.close();
  resetSosForm();
  toast("✅ บันทึกคำขอแล้ว รอเจ้าหน้าที่โทรตรวจสอบ (ฉุกเฉินโทร 1555 / 1784)");
  if(S)adminLoad();
 }).catch(function(e){
  var m=(e&&e.message)?e.message:"";
  setBoxMsg("scErr","ส่งไม่สำเร็จ ("+m.slice(0,60)+") กรุณาโทรสายด่วน 1555 / 1784 / 1669 โดยตรงครับ");
 }).then(function(){
  sosSending=false;
  if(sb){sb.disabled=false;sb.textContent="ยืนยันส่งคำขอฉุกเฉิน"}
 });
};

/* ซิงก์คูลดาวน์และขนาดแผนที่ทุกครั้งที่เปิด/ปิดหน้าต่าง SOS */
(function watchSosDialog(){
 var dlg=byId("sos");if(!dlg||typeof MutationObserver==="undefined")return;
 new MutationObserver(function(){
  if(dlg.open){
   startCooldownWatch();
   if(sosMap&&byId("sosMapWrap")&&!byId("sosMapWrap").hidden){
    setTimeout(function(){sosMap.invalidateSize()},120);
   }
  }else if(cdTimer){
   clearInterval(cdTimer);cdTimer=null;
  }
 }).observe(dlg,{attributes:true,attributeFilter:["open"]});
})();

function enter(r){S={t:r.access_token};return api("/rest/v1/admins?select=user_id",{},S.t).then(function(rows){
 if(!rows||!rows.length){S=null;lgErr("บัญชีนี้ไม่มีสิทธิ์แอดมิน");return false}
 try{sessionStorage.setItem("sbs",JSON.stringify(S))}catch(e){}
 lp.value="";lgmsg.textContent="";setA(true);adminLoad();return true})}
window.doLogin=function(e){e.preventDefault();
 api("/auth/v1/token?grant_type=password",{method:"POST",body:{email:lu.value.trim(),password:lp.value}}).then(function(r){
  return enter(r).then(function(ok){if(ok)toast("✅ เข้าสู่ระบบสำเร็จ")})}).catch(function(e){lp.value="";var m=e.message||"";lgErr(/Invalid login/i.test(m)?"อีเมลหรือรหัสผ่านไม่ถูกต้อง":"เข้าสู่ระบบไม่สำเร็จ: "+m.slice(0,90))})};
var _lo=window.logout;window.logout=function(){S=null;Q=[];reqs.length=0;try{sessionStorage.removeItem("sbs")}catch(e){}_lo()};
window.dbRestore=function(){try{var s=JSON.parse(sessionStorage.getItem("sbs")||"null");if(s&&s.t)enter({access_token:s.t}).catch(function(){S=null})}catch(e){}};
function adminLoad(){if(!S)return;
 Promise.all(["alerts","shelters","supply_points"].map(function(t){return api("/rest/v1/"+t+"?select=*&status=eq.pending&order=created_at.desc",{},S.t).then(function(rows){return rows.map(function(x){return{t:t,x:x}})})})).then(function(a){Q=[].concat.apply([],a);drawQ()}).catch(fail);
 var M={"new":"new",reviewing:"prog",forwarded:"fwd",done:"done",spam:"spam"};
 api("/rest/v1/sos_requests?select=*&order=created_at.desc&limit=100",{},S.t).then(function(rows){reqs.length=0;rows.forEach(function(r){var d=new Date(r.created_at);
  reqs.push(["ขอความช่วยเหลือจาก "+(r.name||"ไม่ระบุชื่อ"),"พิกัด: "+r.location_text,("0"+d.getHours()).slice(-2)+":"+("0"+d.getMinutes()).slice(-2),r.phone,r.detail||"",M[r.status]||"new",r.id])});draw()}).catch(fail)}

function drawQ(){adQ.innerHTML=Q.map(function(o,i){var x=o.x,d=o.t==="alerts"?"ระดับ "+x.level:(x.availability||"");
 return'<div class="row"><div class="t"><b>'+esc(x.name||x.area_name||"ไม่มีชื่อ")+'</b><small>'+esc(o.t+" · "+loc(x.area||x.area_name,x.province)+" · "+d+(x.detail?" · "+x.detail:""))+'</small></div><button class="mini" onclick="dbQ('+i+',1)">อนุมัติ</button><button class="mini d" onclick="dbQ('+i+',0)">ปฏิเสธ</button></div>'}).join("")||"<small>ไม่มีรายการรออนุมัติ</small>"}

window.dbQ=function(i,ok){
 var o=Q[i];if(!o||!S){toast("กรุณาเข้าสู่ระบบแอดมินใหม่");return;}
 var nextStatus = ok ? "approved" : "rejected";
 api("/rest/v1/"+o.t+"?id=eq."+o.x.id,{method:"PATCH",prefer:"return=minimal",body:{status:nextStatus}},S.t)
  .then(function(){
   Q.splice(i,1);drawQ();if(ok)load();toast(ok?"✅ อนุมัติแล้ว":"ปฏิเสธรายการแล้ว");
  }).catch(fail);
};

window.dbSetSos=function(r,a){if(!S||!r[6])return;
 var st={fwd:"forwarded",done:"done",spam:"spam"}[a];
 if(!st)return;
 api("/rest/v1/sos_requests?id=eq."+r[6],{method:"PATCH",prefer:"return=minimal",body:{status:st}},S.t).catch(fail)};

try{shelters.length=areas.length=supplies.length=reqs.length=pins.length=0;draw()}catch(e){}
load();setInterval(function(){load();adminLoad()},30000);dbRestore();
})();
