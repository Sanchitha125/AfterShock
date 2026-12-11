import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import './style.css';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const state = { player:'', city:'', money:12000, day:1, population:120, buildings:new Map(), selected:null, tab:'city', resilience:24, waterSolved:false, weather:'clear', disaster:null, destroyed:0, score:0, aiMode:'LOCAL CPU', aiMessage:'I’m mapping your city. Build essential services and I’ll identify your biggest risk.', lastTip:0 };
const GRID=12, TILE=1.12, HALF=(GRID-1)/2;
const tools = {
 city:[['home','🏠','Homes',650,'Housing'],['hospital','🏥','Hospital',1800,'Health'],['school','🏫','School',1200,'Education'],['park','🌳','Park',450,'Green cover'],['market','🏬','Market',900,'Commerce'],['fire','🚒','Fire station',1450,'Emergency']],
 infra:[['road','🛣️','Road',90,'Transport'],['power','⚡','Power plant',1700,'Electricity'],['water','🚰','Water tank',1150,'Water'],['drain','▤','Drainage',550,'Stormwater'],['pump','💧','Pump station',1250,'Flood control'],['pipe','〰️','Pipe link',120,'Water line']],
 defence:[['seawall','🧱','Sea wall',900,'Coastal shield'],['shelter','🛟','Safe shelter',1300,'Evacuation'],['quake','🏗️','Quake-safe hub',1550,'Seismic safety'],['wetland','🪷','Wetland',700,'Flood buffer']]
};
const allTools=Object.fromEntries(Object.values(tools).flat().map(t=>[t[0],{id:t[0],icon:t[1],name:t[2],cost:t[3],desc:t[4]}]));
let scene,camera,renderer,controls,raycaster,mouse,groundGroup,buildingGroup,waterGroup,clock,frameCount=0,lastFps=performance.now(),currentFPS=0,webnnContext=null,webnnGraph=null;
const tileMeshes=[],tileByKey=new Map(),buildingMeshes=new Map();
const mat=(color,roughness=.85,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
const M={grass:mat('#83b99a'),grass2:mat('#91c6a2'),sand:mat('#d8c18e'),water:mat('#4b9eb8',.28,.1),road:mat('#526978'),line:mat('#dce3c9'),white:mat('#edf0df'),dark:mat('#294858'),roof:mat('#e78f65'),roof2:mat('#5a9aa1'),glass:mat('#a6d7dc',.35),green:mat('#4f9b70'),concrete:mat('#b8c3bd'),red:mat('#d9675f'),yellow:mat('#e9c66c'),pipe:mat('#8fd6cb'),flood:mat('#338fb3',.25)};

const apartmentLoader=new GLTFLoader();
let apartmentModel=null;
apartmentLoader.load('/models/apartment.glb',gltf=>{
 apartmentModel=gltf.scene;
 apartmentModel.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});
 for(const building of state.buildings.values()){
  if(building.id==='home'){
   building.mesh.clear();
   const apartment=apartmentModel.clone(true);
   apartment.scale.setScalar(.055); apartment.position.y=.04; apartment.rotation.y=Math.PI/4;
   building.mesh.add(apartment);
  }
 }
},undefined,error=>console.error('Could not load apartment model:',error));
const hospitalLoader=new GLTFLoader();
let hospitalModel=null;
hospitalLoader.load('/models/hospital.glb',gltf=>{
 hospitalModel=gltf.scene;
 hospitalModel.updateMatrixWorld(true);
 const bounds=new THREE.Box3().setFromObject(hospitalModel);
 const size=bounds.getSize(new THREE.Vector3());
 const center=bounds.getCenter(new THREE.Vector3());
 const scale=1.1/Math.max(size.x,size.z);
 hospitalModel.scale.setScalar(scale);
 hospitalModel.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
 hospitalModel.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});
 for(const building of state.buildings.values()){
  if(building.id==='hospital'){
   building.mesh.clear();
   building.mesh.add(hospitalModel.clone(true));
  }
 }
},undefined,error=>console.error('Could not load hospital model:',error));

function initScene(canvas, intro=false){
 const sc=new THREE.Scene(); sc.background=new THREE.Color(intro?'#0b2431':'#a8d5d0'); sc.fog=new THREE.Fog(intro?'#0b2431':'#a8d5d0',intro?20:24,intro?55:48);
 const cam=new THREE.PerspectiveCamera(42,1,.1,120); cam.position.set(intro?13:13.5,intro?13:17,intro?17:18); cam.lookAt(0,0,0);
 const ren=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'}); ren.setPixelRatio(Math.min(devicePixelRatio,1.7)); ren.shadowMap.enabled=true; ren.shadowMap.type=THREE.PCFSoftShadowMap; ren.outputColorSpace=THREE.SRGBColorSpace; ren.toneMapping=THREE.ACESFilmicToneMapping; ren.toneMappingExposure=1.15;
 sc.add(new THREE.HemisphereLight('#e9ffff','#547c68',2.0)); const sun=new THREE.DirectionalLight('#fff2d5',2.6);sun.position.set(-9,18,10);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-14;sun.shadow.camera.right=14;sun.shadow.camera.top=14;sun.shadow.camera.bottom=-14;sc.add(sun);
 const resize=()=>{const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight;cam.aspect=w/h;cam.updateProjectionMatrix();ren.setSize(w,h,false)};new ResizeObserver(resize).observe(canvas);resize();
 return {scene:sc,camera:cam,renderer:ren,sun};
}
function addBox(parent,x,y,z,sx,sy,sz,material,cast=true){const o=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),material);o.position.set(x,y+sy/2,z);o.castShadow=cast;o.receiveShadow=true;parent.add(o);return o;}
function makeTree(parent,x,z,scale=1){const g=new THREE.Group();g.position.set(x,0,z);const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.07*scale,.11*scale,.48*scale,7),mat('#9a7251'));trunk.position.y=.24*scale;g.add(trunk);for(let i=0;i<3;i++){const crown=new THREE.Mesh(new THREE.IcosahedronGeometry((.34-i*.035)*scale,1),mat(['#4c9c70','#63ae78','#398764'][i]));crown.position.set((i-1)*.14*scale,.62*scale+i*.16*scale,0);crown.castShadow=true;g.add(crown)}parent.add(g);return g;}
function makeBuilding(type,x,z,parent){const g=new THREE.Group();g.position.set(x,0,z);const w=type==='home'?0.68: type==='hospital'?0.82:0.76, d=type==='home'?0.68:0.78;let h=1.0;
 if(type==='home'){h=.72;
  if(apartmentModel){
   const apartment=apartmentModel.clone(true);
   apartment.scale.setScalar(.055);
   apartment.position.y=.04;
   apartment.rotation.y=Math.PI/4;
   g.add(apartment);
  }else{
   addBox(g,0,0,0,w,h,d,mat('#f2d7a5'));const roof=new THREE.Mesh(new THREE.ConeGeometry(.58,.48,4),M.roof);roof.position.y=1.0;roof.rotation.y=Math.PI/4;roof.castShadow=true;g.add(roof);addBox(g,0,.2,d/2+.008,.16,.3,.035,M.dark,false);
  }
 }
 else if(type==='hospital'){h=1.25;
  if(hospitalModel){
   g.add(hospitalModel.clone(true));
  }else{
   addBox(g,0,0,0,w,h,d,M.white);addBox(g,0,.3,d/2+.02,.28,.1,.045,M.red,false);addBox(g,0,.2,d/2+.025,.09,.3,.045,M.red,false);addBox(g,0,h,0,w+.08,.1,d+.08,M.red);for(let i=0;i<2;i++)for(let j=0;j<2;j++)addBox(g,-.23+i*.46,.48+j*.42,d/2+.012,.13,.13,.025,M.glass,false);
  }
 }
 else if(type==='school'){h=1.0;addBox(g,0,0,0,w,h,d,mat('#f0d18b'));addBox(g,0,h,0,w+.1,.12,d+.1,M.roof);addBox(g,0,.55,d/2+.02,.3,.28,.04,M.glass,false);}
 else if(type==='market'){h=.85;addBox(g,0,0,0,w,h,d,mat('#c3d6d0'));addBox(g,0,h,0,w+.12,.15,d+.12,M.roof2);addBox(g,0,.2,d/2+.02,.45,.3,.04,M.glass,false);}
 else if(type==='fire'){h=.75;addBox(g,0,0,0,w,h,d,mat('#e7d6b9'));addBox(g,0,h,0,w+.12,.12,d+.12,M.red);addBox(g,0,.25,d/2+.02,.38,.26,.04,M.dark,false);}
 else if(type==='power'){h=.75;addBox(g,0,0,0,.8,h,.75,mat('#9aadb0'));addBox(g,0,.83,0,.88,.12,.82,M.yellow);for(let i=-1;i<=1;i++)addBox(g,i*.22,.25,.4,.08,.38,.04,M.dark,false);}
 else if(type==='water'){h=.25;addBox(g,0,0,0,.9,.22,.85,M.concrete);const tank=new THREE.Mesh(new THREE.CylinderGeometry(.34,.34,.65,12),M.glass);tank.position.y=.7;tank.castShadow=true;g.add(tank);const top=new THREE.Mesh(new THREE.CylinderGeometry(.36,.36,.08,12),M.white);top.position.y=1.07;g.add(top);}
 else if(type==='drain'){addBox(g,0,0,0,.88,.12,.88,M.dark);for(let i=-2;i<=2;i++)addBox(g,i*.14,.13,0,.045,.025,.75,M.concrete,false);}
 else if(type==='pump'){addBox(g,0,0,0,.8,.48,.8,M.roof2);const cyl=new THREE.Mesh(new THREE.CylinderGeometry(.17,.17,.22,12),M.yellow);cyl.rotation.z=Math.PI/2;cyl.position.set(0,.68,0);g.add(cyl);}
 else if(type==='seawall'){addBox(g,0,0,0,1.05,.62,.36,mat('#b7c8c5'));for(let i=-1;i<=1;i++)addBox(g,i*.32,.63,0,.08,.16,.38,M.white);}
 else if(type==='shelter'){addBox(g,0,0,0,.86,.78,.86,mat('#d7e2d8'));addBox(g,0,.8,0,.96,.12,.96,M.yellow);addBox(g,0,.24,.44,.3,.28,.04,M.dark,false);}
 else if(type==='quake'){addBox(g,0,0,0,.86,1.0,.86,mat('#c6d3d0'));addBox(g,0,1.03,0,.94,.12,.94,M.roof2);for(let y=.25;y<.9;y+=.3)addBox(g,0,y,.44,.48,.08,.03,M.yellow,false);}
 else if(type==='wetland'||type==='park'){const pond=new THREE.Mesh(new THREE.CircleGeometry(.35,12),type==='wetland'?M.water:M.grass);pond.rotation.x=-Math.PI/2;pond.position.y=.03;g.add(pond);for(let i=0;i<5;i++){const a=i*1.25;makeTree(g,Math.cos(a)*.31,Math.sin(a)*.31,.6)}}
 else if(type==='road'){const road=new THREE.Mesh(new THREE.BoxGeometry(1.1,.035,1.1),M.road);road.position.y=.02;g.add(road);for(let i=-1;i<=1;i++)addBox(g,0,.045,i*.31,.045,.01,.13,M.line,false);}
 else if(type==='pipe'){addBox(g,0,.04,0,.8,.08,.8,M.dark,false);const p=new THREE.Mesh(new THREE.CylinderGeometry(.07,.07,.9,8),M.pipe);p.rotation.z=Math.PI/2;p.position.y=.16;g.add(p)}
 else if(type==='park'){makeTree(g,0,0,1)}
 parent.add(g);return g;
}
function key(c,r){return `${c},${r}`}
function worldPos(c,r){return {x:(c-HALF)*TILE,z:(r-HALF)*TILE}}
function createWorld(){
 groundGroup=new THREE.Group();buildingGroup=new THREE.Group();waterGroup=new THREE.Group();scene.add(groundGroup,waterGroup,buildingGroup);
 const base=new THREE.Mesh(new THREE.PlaneGeometry(18,18),M.sand);base.rotation.x=-Math.PI/2;base.position.y=-.08;base.receiveShadow=true;groundGroup.add(base);
 const water=new THREE.Mesh(new THREE.PlaneGeometry(18,3.2),M.water);water.rotation.x=-Math.PI/2;water.position.set(0,-.015,7.35);water.receiveShadow=true;waterGroup.add(water);
 const shore=new THREE.Mesh(new THREE.PlaneGeometry(18,.8),mat('#d8c99b'));shore.rotation.x=-Math.PI/2;shore.position.set(0,-.005,5.55);groundGroup.add(shore);
 for(let r=0;r<GRID;r++)for(let c=0;c<GRID;c++){const p=worldPos(c,r);const isWater=r>=10;const tile=new THREE.Mesh(new THREE.BoxGeometry(TILE-.025,.09,TILE-.025),isWater?M.water:((c+r)%2?M.grass:M.grass2));tile.position.set(p.x,isWater?-.02:0,p.z);tile.receiveShadow=true;tile.userData={c,r,isWater};groundGroup.add(tile);tileMeshes.push(tile);tileByKey.set(key(c,r),tile);if(!isWater){const edge=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(TILE-.025,.09,TILE-.025)),new THREE.LineBasicMaterial({color:'#477b6b',transparent:true,opacity:.24}));edge.position.copy(tile.position);groundGroup.add(edge)}}
 // decorative coastline, tiny rocks and palms
 for(let i=0;i<10;i++){const x=-6+i*1.32;const palm=new THREE.Group();palm.position.set(x,0,5.55+(i%2)*.2);const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.045,.08,.75,6),mat('#987552'));trunk.position.y=.37;palm.add(trunk);for(let k=0;k<5;k++){const leaf=new THREE.Mesh(new THREE.ConeGeometry(.12,.75,5),mat('#4d966e'));leaf.position.set(Math.cos(k*1.25)*.3,.72,Math.sin(k*1.25)*.3);leaf.rotation.z=Math.cos(k*1.25)*.8;leaf.rotation.x=Math.sin(k*1.25)*.8;palm.add(leaf)}groundGroup.add(palm)}
 raycaster=new THREE.Raycaster();mouse=new THREE.Vector2();
}
function placeBuilding(id,c,r,free=false){const p=worldPos(c,r),k=key(c,r),tool=allTools[id];if(!tool)return false;if(c<0||c>=GRID||r<0||r>=10){toast('That tile is underwater. Build on land or protect the coast first.');return false}if(state.buildings.has(k)){toast('This tile is occupied. Choose an empty tile.');return false}if(!free&&state.money<tool.cost){toast('Not enough credits. Advance time or plan a smaller build.');return false}if(!free)state.money-=tool.cost;const obj=makeBuilding(id,p.x,p.z,buildingGroup);obj.userData={id,c,r};state.buildings.set(k,{id,c,r,mesh:obj});buildingMeshes.set(k,obj);updateUI();return true}
function removeBuilding(k){const b=state.buildings.get(k);if(!b)return;buildingGroup.remove(b.mesh);if(b.id!=='home'&&b.id!=='hospital')b.mesh.traverse(o=>{if(o.geometry)o.geometry.dispose()});state.buildings.delete(k);buildingMeshes.delete(k)}
function addStarterCity(){placeBuilding('home',4,4,true);placeBuilding('home',7,3,true);placeBuilding('road',5,5,true);placeBuilding('road',6,5,true);placeBuilding('road',7,5,true);placeBuilding('park',3,6,true);state.money=12000;}
function selectTool(id){state.selected=id;$$('.tool-card').forEach(x=>x.classList.toggle('selected',x.dataset.tool===id));$('#selected-label').textContent=`TOOL: ${allTools[id].name.toUpperCase()}`;$('#selection-hint').textContent=`${allTools[id].name.toUpperCase()} · CLICK AN EMPTY LAND TILE`;}
function renderTools(){const list=$('#tool-list');list.innerHTML='';for(const t of tools[state.tab]){const b=document.createElement('button');b.className='tool-card';b.dataset.tool=t[0];b.innerHTML=`<span class="tool-icon">${t[1]}</span><b>${t[2]}</b><small>₹ ${t[3].toLocaleString('en-IN')}</small>`;b.addEventListener('click',()=>selectTool(t[0]));list.append(b)}}
function handleWorldClick(e){const rect=renderer.domElement.getBoundingClientRect();mouse.x=((e.clientX-rect.left)/rect.width)*2-1;mouse.y=-((e.clientY-rect.top)/rect.height)*2+1;raycaster.setFromCamera(mouse,camera);const hits=raycaster.intersectObjects(tileMeshes,false);if(!hits.length)return;const t=hits[0].object.userData;$('#coord-x').textContent=t.c+1;$('#coord-y').textContent=t.r+1;if(t.isWater){toast('Ocean tile. Sea walls can only be placed along the shore.');return}if(!state.selected){toast('Choose a structure from the build menu first.');return}if(placeBuilding(state.selected,t.c,t.r)){toast(`${allTools[state.selected].name} placed · −₹${allTools[state.selected].cost.toLocaleString('en-IN')}`);runAdvisor()}}
function getStats(){const counts={};for(const b of state.buildings.values())counts[b.id]=(counts[b.id]||0)+1;const n=state.buildings.size, parks=(counts.park||0)+(counts.wetland||0),drains=counts.drain||0,pumps=counts.pump||0,walls=counts.seawall||0,homes=counts.home||0;const power=Math.min(100,(counts.power||0)*42+(counts.quake||0)*5);const water=state.waterSolved?Math.min(100,35+(counts.water||0)*35+(counts.pump||0)*8):Math.min(22,(counts.water||0)*10);const green=Math.min(100,parks*17+(counts.wetland||0)*12);const health=Math.min(100,(counts.hospital||0)*55+(counts.shelter||0)*10);const essential=Math.min(100,(counts.hospital||0)*22+(counts.fire||0)*15+(counts.school||0)*8+(counts.shelter||0)*10+(counts.water||0)*8+(counts.power||0)*8);const road=(counts.road||0);const coverage=Math.min(100,homes*9+road*2);const resilience=Math.round(Math.min(100,10+parks*3+drains*7+pumps*8+walls*7+(counts.shelter||0)*7+(counts.quake||0)*8+(counts.hospital||0)*6+(counts.fire||0)*4+(counts.water||0)*4+(counts.power||0)*4+(state.waterSolved?12:0)));return {counts,n,power,water,green,health,essential,coverage,resilience,parks,drains,pumps,walls,homes,road}}
function updateUI(){const s=getStats();state.resilience=s.resilience;$('#money').textContent=`₹ ${state.money.toLocaleString('en-IN')}`;$('#population').textContent=Math.max(120,120+s.homes*85-state.destroyed*18).toLocaleString('en-IN');$('#day').textContent=String(state.day).padStart(2,'0');$('#resilience').textContent=s.resilience;for(const [id,v] of [['power',s.power],['water',s.water],['green',s.green],['health',s.health]]){$(`#${id}-value`).textContent=`${v}%`;$(`#${id}-bar`).style.width=`${v}%`}$('#water-status').textContent=state.waterSolved?'CONNECTED':'OFFLINE';$('#water-status').classList.toggle('online',state.waterSolved);$('#score-ring').style.background=`conic-gradient(#c7f36b ${s.resilience*3.6}deg,#34566a 0deg)`;$('#score-ring').style.border='3px solid #0f2b3c';$('#score-ring').style.boxShadow=`inset 0 0 0 3px #0f2b3c`;}
function runAdvisor(){const s=getStats();const risks=[{v:!s.counts.hospital,score:25,msg:'No hospital detected. Add a hospital so injured citizens can receive care.'},{v:!s.counts.fire,score:15,msg:'Fire response is missing. A fire station limits cascading damage after a disaster.'},{v:!state.waterSolved,score:24,msg:'Water lifeline is not connected. Solve the pipe puzzle to unlock water security.'},{v:s.green<20,score:12,msg:'Green cover is low. Parks and wetlands absorb runoff and reduce flood peaks.'},{v:s.drains<2,score:14,msg:'Drainage capacity is weak. Place at least two drains in low-lying blocks.'},{v:s.walls<3,score:20,msg:'The coast is exposed. Build a continuous sea-wall line before testing a tsunami.'},{v:!s.counts.power,score:10,msg:'Your city has no power plant. Critical services need reliable electricity.'},{v:!s.counts.shelter,score:10,msg:'No evacuation shelter yet. Add one for citizens displaced by coastal hazards.'}].filter(x=>x.v).sort((a,b)=>b.score-a.score);const msg=risks[0]?.msg||'Strong foundations. Expand essential services and test your city against a monsoon before raising the difficulty.';state.aiMessage=msg;$('#ai-message').textContent=msg;return {stats:s,risks}}
function aiFeatureVector(){const s=getStats();return new Float32Array([s.green/100,s.water/100,s.health/100,s.walls/8,Math.min(1,s.drains/5)]);}
async function initWebNN(){try{if(!navigator.ml?.createContext)return;webnnContext=await navigator.ml.createContext({deviceType:'npu'});const B=webnnContext.createGraphBuilder?.()||new globalThis.MLGraphBuilder(webnnContext);const input=B.input('features',{dataType:'float32',shape:[1,5]});const weights=B.constant({dataType:'float32',shape:[5,3]},new Float32Array([.3,.1,.4,.2,.1,.2,.1,.1,.1,.2,.2,.2,.3,.3,.1]));const bias=B.constant({dataType:'float32',shape:[1,3]},new Float32Array([.1,.1,.1]));const out=B.sigmoid(B.add(B.matmul(input,weights),bias));webnnGraph=await B.build({risk:out});state.aiMode='WEBNN NPU';$('#ai-hardware').textContent='WEBNN NPU';}catch(e){webnnContext=null;webnnGraph=null;state.aiMode='LOCAL CPU';$('#ai-hardware').textContent='LOCAL CPU'}}
async function evaluateAI(){const vector=aiFeatureVector();if(webnnContext&&webnnGraph){try{const result=await webnnContext.compute(webnnGraph,{features:vector});return {backend:'WebNN NPU',values:Array.from(result.risk)}}catch(e){}}const s=getStats();return {backend:'Local CPU rules',values:[1-s.water/100,1-s.green/100,1-s.health/100]}}
function openModal(title,body,actions=[]){const root=$('#modal-root');root.innerHTML=`<div class="modal-backdrop"><div class="modal"><div class="modal-head"><h3>${title}</h3><button class="modal-close">×</button></div><div class="modal-body">${body}</div><div class="modal-actions">${actions.map((a,i)=>`<button data-action="${i}" class="${a.primary?'confirm':''}">${a.label}</button>`).join('')}</div></div></div>`;root.querySelector('.modal-close').onclick=()=>root.innerHTML='';root.querySelector('.modal-backdrop').addEventListener('click',e=>{if(e.target.classList.contains('modal-backdrop'))root.innerHTML=''});actions.forEach((a,i)=>root.querySelector(`[data-action="${i}"]`).onclick=()=>{const close=a.run?.();if(close!==false)root.innerHTML=''});}
function pipePuzzle(){
 let rotations=[1,0,1];
 const draw=()=>{const cells=[`<div class="pipe-cell source">◉</div>`,...rotations.map((v,i)=>`<button class="pipe-cell ${v===0?'connected':''}" data-pipe="${i}">${v===0?'─':'│'}</button>`),`<div class="pipe-cell target">▣</div>`];return `<p>Rotate each pipe segment until the water source reaches the elevated tank. Click a segment to rotate it 90°.</p><div class="pipe-board">${cells.join('')}</div><p style="text-align:center;font:9px 'DM Mono';color:#8da7b6">SOURCE → → → → TANK</p><div id="pipe-feedback" style="text-align:center;color:#c7f36b;font:9px 'DM Mono'"></div>`};
 const bind=()=>{$('#modal-root').querySelectorAll('[data-pipe]').forEach(el=>el.onclick=()=>{rotations[+el.dataset.pipe]=1-rotations[+el.dataset.pipe];$('#modal-root .modal-body').innerHTML=draw();bind()})};
 openModal('WATER LIFELINE // PIPE PUZZLE',draw(),[
  {label:'RESET',run:()=>{rotations=[1,0,1];pipePuzzle();return false}},
  {label:'CHECK CONNECTION',primary:true,run:()=>{if(rotations.every(x=>x===0)){state.waterSolved=true;state.money+=600;updateUI();toast('Water network connected · +₹600 service grant');runAdvisor();return true}else{$('#pipe-feedback').textContent='FLOW BLOCKED — ALIGN ALL THREE SEGMENTS';return false}}}
 ]);
 bind();
}
function showAI(){const {stats:s,risks}=runAdvisor();evaluateAI().then(out=>{const rows=risks.slice(0,4).map(r=>`<li>${r.msg}</li>`).join('')||'<li class="good">No critical gaps detected. Your city is ready for a stress test.</li>';openModal('RESILIENCE AI // CITY DIAGNOSTICS',`<p>Local analysis of ${s.n} placed structures. Inference backend: <b class="good">${out.backend}</b>.</p><div class="disaster-result"><small>CURRENT RESILIENCE INDEX</small><br><strong>${s.resilience}/100</strong><p>Coverage: ${s.coverage}% · Water: ${s.water}% · Green cover: ${s.green}%</p></div><p><b>PRIORITY RECOMMENDATIONS</b></p><ol class="insight-list">${rows}</ol><p style="font-size:9px">AI adapts the next hazard intensity using your live resilience score. Analysis runs locally; no city data is sent to a server.</p>`,[{label:'BACK TO CITY',primary:true}])})}
function disaster(type){const s=getStats();const defs={rain:{name:'EXTREME MONSOON',icon:'🌧️',base:68,desc:'A severe rainfall system is moving inland. Drainage, green cover and pumps will determine flood depth.'},quake:{name:'EARTHQUAKE',icon:'〰️',base:62,desc:'A major ground-shift event is testing structural safety and emergency response.'},tsunami:{name:'TSUNAMI WARNING',icon:'🌊',base:78,desc:'A coastal surge is approaching. Sea walls, wetlands and evacuation shelters are critical.'}};const d=defs[type];const mitigation=type==='rain'?s.drains*8+s.parks*6+s.pumps*10+s.walls*2:type==='quake'?(s.counts.quake||0)*15+(s.counts.hospital||0)*6+(s.counts.shelter||0)*5:type==='tsunami'?s.walls*13+s.parks*3+(s.counts.wetland||0)*9+(s.counts.shelter||0)*7:0;const severity=Math.max(8,Math.min(100,d.base+(50-s.resilience)*.32-mitigation*.45));const loss=Math.max(0,Math.round((severity-25)*.42));const survival=Math.max(0,100-severity);const affected=Math.round(state.population*severity/150);state.destroyed+=Math.max(0,Math.round(loss/16));state.score+=Math.round(survival*1.5);state.money+=Math.max(0,Math.round((survival-45)*8));state.disaster=type;state.weather=type==='rain'?'rain':type==='tsunami'?'surge':'quake';$('#weather-label').textContent=type==='rain'?'🌧 MONSOON · 22°C':type==='tsunami'?'🌊 COASTAL SURGE · 24°C':'〰️ SEISMIC EVENT';$('#event-banner').textContent=`${d.icon} ${d.name} IN PROGRESS`;$('#event-banner').classList.remove('hidden');setTimeout(()=>$('#event-banner').classList.add('hidden'),5000);renderer.setClearColor(type==='rain'?'#789ba4':type==='tsunami'?'#659db4':'#b4b2a0');if(type==='rain'||type==='tsunami')makeFlood(type,severity);else shakeWorld();state.day+=7;updateUI();const grade=survival>=75?'RESILIENT':survival>=48?'DAMAGED, BUT STANDING':'CRITICAL FAILURE';openModal(`${d.icon} ${d.name} // AFTER-ACTION REPORT`,`<p>${d.desc}</p><div class="disaster-result"><small>CITY SURVIVAL RATING · ${grade}</small><br><strong>${survival}%</strong><p>Hazard intensity: ${Math.round(severity)}% · Citizens affected: ${affected} · Resilience score: ${s.resilience}/100</p></div><p>${survival>=75?'Excellent planning. Your investments absorbed much of the impact.':survival>=48?'Your city survived, but critical systems need reinforcement. Review the AI recommendations.':'The city suffered major disruption. Rebuild essential services before the next event.'}</p><p class="good">Simulation reward: +${Math.max(0,Math.round((survival-45)*8)).toLocaleString('en-IN')} credits · +${Math.round(survival*1.5)} legacy points</p>`,[{label:'REVIEW CITY',primary:true,run:()=>{runAdvisor();return true}}]);runAdvisor();}
function makeFlood(type,severity){const floodMat=M.flood.clone();floodMat.transparent=true;floodMat.opacity=.36;const layer=new THREE.Mesh(new THREE.PlaneGeometry(14,14),floodMat);layer.rotation.x=-Math.PI/2;layer.position.set(0,.12+severity*.0005,0);layer.name='flood-layer';waterGroup.add(layer);setTimeout(()=>waterGroup.remove(layer),7500);}
function shakeWorld(){const start=camera.position.clone();let t=0;const shake=()=>{t++;camera.position.x=start.x+(Math.random()-.5)*.22;camera.position.z=start.z+(Math.random()-.5)*.22;if(t<25)requestAnimationFrame(shake);else{camera.position.copy(start);controls.update()}};shake()}
function advanceDay(){state.day+=30;const income=state.population*2+getStats().counts.market*90;state.money+=income;updateUI();toast(`30 days passed · +₹${income.toLocaleString('en-IN')} tax & trade revenue`);const {stats}=runAdvisor();if(stats.resilience>55&&Math.random()>.5){toast('AI forecast: stable weather window. Good time to expand.')} }
function saveGame(){const data={player:state.player,city:state.city,money:state.money,day:state.day,waterSolved:state.waterSolved,buildings:[...state.buildings.values()].map(({id,c,r})=>({id,c,r})),score:state.score,destroyed:state.destroyed};localStorage.setItem('aftershock-save-v1',JSON.stringify(data));toast('City saved locally on this device.')}
function loadGame(data){state.player=data.player;state.city=data.city;state.money=data.money;state.day=data.day;state.waterSolved=data.waterSolved;state.score=data.score||0;state.destroyed=data.destroyed||0;for(const b of data.buildings)placeBuilding(b.id,b.c,b.r,true);}
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove('show'),2600)}
function showGame(){scene=new THREE.Scene();const setup=initScene($('#game-canvas'));scene=setup.scene;camera=setup.camera;renderer=setup.renderer;controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.06;controls.maxPolarAngle=Math.PI/2.12;controls.minDistance=9;controls.maxDistance=27;controls.target.set(0,0,0);controls.update();createWorld();renderer.domElement.addEventListener('click',handleWorldClick);addStarterCity();$('#hud-city').textContent=state.city.toUpperCase();$('#hud-commander').textContent=`COMMANDER ${state.player.toUpperCase()}`;renderTools();updateUI();runAdvisor();$('#game').classList.remove('hidden');$('#login').classList.add('hidden');$('#intro').classList.add('hidden');initWebNN();animate();}
function animate(){if(!renderer)return;requestAnimationFrame(animate);controls?.update();renderer.render(scene,camera);frameCount++;const now=performance.now();if(now-lastFps>1000){currentFPS=Math.round(frameCount*1000/(now-lastFps));$('#fps').textContent=currentFPS;frameCount=0;lastFps=now}}
function introScene(){const setup=initScene($('#intro-canvas'),true);const sc=setup.scene,cam=setup.camera,ren=setup.renderer;const group=new THREE.Group();sc.add(group);const floor=new THREE.Mesh(new THREE.PlaneGeometry(12,12),mat('#173d46'));floor.rotation.x=-Math.PI/2;floor.position.y=-.1;group.add(floor);for(let z=-4;z<=4;z++)for(let x=-4;x<=4;x++){const h=.3+Math.random()*1.6;const b=addBox(group,x*.9,h/2,z*.9,.58,h,.58,mat(['#4e8e83','#d2b77e','#719fa3','#b17c68'][Math.floor(Math.random()*4)]));if(Math.random()>.5){const w=new THREE.Mesh(new THREE.BoxGeometry(.25,.2,.04),M.glass);w.position.set(x*.9,h*.55,z*.9+.3);group.add(w)}}for(let i=0;i<12;i++){const p=new THREE.Mesh(new THREE.BoxGeometry(.08,.05,4),M.yellow);p.position.set(-4.8+i*.85,.02,0);group.add(p)}const animateIntro=()=>{requestAnimationFrame(animateIntro);group.rotation.y=Math.sin(performance.now()*.00018)*.09;cam.position.x=13+Math.sin(performance.now()*.00013)*1.4;cam.lookAt(0,0,0);ren.render(sc,cam)};animateIntro()};

$('#enter-game').onclick=()=>{$('#intro').classList.add('hidden');$('#login').classList.remove('hidden');$('#player-name').focus()};
$('#start-city').onclick=()=>{state.player=$('#player-name').value.trim()||'Commander';state.city=$('#city-name').value.trim()||'Solara Bay';const saved=localStorage.getItem('aftershock-save-v1');if(saved){try{const d=JSON.parse(saved);if(d.city===state.city){openModal('RESTORE CITY // SAVE FOUND',`A local save for ${d.city} was found. Continue your previous city or start a fresh simulation?`,[{label:'NEW CITY',run:()=>{state.money=12000;state.day=1;state.waterSolved=false;state.buildings.clear();showGame();return true}},{label:'RESTORE SAVE',primary:true,run:()=>{showGame();for(const b of [...state.buildings.keys()])removeBuilding(b);loadGame(d);return true}}]);return}}catch{}}showGame()};
$$('.tab').forEach(b=>b.onclick=()=>{state.tab=b.dataset.tab;$$('.tab').forEach(x=>x.classList.toggle('active',x===b));renderTools()});
$('#pipe-puzzle').onclick=pipePuzzle;$('#next-day').onclick=advanceDay;$('#ai-report').onclick=showAI;$('#ai-more').onclick=showAI;$('#save-btn').onclick=saveGame;$('#menu-btn').onclick=()=>openModal('PAUSE // COMMAND MENU','<p>Your city is running locally. Save before returning to the title screen.</p>',[{label:'SAVE CITY',run:()=>{saveGame();return false}},{label:'TITLE SCREEN',primary:true,run:()=>{saveGame();location.reload();return true}}]);
$$('.disaster-btn').forEach(b=>b.onclick=()=>{const type=b.dataset.disaster;openModal('DISASTER SIMULATION // CONFIRM',`<p>You are about to trigger a controlled <b>${type.toUpperCase()}</b> stress test. This will advance the simulation by seven days and affect your city. The AI will calculate the outcome from your current infrastructure.</p><p>Current resilience index: <b class="good">${getStats().resilience}/100</b></p>`,[{label:'CANCEL'},{label:'TRIGGER EVENT',primary:true,run:()=>{disaster(type);return true}}])});
$('#zoom-in').onclick=()=>{camera.position.multiplyScalar(.88);controls.update()};$('#zoom-out').onclick=()=>{camera.position.multiplyScalar(1.12);controls.update()};$('#reset-view').onclick=()=>{camera.position.set(13.5,17,18);controls.target.set(0,0,0);controls.update()};
$('#device-label').textContent=`WINDOWS · ${navigator.hardwareConcurrency||'—'}T`; $('#renderer').textContent='WEBGL';
try{const gl=$('#game-canvas').getContext('webgl2')||$('#game-canvas').getContext('webgl');const ext=gl?.getExtension('WEBGL_debug_renderer_info');if(ext){const gpu=gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);$('#renderer').textContent=gpu.toLowerCase().includes('intel')?'INTEL GPU':'WEBGL GPU';}}catch{}
introScene();
