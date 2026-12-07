/* เชื่อมเว็บกับ Supabase (REST) — ใช้เฉพาะ publishable key ที่เปิดเผยได้ ห้ามใส่ secret/service_role key ที่นี่ */
(function(){
var EXPIRE_H=24; /* รายการแจ้งเตือนที่อนุมัติจะแสดงกี่ชั่วโมง แล้วหมดอายุอัตโนมัติ */
var URL_="https://upcmlypifefriqedcmww.supabase.co",KEY="sb_publishable_PdHBvfdcG4QAZYUXhIKaeA_zshBt7km",S=null,Q=[];
var KI={"ร้านค้า":"🏪","วัด":"🛕","สถานพยาบาล":"🏥","โรงเรียน":"🏫","เต็นท์":"⛺","รถแจก":"🚚"};
var XY={"นครสวรรค์":[370,110],"อยุธยา":[420,300],"สมุทรปราการ":[400,470],"นนทบุรี":[470,500],"เชียงใหม่":[330,230],"ชลบุรี":[560,340]};
function toast(m){if(typeof window.toast==="function"){window.toast(m);return}var e=document.getElementById("toast")||document.querySelector(".toast");if(e){e.textContent=m;e.classList.add("show");setTimeout(function(){e.classList.remove("show")},3000)}else{console.log(m)}}
function api(p,o,tok){o=o||{};var h={apikey:KEY,"Content-Type":"application/json"};if(tok)h.Authorization="Bearer "+tok;if(o.prefer)h.Prefer=o.prefer;
 return fetch(URL_+p,{method:o.method||"GET",headers:h,body:o.body?JSON.stringify(o.body):undefined}).then(function(r){
  if(!r.ok)return r.text().then(function(t){throw new Error(r.status+" "+t)});
  return r.status===204?null:r.text().then(function(t){return t?JSON.parse(t):null})})}
function loc(a,p){return(a||"")+(p?" จ."+p:"")}
function fail(e){if(/^401/.test(e.message)){logout();toast("หมดเวลาเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่")}else toast("ทำรายการไม่สำเร็จ")}
function load(){return Promise.all([
api("/rest/v1/alerts?select=*&status=eq.approved&province=eq.กรุงเทพมหานคร&order=created_at"),
 api("/rest/v1/shelters?select=*&status=eq.approved&province=eq.กรุงเทพมหานคร&order=created_at"),
 api("/rest/v1/supply_points?select=*&status=eq.approved&province=eq.กรุงเทพมหานคร&order=created_at")]).then(function(r){
 var K={high:"r",watch:"w",safe:"s"},c={r:0,w:0,s:0};
 areas.length=pins.length=shelters.length=supplies.length=0;
r[0].forEach(function(a){var k=K[a.level];c[k]++;var xy=XY[a.province];if(xy){areas.push([loc(a.area_name,a.province),xy[0],xy[1],k]);pins.push([xy[0],xy[1],RC[k][0]])}});
 r[1].forEach(function(s){shelters.push([s.name,loc(s.area,s.province),s.availability==="full"?"full":"ok",s.image_url||""])});
 r[2].forEach(function(s){supplies.push([s.name,s.items||"-",{ok:"ok",limited:"lim",out:"out"}[s.availability]||"ok",KI[s.kind]||"🏪",0,s.image_url||""])});
 stats={R:c.r,W:c.w,S:c.s,A:0};draw();showStats()}).catch(function(){toast("โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่")})}
/* ส่ง SOS: บันทึกลงฐานข้อมูล (ยังไม่ส่งถึงเจ้าหน้าที่อัตโนมัติ) */
window.send=function(){var n=fn.value.trim(),l=fl.value.trim(),p=fp.value.trim();
 if(!n||p.length<8||p.length>20||l.length<3){toast("กรุณากรอกชื่อ เบอร์โทร 8–20 ตัว และพิกัดอย่างน้อย 3 ตัวอักษร");return}
 api("/rest/v1/sos_requests",{method:"POST",prefer:"return=minimal",body:{name:n,phone:p,location_text:l,detail:fd.value.trim()}}).then(function(){
  sos.close();fn.value=fp.value=fl.value=fd.value="";toast("🚨 บันทึกคำขอแล้ว (ยังไม่ส่งถึงเจ้าหน้าที่โดยตรง) ฉุกเฉินโทร 1784 / 191");if(S)adminLoad()
 }).catch(function(e){var m=e.message||"";toast(/check constraint/i.test(m)?"ข้อมูลไม่ตรงเงื่อนไข (เบอร์ 8–20 ตัว พิกัด 3 ตัวอักษรขึ้นไป)":"ส่งไม่สำเร็จ ("+m.slice(0,40)+") โทร 1784 / 191 โดยตรง")})};
/* แอดมิน: ล็อกอินด้วย Supabase Auth และตรวจสิทธิ์จากตาราง admins */
function enter(r){S={t:r.access_token};return api("/rest/v1/admins?select=user_id",{},S.t).then(function(rows){
 if(!rows||!rows.length){S=null;lgErr("บัญชีนี้ไม่มีสิทธิ์แอดมิน");return false}
 try{sessionStorage.setItem("sbs",JSON.stringify(S))}catch(e){}
 lp.value="";lgmsg.textContent="";setA(true);adminLoad();return true})}
window.doLogin=function(e){e.preventDefault();
 api("/auth/v1/token?grant_type=password",{method:"POST",body:{email:lu.value.trim(),password:lp.value}}).then(function(r){
  return enter(r).then(function(ok){if(ok)toast("✅ เข้าสู่ระบบสำเร็จ")})}).catch(function(e){lp.value="";var m=e.message||"";lgErr(/Invalid login/i.test(m)?"อีเมลหรือรหัสผ่านไม่ถูกต้อง":/not confirmed/i.test(m)?"อีเมลนี้ยังไม่ได้ยืนยันใน Supabase":"เข้าสู่ระบบไม่สำเร็จ: "+m.slice(0,90))})};
var _lo=window.logout;window.logout=function(){S=null;Q=[];reqs.length=0;try{sessionStorage.removeItem("sbs")}catch(e){}_lo()};
window.dbRestore=function(){try{var s=JSON.parse(sessionStorage.getItem("sbs")||"null");if(s&&s.t)enter({access_token:s.t}).catch(function(){S=null})}catch(e){}};
function adminLoad(){if(!S)return;
 Promise.all(["alerts","shelters","supply_points"].map(function(t){return api("/rest/v1/"+t+"?select=*&status=eq.pending&order=created_at.desc",{},S.t).then(function(rows){return rows.map(function(x){return{t:t,x:x}})})})).then(function(a){Q=[].concat.apply([],a);drawQ()}).catch(fail);
 var M={"new":"new",reviewing:"prog",forwarded:"fwd",done:"done",spam:"done"};
 api("/rest/v1/sos_requests?select=*&order=created_at.desc&limit=100",{},S.t).then(function(rows){reqs.length=0;rows.forEach(function(r){var d=new Date(r.created_at);
  reqs.push(["ขอความช่วยเหลือจาก "+(r.name||"ไม่ระบุชื่อ"),"พิกัด: "+r.location_text,("0"+d.getHours()).slice(-2)+":"+("0"+d.getMinutes()).slice(-2),r.phone,r.detail||"",M[r.status]||"new",r.id])});draw()}).catch(fail)}
function aprBody(o,ok){var b={status:ok?"approved":"rejected",approved_at:new Date().toISOString()};
 if(ok&&o.t==="alerts")b.expires_at=new Date(Date.now()+EXPIRE_H*36e5).toISOString();return b}
function drawQ(){adQ.innerHTML=Q.map(function(o,i){var x=o.x,d=o.t==="alerts"?"ระดับ "+x.level+" · แสดง "+EXPIRE_H+" ชม. หลังอนุมัติ":(x.availability||"");
 return'<div class="row"><div class="t"><b>'+esc(x.name||x.area_name)+'</b><small>'+esc(o.t+" · "+loc(x.area||x.area_name,x.province)+" · "+d+(x.detail?" · "+x.detail:"")+(x.source_url?" · "+x.source_url:""))+'</small></div><button class="mini" onclick="dbQ('+i+',1)">อนุมัติ</button><button class="mini d" onclick="dbQ('+i+',0)">ปฏิเสธ</button></div>'}).join("")||"<small>ไม่มีรายการรออนุมัติ</small>"}
window.dbQ=function(i,ok){var o=Q[i];if(!o||!S)return;
 api("/rest/v1/"+o.t+"?id=eq."+o.x.id,{method:"PATCH",prefer:"return=minimal",body:aprBody(o,ok)},S.t).then(function(){
  Q.splice(i,1);drawQ();if(ok)load();toast(ok?"✅ อนุมัติแล้ว":"ปฏิเสธรายการแล้ว")}).catch(fail)};
window.dbSetSos=function(r,a){if(!S||!r[6])return;
 api("/rest/v1/sos_requests?id=eq."+r[6],{method: "PATCH",prefer:"return=minimal",body:{status:{fwd:"forwarded",done:"done"}[a]}},S.t).catch(fail)};
try{shelters.length=areas.length=supplies.length=reqs.length=pins.length=0;draw()}catch(e){}
load();setInterval(function(){load();adminLoad()},30000);dbRestore();
})();
