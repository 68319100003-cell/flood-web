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

function injectMapEnhCss(){
 if(document.getElementById("map-enh-css"))return;
 var st=document.createElement("style");
 st.id="map-enh-css";
 st.textContent=[
  ".bkk-dist-tip{background:rgba(15,23,42,.92)!important;color:#f8fafc!important;border:1px solid rgba(148,163,184,.35)!important;border-radius:7px!important;padding:5px 9px!important;font:600 12px/1.35 'IBM Plex Sans Thai',sans-serif!important;box-shadow:0 6px 18px rgba(0,0,0,.35)!important}",
  ".bkk-dist-tip::before{display:none!important}",
  ".dist-lbl{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;background:rgba(11,17,32,.78);border:1px solid var(--c,#f59e0b);color:#f8fafc;font:600 11px/1.25 'IBM Plex Sans Thai',sans-serif;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.45);transform:translate(-50%,-50%);pointer-events:none}",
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
 /* กันเคสเผลอได้กรอบทั้งจังหวัด กทม. (>0.35°) หรืออาคาร/ซอยเล็กเกินไป (<0.008°) */
 if(maxSpan>0.35||maxSpan<0.008)return false;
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
  if(item.addresstype==="city_district"||item.addresstype==="district"||item.addresstype==="county")sc+=6;
  /* ลดคะแนนถ้าเป็นแขวง (subdistrict) ไม่ใช่เขต */
  if(dn.indexOf("แขวง")===0)sc-=14;
  if(dn.indexOf("กรุงเทพมหานคร")===0)sc-=16;
  var b=geoBoundsInfo(item.geojson),sp=b?Math.max(b.latSpan,b.lngSpan):0;
  if(sp>=0.015&&sp<=0.32)sc+=3;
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
 var delay=immediate?0:1200;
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
 var ly=areaMarkers[i];
 var b=ly.getBounds?ly.getBounds():null;
 if(b&&b.isValid()){
  lmapObj.fitBounds(b,{padding:[60,60],maxZoom:13,animate:true});
  setTimeout(function(){
   if(areaMarkers[i]&&lmapObj.hasLayer(areaMarkers[i])){
    areaMarkers[i].openPopup(b.getCenter());
   }
  },480);
 }else{
  var p=areas[i];
  if(p)lmapObj.flyTo([p[1],p[2]],13,{duration:0.7});
  setTimeout(function(){if(areaMarkers[i])areaMarkers[i].openPopup()},750);
 }
}

function buildDistrictPopupHtml(distTitle,items,topLevel){
 var c=RC[topLevel][0];
 var body=items.map(function(o){
  var p=o.p,pc=RC[p[3]][0];
  var distLine=userPos?('<div style="font-size:11.5px;color:#0284c7;font-weight:600;margin-top:2px">📏 ห่างจากคุณ '+calcKm(userPos.lat,userPos.lng,Number(p[1]),Number(p[2])).toFixed(1)+' กม.</div>'):'';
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
  +'<a target="_blank" rel="noopener" href="'+mapU(first[0],"")+'">🧭 นำทาง Google Maps</a>'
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
  var dName=extractDistrictName(p[0]);
  var revKey=Number(p[1]).toFixed(3)+","+Number(p[2]).toFixed(3);
  if(!dName&&distRevMap[revKey])dName=distRevMap[revKey];
  if(dName){
   if(!byDist[dName])byDist[dName]=[];
   byDist[dName].push({p:p,i:i});
   if(!distGeoCache[dName])queueDistrictLookup({type:"name",name:dName});
  }else{
   unmapped.push({p:p,i:i,revKey:revKey});
   queueDistrictLookup({type:"reverse",revKey:revKey,lat:Number(p[1]),lng:Number(p[2])});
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
  var lat=Number(s[4]),lng=Number(s[5]);
  if(!isNaN(lat)&&!isNaN(lng)){
   list.push({
    id:"sh"+idx,kind:"sh",lat:lat,lng:lng,icon:"🏫",color:"#2a9459",
    title:"🏫 "+s[0],statusTxt:s[2]==="ok"?"มีที่ว่าง":"เต็มแล้ว",
    statusCls:s[2]==="ok"?"p-ok":"p-full",sub:"📍 "+s[1],navUrl:mapU(s[0],s[1])
   });
  }
 });
 supplies.forEach(function(s,idx){
  var lat=Number(s[6]),lng=Number(s[7]);
  if(!isNaN(lat)&&!isNaN(lng)){
   var ic=s[3]||"🏪";
   list.push({
    id:"sp"+idx,kind:"sp",lat:lat,lng:lng,icon:ic,color:"#0f6f8c",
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
  '<a target="_blank" rel="noopener" href="'+item.navUrl+'">🧭 นำทาง Google Maps</a></div>'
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
     r=38+idx*5.2;
     if(idx>0)angle+=40/r;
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
