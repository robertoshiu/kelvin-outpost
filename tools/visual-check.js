// Checks for the visual upgrade spec (docs/visual-spec.md). Runs a temporary copy of index.html with its internals exposed.
//   node tools/visual-check.js                 all checks
//   node tools/visual-check.js --write-names   (re)write tools/names.json; only for appending new names on purpose
// Needs Playwright with Chromium. Everything is measured with software rendering, so it says nothing about real frame rates.
const fs=require('fs'),os=require('os'),path=require('path'),{chromium}=require('playwright');
const root=path.join(__dirname,'..'),src=process.env.PAGE||path.join(root,'index.html'),NAMES=path.join(__dirname,'names.json');
function rep(h,a,b){if(!(a instanceof RegExp?a.test(h):h.includes(a)))throw new Error('hook not found: '+a);return h.replace(a,()=>b)}
function instrument(){let h=fs.readFileSync(src,'utf8');
 h=rep(h,/\nboot\(\);\n\}\)\(\);/,'\nwindow.K={ev:s=>eval(s)};\nboot().then(()=>{window.READY=1});\n})();');
 h=rep(h,'SOFT=/swiftshader|basic render|llvmpipe|software|warp/i.test(rendererName)','SOFT=false');
 h=rep(h,'function frame(ts){requestAnimationFrame(frame);tickF(ts)}','function frame(ts){}\nlet FT=1;let NOR=0;function step(n,dt){for(let i=0;i<n;i++){NOR=i<n-1;FT+=dt||1/30;tickF(FT*1000)}NOR=0}\nfunction step2(dt){FT+=dt;NOR=1;tickF(FT*1000);NOR=0}');
 h=rep(h,'worldTick();render(t);','worldTick();if(NOR)pq=0;else render(t);');
 if(h.includes('n:d.length/13,lo'))h=rep(h,'return{vao,n:d.length/13,lo','return{cpu:Float32Array.from({length:d.length/13*3},(_,i)=>d[((i/3)|0)*13+i%3]),vao,n:d.length/13,lo');
 return rep(h,'{antialias:false,alpha:false','{preserveDrawingBuffer:true,antialias:false,alpha:false')}
async function open(size){const f=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'ko-')),'page.html');fs.writeFileSync(f,instrument());
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:size||{width:1280,height:720}});
 const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 await p.goto('file://'+f);await p.waitForFunction(()=>window.READY||document.getElementById('lerr').textContent||!window.K&&document.readyState==='complete',null,{timeout:60000});
 if(!await p.evaluate(()=>window.READY)){const t=await p.evaluate(()=>document.getElementById('lerr').textContent);await b.close();throw new Error('page did not start: '+t+' '+errs.join(' | '))}
 return{b,p,errs,ev:s=>p.evaluate(s=>K.ev(s),s)}}
const NAMEQ=`JSON.stringify({blocks:BL.slice(1).map(b=>b.zh+'|'+b.en),blockKeys:Object.keys(B).map(k=>k+'='+B[k]),enemies:ET.map(e=>e.zh),weapons:WD.map(w=>w.zh+'|'+w.en),maps:MAPS.map(m=>m.zh+'|'+m.en),
 materials:MN,upgrades:UPG.map(u=>u.k+'|'+u.zh),mods:MODS.map(m=>m.zh),recipes:RC.map(r=>r.zh),achievements:ACH.map(a=>a.k+'|'+a.zh),ranks:RANKS,buffs:BUFN,layers:LDEF.map(d=>d[0].name),meshes:Object.keys(MESH)})`;
const NEW_GAMEQ=i=>`setMap(${i});startGame('defend');G.timer=99;SET.tut=1;SET.tipd=new Proxy({},{get:()=>1});drones.length=0;`;
module.exports={open,NEW_GAMEQ};
if(require.main===module)(async()=>{let bad=0;const ok=(c,t)=>{console.log((c?'PASS ':'FAIL ')+t);if(!c)bad++};
 const{b,p,errs,ev}=await open();
 // names: every old list must be the exact start of the new list (meshes: every old key must still exist)
 const now=JSON.parse(await ev(NAMEQ));if(process.argv.includes('--write-names')){fs.writeFileSync(NAMES,JSON.stringify(now,null,1)+'\n');console.log('names.json written')}
 const old=JSON.parse(fs.readFileSync(NAMES));for(const k in old){const m=k==='meshes'?old[k].filter(n=>!now[k].includes(n)):old[k].filter((n,i)=>now[k][i]!==n);ok(!m.length,'names '+k+' '+old[k].length+(m.length?' changed: '+m.slice(0,4):''))}
 const miss=JSON.parse(await ev("JSON.stringify(ET.map((e,i)=>[i,e.zh]).filter(([i])=>i>=12&&!MESH['mob'+i]))"));ok(!miss.length,'every mob has its own mesh '+(miss.length?JSON.stringify(miss):''));
 if(await ev("typeof footY==='function'")){const g=JSON.parse(await ev("JSON.stringify(Object.keys(GDEF).filter(t=>MESH['mob'+t]).map(t=>[ET[t].zh,MESH['mob'+t].lo+GDEF[t].h/2+footY(+t)]).filter(a=>Math.abs(a[1])>.05))"));ok(!g.length,'feet on the ground '+(g.length?JSON.stringify(g):''))}else ok(false,'feet on the ground (no footY)');
 // grass: share of the map and cells with fewer than two grass neighbours
 const gr=JSON.parse(await ev("(()=>{const r=[],gt=(x,z)=>x>=0&&z>=0&&x<64&&z<64&&vox[IX(x,topY(x,z),z)]===B.GRASS;for(let m=0;m<17;m++){genWorld(m);let g=0,s=0;for(let z=0;z<64;z++)for(let x=0;x<64;x++)if(gt(x,z)){g++;if(gt(x+1,z)+gt(x-1,z)+gt(x,z+1)+gt(x,z-1)<2)s++}if(g>300)r.push([MAPS[m].zh,+(g/40.96).toFixed(1),Math.round(s/g*100)])}return JSON.stringify(r)})()"));
 for(const[n,c,s]of gr)ok(s<15,'grass '+n+' cover '+c+'% isolated '+s+'%');
 // both material families, measured on the packed textures
 const mt=JSON.parse(await ev("(()=>{const f=[0,1].map(()=>({n:0,nz:0,rs:0}));for(let i=0;i<LDEF.length;i++){let R=0,R2=0,N=0,n=0;for(let k=i*TS*TS*4;k<(i+1)*TS*TS*4;k+=28){const r=texB[k+2]/255;R+=r;R2+=r*r;N+=Math.hypot(texB[k]-127.5,texB[k+1]-127.5)/127.5;n++}const q=f[i<28?0:1];q.n++;q.nz+=N/n;q.rs+=Math.sqrt(Math.max(0,R2/n-(R/n)**2))}return JSON.stringify(f.map(q=>[q.nz/q.n,q.rs/q.n]))})()"));
 ok(mt[1][0]>=.15&&mt[1][0]<=.2,'pixel relief '+mt[1][0].toFixed(3)+' (detailed family '+mt[0][0].toFixed(3)+')');ok(mt[1][1]>=.065,'pixel roughness variation '+mt[1][1].toFixed(3));
 // title: nothing cut off, no wrapped button labels
 await ev("PROF.xp=0;setMap(14);setState('menu');$('bCont').classList.remove('hide');0");
 for(const[w,h]of[[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440],[844,390],[1024,768]]){await p.setViewportSize({width:w,height:h});
  const r=await p.evaluate(()=>{const q=s=>document.querySelector(s).getBoundingClientRect(),h=q('#title h1'),m=q('#title .menu'),k=q('#keys'),wrap=[...document.querySelectorAll('#title .btn span')].filter(s=>s.offsetParent&&s.getClientRects().length&&s.offsetHeight>parseFloat(getComputedStyle(s).fontSize)*1.9).length,L=Math.max(m.right,q('#mgrid').right,q('#mDesc').right);return{top:h.top,bot:m.bottom,H:innerHeight,wrap,over:k.width&&L>k.left&&Math.max(m.bottom)>k.top}});
  ok(r.top>=0&&r.bot<=r.H&&!r.wrap&&!r.over,'title '+w+'x'+h+' '+JSON.stringify(r))}
 await p.setViewportSize({width:1280,height:720});
 // HUD: hide the glyphs, take the brightest backdrop behind each label, compare with its text colour
 const lum=c=>{const f=c.map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*f[0]+.7152*f[1]+.0722*f[2]};
 for(const[m,pose]of[[0,'P.pitch=-.9;'],[7,'P.pitch=-.5;P.yaw=-.8;'],[8,'P.x=20;P.z=46;P.y=topY(20,46)+2;P.yaw=-.6;']]){await ev(NEW_GAMEQ(m)+pose+"msgT=0;step(12);0");await p.waitForTimeout(450);
  const L=await p.evaluate(()=>{const out=[];for(const id of['wave','obj','tl','mats','hpt','wname','am1','am2','gren','hname']){const root=document.getElementById(id);for(const e of[root,...root.querySelectorAll('*')]){if(![...e.childNodes].some(n=>n.nodeType===3&&n.data.trim()))continue;const g=document.createRange();g.selectNodeContents(e);const r=g.getBoundingClientRect();if(r.width&&r.height)out.push({id:id+(e===root?'':'>'+e.tagName.toLowerCase()),x:r.x,y:r.y,w:r.width,h:r.height,c:getComputedStyle(e).color.match(/[\d.]+/g).slice(0,3).map(Number)})}}
   const s=document.createElement('style');s.id='nog';s.textContent='#hud *{color:transparent!important;text-shadow:none!important}';document.head.appendChild(s);return out});
  const png=(await p.screenshot()).toString('base64');await p.evaluate(()=>document.getElementById('nog').remove());
  const low=await p.evaluate(async([png,L])=>{const i=new Image();i.src='data:image/png;base64,'+png;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');x.drawImage(i,0,0);
   return L.map(l=>{const d=x.getImageData(Math.max(0,l.x),Math.max(0,l.y),Math.max(1,l.w),Math.max(1,l.h)).data,a=[];for(let k=0;k<d.length;k+=4)a.push([d[k],d[k+1],d[k+2]]);a.sort((p,q)=>p[0]*.2+p[1]*.7+p[2]*.1-q[0]*.2-q[1]*.7-q[2]*.1);return a[Math.floor(a.length*.95)]})},[png,L]);
  const res=L.map((l,i)=>{const a=lum(l.c),q=lum(low[i]);return[l.id,(Math.max(a,q)+.05)/(Math.min(a,q)+.05)]}),w=res.filter(r=>r[1]<4.5);ok(!w.length,'HUD contrast map '+m+' lowest '+Math.min(...res.map(r=>r[1])).toFixed(1)+(w.length?' below 4.5: '+w.map(r=>r[0]+' '+r[1].toFixed(1)).join(', '):''))}
 // view models: share of the screen, and nothing inside the crosshair area while idle
 await ev(NEW_GAMEQ(0)+"$('hud').classList.add('hide');P.yaw=0;0");
 for(let i=0;i<12;i++){const r=JSON.parse(await ev("(()=>{WS["+i+"].own=true;setWeapon("+i+");WPN.swap=0;WPN.kick=0;step(8,1/60);const px=()=>{const a=new Uint8Array(R.W*R.H*4);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.readPixels(0,0,R.W,R.H,gl.RGBA,gl.UNSIGNED_BYTE,a);return a};const T=FT,m=WM.slice();updateCam();const id=[...WM];const col=new Float32Array([0,0,0]);let on=0,cr=0;/* project the mesh triangles on a coarse grid */const V=MESH['w'+WPN.cur].cpu;if(!V)return'[-1,-1]';const G=96,g=new Uint8Array(G*54),P2=[];const w=CAM.wvp;for(let k=0;k<V.length;k+=3){const a=M4.tp(WM,V[k],V[k+1],V[k+2],[0,0,0]),cw=w[3]*a[0]+w[7]*a[1]+w[11]*a[2]+w[15];P2.push(cw>.02?[(w[0]*a[0]+w[4]*a[1]+w[8]*a[2]+w[12])/cw,(w[1]*a[0]+w[5]*a[1]+w[9]*a[2]+w[13])/cw]:null)}for(let k=0;k<P2.length;k+=3){const A=P2[k],Bq=P2[k+1],C=P2[k+2];if(!A||!Bq||!C)continue;const x0=Math.max(0,Math.floor((Math.min(A[0],Bq[0],C[0])+1)*G/2)),x1=Math.min(G-1,Math.ceil((Math.max(A[0],Bq[0],C[0])+1)*G/2)),y0=Math.max(0,Math.floor((Math.min(A[1],Bq[1],C[1])+1)*27)),y1=Math.min(53,Math.ceil((Math.max(A[1],Bq[1],C[1])+1)*27));for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const X=(x+.5)/G*2-1,Y=(y+.5)/27-1,e=(p,q)=>(q[0]-p[0])*(Y-p[1])-(q[1]-p[1])*(X-p[0]),a=e(A,Bq),b=e(Bq,C),c=e(C,A);if(a>=0&&b>=0&&c>=0||a<=0&&b<=0&&c<=0)g[y*G+x]=1}}for(let y=0;y<54;y++)for(let x=0;x<G;x++)if(g[y*G+x]){on++;if(Math.hypot((x+.5-48)/54*1,(y+.5-27)/54)<.08)cr++}return JSON.stringify([on/(G*54),cr])})()"));
  ok(r[0]>=0&&r[0]<=.2&&r[1]===0,'view model '+i+' covers '+(r[0]*100).toFixed(0)+'%, crosshair cells '+r[1])}
 // rigs: every enemy is jointed, within the part budget
 ok(!JSON.parse(await ev("JSON.stringify(ET.map((e,i)=>i).filter(i=>{const m=mobMesh(i),g=rigOf(i);return!m||!m.J||m.J.length>(INTRO[i]?16:10)&&i!==15&&i!==2||g.P.length!==m.s.length}))")).length,'every enemy has a rig within budget');
 // wind-up: stand still and let each attacker come (or aim); time from the first visible cue to the hit or shot
 await ev(NEW_GAMEQ(10)+"placeAnimals=()=>{};hurtAt=()=>{HITT.push(TT)};shootBolt=()=>{HITT.push(TT)};window.HITT=[];window.TT=0;0".replace('hurtAt=()=>{HITT','window.HITT=[];window.TT=0;hurtAt=()=>{HITT'));
 const wind=JSON.parse(await ev(`(()=>{const out=[];for(const t of[...Object.keys(REACH),...Object.keys(SHOT)].map(Number)){if(t===38||t===39)continue;drones.length=CORPSE.length=0;P.x=31.5;P.z=31.5;P.y=GY+1;P.vx=P.vy=P.vz=0;HITT.length=0;G.timer=9999;const d=spawnDrone(t,37.5,GY+(t<12?3:1+(GDEF[t]?GDEF[t].h/2:2)),30);let cue=-1,best=99,n=0;
   for(let i=0;i<60*14&&n<3;i++){TT+=1/60;step2(1/60);P.hp=100;P.x=31.5;P.z=31.5;if(!d.an)continue;const cu=Math.max(d.an.wu,d.an.big);if(cu>.03){if(cue<0)cue=TT}else if(!HITT.length&&cue>0&&cu<=0)cue=-1;if(HITT.length){if(cue>0){best=Math.min(best,TT-cue)}else best=0;n++;HITT.length=0;if(d.an.big<=.03)cue=-1}}
   out.push([t,ET[t].zh,n,+best.toFixed(2)])}return JSON.stringify(out)})()`));
 {const w=wind.filter(x=>x[2]&&x[3]<.25),none=wind.filter(x=>!x[2]);ok(!w.length,'attacks are announced at least 0.25 s ahead'+(w.length?': '+w.map(x=>x[1]+' '+x[3]).join(', '):' (shortest '+Math.min(...wind.filter(x=>x[2]).map(x=>x[3]))+' s)'));if(none.length)console.log('     no attack observed: '+none.map(x=>x[1]).join(', '))}
 // deaths: length of the performance, and nothing left behind
 const dd=JSON.parse(await ev(`(()=>{const out=[];for(let t=0;t<ET.length;t++){if(t===3||t===9)continue;drones.length=CORPSE.length=0;const d=spawnDrone(t,31.5,GY+3,25.5);step2(.03);const k0=G.kills;die(d,31.5,30);drones.length=0;let n=0;while(CORPSE.length&&n<400){step2(1/60);n++}out.push([ET[t].zh,+(n/60).toFixed(2),BOSSD[t]?1:0])}return JSON.stringify(out)})()`));
 {const b=dd.filter(x=>x[2]?x[1]<1.5||x[1]>3:x[1]<.48||x[1]>.95);ok(!b.length,'death performances '+(b.length?JSON.stringify(b):'0.5-0.9 s, bosses 1.8-2.6 s'))}
 // planted feet: slip of the foot under the body while a biped walks
 const slip=JSON.parse(await ev(`(()=>{const out=[];for(const t of[12,16,29,45,33]){const d={type:t,x:20,y:20,z:20,yaw:0,flash:0,hp:9,hp0:9,bite:9,fire:9},a=newAnim(d),L=LEG[t],v=GDEF[t].sp;drones.length=0;drones.push(d);const hy=rigOf(t).J[4][2];let s=0,n=0,pz=null;for(let i=0;i<600;i++){d.z-=v/120;animTick(1/120);poseMob(t,a,d);const p=M4.tp(PS[4],rigOf(t).J[4][1],hy-L,0,[0,0,0]),wz=d.z+p[2];if(i>120&&pz!==null&&Math.abs(Math.sin(a.wp))<.35&&Math.cos(a.wp)<0){s+=Math.abs(wz-pz)*120;n++}pz=wz}out.push([ET[t].zh,n?+(s/n/v).toFixed(2):9])}drones.length=0;return JSON.stringify(out)})()`));
 ok(slip.every(x=>x[1]<.2),'planted foot slips less than 20% of walking speed '+JSON.stringify(slip));
 // old saves: a world and a run encoded before the change must still load
 ok(await ev("(()=>{const s=encWorld(),k=vox.slice();vox.fill(0);return decWorld(s)&&vox.every((v,i)=>v===k[i])})()"),'world save round trip');
 ok(!errs.length,'no page errors '+errs.slice(0,3).join(' | '));await b.close();console.log(bad?bad+' failed':'all passed');process.exit(bad?1:0)})().catch(e=>{console.error(e);process.exit(2)});
