import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import './style.css';
import './game.css';

const $=(s)=>document.querySelector(s), $$=(s)=>[...document.querySelectorAll(s)];
const GRID=12,TILE=1.12,HALF=(GRID-1)/2;
const CHUNK_SIZE=12,CHUNK_VIEW_RADIUS=3;
function chunkOf(c,r){return `${Math.floor(c/CHUNK_SIZE)},${Math.floor(r/CHUNK_SIZE)}`}
function chunkPrice(cx,cz){const ring=Math.max(Math.abs(cx),Math.abs(cz));return ring===0?0:Math.round((4500+ring*3200)/100)*100}
function adjacentChunks(){const result=[];for(let z=-CHUNK_VIEW_RADIUS;z<=CHUNK_VIEW_RADIUS;z++)for(let x=-CHUNK_VIEW_RADIUS;x<=CHUNK_VIEW_RADIUS;x++)if(!(x===0&&z===0))result.push([x,z]);return result}
const districtDefs={
 central:{name:'Central District',cost:0,risk:{rain:25,quake:20,tsunami:5},tiles:[[0,0,5,7]],color:'#83b99a'},
 riverside:{name:'Riverside District',cost:5200,risk:{rain:85,quake:35,tsunami:15},tiles:[[6,5,11,8]],color:'#75a990'},
 coastal:{name:'Coastal District',cost:7600,risk:{rain:45,quake:40,tsunami:95},tiles:[[6,9,11,9]],color:'#79aaa1'},
 industrial:{name:'Industrial District',cost:6400,risk:{rain:50,quake:55,tsunami:25},tiles:[[6,0,11,4]],color:'#7fa487'},
 oldtown:{name:'Old Town',cost:5800,risk:{rain:35,quake:75,tsunami:20},tiles:[[0,8,5,9]],color:'#8da77e'}
};
const state={player:'',city:'',money:12000,population:120,trust:55,day:1,buildings:new Map(),unlocked:new Set(['central','0,0']),leveled:new Set(['0,0']),selected:null,buildingRotation:0,tab:'city',waterSolved:false,disasterDay:30,nextDisaster:'rain',peakPopulation:120,deaths:0,departures:0,damaged:0,score:0,disasters:0};
const tools={city:[['home','🏠','Homes',650,'Housing'],['hospital','🏥','Hospital',1800,'Health'],['school','🏫','School',1200,'Education'],['park','🌳','Park',450,'Green cover'],['market','🏬','Market',900,'Commerce'],['fire','🚒','Fire station',1450,'Emergency']],infra:[['road','🛣️','Road',90,'Transport'],['power','⚡','Power plant',1700,'Electricity'],['water','🚰','Water tank',1150,'Water'],['drain','▤','Drainage',550,'Stormwater'],['pump','💧','Pump station',1250,'Flood control'],['pipe','〰️','Pipe link',120,'Water line']],defence:[['seawall','🧱','Sea wall',900,'Coastal shield'],['shelter','🛟','Safe shelter',1300,'Evacuation'],['quake','🏗️','Quake-safe hub',1550,'Seismic safety'],['wetland','🪷','Wetland',700,'Flood buffer']]};
const allTools=Object.fromEntries(Object.values(tools).flat().map(t=>[t[0],{id:t[0],icon:t[1],name:t[2],cost:t[3],desc:t[4]}]));
let scene,camera,renderer,controls,raycaster,mouse,buildingGroup,waterGroup,groundGroup,apartmentModel,hospitalModel,frameCount=0,lastFps=performance.now(),placementGhost=null,lockOverlays=new Map(),terrainMesh=null,terrainGeometry=null;
const activePanKeys=new Set();
const tileMeshes=[],tileByKey=new Map();
const mat=(c,r=.85,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
const M={grass:mat('#83b99a'),grass2:mat('#91c6a2'),sand:mat('#d8c18e'),water:mat('#4b9eb8',.28,.1),road:mat('#526978'),line:mat('#dce3c9'),white:mat('#edf0df'),dark:mat('#294858'),roof:mat('#e78f65'),roof2:mat('#5a9aa1'),glass:mat('#a6d7dc',.35),green:mat('#4f9b70'),concrete:mat('#b8c3bd'),red:mat('#d9675f'),yellow:mat('#e9c66c'),pipe:mat('#8fd6cb'),flood:mat('#338fb3',.25)};

new GLTFLoader().load('/models/apartment.glb',g=>{apartmentModel=g.scene;apartmentModel.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true}});state.buildings.forEach(b=>{if(b.id==='home'&&b.status==='operational')replaceModel(b.mesh,'home')})});
new GLTFLoader().load('/models/hospital.glb',g=>{hospitalModel=g.scene;hospitalModel.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(hospitalModel),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3()),scale=1.1/Math.max(size.x,size.z);hospitalModel.scale.setScalar(scale);hospitalModel.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);hospitalModel.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true}});state.buildings.forEach(b=>{if(b.id==='hospital')replaceModel(b.mesh,'hospital')})});

function replaceModel(group,type){group.clear();if(type==='home'&&apartmentModel){const m=apartmentModel.clone(true);m.scale.setScalar(.055);m.position.y=.04;m.rotation.y=Math.PI/4;group.add(m)}if(type==='hospital'&&hospitalModel)group.add(hospitalModel.clone(true))}
function key(c,r){return `${c},${r}`}function worldPos(c,r){return{x:(c-HALF)*TILE,z:(r-HALF)*TILE}}
function tileAtPointer(e){
 const rect=renderer.domElement.getBoundingClientRect();
 mouse.x=((e.clientX-rect.left)/rect.width)*2-1;
 mouse.y=-((e.clientY-rect.top)/rect.height)*2+1;
 raycaster.setFromCamera(mouse,camera);
 const ground=new THREE.Plane(new THREE.Vector3(0,1,0),0);
 const point=new THREE.Vector3();
 if(!raycaster.ray.intersectPlane(ground,point))return null;
 const c=Math.round(point.x/TILE+HALF);
 const r=Math.round(point.z/TILE+HALF);
 if(c< -CHUNK_VIEW_RADIUS*CHUNK_SIZE||c>=(CHUNK_VIEW_RADIUS+1)*CHUNK_SIZE||r< -CHUNK_VIEW_RADIUS*CHUNK_SIZE||r>=(CHUNK_VIEW_RADIUS+1)*CHUNK_SIZE)return null;
 return{c,r,isWater:false,chunkId:chunkOf(c,r),locked:!state.unlocked.has(chunkOf(c,r))};
}
function districtAt(c,r){for(const [id,d] of Object.entries(districtDefs)){if(d.tiles.some(([x1,y1,x2,y2])=>c>=x1&&c<=x2&&r>=y1&&r<=y2))return id}return 'central'}
function addBox(p,x,y,z,sx,sy,sz,m,cast=true){const o=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),m);o.position.set(x,y+sy/2,z);o.castShadow=cast;o.receiveShadow=true;p.add(o);return o}
function makeTree(p,x,z,s=1){const g=new THREE.Group();g.position.set(x,0,z);const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.07*s,.11*s,.48*s,7),mat('#987552'));trunk.position.y=.24*s;g.add(trunk);for(let i=0;i<3;i++){const crown=new THREE.Mesh(new THREE.IcosahedronGeometry((.34-i*.035)*s,1),M.green);crown.position.set((i-1)*.14*s,.62*s+i*.16*s,0);crown.castShadow=true;g.add(crown)}p.add(g)}
function makeBuilding(type,x,z){const g=new THREE.Group();g.position.set(x,0,z);const w=.82,d=.78;
 if(type==='home'){if(apartmentModel){replaceModel(g,'home')}else{addBox(g,0,0,0,.68,.72,.68,M.roof);const roof=new THREE.Mesh(new THREE.ConeGeometry(.58,.48,4),M.roof);roof.position.y=.98;roof.rotation.y=Math.PI/4;g.add(roof)}}
 else if(type==='hospital'){if(hospitalModel)g.add(hospitalModel.clone(true));else{addBox(g,0,0,0,w,1.25,d,M.white);addBox(g,0,.3,d/2+.02,.28,.1,.045,M.red,false);addBox(g,0,.2,d/2+.025,.09,.3,.045,M.red,false)}}
 else if(type==='school'||type==='market'||type==='fire'||type==='power'||type==='shelter'||type==='quake'||type==='water'||type==='drain'||type==='pump'||type==='seawall'||type==='wetland'||type==='park'||type==='road'||type==='pipe'){
  if(type==='school'){addBox(g,0,0,0,.76,1,.78,mat('#f0d18b'));addBox(g,0,1,0,.86,.12,.88,M.roof)}
  if(type==='market'){addBox(g,0,0,0,.76,.85,.78,mat('#c3d6d0'));addBox(g,0,.87,0,.88,.15,.9,M.roof2)}
  if(type==='fire'){addBox(g,0,0,0,.76,.75,.78,mat('#e7d6b9'));addBox(g,0,.76,0,.88,.12,.9,M.red)}
  if(type==='power'){addBox(g,0,0,0,.8,.75,.75,mat('#9aadb0'));addBox(g,0,.83,0,.88,.12,.82,M.yellow)}
  if(type==='shelter'){addBox(g,0,0,0,.86,.78,.86,mat('#d7e2d8'));addBox(g,0,.8,0,.96,.12,.96,M.yellow)}
  if(type==='quake'){addBox(g,0,0,0,.86,1,.86,mat('#c6d3d0'));addBox(g,0,1.03,0,.94,.12,.94,M.roof2)}
  if(type==='water'){addBox(g,0,0,0,.9,.22,.85,M.concrete);const tank=new THREE.Mesh(new THREE.CylinderGeometry(.34,.34,.65,12),M.glass);tank.position.y=.7;g.add(tank)}
  if(type==='drain'){addBox(g,0,0,0,.88,.12,.88,M.dark);for(let i=-2;i<=2;i++)addBox(g,i*.14,.13,0,.045,.025,.75,M.concrete,false)}
  if(type==='pump'){addBox(g,0,0,0,.8,.48,.8,M.roof2)}
  if(type==='seawall')addBox(g,0,0,0,1.05,.62,.36,mat('#b7c8c5'));
  if(type==='wetland'||type==='park'){const pond=new THREE.Mesh(new THREE.CircleGeometry(.35,12),type==='wetland'?M.water:M.grass);pond.rotation.x=-Math.PI/2;pond.position.y=.03;g.add(pond);for(let i=0;i<5;i++){const a=i*1.25;makeTree(g,Math.cos(a)*.31,Math.sin(a)*.31,.6)}}
  if(type==='road'){const road=new THREE.Mesh(new THREE.BoxGeometry(1.1,.035,1.1),M.road);road.position.y=.02;g.add(road)}
  if(type==='pipe')addBox(g,0,.04,0,.8,.08,.8,M.pipe)
 }
 return g;
}

function initScene(){const canvas=$('#game-canvas');scene=new THREE.Scene();scene.background=new THREE.Color('#a8d5d0');scene.fog=new THREE.Fog('#a8d5d0',24,48);camera=new THREE.PerspectiveCamera(42,1,.1,120);camera.position.set(13.5,17,18);renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;scene.add(new THREE.HemisphereLight('#e9ffff','#547c68',2));const sun=new THREE.DirectionalLight('#fff2d5',2.4);sun.position.set(-9,18,10);sun.castShadow=true;scene.add(sun);controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.06;controls.enablePan=true;controls.screenSpacePanning=true;controls.mouseButtons={LEFT:THREE.MOUSE.ROTATE,MIDDLE:THREE.MOUSE.DOLLY,RIGHT:THREE.MOUSE.PAN};
const resize=()=>{const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false)};new ResizeObserver(resize).observe(canvas);resize();raycaster=new THREE.Raycaster();mouse=new THREE.Vector2();createWorld();renderer.domElement.addEventListener('click',worldClick);
 let pointerStart=null,pointerMoved=false;
 renderer.domElement.addEventListener('pointerdown',e=>{pointerStart={x:e.clientX,y:e.clientY};pointerMoved=false});
 renderer.domElement.addEventListener('pointermove',e=>{if(pointerStart&&Math.hypot(e.clientX-pointerStart.x,e.clientY-pointerStart.y)>5)pointerMoved=true;hoverTile=tileAtPointer(e);updatePlacementGhost(hoverTile)});
 renderer.domElement.addEventListener('pointerup',e=>{if(pointerStart&&!pointerMoved&&e.button===0)worldClick(e);pointerStart=null});
 renderer.domElement.addEventListener('mouseleave',()=>{pointerStart=null;hoverTile=null;clearPlacementGhost()});
 window.addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){activePanKeys.add(k);e.preventDefault()}else if(k==='r'&&state.selected){state.buildingRotation=(state.buildingRotation+Math.PI/2)%(Math.PI*2);updatePlacementGhost(hoverTile);toast('Building rotated 90°')}else if(k==='escape'){state.selected=null;clearPlacementGhost();$('#selected-label').textContent='TOOL: NONE';$$('.tool-card').forEach(x=>x.classList.remove('selected'))}});
 window.addEventListener('keyup',e=>activePanKeys.delete(e.key.toLowerCase()));animate()
}
function createWorld(){
 groundGroup=new THREE.Group();buildingGroup=new THREE.Group();waterGroup=new THREE.Group();scene.add(groundGroup,waterGroup,buildingGroup);
 const terrainSize=CHUNK_SIZE*TILE*(CHUNK_VIEW_RADIUS*2+1)+8;
 terrainGeometry=new THREE.PlaneGeometry(terrainSize,terrainSize,52,52);
 terrainGeometry.rotateX(-Math.PI/2);
 const positions=terrainGeometry.attributes.position;
 const colors=[];
 for(let i=0;i<positions.count;i++){
  const x=positions.getX(i),z=positions.getZ(i),h=terrainHeight(x,z);
  positions.setY(i,h);
  const dry=Math.sin(x*.23+z*.19)*.5+.5;
  const color=new THREE.Color(dry>.52?'#c8b98d':'#b4a779');
  colors.push(color.r,color.g,color.b);
 }
 terrainGeometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 terrainGeometry.computeVertexNormals();
 terrainMesh=new THREE.Mesh(terrainGeometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.96,flatShading:true}));terrainMesh.receiveShadow=true;terrainMesh.name='barren-terrain';groundGroup.add(terrainMesh);

 for(let cz=-CHUNK_VIEW_RADIUS;cz<=CHUNK_VIEW_RADIUS;cz++)for(let cx=-CHUNK_VIEW_RADIUS;cx<=CHUNK_VIEW_RADIUS;cx++){
  const chunkId=`${cx},${cz}`;
  if(state.unlocked.has(chunkId))continue;
  const centerC=cx*CHUNK_SIZE+(CHUNK_SIZE-1)/2;
  const centerR=cz*CHUNK_SIZE+(CHUNK_SIZE-1)/2;
  const center=worldPos(centerC,centerR);
  const chunkWidth=CHUNK_SIZE*TILE-.08;
  const overlay=new THREE.Mesh(new THREE.PlaneGeometry(chunkWidth,chunkWidth),new THREE.MeshStandardMaterial({color:'#68717a',roughness:.9,metalness:.05,transparent:true,opacity:.72,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
  overlay.rotation.x=-Math.PI/2;
  overlay.position.set(center.x,terrainHeight(center.x,center.z)+.18,center.z);
  groundGroup.add(overlay);

  const lock=new THREE.Group();
  lock.position.set(center.x,terrainHeight(center.x,center.z)+1.25,center.z);
  const cyan=new THREE.MeshBasicMaterial({color:'#87eee4',transparent:true,opacity:.95,depthWrite:false,wireframe:true});
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.72,.035,5,24),cyan);ring.rotation.x=Math.PI/2;lock.add(ring);
  const shackle=new THREE.Mesh(new THREE.TorusGeometry(.32,.055,6,18,Math.PI),cyan);shackle.position.y=.38;shackle.rotation.z=Math.PI;lock.add(shackle);
  const body=new THREE.Mesh(new THREE.BoxGeometry(.58,.42,.12),cyan);body.position.y=.03;lock.add(body);
  const beam=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,2.2,6),new THREE.MeshBasicMaterial({color:'#75ddd4',transparent:true,opacity:.25,depthWrite:false}));beam.position.y=.95;lock.add(beam);
  groundGroup.add(lock);
  lockOverlays.set(chunkId,{overlay,group:lock});
 }
}
function placeBuilding(id,c,r,free=false){
 const k=key(c,r),tool=allTools[id],chunkId=chunkOf(c,r);if(!tool)return false;
 if(!state.unlocked.has(chunkId)){toast('This land chunk is locked. Purchase it before building.');return false}
 if(!state.leveled.has(chunkId)){toast('Level this land chunk before placing structures.');return false}
 if(state.buildings.has(k)){toast('This tile is occupied.');return false}
 if(!free&&state.money<tool.cost){toast('Not enough city funds.');return false}
 if(!free)state.money-=tool.cost;
 const p=worldPos(c,r),mesh=makeBuilding(id,p.x,p.z);mesh.position.y=terrainHeight(p.x,p.z);mesh.rotation.y=state.buildingRotation;mesh.userData={id,c,r,chunkId};buildingGroup.add(mesh);
 state.buildings.set(k,{id,c,r,chunkId,dist:chunkId,mesh,status:'operational'});updateUI();return true
}
function removeBuilding(k){const b=state.buildings.get(k);if(!b)return;buildingGroup.remove(b.mesh);state.buildings.delete(k);updateUI()}
let hoverTile=null;
function clearPlacementGhost(){if(placementGhost){buildingGroup.remove(placementGhost);placementGhost=null}}
function updatePlacementGhost(t){
 if(!t||!state.selected||!state.unlocked.has(t.chunkId)||!state.leveled.has(t.chunkId)){clearPlacementGhost();return}
 const occupied=state.buildings.has(key(t.c,t.r));
 if(placementGhost&&placementGhost.userData.tileKey===key(t.c,t.r)&&placementGhost.userData.selected===state.selected&&placementGhost.userData.rotation===state.buildingRotation)return;
 clearPlacementGhost();
 const p=worldPos(t.c,t.r);placementGhost=makeBuilding(state.selected,p.x,p.z);placementGhost.position.y=terrainHeight(p.x,p.z);placementGhost.rotation.y=state.buildingRotation;placementGhost.userData={tileKey:key(t.c,t.r),selected:state.selected,rotation:state.buildingRotation};
 const valid=!occupied&&state.money>=allTools[state.selected].cost;
 placementGhost.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;o.material=o.material?.clone?.()||o.material;if(o.material){o.material.transparent=true;o.material.opacity=valid?.62:.28;o.material.depthWrite=false;if(o.material.color)o.material.color.set(valid?'#c7f36b':'#ff6d78')}}});
 buildingGroup.add(placementGhost);
}
function addStarterCity(){placeBuilding('home',4,4,true);placeBuilding('home',3,5,true);placeBuilding('road',4,5,true);placeBuilding('park',2,6,true);placeBuilding('power',5,3,true);placeBuilding('water',2,4,true)}
function worldClick(e){const t=tileAtPointer(e);if(!t)return;$('#coord-x').textContent=t.c+1;$('#coord-y').textContent=t.r+1;if(!state.unlocked.has(t.chunkId)){showChunkModal(t.chunkId);return}if(!state.leveled.has(t.chunkId)){showChunkModal(t.chunkId);return}if(!state.selected){const b=state.buildings.get(key(t.c,t.r));if(b)showBuildingModal(b);return}if(placeBuilding(state.selected,t.c,t.r))toast(`${allTools[state.selected].name} placed · −₹${allTools[state.selected].cost.toLocaleString('en-IN')}`)}

function getStats(){const counts={};for(const b of state.buildings.values())if(b.status==='operational')counts[b.id]=(counts[b.id]||0)+1;const homes=counts.home||0,power=Math.min(100,(counts.power||0)*55+(counts.quake||0)*5),water=state.waterSolved?Math.min(100,40+(counts.water||0)*30+(counts.pump||0)*10):Math.min(25,(counts.water||0)*12),green=Math.min(100,((counts.park||0)+(counts.wetland||0))*18),health=Math.min(100,(counts.hospital||0)*60+(counts.shelter||0)*12),jobs=(counts.market||0)*180+(counts.school||0)*80+(counts.industry||0)*220+(counts.power||0)*100;const housing=homes*120;const readiness=Math.min(100,(power+water+green+health)/4);const resilience=Math.round(Math.min(100,18+(counts.park||0)*4+(counts.wetland||0)*6+(counts.drain||0)*7+(counts.pump||0)*8+(counts.seawall||0)*8+(counts.shelter||0)*7+(counts.quake||0)*9+(counts.hospital||0)*5+(counts.fire||0)*4+(state.waterSolved?10:0)+(state.trust||0)*.05));return{counts,homes,housing,jobs,power,water,green,health,readiness,resilience}}
function advance(){state.day+=30;const s=getStats();const effectiveHousing=Math.min(s.housing, s.jobs, s.power>50? s.housing:0, state.waterSolved? s.housing:Math.floor(s.housing*.35));if(state.population<effectiveHousing){const available=effectiveHousing-state.population;const gain=Math.max(1,Math.round(available*(.06+.003*s.readiness)));state.population+=gain;toast(`${gain} residents moved into the city`)}else if(s.readiness<45&&state.population>100){const departures=Math.max(2,Math.round(state.population*(.5-s.readiness/200)*.15));state.population-=departures;state.departures+=departures;state.trust=Math.max(0,state.trust-3);toast(`${departures} residents left due to weak services`)}else{const departures=Math.max(0,Math.round(state.population*Math.max(0,(50-state.trust)/100)*.02));if(departures){state.population-=departures;state.departures+=departures}}const income=state.population*3+s.jobs+((s.counts.market||0)*90);state.money+=income;state.peakPopulation=Math.max(state.peakPopulation,state.population);if(state.day>=state.disasterDay)showForecast();updateUI()
}
function setBuildingStatus(b,status){b.status=status;if(status==='damaged'){b.mesh.traverse(o=>{if(o.isMesh)o.material=o.material.clone&&o.material.clone();if(o.isMesh&&o.material?.color)o.material.color.multiplyScalar(.55)});b.mesh.userData.status=status}else if(status==='destroyed'){buildingGroup.remove(b.mesh);b.status='destroyed'}}
function disaster(type){const defs={rain:{name:'Extreme Monsoon',icon:'🌧️',day:30},quake:{name:'Earthquake',icon:'〰️',day:30},tsunami:{name:'Tsunami Surge',icon:'🌊',day:30}};const d=defs[type],s=getStats();let damage=0,casualties=0,departures=0,buildingLoss=0;for(const b of state.buildings.values()){if(b.status==='destroyed')continue;const dist=districtAt(b.c,b.r),risk=districtDefs[dist].risk[type]||20;let mitigation=0;if(type==='rain')mitigation=((s.counts.drain||0)*5+(s.counts.pump||0)*7+(s.counts.wetland||0)*8+(s.counts.park||0)*3);if(type==='quake')mitigation=((s.counts.quake||0)*12+(b.id==='shelter'||b.id==='hospital'?8:0));if(type==='tsunami')mitigation=((s.counts.seawall||0)*10+(s.counts.wetland||0)*7+(s.counts.shelter||0)*6);const severity=Math.max(5,risk-mitigation+(state.resilience||0)*.08);if(severity>64&&Math.random()<.18)setBuildingStatus(b,'destroyed'),buildingLoss++;else if(severity>48&&Math.random()<.30)setBuildingStatus(b,'damaged'),damage++;if(b.id==='home')casualties+=Math.round((severity/100)*1.8)}const shelter=(s.counts.shelter||0)*180,hospital=(s.counts.hospital||0)*300;casualties=Math.max(0,Math.round(casualties-(shelter+hospital)*.08));const deathRate=Math.max(0,(casualties/state.population));casualties=Math.min(state.population,Math.round(state.population*deathRate));departures=Math.round(state.population*(.05+damage*.003+buildingLoss*.008));if(casualties||departures){state.population=Math.max(0,state.population-casualties-departures)}state.deaths+=casualties;state.departures+=departures;state.trust=Math.max(0,state.trust-casualties*.35-departures*.12);state.disasters++;state.score+=Math.round(s.resilience*1.5);state.damaged+=damage;state.day+=7;state.nextDisaster=type==='rain'?'quake':type==='quake'?'tsunami':'rain';state.disasterDay=state.day+30;updateUI();showDisasterReport(d,casualties,departures,damage,buildingLoss)}
function showDisasterReport(d,casualties,departures,damage,buildingLoss){openModal(`${d.icon} ${d.name} // AFTER-ACTION REPORT`,`<div class="disaster-result"><small>CITY SURVIVAL REPORT</small><br><strong>${state.population}</strong><p>Residents remaining</p></div><p>Disaster deaths: <b class="bad">${casualties}</b><br>Residents departed: <b class="bad">${departures}</b><br>Buildings damaged: <b>${damage}</b><br>Buildings destroyed: <b>${buildingLoss}</b></p><div class="damage-list">Critical services need immediate repair. Population growth is suspended until damaged homes, power, water, health, and evacuation capacity recover.</div>`,[{label:'VIEW DAMAGE'},{label:'BEGIN RECOVERY',primary:true,run:()=>{checkWinLoss();return true}}])}
function showForecast(){const order={rain:{name:'EXTREME MONSOON',icon:'🌧️',text:'Low-lying Riverside land is exposed.'},quake:{name:'EARTHQUAKE WARNING',icon:'〰️',text:'Old Town and dense blocks require seismic protection.'},tsunami:{name:'COASTAL SURGE',icon:'🌊',text:'Coastal homes need walls and shelters.'}};const d=order[state.nextDisaster];openModal(`${d.icon} ${d.name} // 30-DAY FORECAST`,`<p>${d.text}</p><p>District risk is already visible on the map. Build protection before Day ${state.disasterDay}.</p><div class="forecast-progress"><i style="width:${getStats().resilience}%"></i></div><p>Estimated preparation: <b>${getStats().resilience}%</b></p>`,[{label:'PREPARE',primary:true,run:()=>true},{label:'TRIGGER TEST',run:()=>{disaster(state.nextDisaster);return true}}])}
function showChunkModal(chunkId){
 const [cx,cz]=chunkId.split(',').map(Number),price=chunkPrice(cx,cz),levelPrice=levelingPrice(chunkId),ring=Math.max(Math.abs(cx),Math.abs(cz));
 const unlocked=state.unlocked.has(chunkId),leveled=state.leveled.has(chunkId);
 openModal(`LAND CHUNK ${cx},${cz} // ${ring===0?'STARTING LAND':'EXPANSION'}`,`<p>A 12×12 land parcel containing 144 potential building tiles.</p><p>Distance from the starting chunk: <b>${ring}</b> rings</p><div class="disaster-result"><small>${leveled?'LAND STATUS':'PURCHASE / LEVELING'}</small><br><strong>${leveled?'LEVEL LAND':unlocked?`LEVEL · ₹ ${levelPrice.toLocaleString('en-IN')}`:`₹ ${price.toLocaleString('en-IN')}`}</strong><p>${leveled?'This chunk is flat and ready for construction.':unlocked?'Pay to flatten this chunk before building.':'Purchase land, then pay to level it.'}</p></div>`,[{label:'CANCEL'},unlocked?{label:leveled?'LEVEL COMPLETE':'LEVEL LAND',primary:!leveled,run:()=>leveled?true:levelChunk(chunkId)}:{label:'PURCHASE CHUNK',primary:true,run:()=>{if(state.money<price){toast('Not enough city funds');return false}state.money-=price;state.unlocked.add(chunkId);updateLockedTiles();updateUI();toast(`Land chunk unlocked · −₹${price.toLocaleString('en-IN')}`);return true}}])
}
function showDistrictModal(id){const d=districtDefs[id];openModal(`${d.name.toUpperCase()} // LAND ACQUISITION`,`<p>Flood ${d.risk.rain}% · Earthquake ${d.risk.quake}% · Tsunami ${d.risk.tsunami}%</p><p>Purchase this district to expand housing, jobs, and disaster exposure. Development risk is permanent until mitigated with infrastructure.</p><div class="disaster-result"><small>LAND PURCHASE</small><br><strong>₹ ${d.cost.toLocaleString('en-IN')}</strong></div>`,[{label:'CANCEL'},{label:'PURCHASE DISTRICT',primary:true,run:()=>{if(state.money<d.cost){toast('Not enough city funds');return false}state.money-=d.cost;state.unlocked.add(id);updateLockedTiles();updateUI();toast(`${d.name} unlocked · −₹${d.cost.toLocaleString('en-IN')}`);return true}}])}
function updateLockedTiles(){tileMeshes.forEach(t=>{const u=t.userData;if(!u.chunkId)return;const unlocked=state.unlocked.has(u.chunkId);u.locked=!unlocked;t.position.y=terrainHeight(t.position.x,t.position.z)+.04;if(unlocked){const lock=lockOverlays.get(u.chunkId);if(lock){groundGroup.remove(lock.overlay,lock.group);lockOverlays.delete(u.chunkId)}}})}
function showBuildingModal(b){const repairCost=Math.round((allTools[b.id]?.cost||500)*.35);openModal(`${allTools[b.id]?.name||b.id.toUpperCase()} // ${b.status.toUpperCase()}`,`<p>District: <b>${districtDefs[b.dist].name}</b></p><p>Tile: ${b.c+1} / ${b.r+1}</p><p>Status: <b>${b.status}</b></p><p>${allTools[b.id]?.desc||''}</p>`,b.status==='operational'?[]:[{label:'CANCEL'},{label:`REPAIR · ₹ ${repairCost}`,primary:true,run:()=>{if(state.money<repairCost){toast('Not enough city funds');return false}state.money-=repairCost;setBuildingStatus(b,'operational');replaceModelIfGLB(b);updateUI();toast('Building repaired');return true}}])}
function replaceModelIfGLB(b){if(b.id==='home'||b.id==='hospital'){b.mesh.clear();if(b.id==='home'&&apartmentModel){replaceModel(b.mesh,'home')}else if(b.id==='hospital'&&hospitalModel)replaceModel(b.mesh,'hospital')}}

function openModal(title,body,actions=[]){const root=$('#modal-root');root.innerHTML=`<div class="modal-backdrop"><div class="modal"><div class="modal-head"><h3>${title}</h3><button class="modal-close">×</button></div><div class="modal-body">${body}</div><div class="modal-actions"></div></div></div>`;root.querySelector('.modal-close').onclick=()=>root.innerHTML='';root.querySelector('.modal-backdrop').onclick=e=>{if(e.target.classList.contains('modal-backdrop'))root.innerHTML=''};actions.forEach((a,i)=>{const button=document.createElement('button');button.textContent=a.label;if(a.primary)button.className='confirm';button.onclick=()=>{const close=a.run?a.run():true;if(close!==false)root.innerHTML=''};root.querySelector('.modal-actions').append(button)})}
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove('show'),2600)}
function renderTools(){const list=$('#tool-list');list.innerHTML='';tools[state.tab].forEach(t=>{const b=document.createElement('button');b.className='tool-card';b.dataset.tool=t[0];b.innerHTML=`<span class="tool-icon">${t[1]}</span><b>${t[2]}</b><small>₹ ${t[3].toLocaleString('en-IN')}</small>`;b.onclick=()=>{state.selected=t[0];state.buildingRotation=0;clearPlacementGhost();$$('.tool-card').forEach(x=>x.classList.toggle('selected',x.dataset.tool===t[0]));$('#selected-label').textContent=`TOOL: ${t[2].toUpperCase()}`;$('#selection-hint').textContent=`${t[2].toUpperCase()} · CLICK TILE · R: ROTATE · ESC: CANCEL`};list.append(b)})}
function addPopulationUI(){const left=$('.left-panel'),right=$('.right-panel');if(!$('#district-panel'))left.insertAdjacentHTML('beforeend','<div id="district-panel" class="district-panel"><div class="panel-head"><span>DISTRICT EXPANSION</span></div></div>');if(!$('#forecast-panel'))right.insertAdjacentHTML('beforeend','<div id="forecast-panel" class="forecast-panel"></div>');if(!$('#population-panel'))right.insertAdjacentHTML('beforeend','<div id="population-panel" class="population-panel"></div>');if(!$('#trust-stat'))$('.top-stats').insertAdjacentHTML('beforeend','<div id="trust-stat"><small>PUBLIC TRUST</small><b id="trust">55%</b></div>')}
function renderDistricts(){
 const panel=$('#district-panel');if(!panel)return;
 const cards=[['0,0','STARTING CHUNK'],...adjacentChunks().filter(([x,z])=>Math.max(Math.abs(x),Math.abs(z))===1).map(([x,z])=>[`${x},${z}`,`LAND CHUNK ${x},${z}`])];
 panel.innerHTML='<div class="panel-head"><span>LAND EXPANSION</span><span>12×12</span></div>'+cards.map(([chunkId,name])=>{const [cx,cz]=chunkId.split(',').map(Number),unlocked=state.unlocked.has(chunkId),leveled=state.leveled.has(chunkId),price=chunkPrice(cx,cz),levelPrice=levelingPrice(chunkId),ring=Math.max(Math.abs(cx),Math.abs(cz));const status=leveled?'FLAT · READY':unlocked?`UNLEVELLED · LEVEL ₹ ${levelPrice.toLocaleString('en-IN')}`:ring===0?'Core 144-tile parcel':`Ring ${ring} · 144 barren tiles`;return `<div class="district-card ${leveled?'unlocked':unlocked?'':'locked'}"><h4>${leveled?'●':unlocked?'◐':'◆'} ${name}</h4><p>${status}</p><button class="purchase" data-chunk="${chunkId}">${unlocked?(leveled?'VIEW LAND':'LEVEL LAND'):`PURCHASE · ₹ ${price.toLocaleString('en-IN')}`}</button></div>`}).join('');
 panel.querySelectorAll('[data-chunk]').forEach(b=>b.onclick=()=>showChunkModal(b.dataset.chunk));
}
function updateUI(){const s=getStats();state.trust=Math.max(0,Math.min(100,state.trust));state.resilience=s.resilience;$('#money').textContent=`₹ ${state.money.toLocaleString('en-IN')}`;$('#population').textContent=state.population.toLocaleString('en-IN');$('#day').textContent=String(state.day).padStart(2,'0');if($('#trust'))$('#trust').textContent=`${Math.round(state.trust)}%`;if($('#resilience'))$('#resilience').textContent=s.resilience;for(const [id,v] of [['power',s.power],['water',s.water],['green',s.green],['health',s.health]]){if($(`#${id}-value`))$(`#${id}-value`).textContent=`${v}%`;if($(`#${id}-bar`))$(`#${id}-bar`).style.width=`${v}%`}if($('#population-panel'))$('#population-panel').innerHTML=`<div class="panel-head"><span>POPULATION</span><span>${state.peakPopulation} PEAK</span></div><div class="population-grid"><div><small>HOUSING</small><b>${s.housing}</b></div><div><small>JOBS</small><b>${s.jobs}</b></div><div><small>DEATHS</small><b>${state.deaths}</b></div><div><small>DEPARTED</small><b>${state.departures}</b></div></div><div class="trust-meter"><i style="width:${state.trust}%"></i></div>`;if($('#forecast-panel')){$('#forecast-panel').innerHTML=`<div class="panel-head"><span>DISASTER FORECAST</span><span>${Math.max(0,state.disasterDay-state.day)} DAYS</span></div><div class="forecast-main"><small>NEXT EVENT</small><b>${state.nextDisaster==='rain'?'🌧 EXTREME MONSOON':state.nextDisaster==='quake'?'〰️ EARTHQUAKE':'🌊 TSUNAMI SURGE'}</b><p>Preparation: ${s.resilience}%<br>Population at risk: ${Math.round(state.population*.45)}</p><div class="forecast-progress"><i style="width:${s.resilience}%"></i></div><button id="forecast-action" class="secondary-btn">PREPARE / TEST</button></div>`;$('#forecast-action').onclick=showForecast}renderDistricts();if($('#field-tip'))$('#field-tip').textContent=s.readiness<50?'Low service readiness will attract fewer residents and increase disaster casualties.':'The city is stable. Expand carefully into a district that matches your protection capacity.'}

function checkWinLoss(){if(state.population<100){openModal('CAMPAIGN LOST','<p>Too many residents have left or been lost. The city can no longer sustain essential services.</p>',[{label:'NEW CITY',primary:true,run:()=>location.reload()}]);return true}if(state.disasters>=3&&state.population>=state.peakPopulation*.7&&state.trust>=50){openModal('CITY SURVIVED','<p>You protected the city through multiple disasters and rebuilt public trust.</p><div class="disaster-result"><strong>${state.score}</strong><small>FINAL RESILIENCE SCORE</small></div>',[{label:'CONTINUE',primary:true}]);return true}return false}
function saveGame(){const data={player:state.player,city:state.city,money:state.money,population:state.population,trust:state.trust,day:state.day,waterSolved:state.waterSolved,unlocked:[...state.unlocked],unlockedChunks:[...state.unlocked].filter(v=>v.includes(',')),leveledChunks:[...state.leveled],deaths:state.deaths,departures:state.departures,disasters:state.disasters,nextDisaster:state.nextDisaster,disasterDay:state.disasterDay,buildings:[...state.buildings.values()].filter(b=>b.status!=='destroyed').map(({id,c,r,status})=>({id,c,r,status}))};localStorage.setItem('aftershock-mvp-save-v1',JSON.stringify(data));toast('City saved locally')}
function loadGame(data){state.player=data.player;state.city=data.city;state.money=data.money;state.population=data.population||120;state.trust=data.trust??55;state.day=data.day||1;state.waterSolved=data.waterSolved||false;state.unlocked=new Set([...(data.unlocked||['central']),...(data.unlockedChunks||['0,0'])]);state.leveled=new Set(data.leveledChunks||['0,0']);state.deaths=data.deaths||0;state.departures=data.departures||0;state.disasters=data.disasters||0;state.nextDisaster=data.nextDisaster||'rain';state.disasterDay=data.disasterDay||30;data.buildings?.forEach(b=>{placeBuilding(b.id,b.c,b.r,true);const building=state.buildings.get(key(b.c,b.r));if(building&&b.status==='damaged')setBuildingStatus(building,'damaged')})}

function animate(){requestAnimationFrame(animate);
 if(activePanKeys.size&&camera&&controls){
  const forward=new THREE.Vector3();camera.getWorldDirection(forward);forward.y=0;forward.normalize();const right=new THREE.Vector3().crossVectors(forward,camera.up).normalize();const move=new THREE.Vector3();
  if(activePanKeys.has('w')||activePanKeys.has('arrowup'))move.add(forward);if(activePanKeys.has('s')||activePanKeys.has('arrowdown'))move.sub(forward);if(activePanKeys.has('d')||activePanKeys.has('arrowright'))move.add(right);if(activePanKeys.has('a')||activePanKeys.has('arrowleft'))move.sub(right);
  if(move.lengthSq()){move.normalize().multiplyScalar(.38);camera.position.add(move);controls.target.add(move)}
 }
 controls?.update();renderer?.render(scene,camera);frameCount++;const now=performance.now();if(now-lastFps>1000){if($('#fps'))$('#fps').textContent=Math.round(frameCount*1000/(now-lastFps));frameCount=0;lastFps=now}}
function showGame(starter=true){initScene();if(starter)addStarterCity();addPopulationUI();$('#hud-city').textContent=state.city.toUpperCase();$('#hud-commander').textContent=`COMMANDER ${state.player.toUpperCase()}`;renderTools();updateUI();}

$('#enter-game').onclick=()=>{$('#intro').classList.add('hidden');$('#login').classList.remove('hidden')};
$('#start-city').onclick=()=>{state.player=$('#player-name').value.trim()||'Commander';state.city=$('#city-name').value.trim()||'Solara Bay';const saved=localStorage.getItem('aftershock-mvp-save-v1');if(saved){openModal('RESTORE CITY // SAVE FOUND','A local save was found. Continue or start a new city?',[{label:'NEW CITY',run:()=>{showGame();return true}},{label:'RESTORE SAVE',primary:true,run:()=>{showGame(false);loadGame(JSON.parse(saved));updateUI();return true}}])}else showGame();$('#game').classList.remove('hidden');$('#login').classList.add('hidden')};
$$('.tab').forEach(b=>b.onclick=()=>{state.tab=b.dataset.tab;$$('.tab').forEach(x=>x.classList.toggle('active',x===b));renderTools()});
$('#next-day').onclick=advance;$('#pipe-puzzle').onclick=()=>openModal('WATER LIFELINE','Solve the puzzle to connect the city water system.',[{label:'CANCEL'},{label:'CONNECT NETWORK',primary:true,run:()=>{state.waterSolved=true;state.money+=600;updateUI();toast('Water network connected · +₹600');return true}}]);
$('#ai-report').onclick=()=>{const s=getStats();const risks=[];if(s.power<50)risks.push('Build or repair power infrastructure.');if(!state.waterSolved)risks.push('Connect the water lifeline.');if(s.homes>0&&s.housing<s.jobs)risks.push('Add homes to match available jobs.');if((s.counts.drain||0)<2)risks.push('Place two drains in Riverside.');openModal('RESILIENCE AI // LOCAL ADVISOR',`<p>Readiness: <b>${s.resilience}%</b></p><ol class="insight-list">${risks.map(r=>`<li>${r}</li>`).join('')||'<li class="good">No critical service gaps detected.</li>'}</ol>`,[{label:'BACK TO CITY',primary:true}])};
$('#ai-more').onclick=$('#ai-report').onclick;$('#save-btn').onclick=saveGame;$('#menu-btn').onclick=()=>openModal('PAUSE // COMMAND MENU','Save before leaving or starting a new city.',[{label:'SAVE CITY',run:()=>{saveGame();return false}},{label:'TITLE SCREEN',primary:true,run:()=>{saveGame();location.reload();return true}}]);
$$('.disaster-btn').forEach(b=>b.onclick=()=>openModal('DISASTER TEST // CONFIRM',`<p>Trigger a controlled ${b.dataset.disaster} simulation. It will damage vulnerable buildings and residents.</p>`,[{label:'CANCEL'},{label:'TRIGGER EVENT',primary:true,run:()=>{disaster(b.dataset.disaster);return true}}]));
$('#zoom-in').onclick=()=>{camera.position.multiplyScalar(.88);controls.update()};$('#zoom-out').onclick=()=>{camera.position.multiplyScalar(1.12);controls.update()};$('#reset-view').onclick=()=>{camera.position.set(13.5,17,18);controls.target.set(0,0,0);controls.update()};$('#rotate-building').onclick=()=>{if(!state.selected){toast('Select a building first');return}state.buildingRotation=(state.buildingRotation+Math.PI/2)%(Math.PI*2);updatePlacementGhost(hoverTile);toast('Building rotated 90°')};
$('#device-label').textContent=`WINDOWS · ${navigator.hardwareConcurrency||'—'}T`;$('#renderer').textContent='WEBGL';

let bottomScene,bottomCamera,bottomRenderer,bottomControls,bottomRaycaster,bottomMouse,bottomBuildingGroup,bottomWaterGroup,bottomGroundGroup,bottomApartmentModel,bottomHospitalModel,bottomFrameCount=0,bottomLastFps=performance.now();
const panKeys=new Set();
function terrainHeight(x,z){
 const cx=Math.floor((x/TILE+HALF)/CHUNK_SIZE);
 const cz=Math.floor((z/TILE+HALF)/CHUNK_SIZE);
 if(state.leveled?.has(`${cx},${cz}`))return 0;
 const broad=Math.sin(x*.19)*.28+Math.sin(z*.17)*.24;
 const ridge=Math.cos((x+z)*.11)*.16;
 const detail=Math.sin(x*.61+z*.29)*.10;
 const centerFlatten=Math.max(0,1-Math.sqrt(x*x+z*z)/34);
 return (broad+ridge+detail)*centerFlatten*.72;
}

function levelingPrice(chunkId){const [cx,cz]=chunkId.split(',').map(Number),ring=Math.max(Math.abs(cx),Math.abs(cz));return ring===0?1200:Math.round((2600+ring*1100)/100)*100}
function levelChunk(chunkId){
 if(state.leveled.has(chunkId))return true;
 const price=levelingPrice(chunkId);if(state.money<price){toast('Not enough city funds to level this land');return false}
 state.money-=price;state.leveled.add(chunkId);
 if(terrainGeometry){const positions=terrainGeometry.attributes.position;for(let i=0;i<positions.count;i++){const x=positions.getX(i),z=positions.getZ(i);const cx=Math.floor((x/TILE+HALF)/CHUNK_SIZE),cz=Math.floor((z/TILE+HALF)/CHUNK_SIZE);if(`${cx},${cz}`===chunkId)positions.setY(i,0)}positions.needsUpdate=true;terrainGeometry.computeVertexNormals();terrainGeometry.attributes.normal.needsUpdate=true}
 tileMeshes.forEach(t=>{if(t.userData.chunkId===chunkId)t.position.y=.04});
 for(const b of state.buildings.values())if(b.chunkId===chunkId)b.mesh.position.y=0;
 updateUI();toast(`Land leveled · −₹${price.toLocaleString('en-IN')}`);return true
}
