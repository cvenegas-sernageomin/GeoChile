/* Franjas metalogénicas: mapa de calor de yacimientos agrupados por lo que tienen en común (metal + edad).
   Datos: los mismos yacimientos del Explorador (datos/yacimientos.json). La edad viene como texto libre y falta en ~70 % de los
   registros: solo entran a una franja los que tienen edad interpretable y un metal principal; el resto cuenta en «sin clasificar».
   Una franja NO es un polígono oficial: es la nube de yacimientos que comparten metal y edad, y su densidad se ve en el calor. */
(function(){
'use strict';

/* ---- edad: texto libre -> intervalo [mín,máx] en Ma ---- */
const sinAcento=s=>String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
const PERIODOS=[   // más específicos primero; se aplican sobre el texto sin acentos
  [/\bholoceno\b/,0,0.0117],[/\bpleistoceno\b/,0.0117,2.58],[/\bcuaternario\b/,0,2.58],
  [/\bplioceno\b/,2.58,5.33],[/\bmioceno\b/,5.33,23.03],[/\bneogeno\b/,2.58,23.03],
  [/\boligoceno\b/,23.03,33.9],[/\beoceno\b/,33.9,56],[/\bpaleoceno\b/,56,66],[/\bpaleogeno\b/,23.03,66],[/\bterciari\w*/,2.58,66],
  [/\bneocomiano\b/,125,145],[/\balbiano\b/,100.5,113],[/\bcenomaniano\b/,93.9,100.5],
  [/\bcretacico\s+inferior\b|\bkinf\b/,100.5,145],[/\bcretacico\s+superior\b|\bksup\b/,66,100.5],[/\bkmed\b/,93.9,113],[/\bcretacico\b|^k$/,66,145],
  [/\bjurasico\s+superior\b|\bjsup\b/,145,161.5],[/\bjurasico\s+medio\b/,161.5,174.7],[/\bjurasico\s+inferior\b/,174.7,201.4],
  [/\bcaloviano\b/,164.7,166.1],[/\bbajociano\b/,168.2,170.9],[/\baeleniano\b/,170.9,174.7],[/\bpleinsbachiano\b/,182.7,190.8],
  [/\bjurasico\b|^j$/,145,201.4],[/\bjk\b/,66,201.4],
  [/\btriasico\b/,201.4,251.9],[/\bpermico\b/,251.9,298.9],[/\bcarbonifero\b/,298.9,358.9],[/\bpaleozoico\s+superior\b/,251.9,358.9],
  [/\bpaleozoico\s+inferior\b/,419,538.8],[/\bpaleozoico\b|^pz$/,251.9,538.8],
  [/\bmesozoico\b/,66,251.9],[/\bcenozoico\b/,0,66]
];
function edadMa(txt){
  if(txt==null) return null;
  const s=sinAcento(txt).replace(/[¿?]/g,'').trim();
  // «Piacenzian» aparece en las tablas como rótulo de límite superior (p. ej. «Cretácico superior a Piacenzian») y en pórfidos/IOCG de Atacama
  // que no son pliocenos: no es una edad confiable, así que esos registros no se clasifican.
  if(!s||/sin informacion|piacenzian/.test(s)) return null;
  let lo=Infinity, hi=-Infinity, n=0;
  // edades numéricas: «35 Ma», «35 a 32 Ma», «7,78±0,63»
  const nums=[...s.replace(/\(\s*ca\.?\s*/g,'(').matchAll(/(\d+(?:[.,]\d+)?)\s*(?:±\s*(\d+(?:[.,]\d+)?))?\s*(?:a\s*(\d+(?:[.,]\d+)?))?\s*(ma\b)?/g)];
  let usoNum=false;
  for(const m of nums){
    const a=parseFloat(m[1].replace(',','.')), e=m[2]?parseFloat(m[2].replace(',','.')):0, b=m[3]?parseFloat(m[3].replace(',','.')):null;
    const esMa=!!m[4]||/ma\b/.test(s)||m[2]!=null;
    if(!esMa||a>600) continue;
    usoNum=true; lo=Math.min(lo,a-e,b!=null?b:a); hi=Math.max(hi,a+e,b!=null?b:a); n++;
  }
  if(usoNum&&n) return [Math.max(0,lo),hi];
  const trozos=s.split(/[,;]|\ba\b|\bo\b|\by\b|-|–|\//).map(x=>x.trim()).filter(Boolean);
  for(const t of trozos){
    // «P», «E», «K», «J» sueltos (abreviaturas de las cartas)
    const ab={p:[56,66],e:[33.9,56],k:[66,145],j:[145,201.4]}[t];
    if(ab){ lo=Math.min(lo,ab[0]); hi=Math.max(hi,ab[1]); n++; continue; }
    const tt=t;
    let hit=false;
    for(const [re,a,b] of PERIODOS){
      if(re.test(tt)){
        // «Eoceno Superior»: acota a la mitad superior/inferior del periodo
        let A=a,B=b; const m=(B-A)/2;
        // superior/tardío = mitad joven (menos Ma); inferior/temprano = mitad vieja
        if(!/superior|inferior/.test(re.source)){
          if(/\bsuperior\b|\btardio\b/.test(tt)) B=A+m; else if(/\binferior\b|\btemprano\b/.test(tt)) A=A+m;
        }
        lo=Math.min(lo,A); hi=Math.max(hi,B); n++; hit=true; break;
      }
    }
    if(!hit&&/\d/.test(t)) continue;
  }
  return n?[lo,hi]:null;
}

/* ---- metal principal: el primer elemento de «Cu/Au», «Zn (Pb/Ag)», «Au/Cu»… ---- */
const GRUPO_METAL={cu:'Cu',mo:'Cu',co:'Cu',au:'Au',ag:'Au',fe:'Fe',pb:'Pb',zn:'Pb',mn:'Mn',w:'otro',sn:'otro',sb:'otro',hg:'otro',u:'otro',ti:'otro',cr:'otro',ni:'otro',v:'otro',li:'otro',as:'otro',bi:'otro'};
function metalDe(sus){
  if(sus==null) return null;
  const t=String(sus).replace(/\([^)]*\)/g,'').split(/[\/,;\-\s]+/)[0].trim().toLowerCase();
  return GRUPO_METAL[t]||null;
}

/* ---- franjas: metal × banda de edad (a escala de periodo: es la resolución que traen los datos) ---- */
const BANDAS=[
  {id:'pz', n:'Paleozoico–Triásico', rango:'> 201 Ma', lo:201.4, hi:540},
  {id:'mz', n:'Jurásico–Cretácico', rango:'201–66 Ma', lo:66, hi:201.4},
  {id:'pg', n:'Paleógeno', rango:'66–23 Ma', lo:23.03, hi:66},
  {id:'ng', n:'Neógeno', rango:'23–2,6 Ma', lo:2.58, hi:23.03}
];
const METALES={Cu:{n:'Cobre y molibdeno'},Au:{n:'Oro y plata'},Fe:{n:'Hierro'},Pb:{n:'Plomo y zinc'},Mn:{n:'Manganeso'}};
const PALETA=['#ff6b35','#ffd60a','#2ee6a6','#38bdf8','#c77dff','#ff4d8d','#a3e635','#f1f5f9'];   // vivos sobre el satélite oscuro
function bandaDe(r){
  if(!r) return null;
  const [lo,hi]=r, tol=2;
  for(const b of BANDAS) if(lo>=b.lo-tol && hi<=b.hi+tol) return b.id;
  if(hi-lo<=45){ const m=(lo+hi)/2; for(const b of BANDAS) if(m>=b.lo&&m<b.hi) return b.id; }
  return null;
}
/* colores por franja: el matiz sigue al metal y la intensidad a la edad (las más jóvenes más vivas) */
function mezcla(hex,k){ const n=parseInt(hex.slice(1),16); let r=n>>16,g=(n>>8)&255,b=n&255; const f=k<0?0:255, t=Math.abs(k); return [r+(f-r)*t,g+(f-g)*t,b+(f-b)*t].map(Math.round); }

window.GCFRANJAS={edadMa,metalDe,bandaDe,BANDAS,METALES};
const G=window.GCDATOS;
if(!G||typeof map==='undefined') return;
const {el,fmt}=G;
const T_=G.T;

/* ---- cálculo de franjas sobre los yacimientos ---- */
let FR=null;   // [{id,nombre,sub,color,idx:[...],px:{}}]
let SIN_CLASIF=0;
function construir(t){
  const n=t.d.n, grupos={}; let ok=0;
  const col=k=>t.col[k];
  const sus=col('sustancia'), ed=col('edad_yac'), st=col('subtipo');
  const memo=new Map();
  for(let i=0;i<n;i++){
    const js=sus.v[i], je=ed.v[i]; if(js<0||je<0) continue;
    const jt=st&&st.v[i]>=0?st.d[st.v[i]]:'';
    if(jt&&!/^Met/i.test(jt)) continue;               // solo yacimientos metálicos
    const m=metalDe(sus.d[js]); if(!m||m==='otro') continue;
    let b=memo.get(je); if(b===undefined){ b=bandaDe(edadMa(ed.d[je])); memo.set(je,b); }
    if(!b) continue;
    (grupos[m+'|'+b]=grupos[m+'|'+b]||[]).push(i); ok++;
  }
  FR=[];
  for(const m of Object.keys(METALES)) for(const b of BANDAS){
    const idx=grupos[m+'|'+b.id]||[]; if(idx.length<12) continue;   // franjas con muy pocos yacimientos no dibujan una franja
    FR.push({id:m+'_'+b.id,nombre:`${METALES[m].n} · ${b.n}`,sub:b.rango,idx,metal:m,banda:b.id,px:{}});
  }
  FR.sort((a,b)=>b.idx.length-a.idx.length);
  FR.forEach((f,k)=>{ const h=PALETA[k%PALETA.length]; f.color=h; f.rgb=mezcla(h,0); });   // un color vivo por franja: la leyenda del panel los muestra
  const todos=[]; for(let i=0;i<n;i++){ const jt=st&&st.v[i]>=0?st.d[st.v[i]]:''; if(!jt||/^Met/i.test(jt)) todos.push(i); }
  FR.push({id:'todos',nombre:'Todos los yacimientos metálicos',sub:'densidad, sin importar edad',color:'#c1121f',rgb:null,idx:todos,metal:null,banda:null,px:{},densidad:true});
  SIN_CLASIF=todos.length-ok;
  return {total:todos.length,clasif:ok};
}

/* ---- capa de calor (GridLayer: gira con el mapa y no pesa en móvil) ---- */
const R=6378137, K=Math.PI/180;
function proy(lat,lon,z){ const s=256*Math.pow(2,z), x=(lon+180)/360*s, sn=Math.sin(lat*K); return [x,(0.5-Math.log((1+sn)/(1-sn))/(4*Math.PI))*s]; }
let T=null, ACT=new Set(), RADIO_KM=40, MARCAS=false;
function pesoPico(f){
  // número efectivo de vecinos (con peso lineal) alrededor del punto más denso: define cuánta alfa pone cada punto
  const rk=RADIO_KM, cx=110.57, pts=f.idx.map(i=>[T.d.lat[i]/T.d.esc*cx, T.d.lon[i]/T.d.esc*111.32*0.84]);
  const cel=new Map(), key=(a,b)=>a+','+b;
  pts.forEach((p,j)=>{ const k=key(Math.floor(p[0]/rk),Math.floor(p[1]/rk)); (cel.get(k)||cel.set(k,[]).get(k)).push(j); });
  let pico=1;
  pts.forEach(p=>{
    const a=Math.floor(p[0]/rk), b=Math.floor(p[1]/rk); let s=0;
    for(let da=-1;da<=1;da++) for(let db=-1;db<=1;db++){
      const c=cel.get(key(a+da,b+db)); if(!c) continue;
      for(const j of c){ const d=Math.hypot(pts[j][0]-p[0],pts[j][1]-p[1]); if(d<rk) s+=1-d/rk; }
    }
    if(s>pico) pico=s;
  });
  f.pico=pico; f.pk=RADIO_KM;
}
function puntosZ(f,z){
  if(f.px[z]) return f.px[z];
  const a=new Float32Array(f.idx.length*2);
  f.idx.forEach((i,j)=>{ const p=proy(T.d.lat[i]/T.d.esc,T.d.lon[i]/T.d.esc,z); a[2*j]=p[0]; a[2*j+1]=p[1]; });
  return f.px[z]=a;
}
const RAMPA=[[0,[49,54,149]],[.25,[69,117,180]],[.45,[116,173,209]],[.6,[254,224,144]],[.8,[244,109,67]],[1,[165,0,38]]];
function rampa(t){ for(let k=1;k<RAMPA.length;k++){ if(t<=RAMPA[k][0]){ const [t0,c0]=RAMPA[k-1],[t1,c1]=RAMPA[k],u=(t-t0)/(t1-t0); return c0.map((v,j)=>v+(c1[j]-v)*u); } } return RAMPA[RAMPA.length-1][1]; }
const Calor=L.GridLayer.extend({
  options:{pane:'pane_calor',tileSize:256,opacity:.85,updateWhenZooming:false,keepBuffer:1},
  createTile(c){
    const cv=document.createElement('canvas'); cv.width=cv.height=256;
    const g=cv.getContext('2d'), z=c.z, x0=c.x*256, y0=c.y*256;
    const lat=Math.atan(Math.sinh(Math.PI*(1-2*(c.y+.5)/Math.pow(2,z))))/K;
    const mpp=156543.03*Math.cos(lat*K)/Math.pow(2,z);
    const rpx=Math.max(22,Math.min(220,RADIO_KM*1000/mpp));
    for(const f of FR){
      if(!ACT.has(f.id)) continue;
      if(f.pk!==RADIO_KM) pesoPico(f);
      const a=Math.min(.9,2.2/f.pico), P=puntosZ(f,z);
      const tmp=document.createElement('canvas'); tmp.width=tmp.height=256; const tg=tmp.getContext('2d'); let hay=false;
      for(let j=0;j<P.length;j+=2){
        const px=P[j]-x0, py=P[j+1]-y0;
        if(px<-rpx||px>256+rpx||py<-rpx||py>256+rpx) continue;
        const gr=tg.createRadialGradient(px,py,0,px,py,rpx);
        gr.addColorStop(0,`rgba(0,0,0,${a})`); gr.addColorStop(1,'rgba(0,0,0,0)');
        tg.fillStyle=gr; tg.fillRect(px-rpx,py-rpx,2*rpx,2*rpx); hay=true;
      }
      if(!hay) continue;
      const im=tg.getImageData(0,0,256,256), d=im.data;
      for(let k=0;k<d.length;k+=4){
        const A=d[k+3]; if(A<10){ d[k+3]=0; continue; }
        const u=Math.pow(A/255,.5);   // realza las zonas poco densas (si no, solo se vería el máximo)
        if(f.densidad){ const c=rampa(u); d[k]=c[0]; d[k+1]=c[1]; d[k+2]=c[2]; d[k+3]=Math.min(255,90+u*200); }
        else { d[k]=f.rgb[0]; d[k+1]=f.rgb[1]; d[k+2]=f.rgb[2]; d[k+3]=Math.min(235,70+u*240); }
      }
      tg.putImageData(im,0,0); g.drawImage(tmp,0,0);
    }
    return cv;
  }
});
map.createPane('pane_calor',window.PANE_GIRA).style.zIndex=440;   // bajo los puntos (450)
let capa=null;
function redibujar(){ if(!capa) return; if(!ACT.size){ if(map.hasLayer(capa)) capa.remove(); return; } if(!map.hasLayer(capa)) capa.addTo(map); capa.redraw(); }

/* ---- panel ---- */
const css=el('style'); css.textContent=`
.dfr{display:flex;flex-direction:column;gap:6px;margin:8px 0}
.dfr label{display:flex;align-items:center;gap:9px;border:1px solid #e2e8f0;border-radius:11px;padding:7px 10px;cursor:pointer;font-size:13.5px;color:#1e293b;background:#fff}
.dfr label:hover{background:#f8fafc}
.dfr label.on{border-color:#1a5276;background:#f0f6fb}
.dfr .sw{width:16px;height:16px;border-radius:50%;flex:none;border:1px solid rgba(0,0,0,.25)}
.dfr .tx{flex:1;line-height:1.25}
.dfr .tx small{display:block;color:#64748b;font-size:11.5px}
.dfr .nn{color:#475569;font-size:12px;font-variant-numeric:tabular-nums}
.dfrctl{display:flex;flex-direction:column;gap:8px;font-size:13px;margin:10px 0}
.dfrctl input[type=range]{width:100%}
.dfrnota{font-size:11.5px;color:#64748b;line-height:1.45;margin-top:6px}
.dfrbtn{display:flex;gap:6px;flex-wrap:wrap}
.dfrbtn button{font-size:12.5px;border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:6px 10px;cursor:pointer}`;
document.head.appendChild(css);

const d=el('details','dtipo'), s=el('summary',null,'🔥 Franjas metalogénicas'), body=el('div','dbody'); d.append(s,body);
const lb=el('label','dchk'), chk=el('input','don'); chk.type='checkbox'; lb.append(chk,'Mostrar el mapa de calor'); body.appendChild(lb);
const intro=el('div','dfrnota','Cada franja reúne los yacimientos que comparten metal y edad; el color más intenso marca dónde se concentran. Elige una o varias para ver cómo se alinean.');
const lista=el('div','dfr'), ctl=el('div','dfrctl'), nota=el('div','dfrnota'), btns=el('div','dfrbtn');
body.append(intro,btns,lista,ctl,nota);
const bTodas=el('button',null,'Marcar las 3 más grandes'), bNin=el('button',null,'Quitar todas'); bTodas.type=bNin.type='button'; btns.append(bTodas,bNin);
const lr=el('label'); lr.style.cssText='display:flex;flex-direction:column;gap:2px;border:0;padding:0';
const rr=el('input'); rr.type='range'; rr.min=15; rr.max=120; rr.step=5; rr.value=RADIO_KM;
const lt=el('span',null,`Radio de influencia: ${RADIO_KM} km`); lr.append(lt,rr); ctl.appendChild(lr);
const lm=el('label'); lm.style.cssText='display:flex;align-items:center;gap:6px;border:0;padding:0;font-size:13px'; const cm=el('input'); cm.type='checkbox'; lm.append(cm,'Mostrar también los yacimientos como puntos'); ctl.appendChild(lm);
let cargado=false;
function pintarLista(){
  lista.replaceChildren(...FR.map(f=>{
    const l=el('label'), c=el('input'); c.type='checkbox'; c.checked=ACT.has(f.id);
    const sw=el('i','sw'); sw.style.background=f.densidad?'linear-gradient(90deg,#4575b4,#fee090,#a50026)':f.color;
    const tx=el('span','tx',f.nombre); tx.appendChild(el('small',null,f.sub));
    l.classList.toggle('on',c.checked); l.append(c,sw,tx,el('span','nn',fmt(f.idx.length)));
    c.onchange=()=>{ c.checked?ACT.add(f.id):ACT.delete(f.id); l.classList.toggle('on',c.checked); if(c.checked&&!chk.checked){ chk.checked=true; chk.dispatchEvent(new Event('change')); } redibujar(); };
    return l;
  }));
}
async function iniciar(){
  if(cargado) return true;
  const t=T_.yacimientos; if(!t) { nota.textContent='Los datos de yacimientos aún no están listos.'; return false; }
  nota.textContent='Cargando yacimientos…';
  if(!await G.cargar(t)){ nota.textContent='No se pudieron cargar los yacimientos (¿sin señal y sin haberlos abierto antes?).'; return false; }
  T=t; const r=construir(t); cargado=true;
  capa=new Calor(); pintarLista();
  nota.textContent=`${fmt(r.clasif)} de ${fmt(r.total)} yacimientos metálicos tienen metal y edad interpretables y entran a una franja; los demás (${fmt(r.total-r.clasif)}) no traen edad y solo se ven en «Todos». La edad está a escala de periodo, por eso las franjas son anchas. Franjas con menos de 12 yacimientos no se muestran.`;
  return true;
}
chk.onchange=async()=>{
  if(!await iniciar()){ chk.checked=false; return; }
  if(chk.checked && !ACT.size){ const g=FR.filter(f=>!f.densidad).slice(0,3); (g.length?g:[FR[FR.length-1]]).forEach(f=>ACT.add(f.id)); pintarLista(); }
  if(!chk.checked){ ACT.clear(); pintarLista(); }
  redibujar();
};
bTodas.onclick=async()=>{ if(!await iniciar()) return; ACT.clear(); FR.filter(f=>!f.densidad).slice(0,3).forEach(f=>ACT.add(f.id)); if(!chk.checked){ chk.checked=true; chk.dispatchEvent(new Event('change')); } pintarLista(); redibujar(); };
bNin.onclick=()=>{ ACT.clear(); if(cargado) pintarLista(); redibujar(); };
let deb=null; rr.oninput=()=>{ RADIO_KM=+rr.value; lt.textContent=`Radio de influencia: ${RADIO_KM} km`; clearTimeout(deb); deb=setTimeout(redibujar,120); };
cm.onchange=()=>{   // los puntos son la capa «Yacimientos minerales» del mismo explorador (con sus filtros)
  const ch=T_.yacimientos&&T_.yacimientos.chk; if(!ch||ch.checked===cm.checked) return;
  ch.checked=cm.checked; ch.dispatchEvent(new Event('change'));
};
G.registrar('franjas','🔥','Franjas metalogénicas','calor',d,16);
})();
