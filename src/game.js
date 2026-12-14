import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import './style.css';
import './app.css';
import './intro.css';
import './game.css';
import './intel-chip.css';
import './intel-rescue.css';
import './end-mission.css';
import './blueprint-gallery.css';
import './story-comic.css';
import './tutorial-coach.css';
import './post-tutorial-highlight.css';
import './achievements-leaderboard.css';
import './intel-levels.css';
import './ui-redesign.css';
import { openDrainagePipeMiniGame } from './pipeMinigame.js';
import { launchIntelChipPuzzle } from './intelChipPuzzle.js';
import { launchIntelPowerUpRescue } from './intelRescueGame.js';
import { showEndMissionModal } from './endMissionModal.js';
import {
 saveCityBlueprint,
 captureCanvasThumbnail,
 captureCanvasPngDataUrl,
 downloadDataUrlAsPng,
} from './cityBlueprintStorage.js';
import { showSavedCitiesGalleryModal } from './savedCitiesGalleryModal.js';
import {
 detectHardwareProfile,
 runBatchInference,
 runBatchInferenceWorker,
 probeIntelNpuCapabilities,
 createIntelFrameOptimizer,
 runIntelBenchmark,
 runIntelWorkerBenchmark
} from './intelAiEngine.js';
import { launchIntroComicStory } from './storyComic.js';
import { launchGameBasicsTutorial, notifyGameTutorial } from './tutorialCoach.js';
import { showPostTutorialHighlight, HIGHLIGHT_DURATION_MS } from './postTutorialHighlight.js';
import { recordProgressSnapshot } from './achievementsAndLeaderboard.js';
import { showAchievementLeaderboardModal } from './achievementLeaderboardModal.js';
import {
 INTEL_LEVELS,
 getLevelById,
 getLevelProgress,
 getSelectedLevel,
 selectIntelLevel,
 markIntelLevelCleared,
 getNextUnlockedLevelId,
} from './intelLevels.js';
import { createIntelBonusTracker } from './intelBonusPoints.js';

const $=(s)=>document.querySelector(s), $$=(s)=>[...document.querySelectorAll(s)];
const GRID=12,TILE=1.12,HALF=(GRID-1)/2;
const CHUNK_SIZE=12,CHUNK_VIEW_RADIUS=3;
const ROAD_WIDTH=1.68;
const ROAD_FRONT_EDGE=(CHUNK_SIZE-0.5-HALF)*TILE;
const ROAD_Z=ROAD_FRONT_EDGE+ROAD_WIDTH*0.5;
const HIGHWAY_SPAN=CHUNK_SIZE*TILE*(CHUNK_VIEW_RADIUS*2+1)+14;
const OCEAN_SHORE_X=48.8,HIGHWAY_LEFT_X=-HIGHWAY_SPAN*.5,HIGHWAY_RIGHT_X=47.6;
function shoreX(z){return OCEAN_SHORE_X+Math.sin(z*.12)*.95+Math.cos(z*.05)*.5}
const CAM_MIN_X=-40,CAM_MAX_X=56,CAM_MIN_Z=-40,CAM_MAX_Z=ROAD_FRONT_EDGE-0.8;
function chunkOf(c,r){return `${Math.floor(c/CHUNK_SIZE)},${Math.floor(r/CHUNK_SIZE)}`}
function isFrontChunkCoords(cx,cz){return cz<=0}
function isFrontTile(c,r){return r<CHUNK_SIZE}
function chunkPrice(cx,cz){const ring=Math.max(Math.abs(cx),Math.abs(cz));return ring===0?0:Math.round((4500+ring*3200)/100)*100}
function adjacentChunks(){const result=[];for(let z=-CHUNK_VIEW_RADIUS;z<=0;z++)for(let x=-CHUNK_VIEW_RADIUS;x<=3;x++)if(!(x===0&&z===0))result.push([x,z]);return result}
const districtDefs={
 central:{name:'MG Road Central',cost:0,risk:{rain:25,quake:20,tsunami:5},tiles:[[0,0,5,7]],color:'#83b99a'},
 riverside:{name:'Ghat & Riverfront',cost:5200,risk:{rain:85,quake:35,tsunami:15},tiles:[[6,5,11,8]],color:'#75a990'},
 coastal:{name:'Marine Drive Coast',cost:7600,risk:{rain:45,quake:40,tsunami:95},tiles:[[6,9,11,9]],color:'#79aaa1'},
 industrial:{name:'GIDC Tech & Trade',cost:6400,risk:{rain:50,quake:55,tsunami:25},tiles:[[6,0,11,4]],color:'#7fa487'},
 oldtown:{name:'Bazaar Purana',cost:5800,risk:{rain:35,quake:75,tsunami:20},tiles:[[0,8,5,9]],color:'#8da77e'}
};
const LEVEL_TILE_COST=40,LEVEL_CHUNK_COST=1200;
const state={player:'',city:'',money:15000,residents:0,visitors:0,population:0,trust:55,day:1,gameMinutes:480,campaignRemaining:600,campaignWarningShown:false,campaignEnded:false,rainMode:'auto',rainLevel:'clear',buildings:new Map(),unlocked:new Set(['central','0,0']),leveledTiles:new Set(),mode:'edit',editAction:'add',movingBuilding:null,selected:null,homeVariant:'small',roadVariant:'auto',buildingRotation:0,tab:'city',waterSolved:false,disasterDay:30,nextDisaster:'rain',peakPopulation:0,deaths:0,survived:0,lastEvaluation:null,departures:0,damaged:0,score:0,disasters:0,isPaused:false,isIntelHubPuzzleOpen:false,isGrantModalOpen:false,isDrainagePuzzleOpen:false,simulationPaused:false,tutorialRewardGranted:false,intelHubAcquired:false,intelHubBuffs:{openvinoCooldownMultiplier:1,forecastAccuracyBonus:0,freeEmergencyDrones:0},activeLevelId:'lvl_1',levelConfig:null};
const intelBonusTracker=createIntelBonusTracker();
const tools={
 city:[
  ['home','🏠','Homes',650,'Residential capacity (40–260). Consumes power & water along roads.'],
  ['hotel','🏨','Hotel',1400,'Houses 120 visitors (+40 jobs). Needs road power & water.'],
  ['hospital','🏥','City Hospital',1800,'Boosts city health +60% & saves lives. Consumes power & water.'],
  ['school','🏫','Public School',1200,'Provides +80 jobs & trust. Needs road-linked power & water.'],
  ['park','🌳','City Park',450,'Adds +18% green cover & monsoon rain soak. +55 City Value.'],
  ['market','🏬','Trade Market',900,'Trade & commerce hub (+180 jobs, +220 Value). Needs road power & water.'],
  ['intel','◈','Intel Office',10000,'Disaster-immune (+450 Value, +₹2k/3d). Solve the Silicon Architect router to deploy.'],
  ['fire','🚒','Fire Station',1450,'Emergency crew (+90 City Value). Needs road power & water.']
 ],
 infra:[
  ['road','🛣️','Road',90,'Carries traffic, power, water & drainage to buildings. +25 Value.'],
  ['signal','🚦','Traffic Signal',350,'Place on road junctions to cut gridlock & boost flow. +35 Value.'],
  ['roundabout','⭕','Roundabout',650,'Non-stop 4-way road hub with zero red-light wait. +75 City Value.'],
  ['power','⚡','Power Station',1700,'Adds +50 Power capacity to connected roads & +100 jobs. +100 Value.'],
  ['water','🚰','Water Tank',1150,'Adds +45 Water supply to connected roads. +80 City Value.'],
  ['drain','▤','Storm Drain',550,'Drains monsoon puddles on connected roads & keeps asphalt safe.'],
  ['pump','💧','Pump Station',1250,'Heavy road drainage (7 tiles) & flood protection. +85 City Value.'],
  ['waste','♻️','Waste Hub',220,'Clears urban waste & prevents drain clogging during monsoons. +45 Value.'],
  ['pipe','〰️','Water Pipe',120,'Extends water supply lines across tiles. +15 City Value.'],
  ['lamp','💡','Street Lamp',80,'Dual-arm LED streetlamp. Place on any road or flat tile. +15 Value.'],
  ['lantern','🏮','Garden Lantern',95,'Warm heritage lantern post. Place on roads or flat tiles. +20 Value.'],
  ['lightarch','✨','Light Arch',160,'Illuminated road & plaza gateway. Spans cleanly over roads! +30 Value.'],
  ['floodlight','🔦','Floodlight Tower',180,'Tall 4-lamp mast for junctions, parks & hubs. +35 Value.']
 ],
 defence:[
  ['seawall','🧱','Sea Wall',900,'Shields coastline vs tsunami surges. +70 City Value.'],
  ['shelter','🛟','Safe Shelter',1300,'Immune to all calamities. Shelters up to 100 residents during evacuation alarms.'],
  ['quake','🏗️','Seismic Hub',1550,'Seismic shield +5% power boost. Adds +100 City Value.'],
  ['wetland','🪷','Wetland',700,'Flood buffer & +18% green cover. Adds +60 City Value.']
 ],
 models:[]
};
const houseTypes={small:{name:'Family Home',cost:450,capacity:40,desc:'Compact starter home (capacity: 40).'},big:{name:'Townhome',cost:950,capacity:100,desc:'Roomy two-storey family home (capacity: 100).'},villa:{name:'Modern Villa',cost:1650,capacity:140,desc:'Spacious premium home with garden wing (capacity: 140).'},apartments:{name:'Apartments',cost:2200,capacity:260,desc:'Two apartment buildings placed together (capacity: 260).'}};
const HOTEL_CAPACITY=120;
const SHELTER_CAPACITY=100;
const roadTypes={
 auto:{name:'Auto-Connect Road',cost:90,part:'Road_Straight',desc:'Auto-shapes straight, curve, T-junction & 4-way connections.'},
 straight:{name:'Straight Road',cost:90,part:'Road_Straight',desc:'Two-lane straight segment. Press R to rotate.'},
 crosswalk:{name:'Crosswalk Road',cost:110,part:'Road_Crosswalk',desc:'Straight road with pedestrian crossing. Press R to rotate.'},
 curve:{name:'Curved Road',cost:95,part:'Road_Curve',desc:'90° corner turn segment. Press R to rotate.'},
 tee:{name:'T-Junction',cost:120,part:'Road_TJunction',desc:'Three-way road junction. Press R to rotate.'},
 intersection:{name:'4-Way Junction',cost:140,part:'Road_Intersection',desc:'Four-way crossroads segment.'}
};
const ROAD_KIT_PARTS=[
 {id:'road-part-straight',name:'Straight Road',part:'Road_Straight',variant:'straight',cost:90},
 {id:'road-part-crosswalk',name:'Crosswalk Road',part:'Road_Crosswalk',variant:'crosswalk',cost:110},
 {id:'road-part-curve',name:'Curved Road',part:'Road_Curve',variant:'curve',cost:95},
 {id:'road-part-tee',name:'T-Junction',part:'Road_TJunction',variant:'tee',cost:120},
 {id:'road-part-intersection',name:'4-Way Junction',part:'Road_Intersection',variant:'intersection',cost:140}
];
const allTools=Object.fromEntries(Object.values(tools).flat().map(t=>[t[0],{id:t[0],icon:t[1],name:t[2],cost:t[3],desc:t[4]}]));
let scene,camera,renderer,controls,raycaster,mouse,buildingGroup,waterGroup,groundGroup,trafficGroup,trafficOverlayGroup,crashGroup,waterPuddleGroup,utilityOverlayGroup,weatherGroup,peopleGroup,effectsGroup,vaporCoinGroup,apartmentModel,hospitalModel,sunLight,fillLight,hemiLight,frameCount=0,lastFps=performance.now(),lastCycleFrame=0,lastCampaignFrame=0,lastTrafficFrame=0,lastPeopleFrame=0,lastArrivalTime=0,lastCampaignDisplay=-1,placementGhost=null,lockOverlays=new Map(),terrainMesh=null,terrainGeometry=null,activeDisaster=null,rainSim=null;
const highwayVehicles=[],cityCars=[],roadTraffic=new Map(),cityPeople=[],trafficCrashes=[];
const disasterShake=new THREE.Vector3();
let campaignAudioContext=null;
const activePanKeys=new Set();
const tileMeshes=[],tileByKey=new Map(),rockGroups=new Map(),rockByTile=new Map(),chunkBorders=new Map();
const GAME_DAY_REAL_SECONDS=180,GAME_MINUTES_PER_SECOND=1440/GAME_DAY_REAL_SECONDS;
const mat=(c,r=.85,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
const M={grass:mat('#83b99a'),grass2:mat('#91c6a2'),sand:mat('#d8c18e'),water:mat('#4b9eb8',.28,.1),road:mat('#526978'),line:mat('#dce3c9'),white:mat('#edf0df'),dark:mat('#294858'),roof:mat('#e78f65'),roof2:mat('#5a9aa1'),glass:new THREE.MeshStandardMaterial({color:'#a6d7dc',roughness:.35,metalness:0,emissive:'#ffd584',emissiveIntensity:0}),green:mat('#4f9b70'),concrete:mat('#b8c3bd'),red:mat('#d9675f'),yellow:mat('#e9c66c'),pipe:mat('#8fd6cb'),flood:mat('#338fb3',.25),rubble:mat('#4a433c',.96),charred:mat('#2b2724',.98),dust:mat('#b09978',.95),foam:mat('#e8f7fa',.4)};
const streetLampMat=new THREE.MeshStandardMaterial({color:'#e9c66c',roughness:.4,emissive:'#ffcf70',emissiveIntensity:0});
const headlightMat=new THREE.MeshStandardMaterial({color:'#fff8d6',roughness:.3,emissive:'#fff4b8',emissiveIntensity:0});
const taillightMat=new THREE.MeshStandardMaterial({color:'#d94b43',roughness:.4,emissive:'#ff4d42',emissiveIntensity:0});
const nightWindowMats=new Set();
const nightLampMats=new Set();
const nightPoolMats=new Set();
const LIGHT_DECOR_IDS=new Set(['lamp','lantern','lightarch','floodlight','model:street-lamp','model:garden-lantern','model:light-arch','model:floodlight-tower','model:town-streetlight-set']);
const isLightDecorId=(id)=>LIGHT_DECOR_IDS.has(id);
let _glowPoolTexture=null;
function getGlowPoolTexture(){
 if(_glowPoolTexture)return _glowPoolTexture;
 const c=document.createElement('canvas');c.width=128;c.height=128;
 const g=c.getContext('2d');
 const grad=g.createRadialGradient(64,64,4,64,64,62);
 grad.addColorStop(0,'rgba(255, 232, 168, 0.92)');
 grad.addColorStop(0.45,'rgba(255, 208, 120, 0.42)');
 grad.addColorStop(1,'rgba(255, 195, 95, 0)');
 g.fillStyle=grad;g.fillRect(0,0,128,128);
 _glowPoolTexture=new THREE.CanvasTexture(c);
 _glowPoolTexture.colorSpace=THREE.SRGBColorSpace;
 return _glowPoolTexture;
}
function makeNightGlowPool(radius=1.05,tint='#ffd68a'){
 const m=new THREE.MeshBasicMaterial({map:getGlowPoolTexture(),color:tint,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending});
 nightPoolMats.add(m);
 const mesh=new THREE.Mesh(new THREE.PlaneGeometry(radius*2,radius*2),m);
 mesh.rotation.x=-Math.PI/2;
 mesh.position.y=.032;
 mesh.name='night-glow-pool';
 return mesh;
}
function registerModelNightGlow(root,modelPath=''){
 if(!root)return;
 const isTech=/intel|power|seismic|floodlight/i.test(modelPath);
 const matCloneMap=new Map();
 root.traverse(o=>{
  if(!o.isMesh||!o.material)return;
  const srcList=Array.isArray(o.material)?o.material:[o.material];
  const outList=srcList.map(orig=>{
   if(!orig)return orig;
   if(matCloneMap.has(orig))return matCloneMap.get(orig);
   const m=orig.clone();
   matCloneMap.set(orig,m);
   const label=`${o.name||''} ${m.name||''}`;
   const col=m.color;
   const existingEmissive=m.emissive?m.emissive.getHex():0;
   const isLampName=/lamp|bulb|light|lantern|beacon|glow|neon|sign|flood/i.test(label);
   const isGlassName=/glass|window|win|pane|glaze|screen|skylight/i.test(label);
   const isTransGlass=Boolean(m.transparent||(typeof m.opacity==='number'&&m.opacity<0.97));
   const isPaintedGlass=Boolean(col&&((col.b>col.r*1.16&&col.b>.34&&(m.roughness??1)<=.7)||(col.r>.78&&col.g>.7&&col.b<.55&&(m.roughness??1)<=.55)));
   if(isLampName||(existingEmissive!==0&&!/metal|steel|concrete|roof|wall|brick|wood/i.test(label))){
    if(m.emissive){
     if(existingEmissive===0)m.emissive.set(col&&col.b>col.r*1.1?'#70e8ff':'#ffd479');
     m.userData.baseEmissive=Math.max(0,m.emissiveIntensity||0);
     nightLampMats.add(m);
    }
   }else if(isGlassName||isTransGlass||isPaintedGlass){
    if(m.emissive){
     m.emissive.set(isTech?'#5de4ff':'#ffd37a');
     m.userData.baseEmissive=0;
     nightWindowMats.add(m);
    }
   }
   return m;
  });
  o.material=Array.isArray(o.material)?outList:outList[0];
 });
}

const catalogLoader=new GLTFLoader();
const modelCache=new Map();
const modelLoading=new Map();
const ROAD_KIT_PATH='/models/catalog/town-streets/town-streets/town-road-kit.glb';
const STRUCTURE_MODELS={
 hospital:'/models/catalog/low-poly-hospital.glb',
 school:'/models/catalog/school/school/red-brick-school.glb',
 market:'/models/market.glb',
 intel:'/models/Intel_Office.glb',
 fire:'/models/catalog/brick-fire-station.glb',
 park:'/models/catalog/town-streets/town-streets/outdoor-fitness-park.glb',
 wetland:'/models/wetland.glb',
 shelter:'/models/safe-shelter.glb',
 quake:'/models/seismic-hub.glb',
 power:'/models/power-station.glb',
 pump:'/models/pump-station.glb',
 water:'/models/water-tank.glb',
 drain:'/models/storm-drain.glb',
 hotel:'/models/hotel.glb',
 waste:'/models/WasteManagementHub.glb',
 seawall:'/models/sea-wall.glb',
 bus:'/models/catalog/low-poly-city-bus.glb',
 roundabout:'/models/catalog/town-roundabout-island.glb',
 lamp:'/models/street-lamp.glb',
 lantern:'/models/garden-lantern.glb',
 lightarch:'/models/light-arch.glb',
 floodlight:'/models/floodlight-tower.glb'
};
const EXTRA_CATALOG_ASSETS=[
 {id:'city-market',name:'Trade Market',category:'shops-and-restaurants',path:'/models/market.glb',customCost:900,desc:'Trade & commerce hub adding +180 jobs & +220 City Value.'},
 {id:'intel-office',name:'Intel Office',category:'root',path:'/models/Intel_Office.glb',customCost:10000,desc:'Disaster-immune (+450 Value, +₹2k/3d) · solve the Silicon Architect router to deploy.'},
 {id:'city-hotel',name:'City Hotel',category:'shops-and-restaurants',path:'/models/hotel.glb',customCost:1400,desc:'Houses 120 visitors and +40 jobs.'},
 {id:'power-station',name:'Power Station',category:'root',path:'/models/power-station.glb',customCost:1700,desc:'Supplies +50 Power along connected roads.'},
 {id:'water-tank',name:'Water Tank',category:'root',path:'/models/water-tank.glb',customCost:1150,desc:'Supplies +45 Water along connected roads.'},
 {id:'pump-station',name:'Pump Station',category:'root',path:'/models/pump-station.glb',customCost:1250,desc:'Heavy stormwater pumping & drainage.'},
 {id:'storm-drain',name:'Storm Drain',category:'town-streets',path:'/models/storm-drain.glb',customCost:550,desc:'Drains road floodwater; click in View mode for pipe puzzle.'},
 {id:'waste-hub',name:'Waste Hub',category:'root',path:'/models/WasteManagementHub.glb',customCost:220,desc:'Recycles waste & prevents monsoon drain clogging.'},
 {id:'safe-shelter',name:'Safe Shelter',category:'root',path:'/models/safe-shelter.glb',customCost:1300,desc:'Calamity-immune evacuation shelter (100 capacity).'},
 {id:'sea-wall',name:'Sea Wall',category:'town-streets',path:'/models/sea-wall.glb',customCost:900,desc:'Coastal barrier protecting land from tsunami surges.'},
 {id:'seismic-hub',name:'Seismic Hub',category:'root',path:'/models/seismic-hub.glb',customCost:1550,desc:'Base-isolated earthquake damping hub.'},
 {id:'wetland-basin',name:'Wetland',category:'town-streets',path:'/models/wetland.glb',customCost:700,desc:'Natural flood-soaking marshland & green cover.'},
 {id:'street-lamp',name:'Street Lamp',category:'town-streets',path:'/models/street-lamp.glb',customCost:80,desc:'Decorative LED streetlamp for roads & walkways.'},
 {id:'garden-lantern',name:'Garden Lantern',category:'town-streets',path:'/models/garden-lantern.glb',customCost:95,desc:'Warm park & street corner lantern post.'},
 {id:'light-arch',name:'Light Arch',category:'town-streets',path:'/models/light-arch.glb',customCost:160,desc:'Glowing decorative arch that spans across roads.'},
 {id:'floodlight-tower',name:'Floodlight Tower',category:'town-streets',path:'/models/floodlight-tower.glb',customCost:180,desc:'Tall 4-lamp floodlight mast for hubs & junctions.'}
];
const HOUSE_MODELS={small:'/models/catalog/suburban-family-house.glb',big:'/models/catalog/houses/houses/modern-grey-townhome.glb',villa:'/models/catalog/modern-flat-roof-villa.glb',apartments:'/models/catalog/brick-apartment-building.glb'};
const SOURCE_MODEL_NAMES=new Set(['brick-apartment-building.glb','brick-fire-station.glb','civic-town-hall.glb','low-poly-city-bus.glb','low-poly-hospital.glb','modern-flat-roof-villa.glb','suburban-family-house.glb','town-roundabout-island.glb','modern-grey-townhome.glb','ranch-bungalow.glb','red-brick-school.glb','hotel-room-set.glb','supermarket-checkout-set.glb','gas-station-pump-island.glb','low-poly-courthouse.glb','modern-public-library.glb','outdoor-fitness-park.glb','town-atm-booth.glb','town-bus-stop.glb','town-road-kit.glb','town-welcome-sign.glb']);
const SOURCE_MODEL_PATHS=new Set(['/models/catalog/brick-apartment-building.glb','/models/catalog/brick-fire-station.glb','/models/catalog/civic-town-hall.glb','/models/catalog/low-poly-city-bus.glb','/models/catalog/low-poly-hospital.glb','/models/catalog/modern-flat-roof-villa.glb','/models/catalog/suburban-family-house.glb','/models/catalog/town-roundabout-island.glb','/models/catalog/houses/houses/modern-flat-roof-villa.glb','/models/catalog/houses/houses/modern-grey-townhome.glb','/models/catalog/houses/houses/ranch-bungalow.glb','/models/catalog/school/school/red-brick-school.glb','/models/catalog/shops-and-restaurants/shops-and-restaurants/hotel-room-set.glb','/models/catalog/shops-and-restaurants/shops-and-restaurants/supermarket-checkout-set.glb','/models/catalog/town-streets/town-streets/civic-town-hall.glb','/models/catalog/town-streets/town-streets/gas-station-pump-island.glb','/models/catalog/town-streets/town-streets/low-poly-courthouse.glb','/models/catalog/town-streets/town-streets/modern-public-library.glb','/models/catalog/town-streets/town-streets/outdoor-fitness-park.glb','/models/catalog/town-streets/town-streets/town-atm-booth.glb','/models/catalog/town-streets/town-streets/town-bus-stop.glb','/models/catalog/town-streets/town-streets/town-road-kit.glb','/models/catalog/town-streets/town-streets/town-welcome-sign.glb']);

const roadPartCache=new Map();
let roadKitLoading=null;
function loadRoadKitScene(){
 if(roadKitLoading)return roadKitLoading;
 roadKitLoading=new Promise(resolve=>catalogLoader.load(ROAD_KIT_PATH,gltf=>resolve(gltf.scene),undefined,()=>resolve(null)));
 return roadKitLoading;
}
let roadKitTileScale=null;
function roadGroundBounds(node){
 const groundBox=new THREE.Box3(),fullBox=new THREE.Box3().setFromObject(node);
 const fullSize=fullBox.getSize(new THREE.Vector3());
 node.traverse(o=>{
  if(!o.isMesh)return;
  const mb=new THREE.Box3().setFromObject(o);
  const ms=mb.getSize(new THREE.Vector3());
  if(mb.min.y<fullBox.min.y+Math.max(.12,fullSize.y*.22)&&Math.max(ms.x,ms.z)>=fullSize.x*.35)groundBox.union(mb);
 });
 return groundBox.isEmpty()?fullBox:groundBox;
}
async function loadRoadPart(partName='Road_Straight'){
 if(roadPartCache.has(partName))return roadPartCache.get(partName);
 const kit=await loadRoadKitScene();
 if(!kit)return null;
 const node=kit.getObjectByName(partName);
 if(!node)return null;
 if(!roadKitTileScale){
  const straightNode=kit.getObjectByName('Road_Straight')||node;
  const sp=straightNode.clone(true);
  sp.position.set(0,0,0);sp.rotation.set(0,0,0);sp.scale.set(1,1,1);sp.updateMatrixWorld(true);
  const sb=roadGroundBounds(sp),ss=sb.getSize(new THREE.Vector3());
  roadKitTileScale=TILE/Math.max(ss.x||1,ss.z||1);
 }
 const part=node.clone(true);
 part.position.set(0,0,0);
 part.rotation.set(0,0,0);
 part.scale.set(1,1,1);
 part.updateMatrixWorld(true);
 const bounds=roadGroundBounds(part),center=bounds.getCenter(new THREE.Vector3());
 const scale=roadKitTileScale;
 part.scale.setScalar(scale);
 part.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
 part.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=true}});
 const wrapper=new THREE.Group();
 wrapper.add(part);
 roadPartCache.set(partName,wrapper);
 return wrapper;
}
function addHighwayJoinApron(group){
 if(!group)return;
 const existing=group.getObjectByName('highway-apron');
 if(existing)existing.parent.remove(existing);
 const apron=new THREE.Group();
 apron.name='highway-apron';
 const yaw=group.rotation?.y||0;
 apron.rotation.y=-yaw;
 const gapDepth=ROAD_WIDTH*.38;
 const deck=new THREE.Mesh(new THREE.BoxGeometry(TILE*.64,.026,gapDepth),M.road);
 deck.position.set(0,.013,TILE*.5+gapDepth*.35);
 deck.receiveShadow=true;
 apron.add(deck);
 for(const sx of [-.24,.24]){
  const curb=new THREE.Mesh(new THREE.BoxGeometry(.09,.036,gapDepth*.9),M.concrete);
  curb.position.set(sx,.018,TILE*.5+gapDepth*.3);
  apron.add(curb);
 }
 const centerDash=new THREE.Mesh(new THREE.BoxGeometry(.055,.012,gapDepth*.55),M.yellow);
 centerDash.position.set(0,.028,TILE*.5+gapDepth*.32);
 apron.add(centerDash);
 group.add(apron);
}
function addRoadPart(group,partName,onReady){
 if(!group.getObjectByName('road-base-pad')){
  const pad=new THREE.Mesh(new THREE.BoxGeometry(TILE,.02,TILE),M.road);
  pad.name='road-base-pad';
  pad.position.y=.01;
  pad.receiveShadow=true;
  group.add(pad);
 }
 loadRoadPart(partName).then(model=>{
  if(!model||!group.parent)return;
  const keepSignal=group.getObjectByName('traffic-signal-rig');
  const keepLight=group.getObjectByName('light-decor-rig');
  const keepApron=group.getObjectByName('highway-apron');
  group.clear();
  const pad=new THREE.Mesh(new THREE.BoxGeometry(TILE,.02,TILE),M.road);
  pad.name='road-base-pad';
  pad.position.y=.01;
  pad.receiveShadow=true;
  group.add(pad);
  const clone=model.clone(true);
  clone.position.y=.012;
  group.add(clone);
  if(keepSignal)group.add(keepSignal);
  if(keepLight)group.add(keepLight);
  if(keepApron){keepApron.rotation.y=-(group.rotation?.y||0);group.add(keepApron)}
  onReady?.(clone);
 });
}
function normalizeCatalogModel(source,modelPath=''){
 const model=source.clone(true);model.updateMatrixWorld(true);
 const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
 const maxFoot=Math.max(size.x||1,size.z||1);
 let sx,sy,sz;
 if(modelPath.includes('sea-wall.glb')){
  const spanScale=(TILE+.03)/Math.max(size.z||1,maxFoot);
  sx=spanScale*1.14;sy=spanScale*1.48;sz=spanScale;
 }else if(modelPath.includes('town-roundabout-island.glb')){
  const s=(TILE+.008)/maxFoot;sx=sy=sz=s;
 }else if(modelPath.includes('wetland.glb')){
  const s=(TILE+.024)/maxFoot;sx=sy=sz=s;
 }else if(modelPath.includes('storm-drain.glb')){
  const s=(TILE*.98)/maxFoot;sx=sy=sz=s;
 }else if(modelPath.includes('outdoor-fitness-park.glb')){
  const s=(TILE*.97)/maxFoot;sx=sy=sz=s;
 }else{
  const s=.88/Math.max(maxFoot,size.y*.75||1);sx=sy=sz=s;
 }
 model.scale.set(sx,sy,sz);
 model.position.set(-center.x*sx,-bounds.min.y*sy,-center.z*sz);
 model.traverse(o=>{if(o.isMesh){const mb=new THREE.Box3().setFromObject(o);o.castShadow=(mb.max.y-mb.min.y)>.08;o.receiveShadow=true}});
 registerModelNightGlow(model,modelPath);
 return model;
}
function loadCatalogModel(path){if(modelCache.has(path))return Promise.resolve(modelCache.get(path));if(modelLoading.has(path))return modelLoading.get(path);const promise=new Promise(resolve=>catalogLoader.load(path,gltf=>{const model=normalizeCatalogModel(gltf.scene,path);modelCache.set(path,model);resolve(model)},undefined,()=>resolve(null)));modelLoading.set(path,promise);return promise}
function addCatalogModel(group,path,onReady){loadCatalogModel(path).then(model=>{if(model&&group.parent){const clone=model.clone(true);group.add(clone);onReady?.(clone)}})}
const MODEL_DISPLAY_NAMES={
 'Brick Apartment Building':'Brick Apartments',
 'Brick Fire Station':'Fire Station',
 'Civic Town Hall':'Town Hall',
 'Low Poly City Bus':'City Bus',
 'Low Poly Hospital':'City Hospital',
 'Modern Flat Roof Villa':'Modern Villa',
 'Suburban Family House':'Family Home',
 'Town Roundabout Island':'Roundabout',
 'Modern Grey Townhome':'Townhome',
 'Ranch Bungalow':'Bungalow',
 'Red Brick School':'Public School',
 'Hotel Room Set':'Hotel Suite',
 'Supermarket Checkout Set':'Supermarket',
 'Gas Station Pump Island':'Fuel Station',
 'Low Poly Courthouse':'Courthouse',
 'Modern Public Library':'Public Library',
 'Outdoor Fitness Park':'Fitness Park',
 'Town Atm Booth':'ATM Kiosk',
 'Town Bus Stop':'Bus Stop',
 'Town Welcome Sign':'Welcome Gate'
};
async function loadCatalogModels(){try{const fullCatalog=await(await fetch('/models/catalog.json')).json();const baseCatalog=fullCatalog.filter(item=>SOURCE_MODEL_PATHS.has(item.path)&&item.path!==ROAD_KIT_PATH).map(item=>({...item,name:MODEL_DISPLAY_NAMES[item.name]||item.name}));
const splitRoads=ROAD_KIT_PARTS.map(entry=>({id:entry.id,name:entry.name,category:'town-streets',path:ROAD_KIT_PATH,roadPart:entry.part,roadCost:entry.cost}));
const catalog=[...EXTRA_CATALOG_ASSETS,...baseCatalog,...splitRoads];
tools.models=catalog.map((item,index)=>{const id=`model:${item.id}`;const cost=item.customCost||item.roadCost||(300+(index%5)*50);allTools[id]={id,icon:item.roadPart?'🛣️':item.id==='intel-office'?'🏢':item.category==='houses'?'🏠':item.category==='school'?'🎓':item.category==='shops-and-restaurants'?'🏪':'◈',name:item.name,cost,desc:item.desc||`3D model · ${item.category}`};item.toolId=id;return[id,'◈',item.name,cost,`3D · ${item.category}`]});modelCache.catalog=catalog;state.buildings.forEach(building=>{if(building.id.startsWith('model:')&&building.status==='operational'){if(isConnectableId(building.id)){rebuildBuildingMesh(building);return}building.mesh.clear();const item=catalog.find(entry=>entry.toolId===building.id);if(item?.roadPart)addRoadPart(building.mesh,item.roadPart);else if(item)addCatalogModel(building.mesh,item.path)}});if(state.tab==='models')renderTools()}catch(error){console.warn('Could not load 3D model catalog',error)}}
new GLTFLoader().load('/models/apartment.glb',g=>{apartmentModel=g.scene;apartmentModel.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true}});registerModelNightGlow(apartmentModel,'apartment');state.buildings.forEach(b=>{if(b.id==='home'&&b.variant==='apartments'&&b.status==='operational')replaceModel(b.mesh,'home',b.variant)})});
new GLTFLoader().load('/models/hospital.glb',g=>{hospitalModel=g.scene;hospitalModel.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(hospitalModel),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3()),scale=1.1/Math.max(size.x,size.z);hospitalModel.scale.setScalar(scale);hospitalModel.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);hospitalModel.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true}});registerModelNightGlow(hospitalModel,'hospital');state.buildings.forEach(b=>{if(b.id==='hospital')replaceModel(b.mesh,'hospital')})});

function replaceModel(group,type,variant='small'){group.clear();if(type==='home')addCatalogModel(group,HOUSE_MODELS[variant]||HOUSE_MODELS.small);if(type==='hospital')addCatalogModel(group,STRUCTURE_MODELS.hospital)}
function addHouseModel(group,variant='small'){
 if(variant==='apartments'){
  if(apartmentModel){for(const x of [-.25,.25]){const model=apartmentModel.clone(true);model.scale.setScalar(.034);model.position.set(x,.03,0);model.rotation.y=Math.PI/4;group.add(model)}}
  else for(const x of [-.25,.25]){addBox(group,x,0,0,.38,1.05,.42,mat('#d7ded6'));addBox(group,x,1.05,0,.42,.12,.46,M.roof2)}
  return;
 }
 const sizes={small:[.52,.62,.56],big:[.76,.94,.72],villa:[.88,.8,.82]},[w,h,d]=sizes[variant]||sizes.small;
 const wall=mat(variant==='villa'?'#f0dfc0':variant==='big'?'#e7d6b9':'#f2d7a5'),roof=variant==='villa'?M.roof2:M.roof;
 addBox(group,0,0,0,w,h,d,wall);
 const roofMesh=new THREE.Mesh(new THREE.ConeGeometry(Math.max(w,d)*.78,variant==='small'?.38:.44,4),roof);roofMesh.position.y=h+.18;roofMesh.rotation.y=Math.PI/4;roofMesh.castShadow=true;group.add(roofMesh);
 addBox(group,0,.18,d/2+.012,.14,.27,.025,M.dark,false);
 for(const x of [-w*.27,w*.27])addBox(group,x,.36,d/2+.014,.12,.14,.025,M.glass,false);
 if(variant==='big'){addBox(group,0,.72,d/2+.015,.14,.18,.025,M.dark,false);for(const x of [-w*.27,w*.27])addBox(group,x,.72,d/2+.015,.12,.14,.025,M.glass,false)}
 if(variant==='villa'){addBox(group,w*.63,0,0,.3,.48,d*.72,wall);addBox(group,w*.63,.48,0,.34,.1,d*.78,roof);addBox(group,-w*.22,.24,d/2+.018,.2,.04,.16,M.concrete,false)}
}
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
 const isWater=c>=CHUNK_SIZE*4||point.x>=shoreX(point.z)-.8;
 const behindRoad=!isFrontTile(c,r);
 return{c,r,isWater,behindRoad,chunkId:chunkOf(c,r),locked:isWater||behindRoad||!state.unlocked.has(chunkOf(c,r))};
}
function isTileLeveled(c,r){return state.leveledTiles.has(key(c,r))}
function initStarterLeveledTiles(){
 state.leveledTiles.clear();
 const {cMin,cMax,rMin,rMax}=chunkTileBounds(0,0);
 for(let r=rMin;r<=rMax;r++)for(let c=cMin;c<=cMax;c++)state.leveledTiles.add(key(c,r));
}
function chunkTileBounds(cx,cz){return{cMin:cx*CHUNK_SIZE,cMax:(cx+1)*CHUNK_SIZE-1,rMin:cz*CHUNK_SIZE,rMax:(cz+1)*CHUNK_SIZE-1}}
function countUnevenInChunk(cx,cz){
 const {cMin,cMax,rMin,rMax}=chunkTileBounds(cx,cz);
 let uneven=0;
 for(let r=rMin;r<=rMax;r++)for(let c=cMin;c<=cMax;c++)if(!isTileLeveled(c,r))uneven++;
 return uneven;
}
function chunkLevelCost(cx,cz){const u=countUnevenInChunk(cx,cz);return u<=0?0:Math.min(LEVEL_CHUNK_COST,u*25)}
function rawTerrainHeight(x,z){
 const h1=Math.sin(x*.16)*.34+Math.cos(z*.14)*.30;
 const h2=Math.sin((x+z)*.31)*.19+Math.cos((x-z)*.38)*.16;
 const h3=Math.sin(x*.85+1.1)*Math.cos(z*.79-.5)*.12;
 const ridge=Math.abs(Math.sin(x*.11-z*.09))*.22;
 return Math.max(-.22,Math.min(.95,.22+h1+h2+h3+ridge));
}
function terrainHeight(x,z){
 const sx=shoreX(z);
 if(x>sx){
  return Math.max(-2.6,-(x-sx)*.36);
 }
 let h=0;
 if(Math.abs(z-ROAD_Z)<=ROAD_WIDTH*.5+.65){
  h=0;
 }else{
  const c=Math.round(x/TILE+HALF),r=Math.round(z/TILE+HALF);
  const cz=Math.floor(r/CHUNK_SIZE);
  if(cz<=0&&isTileLeveled(c,r))h=0;
  else{
   h=rawTerrainHeight(x,z);
   const distNorth=ROAD_FRONT_EDGE-z;
   if(distNorth>=0&&distNorth<1.1)h*=distNorth/1.1;
   const distSouth=z-(ROAD_Z+ROAD_WIDTH*.5+.45);
   if(z>ROAD_Z&&distSouth>=0&&distSouth<1.2)h*=distSouth/1.2;
  }
 }
 if(x>sx-4.4){
  const u=Math.max(0,Math.min(1,(sx-x)/4.4));
  h=h*u*u+.04*(1-u);
 }
 return h;
}
function terrainColorAt(x,z,h){
 const sx=shoreX(z);
 if(x>sx+.25)return h<-.9?'#274d59':'#4d787a';
 if(x>sx-3.2){
  const wet=x>sx-.65;
  return wet?'#c7b079':'#e2cc95';
 }
 const c=Math.round(x/TILE+HALF),r=Math.round(z/TILE+HALF);
 const cz=Math.floor(r/CHUNK_SIZE);
 const n=Math.sin(x*.33+z*.27)*.5+.5;
 const patch=Math.sin(x*.13-z*.19)*.5+.5;
 const fine=Math.sin(x*1.25-z*.95)*.5+.5;
 const gridX=Math.abs(((x%6.72)+6.72)%6.72-3.36);
 const gridZ=Math.abs(((z%6.72)+6.72)%6.72-3.36);
 const oldStreet=gridX<.56||gridZ<.56;
 const ruinYard=(Math.sin(x*.42)*Math.cos(z*.42))>.28;
 if(cz<=0&&isTileLeveled(c,r)){
  const checker=((c+r)&1)===0;
  if(patch>.56)return checker?'#9eb07a':'#94a672';
  return checker?(fine>.5?'#b2a67a':'#aa9e73'):(fine>.5?'#a79b71':'#9e936b');
 }
 if(cz>0){
  if(oldStreet)return fine>.5?'#747872':'#6a6e68';
  if(ruinYard)return n>.5?'#9b826a':'#8e7660';
  return h>.52?'#ad9c79':patch>.55?'#7f8c66':n>.5?'#8c8266':'#7b745d';
 }
 if(oldStreet)return fine>.45?'#757871':'#696d66';
 if(ruinYard)return n>.5?'#9e836b':'#8f7861';
 if(h>.62)return '#b8a885';
 if(h>.38)return n>.5?'#a89875':'#998b6a';
 if(h<.06)return patch>.5?'#7c8861':'#858262';
 return patch>.55?(fine>.45?'#869267':'#7c885f'):(n>.52?'#9d8d6b':'#8d8062');
}
function districtAt(c,r){for(const [id,d] of Object.entries(districtDefs)){if(d.tiles.some(([x1,y1,x2,y2])=>c>=x1&&c<=x2&&r>=y1&&r<=y2))return id}return 'central'}
function addBox(p,x,y,z,sx,sy,sz,m,cast=true){const o=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),m);o.position.set(x,y+sy/2,z);o.castShadow=cast;o.receiveShadow=true;p.add(o);return o}
function makeTree(p,x,z,s=1){const g=new THREE.Group();g.position.set(x,0,z);const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.07*s,.11*s,.48*s,7),mat('#987552'));trunk.position.y=.24*s;g.add(trunk);for(let i=0;i<3;i++){const crown=new THREE.Mesh(new THREE.IcosahedronGeometry((.34-i*.035)*s,1),M.green);crown.position.set((i-1)*.14*s,.62*s+i*.16*s,0);crown.castShadow=true;g.add(crown)}p.add(g)}
function isRoadBuilding(b){return Boolean(b&&b.status==='operational'&&(b.id==='road'||b.id==='roundabout'||b.id.startsWith('model:road-part-')))}
function makeTrafficSignalMesh(){
 const g=new THREE.Group();
 g.name='traffic-signal-rig';
 addBox(g,-.38,0,-.38,.065,.76,.065,M.dark,true);
 addBox(g,-.18,.71,-.38,.44,.045,.045,M.dark,false);
 addBox(g,-.38,.71,-.18,.045,.045,.44,M.dark,false);
 const mkBulb=(c)=>new THREE.MeshStandardMaterial({color:c,roughness:.25,emissive:c,emissiveIntensity:.08});
 const nsR=mkBulb('#ff4d58'),nsY=mkBulb('#ffd15c'),nsG=mkBulb('#4ef28a');
 const ewR=mkBulb('#ff4d58'),ewY=mkBulb('#ffd15c'),ewG=mkBulb('#4ef28a');
 addBox(g,-.08,.62,-.38,.22,.1,.08,M.charred,false);
 addBox(g,-.38,.62,-.08,.08,.1,.22,M.charred,false);
 [[-.15,nsR],[-.08,nsY],[-.01,nsG]].forEach(([ox,m])=>{
  const s=new THREE.Mesh(new THREE.SphereGeometry(.032,8,8),m);
  s.position.set(ox,.67,-.33);
  g.add(s);
  const sBack=s.clone();
  sBack.position.set(ox,.67,-.43);
  g.add(sBack);
 });
 [[-.15,ewR],[-.08,ewY],[-.01,ewG]].forEach(([oz,m])=>{
  const s=new THREE.Mesh(new THREE.SphereGeometry(.032,8,8),m);
  s.position.set(-.33,.67,oz);
  g.add(s);
  const sBack=s.clone();
  sBack.position.set(-.43,.67,oz);
  g.add(sBack);
 });
 g.userData.lights={nsR,nsY,nsG,ewR,ewY,ewG};
 return g;
}
function attachSignalToRoad(b,mode='auto',free=false,cost=350){
 if(!b||!b.mesh)return false;
 if(b.signalGroup&&b.signalGroup.parent)b.signalGroup.parent.remove(b.signalGroup);
 const rig=makeTrafficSignalMesh();
 rig.rotation.y=-(b.mesh.rotation.y||0);
 b.mesh.add(rig);
 b.hasSignal=true;
 b.signalMode=mode||'auto';
 b.signalCost=free?(b.signalCost??0):cost;
 b.signalGroup=rig;
 b.signalLights=rig.userData.lights;
 return true;
}
function detachSignalFromRoad(b){
 if(!b)return 0;
 if(b.signalGroup&&b.signalGroup.parent)b.signalGroup.parent.remove(b.signalGroup);
 const refund=b.signalCost||0;
 b.hasSignal=false;
 b.signalMode='auto';
 b.signalCost=0;
 b.signalGroup=null;
 b.signalLights=null;
 return refund;
}
function makeLightDecorGroup(decorId,onRoad=false){
 const rig=new THREE.Group();
 rig.name='light-decor-rig';
 const isArch=decorId==='lightarch'||decorId==='model:light-arch';
 const isFlood=decorId==='floodlight'||decorId==='model:floodlight-tower';
 const isCyan=isArch||isFlood;
 rig.add(makeNightGlowPool(isFlood?1.5:isArch?1.35:1.05,isCyan?'#7ceeff':'#ffd68a'));
 const path=STRUCTURE_MODELS[decorId]||modelCache.catalog?.find(e=>e.toolId===decorId)?.path||STRUCTURE_MODELS.lamp;
 loadCatalogModel(path).then(model=>{
  if(!model||!rig.parent)return;
  const clone=model.clone(true);
  if(onRoad){
   if(isArch){
    clone.scale.multiplyScalar(1.06);
    clone.position.y=.02;
   }else{
    clone.scale.multiplyScalar(.72);
    clone.position.set(-.38,.02,-.38);
   }
  }
  rig.add(clone);
 });
 return rig;
}
function attachLightDecorToRoad(b,decorId,rot=0,free=false,cost=80){
 if(!b||!b.mesh)return false;
 if(b.lightDecorGroup&&b.lightDecorGroup.parent)b.lightDecorGroup.parent.remove(b.lightDecorGroup);
 const rig=makeLightDecorGroup(decorId,true);
 rig.rotation.y=(rot||0)-(b.mesh.rotation.y||0);
 b.mesh.add(rig);
 b.hasLightDecor=true;
 b.lightDecorId=decorId;
 b.lightDecorRot=rot||0;
 b.lightDecorCost=free?(b.lightDecorCost??0):cost;
 b.lightDecorGroup=rig;
 return true;
}
function detachLightDecorFromRoad(b){
 if(!b)return 0;
 if(b.lightDecorGroup&&b.lightDecorGroup.parent)b.lightDecorGroup.parent.remove(b.lightDecorGroup);
 const refund=b.lightDecorCost||0;
 b.hasLightDecor=false;
 b.lightDecorId=null;
 b.lightDecorRot=0;
 b.lightDecorCost=0;
 b.lightDecorGroup=null;
 return refund;
}
function resolveAutoRoad(c,r){
 const hasRoad=(nc,nr)=>isRoadBuilding(state.buildings.get(key(nc,nr)));
 const n=hasRoad(c,r-1),s=r===CHUNK_SIZE-1||hasRoad(c,r+1),e=hasRoad(c+1,r),w=hasRoad(c-1,r);
 const count=(n?1:0)+(s?1:0)+(e?1:0)+(w?1:0);
 if(count===4)return{part:'Road_Intersection',rot:0};
 if(count===3){
  if(!w)return{part:'Road_TJunction',rot:0};
  if(!s)return{part:'Road_TJunction',rot:Math.PI/2};
  if(!e)return{part:'Road_TJunction',rot:Math.PI};
  return{part:'Road_TJunction',rot:-Math.PI/2};
 }
 if(count===2){
  if(n&&s)return{part:'Road_Straight',rot:0};
  if(e&&w)return{part:'Road_Straight',rot:Math.PI/2};
  if(s&&w)return{part:'Road_Curve',rot:0};
  if(s&&e)return{part:'Road_Curve',rot:Math.PI/2};
  if(n&&e)return{part:'Road_Curve',rot:Math.PI};
  if(n&&w)return{part:'Road_Curve',rot:-Math.PI/2};
 }
 if(e||w)return{part:'Road_Straight',rot:Math.PI/2};
 return{part:'Road_Straight',rot:0};
}
function isSeaWallId(id){return id==='seawall'||id==='model:sea-wall'}
function isWetlandId(id){return id==='wetland'||id==='model:wetland-basin'}
function isDrainId(id){return id==='drain'||id==='model:storm-drain'}
function isPipeId(id){return id==='pipe'}
function isRoundaboutId(id){return id==='roundabout'||id==='model:town-roundabout-island'}
function isConnectableId(id){return isSeaWallId(id)||isWetlandId(id)||isDrainId(id)||isPipeId(id)||isRoundaboutId(id)}
function neighborMask(c,r,pred){
 const n=pred(state.buildings.get(key(c,r-1)),c,r-1),s=pred(state.buildings.get(key(c,r+1)),c,r+1),e=pred(state.buildings.get(key(c+1,r)),c+1,r),w=pred(state.buildings.get(key(c-1,r)),c-1,r);
 return{n,s,e,w,count:(n?1:0)+(s?1:0)+(e?1:0)+(w?1:0)};
}
function isPipeNeighbor(nb){return Boolean(nb&&(isPipeId(nb.id)||nb.id==='water'||nb.id==='model:water-tank'||isDrainId(nb.id)||nb.id==='pump'||nb.id==='model:pump-station'||isRoadBuilding(nb)))}
function isWetlandNeighbor(nb){return Boolean(nb&&(isWetlandId(nb.id)||nb.id==='park'||nb.id==='model:outdoor-fitness-park'))}
function isDrainNeighbor(nb){return Boolean(nb&&(isDrainId(nb.id)||isPipeId(nb.id)||nb.id==='pump'||nb.id==='model:pump-station'||isRoadBuilding(nb)))}
let swMats=null;
function getSeaWallMats(){
 if(swMats)return swMats;
 swMats={
  footing:mat('#7b8689',.86,.06),
  wall:mat('#bec7c9',.78,.08),
  cap:mat('#dde5e7',.65,.05),
  joint:mat('#95a1a4',.80,.06),
  rock:mat('#646b66',.94,.02),
  beacon:new THREE.MeshStandardMaterial({color:'#ff8e39',emissive:'#ff6a1a',emissiveIntensity:.45,roughness:.35})
 };
 return swMats;
}
function addSeaWallArmorStone(g,x,y,z,scale=1){
 const sm=getSeaWallMats();
 const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(.11*scale,0),sm.rock);
 rock.position.set(x,y+.07*scale,z);
 rock.rotation.set(x*2.1,z*3.4,.4);
 rock.scale.set(1.15,.85,1.05);
 rock.castShadow=rock.receiveShadow=true;
 g.add(rock);
}
function addSeaWallArm(g,dx,dz,armLen=.59){
 const sm=getSeaWallMats();
 const horiz=Math.abs(dx)>0;
 const sx=horiz?armLen:.72,sz=horiz?.72:armLen;
 const wx=horiz?armLen:.46,wz=horiz?.46:armLen;
 const cx=horiz?armLen:.30,cz=horiz?.30:armLen;
 const ox=dx*TILE*.28,oz=dz*TILE*.28;
 addBox(g,ox,0,oz,sx,.16,sz,sm.footing);
 addBox(g,ox,.16,oz,wx,.24,wz,sm.wall);
 addBox(g,ox,.40,oz,cx,.075,cz,sm.cap);
 if(horiz){
  addSeaWallArmorStone(g,ox-.14,0,.28,.95);
  addSeaWallArmorStone(g,ox+.12,0,-.28,.9);
 }else{
  addSeaWallArmorStone(g,.28,0,oz-.14,.95);
  addSeaWallArmorStone(g,-.28,0,oz+.12,.9);
 }
}
function addSeaWallSeamJoint(g,zPos){
 const sm=getSeaWallMats();
 addBox(g,0,0,zPos,.70,.16,.11,sm.joint);
 addBox(g,0,.15,zPos,.48,.27,.09,sm.wall);
 addBox(g,0,.40,zPos,.34,.085,.12,sm.cap);
}
function addSeaWallEndCap(g,zPos){
 const sm=getSeaWallMats();
 addBox(g,0,0,zPos,.72,.17,.14,sm.footing);
 addBox(g,0,.16,zPos,.46,.24,.12,sm.wall);
 addBox(g,0,.39,zPos,.35,.08,.14,sm.cap);
 addSeaWallArmorStone(g,.24,0,zPos,.9);
 addSeaWallArmorStone(g,-.24,0,zPos,.85);
}
function resolveAutoSeaWall(c,r,manualRot=0){
 const m=neighborMask(c,r,nb=>Boolean(nb&&isSeaWallId(nb.id)));
 if(m.count===0)return{mode:'single',rot:manualRot,...m};
 if((m.n||m.s)&&!m.e&&!m.w)return{mode:'straight',rot:0,...m};
 if((m.e||m.w)&&!m.n&&!m.s)return{mode:'straight',rot:Math.PI/2,...m};
 return{mode:'junction',rot:0,...m};
}
function resolveConnectedYaw(id,c,r,fallbackRot=0){
 if(c===null||r===null)return fallbackRot;
 if(isSeaWallId(id))return resolveAutoSeaWall(c,r,fallbackRot).rot;
 if(isPipeId(id)){
  const m=neighborMask(c,r,isPipeNeighbor);
  return m.count>0?0:fallbackRot;
 }
 if(isWetlandId(id)){
  const m=neighborMask(c,r,isWetlandNeighbor);
  return m.count>0?0:fallbackRot;
 }
 if(isDrainId(id)){
  const m=neighborMask(c,r,isDrainNeighbor);
  return m.count>0?0:fallbackRot;
 }
 if(isRoundaboutId(id)){
  const m=neighborMask(c,r,nb=>isRoadBuilding(nb));
  return m.count>0?0:fallbackRot;
 }
 return fallbackRot;
}
function buildConnectedSeaWall(g,c,r,manualRot=0,onPartReady){
 const info=(c!==null&&r!==null)?resolveAutoSeaWall(c,r,manualRot):{mode:'single',rot:manualRot,n:false,s:false,e:false,w:false,count:0};
 const sm=getSeaWallMats();
 if(info.mode==='junction'){
  addBox(g,0,0,0,.78,.17,.78,sm.footing);
  addBox(g,0,.17,0,.50,.24,.50,sm.wall);
  addBox(g,0,.40,0,.40,.085,.40,sm.cap);
  addBox(g,0,.485,0,.09,.07,.09,sm.beacon,false);
  if(info.n)addSeaWallArm(g,0,-1);
  if(info.s){addSeaWallArm(g,0,1);addSeaWallSeamJoint(g,TILE*.5)}
  if(info.e){addSeaWallArm(g,1,0);const jg=new THREE.Group();jg.rotation.y=Math.PI/2;addSeaWallSeamJoint(jg,TILE*.5);g.add(jg)}
  if(info.w)addSeaWallArm(g,-1,0);
  if(!info.n&&!info.w)addSeaWallArmorStone(g,-.32,0,-.32,1.15);
  if(!info.n&&!info.e)addSeaWallArmorStone(g,.32,0,-.32,1.15);
  if(!info.s&&!info.w)addSeaWallArmorStone(g,-.32,0,.32,1.15);
  if(!info.s&&!info.e)addSeaWallArmorStone(g,.32,0,.32,1.15);
  return info.rot;
 }
 addCatalogModel(g,STRUCTURE_MODELS.seawall,onPartReady);
 if(info.mode==='straight'){
  const negConn=Math.abs(info.rot)<.01?info.n:info.w;
  const posConn=Math.abs(info.rot)<.01?info.s:info.e;
  if(posConn)addSeaWallSeamJoint(g,TILE*.5);
  else addSeaWallEndCap(g,TILE*.52);
  if(!negConn)addSeaWallEndCap(g,-TILE*.52);
 }else{
  addSeaWallEndCap(g,TILE*.50);
  addSeaWallEndCap(g,-TILE*.50);
 }
 return info.rot;
}
function buildConnectedPipe(g,c,r,manualRot=0){
 const m=(c!==null&&r!==null)?neighborMask(c,r,isPipeNeighbor):{n:false,s:false,e:false,w:false,count:0};
 const pipeMat=mat('#24bdd6',.32,.58),flangeMat=mat('#1f3b4d',.42,.68),bedMat=mat('#667680',.92,.04),valveMat=mat('#f59e0b',.35,.4);
 const arm=(dx,dz)=>{
  const horiz=Math.abs(dx)>0;
  const len=TILE*.56;
  addBox(g,dx*TILE*.28,0,dz*TILE*.28,horiz?len:.30,.045,horiz?.30:len,bedMat,false);
  const seg=new THREE.Mesh(new THREE.CylinderGeometry(.105,.105,len,12),pipeMat);
  seg.rotation.z=horiz?Math.PI/2:0;
  seg.rotation.x=horiz?0:Math.PI/2;
  seg.position.set(dx*TILE*.28,.15,dz*TILE*.28);
  seg.castShadow=seg.receiveShadow=true;
  g.add(seg);
  for(const frac of [.22,.48]){
   const fl=new THREE.Mesh(new THREE.CylinderGeometry(.14,.14,.05,12),flangeMat);
   fl.rotation.z=horiz?Math.PI/2:0;
   fl.rotation.x=horiz?0:Math.PI/2;
   fl.position.set(dx*TILE*frac,.15,dz*TILE*frac);
   fl.castShadow=true;
   g.add(fl);
  }
 };
 const hub=new THREE.Mesh(new THREE.CylinderGeometry(.165,.185,.25,12),flangeMat);
 hub.position.y=.13;hub.castShadow=hub.receiveShadow=true;g.add(hub);
 const cap=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,.06,12),pipeMat);
 cap.position.y=.27;g.add(cap);
 const wheel=new THREE.Mesh(new THREE.TorusGeometry(.095,.02,6,14),valveMat);
 wheel.rotation.x=Math.PI/2;wheel.position.y=.315;g.add(wheel);
 if(m.count===0){arm(0,-1);arm(0,1);return manualRot}
 if(m.n)arm(0,-1);
 if(m.s)arm(0,1);
 if(m.e)arm(1,0);
 if(m.w)arm(-1,0);
 return 0;
}
function addConnectedWetlandBridges(g,c,r){
 if(c===null||r===null)return;
 const m=neighborMask(c,r,isWetlandNeighbor);
 if(!m.count)return;
 const marshMat=mat('#4b7f50',.9),waterMat=mat('#2e7d96',.25,.1),reedMat=mat('#6ea354',.88);
 const bridge=(dx,dz)=>{
  const horiz=Math.abs(dx)>0;
  const ox=dx*TILE*.47,oz=dz*TILE*.47;
  addBox(g,ox,.01,oz,horiz?.28:.84,.05,horiz?.84:.28,marshMat,false);
  addBox(g,ox,.02,oz,horiz?.30:.44,.055,horiz?.44:.30,waterMat,false);
  addBox(g,ox+(horiz?0:.26),.06,oz+(horiz?.26:0),.06,.16,.06,reedMat,false);
  addBox(g,ox-(horiz?0:.26),.06,oz-(horiz?.26:0),.06,.14,.06,reedMat,false);
 };
 if(m.n)bridge(0,-1);if(m.s)bridge(0,1);if(m.e)bridge(1,0);if(m.w)bridge(-1,0);
}
function addConnectedDrainBridges(g,c,r){
 if(c===null||r===null)return;
 const m=neighborMask(c,r,isDrainNeighbor);
 if(!m.count)return;
 const curbMat=mat('#5d6c73',.85,.08),grateMat=mat('#132c38',.5,.3),flowMat=mat('#38bdf8',.3,.2);
 const bridge=(dx,dz)=>{
  const horiz=Math.abs(dx)>0;
  const ox=dx*TILE*.47,oz=dz*TILE*.47;
  addBox(g,ox,0,oz,horiz?.26:.42,.08,horiz?.42:.26,curbMat,false);
  addBox(g,ox,.02,oz,horiz?.28:.24,.07,horiz?.24:.28,grateMat,false);
  addBox(g,ox,.07,oz,horiz?.28:.12,.03,horiz?.12:.28,flowMat,false);
 };
 if(m.n)bridge(0,-1);if(m.s)bridge(0,1);if(m.e)bridge(1,0);if(m.w)bridge(-1,0);
}
function addConnectedRoundaboutBridges(g,c,r){
 if(c===null||r===null)return;
 const m=neighborMask(c,r,nb=>isRoadBuilding(nb));
 if(!m.count)return;
 const bridge=(dx,dz)=>{
  const horiz=Math.abs(dx)>0;
  const ox=dx*TILE*.49,oz=dz*TILE*.49;
  addBox(g,ox,0,oz,horiz?.14:TILE*.62,.028,horiz?TILE*.62:.14,M.road,false);
  addBox(g,ox+(horiz?0:.34),0,oz+(horiz?.34:0),horiz?.14:.08,.042,horiz?.08:.14,M.concrete,false);
  addBox(g,ox-(horiz?0:.34),0,oz-(horiz?.34:0),horiz?.14:.08,.042,horiz?.08:.14,M.concrete,false);
 };
 if(m.n)bridge(0,-1);if(m.s)bridge(0,1);if(m.e)bridge(1,0);if(m.w)bridge(-1,0);
}
function makeBuilding(type,x,z,variant='small',onPartReady,coords=null){const g=new THREE.Group();g.position.set(x,0,z);const w=.82,d=.78;
 const cc=coords?.c??null,cr=coords?.r??null,cRot=coords?.rot??0;
 if(type==='signal'){g.add(makeTrafficSignalMesh());return g}
 if(isSeaWallId(type)){buildConnectedSeaWall(g,cc,cr,cRot,onPartReady);return g}
 if(isPipeId(type)){buildConnectedPipe(g,cc,cr,cRot);return g}
 if(isRoundaboutId(type)){addBox(g,0,0,0,TILE,.028,TILE,M.road,false);addConnectedRoundaboutBridges(g,cc,cr);addCatalogModel(g,STRUCTURE_MODELS.roundabout,onPartReady);return g}
 if(isWetlandId(type)){addConnectedWetlandBridges(g,cc,cr);addCatalogModel(g,STRUCTURE_MODELS.wetland,onPartReady);return g}
 if(isDrainId(type)){addConnectedDrainBridges(g,cc,cr);addCatalogModel(g,STRUCTURE_MODELS.drain,onPartReady);return g}
 if(type.startsWith('model:')){
  const item=modelCache.catalog?.find(entry=>entry.toolId===type);
  if(item?.roadPart){addRoadPart(g,item.roadPart,onPartReady);return g}
  const partMeta=ROAD_KIT_PARTS.find(entry=>`model:${entry.id}`===type);
  if(partMeta){addRoadPart(g,partMeta.part,onPartReady);return g}
  if(item)addCatalogModel(g,item.path,onPartReady);
  return g;
 }
 if(type==='road'){
  const partName=roadTypes[variant]?.part||'Road_Straight';
  if(!roadPartCache.has(partName)){const slab=new THREE.Mesh(new THREE.BoxGeometry(TILE,.032,TILE),M.road);slab.position.y=.016;g.add(slab)}
  addRoadPart(g,partName,onPartReady);
  return g;
 }
 if(type==='home'&&HOUSE_MODELS[variant]){g.add(makeNightGlowPool(.9,'#ffd482'));addCatalogModel(g,HOUSE_MODELS[variant],onPartReady);return g}
 if(isLightDecorId(type)){
  const isCyan=type==='lightarch'||type==='model:light-arch'||type==='floodlight'||type==='model:floodlight-tower';
  g.add(makeNightGlowPool(isCyan?1.35:1.05,isCyan?'#7ceeff':'#ffd68a'));
  const path=STRUCTURE_MODELS[type]||modelCache.catalog?.find(e=>e.toolId===type)?.path;
  if(path)addCatalogModel(g,path,onPartReady);
  return g;
 }
 if(STRUCTURE_MODELS[type]){
  const isTech=type==='intel'||type==='power'||type==='quake';
  if(type!=='wetland'&&type!=='park'&&type!=='drain'&&type!=='seawall'){
   g.add(makeNightGlowPool(.95,isTech?'#74e8ff':'#ffd68a'));
  }
  addCatalogModel(g,STRUCTURE_MODELS[type],onPartReady);
  return g;
 }
 if(type==='hospital'){if(hospitalModel)g.add(hospitalModel.clone(true));else{addBox(g,0,0,0,w,1.25,d,M.white);addBox(g,0,.3,d/2+.02,.28,.1,.045,M.red,false);addBox(g,0,.2,d/2+.025,.09,.3,.045,M.red,false)}}
 else if(type==='hotel'){
  addBox(g,0,0,0,.84,.28,.82,mat('#dfe8e4'));
  addBox(g,0,.28,0,.78,.92,.74,mat('#f3e3c6'));
  addBox(g,0,1.2,0,.86,.1,.82,M.roof2);
  addBox(g,0,.13,.42,.48,.22,.05,M.glass,false);
  addBox(g,0,.28,.44,.56,.06,.09,M.roof,false);
  for(let fy=0;fy<2;fy++)for(const fx of [-.22,0,.22])addBox(g,fx,.5+fy*.34,.38,.12,.16,.02,M.glass,false);
  addBox(g,0,1.34,.22,.34,.14,.06,mat('#5de1d2'),false);
 }
 else if(type==='school'||type==='market'||type==='fire'||type==='power'||type==='shelter'||type==='quake'||type==='water'||type==='drain'||type==='pump'||type==='seawall'||type==='wetland'||type==='park'||type==='pipe'){
  if(type==='school'){addBox(g,0,0,0,.76,1,.78,mat('#f0d18b'));addBox(g,0,1,0,.86,.12,.88,M.roof)}
  if(type==='market'){addBox(g,0,0,0,.76,.85,.78,mat('#c3d6d0'));addBox(g,0,.87,0,.88,.15,.9,M.roof2)}
  if(type==='fire'){addBox(g,0,0,0,.76,.75,.78,mat('#e7d6b9'));addBox(g,0,.76,0,.88,.12,.9,M.red)}
  if(type==='power'){addBox(g,0,0,0,.8,.75,.75,mat('#9aadb0'));addBox(g,0,.83,0,.88,.12,.82,M.yellow)}
  if(type==='shelter'){addBox(g,0,0,0,.86,.78,.86,mat('#d7e2d8'));addBox(g,0,.8,0,.96,.12,.96,M.yellow)}
  if(type==='quake'){addBox(g,0,0,0,.86,1,.86,mat('#c6d3d0'));addBox(g,0,1.03,0,.94,.12,.94,M.roof2)}
  if(type==='water'){addBox(g,0,0,0,.9,.22,.85,M.concrete);const tank=new THREE.Mesh(new THREE.CylinderGeometry(.34,.34,.65,12),M.glass);tank.position.y=.7;g.add(tank)}
  if(type==='drain'){addBox(g,0,0,0,.88,.12,.88,M.dark);for(let i=-2;i<=2;i++)addBox(g,i*.14,.13,0,.045,.025,.75,M.concrete,false)}
  if(type==='pump'){addBox(g,0,0,0,.8,.48,.8,M.roof2)}
  if(type==='waste'){addBox(g,0,0,0,.82,.42,.82,mat('#3d7a64'));addBox(g,0,.43,0,.9,.1,.9,mat('#65d6a6'));addBox(g,-.2,.15,.42,.18,.22,.05,mat('#ffd166'),false);addBox(g,.2,.15,.42,.18,.22,.05,mat('#58b6ff'),false)}
  if(type==='seawall')addBox(g,0,0,0,1.05,.62,.36,mat('#b7c8c5'));
  if(type==='wetland'||type==='park'){const pond=new THREE.Mesh(new THREE.CircleGeometry(.35,12),type==='wetland'?M.water:M.grass);pond.rotation.x=-Math.PI/2;pond.position.y=.03;g.add(pond);for(let i=0;i<5;i++){const a=i*1.25;makeTree(g,Math.cos(a)*.31,Math.sin(a)*.31,.6)}}
  if(type==='pipe')addBox(g,0,.04,0,.8,.08,.8,M.pipe)
 }
 return g;
}
function rotateSelected(){
 if(state.mode==='edit'&&state.editAction==='move'&&state.movingBuilding){
  if(state.movingBuilding.id==='road'&&state.movingBuilding.variant==='auto'){playSfx('error');toast('Auto-Connect adjusts road angle automatically');return}
  state.buildingRotation=(state.buildingRotation+Math.PI/2)%(Math.PI*2);
  playSfx('rotate');
  updatePlacementGhost(hoverTile);
  notifyGameTutorial('rotate');
  toast('Rotated 90°');
  return;
 }
 if(!state.selected){notifyGameTutorial('rotate');return}
 if(state.selected==='road'&&state.roadVariant==='auto'){playSfx('error');toast('Auto-Connect adjusts road angle automatically');return}
 state.buildingRotation=(state.buildingRotation+Math.PI/2)%(Math.PI*2);
 playSfx('rotate');
 updatePlacementGhost(hoverTile);
 notifyGameTutorial('rotate');
 toast('Rotated 90°');
}
function clampCameraBounds(){
 if(!camera||!controls)return;
 const clampedX=Math.max(CAM_MIN_X,Math.min(CAM_MAX_X,controls.target.x));
 const clampedZ=Math.max(CAM_MIN_Z,Math.min(CAM_MAX_Z,controls.target.z));
 const dx=clampedX-controls.target.x,dz=clampedZ-controls.target.z,dy=-controls.target.y;
 if(dx||dz||dy){
  controls.target.set(clampedX,0,clampedZ);
  camera.position.x+=dx;
  camera.position.y+=dy;
  camera.position.z+=dz;
 }
}
let intelHardware=null,intelOptimizer=null,intelNpuCaps=null,intelLastAppliedTier='';
function applyIntelRenderTargets(force=false){
 if(!renderer||!intelOptimizer)return;
 const targets=intelOptimizer.getTargets();
 if(!force&&targets.tier===intelLastAppliedTier)return;
 intelLastAppliedTier=targets.tier;
 renderer.setPixelRatio(targets.pixelRatio);
 if(sunLight?.shadow&&sunLight.shadow.mapSize.x!==targets.shadowSize){
  sunLight.shadow.mapSize.set(targets.shadowSize,targets.shadowSize);
  if(sunLight.shadow.map){sunLight.shadow.map.dispose();sunLight.shadow.map=null}
 }
 if($('#ai-hardware')&&intelHardware){
  const capTag=intelNpuCaps?.webnnDevice&&intelNpuCaps.webnnDevice!=='none'?`WEBNN ${intelNpuCaps.webnnDevice}`:intelHardware.aiRuntime;
  $('#ai-hardware').textContent=`${capTag} · ${targets.label}`;
 }
}
function initScene(){const canvas=$('#game-canvas');scene=new THREE.Scene();scene.background=new THREE.Color('#c7dbd6');scene.fog=new THREE.Fog('#c7dbd6',28,60);camera=new THREE.PerspectiveCamera(42,1,.1,130);camera.position.set(0,15.5,20.5);renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});intelHardware=detectHardwareProfile(renderer.getContext());intelOptimizer=createIntelFrameOptimizer(intelHardware.isIntegratedIntel);const initTargets=intelOptimizer.getTargets();renderer.setPixelRatio(initTargets.pixelRatio);renderer.shadowMap.enabled=true;renderer.shadowMap.type=intelHardware.isIntegratedIntel?THREE.PCFShadowMap:THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;hemiLight=new THREE.HemisphereLight('#fff8eb','#6d6b52',1.85);scene.add(hemiLight);sunLight=new THREE.DirectionalLight('#fff2d5',2.45);sunLight.position.set(-9,18,10);sunLight.castShadow=true;sunLight.shadow.mapSize.set(initTargets.shadowSize,initTargets.shadowSize);sunLight.shadow.camera.left=-24;sunLight.shadow.camera.right=24;sunLight.shadow.camera.top=24;sunLight.shadow.camera.bottom=-24;sunLight.shadow.camera.near=1;sunLight.shadow.camera.far=58;sunLight.shadow.bias=-.00035;sunLight.shadow.normalBias=.024;scene.add(sunLight);intelLastAppliedTier=initTargets.tier;probeIntelNpuCapabilities().then(c=>{intelNpuCaps=c;applyIntelRenderTargets(true)});fillLight=new THREE.DirectionalLight('#9dc2db',.55);fillLight.position.set(14,10,-12);scene.add(fillLight);controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,0,.5);controls.enableDamping=true;controls.dampingFactor=.06;controls.enablePan=true;controls.screenSpacePanning=false;controls.minAzimuthAngle=-Math.PI*.36;controls.maxAzimuthAngle=Math.PI*.36;controls.minPolarAngle=.24;controls.maxPolarAngle=Math.PI/2-.14;controls.minDistance=7;controls.maxDistance=32;controls.mouseButtons={LEFT:THREE.MOUSE.ROTATE,MIDDLE:THREE.MOUSE.DOLLY,RIGHT:THREE.MOUSE.PAN};controls.update();
const resize=()=>{const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false)};new ResizeObserver(resize).observe(canvas);resize();raycaster=new THREE.Raycaster();mouse=new THREE.Vector2();createWorld();updateDayNightLighting();
 let pointerStart=null,pointerMoved=false;
 renderer.domElement.addEventListener('pointerdown',e=>{pointerStart={x:e.clientX,y:e.clientY};pointerMoved=false});
 renderer.domElement.addEventListener('pointermove',e=>{if(pointerStart&&Math.hypot(e.clientX-pointerStart.x,e.clientY-pointerStart.y)>5)pointerMoved=true;hoverTile=tileAtPointer(e);updatePlacementGhost(hoverTile)});
 renderer.domElement.addEventListener('pointerup',e=>{if(pointerStart&&!pointerMoved&&e.button===0)worldClick(e);pointerStart=null});
 renderer.domElement.addEventListener('mouseleave',()=>{pointerStart=null;hoverTile=null;clearPlacementGhost()});
 window.addEventListener('keydown',e=>{if(e.target?.tagName==='INPUT')return;const k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){activePanKeys.add(k);e.preventDefault()}else if(k==='r'){rotateSelected()}else if(k==='v'){setGameMode('view');notifyGameTutorial('mode-view')}else if(k==='e'){setGameMode('edit')}else if(k==='escape'){if(state.movingBuilding){cancelMove();updateModeUI();clearPlacementGhost();toast('Move cancelled')}else{state.selected=null;if(state.editAction!=='add')setEditAction('add');else{clearPlacementGhost();updateModeUI()}$$('.tool-card').forEach(x=>x.classList.remove('selected'))}}});
 window.addEventListener('keyup',e=>activePanKeys.delete(e.key.toLowerCase()));lastCycleFrame=performance.now();lastCampaignFrame=performance.now();lastTrafficFrame=performance.now();lastPeopleFrame=performance.now();lastArrivalTime=performance.now();animate()
}
const _tireMat=mat('#1b2228',.88,.08),_rimMat=mat('#c9d4da',.35,.55),_grilleMat=mat('#1e2a33',.6,.35);
function addWheel(g,x,z,r=.058,w=.042){
 const tire=new THREE.Mesh(new THREE.CylinderGeometry(r,r,w,12),_tireMat);
 tire.rotation.x=Math.PI/2;tire.position.set(x,r,z);tire.castShadow=true;g.add(tire);
 const hub=new THREE.Mesh(new THREE.CylinderGeometry(r*.52,r*.52,w+.006,10),_rimMat);
 hub.rotation.x=Math.PI/2;hub.position.set(x,r,z);g.add(hub);
}
function makeVehicle(isBus,color,variant='sedan'){
 const g=new THREE.Group();
 const bodyMat=mat(color||'#e9c66c',.32,.24);
 if(isBus){
  const busRed=variant==='auto'||Math.random()<.55?'#d6443a':'#2d9699';
  addBox(g,0,.07,0,.94,.36,.40,mat(busRed,.34,.22));
  addBox(g,0,.22,0,.945,.06,.408,M.white,false);
  addBox(g,0,.43,0,.90,.045,.36,M.white,false);
  addBox(g,-.12,.48,0,.28,.045,.22,M.concrete,false);
  addBox(g,.16,.27,.204,.58,.13,.014,M.glass,false);
  addBox(g,.16,.27,-.204,.58,.13,.014,M.glass,false);
  addBox(g,.475,.27,0,.014,.14,.34,M.glass,false);
  addBox(g,.475,.11,0,.02,.05,.38,_grilleMat,false);
  for(const wz of [-.13,.13]){addBox(g,.475,.16,wz,.022,.045,.07,headlightMat,false);addBox(g,-.475,.16,wz,.022,.045,.07,taillightMat,false)}
  for(const wx of [-.28,.28])for(const wz of [-.19,.19])addWheel(g,wx,wz,.075,.05);
  return g;
 }
 if(variant==='auto'){
  const autoBase=mat('#1f5e3b',.38,.18),autoTop=mat('#f4c430',.35,.15);
  addBox(g,-.02,.05,0,.38,.12,.26,autoBase);
  addBox(g,.14,.06,0,.12,.14,.15,autoBase);
  addBox(g,-.02,.17,0,.34,.15,.25,autoTop);
  addBox(g,.12,.18,0,.03,.11,.19,M.glass,false);
  addBox(g,.205,.12,0,.02,.045,.05,headlightMat,false);
  for(const wz of [-.11,.11])addBox(g,-.21,.10,wz,.018,.032,.04,taillightMat,false);
  addWheel(g,.14,0,.046,.035);
  addWheel(g,-.13,-.125,.046,.035);
  addWheel(g,-.13,.125,.046,.035);
  return g;
 }
 const isSuv=variant==='suv',isTaxi=variant==='taxi',isPickup=variant==='pickup';
 const bodyCol=isTaxi?'#f2c53d':color;
 const cMat=mat(bodyCol,.3,.26);
 const len=isSuv?.58:.54,wid=.29;
 addBox(g,0,.055,0,len,.125,wid,cMat);
 if(isTaxi)addBox(g,0,.175,0,len*.86,.024,wid*.92,_tireMat,false);
 addBox(g,len*.5+.004,.07,0,.02,.055,wid*.94,_grilleMat,false);
 addBox(g,-len*.5-.004,.07,0,.02,.048,wid*.92,_grilleMat,false);
 if(isPickup){
  addBox(g,.03,.18,0,.22,.125,wid*.86,cMat);
  addBox(g,.03,.21,0,.18,.08,wid*.88,M.glass,false);
  addBox(g,-.15,.18,0,.20,.08,wid*.82,mat('#3d85b8',.75),false);
 }else if(isSuv){
  addBox(g,-.03,.18,0,.35,.135,wid*.86,cMat);
  addBox(g,-.03,.205,0,.31,.09,wid*.88,M.glass,false);
  addBox(g,-.04,.318,0,.28,.018,wid*.7,_rimMat,false);
 }else{
  addBox(g,-.02,.18,0,.28,.115,wid*.84,cMat);
  addBox(g,-.02,.20,0,.24,.082,wid*.86,M.glass,false);
 }
 if(isTaxi)addBox(g,-.02,.30,0,.08,.035,.11,headlightMat,false);
 for(const sz of [-wid*.52,wid*.52])addBox(g,.09,.18,sz,.025,.022,.03,cMat,false);
 for(const wz of [-.09,.09]){addBox(g,len*.5+.006,.115,wz,.02,.038,.055,headlightMat,false);addBox(g,-len*.5-.006,.115,wz,.02,.038,.055,taillightMat,false)}
 for(const wx of [-.16,.16])for(const wz of [-.145,.145])addWheel(g,wx,wz,.054,.038);
 return g;
}
function createMainHighway(){
 trafficGroup=new THREE.Group();
 scene.add(trafficGroup);
 highwayVehicles.length=0;
 const roadMat=mat('#3c4f5d',.92),curbMat=mat('#a7b3af',.85),dashMat=M.yellow,lineMat=M.line,postMat=M.dark;
 const hwyLen=HIGHWAY_RIGHT_X-HIGHWAY_LEFT_X,hwyMid=(HIGHWAY_RIGHT_X+HIGHWAY_LEFT_X)*.5;
 const deck=new THREE.Mesh(new THREE.BoxGeometry(hwyLen,.032,ROAD_WIDTH),roadMat);
 deck.position.set(hwyMid,.016,ROAD_Z);
 deck.receiveShadow=true;
 groundGroup.add(deck);
 const southCurb=new THREE.Mesh(new THREE.BoxGeometry(hwyLen,.048,.16),curbMat);
 southCurb.position.set(hwyMid,.024,ROAD_Z+ROAD_WIDTH*.5+.08);
 southCurb.receiveShadow=true;
 groundGroup.add(southCurb);
 addBox(groundGroup,HIGHWAY_RIGHT_X+.1,0,ROAD_Z,.28,.12,ROAD_WIDTH+.24,curbMat,true);
 for(const side of [-1,1]){
  const edge=new THREE.Mesh(new THREE.BoxGeometry(hwyLen,.01,.05),lineMat);
  edge.position.set(hwyMid,.035,ROAD_Z+side*(ROAD_WIDTH*.5-.12));
  groundGroup.add(edge);
 }
 for(let x=HIGHWAY_LEFT_X+1.5;x<HIGHWAY_RIGHT_X-1.2;x+=2.2){
  const dash=new THREE.Mesh(new THREE.BoxGeometry(1.05,.01,.06),dashMat);
  dash.position.set(x,.035,ROAD_Z);
  groundGroup.add(dash);
 }
 for(let x=-42;x<=44;x+=8.4){
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(.035,.045,.82,6),postMat);
  pole.position.set(x,.41,ROAD_Z+ROAD_WIDTH*.5+.09);
  pole.castShadow=true;
  groundGroup.add(pole);
  const lamp=new THREE.Mesh(new THREE.BoxGeometry(.14,.05,.18),streetLampMat);
  lamp.position.set(x,.83,ROAD_Z+ROAD_WIDTH*.5-.02);
  groundGroup.add(lamp);
  if(x>=-36&&x<=42){
   makeTree(groundGroup,x+2.6,ROAD_Z+ROAD_WIDTH*.5+.65,.78);
   makeTree(groundGroup,x-2.1,ROAD_Z+ROAD_WIDTH*.5+1.1,.64);
  }
 }
 // National Highway green overhead sign gantry at central city approach
 for(const gx of [-8.4,8.4]){
  addBox(groundGroup,gx,0,ROAD_Z-ROAD_WIDTH*.5-.06,.08,1.18,.08,postMat,true);
  addBox(groundGroup,gx,0,ROAD_Z+ROAD_WIDTH*.5+.06,.08,1.18,.08,postMat,true);
  addBox(groundGroup,gx,1.12,ROAD_Z,.07,.07,ROAD_WIDTH+.24,postMat,true);
  addBox(groundGroup,gx,.88,ROAD_Z,.08,.36,ROAD_WIDTH*.74,mat('#1a7048',.45),true);
  addBox(groundGroup,gx,1.01,ROAD_Z,.09,.05,ROAD_WIDTH*.56,M.white,false);
  addBox(groundGroup,gx,.90,ROAD_Z,.09,.04,ROAD_WIDTH*.42,M.yellow,false);
 }
 const palette=['#5de1d2','#e9c66c','#e78f65','#edf0df','#61c5e0','#c7f36b'];
 const carVariants=['auto','taxi','sedan','suv','auto','pickup'];
 const spanMin=HIGHWAY_LEFT_X+4,spanMax=HIGHWAY_RIGHT_X-2;
 for(let i=0;i<12;i++){
  const dir=i%2===0?1:-1;
  const isBus=i%4===0;
  const v=makeVehicle(isBus,palette[i%palette.length],carVariants[i%carVariants.length]);
  v.position.set(spanMin+i*((spanMax-spanMin)/12),.032,ROAD_Z+(dir>0?.36:-.36));
  if(dir<0)v.rotation.y=Math.PI;
  v.visible=i<2;
  trafficGroup.add(v);
  highwayVehicles.push({mesh:v,dir,speed:(isBus?3.0:4.2)+(i%3)*.65,isBus});
 }
}
function disasterWaterLevelAt(x,z){
 if(!activeDisaster||activeDisaster.completed)return -999;
 if(activeDisaster.type==='rain')return activeDisaster.floodLevel??-999;
 if(activeDisaster.type==='tsunami'){
  const wx=activeDisaster.waveX;
  if(wx===undefined)return -999;
  const ahead=x-wx;
  if(ahead<-2.2)return -999;
  const crest=Math.exp(-Math.pow((ahead-.4)/1.6,2))*1.65*(activeDisaster.waveAmp??1);
  const sheet=ahead>=0?(activeDisaster.floodLevel??0):0;
  return Math.max(crest,sheet);
 }
 return -999;
}
let lastTrafficOverlaySync=0,cachedTrafficStats={flow:100,jammedCount:0,signalCount:0,roundaboutCount:0,activeCars:0,worstJam:null,unsignaledBusy:0,damagedRoads:0};
function isDrivableRoad(b){return Boolean(b&&b.status!=='destroyed'&&(b.id==='road'||b.id==='roundabout'||b.id.startsWith('model:road-part-')))}
function roadNeighborCount(c,r){
 let count=r===CHUNK_SIZE-1?1:0;
 for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]])if(isDrivableRoad(state.buildings.get(key(c+dc,r+dr))))count++;
 return count;
}
function getSignalPhase(b,tSec){
 const mode=b?.signalMode||'auto';
 if(mode==='ns'){
  const m=tSec%10;
  if(m<6.2)return{ns:'green',ew:'red'};
  if(m<7.0)return{ns:'yellow',ew:'red'};
  if(m<9.2)return{ns:'red',ew:'green'};
  return{ns:'red',ew:'yellow'};
 }
 if(mode==='ew'){
  const m=tSec%10;
  if(m<2.2)return{ns:'green',ew:'red'};
  if(m<3.0)return{ns:'yellow',ew:'red'};
  if(m<9.2)return{ns:'red',ew:'green'};
  return{ns:'red',ew:'yellow'};
 }
 const m=tSec%9;
 if(m<3.6)return{ns:'green',ew:'red'};
 if(m<4.5)return{ns:'yellow',ew:'red'};
 if(m<8.1)return{ns:'red',ew:'green'};
 return{ns:'red',ew:'yellow'};
}
function updateTrafficSignals(tSec){
 for(const b of state.buildings.values()){
  if(!b.hasSignal||!b.signalLights)continue;
  const ph=getSignalPhase(b,tSec),L=b.signalLights;
  L.nsR.emissiveIntensity=ph.ns==='red'?2.6:.06;
  L.nsY.emissiveIntensity=ph.ns==='yellow'?2.6:.06;
  L.nsG.emissiveIntensity=ph.ns==='green'?2.6:.06;
  L.ewR.emissiveIntensity=ph.ew==='red'?2.6:.06;
  L.ewY.emissiveIntensity=ph.ew==='yellow'?2.6:.06;
  L.ewG.emissiveIntensity=ph.ew==='green'?2.6:.06;
 }
}
function findRoadPath(startKey,endKey){
 const dist=new Map([[startKey,0]]),prev=new Map(),visited=new Set();
 const queue=[[startKey,0]];
 let steps=0;
 while(queue.length&&steps<180){
  steps++;
  queue.sort((a,b)=>a[1]-b[1]);
  const [cur,d]=queue.shift();
  if(visited.has(cur))continue;
  visited.add(cur);
  if(cur===endKey)break;
  const b=state.buildings.get(cur);
  if(!b)continue;
  for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const nk=key(b.c+dc,b.r+dr),nb=state.buildings.get(nk);
   if(!isDrivableRoad(nb)||visited.has(nk))continue;
   const load=roadTraffic.get(nk)?.ratio||0;
   const hasCrash=trafficCrashes.some(cr=>cr.key===nk);
   const jCost=!nb.hasSignal&&nb.id!=='roundabout'&&roadNeighborCount(nb.c,nb.r)>=3?.85:nb.hasSignal?.15:0;
   const wCost=(nb.status==='damaged'?2.2:0)+load*2.4+jCost+(hasCrash?14:0);
   const nd=d+1+wCost;
   if(nd<(dist.get(nk)??Infinity)){dist.set(nk,nd);prev.set(nk,cur);queue.push([nk,nd])}
  }
 }
 if(!prev.has(endKey))return null;
 const path=[];let cur=endKey;
 while(cur){path.unshift(cur);if(cur===startKey)break;cur=prev.get(cur)}
 return path.length>=2?path:null;
}
let lastCarSpawnAt=0,lastCrashAt=0;
function isSpawnPointClear(x,z,roadKey){
 for(const c of cityCars){
  if(Math.hypot(c.x-x,c.z-z)<1.25)return false;
 }
 for(const hv of highwayVehicles){
  if(!hv.mesh.visible)continue;
  if(Math.hypot(hv.mesh.position.x-x,hv.mesh.position.z-z)<1.35)return false;
 }
 if(roadKey&&(roadTraffic.get(roadKey)?.waiting||0)>=2)return false;
 return true;
}
function createCrashMarker(x,z){
 const gy=terrainHeight(x,z)+.04;
 const g=new THREE.Group();
 g.position.set(x,gy,z);
 const ring=new THREE.Mesh(new THREE.RingGeometry(.34,.44,20),new THREE.MeshBasicMaterial({color:'#ff5c5c',transparent:true,opacity:.85,side:THREE.DoubleSide,depthWrite:false}));
 ring.rotation.x=-Math.PI/2;g.add(ring);
 const coneA=new THREE.Mesh(new THREE.ConeGeometry(.075,.19,8),mat('#ff8c3a',.4));
 coneA.position.set(-.22,.1,.18);g.add(coneA);
 const coneB=coneA.clone();coneB.position.set(.22,.1,-.18);g.add(coneB);
 const beacon=new THREE.Mesh(new THREE.OctahedronGeometry(.14,0),new THREE.MeshStandardMaterial({color:'#ff5c42',emissive:'#ff422e',emissiveIntensity:1.1,roughness:.25}));
 beacon.position.y=.72;g.add(beacon);
 const hitBox=new THREE.Mesh(new THREE.BoxGeometry(.95,.95,.95),new THREE.MeshBasicMaterial({visible:false}));
 hitBox.position.y=.45;g.add(hitBox);
 g.userData={ring,beacon};
 return g;
}
function spawnTrafficCrash(x,z,roadKey,reason,carA,carB){
 if(!crashGroup||trafficCrashes.length>=2)return null;
 const id=`crash-${Date.now()}-${Math.floor(Math.random()*999)}`;
 const b=roadKey?state.buildings.get(roadKey):null;
 const c=b?b.c:Math.round(x/TILE+HALF),r=b?b.r:Math.round(z/TILE+HALF);
 const marker=createCrashMarker(x,z);
 marker.userData.crashId=id;
 marker.traverse(o=>{o.userData.crashId=id});
 crashGroup.add(marker);
 const wrecks=[];
 for(const [idx,car] of [[0,carA],[1,carB]]){
  if(!car)continue;
  const ci=cityCars.indexOf(car);
  if(ci>=0)cityCars.splice(ci,1);
  const sign=idx===0?-1:1;
  car.mesh.position.set(x+sign*.19,Math.max(.035,terrainHeight(x,z)+.035),z+sign*.08);
  car.mesh.rotation.y=(car.angle||0)+sign*.42;
  wrecks.push(car.mesh);
 }
 if(!wrecks.length){
  const m=makeVehicle(false,'#e98c64','sedan');
  m.scale.setScalar(.74);
  m.position.set(x,Math.max(.035,terrainHeight(x,z)+.035),z);
  m.rotation.y=.55;
  trafficGroup?.add(m);
  wrecks.push(m);
 }
 const crash={id,key:roadKey||key(c,r),c,r,x,z,reason,marker,wrecks,createdAt:performance.now()};
 trafficCrashes.push(crash);
 lastCrashAt=performance.now();
 playSfx('damage');playSfx('horn');
 toast(`🚨 Traffic crash at (${c+1}, ${r+1})! Click the flashing beacon to dispatch tow crew.`);
 return crash;
}
function resolveTrafficCrash(crashId,addSignal=false){
 const idx=trafficCrashes.findIndex(c=>c.id===crashId);
 if(idx<0)return false;
 const crash=trafficCrashes[idx];
 const s=getStats();
 const hasFire=(s.counts.fire||0)>0;
 const towCost=hasFire?0:150;
 const road=state.buildings.get(crash.key);
 if(addSignal&&road&&isDrivableRoad(road)&&road.id!=='roundabout'&&!road.hasSignal){
  const totalCost=towCost+350;
  if(state.money<totalCost){flashInsufficientFunds(totalCost,'crash clear & signal');return false}
  state.money-=towCost;
  if(towCost>0){const rp=worldPos(road.c,road.r);spawnSpendFeedback(towCost,rp.x,terrainHeight(rp.x,rp.z),rp.z)}
  placeBuilding('signal',road.c,road.r,false);
 }else{
  if(state.money<towCost){flashInsufficientFunds(towCost,'tow dispatch');return false}
  if(towCost>0){state.money-=towCost;const rp=road?worldPos(road.c,road.r):{x:0,z:0};spawnSpendFeedback(towCost,rp.x,terrainHeight(rp.x,rp.z),rp.z)}
 }
 if(crash.marker)crashGroup?.remove(crash.marker);
 for(const w of crash.wrecks)trafficGroup?.remove(w);
 trafficCrashes.splice(idx,1);
 if(road&&road.status==='damaged')setBuildingStatus(road,'operational');
 if(road)road.wear=Math.max(0,(road.wear||0)-35);
 state.trust=Math.min(100,state.trust+2);
 playSfx('repair');playSfx('coin');
 updateUI();
 toast(addSignal?'🚓 Crash cleared & Traffic Signal installed!':'🚓 Tow crew cleared crash · Traffic moving!');
 return true;
}
function showCrashModal(crash){
 if(!crash)return;
 const s=getStats();
 const hasFire=(s.counts.fire||0)>0;
 const towCost=hasFire?0:150;
 const road=state.buildings.get(crash.key);
 const canAddSignal=Boolean(road&&isDrivableRoad(road)&&road.id!=='roundabout'&&!road.hasSignal);
 const actions=[];
 actions.push({label:hasFire?'🚓 DISPATCH RESCUE · FREE (FIRE STN)':`🚓 DISPATCH TOW · ₹ ${towCost}`,primary:true,run:()=>resolveTrafficCrash(crash.id,false)});
 if(canAddSignal){
  actions.push({label:`🚦 CLEAR + ADD SIGNAL · ₹ ${towCost+350}`,run:()=>resolveTrafficCrash(crash.id,true)});
 }
 actions.unshift({label:'LATER'});
 openModal(`🚨 TRAFFIC CRASH // TILE (${crash.c+1}, ${crash.r+1})`,`
  <div class="disaster-result">
   <small>INCIDENT REPORT</small><br>
   <strong>COLLISION</strong>
   <p>${crash.reason}</p>
  </div>
  <p>Other vehicles are queuing behind this lane blockage. Dispatch a tow truck to clear the wreckage${hasFire?' (<b>FREE</b> thanks to your Fire Station!)':''} or install a 🚦 Traffic Signal to prevent repeat crashes.</p>
 `,actions);
}
function crashAtPointer(e){
 if(!crashGroup||!trafficCrashes.length)return null;
 const rect=renderer.domElement.getBoundingClientRect();
 mouse.x=((e.clientX-rect.left)/rect.width)*2-1;
 mouse.y=-((e.clientY-rect.top)/rect.height)*2+1;
 raycaster.setFromCamera(mouse,camera);
 const hits=raycaster.intersectObjects(crashGroup.children,true);
 for(const h of hits){
  const cid=h.object?.userData?.crashId;
  if(cid){const found=trafficCrashes.find(c=>c.id===cid);if(found)return found}
 }
 return null;
}
function lerpAngle(a,b,t){
 const d=((b-a+Math.PI*3)%(Math.PI*2))-Math.PI;
 return a+d*t;
}
function getHighwayEntryKeys(){
 const res=[];
 for(const [k,b] of state.buildings){
  if(isDrivableRoad(b)&&b.r===CHUNK_SIZE-1)res.push(k);
 }
 return res;
}
function buildCarWaypoints(roadPath,enterHwy=false,exitHwy=false){
 if(!roadPath||!roadPath.length||(roadPath.length<2&&!enterHwy&&!exitHwy))return null;
 const pts=[];
 const firstB=state.buildings.get(roadPath[0]);
 const lastB=state.buildings.get(roadPath[roadPath.length-1]);
 if(!firstB||!lastB)return null;
 if(enterHwy&&firstB.r===CHUNK_SIZE-1){
  const pE=worldPos(firstB.c,firstB.r);
  const enterDir=Math.random()<.5?1:-1;
  const hwyZ=ROAD_Z+(enterDir>0?.36:-.36);
  pts.push({x:pE.x-enterDir*(8.5+Math.random()*5.5),z:hwyZ,key:roadPath[0],hwy:true});
  pts.push({x:pE.x-enterDir*.35,z:hwyZ,key:roadPath[0],hwy:true});
  pts.push({x:pE.x+.17,z:ROAD_FRONT_EDGE+.08,key:roadPath[0],hwy:false});
 }
 if(roadPath.length===1){
  const p=worldPos(firstB.c,firstB.r);
  pts.push({x:p.x+(exitHwy?-.17:.17),z:p.z,key:roadPath[0],hwy:false});
 }else{
  for(let i=0;i<roadPath.length;i++){
   const k=roadPath[i],b=state.buildings.get(k);
   if(!b)continue;
   const p=worldPos(b.c,b.r);
   const prevB=i>0?state.buildings.get(roadPath[i-1]):null;
   const nextB=i<roadPath.length-1?state.buildings.get(roadPath[i+1]):null;
   if(prevB&&nextB){
    const pPrev=worldPos(prevB.c,prevB.r),pNext=worldPos(nextB.c,nextB.r);
    const dx1=p.x-pPrev.x,dz1=p.z-pPrev.z,l1=Math.hypot(dx1,dz1)||1,ux1=dx1/l1,uz1=dz1/l1;
    const dx2=pNext.x-p.x,dz2=pNext.z-p.z,l2=Math.hypot(dx2,dz2)||1,ux2=dx2/l2,uz2=dz2/l2;
    const dot=ux1*ux2+uz1*uz2;
    if(dot<.5){
     pts.push({x:p.x-ux1*.26-uz1*.17,z:p.z-uz1*.26+ux1*.17,key:k,hwy:false});
     pts.push({x:p.x+ux2*.26-uz2*.17,z:p.z+uz2*.26+ux2*.17,key:k,hwy:false});
    }else{
     pts.push({x:p.x-uz1*.17,z:p.z+ux1*.17,key:k,hwy:false});
    }
   }else if(nextB){
    const pNext=worldPos(nextB.c,nextB.r);
    const dx=pNext.x-p.x,dz=pNext.z-p.z,l=Math.hypot(dx,dz)||1,ux=dx/l,uz=dz/l;
    pts.push({x:p.x-uz*.17,z:p.z+ux*.17,key:k,hwy:false});
   }else if(prevB){
    const pPrev=worldPos(prevB.c,prevB.r);
    const dx=p.x-pPrev.x,dz=p.z-pPrev.z,l=Math.hypot(dx,dz)||1,ux=dx/l,uz=dz/l;
    pts.push({x:p.x-uz*.17,z:p.z+ux*.17,key:k,hwy:false});
   }
  }
 }
 if(exitHwy&&lastB.r===CHUNK_SIZE-1){
  const pE=worldPos(lastB.c,lastB.r);
  const exitDir=Math.random()<.5?1:-1;
  const hwyZ=ROAD_Z+(exitDir>0?.36:-.36);
  pts.push({x:pE.x-.17,z:ROAD_FRONT_EDGE+.08,key:roadPath[roadPath.length-1],hwy:false});
  pts.push({x:pE.x+exitDir*.35,z:hwyZ,key:roadPath[roadPath.length-1],hwy:true});
  pts.push({x:pE.x+exitDir*(9.5+Math.random()*5.5),z:hwyZ,key:roadPath[roadPath.length-1],hwy:true});
 }
 return pts.length>=2?pts:null;
}
function pickCityCarTrip(forceStartKey=null,mode='auto'){
 const roadKeys=[],origins=[],destinations=[],entries=getHighwayEntryKeys();
 for(const [k,b] of state.buildings){
  if(!isDrivableRoad(b))continue;
  roadKeys.push(k);
  let nearOrigin=b.r===CHUNK_SIZE-1,nearDest=false;
  for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const adj=state.buildings.get(key(b.c+dc,b.r+dr));
   if(!adj||adj.status==='destroyed')continue;
   if(adj.id==='home'||adj.id==='hotel')nearOrigin=true;
   if(adj.id==='market'||adj.id==='intel'||adj.id==='school'||adj.id==='hospital'||adj.id==='park'||adj.id==='fire'||adj.id==='hotel'||adj.id.startsWith('model:'))nearDest=true;
  }
  if(nearOrigin)origins.push(k);
  if(nearDest)destinations.push(k);
 }
 if(roadKeys.length<2)return null;
 if(mode==='exit'&&entries.length&&forceStartKey&&isDrivableRoad(state.buildings.get(forceStartKey))){
  const shuffled=entries.slice().sort(()=>Math.random()-.5);
  for(const eKey of shuffled){
   if(eKey===forceStartKey)return{path:[forceStartKey],enterHwy:false,exitHwy:true};
   const p=findRoadPath(forceStartKey,eKey);
   if(p&&p.length>=2)return{path:p,enterHwy:false,exitHwy:true};
  }
 }
 const enterFromHwy=!forceStartKey&&entries.length>0&&(mode==='enter'||Math.random()<.55);
 const startPool=forceStartKey&&isDrivableRoad(state.buildings.get(forceStartKey))?[forceStartKey]:(enterFromHwy?entries:(origins.length?origins:roadKeys));
 const destPool=destinations.length?destinations:roadKeys;
 for(let tries=0;tries<10;tries++){
  const sKey=startPool[Math.floor(Math.random()*startPool.length)];
  const eKey=destPool[Math.floor(Math.random()*destPool.length)];
  if(eKey===sKey)continue;
  const p=findRoadPath(sKey,eKey);
  if(p&&p.length>=2)return{path:p,enterHwy:enterFromHwy,exitHwy:false};
 }
 const sKey=startPool[0],bS=state.buildings.get(sKey);
 if(bS){
  for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const nk=key(bS.c+dc,bS.r+dr);
   if(isDrivableRoad(state.buildings.get(nk)))return{path:[sKey,nk],enterHwy:enterFromHwy,exitHwy:false};
  }
 }
 return null;
}
function spawnCityCar(trip){
 if(!trafficGroup||!trip)return;
 const pts=buildCarWaypoints(trip.path,trip.enterHwy,trip.exitHwy);
 if(!pts||pts.length<2)return;
 const p0=pts[0],p1=pts[1];
 if(!isSpawnPointClear(p0.x,p0.z,trip.path[0]))return;
 const palette=['#f2cb57','#5de1d2','#e98c64','#eef3ee','#6eb8f5','#d7f06b','#f27a84'];
 const variants=['auto','sedan','auto','taxi','suv','pickup'];
 const mesh=makeVehicle(false,palette[Math.floor(Math.random()*palette.length)],variants[Math.floor(Math.random()*variants.length)]);
 mesh.scale.setScalar(.74);
 const dx=p1.x-p0.x,dz=p1.z-p0.z,len=Math.hypot(dx,dz)||1,ux=dx/len,uz=dz/len;
 const yaw=Math.atan2(-uz,ux);
 mesh.position.set(p0.x,.035,p0.z);
 mesh.rotation.y=yaw;
 trafficGroup.add(mesh);
 const topSpd=1.85+Math.random()*.5;
 cityCars.push({id:Math.random(),mesh,path:trip.path,pts,ptIdx:0,prog:0,x:p0.x,z:p0.z,ux,uz,angle:yaw,speed:topSpd,curSpeed:trip.enterHwy?topSpd:.6,waiting:false,waitTime:0,exiting:Boolean(trip.exitHwy)});
}
function syncTrafficStatsAndOverlays(now,dtAccum){
 const t=now*.001;
 trafficOverlayGroup?.clear();
 let jammedCount=0,signalCount=0,roundaboutCount=0,unsignaledBusy=0,damagedRoads=0,worstJam=null,worstRatio=0,roadTiles=0;
 for(const [k,b] of state.buildings){
  if(!isDrivableRoad(b))continue;
  roadTiles++;
  if(b.hasSignal)signalCount++;
  if(b.id==='roundabout')roundaboutCount++;
  if(b.status==='damaged')damagedRoads++;
  const deg=roadNeighborCount(b.c,b.r);
  const info=roadTraffic.get(k)||{cars:0,waiting:0,waitSum:0};
  const cap=b.id==='roundabout'?5.6:b.hasSignal?4.2:deg>=3?2.4:3.2;
  const effectiveLoad=info.cars+info.waiting*.4;
  const ratio=Math.min(1.6,effectiveLoad/cap);
  info.ratio=ratio;
  roadTraffic.set(k,info);
  const isClogged=info.cars>=3&&(ratio>=.98||info.waiting>=3);
  if(isClogged){
   jammedCount++;
   if(deg>=3&&!b.hasSignal&&b.id!=='roundabout')unsignaledBusy++;
   if(ratio>worstRatio){worstRatio=ratio;worstJam={c:b.c,r:b.r,ratio,unsignaled:deg>=3&&!b.hasSignal&&b.id!=='roundabout'}}
   if(!activeDisaster&&b.status==='operational'){
    const wearRate=1.45*(1+(b.waterDepth||0)*1.2);
    b.wear=Math.min(100,(b.wear||0)+dtAccum*wearRate);
    if(b.wear>=100){
     setBuildingStatus(b,'damaged','quake');
     playSfx('damage');
     toast(`⚠ Heavy gridlock wore down road (${b.c+1}, ${b.r+1}) — add signals or bypass roads!`);
    }
   }
  }else if(b.status==='operational'&&(b.wear||0)>0){
   b.wear=Math.max(0,b.wear-dtAccum*2.5);
  }
  if(trafficOverlayGroup&&(ratio>=.7||b.status==='damaged'||(b.wear||0)>=40)){
   const wp=worldPos(b.c,b.r),gy=terrainHeight(wp.x,wp.z)+.042;
   const isRed=isClogged||b.status==='damaged'||(b.wear||0)>=75;
   const pad=new THREE.Mesh(new THREE.BoxGeometry(TILE*.86,.018,TILE*.86),new THREE.MeshBasicMaterial({color:isRed?'#ff5964':'#f3c65d',transparent:true,opacity:isRed?(.26+Math.sin(t*7)*.1):.18,depthWrite:false}));
   pad.position.set(wp.x,gy,wp.z);
   trafficOverlayGroup.add(pad);
  }
 }
 let waitingCars=0;
 for(const car of cityCars)if(car.waiting)waitingCars++;
 const waitPenalty=cityCars.length?(waitingCars/cityCars.length)*32:0;
 const jamPenalty=roadTiles?(jammedCount/Math.max(1,roadTiles))*44:0;
 const junctionPenalty=unsignaledBusy*6+damagedRoads*9;
 const flow=roadTiles?Math.round(Math.max(15,Math.min(100,100-waitPenalty-jamPenalty-junctionPenalty))):100;
 cachedTrafficStats={flow,jammedCount,signalCount,roundaboutCount,activeCars:cityCars.length,worstJam,unsignaledBusy,damagedRoads};
 const tv=$('#traffic-value'),tb=$('#traffic-bar');
 if(tv)tv.textContent=`${flow}%`;
 if(tb){tb.style.width=`${flow}%`;const wrap=tb.parentElement;if(wrap){wrap.classList.toggle('warn',flow<75&&flow>=45);wrap.classList.toggle('jam',flow<45)}}
 const ai=$('#ai-message');
 const hasUrgentAlert=[...state.buildings.values()].some(b=>b.status!=='destroyed'&&((isDrivableRoad(b)&&(b.waterDepth||0)>=.18&&!b.isDrained)||(b.status==='operational'&&((b.powerUse>0&&!b.hasPower)||(b.waterUse>0&&!b.hasWater)))));
 const aiBtn=$('#ai-more');
 if(trafficCrashes.length>0&&!activeDisaster){
  const cr=trafficCrashes[0];
  if(ai)ai.textContent=`🚨 CRASH at (${cr.c+1}, ${cr.r+1}) — ${cr.reason}! Click the flashing beacon or clear it now.`;
  if(aiBtn)aiBtn.textContent='🚓 RESOLVE CRASH →';
 }else if(aiBtn){
  aiBtn.textContent='VIEW AI INSIGHT →';
 }
 if(ai&&!activeDisaster&&!hasUrgentAlert&&!trafficCrashes.length){
  if(state.buildings.size===0){
   ai.textContent='Your city is empty! Connect roads from the highway, then place homes, parks, or markets to raise City Value and attract visitors.';
  }else if(worstJam&&flow<65){
   ai.textContent=worstJam.unsignaled?`Bottleneck at junction (${worstJam.c+1},${worstJam.r+1})! Install a 🚦 Traffic Signal, ⭕ Roundabout, or parallel bypass road.`:`Heavy congestion near (${worstJam.c+1},${worstJam.r+1})! Add parallel roads or loops to split traffic.`;
  }else if(damagedRoads>0){
   ai.textContent=`${damagedRoads} road segment(s) damaged by wear/disasters. Click worn red roads to repair and restore traffic speed.`;
  }else if(roadTiles>=3&&cityCars.length>=3){
   ai.textContent=`Traffic flowing smoothly (${flow}%). ${signalCount} signal(s) & ${roundaboutCount} roundabout(s) keeping trade brisk!`;
  }
 }
}
function updateCityTraffic(dt,now){
 if(!trafficGroup)return;
 const tSec=now*.001;
 updateTrafficSignals(tSec);
 let roadCount=0,marketCount=0,intelCount=0,hotelCount=0,cityVal=0;
 for(const b of state.buildings.values()){
  cityVal+=getBuildingCityValue(b);
  if(isDrivableRoad(b))roadCount++;
  if(b.status!=='operational')continue;
  if(b.id==='market'||b.id==='model:city-market')marketCount++;
  if(b.id==='intel'||b.id==='model:intel-office')intelCount++;
  if(b.id==='hotel')hotelCount++;
 }
 const rawDemand=state.residents/24+state.visitors/18+marketCount*1.4+intelCount*1.5+hotelCount*1.1+cityVal/950;
 const desired=roadCount>=2&&(state.population>0||cityVal>0)?Math.min(26,Math.max(state.population>0||cityVal>80?1:0,Math.round(rawDemand))):0;
 while(cityCars.length>desired+6){const c=cityCars.pop();trafficGroup.remove(c.mesh)}
 if(cityCars.length<desired&&now-lastCarSpawnAt>950){
  lastCarSpawnAt=now;
  const trip=pickCityCarTrip(null,'enter');
  if(trip)spawnCityCar(trip);
 }
 for(const info of roadTraffic.values()){info.cars=0;info.waiting=0;info.waitSum=0}
 for(let i=cityCars.length-1;i>=0;i--){
  const car=cityCars[i];
  const pA=car.pts[car.ptIdx],pB=car.pts[car.ptIdx+1];
  if(!pA||!pB){trafficGroup.remove(car.mesh);cityCars.splice(i,1);continue}
  const bA=pA.key?state.buildings.get(pA.key):null;
  const bB=pB.key?state.buildings.get(pB.key):null;
  if((!pA.hwy&&!isDrivableRoad(bA))||(!pB.hwy&&!isDrivableRoad(bB))){
   const fallback=isDrivableRoad(bA)?pickCityCarTrip(pA.key):pickCityCarTrip(null,'enter');
   const newPts=fallback?buildCarWaypoints(fallback.path,fallback.enterHwy,fallback.exitHwy):null;
   if(newPts){car.path=fallback.path;car.pts=newPts;car.ptIdx=0;car.prog=0;car.exiting=Boolean(fallback.exitHwy)}
   else{trafficGroup.remove(car.mesh);cityCars.splice(i,1)}
   continue;
  }
  const dx=pB.x-pA.x,dz=pB.z-pA.z,segLen=Math.hypot(dx,dz)||.5,ux=dx/segLen,uz=dz/segLen;
  car.ux=ux;car.uz=uz;
  const cx=pA.x+dx*car.prog,cz=pA.z+dz*car.prog;
  car.x=cx;car.z=cz;

  let blocked=false;
  for(const cr of trafficCrashes){
   const ox=cr.x-cx,oz=cr.z-cz,fwd=ox*ux+oz*uz,distCr=Math.hypot(ox,oz);
   if(distCr<.78&&fwd>-.04){blocked=true;break}
  }
  if(!blocked){
   for(let j=0;j<cityCars.length;j++){
    if(i===j)continue;
    const o=cityCars[j];
    const ox=o.x-cx,oz=o.z-cz,distO=Math.hypot(ox,oz),fwd=ox*ux+oz*uz,lat=Math.abs(-ox*uz+oz*ux);
    const dot=ux*o.ux+uz*o.uz;
    if(distO<.46&&fwd>-.02&&(o.waiting||o.id<car.id)){blocked=true;break}
    if(dot>=.35&&fwd>.02&&fwd<.68&&lat<.32){blocked=true;break}
   }
  }
  if(!blocked&&(pA.hwy||pB.hwy)){
   for(const hv of highwayVehicles){
    if(!hv.mesh.visible)continue;
    const hx=hv.mesh.position.x-cx,hz=hv.mesh.position.z-cz;
    if(Math.hypot(hx,hz)<.82&&(hx*ux+hz*uz)>-.05){blocked=true;break}
   }
  }
  if(!blocked&&!pB.hwy&&bB&&bB.hasSignal&&pB.key!==pA.key){
   const distToCenter=Math.hypot(worldPos(bB.c,bB.r).x-cx,worldPos(bB.c,bB.r).z-cz);
   if(distToCenter<.72&&distToCenter>.28){
    const ph=getSignalPhase(bB,tSec);
    const isNS=Math.abs(uz)>=Math.abs(ux);
    if((isNS?ph.ns:ph.ew)!=='green'){blocked=true;car._signalWait=true}
   }
  }
  if(!blocked&&!pB.hwy&&bB&&!bB.hasSignal&&bB.id!=='roundabout'&&pB.key!==pA.key&&roadNeighborCount(bB.c,bB.r)>=3){
   const pCenter=worldPos(bB.c,bB.r),distToCenter=Math.hypot(pCenter.x-cx,pCenter.z-cz);
   if(distToCenter<.75&&distToCenter>.3){
    for(let j=0;j<cityCars.length;j++){
     if(i===j)continue;
     const o=cityCars[j];
     if(Math.hypot(o.x-pCenter.x,o.z-pCenter.z)<.76){
      const dot=ux*o.ux+uz*o.uz;
      if(dot<.35&&(o.id<car.id||!o.waiting)){blocked=true;break}
     }
    }
   }
  }

  car.waiting=blocked;
  if(blocked){
   car.waitTime+=dt*(car._signalWait?.22:1);
   car._signalWait=false;
   car.curSpeed=Math.max(0,(car.curSpeed??car.speed)-dt*7.5);
   if(car.waitTime>5.5&&Math.random()<dt*.09)playSfx('horn');
   if(car.waitTime>26&&!activeDisaster&&trafficCrashes.length===0&&cityCars.length>=5&&now-lastCrashAt>85000){
    const roadB=bB||bA;
    if(roadB&&isDrivableRoad(roadB)){
     const isDamaged=roadB.status==='damaged';
     const isDeepFlood=(roadB.waterDepth||0)>=.34;
     const deg=roadNeighborCount(roadB.c,roadB.r);
     const rCars=roadTraffic.get(key(roadB.c,roadB.r))?.cars||0;
     const isBusyUnsignaled=!roadB.hasSignal&&roadB.id!=='roundabout'&&deg>=3&&rCars>=3;
     if(isDamaged||isDeepFlood||isBusyUnsignaled){
      const reason=isDamaged?'Broken potholed road hazard':isDeepFlood?'Waterlogged monsoon road hazard':'Unsignaled chowk bottleneck';
      const nearby=cityCars.find((o,oj)=>oj!==i&&Math.hypot(o.x-cx,o.z-cz)<.9);
      spawnTrafficCrash(cx,cz,key(roadB.c,roadB.r),reason,car,nearby||null);
      continue;
     }
    }
   }
  }else{
   car._signalWait=false;
   car.waitTime=Math.max(0,car.waitTime-dt*1.8);
   const wy=disasterWaterLevelAt(cx,cz);
   const floodScale=wy>.1?.25:((bA?.waterDepth||0)>.18||(bB?.waterDepth||0)>.18)?.62:1;
   const wearScale=bA?.status==='damaged'||bB?.status==='damaged'?.55:1;
   const roundaboutBoost=bB?.id==='roundabout'?1.15:1;
   const hwyBoost=pA.hwy||pB.hwy?1.45:1;
   const targetSpd=car.speed*floodScale*wearScale*roundaboutBoost*hwyBoost;
   car.curSpeed=(car.curSpeed??targetSpd)+(targetSpd-(car.curSpeed??targetSpd))*Math.min(1,dt*4.8);
  }
  if(car.curSpeed>.02){
   car.prog+=(car.curSpeed*dt)/segLen;
   while(car.prog>=1){
    const leftover=(car.prog-1)*segLen;
    car.ptIdx++;
    if(car.ptIdx>=car.pts.length-1){
     if(car.exiting){
      trafficGroup.remove(car.mesh);cityCars.splice(i,1);break;
     }
     const wantExit=cityCars.length>desired||Math.random()<.42;
     const lastRoadKey=car.path[car.path.length-1];
     const nextTrip=wantExit?pickCityCarTrip(lastRoadKey,'exit'):pickCityCarTrip(lastRoadKey,'city');
     const nextPts=nextTrip?buildCarWaypoints(nextTrip.path,nextTrip.enterHwy,nextTrip.exitHwy):null;
     if(nextPts){
      car.path=nextTrip.path;car.pts=nextPts;car.ptIdx=0;car.prog=0;car.exiting=Boolean(nextTrip.exitHwy);
     }else{
      trafficGroup.remove(car.mesh);cityCars.splice(i,1);
     }
     break;
    }
    const nA=car.pts[car.ptIdx],nB=car.pts[car.ptIdx+1];
    const nLen=Math.hypot(nB.x-nA.x,nB.z-nA.z)||.5;
    car.prog=Math.min(.95,leftover/nLen);
   }
   if(!cityCars[i])continue;
  }

  const fA=car.pts[car.ptIdx],fB=car.pts[car.ptIdx+1];
  const fDx=fB?fB.x-fA.x:ux,fDz=fB?fB.z-fA.z:uz,fLen=Math.hypot(fDx,fDz)||1;
  const fUx=fDx/fLen,fUz=fDz/fLen;
  const fx=fA.x+fDx*car.prog,fz=fA.z+fDz*car.prog;
  car.x=fx;car.z=fz;
  const targetYaw=Math.atan2(-fUz,fUx);
  car.angle=lerpAngle(car.angle??targetYaw,targetYaw,Math.min(1,dt*10.5));
  const onHwy=Boolean(fA?.hwy||fB?.hwy);
  const gy=(onHwy?.032:terrainHeight(fx,fz))+.035;
  car.mesh.position.set(fx,gy,fz);
  car.mesh.rotation.y=car.angle;

  if(!onHwy&&fA?.key){
   const curKey=(car.prog>.5&&fB?.key)?fB.key:fA.key;
   let info=roadTraffic.get(curKey);
   if(!info){info={cars:0,waiting:0,waitSum:0,ratio:0};roadTraffic.set(curKey,info)}
   info.cars++;
   if(car.waiting){info.waiting++;info.waitSum+=car.waitTime}
  }
 }
  if(trafficCrashes.length&&crashGroup){
   for(const cr of trafficCrashes){
    if(cr.marker?.userData?.beacon){
     cr.marker.userData.beacon.position.y=.72+Math.sin(tSec*5)*.08;
     cr.marker.userData.beacon.rotation.y=tSec*3;
    }
    if(cr.marker?.userData?.ring){
     const pulse=1+Math.sin(tSec*7)*.15;
     cr.marker.userData.ring.scale.setScalar(pulse);
    }
   }
  }
  if(now-lastTrafficOverlaySync>=350){
   const dtSync=lastTrafficOverlaySync?Math.min(1,(now-lastTrafficOverlaySync)/1000):.35;
   lastTrafficOverlaySync=now;
   syncTrafficStatsAndOverlays(now,dtSync);
  }
}
function updateHighwayTraffic(now){
 if(!lastTrafficFrame){lastTrafficFrame=now;return}
 const dt=Math.min(.1,Math.max(0,(now-lastTrafficFrame)/1000));
 lastTrafficFrame=now;
 if(highwayVehicles.length){
  let cityVal=0;
  for(const b of state.buildings.values())cityVal+=getBuildingCityValue(b);
  const activeCount=Math.min(highwayVehicles.length,Math.max(2,2+Math.floor(state.population/30)+Math.floor(cityVal/320)));
  const minHwy=HIGHWAY_LEFT_X+2,maxHwy=HIGHWAY_RIGHT_X-1.4,t=now*.001;
  for(let idx=0;idx<highwayVehicles.length;idx++){
   const v=highwayVehicles[idx];
   v.mesh.visible=idx<activeCount;
   const vx=v.mesh.position.x,vz=v.mesh.position.z;
   let yieldStop=false;
   for(const c of cityCars){
    const dx=c.x-vx,dz=Math.abs(c.z-vz);
    if(dz<.55&&dx*v.dir>0&&dx*v.dir<1.25){yieldStop=true;break}
   }
   for(const cr of trafficCrashes){
    if(Math.abs(cr.z-vz)<.65&&(cr.x-vx)*v.dir>0&&(cr.x-vx)*v.dir<1.35){yieldStop=true;break}
   }
   const wy=disasterWaterLevelAt(vx,vz);
   const submerged=wy>.12;
   const speedScale=yieldStop?0:submerged?Math.max(.18,1-(wy-.12)*.75):1;
   v.mesh.position.x+=v.dir*v.speed*speedScale*dt;
   if(submerged){
    v.mesh.position.y=Math.max(.032,wy-.08+Math.sin(t*7+v.mesh.position.x)*.03);
    v.mesh.rotation.z=Math.sin(t*6+v.mesh.position.x)*.14;
    v.mesh.rotation.x=Math.cos(t*5+v.mesh.position.x)*.08;
   }else{
    v.mesh.position.y=.032;
    v.mesh.rotation.z=0;
    v.mesh.rotation.x=0;
   }
   if(v.dir>0&&v.mesh.position.x>maxHwy)v.mesh.position.x=minHwy;
   if(v.dir<0&&v.mesh.position.x<minHwy)v.mesh.position.x=maxHwy;
  }
 }
 updateCityTraffic(dt,now);
}
function makePersonMesh(variantIndex=0){
 const g=new THREE.Group();
 const shirts=['#f0a830','#3d63b8','#2f9468','#d94f4f','#f2f2ec','#c75ca8'];
 const skins=['#d69b70','#c4875d','#e3af86'];
 const shirtMat=mat(shirts[variantIndex%shirts.length],.65);
 const skinMat=mat(skins[variantIndex%skins.length],.7);
 const foot=new THREE.Mesh(new THREE.CylinderGeometry(.032,.036,.045,8),M.dark);
 foot.position.y=.022;
 foot.castShadow=true;
 g.add(foot);
 const torso=new THREE.Mesh(new THREE.CylinderGeometry(.048,.056,.125,10),shirtMat);
 torso.position.y=.105;
 torso.castShadow=true;
 g.add(torso);
 const head=new THREE.Mesh(new THREE.SphereGeometry(.068,12,10),skinMat);
 head.position.y=.215;
 head.castShadow=true;
 g.add(head);
 const style=variantIndex%4;
 if(style===0){
  const hair=new THREE.Mesh(new THREE.SphereGeometry(.073,10,8,0,Math.PI*2,0,Math.PI*.56),mat('#7a5433',.8));
  hair.position.set(0,.222,-.004);
  hair.castShadow=true;
  g.add(hair);
 }else if(style===1){
  const hair=new THREE.Mesh(new THREE.SphereGeometry(.074,10,8,0,Math.PI*2,0,Math.PI*.56),mat('#f2cf52',.75));
  hair.position.set(0,.222,-.004);
  hair.castShadow=true;
  g.add(hair);
 }else if(style===2){
  const hairMat=mat('#26262b',.75);
  const hair=new THREE.Mesh(new THREE.SphereGeometry(.073,10,8,0,Math.PI*2,0,Math.PI*.58),hairMat);
  hair.position.set(0,.222,-.005);
  hair.castShadow=true;
  g.add(hair);
  const bun=new THREE.Mesh(new THREE.SphereGeometry(.034,8,8),hairMat);
  bun.position.set(0,.265,-.055);
  bun.castShadow=true;
  g.add(bun);
 }else{
  const capMat=mat('#e54848',.6);
  const dome=new THREE.Mesh(new THREE.SphereGeometry(.074,10,8,0,Math.PI*2,0,Math.PI*.52),capMat);
  dome.position.set(0,.222,0);
  dome.castShadow=true;
  g.add(dome);
  const visor=new THREE.Mesh(new THREE.BoxGeometry(.082,.015,.065),capMat);
  visor.position.set(0,.232,.062);
  g.add(visor);
 }
 g.scale.setScalar(1.08);
 return g;
}
function pickCityWalkPoint(){
 const candidates=[];
 const connectedRoads=getConnectedRoads();
 for(const k of connectedRoads){
  const b=state.buildings.get(k);
  if(b)candidates.push(worldPos(b.c,b.r));
 }
 for(const b of state.buildings.values()){
  if(b.status!=='operational')continue;
  if(b.id==='home'||b.id==='hotel'||b.id==='market'||b.id==='park'||b.id==='school'||b.id==='hospital'||b.id.startsWith('model:')){
   if(isTileHighwayConnected(b.c,b.r,connectedRoads))candidates.push(worldPos(b.c,b.r));
  }
 }
 if(!candidates.length)return{x:(Math.random()-.5)*14,z:ROAD_Z-(Math.random()>.5?.34:-.34)};
 const base=candidates[Math.floor(Math.random()*candidates.length)];
 return{x:base.x+(Math.random()-.5)*.42,z:base.z+(Math.random()-.5)*.42};
}
function spawnWaterSplash(x,y,z){
 if(!effectsGroup||!activeDisaster)return;
 const ring=new THREE.Mesh(new THREE.RingGeometry(.06,.16,12),new THREE.MeshBasicMaterial({color:'#e8f8ff',transparent:true,opacity:.85,side:THREE.DoubleSide,depthWrite:false}));
 ring.rotation.x=-Math.PI/2;
 ring.position.set(x,y,z);
 effectsGroup.add(ring);
 activeDisaster.splashes.push({mesh:ring,age:0,life:.55});
}
function syncPeopleVisuals(){
 if(!peopleGroup)return;
 if(activeDisaster&&!activeDisaster.completed)return;
 let cityVal=0;
 for(const b of state.buildings.values())cityVal+=getBuildingCityValue(b);
 const target=state.population<=0?(cityVal>0?2:1):Math.min(54,Math.max(2,Math.round(state.population/6)+Math.min(6,Math.floor(cityVal/350))));
 while(cityPeople.length>target){
  const p=cityPeople.pop();
  peopleGroup.remove(p.mesh);
 }
 while(cityPeople.length<target){
  const idx=Math.floor(Math.random()*12);
  const mesh=makePersonMesh(idx);
  const start=state.population<=0||Math.random()<.55?{x:(Math.random()-.5)*14,z:ROAD_FRONT_EDGE+.16}:pickCityWalkPoint();
  mesh.position.set(start.x,.032,start.z);
  peopleGroup.add(mesh);
  cityPeople.push({mesh,target:pickCityWalkPoint(),speed:.75+Math.random()*.55,phase:Math.random()*Math.PI*2,mode:'walk',timer:0,vx:0,vz:0,markedCasualty:false});
 }
}
function nearestOperationalShelter(x,z,shelters){
 let best=null,bestDist=Infinity;
 for(const s of shelters){
  if(!s||s.status!=='operational')continue;
  const wp=worldPos(s.c,s.r);
  const d=Math.hypot(wp.x-x,wp.z-z);
  if(d<bestDist){bestDist=d;best=s}
 }
 return best;
}
function pickHomeOrHotelOrigin(){
 const homes=[];
 for(const b of state.buildings.values()){
  if(b.status==='operational'&&(b.id==='home'||b.id==='hotel'))homes.push(b);
 }
 if(!homes.length)return pickCityWalkPoint();
 const h=homes[Math.floor(Math.random()*homes.length)];
 const wp=worldPos(h.c,h.r);
 return{x:wp.x+(Math.random()-.5)*.45,z:wp.z+(Math.random()-.5)*.45};
}
function updateCityPeople(now){
 if(!lastPeopleFrame){lastPeopleFrame=now;return}
 const dt=Math.min(.08,Math.max(0,(now-lastPeopleFrame)/1000));
 lastPeopleFrame=now;
 if(!peopleGroup||!cityPeople.length)return;
 const t=now*.001;
 for(let i=cityPeople.length-1;i>=0;i--){
  const p=cityPeople[i];
  if(p.mode==='sheltered'){p.mesh.visible=false;continue}
  const groundY=Math.max(.032,terrainHeight(p.mesh.position.x,p.mesh.position.z)+.02);
  if(p.mode==='drowned'||p.mode==='fallen'){
   p.timer+=dt;
   const fade=Math.max(.01,1.08*(1-p.timer/1.4));
   p.mesh.scale.setScalar(fade);
   if(p.timer>=1.4){peopleGroup.remove(p.mesh);cityPeople.splice(i,1)}
   continue;
  }
  if(p.mode==='drowning'){
   p.timer+=dt;
   const wy=Math.max(groundY+.1,disasterWaterLevelAt(p.mesh.position.x,p.mesh.position.z));
   p.mesh.position.x+=p.vx*dt;
   p.mesh.position.z+=p.vz*dt;
   p.mesh.rotation.x=Math.min(Math.PI*.48,p.mesh.rotation.x+dt*3.4);
   p.mesh.rotation.z=Math.sin(t*14+p.phase)*.42;
   const bob=Math.sin(t*11+p.phase)*.035,sink=Math.max(0,(p.timer-.55)*.14);
   p.mesh.position.y=Math.max(groundY-.08,wy-.04+bob-sink);
   if(p.timer<1.4&&Math.random()<dt*4.5)spawnWaterSplash(p.mesh.position.x,wy+.02,p.mesh.position.z);
   if(p.timer>=1.85){p.mode='drowned';p.timer=0}
   continue;
  }
  if(p.mode==='falling'){
   p.timer+=dt;
   p.mesh.rotation.x=Math.min(Math.PI*.48,p.mesh.rotation.x+dt*5.2);
   p.mesh.position.y=groundY+.02;
   if(p.timer>=1.1){p.mode='fallen';p.timer=0}
   continue;
  }
  const wy=disasterWaterLevelAt(p.mesh.position.x,p.mesh.position.z);
  const depth=wy-groundY;
  if(p.mode!=='evacuate'&&depth>.13&&(p.markedCasualty||depth>.38)){
   p.mode='drowning';
   p.timer=0;
   p.vx=activeDisaster?.type==='tsunami'?-2.9:(Math.random()-.5)*.6;
   p.vz=(Math.random()-.5)*.7;
   spawnWaterSplash(p.mesh.position.x,wy+.02,p.mesh.position.z);
   continue;
  }
  const dx=p.target.x-p.mesh.position.x,dz=p.target.z-p.mesh.position.z;
  const dist=Math.hypot(dx,dz);
  const evacuating=p.mode==='evacuate';
  const panic=p.mode==='panic'||evacuating;
  if(evacuating&&dist<.36){
   p.mode='sheltered';
   p.mesh.visible=false;
   continue;
  }
  if(dist<.14){
   if(p.mode==='panic'&&activeDisaster?.type==='tsunami')p.target={x:Math.max(-22,p.mesh.position.x-4-Math.random()*5),z:p.mesh.position.z+(Math.random()-.5)*4};
   else if(!evacuating)p.target=pickCityWalkPoint();
  }else{
   const speed=p.speed*(evacuating?2.85:panic?2.05:1)*(depth>.04?.65:1);
   const step=Math.min(dist,speed*dt);
   p.mesh.position.x+=dx/dist*step;
   p.mesh.position.z+=dz/dist*step;
   p.mesh.rotation.y=Math.atan2(dx,dz);
  }
  const freq=evacuating?18:panic?15:9;
  p.mesh.position.y=(depth>.04?Math.max(groundY,wy-.05):groundY)+Math.abs(Math.sin(t*freq+p.phase))*(panic?.042:.028);
  p.mesh.rotation.z=Math.sin(t*freq+p.phase)*(panic?.14:.07);
 }
}
function rebuildTerrainMesh(){
 if(!terrainGeometry)return;
 const positions=terrainGeometry.attributes.position;
 let colorAttr=terrainGeometry.attributes.color;
 const color=new THREE.Color();
 const colors=colorAttr?null:[];
 for(let i=0;i<positions.count;i++){
  const x=positions.getX(i),z=positions.getZ(i),h=terrainHeight(x,z);
  positions.setY(i,h);
  color.set(terrainColorAt(x,z,h));
  if(colorAttr)colorAttr.setXYZ(i,color.r,color.g,color.b);
  else colors.push(color.r,color.g,color.b);
 }
 if(!colorAttr){
  terrainGeometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 }else{
  colorAttr.needsUpdate=true;
 }
 positions.needsUpdate=true;
 terrainGeometry.computeVertexNormals();
 terrainGeometry.attributes.normal.needsUpdate=true;
}
function drawChunkBorder(cx,cz){
 const chunkId=`${cx},${cz}`;
 const existing=chunkBorders.get(chunkId);
 if(existing){groundGroup.remove(existing);chunkBorders.delete(chunkId)}
 if(!state.unlocked.has(chunkId)||cz>0)return;
 const minX=(cx*CHUNK_SIZE-HALF-.5)*TILE,maxX=((cx+1)*CHUNK_SIZE-HALF-.5)*TILE;
 const minZ=(cz*CHUNK_SIZE-HALF-.5)*TILE,maxZ=((cz+1)*CHUNK_SIZE-HALF-.5)*TILE;
 const pts=[];
 const steps=12;
 for(let i=0;i<steps;i++){const x=minX+(maxX-minX)*(i/steps);pts.push(new THREE.Vector3(x,terrainHeight(x,minZ)+.045,minZ))}
 for(let i=0;i<steps;i++){const z=minZ+(maxZ-minZ)*(i/steps);pts.push(new THREE.Vector3(maxX,terrainHeight(maxX,z)+.045,z))}
 for(let i=0;i<steps;i++){const x=maxX-(maxX-minX)*(i/steps);pts.push(new THREE.Vector3(x,terrainHeight(x,maxZ)+.045,maxZ))}
 for(let i=0;i<steps;i++){const z=maxZ-(maxZ-minZ)*(i/steps);pts.push(new THREE.Vector3(minX,terrainHeight(minX,z)+.045,z))}
 const line=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:'#e8e0b8',transparent:true,opacity:.5}));
 groundGroup.add(line);
 chunkBorders.set(chunkId,line);
}
function refreshChunkBorders(){
 for(let cz=-CHUNK_VIEW_RADIUS;cz<=0;cz++)for(let cx=-CHUNK_VIEW_RADIUS;cx<=CHUNK_VIEW_RADIUS;cx++){
  const id=`${cx},${cz}`;
  if(state.unlocked.has(id))drawChunkBorder(cx,cz);
 }
}
function scatterTileRocks(c,r){
 const k=key(c,r);
 if(rockByTile.has(k)||isTileLeveled(c,r))return;
 const p=worldPos(c,r);
 if(p.x>shoreX(p.z)-1.4)return;
 if(Math.abs(p.z-ROAD_Z)<=ROAD_WIDTH*.5+.7)return;
 let seed=(c*73856093^r*19349663)>>>0;
 const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
 if(random()>.46)return;
 const group=new THREE.Group();
 const stoneMats=['#7c7d76','#8f8470','#6d716b'].map(col=>mat(col,.95));
 const brickMats=['#9b725b','#8a6653','#a68368'].map(col=>mat(col,.94));
 const cobbleMat=mat('#6d7068',.96);
 const roll=random(),baseY=terrainHeight(p.x,p.z);
 if(roll<.34){
  // Low crumbled old-city wall & weathered rubble stones
  const wLen=.46+random()*.32,wH=.14+random()*.16,rot=(Math.floor(random()*4)*Math.PI)/2+(random()-.5)*.22;
  const wall=new THREE.Mesh(new THREE.BoxGeometry(wLen,wH,.11),brickMats[Math.floor(random()*brickMats.length)]);
  wall.position.set(p.x,baseY+wH*.5-.02,p.z);
  wall.rotation.y=rot;
  wall.castShadow=true;wall.receiveShadow=true;
  group.add(wall);
  if(random()<.65){
   const wing=new THREE.Mesh(new THREE.BoxGeometry(.11,wH*.7,.3+random()*.18),stoneMats[Math.floor(random()*stoneMats.length)]);
   wing.position.set(p.x+Math.cos(rot)*wLen*.42,baseY+wH*.35-.02,p.z-Math.sin(rot)*wLen*.42);
   wing.rotation.y=rot;
   wing.castShadow=true;wing.receiveShadow=true;
   group.add(wing);
  }
 }else if(roll<.66){
  // Sunken cracked cobble courtyard slab + low broken stone curb
  const slab=new THREE.Mesh(new THREE.BoxGeometry(.58+random()*.24,.045,.52+random()*.22),cobbleMat);
  slab.position.set(p.x,baseY+.015,p.z);
  slab.rotation.y=(random()-.5)*.35;
  slab.receiveShadow=true;
  group.add(slab);
  if(random()<.55){
   const post=new THREE.Mesh(new THREE.CylinderGeometry(.06,.075,.22+random()*.16,6),stoneMats[0]);
   post.position.set(p.x+(random()-.5)*.28,baseY+.12,p.z+(random()-.5)*.28);
   post.castShadow=true;
   group.add(post);
  }
 }else{
  // Old stone column stump + mossy overgrowth shrub
  const col=new THREE.Mesh(new THREE.BoxGeometry(.16,.24+random()*.18,.16),brickMats[Math.floor(random()*brickMats.length)]);
  col.position.set(p.x,baseY+.12,p.z);
  col.rotation.set((random()-.5)*.14,random()*Math.PI,(random()-.5)*.14);
  col.castShadow=true;col.receiveShadow=true;
  group.add(col);
  const rubble=new THREE.Mesh(new THREE.IcosahedronGeometry(.14,0),stoneMats[1]);
  rubble.scale.set(1.2,.45,.9);
  rubble.position.set(p.x+.16,baseY+.04,p.z+.12);
  rubble.castShadow=true;
  group.add(rubble);
 }
 if(random()<.45){
  const bx=p.x+(random()-.5)*(TILE*.55),bz=p.z+(random()-.5)*(TILE*.55),by=terrainHeight(bx,bz);
  const shrub=new THREE.Mesh(new THREE.IcosahedronGeometry(.12+random()*.08,0),random()>.45?M.green:M.grass);
  shrub.position.set(bx,by+.08,bz);shrub.scale.set(1.2,.75,1.1);shrub.castShadow=true;group.add(shrub);
 }
 groundGroup.add(group);
 rockByTile.set(k,group);
}
function clearTileRocks(c,r){
 const k=key(c,r),group=rockByTile.get(k);
 if(group){groundGroup.remove(group);rockByTile.delete(k)}
}
const vaporCoinFX=[];
let vaporCoinGeos=null;
function getVaporCoinGeos(){
 if(vaporCoinGeos)return vaporCoinGeos;
 const coinDisc=new THREE.CylinderGeometry(.3,.3,.075,18);
 coinDisc.rotateX(Math.PI/2);
 const coinRim=new THREE.TorusGeometry(.3,.042,8,20);
 const wisp=new THREE.SphereGeometry(.082,7,6);
 vaporCoinGeos={coinDisc,coinRim,wisp};
 return vaporCoinGeos;
}
function chunkWorldCenter(chunkId){
 const [cx,cz]=String(chunkId).split(',').map(Number);
 const tc=cx*CHUNK_SIZE+(CHUNK_SIZE-1)*.5,tr=cz*CHUNK_SIZE+(CHUNK_SIZE-1)*.5;
 const p=worldPos(tc,tr);
 return{x:p.x,y:terrainHeight(p.x,p.z),z:p.z};
}
function flashInsufficientFunds(neededCost,itemLabel=''){
 playSfx('error');
 const moneyEl=$('#money'),moneyBox=moneyEl?.parentElement;
 [moneyEl,moneyBox].forEach(el=>{
  if(!el)return;
  el.classList.remove('money-flash-bad');
  void el.offsetWidth;
  el.classList.add('money-flash-bad');
  clearTimeout(el._badFlashTimer);
  el._badFlashTimer=setTimeout(()=>el.classList.remove('money-flash-bad'),620);
 });
 const needTxt=neededCost?` · need ₹${Number(neededCost).toLocaleString('en-IN')}`:'';
 const msg=itemLabel?`Not enough funds for ${itemLabel}${needTxt}`:`Not enough funds${needTxt}`;
 toast(msg,2800,true);
}
function spawnHudSpendCallout(amount){
 const moneyEl=$('#money');
 if(!moneyEl||amount<=0)return;
 const rect=moneyEl.getBoundingClientRect();
 if(!rect.width)return;
 const tag=document.createElement('div');
 tag.className='hud-spend-callout';
 tag.textContent=`-₹${Math.round(amount).toLocaleString('en-IN')}`;
 tag.style.left=`${Math.round(rect.left+rect.width*.5)}px`;
 tag.style.top=`${Math.round(rect.bottom+4)}px`;
 document.body.append(tag);
 setTimeout(()=>tag.remove(),780);
}
function spawnWorldSpendCallout(amount,wx,wy,wz){
 const worldEl=$('#world');
 if(!worldEl||!camera||amount<=0)return;
 const v=new THREE.Vector3(wx,wy,wz).project(camera);
 if(v.z<-1||v.z>1)return;
 const px=(v.x*.5+.5)*worldEl.clientWidth,py=(-v.y*.5+.5)*worldEl.clientHeight;
 if(px<0||py<0||px>worldEl.clientWidth||py>worldEl.clientHeight)return;
 const tag=document.createElement('div');
 tag.className='spend-callout';
 tag.textContent=`-₹${Math.round(amount).toLocaleString('en-IN')}`;
 tag.style.left=`${Math.round(px)}px`;
 tag.style.top=`${Math.round(py)}px`;
 worldEl.append(tag);
 setTimeout(()=>tag.remove(),780);
}
function spawnVaporCoins3D(amount,wx,wy,wz){
 if(!vaporCoinGroup||amount<=0)return;
 const geos=getVaporCoinGeos();
 const root=new THREE.Group();
 root.position.set(wx,wy+.85,wz);
 vaporCoinGroup.add(root);
 const coinCount=amount>=4000?4:amount>=1000?3:amount>=300?2:1;
 const coins=[];
 const wisps=[];
 const disposables=[];
 for(let i=0;i<coinCount;i++){
  const token=new THREE.Group();
  const angle=(i/coinCount)*Math.PI*2;
  const spread=coinCount>1?.34:0;
  token.position.set(Math.cos(angle)*spread,i*.18,Math.sin(angle)*spread);
  const discMat=new THREE.MeshStandardMaterial({color:'#ffd24d',emissive:'#f59e0b',emissiveIntensity:1.1,roughness:.25,metalness:.65,transparent:true,opacity:1});
  const rimMat=new THREE.MeshBasicMaterial({color:i%2===0?'#22d3ee':'#fde047',transparent:true,opacity:.95});
  disposables.push(discMat,rimMat);
  token.add(new THREE.Mesh(geos.coinDisc,discMat),new THREE.Mesh(geos.coinRim,rimMat));
  token.rotation.y=i*1.1;
  root.add(token);
  coins.push({token,discMat,rimMat,baseX:token.position.x,baseY:token.position.y,baseZ:token.position.z,spinDir:i%2===0?1:-1,phase:i*.8});
 }
 const wispCount=6+coinCount*2;
 for(let i=0;i<wispCount;i++){
  const isCyan=i%2===0;
  const wMat=new THREE.MeshBasicMaterial({color:isCyan?'#22d3ee':'#ffe066',transparent:true,opacity:.92,depthWrite:false});
  disposables.push(wMat);
  const mesh=new THREE.Mesh(geos.wisp,wMat);
  const theta=(i/wispCount)*Math.PI*2+Math.random()*.4;
  const speed=.65+Math.random()*.75;
  root.add(mesh);
  wisps.push({mesh,mat:wMat,vx:Math.cos(theta)*speed,vy:.9+Math.random()*1.1,vz:Math.sin(theta)*speed,swirl:(i%2===0?1:-1)*2.4});
 }
 vaporCoinFX.push({root,coins,wisps,disposables,start:performance.now(),last:performance.now(),duration:720});
}
function updateVaporCoins(now){
 if(!vaporCoinFX.length)return;
 for(let i=vaporCoinFX.length-1;i>=0;i--){
  const fx=vaporCoinFX[i];
  const dt=Math.min(.05,(now-fx.last)*.001);
  fx.last=now;
  const p=Math.min(1,(now-fx.start)/fx.duration);
  for(const c of fx.coins){
   c.token.rotation.y+=dt*(16+p*12)*c.spinDir;
   const swell=p<.32?1+p*1.15:Math.max(.18,1.37-(p-.32)*1.75);
   c.token.scale.setScalar(swell);
   c.token.position.set(c.baseX*(1+p*.4),c.baseY+p*1.15+Math.sin(p*10+c.phase)*.05,c.baseZ*(1+p*.4));
   const alpha=p<.22?1:Math.max(0,1-(p-.22)/.78);
   c.discMat.opacity=alpha;
   c.rimMat.opacity=alpha*.95;
  }
  for(const w of fx.wisps){
   const wp=Math.max(0,(p-.08)/.92);
   w.mesh.position.set(w.vx*wp+Math.sin(wp*6)*0.12*w.swirl,w.vy*wp+.22,w.vz*wp+Math.cos(wp*6)*0.12*w.swirl);
   const s=Math.max(.08,(1-wp)*1.15);
   w.mesh.scale.setScalar(s);
   w.mat.opacity=Math.max(0,(1-wp)*.92);
  }
  if(p>=1){
   vaporCoinGroup?.remove(fx.root);
   for(const mat of fx.disposables)mat.dispose();
   vaporCoinFX.splice(i,1);
  }
 }
}
function spawnSpendFeedback(amount,wx=null,wy=0,wz=null){
 if(!amount||amount<=0)return;
 spawnHudSpendCallout(amount);
 if(wx!==null&&wz!==null){
  spawnWorldSpendCallout(amount,wx,wy+1.35,wz);
  spawnVaporCoins3D(amount,wx,wy,wz);
 }
}
function levelTile(c,r,free=false){
 if(!isFrontTile(c,r)){if(!free)playSfx('error');toast('Land behind the highway cannot be leveled.');return false}
 const chunkId=chunkOf(c,r);
 if(!state.unlocked.has(chunkId)){if(!free)playSfx('error');toast('Purchase this land chunk before leveling it.');return false}
 if(isTileLeveled(c,r))return false;
 if(!free&&state.money<LEVEL_TILE_COST){flashInsufficientFunds(LEVEL_TILE_COST,'terrain leveling');return false}
 if(!free){state.money-=LEVEL_TILE_COST;const lp=worldPos(c,r);spawnSpendFeedback(LEVEL_TILE_COST,lp.x,terrainHeight(lp.x,lp.z),lp.z);playSfx('level')}
 state.leveledTiles.add(key(c,r));
 clearTileRocks(c,r);
 rebuildTerrainMesh();
 refreshChunkBorders();
 updateUI();
 return true;
}
function levelChunk(chunkId){
 const [cx,cz]=chunkId.split(',').map(Number);
 if(!isFrontChunkCoords(cx,cz)||!state.unlocked.has(chunkId)){playSfx('error');return false}
 const uneven=countUnevenInChunk(cx,cz);
 if(uneven<=0){toast('This chunk is already completely level.');return false}
 const cost=chunkLevelCost(cx,cz);
 if(state.money<cost){flashInsufficientFunds(cost,'chunk leveling');return false}
 state.money-=cost;
 const ctr=chunkWorldCenter(chunkId);spawnSpendFeedback(cost,ctr.x,ctr.y,ctr.z);
 const {cMin,cMax,rMin,rMax}=chunkTileBounds(cx,cz);
 for(let r=rMin;r<=rMax;r++)for(let c=cMin;c<=cMax;c++){
  state.leveledTiles.add(key(c,r));
  clearTileRocks(c,r);
 }
 rebuildTerrainMesh();
 refreshChunkBorders();
 updateUI();
 playSfx('levelChunk');
 toast(`Chunk ${cx},${cz} leveled (${uneven} tiles) · −₹${cost.toLocaleString('en-IN')}`);
 return true;
}
let oceanMesh=null,oceanBaseY=null,oceanFoam=null;
function createOcean(){
 if(!waterGroup)return;
 waterGroup.clear();
 const seaGeo=new THREE.PlaneGeometry(130,140,44,48);
 seaGeo.rotateX(-Math.PI/2);
 const seaMat=new THREE.MeshStandardMaterial({color:'#1d6e91',roughness:.15,metalness:.22,transparent:true,opacity:.88,flatShading:true});
 oceanMesh=new THREE.Mesh(seaGeo,seaMat);
 oceanMesh.position.set(110,-.04,-14);
 oceanMesh.receiveShadow=true;
 waterGroup.add(oceanMesh);
 const pos=seaGeo.attributes.position;
 oceanBaseY=new Float32Array(pos.count);
 for(let i=0;i<pos.count;i++){
  const wx=110+pos.getX(i),wz=-14+pos.getZ(i);
  const edge=Math.max(0,Math.min(1,(wx-(shoreX(wz)-1.2))/4));
  oceanBaseY[i]=-.02+edge*.02;
 }
 const foamGeo=new THREE.PlaneGeometry(2.6,136,6,64);
 foamGeo.rotateX(-Math.PI/2);
 const fPos=foamGeo.attributes.position;
 for(let i=0;i<fPos.count;i++){
  const z=fPos.getZ(i)-14;
  fPos.setX(i,fPos.getX(i)+shoreX(z)+.3);
 }
 foamGeo.computeVertexNormals();
 oceanFoam=new THREE.Mesh(foamGeo,new THREE.MeshBasicMaterial({color:'#e5f8ff',transparent:true,opacity:.48,depthWrite:false}));
 oceanFoam.position.set(0,.025,-14);
 waterGroup.add(oceanFoam);
}
function updateOceanWaves(now){
 if(!oceanMesh||!oceanMesh.geometry)return;
 const t=now*.001;
 const isTsunami=activeDisaster&&!activeDisaster.completed&&activeDisaster.type==='tsunami';
 const stormBoost=isTsunami?2.8:(typeof rainSim!=='undefined'&&rainSim?1+rainSim.intensity*.9:1);
 const pos=oceanMesh.geometry.attributes.position;
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),z=pos.getZ(i);
  const swell=Math.sin(x*.26+t*1.9)*.065+Math.cos(z*.22-t*1.4)*.05;
  pos.setY(i,(oceanBaseY?oceanBaseY[i]:0)+swell*stormBoost);
 }
 pos.needsUpdate=true;
 if(oceanFoam){
  oceanFoam.position.x=Math.sin(t*1.7)*.36;
  oceanFoam.material.opacity=.34+Math.abs(Math.sin(t*1.7))*.24;
 }
}
function createWorld(){
 groundGroup=new THREE.Group();buildingGroup=new THREE.Group();waterGroup=new THREE.Group();peopleGroup=new THREE.Group();effectsGroup=new THREE.Group();vaporCoinGroup=new THREE.Group();trafficOverlayGroup=new THREE.Group();crashGroup=new THREE.Group();waterPuddleGroup=new THREE.Group();utilityOverlayGroup=new THREE.Group();weatherGroup=new THREE.Group();scene.add(groundGroup,waterGroup,waterPuddleGroup,buildingGroup,peopleGroup,effectsGroup,vaporCoinGroup,trafficOverlayGroup,crashGroup,utilityOverlayGroup,weatherGroup);
 rockGroups.clear();rockByTile.clear();chunkBorders.clear();lockOverlays.clear();cityPeople.length=0;cityCars.length=0;trafficCrashes.length=0;roadTraffic.clear();vaporCoinFX.length=0;activeDisaster=null;rainSim=null;lastCrashAt=performance.now();
 const terrainSize=116;
 terrainGeometry=new THREE.PlaneGeometry(terrainSize,terrainSize,192,192);
 terrainGeometry.rotateX(-Math.PI/2);
 rebuildTerrainMesh();
 terrainMesh=new THREE.Mesh(terrainGeometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.96,flatShading:true}));terrainMesh.receiveShadow=true;terrainMesh.name='barren-terrain';groundGroup.add(terrainMesh);
 createOcean();

 createMainHighway();

 for(let cz=-CHUNK_VIEW_RADIUS;cz<=CHUNK_VIEW_RADIUS;cz++)for(let cx=-CHUNK_VIEW_RADIUS;cx<=3;cx++){
  const chunkId=`${cx},${cz}`;
  const {cMin,cMax,rMin,rMax}=chunkTileBounds(cx,cz);
  for(let r=rMin;r<=rMax;r++)for(let c=cMin;c<=cMax;c++)scatterTileRocks(c,r);
  if(cz<=0&&state.unlocked.has(chunkId)){
   drawChunkBorder(cx,cz);
   continue;
  }
  if(cz>0)continue;

  const centerC=cx*CHUNK_SIZE+(CHUNK_SIZE-1)/2;
  const centerR=cz*CHUNK_SIZE+(CHUNK_SIZE-1)/2;
  const center=worldPos(centerC,centerR);
  const chunkWidth=CHUNK_SIZE*TILE-.08;

  const overlay=new THREE.Mesh(new THREE.PlaneGeometry(chunkWidth,chunkWidth),new THREE.MeshStandardMaterial({color:'#6a624f',roughness:.95,metalness:0,transparent:true,opacity:.08,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
  overlay.rotation.x=-Math.PI/2;
  overlay.position.set(center.x,terrainHeight(center.x,center.z)+.015,center.z);
  groundGroup.add(overlay);

  const lock=new THREE.Group();
  lock.position.set(center.x,terrainHeight(center.x,center.z)+1.25,center.z);
  const cyan=new THREE.MeshBasicMaterial({color:'#87eee4',transparent:true,opacity:.92,depthWrite:false,wireframe:true});
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.72,.035,5,24),cyan);ring.rotation.x=Math.PI/2;lock.add(ring);
  const shackle=new THREE.Mesh(new THREE.TorusGeometry(.32,.055,6,18,Math.PI),cyan);shackle.position.y=.38;shackle.rotation.z=Math.PI;lock.add(shackle);
  const body=new THREE.Mesh(new THREE.BoxGeometry(.58,.42,.12),cyan);body.position.y=.03;lock.add(body);
  const beam=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,2.2,6),new THREE.MeshBasicMaterial({color:'#75ddd4',transparent:true,opacity:.22,depthWrite:false}));beam.position.y=.95;lock.add(beam);
  groundGroup.add(lock);
  lockOverlays.set(chunkId,{overlay,group:lock});
 }
}
function roadVariantForPart(partName){
 return Object.entries(roadTypes).find(([,v])=>v.part===partName)?.[0]||'straight';
}
function refreshRoadTile(c,r){
 const b=state.buildings.get(key(c,r));
 if(!b||!isRoadBuilding(b))return;
 if(b.id==='road'&&b.variant==='auto'){
  const resolved=resolveAutoRoad(c,r);
  if(b.resolvedPart!==resolved.part||Math.abs(b.mesh.rotation.y-resolved.rot)>=0.01){
   b.resolvedPart=resolved.part;
   b.mesh.clear();
   b.mesh.rotation.y=resolved.rot;
   addRoadPart(b.mesh,resolved.part,()=>{if(b.hasSignal)attachSignalToRoad(b,b.signalMode,true,b.signalCost);if(b.hasLightDecor)attachLightDecorToRoad(b,b.lightDecorId,b.lightDecorRot,true,b.lightDecorCost)});
   if(b.hasSignal)attachSignalToRoad(b,b.signalMode,true,b.signalCost);
   if(b.hasLightDecor)attachLightDecorToRoad(b,b.lightDecorId,b.lightDecorRot,true,b.lightDecorCost);
  }
 }
 if(b.r===CHUNK_SIZE-1)addHighwayJoinApron(b.mesh);
 else{const ap=b.mesh.getObjectByName('highway-apron');if(ap)ap.parent.remove(ap)}
}
function refreshAdjacentRoads(c,r){
 for(const [dc,dr] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]])refreshRoadTile(c+dc,r+dr);
}
function refreshConnectedTile(c,r){
 const b=state.buildings.get(key(c,r));
 if(!b||b.status!=='operational'||!isConnectableId(b.id))return;
 rebuildBuildingMesh(b);
}
function refreshAdjacentConnected(c,r){
 for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]])refreshConnectedTile(c+dc,r+dr);
}
function tintGhost(root,valid){
 root.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;o.material=o.material?.clone?.()||o.material;if(o.material){o.material.transparent=true;o.material.opacity=valid?.62:.28;o.material.depthWrite=false;if(o.material.color)o.material.color.set(valid?'#c7f36b':'#ff6d78')}}});
}
function buildingDisplayName(id,variant){
 if(id==='home')return (houseTypes[variant||'small']||houseTypes.small).name;
 if(id==='road')return (roadTypes[variant||'auto']||roadTypes.auto).name;
 return (allTools[id]||{name:id.toUpperCase()}).name;
}
function buildingBaseCost(id,variant){
 if(id==='home')return (houseTypes[variant||'small']||houseTypes.small).cost;
 if(id==='road')return (roadTypes[variant||'auto']||roadTypes.auto).cost;
 return (allTools[id]||{cost:300}).cost;
}
function selectedCost(id){
 return buildingBaseCost(id,id==='home'?state.homeVariant:id==='road'?state.roadVariant:'small');
}
function selectedLabel(id){
 return buildingDisplayName(id,id==='home'?state.homeVariant:id==='road'?state.roadVariant:'small');
}
function cancelMove(){
 if(state.movingBuilding){
  state.movingBuilding.mesh.visible=true;
  state.movingBuilding=null;
 }
}
function updateModeUI(){
 $('#mode-view')?.classList.toggle('active',state.mode==='view');
 $('#mode-edit')?.classList.toggle('active',state.mode==='edit');
 $('#edit-actions')?.classList.toggle('hidden',state.mode!=='edit');
 $('#action-add')?.classList.toggle('active',state.editAction==='add');
 $('#action-level')?.classList.toggle('active',state.editAction==='level');
 $('#action-move')?.classList.toggle('active',state.editAction==='move');
 $('#action-remove')?.classList.toggle('active',state.editAction==='remove');
 if(state.mode==='view'){
  $('#selected-label').textContent='MODE: VIEW (EXPLORE & INSPECT)';
  $('#selection-hint').textContent='VIEW MODE · WASD / DRAG TO EXPLORE · CLICK A BUILDING TO INSPECT';
  syncLeftSelectedMirror();return;
 }
 if(state.editAction==='level'){
  $('#selected-label').textContent=`EDIT: LEVEL TERRAIN · ₹${LEVEL_TILE_COST}/TILE`;
  $('#selection-hint').textContent=`LEVEL MODE · CLICK UNEVEN OWNED TILES TO FLATTEN (₹${LEVEL_TILE_COST}/TILE) BEFORE BUILDING`;
  syncLeftSelectedMirror();return;
 }
 if(state.editAction==='move'){
  if(state.movingBuilding){
   const name=buildingDisplayName(state.movingBuilding.id,state.movingBuilding.variant).toUpperCase();
   $('#selected-label').textContent=`MOVE: ${name}`;
   $('#selection-hint').textContent=`MOVING ${name} · CLICK LEVELED TILE · R: ROTATE · ESC: CANCEL`;
  }else{
   $('#selected-label').textContent='EDIT: MOVE STRUCTURE';
   $('#selection-hint').textContent='MOVE MODE · CLICK A PLACED STRUCTURE ON YOUR LAND TO PICK IT UP';
  }
  syncLeftSelectedMirror();return;
 }
 if(state.editAction==='remove'){
  $('#selected-label').textContent='EDIT: REMOVE (100% REFUND)';
  $('#selection-hint').textContent='REMOVE MODE · CLICK ANY PLACED STRUCTURE TO REMOVE & REFUND';
  syncLeftSelectedMirror();return;
 }
 if(state.selected){
  const label=selectedLabel(state.selected).toUpperCase(),cost=selectedCost(state.selected);
  $('#selected-label').textContent=`TOOL: ${label} · ₹${cost.toLocaleString('en-IN')}`;
  $('#selection-hint').textContent=`${label} · CLICK LEVELED TILE${state.selected==='road'&&state.roadVariant==='auto'?'':' · R: ROTATE'} · ESC: CANCEL`;
 }else{
  $('#selected-label').textContent='EDIT: SELECT TOOL OR BUILDING';
  $('#selection-hint').textContent='EDIT MODE · LEVEL UNEVEN GROUND, THEN ADD, MOVE, OR REMOVE';
 }
 syncLeftSelectedMirror();
}
function syncLeftSelectedMirror(){
 const leftEl=$('#left-selected-tool'),sel=$('#selected-label');
 if(leftEl&&sel)leftEl.textContent=sel.textContent;
}
function setGameMode(mode){
 state.mode=mode;
 cancelMove();
 clearPlacementGhost();
 updateModeUI();
 updatePlacementGhost(hoverTile);
}
function setEditAction(action){
 state.mode='edit';
 cancelMove();
 state.editAction=action;
 if(action!=='add'){
  state.selected=null;
  $$('.tool-card').forEach(x=>x.classList.remove('selected'));
 }
 clearPlacementGhost();
 updateModeUI();
 updatePlacementGhost(hoverTile);
}
function beginMoveBuilding(b){
 cancelMove();
 state.mode='edit';
 state.editAction='move';
 state.selected=null;
 $$('.tool-card').forEach(x=>x.classList.remove('selected'));
 state.movingBuilding=b;
 state.buildingRotation=b.mesh.rotation.y||0;
 b.mesh.visible=false;
 clearPlacementGhost();
 updateModeUI();
 updatePlacementGhost(hoverTile);
 playSfx('pickup');
 toast(`Picked up ${buildingDisplayName(b.id,b.variant)} · click destination tile`);
}
function moveBuildingTo(b,c,r){
 const destKey=key(c,r),oldC=b.c,oldR=b.r,oldKey=key(oldC,oldR);
 const chunkId=chunkOf(c,r);
 if(!isFrontTile(c,r)){playSfx('error');toast('Move within land in front of the highway only.');return false}
 if(!state.unlocked.has(chunkId)){playSfx('error');toast('You can only move structures within your owned land.');return false}
 if(!isTileLeveled(c,r)){playSfx('error');toast('Terrain is uneven here — use ⛰ LEVEL to flatten it before moving.');return false}
 const existing=state.buildings.get(destKey);
 if(existing&&existing!==b){playSfx('error');toast('Destination tile is occupied.');return false}
 state.buildings.delete(oldKey);
 b.c=c;b.r=r;b.chunkId=chunkId;b.dist=districtAt(c,r);
 const p=worldPos(c,r);
 b.manualRot=state.buildingRotation;
 b.mesh.position.set(p.x,terrainHeight(p.x,p.z),p.z);
 b.mesh.rotation.y=isConnectableId(b.id)?resolveConnectedYaw(b.id,c,r,b.manualRot):state.buildingRotation;
 b.mesh.visible=true;
 b.mesh.userData={...b.mesh.userData,c,r,chunkId};
 state.buildings.set(destKey,b);
 if(isRoadBuilding(b)){
  b.resolvedPart=null;
  refreshAdjacentRoads(oldC,oldR);
  refreshAdjacentRoads(c,r);
 }
 if(isConnectableId(b.id))refreshConnectedTile(c,r);
 refreshAdjacentConnected(oldC,oldR);
 refreshAdjacentConnected(c,r);
 state.movingBuilding=null;
 clearPlacementGhost();
 updateModeUI();
 updateUI();
 refreshCampaignGoals();
 checkWinLoss();
 playSfx('move');
 toast(`${buildingDisplayName(b.id,b.variant)} moved to (${c+1}, ${r+1})`);
 return true;
}
function placeBuilding(id,c,r,free=false,variant=null,rotation=null,paidCostOverride=null){
 if(id==='model:intel-office'&&free)id='intel';
 const k=key(c,r),tool=allTools[id]||(id.startsWith('model:')?{cost:300}:null),chunkId=chunkOf(c,r);if(!tool)return false;
 if(id==='model:intel-office'&&!free){playSfx('error');toast('Intel AI Hub construction requires the Silicon Architect router.');return false}
 if(!isFrontTile(c,r)){if(!free)playSfx('error');toast('Land behind the highway cannot be built on. Build in front only.');return false}
 const resolvedVariant=variant||(id==='road'?'auto':'small');
 const cost=buildingBaseCost(id,resolvedVariant);
 if(id==='signal'){
  const existing=state.buildings.get(k);
  if(!existing||!isRoadBuilding(existing)||existing.id==='roundabout'){if(!free)playSfx('error');toast('Click an existing road or junction tile to install a Traffic Signal.');return false}
  if(existing.hasSignal){if(!free)playSfx('error');toast('This road already has a Traffic Signal.');return false}
  if(!free&&state.money<cost){flashInsufficientFunds(cost,'Traffic Signal');return false}
  if(!free){state.money-=cost;const sp=worldPos(c,r);spawnSpendFeedback(cost,sp.x,terrainHeight(sp.x,sp.z),sp.z)}
  attachSignalToRoad(existing,'auto',free,cost);
  if(!free)playSfx('place');
  updateUI();refreshCampaignGoals();return true;
 }
 if(isLightDecorId(id)){
  const existing=state.buildings.get(k);
  if(existing&&isRoadBuilding(existing)){
   if(existing.hasLightDecor){if(!free)playSfx('error');toast('This road already has lighting decoration.');return false}
   if(!free&&state.money<cost){flashInsufficientFunds(cost,buildingDisplayName(id,resolvedVariant));return false}
   if(!free){state.money-=cost;const lp=worldPos(c,r);spawnSpendFeedback(cost,lp.x,terrainHeight(lp.x,lp.z),lp.z)}
   attachLightDecorToRoad(existing,id,rotation??state.buildingRotation,free,cost);
   if(!free)playSfx('place');
   updateUI();refreshCampaignGoals();return true;
  }
 }
 if(!state.unlocked.has(chunkId)){if(!free)playSfx('error');toast('This land chunk is locked. Purchase it before building.');return false}
 if(!isTileLeveled(c,r)){if(!free)playSfx('error');toast('Terrain is uneven here — use ⛰ LEVEL to flatten it before building.');return false}
 if(state.buildings.has(k)){if(!free)playSfx('error');toast('This tile is occupied.');return false}
 if(!free&&state.money<cost){flashInsufficientFunds(cost,buildingDisplayName(id,resolvedVariant));return false}
 const p=worldPos(c,r);
 if(!free){state.money-=cost;spawnSpendFeedback(cost,p.x,terrainHeight(p.x,p.z),p.z)}
 let renderVariant=resolvedVariant,rot=rotation??state.buildingRotation,resolvedPart=null;
 if(id==='road'&&resolvedVariant==='auto'){
  const auto=resolveAutoRoad(c,r);
  resolvedPart=auto.part;
  renderVariant=roadVariantForPart(auto.part);
  rot=auto.rot;
 }
 const manualRot=rot;
 if(isConnectableId(id))rot=resolveConnectedYaw(id,c,r,manualRot);
 const mesh=makeBuilding(id,p.x,p.z,renderVariant,null,{c,r,rot:manualRot});mesh.position.y=terrainHeight(p.x,p.z);mesh.rotation.y=rot;mesh.userData={id,c,r,chunkId,variant:resolvedVariant};buildingGroup.add(mesh);
 const paidCost=paidCostOverride!==null?paidCostOverride:(free?0:cost);
 const entry={id,c,r,chunkId,dist:districtAt(c,r),variant:resolvedVariant,renderVariant,resolvedPart,manualRot,paidCost,mesh,status:'operational',wear:0,waterDepth:0,floodDays:0,hasPower:false,hasWater:false,isDrained:false,hasSignal:false,signalMode:'auto',signalCost:0,hasLightDecor:false,lightDecorId:null,lightDecorRot:0,lightDecorCost:0};
 state.buildings.set(k,entry);
 if(id==='intel'){
  state.intelHubAcquired=true;
  state.intelHubBuffs={openvinoCooldownMultiplier:.5,forecastAccuracyBonus:.25,freeEmergencyDrones:1};
  syncAchievementTelemetry({intelHubBuilt:true,statusText:'INTEL HUB ONLINE'});
 }
 if(isRoadBuilding(entry))refreshAdjacentRoads(c,r);
 refreshAdjacentConnected(c,r);
 if(!free){
  playSfx('place',id==='intel'||id==='model:intel-office'?'intel':id==='market'||id==='model:city-market'?'market':'');
  if(id==='road'||id==='roundabout')notifyGameTutorial('place-road');
  else if(id==='home')notifyGameTutorial('place-home');
  else if(id==='power')notifyGameTutorial('place-power');
  else if(id==='water')notifyGameTutorial('place-water');
  else if(id==='drain'||id==='pump')notifyGameTutorial('place-drain');
 }
 updateUI();refreshCampaignGoals();intelBonusTracker.checkSiliconSynergy(state.buildings.values(),state.intelHubAcquired);checkWinLoss();return true
}
function removeBuilding(k,refund=false){
 const b=state.buildings.get(k);if(!b)return null;
 if(b.id==='intel'){toast('The Intel AI Hub is a permanent mission landmark.');return null}
 if(state.movingBuilding===b)state.movingBuilding=null;
 const wasRoad=isRoadBuilding(b);
 const {c,r}=b;
 const refundAmount=refund?((b.paidCost??0)+(b.signalCost||0)+(b.lightDecorCost||0)):0;
 if(refundAmount>0)state.money+=refundAmount;
 buildingGroup.remove(b.mesh);
 state.buildings.delete(k);
 if(wasRoad)refreshAdjacentRoads(c,r);
 refreshAdjacentConnected(c,r);
 if(refund)playSfx('remove');
 updateUI();
 refreshCampaignGoals();
 return {building:b,refundAmount};
}
let hoverTile=null;
function clearPlacementGhost(){if(placementGhost){buildingGroup.remove(placementGhost);placementGhost=null}}
function updatePlacementGhost(t){
 if(state.mode!=='edit'||!t||t.behindRoad||t.isWater){clearPlacementGhost();return}
 if(state.editAction==='level'){
  if(!state.unlocked.has(t.chunkId)){clearPlacementGhost();return}
  const leveled=isTileLeveled(t.c,t.r);
  const valid=!leveled&&state.money>=LEVEL_TILE_COST;
  if(placementGhost&&placementGhost.userData.mode==='level'&&placementGhost.userData.tileKey===key(t.c,t.r)&&placementGhost.userData.valid===valid)return;
  clearPlacementGhost();
  const p=worldPos(t.c,t.r);
  const marker=new THREE.Mesh(new THREE.BoxGeometry(TILE-.04,.09,TILE-.04),new THREE.MeshBasicMaterial({color:leveled?'#9aa8a4':(valid?'#c7f36b':'#ff5b69'),transparent:true,opacity:leveled?.2:.46,depthWrite:false}));
  marker.position.set(p.x,terrainHeight(p.x,p.z)+.05,p.z);
  marker.userData={mode:'level',tileKey:key(t.c,t.r),valid};
  placementGhost=marker;
  buildingGroup.add(placementGhost);
  return;
 }
 if(state.editAction==='remove'){
  const target=state.buildings.get(key(t.c,t.r));
  if(!target){clearPlacementGhost();return}
  if(placementGhost&&placementGhost.userData.mode==='remove'&&placementGhost.userData.tileKey===key(t.c,t.r))return;
  clearPlacementGhost();
  const p=worldPos(t.c,t.r);
  const marker=new THREE.Mesh(new THREE.BoxGeometry(TILE-.04,.16,TILE-.04),new THREE.MeshBasicMaterial({color:'#ff5b69',transparent:true,opacity:.45,depthWrite:false}));
  marker.position.set(p.x,terrainHeight(p.x,p.z)+.08,p.z);
  marker.userData={mode:'remove',tileKey:key(t.c,t.r)};
  placementGhost=marker;
  buildingGroup.add(placementGhost);
  return;
 }
 if(state.editAction==='move'){
  const b=state.movingBuilding;
  if(!b||!state.unlocked.has(t.chunkId)){clearPlacementGhost();return}
  const leveled=isTileLeveled(t.c,t.r);
  const existing=state.buildings.get(key(t.c,t.r));
  const valid=leveled&&(!existing||existing===b);
  if(placementGhost&&placementGhost.userData.mode==='move'&&placementGhost.userData.tileKey===key(t.c,t.r)&&placementGhost.userData.rotation===state.buildingRotation&&placementGhost.userData.valid===valid)return;
  clearPlacementGhost();
  const p=worldPos(t.c,t.r);
  let renderVariant=b.variant||'small',rot=state.buildingRotation;
  if(b.id==='road'&&b.variant==='auto'){
   const auto=resolveAutoRoad(t.c,t.r);
   renderVariant=roadVariantForPart(auto.part);
   rot=auto.rot;
  }
  const ghostRot=isConnectableId(b.id)?resolveConnectedYaw(b.id,t.c,t.r,rot):rot;
  placementGhost=makeBuilding(b.id,p.x,p.z,renderVariant,(clone)=>tintGhost(clone,valid),{c:t.c,r:t.r,rot});
  placementGhost.position.y=terrainHeight(p.x,p.z);
  placementGhost.rotation.y=ghostRot;
  placementGhost.userData={mode:'move',tileKey:key(t.c,t.r),rotation:state.buildingRotation,valid};
  tintGhost(placementGhost,valid);
  buildingGroup.add(placementGhost);
  return;
 }
 if(!state.selected||!state.unlocked.has(t.chunkId)){clearPlacementGhost();return}
 const existingTile=state.buildings.get(key(t.c,t.r));
 const occupied=Boolean(existingTile);
 const leveled=isTileLeveled(t.c,t.r);
 const variant=state.selected==='home'?state.homeVariant:state.selected==='road'?state.roadVariant:'small';
 const cost=selectedCost(state.selected);
 const valid=state.selected==='signal'
  ?Boolean(existingTile&&isRoadBuilding(existingTile)&&existingTile.id!=='roundabout'&&!existingTile.hasSignal&&state.money>=cost)
  :isLightDecorId(state.selected)
   ?Boolean(leveled&&state.money>=cost&&(!occupied||(isRoadBuilding(existingTile)&&!existingTile.hasLightDecor)))
   :(leveled&&!occupied&&state.money>=cost);
 if(placementGhost&&placementGhost.userData.mode==='add'&&placementGhost.userData.tileKey===key(t.c,t.r)&&placementGhost.userData.selected===state.selected&&placementGhost.userData.variant===variant&&placementGhost.userData.rotation===state.buildingRotation&&placementGhost.userData.valid===valid)return;
 clearPlacementGhost();
 const p=worldPos(t.c,t.r);
 let renderVariant=variant,rot=state.buildingRotation;
 if(state.selected==='road'&&variant==='auto'){
  const auto=resolveAutoRoad(t.c,t.r);
  renderVariant=roadVariantForPart(auto.part);
  rot=auto.rot;
 }
 if(isLightDecorId(state.selected)&&existingTile&&isRoadBuilding(existingTile)){
  placementGhost=makeLightDecorGroup(state.selected,true);
  placementGhost.position.set(p.x,terrainHeight(p.x,p.z),p.z);
  placementGhost.rotation.y=rot;
 }else{
  const ghostRot=state.selected==='signal'?0:(isConnectableId(state.selected)?resolveConnectedYaw(state.selected,t.c,t.r,rot):rot);
  placementGhost=makeBuilding(state.selected,p.x,p.z,renderVariant,(clone)=>tintGhost(clone,valid),{c:t.c,r:t.r,rot});
  placementGhost.position.y=terrainHeight(p.x,p.z);placementGhost.rotation.y=ghostRot;
 }
 placementGhost.userData={mode:'add',tileKey:key(t.c,t.r),selected:state.selected,variant,rotation:state.buildingRotation,valid};
 tintGhost(placementGhost,valid);
 buildingGroup.add(placementGhost);
}
function addStarterCity(){
 // Start with empty city land near the highway so growth and visitors scale organically as the player builds.
}
let simPauseStartedAt=null,simPausedAccumMs=0;
function isAnyMiniGameOpen(){
 return Boolean(state.isIntelHubPuzzleOpen||state.isGrantModalOpen||state.isDrainagePuzzleOpen);
}
function updatePauseHudBadge(){
 const badge=$('#pause-hud-badge');
 if(!badge)return;
 const paused=Boolean(state.simulationPaused);
 badge.classList.toggle('hidden',!paused);
 if(paused){
  badge.textContent=isAnyMiniGameOpen()?'⏸ CITY PAUSED — MINI-GAME ACTIVE':'⏸ CITY PAUSED';
 }
}
function shiftSimulationTimersBy(pauseDelta,now){
 if(pauseDelta<=0)return;
 if(lastCycleFrame)lastCycleFrame+=pauseDelta;else lastCycleFrame=now;
 if(lastCampaignFrame)lastCampaignFrame+=pauseDelta;else lastCampaignFrame=now;
 if(lastTrafficFrame)lastTrafficFrame+=pauseDelta;else lastTrafficFrame=now;
 if(lastPeopleFrame)lastPeopleFrame+=pauseDelta;else lastPeopleFrame=now;
 if(lastArrivalTime)lastArrivalTime+=pauseDelta;else lastArrivalTime=now;
 if(lastCrashAt)lastCrashAt+=pauseDelta;
 if(lastCarSpawnAt)lastCarSpawnAt+=pauseDelta;
 if(lastPuddleRender)lastPuddleRender+=pauseDelta;
 if(activeDisaster){
  if(activeDisaster.warningStart)activeDisaster.warningStart+=pauseDelta;
  if(activeDisaster.startTime)activeDisaster.startTime+=pauseDelta;
  if(activeDisaster.lastFrame)activeDisaster.lastFrame+=pauseDelta;
  if(activeDisaster.lastAlarmAt)activeDisaster.lastAlarmAt+=pauseDelta;
 }
 if(meteorEvent){
  if(meteorEvent.start)meteorEvent.start+=pauseDelta;
  if(meteorEvent.lastFrame)meteorEvent.lastFrame+=pauseDelta;
  if(meteorEvent.impactAt)meteorEvent.impactAt+=pauseDelta;
 }
 if(celebrationState){
  if(celebrationState.start)celebrationState.start+=pauseDelta;
  if(celebrationState.lastFrame)celebrationState.lastFrame+=pauseDelta;
  if(celebrationState.lastRocketAt)celebrationState.lastRocketAt+=pauseDelta;
 }
 if(audioState?.ambient){
  if(audioState.ambient.lastDropAt)audioState.ambient.lastDropAt+=pauseDelta;
  if(audioState.ambient.lastAmbientThunderAt)audioState.ambient.lastAmbientThunderAt+=pauseDelta;
  if(audioState.ambient.lastPassAt)audioState.ambient.lastPassAt+=pauseDelta;
 }
}
function syncSimulationPauseState(){
 const nextPaused=Boolean(state.isPaused||isAnyMiniGameOpen());
 const wasPaused=Boolean(state.simulationPaused);
 if(nextPaused&&!wasPaused){
  simPauseStartedAt=performance.now();
  state.simulationPaused=true;
 }else if(!nextPaused&&wasPaused){
  const now=performance.now();
  const pauseDelta=simPauseStartedAt!==null?Math.max(0,now-simPauseStartedAt):0;
  simPauseStartedAt=null;
  simPausedAccumMs+=pauseDelta;
  shiftSimulationTimersBy(pauseDelta,now);
  state.simulationPaused=false;
 }else{
  state.simulationPaused=nextPaused;
 }
 updatePauseHudBadge();
}
function resumeSimulationAfterIntelPuzzle(){
 state.isIntelHubPuzzleOpen=false;
 syncSimulationPauseState();
}
function startIntelHubPuzzle(c,r){
 state.isIntelHubPuzzleOpen=true;
 syncSimulationPauseState();
 clearPlacementGhost();
 launchIntelChipPuzzle({
  locationLabel:`(${c+1}, ${r+1})`,
  onCancel:()=>{resumeSimulationAfterIntelPuzzle();updatePlacementGhost(hoverTile)},
  onFailure:()=>{resumeSimulationAfterIntelPuzzle();toast('Router challenge failed · select Intel AI Hub and click a tile to retry.',3800)},
  onSuccess:()=>{
   resumeSimulationAfterIntelPuzzle();
   if(placeBuilding('intel',c,r,false,'small',state.buildingRotation,10000)){
    state.selected=null;
    $$('.tool-card').forEach(card=>card.classList.remove('selected'));
    updateModeUI();
    renderTools();
    toast(`Congratulation! Welcome to Intel Office · placed at (${c+1}, ${r+1})`,4400);
    return true;
   }else{
    updatePlacementGhost(hoverTile);
    toast('Office could not be placed on that tile. Choose PLACE INTEL OFFICE to retry.',3800);
    return false;
   }
  }
 });
}
function worldClick(e){
 const clickedCrash=crashAtPointer(e);
 if(clickedCrash){showCrashModal(clickedCrash);return}
 const t=tileAtPointer(e);if(!t)return;
 $('#coord-x').textContent=t.c+1;$('#coord-y').textContent=t.r+1;
 if(t.behindRoad){toast('Land behind the highway is restricted. Expand & build in front only.');return}
 if(t.isWater){toast('Ocean shoreline — cannot build out in the sea.');return}
 const crashOnTile=trafficCrashes.find(cr=>cr.key===key(t.c,t.r));
 if(crashOnTile&&state.editAction!=='remove'){showCrashModal(crashOnTile);return}
 if(state.mode==='view'){
  if(!state.unlocked.has(t.chunkId)){showChunkModal(t.chunkId);return}
  const b=state.buildings.get(key(t.c,t.r));
  if(b){
   if(shouldOpenDrainageMiniGame(b)){launchDrainagePipeGame(b);return}
   showBuildingModal(b);
  }
  else if(!isTileLeveled(t.c,t.r))toast('Uneven terrain · switch to EDIT → ⛰ LEVEL to flatten before building');
  return;
 }
 if(state.editAction==='level'){
  if(!state.unlocked.has(t.chunkId)){showChunkModal(t.chunkId);return}
  if(isTileLeveled(t.c,t.r)){toast('This tile is already flat and ready for construction.');return}
  if(levelTile(t.c,t.r)){updatePlacementGhost(t);toast(`Terrain leveled at (${t.c+1}, ${t.r+1}) · −₹${LEVEL_TILE_COST}`)}
  return;
 }
 if(state.editAction==='remove'){
  const b=state.buildings.get(key(t.c,t.r));
  if(!b){toast('Click a placed structure to remove it and refund its cost.');return}
  if(b.id==='intel'){toast('The Intel AI Hub is a permanent mission landmark.');return}
  const name=buildingDisplayName(b.id,b.variant);
  const res=removeBuilding(key(t.c,t.r),true);
  clearPlacementGhost();
  updatePlacementGhost(t);
  toast(res.refundAmount>0?`Removed ${name} · +₹${res.refundAmount.toLocaleString('en-IN')} refunded`:`Removed ${name} (starter structure)`);
  return;
 }
 if(state.editAction==='move'){
  if(!state.movingBuilding){
   const b=state.buildings.get(key(t.c,t.r));
   if(!b){toast('Click a placed structure on your land to move it.');return}
   beginMoveBuilding(b);
   return;
  }
  moveBuildingTo(state.movingBuilding,t.c,t.r);
  return;
 }
 if(!state.unlocked.has(t.chunkId)){showChunkModal(t.chunkId);return}
 if(!state.selected){
  const b=state.buildings.get(key(t.c,t.r));
  if(b){
   if(shouldOpenDrainageMiniGame(b)){launchDrainagePipeGame(b);return}
   showBuildingModal(b);
   return;
  }
  if(!isTileLeveled(t.c,t.r)){showChunkModal(t.chunkId);return}
  return;
 }
 if(state.selected==='intel'||state.selected==='model:intel-office'){
  state.selected='intel';
  if(state.buildings.has(key(t.c,t.r))){toast('This tile is occupied.');return}
  if(!isTileLeveled(t.c,t.r)){toast('Terrain is uneven here — level it before building.');return}
  if(state.money<selectedCost('intel')){flashInsufficientFunds(selectedCost('intel'),'Intel Office');return}
  startIntelHubPuzzle(t.c,t.r);
  return;
 }
 const cost=selectedCost(state.selected),label=selectedLabel(state.selected),variant=state.selected==='home'?state.homeVariant:state.selected==='road'?state.roadVariant:'small';
 if(placeBuilding(state.selected,t.c,t.r,false,variant)){updatePlacementGhost(t);toast(`${label} placed · −₹${cost.toLocaleString('en-IN')}`)}
}

function getConnectedRoads(){
 const connected=new Set(),queue=[];
 for(const b of state.buildings.values()){
  if(!isRoadBuilding(b))continue;
  if(!isRoadBuilding(b))continue;
  if(b.r===CHUNK_SIZE-1){const k=key(b.c,b.r);connected.add(k);queue.push([b.c,b.r])}
 }
 while(queue.length){
  const [c,r]=queue.shift();
  for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const nk=key(c+dc,r+dr),nb=state.buildings.get(nk);
   if(isRoadBuilding(nb)&&!connected.has(nk)){connected.add(nk);queue.push([c+dc,r+dr])}
  }
 }
 return connected;
}
function isTileHighwayConnected(c,r,connectedRoads){
 if(r===CHUNK_SIZE-1)return true;
 for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]])if(connectedRoads.has(key(c+dc,r+dr)))return true;
 return false;
}
function getBuildingCapacity(b){
 if(!b||b.status!=='operational')return{housing:0,hotel:0};
 if(b.id==='home')return{housing:houseTypes[b.variant||'small']?.capacity||40,hotel:0};
 if(b.id==='hotel')return{housing:0,hotel:HOTEL_CAPACITY};
 if(b.id.startsWith('model:')){
  const item=modelCache.catalog?.find(entry=>entry.toolId===b.id);
  const label=(item?.path||item?.name||b.id).toLowerCase();
  if(label.includes('hotel'))return{housing:0,hotel:100};
  if(label.includes('apartment'))return{housing:220,hotel:0};
  if(label.includes('villa')||label.includes('mansion'))return{housing:140,hotel:0};
  if(label.includes('townhome')||label.includes('duplex'))return{housing:100,hotel:0};
  if(label.includes('bungalow'))return{housing:60,hotel:0};
  if(label.includes('house'))return{housing:40,hotel:0};
 }
 return{housing:0,hotel:0};
}
const HOME_VALUES={small:45,big:85,villa:120,apartments:165};
const BUILDING_VALUES={intel:450,market:220,hotel:130,hospital:120,power:100,quake:100,school:95,fire:90,shelter:90,pump:85,water:80,roundabout:75,seawall:70,wetland:60,park:55,drain:45,waste:45,signal:35,floodlight:35,lightarch:30,road:25,lantern:20,lamp:15,pipe:15};
function getBuildingCityValue(b){
 if(!b||b.status==='destroyed')return 0;
 let val=0;
 if(b.id==='home')val=HOME_VALUES[b.variant||'small']||45;
 else if(b.id==='model:intel-office')val=450;
 else if(b.id==='model:city-market')val=220;
 else if(b.id.startsWith('model:road-part-'))val=25;
 else if(b.id.startsWith('model:')){
  const item=modelCache.catalog?.find(entry=>entry.toolId===b.id);
  const label=(item?.name||item?.path||b.id).toLowerCase();
  if(label.includes('intel'))val=450;
  else if(label.includes('market')||label.includes('mall')||label.includes('plaza'))val=200;
  else val=Math.max(15,Math.round((allTools[b.id]?.cost||300)*.14));
 }else val=BUILDING_VALUES[b.id]||40;
 if(b.hasSignal)val+=BUILDING_VALUES.signal;
 if(b.hasLightDecor&&b.lightDecorId)val+=(BUILDING_VALUES[b.lightDecorId]||15);
 return b.status==='damaged'?Math.round(val*.5):val;
}
const HOME_UTILITY={small:{power:6,water:5},big:{power:11,water:9},villa:{power:15,water:13},apartments:{power:24,water:20}};
function getBuildingUtilityDemand(b){
 if(!b||b.status==='destroyed')return{power:0,water:0};
 if(b.id==='road'||b.id==='roundabout'||b.id.startsWith('model:road-part-')||b.id==='pipe')return{power:b.hasSignal?3:0,water:0};
 if(b.id==='power')return{power:0,water:6};
 if(b.id==='water')return{power:6,water:0};
 if(b.id==='drain')return{power:4,water:0};
 if(b.id==='pump')return{power:8,water:0};
 if(b.id==='home')return HOME_UTILITY[b.variant||'small']||HOME_UTILITY.small;
 if(b.id==='hotel')return{power:20,water:18};
 if(b.id==='hospital')return{power:22,water:18};
 if(b.id==='school')return{power:12,water:10};
 if(b.id==='market'||b.id==='model:city-market')return{power:16,water:10};
 if(b.id==='intel'||b.id==='model:intel-office')return{power:28,water:14};
 if(b.id==='fire')return{power:10,water:14};
 if(b.id==='park'||b.id==='wetland')return{power:2,water:6};
 if(b.id==='shelter'||b.id==='quake'||b.id==='seawall')return{power:8,water:6};
 return{power:10,water:8};
}
function computeUtilityAndDrainageNetworks(){
 const roadComp=new Map();
 const networks=[];
 for(const [k,b] of state.buildings){
  if(!isRoadBuilding(b)||roadComp.has(k))continue;
  const id=networks.length;
  const net={id,powerSupply:0,waterSupply:0,powerDemand:0,waterDemand:0};
  const q=[[b.c,b.r]];
  roadComp.set(k,id);
  while(q.length){
   const [c,r]=q.shift();
   for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const nk=key(c+dc,r+dr),nb=state.buildings.get(nk);
    if(isRoadBuilding(nb)&&!roadComp.has(nk)){roadComp.set(nk,id);q.push([c+dc,r+dr])}
   }
  }
  networks.push(net);
 }
 const adjNetsFor=(c,r)=>{
  const set=new Set();
  for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const cid=roadComp.get(key(c+dc,r+dr));
   if(cid!==undefined)set.add(cid);
  }
  return [...set];
 };
 const drainedTiles=new Set();
 for(const b of state.buildings.values()){
  if(b.status!=='operational')continue;
  if(b.id==='drain'||b.id==='pump'){
   const maxHops=b.id==='pump'?7:5;
   const visited=new Map();
   const q=[];
   drainedTiles.add(key(b.c,b.r));
   for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const nk=key(b.c+dc,b.r+dr);
    drainedTiles.add(nk);
    const nb=state.buildings.get(nk);
    if(isRoadBuilding(nb)){visited.set(nk,0);q.push([b.c+dc,b.r+dr,0])}
   }
   while(q.length){
    const [c,r,d]=q.shift();
    for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]){
     const nk=key(c+dc,r+dr);
     drainedTiles.add(nk);
     if(d+1<=maxHops&&isRoadBuilding(state.buildings.get(nk))&&(!visited.has(nk)||visited.get(nk)>d+1)){
      visited.set(nk,d+1);
      q.push([c+dc,r+dr,d+1]);
     }
    }
   }
  }
 }
 let totalPowerSupply=0,totalWaterSupply=0,totalPowerDemand=0,totalWaterDemand=0;
 const bNets=new Map();
 for(const [k,b] of state.buildings){
  const u=getBuildingUtilityDemand(b);
  b.powerUse=u.power;b.waterUse=u.water;
  b.isDrained=drainedTiles.has(k);
  if(b.status==='destroyed'){b.hasPower=false;b.hasWater=false;b.roadConnected=false;continue}
  const nets=isRoadBuilding(b)?[roadComp.get(k)]:adjNetsFor(b.c,b.r);
  bNets.set(k,nets);
  b.roadConnected=nets.length>0;
  if(b.status==='operational'&&nets.length){
   const primary=networks[nets[0]];
   if(b.id==='power'){primary.powerSupply+=50;totalPowerSupply+=50}
   if(b.id==='quake'){primary.powerSupply+=10;totalPowerSupply+=10}
   if(b.id==='water'){const wCap=45+(state.waterSolved?15:0);primary.waterSupply+=wCap;totalWaterSupply+=wCap}
  }
  totalPowerDemand+=u.power;
  totalWaterDemand+=u.water;
  if(nets.length){
   networks[nets[0]].powerDemand+=u.power;
   networks[nets[0]].waterDemand+=u.water;
  }
 }
 let servedPower=0,servedWater=0;
 for(const net of networks){
  servedPower+=Math.min(net.powerSupply,net.powerDemand);
  servedWater+=Math.min(net.waterSupply,net.waterDemand);
 }
 let unpoweredCount=0,dryCount=0;
 for(const [k,b] of state.buildings){
  if(b.status==='destroyed')continue;
  const nets=bNets.get(k)||[];
  let pOk=false,wOk=false;
  for(const nid of nets){
   const net=networks[nid];
   if(net.powerSupply>0&&(net.powerDemand===0||net.powerSupply/net.powerDemand>=.4))pOk=true;
   if(net.waterSupply>0&&(net.waterDemand===0||net.waterSupply/net.waterDemand>=.4))wOk=true;
  }
  if(b.id==='power'&&b.roadConnected)pOk=true;
  if(b.id==='water'&&b.roadConnected)wOk=true;
  b.hasPower=b.powerUse===0?b.roadConnected:pOk;
  b.hasWater=b.waterUse===0?b.roadConnected:wOk;
  if(b.powerUse>0&&!b.hasPower)unpoweredCount++;
  if(b.waterUse>0&&!b.hasWater)dryCount++;
 }
 return{totalPowerSupply,totalWaterSupply,totalPowerDemand,totalWaterDemand,servedPower,servedWater,unpoweredCount,dryCount,drainedTiles};
}
function getStats(){
 const counts={};
 const connectedRoads=getConnectedRoads();
 const util=computeUtilityAndDrainageNetworks();
 let homes=0,hotels=0,housing=0,hotel=0,connectedHousing=0,connectedHotel=0,connectedStayCount=0,stayCount=0,cityValue=0,connectedCityValue=0,floodedTiles=0,endangeredRoads=0,drainedRoads=0,totalRoads=0;
 for(const b of state.buildings.values()){
  const bVal=getBuildingCityValue(b);
  cityValue+=bVal;
  if(isDrivableRoad(b)){
   totalRoads++;
   if(b.isDrained)drainedRoads++;
   if((b.waterDepth||0)>=.18&&!b.isDrained)endangeredRoads++;
  }
  if((b.waterDepth||0)>=.15)floodedTiles++;
  if(b.status!=='operational')continue;
  counts[b.id]=(counts[b.id]||0)+1;
  const connected=isTileHighwayConnected(b.c,b.r,connectedRoads);
  if(connected)connectedCityValue+=bVal;
  const cap=getBuildingCapacity(b);
  if(cap.housing>0||cap.hotel>0){
   stayCount++;
   if(cap.housing>0)homes++;
   if(cap.hotel>0)hotels++;
   housing+=cap.housing;
   hotel+=cap.hotel;
   if(connected){
    connectedStayCount++;
    connectedHousing+=cap.housing;
    connectedHotel+=cap.hotel;
   }
  }
 }
 const marketCount=(counts.market||0)+(counts['model:city-market']||0);
 const intelCount=(counts.intel||0)+(counts['model:intel-office']||0);
 const totalCapacity=housing+hotel,connectedCapacity=connectedHousing+connectedHotel;
 const dayVisitorCap=connectedCityValue>0?Math.min(45,Math.floor(connectedCityValue/18)):0;
 const power=util.totalPowerDemand>0?Math.min(100,Math.round((util.servedPower/util.totalPowerDemand)*100)):(util.totalPowerSupply>0?100:0);
 const water=util.totalWaterDemand>0?Math.min(100,Math.round((util.servedWater/util.totalWaterDemand)*100)):(util.totalWaterSupply>0?100:0);
 const green=Math.min(100,((counts.park||0)+(counts.wetland||0))*18),health=Math.min(100,(counts.hospital||0)*60+(counts.shelter||0)*12),jobs=marketCount*180+intelCount*400+(counts.school||0)*80+(counts.industry||0)*220+(counts.power||0)*100+(hotels*40);
 const trafficFlow=cachedTrafficStats.flow??100;
 const flowMult=.78+.32*(trafficFlow/100);
 const readiness=Math.min(100,(power+water+green+health)/4);
 const resilience=Math.round(Math.min(100,18+(counts.park||0)*4+(counts.wetland||0)*6+(counts.drain||0)*7+(counts.pump||0)*8+(counts.seawall||0)*8+(counts.shelter||0)*7+(counts.quake||0)*9+(counts.hospital||0)*5+(counts.fire||0)*4+(state.waterSolved?10:0)+(state.trust||0)*.05));
 const dailyFunds=Math.round((cityValue*.35+state.population*.5+marketCount*35)*flowMult);
 return{counts,marketCount,intelCount,cityValue,connectedCityValue,dayVisitorCap,dailyFunds,trafficFlow,jammedCount:cachedTrafficStats.jammedCount||0,signalCount:cachedTrafficStats.signalCount||0,roundaboutCount:cachedTrafficStats.roundaboutCount||0,activeCars:cachedTrafficStats.activeCars||0,homes,hotels,stayCount,connectedStayCount,housing,hotel,totalCapacity,connectedHousing,connectedHotel,connectedCapacity,connectedRoads:connectedRoads.size,highwayActive:connectedCapacity>0&&power>=50,jobs,power,water,powerSupply:util.totalPowerSupply,powerDemand:util.totalPowerDemand,waterSupply:util.totalWaterSupply,waterDemand:util.totalWaterDemand,unpoweredCount:util.unpoweredCount,dryCount:util.dryCount,floodedTiles,endangeredRoads,drainedRoads,totalRoads,green,health,readiness,resilience};
}
function isDisasterImmune(b){return Boolean(b&&(b.id==='intel'||b.id==='model:intel-office'||b.id==='shelter'))}
function awardDayEconomy(prevDay,newDay,notify=true){
 const s=getStats();
 const daysPassed=Math.max(0,newDay-prevDay);
 if(!daysPassed)return{valueFunds:0,intelFunds:0,total:0,s};
 const valueFunds=daysPassed*s.dailyFunds;
 const intelPeriods=Math.max(0,Math.floor(newDay/3)-Math.floor(prevDay/3));
 const intelFunds=intelPeriods*s.intelCount*2000;
 const total=valueFunds+intelFunds;
 if(total>0)state.money+=total;
 if(notify&&total>0){
  if(intelFunds>0){playSfx('coin');toast(`🏢 Intel Office dividend +₹${intelFunds.toLocaleString('en-IN')} · City Value yield +₹${valueFunds.toLocaleString('en-IN')}`)}
  else toast(`Day ${newDay} · City Value treasury yield +₹${valueFunds.toLocaleString('en-IN')}`);
 }
 return{valueFunds,intelFunds,total,s};
}
function syncPopulationToCapacity(s=getStats()){
 if(s.cityValue<=0){
  state.residents=0;
  state.visitors=0;
  state.population=0;
  return;
 }
 state.residents=s.housing<=0?0:Math.max(0,Math.min(state.residents,s.housing));
 const stayVisitorCap=Math.max(0,Math.min(Math.max(0,s.totalCapacity-state.residents),s.hotel+Math.floor(s.housing*.35)));
 const maxVisitors=Math.max(0,s.dayVisitorCap+stayVisitorCap);
 state.visitors=Math.max(0,Math.min(state.visitors,maxVisitors));
 state.population=state.residents+state.visitors;
}
function checkWinLoss(fromDisasterOrAdvance=false){
 if(state.campaignEnded)return true;
 if(fromDisasterOrAdvance&&state.population<=0&&state.deaths+state.departures>0&&getStats().totalCapacity>0){
  state.campaignEnded=true;
  playSfx('collapse');
  openEndMissionScreen('defeat',{reason:'abandoned',snapshot:captureMissionMetrics('defeat'),preLayout:captureCityLayoutSnapshot(),preThumb:captureCityThumbnailNow(),prePng:captureCityPngNow()});
  return true;
 }
 if(campaignGoals().every(g=>g.done)){
  triggerGoalCelebration();
  return true;
 }
 return false;
}
function tickHighwayInflow(now){
 if(!lastArrivalTime){lastArrivalTime=now;return}
 if(state.campaignEnded||now-lastArrivalTime<3500)return;
 lastArrivalTime=now;
 const s=getStats();
 syncPopulationToCapacity(s);
 if(s.connectedCityValue>0||s.connectedCapacity>0){
  if(s.connectedHousing>0){
   const valueStayRatio=Math.min(1,.22+s.cityValue/950);
   const residentCap=Math.min(s.connectedHousing,Math.round(s.connectedHousing*valueStayRatio),Math.max(s.jobs,45),s.power>=50?s.connectedHousing:Math.floor(s.connectedHousing*.45),state.waterSolved?s.connectedHousing:Math.floor(s.connectedHousing*.7));
   if(state.residents<residentCap){
    let step=Math.min(residentCap-state.residents,Math.max(1,Math.min(5,Math.ceil((residentCap-state.residents)/12))));
    if(s.trafficFlow<40)step=Math.min(step,1);
    state.residents+=step;
   }
  }
  const staySlots=Math.max(0,Math.min(Math.max(0,s.connectedCapacity-state.residents),s.connectedHotel+Math.floor(s.connectedHousing*.35)));
  const visitorSlots=s.dayVisitorCap+staySlots;
  if(visitorSlots>0){
   const valuePull=Math.min(1,.1+s.cityValue/1100);
   const flowFactor=Math.max(.55,Math.min(1.08,.55+(s.trafficFlow/100)*.53));
   const appeal=Math.min(1,valuePull*(.4+(s.counts.hotel||0)*.18+s.marketCount*.16+s.intelCount*.14+(s.counts.park||0)*.1+(state.trust/100)*.22)*flowFactor);
   const targetVisitors=Math.round(visitorSlots*appeal);
   const drift=targetVisitors>state.visitors?Math.ceil((targetVisitors-state.visitors)*.35):Math.floor((targetVisitors-state.visitors)*.25);
   const wave=Math.floor(Math.random()*3)-1;
   state.visitors=Math.max(0,Math.min(visitorSlots,state.visitors+drift+wave));
  }
  if(s.trafficFlow<35)state.trust=Math.max(0,state.trust-.3);
  else if(s.trafficFlow>=85&&cityCars.length>=4)state.trust=Math.min(100,state.trust+.1);
  state.population=state.residents+state.visitors;
 }
 state.peakPopulation=Math.max(state.peakPopulation,state.population);
 updateUI();
 refreshCampaignGoals();
 checkWinLoss();
}
function advance(){
 if(state.campaignEnded)return;
 const prevDay=state.day;
 state.day+=30;
 const s=getStats();
 syncPopulationToCapacity(s);
 if(state.buildings.size===0||s.cityValue<=0){
  toast('City is empty — build roads and structures to grow City Value and attract people');
 }else if(s.connectedCityValue<=0&&s.connectedCapacity<=0){
  toast('Connect buildings to the highway with roads so visitors and residents can arrive');
 }else{
  const valueStayRatio=Math.min(1,.25+s.cityValue/900);
  const residentCap=Math.min(s.connectedHousing,Math.round(s.connectedHousing*valueStayRatio),Math.max(s.jobs,45),s.power>50?s.connectedHousing:Math.floor(s.connectedHousing*.35),state.waterSolved?s.connectedHousing:Math.floor(s.connectedHousing*.45));
  const staySlots=Math.max(0,Math.min(Math.max(0,s.connectedCapacity-state.residents),s.connectedHotel+Math.floor(s.connectedHousing*.35)));
  const visitorSlots=s.dayVisitorCap+staySlots;
  if(s.readiness>=40&&s.connectedHousing>0&&state.residents<residentCap){
   const gain=Math.max(1,Math.round((residentCap-state.residents)*(.14+.003*s.readiness)));
   state.residents=Math.min(residentCap,state.residents+gain);
   const visitorGain=Math.max(0,Math.round((visitorSlots-state.visitors)*.45));
   state.visitors=Math.min(visitorSlots,state.visitors+visitorGain);
   toast(`+${gain} residents settled & ${visitorGain} visitors arrived`);
  }else if(s.readiness<35&&state.residents>0){
   const departures=Math.max(1,Math.round(state.residents*(.4-s.readiness/200)*.12));
   state.residents=Math.max(0,state.residents-departures);
   state.visitors=Math.max(0,Math.min(visitorSlots,Math.round(state.visitors*.75)));
   state.departures+=departures;
   state.trust=Math.max(0,state.trust-3);
   toast(`${departures} residents left due to weak services`);
  }else if(visitorSlots>0){
   const valuePull=Math.min(1,.14+s.cityValue/1050);
   state.visitors=Math.max(0,Math.min(visitorSlots,Math.round(visitorSlots*valuePull*(.5+Math.random()*.4))));
   if(s.connectedHousing===0)toast(`${state.visitors} visitors toured the city · add Homes so people can stay`);
  }
 }
 state.population=state.residents+state.visitors;
 const valueIncome=Math.round(s.cityValue*1.4+state.population*3+s.jobs*.4+(s.marketCount*90)+((s.counts.hotel||0)*140));
 const intelPeriods=Math.max(0,Math.floor(state.day/3)-Math.floor(prevDay/3));
 const intelIncome=intelPeriods*s.intelCount*2000;
 state.money+=valueIncome+intelIncome;
 if(intelIncome>0)toast(`30 days · City Value +₹${valueIncome.toLocaleString('en-IN')} · Intel Office +₹${intelIncome.toLocaleString('en-IN')}`);
 processStandingWater(0,30,performance.now(),true);
 state.peakPopulation=Math.max(state.peakPopulation,state.population);
 updateUI();
 refreshCampaignGoals();
 intelBonusTracker.onWaveCleared(survivalRate);
 syncAchievementTelemetry({isWaveComplete:true,citizenSafety:survivalRate,statusText:`WAVE ${state.disasters} CLEARED`});
 if(checkWinLoss(true))return;
 if(state.day>=state.disasterDay)showForecast();
}

const RAIN_META={
 clear:{label:'CLEAR SKIES',sky:0,clouds:0,drops:0,opacity:0,accum:0,cls:''},
 light:{label:'🌦 LIGHT RAIN',sky:.24,clouds:.42,drops:420,opacity:.42,accum:0,cls:'rain-light'},
 medium:{label:'🌧 MEDIUM RAIN',sky:.54,clouds:.74,drops:1050,opacity:.62,accum:.032,cls:'rain-medium'},
 heavy:{label:'⛈ HEAVY RAIN',sky:.84,clouds:.96,drops:1850,opacity:.78,accum:.068,cls:'rain-heavy'}
};
const _PUDDLE_GEO=new THREE.BoxGeometry(TILE*.94,1,TILE*.94);
const _PUDDLE_GLINT_GEO=new THREE.RingGeometry(.12,.28,16);
_PUDDLE_GLINT_GEO.rotateX(-Math.PI/2);
const _UTILITY_GEO=new THREE.OctahedronGeometry(.11,0);
let rainPhaseTimer=0,rainSeqIdx=0,lastPuddleRender=0,lastAmbientRainSound=0;
function pickNextRainPhase(cur){
 if(cur==='clear')return{next:'light',dur:24+Math.random()*18};
 if(cur==='light')return{next:Math.random()<.62?'medium':'clear',dur:15+Math.random()*13};
 if(cur==='medium')return{next:Math.random()<.58?'heavy':'light',dur:17+Math.random()*13};
 return{next:'medium',dur:16+Math.random()*12};
}
function ensureAmbientRain(){
 if(rainSim||!weatherGroup)return rainSim;
 const clouds=buildStormClouds();
 const rain=buildRainSystem();
 const splashes=buildRainSplashes(52);
 weatherGroup.add(clouds.group,rain.lines,splashes.group);
 clouds.group.visible=false;
 rain.lines.visible=false;
 splashes.group.visible=false;
 const firstNext=pickNextRainPhase('clear');
 rainSim={
  clouds,rain,splashes,
  skyWeight:0,cloudCover:0,intensity:0,
  targetState:'clear',nextState:firstNext.next,
  stateTimer:0,stateDur:24+Math.random()*16,
  frontPhase:0,gustPhase:Math.random()*10,
  lastAnnounced:'clear'
 };
 return rainSim;
}
function cycleRainMode(){
 const order=['auto','light','medium','heavy','clear'];
 const cur=order.includes(state.rainMode)?state.rainMode:'auto';
 state.rainMode=order[(order.indexOf(cur)+1)%order.length];
 const sim=ensureAmbientRain();
 if(state.rainMode!=='auto'){
  state.rainLevel=state.rainMode;
  if(sim){sim.targetState=state.rainMode;sim.nextState=state.rainMode}
 }else if(sim){
  const n=pickNextRainPhase(sim.targetState||'clear');
  sim.stateTimer=0;sim.stateDur=n.dur;sim.nextState=n.next;
 }
 playSfx('click');
 updateDayNightLighting(performance.now(),true);
 toast(state.rainMode==='auto'?'Rain simulation set to AUTO weather cycle':`Rain simulation locked to ${state.rainLevel.toUpperCase()}`);
}
function syncPuddleAndUtilityMeshes(now){
 const t=now*.001;
 if(waterPuddleGroup){
  waterPuddleGroup.clear();
  for(const b of state.buildings.values()){
   if(b.status==='destroyed')continue;
   const depth=b.waterDepth||0;
   if(depth<=.03)continue;
   const wp=worldPos(b.c,b.r),gy=terrainHeight(wp.x,wp.z);
   const isRoad=isDrivableRoad(b);
   const danger=isRoad&&!b.isDrained&&(b.floodDays||0)>=.75;
   const h=isRoad?(.016+depth*.052):(.012+depth*.042);
   const col=danger?'#4694b5':'#2a7da3';
   const fade=Math.min(1,(depth-.03)/.14);
   const puddle=new THREE.Mesh(_PUDDLE_GEO,new THREE.MeshStandardMaterial({color:col,roughness:.07,metalness:.32,transparent:true,opacity:Math.min(.82,(.22+depth*.56)*fade),emissive:danger?'#ff6b52':'#0d3b54',emissiveIntensity:danger?(.34+Math.sin(t*7)*.22):.06}));
   puddle.scale.y=h;
   puddle.position.set(wp.x,gy+h*.5+(isRoad?.016:.006),wp.z);
   waterPuddleGroup.add(puddle);
   if(depth>.12){
    const glint=new THREE.Mesh(_PUDDLE_GLINT_GEO,new THREE.MeshBasicMaterial({color:danger?'#ffd4c9':'#bfe8ff',transparent:true,opacity:Math.min(.32,.14+Math.sin(t*3.2+b.c+b.r)*.1)*fade,depthWrite:false}));
    glint.position.set(wp.x+Math.sin(b.c*1.7)*.14,gy+h+(isRoad?.022:.012),wp.z+Math.cos(b.r*2.1)*.14);
    glint.scale.setScalar(.85+.35*Math.sin(t*2.6+b.c*2));
    waterPuddleGroup.add(glint);
   }
  }
 }
 if(utilityOverlayGroup){
  utilityOverlayGroup.clear();
  for(const b of state.buildings.values()){
   if(b.status!=='operational'||isRoadBuilding(b))continue;
   if(b.powerUse<=0&&b.waterUse<=0)continue;
   const needP=b.powerUse>0&&!b.hasPower,needW=b.waterUse>0&&!b.hasWater;
   if(!needP&&!needW)continue;
   const wp=worldPos(b.c,b.r),gy=terrainHeight(wp.x,wp.z);
   const col=!b.roadConnected?'#ff6d78':needP?'#ffd15c':'#5de1d2';
   const badge=new THREE.Mesh(_UTILITY_GEO,new THREE.MeshStandardMaterial({color:col,emissive:col,emissiveIntensity:.85,roughness:.25}));
   badge.position.set(wp.x,gy+1.25+Math.sin(t*4+b.c)*.06,wp.z);
   badge.rotation.y=t*2;
   utilityOverlayGroup.add(badge);
  }
 }
}
function processStandingWater(dt,dtDays,now,fromAdvance=false){
 const level=activeDisaster&&!activeDisaster.completed&&activeDisaster.type==='rain'?'heavy':state.rainLevel;
 const meta=RAIN_META[level]||RAIN_META.clear;
 const rainPower=rainSim&&state.rainMode==='auto'&&!(activeDisaster&&!activeDisaster.completed)?Math.max(0,(rainSim.intensity-.32)/.68):1;
 const accumRate=level==='heavy'||level==='medium'?meta.accum*(state.rainMode==='auto'?Math.max(.35,rainPower):1):0;
 let roadDestroyed=false,firstLost=null,dirty=false;
 for(const b of [...state.buildings.values()]){
  if(b.status==='destroyed')continue;
  if(b.isDrained){
   if((b.waterDepth||0)>0){
    b.waterDepth=Math.max(0,(b.waterDepth||0)-(fromAdvance?1:dt*.28));
    b.floodDays=0;
    dirty=true;
   }else b.floodDays=0;
   continue;
  }
  if(!fromAdvance&&accumRate>0){
   const cap=level==='heavy'?.88:.48;
   const prev=b.waterDepth||0;
   if(prev<cap){
    b.waterDepth=Math.min(cap,prev+accumRate*dt);
    dirty=true;
   }
  }
  if(isDrivableRoad(b)&&(b.waterDepth||0)>=.18){
   b.floodDays=(b.floodDays||0)+dtDays;
   if(b.floodDays>=1.5){
    b.waterDepth=0;
    b.floodDays=0;
    const wp=worldPos(b.c,b.r);
    setBuildingStatus(b,'destroyed','rain');
    if(effectsGroup&&activeDisaster)spawnWaterSplash(wp.x,.12,wp.z);
    roadDestroyed=true;
    if(!firstLost)firstLost=b;
   }
  }
 }
 if(roadDestroyed){
  playSfx('collapse');playSfx('splash');
  if(firstLost)toast(`🌊 Un-drained standing water destroyed road (${firstLost.c+1}, ${firstLost.r+1}) after 1.5 days!`);
  if(!fromAdvance)updateUI();
 }else if(dirty&&now-lastPuddleRender>1800){
  if(!fromAdvance)getStats();
 }
 if(!fromAdvance&&now-lastPuddleRender>=320){
  lastPuddleRender=now;
  getStats();
  syncPuddleAndUtilityMeshes(now);
 }
}
function updateAmbientRain(dt,dtDays,now){
 if(state.campaignEnded)return;
 const sim=ensureAmbientRain();
 if(!sim)return;
 const disasterActive=Boolean(activeDisaster&&!activeDisaster.completed);
 sim.gustPhase+=dt;
 sim.frontPhase=(sim.frontPhase+dt*.045)%1;
 if(state.rainMode==='auto'){
  sim.stateTimer+=dt;
  if(sim.stateTimer>=sim.stateDur){
   sim.stateTimer=0;
   sim.targetState=sim.nextState||'light';
   const nextInfo=pickNextRainPhase(sim.targetState);
   sim.nextState=nextInfo.next;
   sim.stateDur=nextInfo.dur;
  }
 }else{
  sim.targetState=state.rainMode;
  sim.nextState=state.rainMode;
 }
 const tgtMeta=RAIN_META[sim.targetState]||RAIN_META.clear;
 const manual=state.rainMode!=='auto';
 let targetCloud=tgtMeta.clouds;
 if(!manual&&sim.targetState==='clear'&&sim.nextState==='light'){
  const pre=Math.max(0,(sim.stateTimer-(sim.stateDur-10))/10);
  targetCloud=Math.max(targetCloud,pre*.28);
 }
 const cloudRate=targetCloud>sim.cloudCover?(manual?.55:.14):(manual?.48:.085);
 sim.cloudCover+=(disasterActive?0:targetCloud-sim.cloudCover)*Math.min(1,dt*cloudRate);
 const gust=Math.sin(sim.gustPhase*.43)*.55+Math.cos(sim.gustPhase*.21)*.45;
 let targetRain=disasterActive?0:(tgtMeta.sky*(1+gust*.09));
 if(!disasterActive&&tgtMeta.sky>0&&sim.cloudCover<.22)targetRain=0;
 const rainRate=targetRain>sim.intensity?(manual?.48:.12):(manual?.55:.16);
 sim.intensity=Math.max(0,Math.min(1,sim.intensity+(targetRain-sim.intensity)*Math.min(1,dt*rainRate)));
 if(state.rainMode==='auto'){
  state.rainLevel=sim.intensity<.04?'clear':sim.intensity<.34?'light':sim.intensity<.64?'medium':'heavy';
  if(state.rainLevel!==sim.lastAnnounced){
   if(state.rainLevel==='light'&&sim.lastAnnounced==='clear')toast('🌦 Light rain drifting in over the city...');
   else if(state.rainLevel==='heavy')toast('⛈ Heavy downpour building across the region!');
   else if(state.rainLevel==='clear'&&sim.lastAnnounced!=='clear')toast('☀ Clouds parting — rain clearing out.');
   sim.lastAnnounced=state.rainLevel;
  }
 }else{
  state.rainLevel=state.rainMode;
 }
 processStandingWater(dt,dtDays,now,false);

 const skyTarget=disasterActive?0:Math.max(sim.cloudCover*.32,sim.intensity*.96);
 sim.skyWeight+=(skyTarget-sim.skyWeight)*Math.min(1,dt*1.6);

 const stormVisual=!disasterActive&&(sim.cloudCover>.015);
 sim.clouds.group.visible=stormVisual;
 if(stormVisual){
  updateStormCloudVisuals(sim.clouds,sim.cloudCover,sim.intensity,dt,now,0);
 }
 const activeDrops=stepRainParticles(sim.rain,disasterActive?0:sim.intensity,gust,dt,now,(rx,gy,rz)=>{
  if(sim.splashes&&Math.random()<(0.18+sim.intensity*.42))spawnAmbientSplash(sim.splashes,rx,gy,rz,sim.intensity);
 });
 sim.rain.lines.visible=activeDrops>0;
 if(sim.splashes){
  const activeSplashes=updateAmbientSplashes(sim.splashes,dt);
  sim.splashes.group.visible=activeSplashes>0||activeDrops>0;
 }
 if(!disasterActive&&sim.intensity>.12){
  const gap=sim.intensity>.65?4500:sim.intensity>.32?5000:5600;
  if(now-lastAmbientRainSound>gap){
   lastAmbientRainSound=now;
   const vol=.018+sim.intensity*.072;
   const cutoff=780+sim.intensity*520;
   playNoiseBurst('white','bandpass',cutoff,cutoff+260,3.4,vol,.62,0,true);
   if(sim.intensity>.72&&Math.random()<.38)playThunderSound(.55);
  }
 }
}
function makeRubbleMesh(c,r,type='quake'){
 const g=new THREE.Group();
 const p=worldPos(c,r);
 g.position.set(p.x,terrainHeight(p.x,p.z),p.z);
 addBox(g,0,0,0,.86,.05,.86,M.charred,false);
 if(type==='tsunami'||type==='rain'){
  const pool=new THREE.Mesh(new THREE.BoxGeometry(.92,.015,.92),M.flood);
  pool.position.y=.025;
  g.add(pool);
 }
 for(let i=0;i<6;i++){
  const sx=.16+Math.random()*.22,sy=.08+Math.random()*.18,sz=.16+Math.random()*.22;
  const chunk=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),i%3===0?M.concrete:i%2===0?M.rubble:M.charred);
  chunk.position.set((Math.random()-.5)*.54,.04+sy*.4,(Math.random()-.5)*.54);
  chunk.rotation.set((Math.random()-.5)*.8,Math.random()*Math.PI,(Math.random()-.5)*.8);
  chunk.castShadow=true;chunk.receiveShadow=true;
  g.add(chunk);
 }
 return g;
}
function rebuildBuildingMesh(b){
 if(!buildingGroup||!b)return;
 const p=worldPos(b.c,b.r),manualRot=b.manualRot??b.mesh?.rotation?.y??0;
 const rot=isConnectableId(b.id)?resolveConnectedYaw(b.id,b.c,b.r,manualRot):manualRot;
 if(b.mesh)buildingGroup.remove(b.mesh);
 b.wear=0;
 const mesh=makeBuilding(b.id,p.x,p.z,b.renderVariant||b.variant||'small',()=>{if(b.hasSignal)attachSignalToRoad(b,b.signalMode,true,b.signalCost);if(b.hasLightDecor)attachLightDecorToRoad(b,b.lightDecorId,b.lightDecorRot,true,b.lightDecorCost)},{c:b.c,r:b.r,rot:manualRot});
 mesh.position.y=terrainHeight(p.x,p.z);
 mesh.rotation.y=rot;
 mesh.userData={id:b.id,c:b.c,r:b.r,chunkId:b.chunkId,variant:b.variant};
 buildingGroup.add(mesh);
 b.mesh=mesh;
 if(b.hasSignal)attachSignalToRoad(b,b.signalMode,true,b.signalCost);
 if(b.hasLightDecor)attachLightDecorToRoad(b,b.lightDecorId,b.lightDecorRot,true,b.lightDecorCost);
}
function setBuildingStatus(b,status,type='quake'){
 b.status=status;
 if(status==='operational'){
  rebuildBuildingMesh(b);
  b.mesh.userData.status='operational';
  return;
 }
 if(status==='damaged'){
  b.mesh.traverse(o=>{if(o.isMesh&&o.material){o.material=o.material.clone?o.material.clone():o.material;if(o.material.color)o.material.color.multiplyScalar(.54)}});
  b.mesh.rotation.z+=(Math.random()>.5?1:-1)*(.07+.06*Math.random());
  b.mesh.rotation.x+=(Math.random()-.5)*.07;
  b.mesh.userData.status='damaged';
 }else if(status==='destroyed'){
  const rot=b.mesh?.rotation?.y||0;
  if(b.mesh)buildingGroup.remove(b.mesh);
  const rubble=makeRubbleMesh(b.c,b.r,type);
  rubble.rotation.y=rot;
  rubble.userData={id:b.id,c:b.c,r:b.r,chunkId:b.chunkId,variant:b.variant,status:'destroyed'};
  buildingGroup.add(rubble);
  b.mesh=rubble;
 }
}
const audioState={ctx:null,master:null,comp:null,whiteBuf:null,pinkBuf:null,brownBuf:null,ambient:null,muted:localStorage.getItem('aftershock-muted')==='1',lastSfxAt:{}};
function ensureAudioEngine(){
 try{
  const AudioContextClass=window.AudioContext||window.webkitAudioContext;
  if(!AudioContextClass)return null;
  if(!window.__aftershockAudio)window.__aftershockAudio=new AudioContextClass();
  const ctx=window.__aftershockAudio;
  if(ctx.state==='suspended')ctx.resume();
  if(!audioState.master||audioState.ctx!==ctx){
   audioState.ctx=ctx;
   audioState.ambient=null;
   const comp=ctx.createDynamicsCompressor();
   comp.threshold.value=-15;comp.knee.value=16;comp.ratio.value=5.5;comp.attack.value=.006;comp.release.value=.18;
   const master=ctx.createGain();
   master.gain.value=audioState.muted?0:.82;
   comp.connect(master);master.connect(ctx.destination);
   audioState.comp=comp;audioState.master=master;
   const len=ctx.sampleRate*4;
   const w=ctx.createBuffer(1,len,ctx.sampleRate),wd=w.getChannelData(0);
   const p=ctx.createBuffer(1,len,ctx.sampleRate),pd=p.getChannelData(0);
   const b=ctx.createBuffer(1,len,ctx.sampleRate),bd=b.getChannelData(0);
   let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0,lastBrown=0;
   for(let i=0;i<len;i++){
    const white=Math.random()*2-1;
    wd[i]=white;
    b0=.99886*b0+white*.0555179;
    b1=.99332*b1+white*.0750759;
    b2=.96900*b2+white*.1538520;
    b3=.86650*b3+white*.3104856;
    b4=.55000*b4+white*.5329522;
    b5=-.7616*b5-white*.0168980;
    pd[i]=Math.max(-1,Math.min(1,(b0+b1+b2+b3+b4+b5+b6+white*.5362)*.11));
    b6=white*.115926;
    lastBrown=(lastBrown+.038*white)/1.038;
    bd[i]=Math.max(-1,Math.min(1,lastBrown*3.2));
   }
   audioState.whiteBuf=w;audioState.pinkBuf=p;audioState.brownBuf=b;
  }
  return ctx;
 }catch{return null}
}
function ensureAmbientAudio(){
 const ctx=ensureAudioEngine();
 if(!ctx||!audioState.pinkBuf||!audioState.brownBuf||!audioState.comp)return null;
 if(audioState.ambient&&audioState.ambient.ctx===ctx)return audioState.ambient;
 const makeLoop=(buf,filterType,freq,q=0.7)=>{
  const src=ctx.createBufferSource();src.buffer=buf;src.loop=true;
  src.playbackRate.value=.96+Math.random()*.08;
  const filter=ctx.createBiquadFilter();filter.type=filterType;filter.frequency.value=freq;filter.Q.value=q;
  const gain=ctx.createGain();gain.gain.value=0;
  src.connect(filter);filter.connect(gain);gain.connect(audioState.comp);
  src.start(ctx.currentTime,Math.random()*2);
  return{src,filter,gain};
 };
 const rainPatter=makeLoop(audioState.pinkBuf,'bandpass',1250,.55);
 const rainWash=makeLoop(audioState.brownBuf,'lowpass',360,.7);
 const windBed=makeLoop(audioState.pinkBuf,'bandpass',460,1.25);
 const trafficHum=makeLoop(audioState.pinkBuf,'lowpass',215,.65);
 const oceanSurf=makeLoop(audioState.pinkBuf,'lowpass',260,.75);
 const surfLfo=ctx.createOscillator();surfLfo.frequency.value=.13;
 const surfLfoGain=ctx.createGain();surfLfoGain.gain.value=95;
 surfLfo.connect(surfLfoGain);surfLfoGain.connect(oceanSurf.filter.frequency);
 surfLfo.start();
 const windLfo=ctx.createOscillator();windLfo.frequency.value=.21;
 const windLfoGain=ctx.createGain();windLfoGain.gain.value=140;
 windLfo.connect(windLfoGain);windLfoGain.connect(windBed.filter.frequency);
 windLfo.start();
 audioState.ambient={ctx,rainPatter,rainWash,windBed,trafficHum,oceanSurf,lastDropAt:0,lastPassAt:0,lastAmbientThunderAt:0,lastTickAt:0};
 return audioState.ambient;
}
function updateAmbientAudio(now){
 if(!audioState.ctx||audioState.ctx.state!=='running')return;
 const amb=ensureAmbientAudio();
 if(!amb)return;
 if(now-amb.lastTickAt<80)return;
 amb.lastTickAt=now;
 const ctx=audioState.ctx,t=ctx.currentTime;
 const inGame=!$('#game')?.classList.contains('hidden');
 if(audioState.muted||!inGame){
  [amb.rainPatter,amb.rainWash,amb.windBed,amb.trafficHum,amb.oceanSurf].forEach(ch=>ch.gain.gain.setTargetAtTime(0,t,.12));
  return;
 }
 const pauseScale=state.simulationPaused?0:1;
 const camDist=camera&&controls?camera.position.distanceTo(controls.target):18;
 const zoomPresence=THREE.MathUtils.clamp(1.22-(camDist-7)/36,.52,1.18);
 const naturalRain=typeof rainSim!=='undefined'&&rainSim?rainSim.intensity:0;
 const disasterRain=activeDisaster&&!activeDisaster.completed&&activeDisaster.type==='rain'?Math.max(.55,activeDisaster.skyWeight||.85):0;
 const rainLevel=Math.max(naturalRain,disasterRain);
 const monsoonBoost=state.rainLevel==='heavy'||disasterRain>0?1.25:state.rainLevel==='medium'?1.0:0.72;
 const rainTarget=rainLevel>.02?(.028+rainLevel*.115)*monsoonBoost*zoomPresence*pauseScale:0;
 const washTarget=rainLevel>.18?((rainLevel-.18)/.82)*.095*monsoonBoost*zoomPresence*pauseScale:0;
 const windTarget=rainLevel>.35?((rainLevel-.35)/.65)*.048*pauseScale:0;
 amb.rainPatter.filter.frequency.setTargetAtTime(1550-rainLevel*480,t,.3);
 amb.rainPatter.gain.gain.setTargetAtTime(rainTarget,t,.25);
 amb.rainWash.filter.frequency.setTargetAtTime(240+rainLevel*280,t,.3);
 amb.rainWash.gain.gain.setTargetAtTime(washTarget,t,.3);
 amb.windBed.gain.gain.setTargetAtTime(windTarget,t,.35);
 const hwyActive=typeof highwayVehicles!=='undefined'?highwayVehicles.reduce((n,v)=>n+(v.mesh?.visible?1:0),0):0;
 const cityActive=typeof cityCars!=='undefined'?cityCars.length:0;
 const waitingCars=typeof cityCars!=='undefined'?cityCars.reduce((n,c)=>n+(c.waiting?1:0),0):0;
 const trafficDensity=Math.min(1,(hwyActive*.05+cityActive*.042));
 const trafficGain=(.008+trafficDensity*.058)*zoomPresence*pauseScale;
 amb.trafficHum.filter.frequency.setTargetAtTime(165+trafficDensity*115,t,.25);
 amb.trafficHum.gain.gain.setTargetAtTime(trafficGain,t,.25);
 const tsunamiSurge=activeDisaster&&!activeDisaster.completed&&activeDisaster.type==='tsunami'?Math.min(1,(activeDisaster.progress||.4)*1.4):0;
 const oceanTarget=(.014+rainLevel*.016+tsunamiSurge*.11)*zoomPresence*pauseScale;
 amb.oceanSurf.gain.gain.setTargetAtTime(oceanTarget,t,.3);
 if(!state.simulationPaused){
  if(rainLevel>.08&&now-amb.lastDropAt>(rainLevel>.55?140:320)){
   amb.lastDropAt=now;
   if(Math.random()<.68)playRainDrop(rainLevel);
  }
  if((state.rainLevel==='heavy'||rainLevel>.72)&&now-amb.lastAmbientThunderAt>11500){
   amb.lastAmbientThunderAt=now+Math.random()*5500;
   if(Math.random()<.6)playThunderSound(.48+rainLevel*.38);
  }
  if((hwyActive+cityActive)>2&&now-amb.lastPassAt>(cityActive>10?1650:2800)){
   amb.lastPassAt=now;
   if(Math.random()<.55&&waitingCars<cityActive*.75)playPassingCarSound(zoomPresence);
  }
 }
}
function playRainDrop(intensity=.5){
 const ctx=ensureAudioEngine();
 if(!ctx||audioState.muted)return;
 const t=ctx.currentTime;
 const osc=ctx.createOscillator(),g=ctx.createGain(),f=ctx.createBiquadFilter();
 const base=950+Math.random()*1350;
 osc.type='sine';
 osc.frequency.setValueAtTime(base,t);
 osc.frequency.exponentialRampToValueAtTime(base*1.45,t+.038);
 f.type='bandpass';f.frequency.value=base*1.2;f.Q.value=2.5;
 const vol=(.008+Math.random()*.014)*Math.min(1.2,.45+intensity);
 g.gain.setValueAtTime(.0001,t);
 g.gain.linearRampToValueAtTime(vol,t+.004);
 g.gain.exponentialRampToValueAtTime(.0001,t+.045);
 osc.connect(f);f.connect(g);g.connect(audioState.comp);
 osc.start(t);osc.stop(t+.055);
}
function playPassingCarSound(presence=1){
 const ctx=ensureAudioEngine();
 if(!ctx||audioState.muted||!audioState.pinkBuf)return;
 const t=ctx.currentTime,dur=.68+Math.random()*.42;
 const src=ctx.createBufferSource();src.buffer=audioState.pinkBuf;
 const f=ctx.createBiquadFilter();f.type='bandpass';f.Q.value=1.6;
 const fStart=260+Math.random()*120,fPeak=520+Math.random()*180;
 f.frequency.setValueAtTime(fStart,t);
 f.frequency.exponentialRampToValueAtTime(fPeak,t+dur*.42);
 f.frequency.exponentialRampToValueAtTime(fStart*.68,t+dur);
 const g=ctx.createGain(),vol=.026*presence;
 g.gain.setValueAtTime(.0001,t);
 g.gain.linearRampToValueAtTime(vol,t+dur*.42);
 g.gain.exponentialRampToValueAtTime(.0001,t+dur);
 src.connect(f);f.connect(g);g.connect(audioState.comp);
 src.start(t,Math.random()*2);src.stop(t+dur+.04);
}
function updateMuteUI(){
 const btn=$('#mute-btn');
 if(btn){btn.textContent=audioState.muted?'🔇':'🔊';btn.classList.toggle('muted',audioState.muted);btn.title=audioState.muted?'Unmute sound effects':'Mute sound effects'}
}
function setAudioMuted(muted){
 audioState.muted=Boolean(muted);
 localStorage.setItem('aftershock-muted',audioState.muted?'1':'0');
 if(audioState.master&&audioState.ctx)audioState.master.gain.setTargetAtTime(audioState.muted?0:.82,audioState.ctx.currentTime,.02);
 updateMuteUI();
}
function playTone(f1,f2,dur,type='sine',gainVal=.12,delay=0,filterFreq=0){
 const ctx=ensureAudioEngine();
 if(!ctx||audioState.muted)return;
 const t=ctx.currentTime+delay;
 const osc=ctx.createOscillator(),g=ctx.createGain();
 osc.type=type;
 osc.frequency.setValueAtTime(Math.max(20,f1),t);
 if(f2&&f2!==f1)osc.frequency.exponentialRampToValueAtTime(Math.max(20,f2),t+dur);
 g.gain.setValueAtTime(.0001,t);
 g.gain.linearRampToValueAtTime(gainVal,t+Math.min(.018,dur*.22));
 g.gain.exponentialRampToValueAtTime(.0001,t+dur);
 if(filterFreq>0){
  const flt=ctx.createBiquadFilter();flt.type='lowpass';flt.frequency.value=filterFreq;
  osc.connect(flt);flt.connect(g);
 }else osc.connect(g);
 g.connect(audioState.comp);
 osc.start(t);osc.stop(t+dur+.025);
}
function playNoiseBurst(kind,filterType,f1,f2,dur,gainVal=.14,q=1,delay=0,loop=false){
 const ctx=ensureAudioEngine();
 if(!ctx||audioState.muted)return null;
 const buf=kind==='brown'?audioState.brownBuf:kind==='pink'?audioState.pinkBuf:audioState.whiteBuf;
 if(!buf)return null;
 const t=ctx.currentTime+delay;
 const src=ctx.createBufferSource();src.buffer=buf;src.loop=loop;
 const filter=ctx.createBiquadFilter();filter.type=filterType;filter.Q.value=q;
 filter.frequency.setValueAtTime(Math.max(25,f1),t);
 if(f2&&f2!==f1)filter.frequency.exponentialRampToValueAtTime(Math.max(25,f2),t+dur);
 const g=ctx.createGain();
 g.gain.setValueAtTime(.0001,t);
 g.gain.linearRampToValueAtTime(gainVal,t+Math.min(.06,dur*.22));
 g.gain.exponentialRampToValueAtTime(.0001,t+dur);
 src.connect(filter);filter.connect(g);g.connect(audioState.comp);
 src.start(t,Math.random()*1.5);src.stop(t+dur+.05);
 return{src,filter,gain:g};
}
function playThunderSound(intensity=1){
 const now=performance.now();
 if(now-(audioState.lastSfxAt.thunder||0)<700)return;
 audioState.lastSfxAt.thunder=now;
 playNoiseBurst('white','highpass',1100,480,.14,.09*intensity,.7,0,false);
 playNoiseBurst('pink','bandpass',320,95,.55,.16*intensity,.9,.04,true);
 playNoiseBurst('brown','lowpass',195,42,2.7,.34*intensity,.95,.09,true);
 playNoiseBurst('brown','lowpass',130,36,1.9,.2*intensity,.85,.85,true);
 playTone(62,29,1.5,'triangle',.16*intensity,.08);
}
function playSfx(name,extra=''){
 const now=performance.now();
 const throttle=name==='collapse'||name==='damage'||name==='splash'?115:name==='horn'?3800:name==='click'?40:0;
 if(throttle&&now-(audioState.lastSfxAt[name]||0)<throttle)return;
 audioState.lastSfxAt[name]=now;
 if(audioState.muted)return;
 if(name==='click'){playTone(680,920,.04,'triangle',.06)}
 else if(name==='rotate'){playTone(380,620,.048,'triangle',.065);playNoiseBurst('white','bandpass',2200,1400,.025,.03,2)}
 else if(name==='place'){
  // Heavy foundation thud + masonry/nail-gun impact + building-specific accent
  playTone(96,36,.16,'sine',.2);
  playNoiseBurst('brown','lowpass',340,95,.13,.16,1.1,0);
  playNoiseBurst('white','bandpass',1850,900,.032,.075,1.8,.018);
  playNoiseBurst('pink','bandpass',760,320,.09,.065,1.2,.04);
  if(extra==='intel'){[523,659,784,1046].forEach((f,i)=>playTone(f,f,.18,'triangle',.075,.04+i*.045))}
  else if(extra==='market'){[440,554,659].forEach((f,i)=>playTone(f,f,.15,'triangle',.075,.04+i*.04))}
  else playTone(460,690,.09,'triangle',.055,.045);
 }
 else if(name==='level'){
  // Earthmoving scrape + diesel thump
  playNoiseBurst('pink','bandpass',420,140,.18,.13,1.2,0);
  playNoiseBurst('brown','lowpass',220,75,.16,.15,.9,.01);
  playTone(62,48,.14,'sawtooth',.045,0,260);
 }
 else if(name==='levelChunk'){
  playNoiseBurst('pink','bandpass',520,135,.42,.18,1.1,0);
  playNoiseBurst('brown','lowpass',250,68,.44,.22,.9,.02);
  playTone(58,42,.36,'sawtooth',.055,0,240);
  [392,494,587].forEach((f,i)=>playTone(f,f,.16,'triangle',.065,.12+i*.055));
 }
 else if(name==='pickup'){playTone(240,420,.09,'triangle',.08);playNoiseBurst('pink','bandpass',900,1400,.06,.04,1.5)}
 else if(name==='move'){playTone(115,44,.13,'sine',.17);playNoiseBurst('brown','lowpass',320,90,.1,.13,1);playNoiseBurst('white','bandpass',1600,850,.03,.05,1.6,.02)}
 else if(name==='remove'){playNoiseBurst('brown','lowpass',480,110,.16,.15,1);playNoiseBurst('pink','bandpass',1350,420,.12,.09,1.2,.02);playTone(987,1480,.14,'sine',.075,.08)}
 else if(name==='purchase'){[523,659,784,1046].forEach((f,i)=>playTone(f,f,.22,'sine',.09,i*.06))}
 else if(name==='repair'){
  playNoiseBurst('white','bandpass',2800,1900,.03,.055,2.5,0);
  playNoiseBurst('white','bandpass',3100,2100,.03,.05,2.5,.065);
  playTone(540,780,.07,'triangle',.065,.09);
  playTone(784,1046,.16,'sine',.08,.14);
 }
 else if(name==='coin'){playTone(1046,1318,.11,'sine',.08);playTone(1318,1760,.16,'sine',.075,.07)}
 else if(name==='error'){playTone(190,140,.1,'sawtooth',.05,0,650);playTone(160,115,.12,'sawtooth',.045,.11,600)}
 else if(name==='goal'){[523,659,784,1046].forEach((f,i)=>playTone(f,f*1.015,.26,'triangle',.085,i*.08))}
 else if(name==='collapse'){
  playTone(88,26,.42,'triangle',.24);
  playNoiseBurst('brown','lowpass',520,75,.48,.28,.85);
  playNoiseBurst('pink','bandpass',1450,360,.26,.14,1.1,.03);
 }
 else if(name==='damage'){
  playTone(130,52,.18,'sawtooth',.075,0,720);
  playNoiseBurst('pink','bandpass',1500,380,.18,.14,1.2);
 }
 else if(name==='splash'){
  playNoiseBurst('pink','bandpass',1900,540,.28,.14,.85);
  playNoiseBurst('brown','lowpass',340,120,.22,.11,.9,.02);
 }
 else if(name==='horn'){
  const r=Math.random();
  if(r<.34){
   // Deep Indian truck / bus dual air horn
   playTone(185,183,.22,'sawtooth',.042,0,920);
   playTone(233,231,.22,'sawtooth',.038,0,980);
  }else if(r<.72){
   // Warm sedan dual-tone honk
   playTone(392,390,.11,'sawtooth',.036,0,1250);
   playTone(494,492,.13,'sawtooth',.034,.08,1350);
  }else{
   // Quick scooter / auto double-pip
   playTone(622,618,.075,'sawtooth',.028,0,1500);
   playTone(622,618,.085,'sawtooth',.028,.11,1500);
  }
 }
 else if(name==='modal'){playTone(420,560,.07,'sine',.045)}
}
function playEvacuationAlarm(){
 const ctx=ensureAudioEngine();
 if(!ctx||audioState.muted)return;
 playTone(520,840,.38,'sawtooth',.055,0,1400);
 playTone(840,510,.38,'sawtooth',.05,.38,1400);
 playTone(740,740,.14,'triangle',.04,.1);
}
function playDisasterAudio(type){
 const ctx=ensureAudioEngine();
 if(!ctx||audioState.muted)return;
 try{
  const dur=type==='quake'?6.3:type==='tsunami'?7.7:7.1;
  if(type==='rain'){
   playNoiseBurst('pink','bandpass',1150,1450,dur,.2,.5,0,true);
   playNoiseBurst('brown','lowpass',360,240,dur,.22,.8,0,true);
   playThunderSound(1.05);
  }else if(type==='quake'){
   playNoiseBurst('brown','lowpass',90,185,dur,.38,.95,0,true);
   playNoiseBurst('pink','bandpass',280,120,dur*.85,.14,1.1,.2,true);
   playTone(40,31,dur,'triangle',.22,0);
   playTone(55,38,dur*.9,'sine',.17,.25);
  }else if(type==='tsunami'){
   [0,.45].forEach(d=>{playTone(460,620,.26,'triangle',.08,d,1300);playTone(620,460,.18,'triangle',.065,d+.24,1300)});
   playNoiseBurst('brown','lowpass',150,720,dur*.55,.3,.85,.35,true);
   playNoiseBurst('pink','bandpass',380,1080,dur*.65,.22,.65,.55,true);
   playNoiseBurst('brown','lowpass',520,120,dur*.45,.24,.8,dur*.52,true);
  }
 }catch{}
}
function spawnDisasterDebris(x,y,z,type,count=10){
 if(!effectsGroup||!activeDisaster)return;
 const isWater=type==='tsunami'||type==='rain';
 for(let i=0;i<count;i++){
  const sz=.08+Math.random()*.13;
  const m=isWater&&i%2===0?M.foam:i%3===0?M.concrete:i%2===0?M.rubble:M.roof;
  const piece=new THREE.Mesh(new THREE.BoxGeometry(sz,sz*(.6+Math.random()*.7),sz),m);
  piece.position.set(x+(Math.random()-.5)*.45,y+.2+Math.random()*.45,z+(Math.random()-.5)*.45);
  effectsGroup.add(piece);
  const vx=type==='tsunami'?-(2.5+Math.random()*3.8):(Math.random()-.5)*4.2;
  const vy=2.2+Math.random()*3.8;
  const vz=(Math.random()-.5)*4.2;
  activeDisaster.debris.push({mesh:piece,vx,vy,vz,rx:(Math.random()-.5)*9,ry:(Math.random()-.5)*9,rz:(Math.random()-.5)*9,age:0,life:1.1+Math.random()*.6});
 }
}
function spawnDisasterPuff(x,y,z,color='#9e8b70',scale=.32,vy=1.1){
 if(!effectsGroup||!activeDisaster)return;
 const puff=new THREE.Mesh(new THREE.IcosahedronGeometry(scale,1),new THREE.MeshStandardMaterial({color,roughness:.95,transparent:true,opacity:.68,depthWrite:false}));
 puff.position.set(x,y,z);
 effectsGroup.add(puff);
 activeDisaster.puffs.push({mesh:puff,vx:(Math.random()-.5)*.5,vy,vz:(Math.random()-.5)*.5,age:0,life:1.05+Math.random()*.55,startScale:.7});
}
const _CLOUD_LIGHT_TOP=new THREE.Color('#cfdbe6'),_CLOUD_STORM_TOP=new THREE.Color('#4a5b6c');
const _CLOUD_LIGHT_BASE=new THREE.Color('#8697aa'),_CLOUD_STORM_BASE=new THREE.Color('#273340');
function buildStormClouds(){
 const g=new THREE.Group();
 const upperMat=new THREE.MeshStandardMaterial({color:'#8da0b2',roughness:.94,transparent:true,opacity:.9,emissive:'#364b5e',emissiveIntensity:0,depthWrite:false});
 const underMat=new THREE.MeshStandardMaterial({color:'#354350',roughness:.97,transparent:true,opacity:.92,emissive:'#263747',emissiveIntensity:0,depthWrite:false});
 const clouds=[];
 for(let i=0;i<34;i++){
  const c=new THREE.Group();
  const baseScale=1.05+Math.random()*1.35;
  for(let k=0;k<5;k++){
   const isUnder=k<2;
   const rad=.95+Math.random()*.55;
   const puff=new THREE.Mesh(new THREE.IcosahedronGeometry(rad,1),isUnder?underMat:upperMat);
   puff.scale.set(1.65+Math.random()*.35,isUnder?.46:.58,1.25+Math.random()*.25);
   puff.position.set((k-2)*.78,(isUnder?-.18:.2)+Math.random()*.18,(Math.random()-.5)*.85);
   c.add(puff);
  }
  const startY=8.2+Math.random()*3.0;
  c.scale.setScalar(baseScale);
  c.position.set(-34+Math.random()*68,startY,-25+Math.random()*38);
  g.add(c);
  clouds.push({group:c,baseScale,baseY:startY,speed:1.1+Math.random()*1.3,appearAt:(i/34)*.72,phase:Math.random()*Math.PI*2});
 }
 return{group:g,mat:underMat,upperMat,clouds};
}
function updateStormCloudVisuals(cloudsObj,cover,storminess,dt,now,lightningFlash=0){
 const t=now*.001;
 const storm=Math.max(0,Math.min(1,storminess));
 cloudsObj.upperMat.color.copy(_CLOUD_LIGHT_TOP).lerp(_CLOUD_STORM_TOP,storm);
 cloudsObj.mat.color.copy(_CLOUD_LIGHT_BASE).lerp(_CLOUD_STORM_BASE,storm);
 cloudsObj.upperMat.opacity=Math.min(.88,cover*.9);
 cloudsObj.mat.opacity=Math.min(.94,cover*.95);
 cloudsObj.upperMat.emissiveIntensity=lightningFlash*.85;
 cloudsObj.mat.emissiveIntensity=lightningFlash*.98;
 const windMult=.55+storm*.95;
 for(const c of cloudsObj.clouds){
  c.group.position.x+=c.speed*windMult*dt;
  if(c.group.position.x>36)c.group.position.x=-36;
  c.group.position.y=c.baseY+Math.sin(t*.38+c.phase)*.14;
  const localCover=Math.max(0,Math.min(1,(cover-c.appearAt)/.26));
  const edgeFade=Math.max(0,1-Math.pow(Math.max(0,(Math.abs(c.group.position.x)-23)/13),1.5));
  const s=c.baseScale*localCover*edgeFade;
  c.group.visible=s>.04;
  if(c.group.visible)c.group.scale.set(s*(1+storm*.18),s*(.85+storm*.15),s);
 }
}
function buildRainSystem(){
 const count=1900;
 const pos=new Float32Array(count*6);
 const col=new Float32Array(count*6);
 const drops=new Float32Array(count*4);
 const active=new Uint8Array(count);
 const meta=new Float32Array(count*2);
 for(let i=0;i<count;i++){
  const x=(Math.random()-.5)*46,z=(Math.random()-.5)*46,spd=16+Math.random()*11;
  drops[i*4]=x;drops[i*4+1]=-20;drops[i*4+2]=z;drops[i*4+3]=spd;
  meta[i*2]=Math.random();
  meta[i*2+1]=.72+Math.random()*.64;
  const gleam=.8+Math.random()*.22;
  const ci=i*6;
  col[ci]=.84*gleam;col[ci+1]=.94*gleam;col[ci+2]=1.0*gleam;
  col[ci+3]=.40*gleam;col[ci+4]=.60*gleam;col[ci+5]=.80*gleam;
 }
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
 geo.setAttribute('color',new THREE.BufferAttribute(col,3));
 const matRain=new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.68,depthWrite:false});
 const lines=new THREE.LineSegments(geo,matRain);
 lines.frustumCulled=false;
 return{lines,geo,drops,active,meta,count,mat:matRain};
}
function stepRainParticles(rain,intensity,gust,dt,now,onHit){
 const cx=controls?.target?.x||0,cz=controls?.target?.z||0;
 const pos=rain.geo.attributes.position.array,drops=rain.drops,active=rain.active,meta=rain.meta;
 const slant=(.5+intensity*2.4)*(1+gust*.35);
 const spdMult=.68+intensity*.44;
 const streakLen=.36+intensity*.52;
 const frontShift=(rainSim?.frontPhase||0);
 let activeCount=0;
 rain.mat.opacity=.28+intensity*.48;
 for(let i=0;i<rain.count;i++){
  const di=i*4;
  const seed=meta[i*2],lenM=meta[i*2+1];
  const spatialWave=.5+.5*Math.sin((seed+frontShift)*Math.PI*2);
  const thresh=seed*.74+spatialWave*.26;
  const want=intensity>thresh;
  if(!active[i]){
   if(want&&Math.random()<Math.min(1,dt*(3.2+intensity*6.5))){
    active[i]=1;
    drops[di]=(Math.random()-.5)*46;
    drops[di+1]=11.5+Math.random()*4.8;
    drops[di+2]=(Math.random()-.5)*46;
   }else{
    const pi=i*6;
    pos[pi]=0;pos[pi+1]=-999;pos[pi+2]=0;pos[pi+3]=0;pos[pi+4]=-999;pos[pi+5]=0;
    continue;
   }
  }
  activeCount++;
  const windJitter=Math.sin(now*.0025+seed*12)*.18*intensity;
  drops[di]+=(slant+windJitter)*dt;
  drops[di+1]-=drops[di+3]*spdMult*dt;
  const rx=cx+drops[di],ry=drops[di+1],rz=cz+drops[di+2];
  const floorY=Math.max(0,terrainHeight(rx,rz))+.02;
  if(ry<=floorY){
   if(onHit&&Math.abs(drops[di])<19&&Math.abs(drops[di+2])<19)onHit(rx,floorY,rz);
   if(want){
    drops[di]=(Math.random()-.5)*46;
    drops[di+1]=12.0+Math.random()*4.2;
    drops[di+2]=(Math.random()-.5)*46;
   }else{
    active[i]=0;
    const pi=i*6;
    pos[pi]=0;pos[pi+1]=-999;pos[pi+2]=0;pos[pi+3]=0;pos[pi+4]=-999;pos[pi+5]=0;
    continue;
   }
  }
  const nrx=cx+drops[di],nry=drops[di+1],nrz=cz+drops[di+2];
  const sx=(slant*.048)*lenM,sy=streakLen*lenM;
  const pi=i*6;
  pos[pi]=nrx;pos[pi+1]=nry;pos[pi+2]=nrz;
  pos[pi+3]=nrx-sx;pos[pi+4]=nry+sy;pos[pi+5]=nrz-.035*lenM;
 }
 rain.geo.attributes.position.needsUpdate=true;
 return activeCount;
}
function buildRainSplashes(count=52){
 const group=new THREE.Group();
 const geo=new THREE.RingGeometry(.045,.088,12);
 geo.rotateX(-Math.PI/2);
 const items=[];
 for(let i=0;i<count;i++){
  const mat=new THREE.MeshBasicMaterial({color:'#cce9ff',transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false});
  const mesh=new THREE.Mesh(geo,mat);
  mesh.visible=false;
  group.add(mesh);
  items.push({mesh,mat,active:false,age:0,life:.4});
 }
 return{group,items,cursor:0};
}
function spawnAmbientSplash(splashes,x,y,z,intensity){
 if(!splashes||!splashes.items.length)return;
 for(let step=0;step<splashes.items.length;step++){
  const idx=(splashes.cursor+step)%splashes.items.length;
  const sp=splashes.items[idx];
  if(!sp.active){
   splashes.cursor=(idx+1)%splashes.items.length;
   sp.active=true;
   sp.age=0;
   sp.life=.28+Math.random()*.2;
   sp.maxScale=1.6+intensity*1.8+Math.random()*.8;
   sp.mesh.position.set(x,y+.025,z);
   sp.mesh.scale.setScalar(.45);
   sp.mesh.visible=true;
   sp.mat.opacity=.55;
   return;
  }
 }
}
function updateAmbientSplashes(splashes,dt){
 if(!splashes)return 0;
 let alive=0;
 for(const sp of splashes.items){
  if(!sp.active)continue;
  sp.age+=dt;
  const u=sp.age/sp.life;
  if(u>=1){
   sp.active=false;
   sp.mesh.visible=false;
   continue;
  }
  alive++;
  sp.mesh.scale.setScalar(.45+u*sp.maxScale);
  sp.mat.opacity=.52*(1-u);
 }
 return alive;
}
function buildTsunamiWave(){
 const g=new THREE.Group();
 const segX=22,segZ=60,wX=13,wZ=118;
 const geo=new THREE.PlaneGeometry(wX,wZ,segX,segZ);
 geo.rotateX(-Math.PI/2);
 const baseY=new Float32Array(geo.attributes.position.count);
 const pos=geo.attributes.position;
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),z=pos.getZ(i);
  let y=0;
  if(x>=-1.35&&x<0.2){
   const u=(x+1.35)/1.55;
   y=Math.pow(u,1.25)*2.75;
  }else if(x>=0.2){
   const u=(x-0.2)/(wX*.5-0.2);
   y=2.75*Math.exp(-u*2.4)+.52;
  }
  baseY[i]=y;
  pos.setY(i,y+Math.sin(z*.36)*.14);
 }
 geo.computeVertexNormals();
 const waveMat=new THREE.MeshStandardMaterial({color:'#186585',roughness:.14,metalness:.16,transparent:true,opacity:.91,side:THREE.DoubleSide,flatShading:true});
 const mesh=new THREE.Mesh(geo,waveMat);
 g.add(mesh);
 const foamGeo=new THREE.IcosahedronGeometry(.42,1);
 const foamPuffs=[];
 for(let i=0;i<62;i++){
  const z=-wZ*.5+(i/61)*wZ;
  const f=new THREE.Mesh(foamGeo,M.foam);
  f.scale.set(1.35,.85,1.55);
  f.position.set(.05+(Math.random()-.5)*.45,2.55+(Math.random()-.5)*.22,z);
  g.add(f);
  foamPuffs.push({mesh:f,baseZ:z,phase:i*.55});
 }
 g.position.set(62,0,-12);
 return{group:g,geo,baseY,foamPuffs,mat:waveMat};
}
function buildFloodSheet(color='#2a667d'){
 const geo=new THREE.PlaneGeometry(128,118,36,36);
 geo.rotateX(-Math.PI/2);
 const floodMat=new THREE.MeshStandardMaterial({color,roughness:.18,metalness:.14,transparent:true,opacity:.74,flatShading:true});
 const mesh=new THREE.Mesh(geo,floodMat);
 mesh.position.set(126,-.35,-12);
 return{mesh,geo,mat:floodMat};
}
function finishActiveDisaster(){
 if(!activeDisaster)return;
 const ad=activeDisaster;
 const d=ad.def,s=ad.stats;
 for(const c of ad.collapsing){
  setBuildingStatus(c.b,'destroyed',ad.type);
 }
 activeDisaster=null;
 effectsGroup?.clear();
 disasterShake.set(0,0,0);
 const world=$('#world');
 world?.querySelector('#disaster-vignette')?.remove();
 const banner=$('#event-banner');
 if(banner){banner.textContent='';banner.classList.add('hidden')}
 const {casualties,departures,damage,buildingLoss,sheltered=0,survived=0,survivalRate=100}=ad.summary;
 const popBefore=ad.popBefore??state.population;
 for(let i=cityPeople.length-1;i>=0;i--){
  if(cityPeople[i].mode==='sheltered'){peopleGroup?.remove(cityPeople[i].mesh);cityPeople.splice(i,1)}
 }
 const lostTotal=Math.min(state.population,casualties+departures);
 if(lostTotal>0){
  const vDrop=Math.min(state.visitors,Math.ceil(lostTotal*.5));
  state.visitors-=vDrop;
  state.residents=Math.max(0,state.residents-(lostTotal-vDrop));
  state.population=state.residents+state.visitors;
 }
 state.deaths+=casualties;
 state.survived+=survived;
 state.lastEvaluation={type:ad.type,name:d.name,popBefore,sheltered,survived,casualties,survivalRate};
 state.departures+=departures;
 state.trust=Math.max(0,state.trust-casualties*.35-departures*.12+(sheltered>0&&casualties===0?4:0));
 state.disasters++;
 state.score+=Math.round(s.resilience*1.5+(survivalRate>=90?50:0));
 state.damaged+=damage;
 state.day+=7;
 if(ad.type==='rain'||ad.type==='tsunami'){
  for(const b of state.buildings.values()){
   if(b.status==='destroyed')continue;
   if(ad.type==='rain'&&b.isDrained)continue;
   const depthTarget=ad.type==='tsunami'?(b.isDrained?.36:.78):.58;
   b.waterDepth=Math.max(b.waterDepth||0,depthTarget);
   b.floodDays=0;
  }
  if(ad.type==='tsunami')toast('🌊 Tsunami left floodwater in the city! Click ▤ Storm Nala / 💧 Pump to play Drainage Game & clear water fast!',4200);
 }
 state.nextDisaster=ad.type==='rain'?'quake':ad.type==='quake'?'tsunami':'rain';
 state.disasterDay=state.day+30;
 updateDayNightLighting(performance.now(),true);
 updateUI();
 syncPuddleAndUtilityMeshes(performance.now());
 refreshCampaignGoals();
 intelBonusTracker.onWaveCleared(survivalRate);
 syncAchievementTelemetry({isWaveComplete:true,citizenSafety:survivalRate,statusText:`WAVE ${state.disasters} CLEARED`});
 if(checkWinLoss(true))return;
 showDisasterReport(d,ad.summary);
}
function beginDisasterImpact(ad,now){
 ad.phase='impact';
 ad.startTime=now;
 ad.lastFrame=now;
 const total3D=Math.max(1,cityPeople.length);
 const sheltered3D=cityPeople.filter(p=>p.mode==='sheltered').length;
 const popBefore=ad.popBefore;
 const sheltered=ad.shelters.length>0&&popBefore>0
  ?Math.min(popBefore,ad.totalShelterCap,Math.round(popBefore*(sheltered3D/total3D)))
  :0;
 const exposed=Math.max(0,popBefore-sheltered);
 const s=ad.stats;
 const hospitalMitigation=Math.min(.48,(s.counts.hospital||0)*.12+(s.resilience||0)*.0025);
 const baseRate=ad.type==='tsunami'?.42:ad.type==='quake'?.34:.30;
 let casualties=0;
 if(exposed>0){
  const rawFromHomes=Math.round((ad.rawHomeCasualties||0)*(exposed/Math.max(1,popBefore)));
  casualties=Math.max(
   (ad.summary.buildingLoss>0||ad.summary.damage>0||ad.type==='tsunami')?Math.min(exposed,Math.max(1,Math.round(exposed*.12))):0,
   Math.round((exposed*baseRate+rawFromHomes)*(1-hospitalMitigation))
  );
  casualties=Math.min(exposed,Math.max(0,casualties));
 }
 const departures=Math.min(Math.max(0,popBefore-casualties),Math.round((popBefore-casualties)*(.04+ad.summary.damage*.004+ad.summary.buildingLoss*.01)));
 const survived=Math.max(0,popBefore-casualties);
 const survivalRate=popBefore>0?Math.round((survived/popBefore)*100):100;
 ad.summary={...ad.summary,sheltered,exposed,survived,casualties,departures,survivalRate};
 ad.markedCasualties=casualties>0;

 const unshelteredPeople=cityPeople.filter(p=>p.mode!=='sheltered');
 const drownTarget=casualties>0&&unshelteredPeople.length>0
  ?Math.min(unshelteredPeople.length,Math.max(1,Math.round(unshelteredPeople.length*(casualties/Math.max(1,exposed)))))
  :0;
 for(let i=0;i<unshelteredPeople.length;i++){
  const cp=unshelteredPeople[i];
  cp.mode='panic';
  cp.markedCasualty=i<drownTarget;
  if(ad.type==='tsunami')cp.target={x:Math.max(-22,cp.mesh.position.x-8),z:cp.mesh.position.z+(Math.random()-.5)*4};
  else cp.target=pickCityWalkPoint();
 }

 effectsGroup?.clear();
 ad.beacons=[];
 if(ad.type==='rain'){
  ad.clouds=buildStormClouds();
  ad.rain=buildRainSystem();
  ad.flood=buildFloodSheet('#285e74');
  ad.flood.mesh.position.x=0;
  effectsGroup.add(ad.clouds.group,ad.rain.lines,ad.flood.mesh);
 }else if(ad.type==='tsunami'){
  ad.wave=buildTsunamiWave();
  ad.flood=buildFloodSheet('#1e6e8f');
  ad.waveX=62;
  ad.flood.mesh.position.x=ad.waveX+64.6;
  effectsGroup.add(ad.wave.group,ad.flood.mesh);
 }
 const banner=$('#event-banner');
 if(banner){banner.textContent=ad.def.banner;banner.classList.remove('hidden','evac')}
 const vig=$('#world')?.querySelector('#disaster-vignette');
 if(vig)vig.className=`disaster-vignette ${ad.type}`;
 playDisasterAudio(ad.type);
 toast(`${ad.def.icon} ${ad.def.name} striking the city! (${sheltered}/${popBefore} sheltered)`,3200);
}
function updateActiveDisaster(now){
 if(!activeDisaster||activeDisaster.completed)return;
 const ad=activeDisaster;
 const dt=Math.min(.06,Math.max(.001,(now-ad.lastFrame)/1000));
 ad.lastFrame=now;
 const t=now*.001;
 if(ad.phase==='warning'){
  const warnElapsed=now-ad.warningStart;
  const remMs=Math.max(0,ad.warningDuration-warnElapsed);
  const remSec=Math.max(1,Math.ceil(remMs/1000));
  ad.skyWeight=Math.min(.28,(warnElapsed/ad.warningDuration)*.28);
  const sheltered3D=cityPeople.filter(p=>p.mode==='sheltered').length;
  const total3D=cityPeople.length;
  const banner=$('#event-banner');
  if(banner){
   banner.classList.remove('hidden');
   banner.classList.add('evac');
   banner.textContent=ad.shelters.length>0
    ?`🚨 EVACUATION ALARM · ${ad.def.name.toUpperCase()} IN ${remSec}s · ${sheltered3D}/${total3D} INSIDE SAFE SHELTERS`
    :`🚨 EVACUATION ALARM · ${ad.def.name.toUpperCase()} IN ${remSec}s · NO SAFE SHELTER BUILT!`;
  }
  if(now-ad.lastAlarmAt>=1050){
   ad.lastAlarmAt=now;
   playEvacuationAlarm();
  }
  if(ad.beacons){
   for(const bMesh of ad.beacons){
    const pulse=1+Math.sin(t*8)*.16;
    bMesh.scale.set(pulse,1,pulse);
   }
  }
  if(warnElapsed>=ad.warningDuration){
   beginDisasterImpact(ad,now);
  }
  return;
 }
 const elapsed=now-ad.startTime;
 const p=Math.min(1,elapsed/ad.duration);
 ad.skyWeight=p<.14?p/.14:p>.84?Math.max(0,(1-p)/.16):1;
 disasterShake.set(0,0,0);

 if(ad.type==='rain'){
  ad.floodLevel=p<.22?-.15+(p/.22)*.24:p<.75?.09+Math.sin(((p-.22)/.53)*Math.PI*.5)*.26:.35-((p-.75)/.25)*.55;
  if(ad.flood){
   ad.flood.mesh.position.y=ad.floodLevel;
   const fPos=ad.flood.geo.attributes.position;
   for(let i=0;i<fPos.count;i++){const x=fPos.getX(i),z=fPos.getZ(i);fPos.setY(i,Math.sin(x*.45+t*3.6)*.035+Math.cos(z*.5+t*2.9)*.03)}
   fPos.needsUpdate=true;
  }
  if(ad.clouds){
   const fade=p<.15?p/.15:p>.84?(1-p)/.16:1;
   updateStormCloudVisuals(ad.clouds,fade,1,dt,now,ad.lightningFlash);
  }
  if(ad.rain){
   const fade=p<.1?p/.1:p>.86?(1-p)/.14:1;
   stepRainParticles(ad.rain,fade,Math.sin(t*.7)*.45,dt,now,(rx,floorY,rz)=>{
    if(Math.random()<.03&&ad.floodLevel>-.05&&p<.86)spawnWaterSplash(rx,Math.max(floorY,ad.floodLevel+.02),rz);
   });
  }
  if(ad.lightningFlash>0)ad.lightningFlash=Math.max(0,ad.lightningFlash-dt*5.5);
  else if(p>.12&&p<.82&&Math.random()<dt*.55){ad.lightningFlash=1;playThunderSound(1);disasterShake.set((Math.random()-.5)*.08,.04,(Math.random()-.5)*.08)}
 }else if(ad.type==='quake'){
  const env=p<.12?p/.12:p>.82?(1-p)/.18:1;
  const aftershock=Math.abs(Math.sin(p*Math.PI*2.4));
  const amp=(.14+.22*aftershock)*env;
  disasterShake.set((Math.random()-.5)*amp*2,(Math.random()-.5)*amp*.9,(Math.random()-.5)*amp*2);
  if(terrainMesh)terrainMesh.position.y=Math.sin(t*44)*.025*env;
  for(const b of state.buildings.values()){
   if(b.status!=='operational'||!b.mesh||isDisasterImmune(b))continue;
   b.mesh.rotation.z=Math.sin(t*32+b.c)*.045*env;
   b.mesh.rotation.x=Math.cos(t*28+b.r)*.035*env;
  }
  if(p<.8&&Math.random()<dt*4.5){
   const rx=(Math.random()-.5)*14,rz=(Math.random()-.5)*12-2;
   spawnDisasterPuff(rx,terrainHeight(rx,rz)+.15,rz,'#b29978',.28+Math.random()*.22,1.25);
   if(Math.random()<.4){
    const ring=new THREE.Mesh(new THREE.RingGeometry(.2,.42,20),new THREE.MeshBasicMaterial({color:'#e8be7d',transparent:true,opacity:.72,side:THREE.DoubleSide,depthWrite:false}));
    ring.rotation.x=-Math.PI/2;ring.position.set(rx,terrainHeight(rx,rz)+.05,rz);
    effectsGroup.add(ring);ad.rings.push({mesh:ring,age:0,life:.8,maxScale:5.5});
   }
  }
  if(ad.markedCasualties&&p>=.28){
   for(const cp of cityPeople)if(cp.markedCasualty&&(cp.mode==='walk'||cp.mode==='panic')){cp.mode='falling';cp.timer=0}
  }
 }else if(ad.type==='tsunami'){
  // Continuous one-way tsunami sweep from deep ocean (x=62) all the way past the far west end (x=-62)
  ad.waveX=62-p*124;
  ad.waveAmp=p<.12?(.42+(p/.12)*.63):p>.88?Math.max(.35,1-(p-.88)/.12):1.05;
  ad.floodLevel=ad.waveX<=50?.52*Math.min(1,ad.waveAmp):-.35;
  if(ad.wave){
   ad.wave.group.position.x=ad.waveX;
   ad.wave.group.scale.y=Math.max(.08,ad.waveAmp);
   const wPos=ad.wave.geo.attributes.position;
   for(let i=0;i<wPos.count;i++){const z=wPos.getZ(i);wPos.setY(i,ad.wave.baseY[i]+Math.sin(z*.42+t*6)*.14)}
   wPos.needsUpdate=true;
   for(const f of ad.wave.foamPuffs){
    f.mesh.position.y=2.52+Math.sin(t*8+f.phase)*.18;
    f.mesh.position.x=.05+Math.cos(t*7+f.phase)*.24;
   }
   if(ad.waveAmp>.45&&Math.random()<dt*26){
    const sz=-12+(Math.random()-.5)*66;
    spawnWaterSplash(ad.waveX-.7,Math.max(.05,terrainHeight(ad.waveX,sz)+.08),sz);
   }
   disasterShake.set(Math.sin(t*22)*.055*ad.waveAmp,Math.cos(t*18)*.035*ad.waveAmp,0);
  }
  if(ad.flood){
   ad.flood.mesh.position.y=ad.floodLevel;
   // Anchor flood sheet's left edge right behind the crashing wave crest (never ahead of it!)
   ad.flood.mesh.position.x=ad.waveX+64.6;
   const fPos=ad.flood.geo.attributes.position;
   for(let i=0;i<fPos.count;i++){const x=fPos.getX(i),z=fPos.getZ(i);fPos.setY(i,Math.sin(x*.4+t*4.5)*.05+Math.cos(z*.45+t*3.5)*.04)}
   fPos.needsUpdate=true;
  }
 }

 for(const item of ad.plan){
  if(item.triggered)continue;
  const hit=ad.type==='tsunami'?ad.waveX<=item.x:p>=item.t;
  if(!hit)continue;
  item.triggered=true;
  const wp=worldPos(item.b.c,item.b.r),gy=terrainHeight(wp.x,wp.z);
  if(item.targetStatus==='destroyed'){
   playSfx('collapse');
   if(ad.type==='tsunami'||ad.type==='rain'){spawnWaterSplash(wp.x,Math.max(.08,gy+.15),wp.z);playSfx('splash')}
   spawnDisasterDebris(wp.x,gy,wp.z,ad.type,12);
   spawnDisasterPuff(wp.x,gy+.3,wp.z,ad.type==='quake'?'#9b866d':'#44515c',.42,1.45);
   ad.collapsing.push({b:item.b,startY:gy,startTime:now,duration:520,tiltX:(Math.random()-.5)*.9,tiltZ:ad.type==='tsunami'?.85:(Math.random()>.5?1:-1)*.85});
  }else if(item.targetStatus==='damaged'){
   playSfx('damage');
   if(ad.type==='tsunami')playSfx('splash');
   setBuildingStatus(item.b,'damaged',ad.type);
   spawnDisasterDebris(wp.x,gy,wp.z,ad.type,5);
   spawnDisasterPuff(wp.x,gy+.35,wp.z,'#555c63',.28,1.1);
   ad.smokeSites.push({x:wp.x,y:gy+.45,z:wp.z});
  }
 }

 for(let i=ad.collapsing.length-1;i>=0;i--){
  const c=ad.collapsing[i];
  const cp=Math.min(1,(now-c.startTime)/c.duration);
  if(c.b.mesh){
   c.b.mesh.position.y=c.startY-cp*.32;
   c.b.mesh.scale.y=Math.max(.18,1-cp*.82);
   c.b.mesh.rotation.x=c.tiltX*cp;
   c.b.mesh.rotation.z=c.tiltZ*cp;
  }
  if(cp>=1){
   setBuildingStatus(c.b,'destroyed',ad.type);
   ad.collapsing.splice(i,1);
  }
 }

 if(ad.smokeSites.length&&p<.92&&Math.random()<dt*4){
  const site=ad.smokeSites[Math.floor(Math.random()*ad.smokeSites.length)];
  spawnDisasterPuff(site.x,site.y,site.z,'#484f56',.22,1.15);
 }

 for(let i=ad.debris.length-1;i>=0;i--){
  const d=ad.debris[i];
  d.age+=dt;
  d.vy-=16*dt;
  d.mesh.position.x+=d.vx*dt;
  d.mesh.position.y+=d.vy*dt;
  d.mesh.position.z+=d.vz*dt;
  const floor=Math.max(0,terrainHeight(d.mesh.position.x,d.mesh.position.z))+.04;
  if(d.mesh.position.y<floor){d.mesh.position.y=floor;d.vy=-d.vy*.35;d.vx*=.65;d.vz*=.65}
  d.mesh.rotation.x+=d.rx*dt;d.mesh.rotation.y+=d.ry*dt;d.mesh.rotation.z+=d.rz*dt;
  if(d.age>=d.life){effectsGroup.remove(d.mesh);ad.debris.splice(i,1)}
 }

 for(let i=ad.puffs.length-1;i>=0;i--){
  const u=ad.puffs[i];
  u.age+=dt;const up=u.age/u.life;
  u.mesh.position.x+=u.vx*dt;u.mesh.position.y+=u.vy*dt;u.mesh.position.z+=u.vz*dt;
  u.mesh.scale.setScalar(u.startScale+up*1.9);
  u.mesh.material.opacity=.68*(1-up);
  if(up>=1){effectsGroup.remove(u.mesh);ad.puffs.splice(i,1)}
 }

 for(let i=ad.splashes.length-1;i>=0;i--){
  const sp=ad.splashes[i];
  sp.age+=dt;const up=sp.age/sp.life;
  sp.mesh.scale.setScalar(1+up*3.8);
  sp.mesh.material.opacity=.85*(1-up);
  if(up>=1){effectsGroup.remove(sp.mesh);ad.splashes.splice(i,1)}
 }

 for(let i=ad.rings.length-1;i>=0;i--){
  const r=ad.rings[i];
  r.age+=dt;const up=r.age/r.life;
  r.mesh.scale.setScalar(1+up*r.maxScale);
  r.mesh.material.opacity=.72*(1-up);
  if(up>=1){effectsGroup.remove(r.mesh);ad.rings.splice(i,1)}
 }

 if(p>=1){
  if(terrainMesh)terrainMesh.position.y=0;
  for(const b of state.buildings.values())if(b.status==='operational'&&b.mesh){b.mesh.rotation.x=0;b.mesh.rotation.z=0}
  ad.completed=true;
  finishActiveDisaster();
 }
}
function disaster(type){
 if(state.campaignEnded)return;
 if(activeDisaster&&!activeDisaster.completed){toast('A disaster simulation is already underway.');return}
 const defs={rain:{name:'Extreme Monsoon',icon:'🌧️',day:30,banner:'⛈ EXTREME MONSOON · HEAVY RAINFALL & FLASH FLOODING'},quake:{name:'Earthquake',icon:'〰️',day:30,banner:'〰 EARTHQUAKE ALERT · SEVERE GROUND TREMORS'},tsunami:{name:'Tsunami Surge',icon:'🌊',day:30,banner:'🌊 TSUNAMI SURGE INCOMING · SEEK HIGHER GROUND'}};
 const d=defs[type],s=getStats();
 const paceMult=state.levelConfig?.hazardPaceMultiplier||1;
 const paceSeverityBump=Math.round((paceMult-1)*20);
 const baseHazard=(type==='rain'?44:type==='quake'?48:54)+paceSeverityBump;
 const plan=[];
 let damage=0,rawHomeCasualties=0,buildingLoss=0;
 for(const b of state.buildings.values()){
  if(b.status==='destroyed'||b.status==='damaged'||isDisasterImmune(b))continue;
  const dist=districtAt(b.c,b.r),risk=districtDefs[dist].risk[type]||20;
  let mitigation=0;
  if(type==='rain')mitigation=((s.counts.drain||0)*6+(s.counts.pump||0)*8+(s.counts.wetland||0)*9+(s.counts.park||0)*4+(b.isDrained?(isDrivableRoad(b)?30:12):0));
  if(type==='quake')mitigation=((s.counts.quake||0)*12+(b.id==='hospital'?12:0));
  if(type==='tsunami')mitigation=((s.counts.seawall||0)*11+(s.counts.wetland||0)*8);
  const severity=Math.max(8,Math.round(baseHazard+risk*.55-mitigation-(s.resilience||0)*.12));
  const wp=worldPos(b.c,b.r);
  let targetStatus=null;
  const roadRainMult=type==='rain'&&isDrivableRoad(b)&&b.isDrained?.12:isDrivableRoad(b)?.45:1;
  const destroyChance=severity>=52?Math.min(.42,(severity-44)*.014)*roadRainMult:0;
  const damageChance=severity>=36?Math.min(.55,(severity-28)*.018):0;
  if(Math.random()<destroyChance)targetStatus='destroyed',buildingLoss++;
  else if(Math.random()<damageChance)targetStatus='damaged',damage++;
  if(targetStatus)plan.push({b,targetStatus,x:wp.x,t:.2+Math.random()*.48,triggered:false});
  if(b.id==='home'||b.id==='hotel'){
   const weight=targetStatus==='destroyed'?4.8:targetStatus==='damaged'?2.1:.9;
   rawHomeCasualties+=Math.round((severity/100)*weight);
  }
 }
 if(!plan.length&&state.buildings.size>0&&s.resilience<65){
  const candidate=[...state.buildings.values()].find(b=>b.status==='operational'&&!isDisasterImmune(b)&&b.id!=='road')||[...state.buildings.values()].find(b=>b.status==='operational'&&!isDisasterImmune(b));
  if(candidate){
   const wp=worldPos(candidate.c,candidate.r);
   plan.push({b:candidate,targetStatus:'destroyed',x:wp.x,t:.38,triggered:false});
   buildingLoss++;
  }
 }

 const shelters=[...state.buildings.values()].filter(b=>b.id==='shelter'&&b.status==='operational');
 const totalShelterCap=shelters.length*SHELTER_CAPACITY;
 const popBefore=state.population;
 const shelterFraction=shelters.length>0?(popBefore>0?Math.min(1,totalShelterCap/popBefore):1):0;

 clearPlacementGhost();
 effectsGroup?.clear();
 closeModal();

 const beacons=[];
 for(const sh of shelters){
  const wp=worldPos(sh.c,sh.r),gy=terrainHeight(wp.x,wp.z)+.06;
  const ring=new THREE.Mesh(new THREE.RingGeometry(.52,.66,24),new THREE.MeshBasicMaterial({color:'#5de1d2',transparent:true,opacity:.85,side:THREE.DoubleSide,depthWrite:false}));
  ring.rotation.x=-Math.PI/2;
  ring.position.set(wp.x,gy,wp.z);
  effectsGroup?.add(ring);
  beacons.push(ring);
 }

 if((state.population>0||state.buildings.size>0)&&peopleGroup){
  const wantPeople=popBefore>0?Math.min(34,Math.max(10,Math.round(popBefore/5))):4;
  while(cityPeople.length<wantPeople){
   const mesh=makePersonMesh(Math.floor(Math.random()*12));
   const start=pickHomeOrHotelOrigin();
   mesh.position.set(start.x,.032,start.z);
   peopleGroup.add(mesh);
   cityPeople.push({mesh,target:pickCityWalkPoint(),speed:.85+Math.random()*.45,phase:Math.random()*Math.PI*2,mode:'walk',timer:0,vx:0,vz:0,markedCasualty:false});
  }
  const evacSlots=Math.round(cityPeople.length*shelterFraction);
  for(let i=0;i<cityPeople.length;i++){
   const cp=cityPeople[i];
   cp.mesh.visible=true;
   cp.markedCasualty=false;
   if(i<evacSlots){
    const targetSh=nearestOperationalShelter(cp.mesh.position.x,cp.mesh.position.z,shelters);
    if(targetSh){
     const swp=worldPos(targetSh.c,targetSh.r);
     cp.mode='evacuate';
     cp.target={x:swp.x+(Math.random()-.5)*.18,z:swp.z+(Math.random()-.5)*.18};
     continue;
    }
   }
   cp.mode='panic';
   cp.target=type==='tsunami'
    ?{x:Math.max(-22,cp.mesh.position.x-8),z:cp.mesh.position.z+(Math.random()-.5)*4}
    :pickCityWalkPoint();
  }
 }

 const now=performance.now();
 activeDisaster={
  type,def:d,stats:s,phase:'warning',warningStart:now,warningDuration:5000,lastAlarmAt:now,
  startTime:now,lastFrame:now,duration:Math.round((type==='quake'?6400:type==='tsunami'?7800:7200)/paceMult),
  skyWeight:0,lightningFlash:0,floodLevel:-1,waveX:32,waveAmp:1,
  clouds:null,rain:null,flood:null,wave:null,beacons,
  shelters,totalShelterCap,popBefore,rawHomeCasualties,
  plan,collapsing:[],smokeSites:[],debris:[],puffs:[],splashes:[],rings:[],
  markedCasualties:false,completed:false,
  summary:{sheltered:0,exposed:popBefore,survived:popBefore,casualties:0,departures:0,survivalRate:100,damage,buildingLoss}
 };
 const banner=$('#event-banner');
 if(banner){banner.textContent=`🚨 EVACUATION ALARM · ${d.name.toUpperCase()} IN 5s`;banner.classList.remove('hidden');banner.classList.add('evac')}
 const world=$('#world');
 if(world&&!world.querySelector('#disaster-vignette')){
  const vig=document.createElement('div');
  vig.id='disaster-vignette';
  vig.className='disaster-vignette evac';
  world.appendChild(vig);
 }
 playEvacuationAlarm();
 toast(`🚨 ${d.name} warning! Evacuating citizens to Safe Shelters (5s)...`,3500);
}
function showDisasterReport(d,summary){
 const {sheltered=0,survived=0,casualties=0,departures=0,damage=0,buildingLoss=0,survivalRate=100}=summary||{};
 const grade=survivalRate>=98?'A+ · EXCELLENT EVACUATION':survivalRate>=85?'A · STRONG SHELTER COVERAGE':survivalRate>=65?'B · PARTIAL PROTECTION':survivalRate>=40?'C · HEAVY CASUALTIES':'F · BUILD SAFE SHELTERS!';
 openModal(`${d.icon} ${d.name} // CALAMITY EVALUATION`,`
  <div class="disaster-result">
   <small>CALAMITY SURVIVAL METRIC · ${grade}</small><br>
   <strong>${survivalRate}% SURVIVED</strong>
   <p>${survived.toLocaleString('en-IN')} survived · ${casualties.toLocaleString('en-IN')} died · ${state.population.toLocaleString('en-IN')} remaining</p>
  </div>
  <div class="eval-grid">
   <div><small>SHELTERED SAFE</small><b class="good">${sheltered}</b></div>
   <div><small>SURVIVED</small><b class="good">${survived}</b></div>
   <div><small>CALAMITY DEATHS</small><b class="bad">${casualties}</b></div>
   <div><small>DEPARTED</small><b>${departures}</b></div>
  </div>
  <p>Buildings damaged: <b>${damage}</b> · Buildings destroyed: <b>${buildingLoss}</b></p>
  <div class="damage-list">Safe Shelters and Intel Offices are 100% immune to calamities. Place Safe Shelters near homes so everyone evacuates before impact.</div>
 `, [{label:'VIEW DAMAGE'},{label:'BEGIN RECOVERY',primary:true,run:()=>{checkWinLoss();return true}}]);
}
function showForecast(){const order={rain:{name:'EXTREME MONSOON',icon:'🌧️',text:'Low-lying Riverside land is exposed.'},quake:{name:'EARTHQUAKE WARNING',icon:'〰️',text:'Old Town and dense blocks require seismic protection.'},tsunami:{name:'COASTAL SURGE',icon:'🌊',text:'Coastal homes need walls and shelters.'}};const d=order[state.nextDisaster],base=getStats().resilience,accuracy=state.intelHubBuffs.forecastAccuracyBonus||0,estimate=Math.min(100,Math.round(base*(1+accuracy)));openModal(`${d.icon} ${d.name} // 30-DAY FORECAST`,`<p>${d.text}</p><p>District risk is already visible on the map. Build protection before Day ${state.disasterDay}.</p>${accuracy?'<p class="good">Intel AI Hub forecast accuracy: +25%</p>':''}<div class="forecast-progress"><i style="width:${estimate}%"></i></div><p>Estimated preparation: <b>${estimate}%</b></p>`,[{label:'PREPARE',primary:true,run:()=>true},{label:'TRIGGER TEST',run:()=>{disaster(state.nextDisaster);return true}}])}
function showChunkModal(chunkId){
 const [cx,cz]=chunkId.split(',').map(Number),price=chunkPrice(cx,cz),ring=Math.max(Math.abs(cx),Math.abs(cz));
 if(!isFrontChunkCoords(cx,cz)){
  openModal(`RESTRICTED LAND // ${cx},${cz}`,'<p>This land lies behind the main entry highway. City expansion and purchases are only permitted in front of the road.</p>',[{label:'UNDERSTOOD',primary:true}]);
  return;
 }
 const unlocked=state.unlocked.has(chunkId);
 const uneven=countUnevenInChunk(cx,cz);
 const lvlCost=chunkLevelCost(cx,cz);
 const title=`LAND CHUNK ${cx},${cz} // ${ring===0?'STARTING LAND':'EXPANSION'}`;
 const statusTitle=!unlocked?`₹ ${price.toLocaleString('en-IN')}`:uneven>0?`UNLOCKED · ${uneven} UNEVEN TILES`:'UNLOCKED · LEVEL & READY';
 const statusDesc=!unlocked?'Purchase this land first. Once unlocked, uneven terrain must be leveled before construction.':uneven>0?`This parcel has ${uneven} uneven tiles. Use ⛰ LEVEL (₹${LEVEL_TILE_COST}/tile) or level the whole chunk before building.`:'Every tile in this chunk is leveled and ready for construction.';
 const body=`<p>A 12×12 land parcel containing 144 potential building tiles in front of the highway.</p><p>Distance from the starting chunk: <b>${ring}</b> rings</p><div class="disaster-result"><small>LAND STATUS</small><br><strong>${statusTitle}</strong><p>${statusDesc}</p></div>`;
 const actions=!unlocked
  ?[{label:'CANCEL'},{label:'PURCHASE LAND',primary:true,run:()=>{if(state.money<price){flashInsufficientFunds(price,'land purchase');return false}state.money-=price;state.unlocked.add(chunkId);updateLockedTiles();updateUI();const ctr=chunkWorldCenter(chunkId);spawnSpendFeedback(price,ctr.x,ctr.y,ctr.z);playSfx('purchase');toast(`Land unlocked · level uneven terrain before building (−₹${price.toLocaleString('en-IN')})`);return true}}]
  :uneven>0
   ?[{label:'USE ⛰ LEVEL TOOL',run:()=>{setEditAction('level');return true}},{label:`⛰ LEVEL CHUNK · ₹ ${lvlCost.toLocaleString('en-IN')}`,primary:true,run:()=>levelChunk(chunkId)}]
   :[{label:'CLOSE',primary:true}];
 openModal(title,body,actions);
}
function showDistrictModal(id){const d=districtDefs[id];openModal(`${d.name.toUpperCase()} // LAND ACQUISITION`,`<p>Flood ${d.risk.rain}% · Earthquake ${d.risk.quake}% · Tsunami ${d.risk.tsunami}%</p><p>Purchase this district to expand housing, jobs, and disaster exposure. Development risk is permanent until mitigated with infrastructure.</p><div class="disaster-result"><small>LAND PURCHASE</small><br><strong>₹ ${d.cost.toLocaleString('en-IN')}</strong></div>`,[{label:'CANCEL'},{label:'PURCHASE DISTRICT',primary:true,run:()=>{if(state.money<d.cost){flashInsufficientFunds(d.cost,d.name);return false}state.money-=d.cost;state.unlocked.add(id);updateLockedTiles();updateUI();spawnSpendFeedback(d.cost);playSfx('purchase');toast(`${d.name} unlocked · −₹${d.cost.toLocaleString('en-IN')}`);return true}}])}
function updateLockedTiles(){
 for(const [chunkId,lock] of [...lockOverlays]){
  if(!state.unlocked.has(chunkId))continue;
  groundGroup.remove(lock.overlay,lock.group);
  lockOverlays.delete(chunkId);
 }
 rebuildTerrainMesh();
 refreshChunkBorders();
}
function updateChunkGround(){rebuildTerrainMesh()}
function isDrainageBuilding(b){return Boolean(b&&(b.id==='drain'||b.id==='pump'))}
function hasCityFloodWater(){
 for(const x of state.buildings.values()){
  if(x.status!=='destroyed'&&(x.waterDepth||0)>.08)return true;
 }
 return false;
}
function shouldOpenDrainageMiniGame(b){
 return isDrainageBuilding(b)&&b.status==='operational'&&(!state.waterSolved||(b.waterDepth||0)>.08||hasCityFloodWater());
}
function launchDrainagePipeGame(b){
 if(!b)return;
 const floodedCount=[...state.buildings.values()].filter(x=>x.status!=='destroyed'&&(x.waterDepth||0)>.08).length;
 playSfx('modal');
 state.isDrainagePuzzleOpen=true;
 syncSimulationPauseState();
 openDrainagePipeMiniGame({
  buildingLabel:`${allTools[b.id]?.name||'DRAINAGE'} (${b.c+1}, ${b.r+1})`,
  floodedCount,
  playSound:name=>playSfx(name),
  onClose:()=>{
   state.isDrainagePuzzleOpen=false;
   syncSimulationPauseState();
  },
  onInspect:()=>showBuildingModal(b),
  onSolved:()=>{
   state.waterSolved=true;
   notifyGameTutorial('solve-drain');
   let cleared=0,reduced=0;
   for(const x of state.buildings.values()){
    if(x.status==='destroyed'||(x.waterDepth||0)<=0)continue;
    const dist=Math.max(Math.abs(x.c-b.c),Math.abs(x.r-b.r));
    if(x.isDrained||dist<=8){
     x.waterDepth=0;
     x.floodDays=0;
     cleared++;
    }else{
     x.waterDepth=Math.max(0,(x.waterDepth||0)-.45);
     if(x.waterDepth<.05)x.waterDepth=0;
     x.floodDays=Math.max(0,(x.floodDays||0)*.25);
     reduced++;
    }
   }
   syncPuddleAndUtilityMeshes(performance.now());
   updateUI();
   toast(cleared>0?`💧 Pipe flow connected! Drained ${cleared} tile(s)${reduced>0?` & pumped down ${reduced} more`:''}.`:'💧 Drainage pipe flow connected cleanly!');
   checkWinLoss();
  }
 });
}
function showBuildingModal(b){
 const house=b.id==='home'?houseTypes[b.variant||'small']:null,road=b.id==='road'?roadTypes[b.variant||'auto']:null,name=house?.name||road?.name||allTools[b.id]?.name||b.id.toUpperCase(),repairCost=Math.round((house?.cost||road?.cost||allTools[b.id]?.cost||500)*.35),refund=(b.paidCost??0)+(b.signalCost||0)+(b.lightDecorCost||0);
 const cap=getBuildingCapacity(b),val=getBuildingCityValue(b),isRoad=isDrivableRoad(b);
 const actions=[];
 if(state.mode==='edit'){
  actions.push({label:'⇄ MOVE',run:()=>{beginMoveBuilding(b);return true}});
  actions.push({label:refund>0?`✕ REMOVE · +₹ ${refund.toLocaleString('en-IN')}`:'✕ REMOVE',className:'danger-btn',run:()=>{const res=removeBuilding(key(b.c,b.r),true);toast(res?.refundAmount>0?`Removed ${name} · +₹${res.refundAmount.toLocaleString('en-IN')} refunded`:`Removed ${name} (starter structure)`);return true}});
 }
 if(isRoad&&b.status==='operational'&&b.id!=='roundabout'){
  if(!b.hasSignal){
   actions.push({label:'🚦 ADD SIGNAL · ₹ 350',primary:true,run:()=>{return placeBuilding('signal',b.c,b.r,false)}});
  }else{
   actions.push({label:`✕ REMOVE SIGNAL${b.signalCost>0?` · +₹${b.signalCost}`:''}`,run:()=>{const r=detachSignalFromRoad(b);if(r>0)state.money+=r;playSfx('remove');updateUI();toast('Traffic Signal removed');return true}});
  }
 }
 if(isRoad&&b.hasLightDecor){
  actions.push({label:`✕ REMOVE LIGHT${b.lightDecorCost>0?` · +₹${b.lightDecorCost}`:''}`,run:()=>{const r=detachLightDecorFromRoad(b);if(r>0)state.money+=r;playSfx('remove');updateUI();toast('Road light removed');return true}});
 }
 if(b.status!=='operational')actions.push({label:`REPAIR · ₹ ${repairCost}`,primary:true,run:()=>{if(state.money<repairCost){flashInsufficientFunds(repairCost,'repair');return false}state.money-=repairCost;setBuildingStatus(b,'operational');updateUI();const rp=worldPos(b.c,b.r);spawnSpendFeedback(repairCost,rp.x,terrainHeight(rp.x,rp.z),rp.z);playSfx('repair');toast('Building repaired');return true}});
 if(isDrainageBuilding(b)&&b.status==='operational'){
  actions.push({label:'🔧 PIPE MINI-GAME',primary:true,run:()=>{launchDrainagePipeGame(b);return false}});
 }
 if(!actions.length)actions.push({label:'CLOSE',primary:true});
 const capLine=cap.housing>0?`<p>Housing capacity: <b class="good">+${cap.housing} residents</b></p>`:cap.hotel>0?`<p>Hotel capacity: <b class="good">+${cap.hotel} visitors</b></p>`:'';
 const isIntel=b.id==='intel'||b.id==='model:intel-office';
 const isShelter=b.id==='shelter';
 const immune=isDisasterImmune(b);
 const valLine=`<p>City Value contribution: <b class="good">+${val.toLocaleString('en-IN')}</b>${isIntel?' · <b class="good">+₹2,000 every 3 days</b>':''}</p>${immune?'<p>Calamity protection: <b class="good">IMMUNE TO ALL DISASTERS</b></p>':''}${isShelter?`<p>Evacuation shelter: <b class="good">Protects up to ${SHELTER_CAPACITY} residents during alarms</b></p>`:''}`;
 const uP=b.powerUse||0,uW=b.waterUse||0;
 const utilLine=(uP>0||uW>0||b.id==='power'||b.id==='water')?`<p>Utilities (via road): ⚡ <b class="${b.hasPower?'good':'bad'}">${b.id==='power'?'+50 supply':`${uP} use · ${b.hasPower?'POWERED':b.roadConnected?'LOW POWER':'NO ROAD'}`}</b> · 💧 <b class="${b.hasWater?'good':'bad'}">${b.id==='water'?'+45 supply':`${uW} use · ${b.hasWater?'WATERED':b.roadConnected?'LOW WATER':'NO ROAD'}`}</b></p>`:'';
 const wPct=Math.round((b.waterDepth||0)*100);
 const drainLine=`<p>Drainage: <b class="${b.isDrained?'good':'warn'}">${b.isDrained?'CONNECTED ✓ (Drains water & shields road)':'NONE'}</b>${wPct>5?` · Standing water: <b class="${!b.isDrained&&isRoad?'bad':'warn'}">${wPct}%${isRoad&&!b.isDrained?` (${(b.floodDays||0).toFixed(1)}/1.5d to washout)`:''}</b>`:''}</p>`;
 const rInfo=isRoad?(roadTraffic.get(key(b.c,b.r))||{cars:0,waiting:0,ratio:0}):null;
 const loadPct=rInfo?Math.min(100,Math.round(rInfo.ratio*100)):0;
 const wearPct=Math.round(b.wear||0);
 const signalModes=[['auto','Balanced (4s/4s)'],['ns','N-S Priority'],['ew','E-W Priority']];
 const signalTimingHtml=isRoad&&b.hasSignal?`<p>Signal timing mode:</p><div class="signal-actions">${signalModes.map(([m,lbl])=>`<button type="button" class="signal-chip${(b.signalMode||'auto')===m?' active':''}" data-sig-mode="${m}">${lbl}</button>`).join('')}</div>`:'';
 const trafficLine=isRoad?`<p>Traffic load: <b class="${loadPct>=75?'bad':'good'}">${loadPct}% (${rInfo.cars} cars)</b> · Road wear: <b>${wearPct}%</b></p>${signalTimingHtml}`:'';
 const refundLine=refund>0?`<p>Removal refund: <b class="good">₹ ${refund.toLocaleString('en-IN')} (100%)</b></p>`:`<p>Starter structure · <b>₹ 0 paid</b> (can be moved or removed)</p>`;
 const modeHint=state.mode==='view'?`<p style="color:#8ea6b5">Switch to <b>EDIT</b> mode to move or remove this structure.</p>`:'';
 openModal(`${name.toUpperCase()} // ${b.status.toUpperCase()}`,`<p>District: <b>${districtDefs[b.dist].name}</b></p><p>Tile: ${b.c+1} / ${b.r+1}</p><p>Status: <b>${b.status}</b></p><p>${house?.desc||road?.desc||allTools[b.id]?.desc||''}</p>${capLine}${valLine}${utilLine}${drainLine}${trafficLine}${refundLine}${modeHint}`,actions);
 if(isRoad&&b.hasSignal){
  $('#modal-root').querySelectorAll('[data-sig-mode]').forEach(btn=>btn.onclick=()=>{
   b.signalMode=btn.dataset.sigMode;
   playSfx('click');
   $('#modal-root').querySelectorAll('[data-sig-mode]').forEach(x=>x.classList.toggle('active',x===btn));
   toast(`Signal timing set to ${btn.textContent}`);
  });
 }
}
function replaceModelIfGLB(b){if(b.id.startsWith('model:')){b.mesh.clear();const item=modelCache.catalog?.find(entry=>entry.toolId===b.id);if(item?.roadPart)addRoadPart(b.mesh,item.roadPart);else if(item)addCatalogModel(b.mesh,item.path)}else if(b.id==='home')replaceModel(b.mesh,'home',b.variant||'small');else if(b.id==='road'){b.mesh.clear();addRoadPart(b.mesh,b.resolvedPart||roadTypes[b.variant||'straight']?.part||'Road_Straight')}else if(b.id==='hospital'){b.mesh.clear();replaceModel(b.mesh,'hospital')}}

function closeModal(){clearHousePreviews();clearModelPreviews();$('#modal-root').innerHTML='';if(state.isDrainagePuzzleOpen){state.isDrainagePuzzleOpen=false;syncSimulationPauseState()}}
function openModal(title,body,actions=[]){const root=$('#modal-root');clearHousePreviews();clearModelPreviews();root.innerHTML=`<div class="modal-backdrop"><div class="modal"><div class="modal-head"><h3>${title}</h3><button class="modal-close">×</button></div><div class="modal-body">${body}</div><div class="modal-actions"></div></div></div>`;root.querySelector('.modal-close').onclick=closeModal;root.querySelector('.modal-backdrop').onclick=e=>{if(e.target.classList.contains('modal-backdrop'))closeModal()};actions.forEach((a,i)=>{const button=document.createElement('button');button.textContent=a.label;if(a.primary)button.className='confirm';if(a.className)button.classList.add(a.className);button.onclick=()=>{const close=a.run?a.run():true;if(close!==false)closeModal()};root.querySelector('.modal-actions').append(button)})}
function toast(msg,duration=2600,isBad=false){const t=$('#toast');t.textContent=msg;t.classList.toggle('toast-bad',Boolean(isBad));t.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>{t.classList.remove('show','toast-bad')},duration)}
let housePreviewRenderers=[];
let modelPreviewRenderers=[];
let modelPreviewVersion=0;
const modelThumbCache=new Map();
function drawCachedThumb(canvas,thumbUrl){
 return new Promise(resolve=>{
  const img=new Image();
  img.onload=()=>{const ctx=canvas.getContext('2d');canvas.width=180;canvas.height=118;if(ctx)ctx.drawImage(img,0,0,180,118);resolve()};
  img.onerror=()=>resolve();
  img.src=thumbUrl;
 });
}
function clearHousePreviews(){housePreviewRenderers.forEach(renderer=>renderer.dispose());housePreviewRenderers=[]}
function clearModelPreviews(){modelPreviewVersion++;modelPreviewRenderers.forEach(renderer=>renderer.dispose());modelPreviewRenderers=[]}
function renderHousePreviews(){clearHousePreviews();renderModelPreviews('.house-preview')}
function renderModelPreviews(selector='.model-preview'){
 clearModelPreviews();
 const canvases=[...document.querySelectorAll(selector)];
 if(!canvases.length)return;
 const version=modelPreviewVersion;
 const uncached=[];
 canvases.forEach(canvas=>{
  const thumbKey=canvas.dataset.roadPart?`road:${canvas.dataset.roadPart}`:canvas.dataset.modelPath?`path:${canvas.dataset.modelPath}`:`home:${canvas.dataset.variant||'small'}`;
  const hit=modelThumbCache.get(thumbKey);
  if(hit)drawCachedThumb(canvas,hit);
  else uncached.push({canvas,thumbKey});
 });
 if(!uncached.length)return;
 const host=document.createElement('canvas');host.width=280;host.height=184;
 const prevRenderer=new THREE.WebGLRenderer({canvas:host,antialias:false,alpha:false,powerPreference:'high-performance'});
 prevRenderer.setPixelRatio(1);prevRenderer.setSize(280,184,false);prevRenderer.shadowMap.enabled=false;
 prevRenderer.outputColorSpace=THREE.SRGBColorSpace;prevRenderer.toneMapping=THREE.ACESFilmicToneMapping;prevRenderer.toneMappingExposure=1.08;
 modelPreviewRenderers.push(prevRenderer);
 const previewScene=new THREE.Scene();previewScene.background=new THREE.Color('#102735');
 const hemi=new THREE.HemisphereLight('#eaffff','#547c68',2.25);previewScene.add(hemi);
 const light=new THREE.DirectionalLight('#fff2d5',2.35);light.position.set(-3,5,4);previewScene.add(light);
 const previewCamera=new THREE.PerspectiveCamera(34,280/184,.1,30);
 const defaultCameraPos=new THREE.Vector3(2.5,2.15,3.3),defaultLookAt=new THREE.Vector3(0,.38,0);
 const queue=async()=>{
  let renderedInBatch=0;
  for(const {canvas,thumbKey} of uncached){
   if(version!==modelPreviewVersion||!canvas.isConnected)break;
   const model=canvas.dataset.roadPart
    ?await loadRoadPart(canvas.dataset.roadPart)
    :canvas.dataset.modelPath
     ?await loadCatalogModel(canvas.dataset.modelPath)
     :makeBuilding('home',0,0,canvas.dataset.variant);
   if(version!==modelPreviewVersion||!canvas.isConnected)break;
   if(model){
    if(canvas.dataset.roadPart){previewCamera.position.set(1.35,1.45,1.55);previewCamera.lookAt(0,.02,0)}
    else{previewCamera.position.copy(defaultCameraPos);previewCamera.lookAt(defaultLookAt)}
    previewScene.clear();previewScene.background=new THREE.Color('#102735');previewScene.add(hemi);previewScene.add(light);
    const clone=model.clone(true);
    previewScene.add(clone);
    prevRenderer.render(previewScene,previewCamera);
    const ctx=canvas.getContext('2d');canvas.width=180;canvas.height=118;
    if(ctx)ctx.drawImage(host,0,0,180,118);
    try{modelThumbCache.set(thumbKey,host.toDataURL('image/webp',0.86))}catch{}
   }
   renderedInBatch++;
   if(renderedInBatch%2===0)await new Promise(r=>requestAnimationFrame(r));
  }
  prevRenderer.dispose();
  const idx=modelPreviewRenderers.indexOf(prevRenderer);
  if(idx!==-1)modelPreviewRenderers.splice(idx,1);
 };
 queue();
}

function showHousePicker(){const cards=Object.entries(houseTypes).map(([id,house])=>`<button class="house-choice" data-house="${id}"><canvas class="house-preview" data-model-path="${HOUSE_MODELS[id]}" aria-label="3D preview of ${house.name}"></canvas><span class="house-choice-info"><b>${house.name}</b><small>${house.desc}</small><strong>₹ ${house.cost.toLocaleString('en-IN')}</strong></span></button>`).join('');openModal('CHOOSE A HOUSE','<p>Select a house model to place in your city.</p><div class="house-picker">'+cards+'</div>',[{label:'CANCEL'}]);renderModelPreviews('.house-preview');$('#modal-root').querySelectorAll('[data-house]').forEach(button=>button.onclick=()=>{state.homeVariant=button.dataset.house;state.selected='home';state.buildingRotation=0;setEditAction('add');closeModal();const choice=houseTypes[state.homeVariant];$$('.tool-card').forEach(card=>card.classList.toggle('selected',card.dataset.tool==='home'));updateModeUI();updatePlacementGhost(hoverTile);notifyGameTutorial('select-home');toast(`${choice.name} selected · ₹${choice.cost.toLocaleString('en-IN')}`)})}

function showRoadPicker(){const cards=Object.entries(roadTypes).map(([id,road])=>`<button class="house-choice" data-road="${id}"><canvas class="house-preview road-preview" data-road-part="${road.part}" aria-label="3D preview of ${road.name}"></canvas><span class="house-choice-info"><b>${road.name}</b><small>${road.desc}</small><strong>₹ ${road.cost.toLocaleString('en-IN')}</strong></span></button>`).join('');openModal('CHOOSE A ROAD PART','<p>Select Auto-Connect or any of the 5 individual road pieces to link the highway to your land.</p><div class="house-picker">'+cards+'</div>',[{label:'CANCEL'}]);renderModelPreviews('.road-preview');$('#modal-root').querySelectorAll('[data-road]').forEach(button=>button.onclick=()=>{state.roadVariant=button.dataset.road;state.selected='road';state.buildingRotation=0;setEditAction('add');closeModal();const choice=roadTypes[state.roadVariant];$$('.tool-card').forEach(card=>card.classList.toggle('selected',card.dataset.tool==='road'));updateModeUI();updatePlacementGhost(hoverTile);notifyGameTutorial('select-road');toast(`${choice.name} selected · ₹${choice.cost.toLocaleString('en-IN')}`)})}

function showModelHud(){const catalog=modelCache.catalog||[];if(!catalog.length){openModal('3D MODEL HUD','<p>Loading the Models folder catalog...</p>',[{label:'CLOSE',primary:true}]);return}const categories=[['all','All'],['houses','Houses'],['school','School'],['shops-and-restaurants','Shops'],['town-streets','Town Streets'],['root','Civic / Root']];openModal('3D MODEL HUD // MODELS FOLDER',`<div class="model-hud"><div class="model-hud-toolbar"><input id="model-search" type="search" placeholder="Search 3D models" autocomplete="off"><span id="model-count">${catalog.length} ASSETS</span></div><div class="model-category-tabs">${categories.map(([id,label])=>`<button data-model-category="${id}" class="${id==='all'?'active':''}">${label}</button>`).join('')}</div><div id="model-grid" class="model-grid"></div></div>`,[{label:'CLOSE'}]);let activeCategory='all';const grid=$('#model-grid'),search=$('#model-search');const render=()=>{const query=(search.value||'').trim().toLowerCase();const filtered=catalog.filter(item=>(activeCategory==='all'||item.category===activeCategory)&&(!query||item.name.toLowerCase().includes(query)||item.category.toLowerCase().replaceAll('-',' ').includes(query)));grid.innerHTML=filtered.map(item=>{const id=`model:${item.id}`;const previewAttr=item.roadPart?`data-road-part="${item.roadPart}"`:`data-model-path="${item.path}"`;return `<button class="model-card" data-model-id="${id}"><canvas class="model-preview" ${previewAttr} aria-label="3D preview of ${item.name}"></canvas><span class="model-card-icon">${item.roadPart?'🛣️':item.category==='houses'?'🏠':item.category==='school'?'🎓':item.category==='shops-and-restaurants'?'🏪':'◈'}</span><b>${item.name}</b><small>${item.category.replaceAll('-',' ')}</small><strong>₹ ${allTools[id]?.cost||300}</strong></button>`}).join('')||'<p class="model-empty">No models match this filter.</p>';renderModelPreviews();grid.querySelectorAll('[data-model-id]').forEach(button=>button.onclick=()=>{const id=button.dataset.modelId,item=catalog.find(entry=>`model:${entry.id}`===id);if(!item)return;state.selected=id;state.buildingRotation=0;setEditAction('add');$$('.tool-card').forEach(card=>card.classList.remove('selected'));closeModal();updateModeUI();updatePlacementGhost(hoverTile);toast(`${item.name} selected · ₹ ${allTools[id].cost}`)})};render();search.oninput=render;$('#modal-root').querySelectorAll('[data-model-category]').forEach(button=>button.onclick=()=>{activeCategory=button.dataset.modelCategory;$('#modal-root').querySelectorAll('[data-model-category]').forEach(tab=>tab.classList.toggle('active',tab===button));render()})}

function renderTools(){
 const list=$('#tool-list');list.innerHTML='';
 if(state.tab==='models'){
  const catalog=modelCache.catalog||[];
  const b=document.createElement('button');b.className='model-hud-open';b.style.flex='0 0 auto';
  b.innerHTML=`<span>◈</span><b>OPEN 3D MODEL HUD</b><small>${catalog.length||27} MODELS · 3D PREVIEW &amp; SEARCH</small>`;
  b.onclick=()=>{playSfx('modal');showModelHud()};list.append(b);
  catalog.forEach(item=>{
   const id=`model:${item.id}`,cost=allTools[id]?.cost||item.customCost||item.roadCost||300;
   const card=document.createElement('button');
   card.className=`tool-card${state.selected===id?' selected':''}`;
   card.dataset.tool=id;
   const icon=item.roadPart?'🛣️':item.category==='houses'?'🏠':item.category==='school'?'🎓':item.category==='shops-and-restaurants'?'🏪':'◈';
   card.innerHTML=`<div class="tool-top"><span class="tool-icon">${icon}</span><div class="tool-meta"><b>${item.name}</b><small class="tool-cost">₹ ${cost.toLocaleString('en-IN')}</small></div></div><p class="tool-desc">${item.desc||`3D model · ${item.category.replaceAll('-',' ')}`}</p>`;
   card.onclick=()=>{
    playSfx('click');
    state.selected=id;state.buildingRotation=0;setEditAction('add');
    $$('.tool-card').forEach(x=>x.classList.toggle('selected',x.dataset.tool===id));
    updateModeUI();updatePlacementGhost(hoverTile);
    toast(`${item.name} selected · ₹ ${cost.toLocaleString('en-IN')}`);
   };
   list.append(card);
  });
  return;
 }
 tools[state.tab].forEach(t=>{
  const b=document.createElement('button');
  b.className=`tool-card${state.selected===t[0]?' selected':''}`;
  b.dataset.tool=t[0];
  const costLabel=t[0]==='home'?'Standard':t[0]==='road'?'5 parts':`₹ ${t[3].toLocaleString('en-IN')}`;
  const choosePill=(t[0]==='home'||t[0]==='road')?'<span class="tool-choose-pill">Choose Model</span>':'';
  b.innerHTML=`<div class="tool-top"><span class="tool-icon">${t[1]}</span><div class="tool-meta"><b>${t[2]}</b><small class="tool-cost">${costLabel}</small></div></div><p class="tool-desc">${t[4]}</p>${choosePill}`;
  b.onclick=()=>{
   playSfx('click');
   if(t[0]==='home'){showHousePicker();return}
   if(t[0]==='road'){showRoadPicker();return}
   state.selected=t[0];state.buildingRotation=0;setEditAction('add');
   $$('.tool-card').forEach(x=>x.classList.toggle('selected',x.dataset.tool===t[0]));
   updateModeUI();updatePlacementGhost(hoverTile);
  };
  list.append(b);
 });
}

function addPopulationUI(){const left=$('.left-panel'),right=$('.right-panel'),vitals=$('#city-vitals-panel');if(!$('#district-panel'))left.insertAdjacentHTML('beforeend','<div id="district-panel" class="district-panel"><div class="panel-head"><span>TERRAIN LEVELING</span></div></div>');if(!$('#forecast-panel')){if(vitals)vitals.insertAdjacentHTML('beforebegin','<div id="forecast-panel" class="forecast-panel"></div>');else right.insertAdjacentHTML('beforeend','<div id="forecast-panel" class="forecast-panel"></div>')}if(!$('#population-panel')){if(vitals)vitals.insertAdjacentHTML('beforebegin','<div id="population-panel" class="population-panel"></div>');else right.insertAdjacentHTML('beforeend','<div id="population-panel" class="population-panel"></div>')}if(!$('#campaign-goals'))right.insertAdjacentHTML('afterbegin','<div id="campaign-goals" class="campaign-goals"></div>');if(!$('#trust-stat'))$('.top-stats').insertAdjacentHTML('beforeend','<div id="trust-stat"><small>PUBLIC TRUST</small><b id="trust">55%</b></div>')}

function renderDistricts(){
 const panel=$('#district-panel');if(!panel)return;
 const unlockedChunks=[...state.unlocked].filter(id=>id.includes(',')).map(id=>{
  const [cx,cz]=id.split(',').map(Number);
  return{id,cx,cz,uneven:countUnevenInChunk(cx,cz),lvlCost:chunkLevelCost(cx,cz)};
 }).filter(c=>c.uneven>0).sort((a,b)=>Math.abs(a.cx)+Math.abs(a.cz)-(Math.abs(b.cx)+Math.abs(b.cz)));
 const cards=unlockedChunks.length
  ?unlockedChunks.map(c=>`<div class="district-card unlocked"><h4>● CHUNK ${c.cx},${c.cz}${c.cx===0&&c.cz===0?' · STARTER':''}</h4><p>${c.uneven} uneven tiles remaining</p><button class="purchase" data-level-chunk="${c.id}">⛰ LEVEL WHOLE CHUNK · ₹ ${c.lvlCost.toLocaleString('en-IN')}</button></div>`).join('')
  :`<div class="district-card unlocked"><h4>✓ ALL OWNED LAND FLAT</h4><p>Ready for construction across all unlocked chunks.</p></div>`;
 panel.innerHTML=`<div class="panel-head"><span>TERRAIN LEVELING</span><span>12×12</span></div>${cards}<p class="chunk-hint">Click locked land on the map to purchase it. Use <b>EDIT → ⛰ LEVEL</b> for single tiles.</p>`;
 panel.querySelectorAll('[data-level-chunk]').forEach(b=>b.onclick=()=>levelChunk(b.dataset.levelChunk));
}

function campaignGoals(){const s=getStats();return[{label:'City Value · 10,000',value:s.cityValue.toLocaleString('en-IN'),done:s.cityValue>=10000},{label:'Intel Office · 1+',value:`${s.intelCount}/1`,done:s.intelCount>=1},{label:'Housing & hotel cap · 600',value:s.totalCapacity,done:s.totalCapacity>=600},{label:'Jobs · 500',value:s.jobs,done:s.jobs>=500},{label:'Power · 50%',value:`${s.power}%`,done:s.power>=50},{label:'Connected water · 50%',value:`${s.water}%`,done:state.waterSolved&&s.water>=50},{label:'Green cover · 30%',value:`${s.green}%`,done:s.green>=30},{label:'Health · 50%',value:`${s.health}%`,done:s.health>=50},{label:'Resilience · 50',value:s.resilience,done:s.resilience>=50},{label:'Population · 501+',value:state.population,done:state.population>500}]}
function campaignGoalMarkup(){return campaignGoals().map(goal=>`<div class="campaign-goal ${goal.done?'complete':''}"><span>${goal.done?'✓':'○'} ${goal.label}</span><b>${goal.value}</b></div>`).join('')}
function refreshCampaignGoals(){const panel=$('#campaign-goals');const goals=campaignGoals(),doneCount=goals.filter(goal=>goal.done).length,pct=goals.length?Math.round((doneCount/goals.length)*100):0;if(panel)panel.innerHTML=`<div class="panel-head"><span>🎯 CITY GOALS (${doneCount} / ${goals.length})</span><span>${pct}%</span></div><div class="goals-prog-bar"><i style="width:${pct}%"></i></div>${campaignGoalMarkup()}`}

function updateUI(){
 const s=getStats();
 syncPopulationToCapacity(s);
 syncPeopleVisuals();
 state.resilience=s.resilience;
 $('#money').textContent=`₹ ${state.money.toLocaleString('en-IN')}`;
 if($('#city-value'))$('#city-value').textContent=s.cityValue.toLocaleString('en-IN');
 $('#population').textContent=state.population.toLocaleString('en-IN');
 $('#day').textContent=String(state.day).padStart(2,'0');
 if($('#trust'))$('#trust').textContent=`${Math.round(state.trust)}%`;
 if($('#resilience'))$('#resilience').textContent=s.resilience;
 for(const [id,v] of [['power',s.power],['water',s.water],['green',s.green],['health',s.health],['traffic',s.trafficFlow]]){
  const extra=id==='power'?` (${s.powerSupply}/${s.powerDemand})`:id==='water'?` (${s.waterSupply}/${s.waterDemand})`:'';
  if($(`#${id}-value`))$(`#${id}-value`).textContent=`${v}%${extra}`;
  if($(`#${id}-bar`))$(`#${id}-bar`).style.width=`${v}%`;
 }
 const ws=$('#water-status');
 if(ws){
  const wOnline=s.waterSupply>0&&s.water>=50;
  ws.textContent=wOnline?'ONLINE':s.waterSupply>0?'LOW SUPPLY':'OFFLINE';
  ws.classList.toggle('online',wOnline);
 }
 const tWrap=$('#traffic-bar')?.parentElement;if(tWrap){tWrap.classList.toggle('warn',s.trafficFlow<75&&s.trafficFlow>=45);tWrap.classList.toggle('jam',s.trafficFlow<45)}
 if($('#population-panel')){
  const inflowOk=(s.connectedCapacity>0&&state.population<s.connectedCapacity)||s.dayVisitorCap>0;
  const inflowLabel=state.buildings.size===0?'EMPTY CITY':s.connectedCityValue<=0&&s.connectedCapacity<=0?'CONNECT ROADS':s.trafficFlow<35?'DELAYED · GRIDLOCK':s.connectedHousing===0&&s.dayVisitorCap>0?'DAY VISITORS · ADD HOMES':inflowOk?'VISITORS & RESIDENTS':s.connectedCapacity<s.totalCapacity?`${s.connectedCapacity}/${s.totalCapacity} LINKED`:'AT CAPACITY';
  const nextIntelDays=3-(state.day%3);
  const intelBadge=s.intelCount>0?`<div class="value-yield intel"><span>🏢 INTEL OFFICES (${s.intelCount})</span><b>+₹ ${(s.intelCount*2000).toLocaleString('en-IN')} IN ${nextIntelDays}d</b></div>`:'';
  const drainBadge=s.endangeredRoads>0?`<div class="highway-inflow"><span>STANDING WATER</span><b class="warn">${s.endangeredRoads} ROAD(S) AT RISK</b></div>`:s.totalRoads>0?`<div class="highway-inflow"><span>ROAD DRAINAGE</span><b>${s.drainedRoads}/${s.totalRoads} PROTECTED</b></div>`:'';
  const evalBadge=state.disasters>0?`<div class="highway-inflow"><span>CALAMITY EVAL (${state.lastEvaluation?.survivalRate??100}% LAST)</span><b class="${state.deaths>0?'warn':''}">✓ ${state.survived} SURVIVED · ✕ ${state.deaths} DIED</b></div>`:'';
  $('#population-panel').innerHTML=`<div class="panel-head"><span>POPULATION</span><span>${state.population}/${s.totalCapacity} CAP</span></div><div class="population-grid"><div><small>RESIDENTS</small><b>${state.residents}</b></div><div><small>VISITORS</small><b>${state.visitors}</b></div><div><small>CAPACITY</small><b>${s.totalCapacity}</b></div><div><small>JOBS</small><b>${s.jobs}</b></div></div><div class="highway-inflow"><span>HIGHWAY INFLOW</span><b class="${state.buildings.size===0||(s.connectedCityValue<=0&&s.connectedCapacity<=0)||s.trafficFlow<45?'warn':''}">${inflowLabel}</b></div><div class="highway-inflow"><span>CITY TRAFFIC · ${s.activeCars} CARS</span><b class="${s.trafficFlow<60?'warn':''}">${s.trafficFlow}% (${s.signalCount} SIG)</b></div>${drainBadge}${evalBadge}<div class="value-yield"><span>CITY VALUE (${s.cityValue.toLocaleString('en-IN')})</span><b>+₹ ${s.dailyFunds.toLocaleString('en-IN')}/DAY</b></div>${intelBadge}<div class="trust-meter"><i style="width:${state.trust}%"></i></div>`;
 }
 const ai=$('#ai-message');
 if(ai&&!activeDisaster){
  if(s.endangeredRoads>0)ai.textContent=`⚠ ${s.endangeredRoads} road(s) hold standing rainwater! Connect ▤ Drainage within ~1.5 days before they wash out.`;
  else if(s.unpoweredCount>0||s.dryCount>0)ai.textContent=`⚡💧 ${Math.max(s.unpoweredCount,s.dryCount)} building(s) lack road-connected Power or Water! Connect them via roads to ⚡ Power Plants & 🚰 Water Tanks.`;
 }
 renderDistricts();
 refreshCampaignGoals();
 if(typeof aiVisionEnabled!=='undefined'&&aiVisionEnabled)updateAiVisionOverlay(true);
}

let meteorEvent=null,celebrationState=null;
function playFireworkSound(){
 const ctx=ensureAudioEngine();
 if(!ctx||audioState.muted)return;
 playTone(420,1220,.26,'sine',.04,0);
 playNoiseBurst('white','bandpass',2400,720,.22,.11,.95,.26);
 playTone(115,44,.2,'sine',.1,.26);
}
function triggerGoalCelebration(){
 if(celebrationState)return;
 state.campaignEnded=true;
 state.trust=100;
 updateUI();
 playSfx('goal');
 const banner=$('#event-banner');
 if(banner){banner.textContent=`🎆 ALL CITY GOALS COMPLETE · ${(state.city||'CITY').toUpperCase()} CELEBRATES!`;banner.classList.remove('hidden','evac');banner.classList.add('celebrate')}
 celebrationState={start:performance.now(),lastFrame:performance.now(),lastRocketAt:0,modalShown:false,rockets:[],sparks:[],skyGlow:0};
 toast(`🎆 Congratulations! ${state.city||'Your city'} achieved all goals!`,4800);
}
function spawnCelebrationRocket(){
 if(!effectsGroup||!celebrationState)return;
 const colors=['#ffd44d','#27d7f4','#ff5fa2','#4bf2a1','#ff8e42','#b388ff'];
 const color=colors[Math.floor(Math.random()*colors.length)];
 const bx=(Math.random()-.5)*14,bz=(Math.random()-.5)*10+1;
 const mesh=new THREE.Mesh(new THREE.SphereGeometry(.11,8,6),new THREE.MeshBasicMaterial({color:'#fff6cc'}));
 mesh.position.set(bx,.35,bz);
 effectsGroup.add(mesh);
 celebrationState.rockets.push({mesh,vx:(Math.random()-.5)*1.4,vy:6.8+Math.random()*3.2,vz:(Math.random()-.5)*1.4,targetY:6.2+Math.random()*4.5,color});
 playFireworkSound();
}
function burstFirework(x,y,z,color){
 if(!effectsGroup||!celebrationState)return;
 const flash=new THREE.Mesh(new THREE.SphereGeometry(.45,10,8),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.92}));
 flash.position.set(x,y,z);
 effectsGroup.add(flash);
 celebrationState.sparks.push({mesh:flash,vx:0,vy:0,vz:0,life:.22,maxLife:.22,isFlash:true});
 const count=26;
 for(let i=0;i<count;i++){
  const theta=Math.random()*Math.PI*2,phi=Math.acos(2*Math.random()-1),spd=2.8+Math.random()*3.4;
  const spark=new THREE.Mesh(new THREE.SphereGeometry(.075,6,5),new THREE.MeshBasicMaterial({color,transparent:true,opacity:1}));
  spark.position.set(x,y,z);
  effectsGroup.add(spark);
  celebrationState.sparks.push({mesh:spark,vx:Math.sin(phi)*Math.cos(theta)*spd,vy:Math.cos(phi)*spd+1.1,vz:Math.sin(phi)*Math.sin(theta)*spd,life:1.15+Math.random()*.45,maxLife:1.55});
 }
}
function updateCelebration(now){
 if(!celebrationState)return;
 const dt=Math.min(.05,(now-(celebrationState.lastFrame||now))/1000);
 celebrationState.lastFrame=now;
 celebrationState.skyGlow=Math.min(1,celebrationState.skyGlow+dt*.9);
 if(now-celebrationState.lastRocketAt>340&&celebrationState.rockets.length<7){
  celebrationState.lastRocketAt=now;
  spawnCelebrationRocket();
 }
 for(let i=celebrationState.rockets.length-1;i>=0;i--){
  const r=celebrationState.rockets[i];
  r.mesh.position.x+=r.vx*dt;r.mesh.position.y+=r.vy*dt;r.mesh.position.z+=r.vz*dt;
  r.vy-=2.1*dt;
  if(r.mesh.position.y>=r.targetY||r.vy<=1.2){
   burstFirework(r.mesh.position.x,r.mesh.position.y,r.mesh.position.z,r.color);
   effectsGroup?.remove(r.mesh);
   celebrationState.rockets.splice(i,1);
  }
 }
 for(let i=celebrationState.sparks.length-1;i>=0;i--){
  const sp=celebrationState.sparks[i];
  sp.life-=dt;
  if(sp.isFlash){sp.mesh.scale.setScalar(1+(1-sp.life/sp.maxLife)*2.2)}
  else{
   sp.mesh.position.x+=sp.vx*dt;sp.mesh.position.y+=sp.vy*dt;sp.mesh.position.z+=sp.vz*dt;
   sp.vy-=3.6*dt;
  }
  sp.mesh.material.opacity=Math.max(0,sp.life/sp.maxLife);
  if(sp.life<=0){effectsGroup?.remove(sp.mesh);celebrationState.sparks.splice(i,1)}
 }
 if(!celebrationState.modalShown&&now-celebrationState.start>3800){
  celebrationState.modalShown=true;
  openEndMissionScreen('victory',{reason:'goals'});
 }
}
let lastMeasuredInferenceMs=null;
function captureMissionMetrics(outcome='victory'){
 const s=getStats();
 const totalBuildings=state.buildings.size;
 let intactCount=0;
 for(const b of state.buildings.values()){if(b.status==='operational')intactCount++}
 const infraSavedPct=totalBuildings>0?Math.round((intactCount/totalBuildings)*100):(outcome==='victory'?100:0);
 const totalLives=(state.survived||0)+(state.deaths||0);
 let citizenSafetyPct;
 if(totalLives>0){
  citizenSafetyPct=Math.max(0,Math.min(100,Math.round(((state.survived||0)/totalLives)*100)));
 }else if(outcome==='in-progress'){
  citizenSafetyPct=totalBuildings>0?Math.max(0,Math.min(100,Math.round(s.resilience*.7+(state.trust||0)*.25))):0;
 }else if(outcome==='victory'){
  citizenSafetyPct=Math.max(86,Math.min(100,Math.round(78+s.resilience*.16+(state.trust||55)*.06)));
 }else{
  citizenSafetyPct=totalBuildings>0?Math.max(15,Math.min(76,Math.round(25+s.resilience*.35+(state.trust||20)*.14))):0;
 }
 const hw=detectHardwareProfile(renderer?.getContext());
 const bench=runIntelBenchmark(800);
 const latencyMs=Number((bench.singleMs||1.0).toFixed(2));
 lastMeasuredInferenceMs=latencyMs;
 const engineLabel=/intel/i.test(hw.gpu)?`NPU / ${hw.gpu.replace(/^Intel\s*/i,'').slice(0,16)} · ${hw.cores}C`:`NPU / CPU · ${hw.cores}C ACTIVE`;
 const timeBonus=outcome==='victory'?Math.min(10,Math.round((state.campaignRemaining||0)/60)):0;
 const score=totalBuildings===0&&outcome==='in-progress'?0:Math.max(0,Math.min(100,Math.round(citizenSafetyPct*.42+infraSavedPct*.3+Math.min(100,s.resilience)*.2+timeBonus)));
 return{
  s,
  citizenSafetyPct,
  infraSavedPct,
  infraDetail:totalBuildings>0?`${intactCount}/${totalBuildings} INTACT`:'NO GRID DEPLOYED',
  latencyMs,
  engineLabel,
  score
 };
}
function buildRecoveryInsight(reason,s){
 if(!state.intelHubAcquired&&(s.intelCount||0)===0){
  return 'Intel AI Insight: Unlock the Intel AI Hub earlier to slash flood prediction cooldowns by 50% and receive +₹2,000 dividends every 3 days!';
 }
 if(!(s.counts?.drain||s.counts?.pump)||!state.waterSolved){
  return 'Intel AI Insight: Deploy Smart Storm Drains in low-lying sectors earlier and solve the pipe puzzle so floodwater clears before roads wash out!';
 }
 if(!(s.counts?.shelter)){
  return 'Intel AI Insight: Build Safe Shelters near residential homes so citizens evacuate safely during calamity alarms!';
 }
 if(!(s.counts?.seawall)){
  return 'Intel AI Insight: Line your eastern coastline with auto-connecting Sea Walls and Wetlands to blunt coastal storm surges!';
 }
 if((s.power||0)<50||(s.water||0)<50){
  return 'Intel AI Insight: Connect Power Stations and Water Tanks to every home and market via continuous roads to boost growth!';
 }
 if(reason==='meteor'){
  return 'Intel AI Insight: Link Homes and Trade Markets directly to the entry highway early to reach 10,000 City Value and 500+ Population before the timer expires!';
 }
 return 'Intel AI Insight: Balance Hospitals, Fire Stations, and Green Parks near dense blocks to push Resilience above 50!';
}
function clearCelebrationAndMeteorEffects(){
 celebrationState=null;
 meteorEvent=null;
 disasterShake.set(0,0,0);
 if(effectsGroup)effectsGroup.clear();
 $('#event-banner')?.classList.add('hidden');
}
let activeEndMissionClose=null;
function renderForCityCapture(){
 if(!renderer||!scene||!camera)return;
 const prevGhost=placementGhost?.visible;
 if(placementGhost)placementGhost.visible=false;
 renderer.render(scene,camera);
 if(placementGhost&&prevGhost!==undefined)placementGhost.visible=prevGhost;
}
function captureCityThumbnailNow(){
 return captureCanvasThumbnail(renderer?.domElement,renderForCityCapture);
}
function captureCityPngNow(){
 return captureCanvasPngDataUrl(renderer?.domElement,renderForCityCapture);
}
function captureCityLayoutSnapshot(){
 const buildings=[];
 const counts={homes:0,roads:0,defense:0,utilities:0,hubs:0};
 for(const b of state.buildings.values()){
  if(b.status==='destroyed')continue;
  buildings.push({
   id:b.id,c:b.c,r:b.r,variant:b.variant,manualRot:b.manualRot??b.mesh?.rotation?.y??0,rotation:b.mesh?.rotation?.y||0,
   paidCost:b.paidCost??0,hasSignal:Boolean(b.hasSignal),signalMode:b.signalMode||'auto',signalCost:b.signalCost||0,
   hasLightDecor:Boolean(b.hasLightDecor),lightDecorId:b.lightDecorId||null,lightDecorRot:b.lightDecorRot||0,lightDecorCost:b.lightDecorCost||0
  });
  if(b.id==='home'||b.id==='hotel')counts.homes++;
  else if(isRoadBuilding(b))counts.roads++;
  else if(isSeaWallId(b.id)||isWetlandId(b.id)||b.id==='shelter'||b.id==='quake')counts.defense++;
  else if(b.id==='intel'||b.id==='model:intel-office'||b.id==='market'||b.id==='model:city-market')counts.hubs++;
  else counts.utilities++;
 }
 return{
  layout:{unlocked:[...state.unlocked],leveledTiles:[...state.leveledTiles],waterSolved:Boolean(state.waterSolved),buildings},
  summaryCounts:counts
 };
}
function saveCurrentCityAsBlueprint({customName='',outcome='IN-PROGRESS',overrideLayout=null,overrideMetrics=null,overrideThumb=''}={}){
 const snap=overrideLayout||captureCityLayoutSnapshot();
 const metrics=overrideMetrics||captureMissionMetrics(outcome==='VICTORY'?'victory':'defeat');
 const thumb=overrideThumb||captureCityThumbnailNow();
 const res=saveCityBlueprint({
  name:customName,
  city:state.city||'Solara Bay',
  commander:state.player||'Commander',
  outcome,
  stats:{
   buildingsCount:snap.layout.buildings.length,
   safetyPct:metrics.citizenSafetyPct,
   resilienceScore:metrics.s?.resilience??0,
   cityValue:metrics.s?.cityValue??0,
   population:state.population,
   intelCount:metrics.s?.intelCount??0,
   day:state.day
  },
  summaryCounts:snap.summaryCounts,
  thumbnail:thumb,
  layout:snap.layout
 });
 if(res.ok)toast(`💾 Blueprint "${res.blueprint.name}" saved locally (${res.blueprint.stats.buildingsCount} structures)!`,3400);
 else toast(res.error||'Could not save city blueprint',3000,true);
 return res;
}
function saveCurrentCityPngSnapshot(customLabel='',overridePngDataUrl=''){
 const dataUrl=overridePngDataUrl||captureCityPngNow();
 if(!dataUrl)return false;
 const fname=customLabel||`${state.city||'aftershock-city'}-day-${state.day}`;
 const ok=downloadDataUrlAsPng(dataUrl,fname);
 if(ok)toast(`🖼 Saved "${fname}.png" snapshot to your PC!`,3200);
 return ok;
}
function loadBlueprintIntoSandbox(blueprint){
 if(!blueprint?.layout)return;
 activeEndMissionClose?.();
 activeEndMissionClose=null;
 restartMissionClean({bonusFunds:0,nextMission:false});
 const d=blueprint.layout;
 state.city=blueprint.city||state.city;
 $('#hud-city').textContent=(state.city||'YOUR CITY').toUpperCase();
 state.unlocked=new Set(['central','0,0',...(d.unlocked||[]).filter(id=>!id.includes(',')||isFrontChunkCoords(...id.split(',').map(Number)))]);
 state.leveledTiles=new Set(d.leveledTiles||[]);
 (d.buildings||[]).forEach(b=>{if(isFrontTile(b.c,b.r))state.leveledTiles.add(key(b.c,b.r))});
 for(const tk of state.leveledTiles){
  const [c,r]=tk.split(',').map(Number);
  clearTileRocks(c,r);
 }
 updateLockedTiles();
 state.campaignEnded=true;
 (d.buildings||[]).forEach(b=>{
  if(!isFrontTile(b.c,b.r))return;
  placeBuilding(b.id,b.c,b.r,true,b.variant||(b.id==='road'?'auto':'small'),b.manualRot??b.rotation??0,b.paidCost??0);
  const placed=state.buildings.get(key(b.c,b.r));
  if(placed){
   if(b.hasSignal)attachSignalToRoad(placed,b.signalMode||'auto',true,b.signalCost||0);
   if(b.hasLightDecor&&b.lightDecorId)attachLightDecorToRoad(placed,b.lightDecorId,b.lightDecorRot||0,true,b.lightDecorCost||0);
  }
 });
 state.waterSolved=Boolean(d.waterSolved);
 state.campaignEnded=false;
 syncPopulationToCapacity();
 updateDayNightLighting(performance.now(),true);
 updateUI();
 refreshCampaignGoals();
 syncPuddleAndUtilityMeshes(performance.now());
 toast(`🗂 Blueprint "${blueprint.name}" loaded into Sandbox (${(d.buildings||[]).length} structures)!`,3800);
}
function openSavedCitiesGallery(opts={}){
 playSfx('modal');
 showSavedCitiesGalleryModal({
  defaultName:opts.defaultName||'',
  playSfx,
  onSaveCurrentBlueprint:customName=>saveCurrentCityAsBlueprint({
   customName,
   outcome:opts.outcome||'IN-PROGRESS',
   overrideLayout:opts.preLayout||null,
   overrideMetrics:opts.snapshot||null,
   overrideThumb:opts.preThumb||''
  }),
  onSaveCurrentSnapshotPng:label=>saveCurrentCityPngSnapshot(label||opts.defaultName||'',opts.prePng||''),
  onLoadBlueprint:bp=>loadBlueprintIntoSandbox(bp),
  onToast:(msg,bad)=>toast(msg,3200,Boolean(bad))
 });
}
function updateHudLevelBadge(){
 const lvl=state.levelConfig||getLevelById(state.activeLevelId);
 const el=$('#hud-level-badge');
 if(el&&lvl)el.textContent=lvl.shortLabel;
}
function applyLevelPreset(levelId,bonusFunds=0){
 const lvl=getLevelById(levelId||getSelectedLevel().id);
 state.activeLevelId=lvl.id;
 state.levelConfig=lvl;
 state.money=(lvl.starterBudget||12000)+Math.max(0,Math.round(bonusFunds||0));
 state.campaignRemaining=lvl.campaignSeconds||600;
 intelBonusTracker.reset();
 updateHudLevelBadge();
 return lvl;
}
function renderLoginLevelSelector(){
 const slot=$('#level-selector-slot');
 if(!slot)return;
 const prog=getLevelProgress();
 const cur=getLevelById(prog.selectedId);
 slot.innerHTML=`
  <div class="level-selector-wrap">
   <div class="level-selector-head"><span>INTEL SECTOR LEVELS</span><span>${prog.completedIds.length}/${INTEL_LEVELS.length} CLEARED</span></div>
   <div class="level-pills">
    ${INTEL_LEVELS.map(lvl=>{
     const unlocked=prog.unlockedIds.includes(lvl.id);
     const active=lvl.id===cur.id;
     const done=prog.completedIds.includes(lvl.id);
     return `<button type="button" class="level-pill-btn ${active?'active':''}" data-lvl-pick="${lvl.id}" ${unlocked?'':'disabled'}>
      <span class="level-pill-top"><span>LVL ${lvl.number}</span><span>${!unlocked?'🔒':done?'✓':active?'ACTIVE':''}</span></span>
      <b>${lvl.name}</b>
      <small>₹${lvl.starterBudget.toLocaleString('en-IN')} · ${lvl.targetWaves}W · ${lvl.targetSafetyPct}%+</small>
     </button>`;
    }).join('')}
   </div>
   <div class="level-brief-bar">
    <img class="level-brief-mascot" src="/assets/mascot-commander-wide.jpg" alt="Commander Cyborg" />
    <div class="level-brief-text"><strong>COMMANDER CYBORG:</strong> ${cur.briefing}</div>
   </div>
  </div>`;
 slot.querySelectorAll('[data-lvl-pick]').forEach(btn=>{
  btn.addEventListener('click',()=>{
   playSfx('click');
   selectIntelLevel(btn.dataset.lvlPick);
   renderLoginLevelSelector();
  });
 });
}
function openLevelSelectorModal(){
 playSfx('modal');
 const prog=getLevelProgress();
 const cards=INTEL_LEVELS.map(lvl=>{
  const unlocked=prog.unlockedIds.includes(lvl.id);
  const done=prog.completedIds.includes(lvl.id);
  const active=lvl.id===state.activeLevelId;
  return `<div class="lvl-modal-card ${active?'active':''} ${unlocked?'':'locked'}">
   <div class="lvl-modal-info">
    <h4>${lvl.shortLabel} ${done?'✓':!unlocked?'🔒':''}</h4>
    <p>${lvl.theme}</p>
    <small>${lvl.zone} · Starter ₹${lvl.starterBudget.toLocaleString('en-IN')} · ${lvl.targetWaves} Waves · Safety ≥ ${lvl.targetSafetyPct}%</small>
   </div>
   <button type="button" class="lvl-modal-play" data-lvl-launch="${lvl.id}" ${unlocked?'':'disabled'}>${active?'REPLAY':unlocked?'LAUNCH':'LOCKED'}</button>
  </div>`;
 }).join('');
 openModal('⚡ INTEL SECTOR LEVELS',`<p>Choose an unlocked sector preset to launch a fresh mission.</p><div class="lvl-modal-grid">${cards}</div>`,[{label:'CLOSE',primary:true}]);
 $('#modal-root')?.querySelectorAll('[data-lvl-launch]').forEach(btn=>{
  btn.addEventListener('click',()=>{
   const id=btn.dataset.lvlLaunch;
   selectIntelLevel(id);
   closeModal();
   restartMissionClean({levelId:id});
  });
 });
}
function restartMissionClean({bonusFunds=0,nextMission=false,levelId=null}={}){
 activeEndMissionClose?.();
 activeEndMissionClose=null;
 closeModal();
 document.querySelectorAll('.mission-end-backdrop,.rescue-backdrop,.bp-backdrop').forEach(el=>el.remove());
 document.querySelectorAll('.post-hl-layer').forEach(el=>el._cleanup?.());
 activeDisaster=null;
 $('#world')?.querySelector('#disaster-vignette')?.remove();
 clearCelebrationAndMeteorEffects();
 rainSim=null;
 rainPhaseTimer=0;
 rainSeqIdx=0;
 clearPlacementGhost();
 [groundGroup,waterGroup,waterPuddleGroup,buildingGroup,peopleGroup,effectsGroup,vaporCoinGroup,trafficOverlayGroup,crashGroup,utilityOverlayGroup,weatherGroup,trafficGroup,aiVisionGroup].forEach(grp=>{
  if(grp&&scene)scene.remove(grp);
 });
 aiVisionGroup=null;
 aiVisionEnabled=false;
 $('#ai-vision-btn')?.classList.remove('active');
 const targetLevelId=levelId||state.activeLevelId||getSelectedLevel().id;
 selectIntelLevel(targetLevelId);
 const activeLvl=applyLevelPreset(targetLevelId,bonusFunds);
 state.residents=0;
 state.visitors=0;
 state.population=0;
 state.trust=55;
 state.day=1;
 state.gameMinutes=480;
 state.campaignRemaining=activeLvl?.campaignSeconds||600;
 state.campaignWarningShown=false;
 state.campaignEnded=false;
 state.rainMode='auto';
 state.rainLevel='clear';
 state.buildings.clear();
 state.unlocked=new Set(['central','0,0']);
 state.leveledTiles.clear();
 state.movingBuilding=null;
 state.selected=null;
 state.waterSolved=false;
 state.disasterDay=30;
 state.nextDisaster='rain';
 state.peakPopulation=0;
 state.deaths=0;
 state.survived=0;
 state.lastEvaluation=null;
 state.departures=0;
 state.damaged=0;
 state.score=0;
 state.disasters=0;
 state.isPaused=false;
 state.isIntelHubPuzzleOpen=false;
 state.isGrantModalOpen=false;
 state.isDrainagePuzzleOpen=false;
 simPauseStartedAt=null;
 simPausedAccumMs=0;
 syncSimulationPauseState();
 state.intelHubAcquired=false;
 state.intelHubBuffs={openvinoCooldownMultiplier:1,forecastAccuracyBonus:0,freeEmergencyDrones:0};
 if(nextMission){
  state.sectorIndex=(state.sectorIndex||1)+1;
  const baseCity=(state.city||'Solara Bay').replace(/\s+·\s+SECTOR\s+\d+$/i,'');
  state.city=`${baseCity} · SECTOR ${state.sectorIndex}`;
 }
 $('#hud-city').textContent=(state.city||'YOUR CITY').toUpperCase();
 $('#campaign-warning')?.classList.add('hidden');
 initStarterLeveledTiles();
 createWorld();
 if(camera&&controls){
  camera.position.set(0,15.5,20.5);
  controls.target.set(0,0,.5);
  controls.update();
 }
 const now=performance.now();
 lastCampaignFrame=now;
 lastCycleFrame=now;
 lastTrafficFrame=now;
 lastPeopleFrame=now;
 lastArrivalTime=now;
 lastCampaignDisplay=-1;
 renderTools();
 updateModeUI();
 updateDayNightLighting(now,true);
 updateUI();
 refreshCampaignGoals();
 toast(bonusFunds>0?`⚡ Fresh mission started with +₹${bonusFunds.toLocaleString('en-IN')} Intel Grant!`:nextMission?`🚀 Welcome to ${(state.city||'New Sector').toUpperCase()}!`:'🔄 Mission reset — rebuild stronger, Commander!',3600);
}
function syncAchievementTelemetry(opts={}){
 try{
  const isEnd=Boolean(opts.isMissionEnd);
  const isWave=Boolean(opts.isWaveComplete);
  const mode=opts.isVictory?'victory':isEnd?'defeat':'in-progress';
  const m=opts.metrics||(isEnd||isWave||opts.measureAi?captureMissionMetrics(mode):null);
  const hw=detectHardwareProfile(renderer?.getContext());
  const eng=/intel/i.test(hw.gpu)?`Intel ${hw.gpu.replace(/^Intel\s*/i,'').slice(0,18)}`:'WebGL On-Device';
  const liveScore=opts.score??m?.score??0;
  const liveSafety=opts.citizenSafety??m?.citizenSafetyPct??0;
  return recordProgressSnapshot({
   callsign:state.player||'COMMANDER',
   score:liveScore,
   citizenSafety:liveSafety,
   wave:state.disasters||0,
   intelHubBuilt:Boolean(opts.intelHubBuilt||state.intelHubAcquired||(m?.s?.intelCount||0)>0),
   clearedPuzzleId:opts.clearedPuzzleId||null,
   isVictory:Boolean(opts.isVictory),
   isWaveComplete:isWave,
   isMissionEnd:isEnd,
   avgInferenceMs:m?.latencyMs??lastMeasuredInferenceMs,
   engineLabel:eng,
   statusText:opts.statusText||(state.disasters>0?`PLAYING WAVE ${state.disasters}`:state.buildings.size>0?'BUILDING CITY':'READY FOR COMMAND')
  });
 }catch{
  return{isNewRecord:false,unlockedNow:[]};
 }
}
function openRankLeaderboardModal(initialTab='personal'){
 playSfx('modal');
 syncAchievementTelemetry({measureAi:state.buildings.size>0});
 showAchievementLeaderboardModal({
  initialTab,
  playSfx,
  onCallsignUpdated:nextName=>{
   if(nextName){state.player=nextName;$('#hud-commander').textContent=`COMMANDER ${nextName}`}
  }
 });
}
function openEndMissionScreen(outcome,{reason='goals',snapshot=null,preLayout=null,preThumb='',prePng=''}={}){
 const metrics=snapshot||captureMissionMetrics(outcome);
 if(outcome==='victory'){
  intelBonusTracker.onMissionVictory(metrics.citizenSafetyPct);
  markIntelLevelCleared(state.activeLevelId);
 }
 const scoreBreakdown=intelBonusTracker.getBreakdown(metrics.score);
 const achvRes=syncAchievementTelemetry({
  metrics,
  score:scoreBreakdown.finalScore,
  isVictory:outcome==='victory',
  isMissionEnd:true,
  statusText:outcome==='victory'?'MISSION VICTORY':'REBUILDING SECTOR'
 });
 const recoveryTip=outcome==='defeat'?buildRecoveryInsight(reason,metrics.s):'';
 const outcomeTag=outcome==='victory'?'VICTORY':'DEFEAT';
 const savedLayoutSnap=preLayout||captureCityLayoutSnapshot();
 const savedThumb=preThumb||captureCityThumbnailNow();
 const savedPng=prePng||captureCityPngNow();
 const curLevel=getLevelById(state.activeLevelId);
 const nextLevelId=getNextUnlockedLevelId(state.activeLevelId);
 const nextLevel=getLevelById(nextLevelId);
 activeEndMissionClose=showEndMissionModal({
  outcome,
  cityName:state.city||'YOUR CITY',
  commanderName:state.player||'COMMANDER',
  stats:{...metrics,score:scoreBreakdown.finalScore},
  recoveryTip,
  scoreBreakdown,
  activeLevelLabel:curLevel?.shortLabel||'',
  nextLevelLabel:nextLevelId!==state.activeLevelId?`UNLOCK: ${nextLevel.shortLabel}`:'NEW CITY SECTOR',
  isNewRecord:Boolean(achvRes?.isNewRecord),
  playSfx,
  onSaveBlueprint:()=>saveCurrentCityAsBlueprint({
   outcome:outcomeTag,
   overrideLayout:savedLayoutSnap,
   overrideMetrics:metrics,
   overrideThumb:savedThumb
  }),
  onSaveSnapshotPng:()=>saveCurrentCityPngSnapshot(`${state.city||'city'}-${outcomeTag.toLowerCase()}`,savedPng),
  onOpenGallery:()=>openSavedCitiesGallery({
   outcome:outcomeTag,
   snapshot:metrics,
   preLayout:savedLayoutSnap,
   preThumb:savedThumb,
   prePng:savedPng
  }),
  onOpenLeaderboard:()=>openRankLeaderboardModal('live'),
  onCleanup:()=>{
   activeEndMissionClose=null;
   if(outcome==='victory')clearCelebrationAndMeteorEffects();
   else disasterShake.set(0,0,0);
  },
  onPlayNext:()=>restartMissionClean({nextMission:true,levelId:nextLevelId}),
  onReplay:()=>restartMissionClean({nextMission:false,levelId:state.activeLevelId}),
  onContinueSandbox:()=>{
   clearCelebrationAndMeteorEffects();
   state.campaignEnded=false;
   updateUI();
  },
  onTryAgain:()=>restartMissionClean({nextMission:false}),
  onEarnGrant:()=>{
   openIntelGrantMiniGame(
    500,
    'RECOVERY GRANT: Clear this 1-minute challenge to rebuild with +₹500 extra funds!',
    amount=>{
     restartMissionClean({bonusFunds:amount});
     playSfx('coin');
    },
    ()=>openEndMissionScreen('defeat',{reason,snapshot:metrics,preLayout:savedLayoutSnap,preThumb:savedThumb,prePng:savedPng})
   );
  }
 });
}
function triggerMeteorEnd(now){
 if(meteorEvent)return;
 const preSnapshot=captureMissionMetrics('defeat');
 const preLayout=captureCityLayoutSnapshot();
 const preThumb=captureCityThumbnailNow();
 const prePng=captureCityPngNow();
 state.campaignEnded=true;
 clearPlacementGhost();
 const banner=$('#event-banner');
 if(banner){banner.textContent='☄️ TIME EXPIRED · MASSIVE METEOR INBOUND!';banner.classList.remove('hidden','celebrate');banner.classList.add('evac')}
 playEvacuationAlarm();
 playDisasterAudio('quake');
 const group=new THREE.Group();
 const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(2.45,1),new THREE.MeshStandardMaterial({color:'#3c2620',roughness:.88,emissive:'#b53512',emissiveIntensity:.75}));
 const core=new THREE.Mesh(new THREE.SphereGeometry(2.15,14,10),new THREE.MeshBasicMaterial({color:'#ff7b29',transparent:true,opacity:.68}));
 const aura=new THREE.Mesh(new THREE.SphereGeometry(2.95,14,10),new THREE.MeshBasicMaterial({color:'#ffbe55',transparent:true,opacity:.32}));
 group.add(rock,core,aura);
 const startPos=new THREE.Vector3(-15,34,-16),endPos=new THREE.Vector3(0,.4,2);
 group.position.copy(startPos);
 if(effectsGroup)effectsGroup.add(group);
 const ring=new THREE.Mesh(new THREE.TorusGeometry(1.2,.24,10,36),new THREE.MeshBasicMaterial({color:'#ff8e36',transparent:true,opacity:0}));
 ring.rotation.x=Math.PI/2;ring.position.set(endPos.x,.35,endPos.z);
 if(effectsGroup)effectsGroup.add(ring);
 meteorEvent={start:now,lastFrame:now,impactAt:null,phase:'falling',group,rock,ring,startPos,endPos,trail:[],modalShown:false,preSnapshot,preLayout,preThumb,prePng};
 toast('☄️ Campaign timer expired! Huge meteor incoming!',3500);
}
function updateMeteorEvent(now){
 if(!meteorEvent)return;
 const dt=Math.min(.05,(now-(meteorEvent.lastFrame||now))/1000);
 meteorEvent.lastFrame=now;
 if(meteorEvent.phase==='falling'){
  const p=Math.min(1,(now-meteorEvent.start)/2150);
  const ease=p*p;
  meteorEvent.group.position.lerpVectors(meteorEvent.startPos,meteorEvent.endPos,ease);
  meteorEvent.rock.rotation.x+=dt*3.2;meteorEvent.rock.rotation.y+=dt*2.4;
  disasterShake.set((Math.random()-.5)*p*.22,(Math.random()-.5)*p*.14,(Math.random()-.5)*p*.22);
  if(effectsGroup&&Math.random()<.85){
   const puff=new THREE.Mesh(new THREE.SphereGeometry(.42+Math.random()*.45,8,6),new THREE.MeshBasicMaterial({color:Math.random()>.45?'#ff7a2e':'#ffcf5c',transparent:true,opacity:.82}));
   puff.position.copy(meteorEvent.group.position).add(new THREE.Vector3((Math.random()-.5)*.9,(Math.random()-.5)*.9,(Math.random()-.5)*.9));
   effectsGroup.add(puff);
   meteorEvent.trail.push({mesh:puff,life:.6,maxLife:.6});
  }
  if(p>=1){
   meteorEvent.phase='impact';
   meteorEvent.impactAt=now;
   meteorEvent.group.visible=false;
   playSfx('collapse');
   playThunderSound(1.4);
   // Break everything across the city
   for(const b of state.buildings.values()){
    if(b.status==='destroyed')continue;
    setBuildingStatus(b,'destroyed','quake');
    if(effectsGroup){
     const bp=worldPos(b.c,b.r);
     for(let k=0;k<4;k++){
      const deb=new THREE.Mesh(new THREE.BoxGeometry(.16,.14,.16),k%2?M.rubble:M.charred);
      deb.position.set(bp.x+(Math.random()-.5)*.5,.35,bp.z+(Math.random()-.5)*.5);
      effectsGroup.add(deb);
      meteorEvent.trail.push({mesh:deb,vx:(Math.random()-.5)*5,vy:3+Math.random()*4,vz:(Math.random()-.5)*5,life:1.5,maxLife:1.5,grav:true});
     }
    }
   }
   while(cityCars.length){const c=cityCars.pop();trafficGroup?.remove(c.mesh)}
   while(cityPeople.length){const cp=cityPeople.pop();peopleGroup?.remove(cp.mesh)}
   state.residents=0;state.visitors=0;state.population=0;state.trust=0;
   updateUI();
  }
 }else if(meteorEvent.phase==='impact'){
  const ip=Math.min(1,(now-meteorEvent.impactAt)/1900);
  const scale=1+ip*24;
  meteorEvent.ring.scale.set(scale,scale,1);
  meteorEvent.ring.material.opacity=Math.max(0,.92*(1-ip));
  const shakePow=Math.max(0,(1-ip)*.55);
  disasterShake.set((Math.random()-.5)*shakePow,(Math.random()-.5)*shakePow*.6,(Math.random()-.5)*shakePow);
  if(ip>=1&&!meteorEvent.modalShown){
   meteorEvent.modalShown=true;
   disasterShake.set(0,0,0);
   openEndMissionScreen('defeat',{reason:'meteor',snapshot:meteorEvent.preSnapshot||captureMissionMetrics('defeat'),preLayout:meteorEvent.preLayout||null,preThumb:meteorEvent.preThumb||'',prePng:meteorEvent.prePng||''});
  }
 }
 for(let i=meteorEvent.trail.length-1;i>=0;i--){
  const tr=meteorEvent.trail[i];
  tr.life-=dt;
  if(tr.grav){
   tr.mesh.position.x+=tr.vx*dt;tr.mesh.position.y+=tr.vy*dt;tr.mesh.position.z+=tr.vz*dt;
   tr.vy-=9.2*dt;
  }
  if(tr.mesh.material)tr.mesh.material.opacity=Math.max(0,tr.life/tr.maxLife);
  if(tr.life<=0){effectsGroup?.remove(tr.mesh);meteorEvent.trail.splice(i,1)}
 }
}
function formatCampaignTime(){const seconds=Math.max(0,Math.ceil(state.campaignRemaining));return `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`}
function updateCampaignTimer(now){if(!lastCampaignFrame){lastCampaignFrame=now;return}const elapsed=Math.max(0,(now-lastCampaignFrame)/1000);lastCampaignFrame=now;if(state.campaignEnded)return;state.campaignRemaining=Math.max(0,state.campaignRemaining-elapsed);const clock=$('#campaign-clock');if(clock)clock.textContent=formatCampaignTime();if(state.campaignRemaining<=0){triggerMeteorEnd(now)}}

function saveGame(){const data={player:state.player,city:state.city,money:state.money,residents:state.residents,visitors:state.visitors,population:state.population,trust:state.trust,day:state.day,gameMinutes:state.gameMinutes,rainMode:state.rainMode,rainLevel:state.rainLevel,campaignRemaining:state.campaignRemaining,waterSolved:state.waterSolved,unlocked:[...state.unlocked],leveledTiles:[...state.leveledTiles],deaths:state.deaths,survived:state.survived,lastEvaluation:state.lastEvaluation,departures:state.departures,disasters:state.disasters,nextDisaster:state.nextDisaster,disasterDay:state.disasterDay,buildings:[...state.buildings.values()].filter(b=>b.status!=='destroyed').map(({id,c,r,status,variant,paidCost,hasSignal,signalMode,signalCost,hasLightDecor,lightDecorId,lightDecorRot,lightDecorCost,wear,waterDepth,floodDays,mesh})=>({id,c,r,status,variant,paidCost:paidCost??0,hasSignal:Boolean(hasSignal),signalMode:signalMode||'auto',signalCost:signalCost||0,hasLightDecor:Boolean(hasLightDecor),lightDecorId:lightDecorId||null,lightDecorRot:lightDecorRot||0,lightDecorCost:lightDecorCost||0,wear:wear||0,waterDepth:waterDepth||0,floodDays:floodDays||0,rotation:mesh?.rotation?.y||0}))};localStorage.setItem('aftershock-mvp-save-v1',JSON.stringify(data));toast('City saved locally')}
function loadGame(data){const frontOnly=(list)=>list.filter(id=>{if(!id.includes(','))return true;const [cx,cz]=id.split(',').map(Number);return isFrontChunkCoords(cx,cz)});state.player=data.player||'';state.city=data.city||'';state.money=data.money??12000;state.trust=data.trust??55;state.day=data.day||1;state.gameMinutes=data.gameMinutes??480;state.rainMode=data.rainMode||'auto';state.rainLevel=data.rainLevel||'clear';rainSim=null;state.campaignRemaining=data.campaignRemaining??600;state.waterSolved=data.waterSolved||false;state.deaths=data.deaths||0;state.survived=data.survived||0;state.lastEvaluation=data.lastEvaluation||null;state.disasters=data.disasters||0;state.unlocked=new Set(frontOnly(data.unlocked||['0,0']));state.leveledTiles=new Set(data.leveledTiles||[]);if(!state.leveledTiles.size){const legacy=frontOnly(data.leveled||data.leved||[]);legacy.forEach(id=>{if(id.includes(',')){const [cx,cz]=id.split(',').map(Number);const {cMin,cMax,rMin,rMax}=chunkTileBounds(cx,cz);for(let r=rMin;r<=rMax;r++)for(let c=cMin;c<=cMax;c++)state.leveledTiles.add(key(c,r))}});if(!state.leveledTiles.size)initStarterLeveledTiles()}data.buildings?.forEach(b=>{if(isFrontTile(b.c,b.r))state.leveledTiles.add(key(b.c,b.r))});for(const tk of state.leveledTiles){const [c,r]=tk.split(',').map(Number);clearTileRocks(c,r)}updateLockedTiles();data.buildings?.forEach(b=>{if(!isFrontTile(b.c,b.r))return;placeBuilding(b.id,b.c,b.r,true,b.variant||(b.id==='road'?'auto':'small'),b.rotation??0,b.paidCost??0);const placed=state.buildings.get(key(b.c,b.r));if(placed){placed.wear=b.wear||0;placed.waterDepth=b.waterDepth||0;placed.floodDays=b.floodDays||0;if(b.status==='damaged')setBuildingStatus(placed,'damaged','quake');if(b.hasSignal)attachSignalToRoad(placed,b.signalMode||'auto',true,b.signalCost||0);if(b.hasLightDecor&&b.lightDecorId)attachLightDecorToRoad(placed,b.lightDecorId,b.lightDecorRot||0,true,b.lightDecorCost||0)}});state.residents=data.residents??Math.round((data.population||0)*.8);state.visitors=data.visitors??Math.max(0,(data.population||0)-state.residents);state.population=state.residents+state.visitors;syncPopulationToCapacity();updateDayNightLighting(performance.now(),true);updateUI();syncPuddleAndUtilityMeshes(performance.now())}

const DAY_NIGHT_KEYS=[
 {h:0,sky:'#0d1829',hs:'#263c5e',hg:'#171f26',hi:.82,sc:'#9fbdf0',si:.62,exp:.95},
 {h:5,sky:'#1c2b45',hs:'#43587a',hg:'#222933',hi:.94,sc:'#c8c8e8',si:.55,exp:.98},
 {h:6.5,sky:'#e79d7c',hs:'#ffd1b3',hg:'#6e5a49',hi:1.38,sc:'#ff9d66',si:1.45,exp:1.04},
 {h:9,sky:'#c7dbd6',hs:'#fff8eb',hg:'#7d7358',hi:1.9,sc:'#fff2d5',si:2.28,exp:1.08},
 {h:13,sky:'#bde0e8',hs:'#ffffff',hg:'#887e62',hi:2.05,sc:'#fff8e6',si:2.55,exp:1.1},
 {h:17.5,sky:'#d5d9c6',hs:'#ffe8c8',hg:'#7c6a50',hi:1.75,sc:'#ffd99b',si:2,exp:1.06},
 {h:19,sky:'#d9816b',hs:'#ffb28a',hg:'#584540',hi:1.24,sc:'#ff8652',si:1.25,exp:1.01},
 {h:20.5,sky:'#293a59',hs:'#495f8a',hg:'#222a36',hi:.9,sc:'#89a8dc',si:.56,exp:.96},
 {h:24,sky:'#0d1829',hs:'#263c5e',hg:'#171f26',hi:.82,sc:'#9fbdf0',si:.62,exp:.95}
];
const _skyA=new THREE.Color(),_skyB=new THREE.Color(),_hsA=new THREE.Color(),_hsB=new THREE.Color(),_hgA=new THREE.Color(),_hgB=new THREE.Color(),_scA=new THREE.Color(),_scB=new THREE.Color(),_dSky=new THREE.Color(),_dHs=new THREE.Color(),_dHg=new THREE.Color(),_dSc=new THREE.Color();
const DISASTER_SKY={
 rain:{sky:'#293542',hs:'#536578',hg:'#1d2730',hi:.85,sc:'#8fa9c2',si:.45,exp:.88,weather:'⛈ HEAVY MONSOON · CLOUDY'},
 quake:{sky:'#6f6153',hs:'#bda78e',hg:'#453c33',hi:1.45,sc:'#ebc69d',si:1.68,exp:.98,weather:'〰 EARTHQUAKE · SEISMIC DUST'},
 tsunami:{sky:'#233b4a',hs:'#4e7385',hg:'#1b2c36',hi:1.0,sc:'#96c0d4',si:.72,exp:.92,weather:'🌊 TSUNAMI SURGE · STORM'}
};
let lastPowerSampleAt=0,cachedCityPower=true,lastClockShown='',lastWeatherOverride='';

function getTimePhase(hour){
 if(hour>=5&&hour<7)return ['DAWN','CLEAR DAWN'];
 if(hour>=7&&hour<12)return ['MORNING','SUNNY MORNING'];
 if(hour>=12&&hour<17)return ['AFTERNOON','CLEAR DAY'];
 if(hour>=17&&hour<19.5)return ['SUNSET','GOLDEN SUNSET'];
 if(hour>=19.5&&hour<21)return ['DUSK','TWILIGHT DUSK'];
 return ['NIGHT','STARRY NIGHT'];
}

function updateDayNightLighting(now=performance.now(),forceHud=false){
 const minuteOfDay=((state.gameMinutes%1440)+1440)%1440;
 const hour=minuteOfDay/60;
 const clockText=formatGameTime();
 const [phase,dayWeather]=getTimePhase(hour);
 const dPreset=activeDisaster&&!activeDisaster.completed?DISASTER_SKY[activeDisaster.type]:null;
 const rainMeta=typeof RAIN_META!=='undefined'?RAIN_META[state.rainLevel||'clear']:null;
 const gatheringClouds=typeof rainSim!=='undefined'&&rainSim&&rainSim.cloudCover>.12&&state.rainLevel==='clear';
 const rainLabel=state.rainLevel&&state.rainLevel!=='clear'&&rainMeta?`${rainMeta.label}${state.rainMode==='auto'?'':' · LOCKED'}`:gatheringClouds?`☁ CLOUDS GATHERING${state.rainMode==='auto'?'':' · LOCKED'}`:`${dayWeather}${state.rainMode==='auto'?' · AUTO':' · LOCKED'}`;
 const weather=dPreset&&(activeDisaster.skyWeight||0)>.15?dPreset.weather:rainLabel;
 const isNight=hour<6||hour>=19;
 if(forceHud||clockText!==lastClockShown||weather!==lastWeatherOverride){
  lastClockShown=clockText;
  lastWeatherOverride=weather;
  const clockEl=$('#game-clock'),phaseEl=$('#time-phase'),weatherEl=$('#weather-label');
  if(clockEl){clockEl.textContent=clockText;clockEl.classList.toggle('night',isNight)}
  if(phaseEl)phaseEl.textContent=phase;
  if(weatherEl){
   weatherEl.textContent=weather;
   const wm=$('#hud-weather-mirror');if(wm)wm.textContent=weather.replace(/^[^\w]+/,'').trim();
   const rLvl=dPreset&&(activeDisaster.skyWeight||0)>.15?'heavy':(state.rainLevel||'clear');
   weatherEl.classList.toggle('rain-light',rLvl==='light');
   weatherEl.classList.toggle('rain-medium',rLvl==='medium');
   weatherEl.classList.toggle('rain-heavy',rLvl==='heavy');
  }
 }
 if(!scene||!sunLight||!hemiLight||!renderer)return;
 let a=DAY_NIGHT_KEYS[0],b=DAY_NIGHT_KEYS[DAY_NIGHT_KEYS.length-1];
 for(let i=0;i<DAY_NIGHT_KEYS.length-1;i++){
  if(hour>=DAY_NIGHT_KEYS[i].h&&hour<=DAY_NIGHT_KEYS[i+1].h){a=DAY_NIGHT_KEYS[i];b=DAY_NIGHT_KEYS[i+1];break}
 }
 const t=b.h===a.h?0:(hour-a.h)/(b.h-a.h);
 _skyA.set(a.sky);_skyB.set(b.sky);scene.background.copy(_skyA).lerp(_skyB,t);
 _hsA.set(a.hs);_hsB.set(b.hs);hemiLight.color.copy(_hsA).lerp(_hsB,t);
 _hgA.set(a.hg);_hgB.set(b.hg);hemiLight.groundColor.copy(_hgA).lerp(_hgB,t);
 hemiLight.intensity=THREE.MathUtils.lerp(a.hi,b.hi,t);
 _scA.set(a.sc);_scB.set(b.sc);sunLight.color.copy(_scA).lerp(_scB,t);
 sunLight.intensity=THREE.MathUtils.lerp(a.si,b.si,t);
 renderer.toneMappingExposure=THREE.MathUtils.lerp(a.exp,b.exp,t);
 const ambRainW=typeof rainSim!=='undefined'&&rainSim?rainSim.skyWeight:0;
 if(ambRainW>.01){
  _dSky.set('#425261');scene.background.lerp(_dSky,ambRainW);
  _dHs.set('#738699');hemiLight.color.lerp(_dHs,ambRainW);
  _dHg.set('#2a3640');hemiLight.groundColor.lerp(_dHg,ambRainW);
  hemiLight.intensity=THREE.MathUtils.lerp(hemiLight.intensity,1.08,ambRainW);
  _dSc.set('#a8bfd4');sunLight.color.lerp(_dSc,ambRainW);
  sunLight.intensity=THREE.MathUtils.lerp(sunLight.intensity,.75,ambRainW);
  renderer.toneMappingExposure=THREE.MathUtils.lerp(renderer.toneMappingExposure,.94,ambRainW);
 }
 if(dPreset&&(activeDisaster.skyWeight||0)>0){
  const w=activeDisaster.skyWeight;
  _dSky.set(dPreset.sky);scene.background.lerp(_dSky,w);
  _dHs.set(dPreset.hs);hemiLight.color.lerp(_dHs,w);
  _dHg.set(dPreset.hg);hemiLight.groundColor.lerp(_dHg,w);
  hemiLight.intensity=THREE.MathUtils.lerp(hemiLight.intensity,dPreset.hi,w);
  _dSc.set(dPreset.sc);sunLight.color.lerp(_dSc,w);
  sunLight.intensity=THREE.MathUtils.lerp(sunLight.intensity,dPreset.si,w);
  renderer.toneMappingExposure=THREE.MathUtils.lerp(renderer.toneMappingExposure,dPreset.exp,w);
  const flash=activeDisaster.lightningFlash||0;
  if(flash>0){
   _dSky.set('#a8c4e0');scene.background.lerp(_dSky,flash*.55);
   hemiLight.intensity+=flash*2.1;
   sunLight.intensity+=flash*3.0;
  }
 }
 if(scene.fog){
  scene.fog.color.copy(scene.background);
  const mist=Math.max(ambRainW,activeDisaster?.type==='rain'?(activeDisaster?.skyWeight||0):0);
  scene.fog.near=THREE.MathUtils.lerp(28,16,mist);
  scene.fog.far=THREE.MathUtils.lerp(60,40,mist);
 }
 const wetness=Math.max(typeof rainSim!=='undefined'&&rainSim?rainSim.intensity:0,activeDisaster?.type==='rain'?(activeDisaster?.skyWeight||0):0);
 if(M.road){
  M.road.roughness=THREE.MathUtils.lerp(.88,.24,wetness);
  M.road.metalness=THREE.MathUtils.lerp(.04,.28,wetness);
 }
 if(fillLight){
  fillLight.intensity=THREE.MathUtils.lerp(.55,.28,Math.max(ambRainW,hour>=19.5||hour<5.5?.6:0));
 }
 if(hour>=6&&hour<=19){
  const dt=(hour-6)/13,ang=dt*Math.PI;
  sunLight.position.set(-Math.cos(ang)*22,6+Math.sin(ang)*17,10-Math.sin(ang)*2);
 }else{
  const nh=hour<6?hour+5:hour-19,nt=nh/11,ang=nt*Math.PI;
  sunLight.position.set(Math.cos(ang)*16,8+Math.sin(ang)*12,-8);
 }
 const nightFactor=hour>=19.5||hour<5.5?1:hour>=18?(hour-18)/1.5:hour<7?(7-hour)/1.5:0;
 if(now-lastPowerSampleAt>350){
  lastPowerSampleAt=now;
  cachedCityPower=typeof getStats==='function'?getStats().power>0:true;
 }
 const weatherGlow=Math.max(activeDisaster?.skyWeight||0,ambRainW*.85);
 const festGlow=celebrationState?celebrationState.skyGlow:0;
 if(festGlow>0){
  _dSky.set('#14243d');scene.background.lerp(_dSky,festGlow*.72);
  _dHs.set('#4c71a8');hemiLight.color.lerp(_dHs,festGlow*.6);
  sunLight.color.lerp(_dSc.set('#ffd98c'),festGlow*.55);
  sunLight.intensity=Math.max(sunLight.intensity,1.5);
  renderer.toneMappingExposure=Math.max(renderer.toneMappingExposure,1.18);
 }
 if(meteorEvent){
  const mW=meteorEvent.phase==='impact'?1:Math.min(.85,(performance.now()-meteorEvent.start)/2150);
  _dSky.set(meteorEvent.phase==='impact'?'#5c2014':'#2a161b');scene.background.lerp(_dSky,mW);
  hemiLight.color.lerp(_dHs.set('#ff884d'),mW*.65);
  if(meteorEvent.phase==='impact'){
   const flash=Math.max(0,1-(performance.now()-meteorEvent.impactAt)/450);
   hemiLight.intensity+=flash*3.2;sunLight.intensity+=flash*4.0;
  }
 }
 const lampLevel=Math.max(nightFactor,weatherGlow*.7,festGlow*1.35);
 const winLevel=(cachedCityPower||festGlow>0)?Math.max(nightFactor,weatherGlow*.45,festGlow*1.65):0;
 streetLampMat.emissiveIntensity=lampLevel*2.4;
 headlightMat.emissiveIntensity=.15+Math.max(nightFactor,weatherGlow*.85,festGlow)*2.2;
 taillightMat.emissiveIntensity=.2+Math.max(nightFactor,weatherGlow*.75,festGlow)*1.6;
 M.glass.emissiveIntensity=winLevel*.95;
 for(const wm of nightWindowMats)wm.emissiveIntensity=winLevel*1.25;
 for(const lm of nightLampMats)lm.emissiveIntensity=(lm.userData.baseEmissive||.4)+lampLevel*2.1;
 const poolOpacity=Math.min(.62,lampLevel*.52);
 for(const pm of nightPoolMats)pm.opacity=poolOpacity;
}

function formatGameTime(){const minuteOfDay=((Math.floor(state.gameMinutes)%1440)+1440)%1440;return `${String(Math.floor(minuteOfDay/60)).padStart(2,'0')}:${String(minuteOfDay%60).padStart(2,'0')}`}
function tickGameClock(now){
 if(!lastCycleFrame){lastCycleFrame=now;updateDayNightLighting(now,true);return}
 const elapsed=Math.min((now-lastCycleFrame)/1000,.25);
 lastCycleFrame=now;
 if(elapsed<=0||state.campaignEnded)return;
 const nextMinutes=state.gameMinutes+elapsed*GAME_MINUTES_PER_SECOND;
 if(nextMinutes>=1440){
  const prevDay=state.day;
  state.day+=Math.floor(nextMinutes/1440);
  awardDayEconomy(prevDay,state.day,true);
  updateUI();
 }
 state.gameMinutes=nextMinutes%1440;
 const dtDays=(elapsed*GAME_MINUTES_PER_SECOND)/1440;
 if(typeof updateAmbientRain==='function')updateAmbientRain(elapsed,dtDays,now);
 updateDayNightLighting(now);
}

let fpsFrames=0,fpsLast=performance.now(),lastFrameTick=performance.now(),hardwarePopulated=false;
let aiVisionEnabled=false,aiVisionGroup=null,aiVisionVersion=0;
const aiVisionGeo=new THREE.PlaneGeometry(TILE*.92,TILE*.92);
const aiVisionMats={
 high:new THREE.MeshBasicMaterial({color:'#ff4d5a',transparent:true,opacity:.48,side:THREE.DoubleSide,depthWrite:false}),
 med:new THREE.MeshBasicMaterial({color:'#ffbe42',transparent:true,opacity:.48,side:THREE.DoubleSide,depthWrite:false}),
 low:new THREE.MeshBasicMaterial({color:'#3de8a5',transparent:true,opacity:.48,side:THREE.DoubleSide,depthWrite:false})
};
async function updateAiVisionOverlay(silent=false){
 if(!scene)return;
 if(!aiVisionEnabled){aiVisionVersion++;if(aiVisionGroup){scene.remove(aiVisionGroup);aiVisionGroup=null}return}
 if(!aiVisionGroup){aiVisionGroup=new THREE.Group();scene.add(aiVisionGroup)}
 const reqVer=++aiVisionVersion;
 const rainVal=state.rainLevel==='heavy'?1:state.rainLevel==='medium'?.65:state.rainLevel==='light'?.35:.15;
 let wasteHubs=0,totalBuildings=0;
 state.buildings.forEach(b=>{totalBuildings++;if(b.id==='waste')wasteHubs++});
 const wasteLoad=totalBuildings>0?Math.max(0,Math.min(1,(totalBuildings-wasteHubs*8)/Math.max(8,totalBuildings))):0;
 const batch=[],tiles=[];
 for(const chunkId of state.unlocked){
  if(!chunkId.includes(','))continue;
  const [cx,cz]=chunkId.split(',').map(Number);
  if(!isFrontChunkCoords(cx,cz))continue;
  const {cMin,cMax,rMin,rMax}=chunkTileBounds(cx,cz);
  for(let r=rMin;r<=rMax;r++){
   for(let c=cMin;c<=cMax;c++){
    if(!isFrontTile(c,r))continue;
    const k=key(c,r),b=state.buildings.get(k),p=worldPos(c,r);
    if(p.x>=shoreX(p.z)-.8)continue;
    const h=terrainHeight(p.x,p.z);
    const lowElev=Math.max(0,Math.min(1,1-h/.65));
    const nearWater=Math.max(0,Math.min(1,1-Math.abs(p.x-shoreX(p.z))/16));
    const drainDeficit=b?.isDrained?0:.85;
    const trafficLoad=b&&isRoadBuilding(b)?.6:.2;
    batch.push(new Float32Array([lowElev,nearWater,rainVal,drainDeficit,wasteLoad,trafficLoad]));
    tiles.push({x:p.x,y:h+.07,z:p.z});
   }
  }
 }
 if(!batch.length)return;
 const {results,elapsedMs,ips,offloaded}=await runBatchInferenceWorker(batch);
 if(reqVer!==aiVisionVersion||!aiVisionEnabled||!aiVisionGroup)return;
 aiVisionGroup.clear();
 lastMeasuredInferenceMs=Number(elapsedMs.toFixed(2));
 for(let i=0;i<results.length;i++){
  const risk=results[i].floodRisk;
  const matMesh=risk>.68?aiVisionMats.high:risk>.42?aiVisionMats.med:aiVisionMats.low;
  const m=new THREE.Mesh(aiVisionGeo,matMesh);
  m.rotation.x=-Math.PI/2;
  m.position.set(tiles[i].x,tiles[i].y,tiles[i].z);
  aiVisionGroup.add(m);
 }
 if(!silent)toast(`AI Digital Twin (${offloaded?'Worker Thread':'On-Device'}): ${results.length} tiles in ${elapsedMs.toFixed(2)} ms (${ips.toLocaleString('en-IN')} inf/s)`,3200);
}
function animate(){requestAnimationFrame(animate);const now=performance.now();const frameDt=now-lastFrameTick;lastFrameTick=now;intelOptimizer?.recordFrame(frameDt,now);fpsFrames++;if(now-fpsLast>=500){const fps=Math.round((fpsFrames*1000)/(now-fpsLast));const fpsEl=$('#fps');if(fpsEl)fpsEl.textContent=String(fps);applyIntelRenderTargets(false);fpsFrames=0;fpsLast=now}if(!hardwarePopulated&&renderer){hardwarePopulated=true;const hw=intelHardware||detectHardwareProfile(renderer.getContext());if($('#device-label'))$('#device-label').textContent=hw.deviceLabel;applyIntelRenderTargets(true)}updateVaporCoins(now);updateAmbientAudio(now);if(!state.simulationPaused){const simNow=now-simPausedAccumMs;updateOceanWaves(simNow);updateMeteorEvent(now);updateCelebration(now);if(celebrationState||meteorEvent)updateDayNightLighting(now);updateActiveDisaster(now);tickGameClock(now);updateCampaignTimer(now);updateHighwayTraffic(now);updateCityPeople(now);tickHighwayInflow(now)}if(activePanKeys.size&&camera&&controls){const forward=new THREE.Vector3();camera.getWorldDirection(forward);forward.y=0;forward.normalize();const right=new THREE.Vector3().crossVectors(forward,camera.up).normalize(),move=new THREE.Vector3();if(activePanKeys.has('w')||activePanKeys.has('arrowup'))move.add(forward);if(activePanKeys.has('s')||activePanKeys.has('arrowdown'))move.sub(forward);if(activePanKeys.has('d')||activePanKeys.has('arrowright'))move.add(right);if(activePanKeys.has('a')||activePanKeys.has('arrowleft'))move.sub(right);if(move.lengthSq()){move.normalize().multiplyScalar(.38);camera.position.add(move);controls.target.add(move)}}clampCameraBounds();controls?.update();clampCameraBounds();if(renderer&&scene&&camera){const shaking=disasterShake.lengthSq()>0;if(shaking){camera.position.add(disasterShake);controls?.target?.add(disasterShake);camera.updateMatrixWorld()}renderer.render(scene,camera);if(shaking){camera.position.sub(disasterShake);controls?.target?.sub(disasterShake)}}}

function setIntroProgress(value,status){const percent=Math.round(value);$('#loading-percent').textContent=`${percent}%`;$('#loading-status').textContent=status;$('#loading-bar').style.width=`${percent}%`}

function unlockCampaignAudio(){ensureAudioEngine();updateMuteUI()}
function showGame(starter=true){meteorEvent=null;celebrationState=null;$('#event-banner')?.classList.add('hidden');$('#intro').classList.add('hidden');$('#intro').classList.remove('setup-mode');$('#login').classList.add('hidden');$('#game').classList.remove('hidden');unlockCampaignAudio();loadCatalogModels();setTimeout(()=>{loadRoadPart('Road_Straight');loadCatalogModel(STRUCTURE_MODELS.intel);loadCatalogModel(HOUSE_MODELS.small);},650);if(starter){applyLevelPreset(getSelectedLevel().id,0);state.campaignEnded=false;state.residents=0;state.visitors=0;state.population=0;state.peakPopulation=0;state.deaths=0;state.survived=0;state.lastEvaluation=null;state.disasters=0;state.tutorialRewardGranted=false;state.rainMode='auto';state.rainLevel='clear';rainPhaseTimer=0;rainSeqIdx=0;initStarterLeveledTiles()}else updateHudLevelBadge();initScene();lastCampaignFrame=performance.now();lastCycleFrame=lastCampaignFrame;lastCampaignDisplay=-1;if(starter)addStarterCity();addPopulationUI();$('#hud-city').textContent=state.city.toUpperCase();$('#hud-commander').textContent=`COMMANDER ${state.player.toUpperCase()}`;renderTools();updateModeUI();updateDayNightLighting(lastCampaignFrame,true);updateUI();}

window.addEventListener('pointerdown',()=>ensureAudioEngine(),{once:true});
updateMuteUI();
$('#mute-btn')?.addEventListener('click',()=>{ensureAudioEngine();setAudioMuted(!audioState.muted);if(!audioState.muted)playSfx('click');toast(audioState.muted?'Sound effects muted':'Sound effects enabled')});
$('#enter-game').onclick=()=>{ensureAudioEngine();playSfx('click');if($('#enter-game').disabled)return;const intro=$('#intro');intro.classList.add('impact');setTimeout(()=>{intro.classList.remove('impact');intro.classList.add('setup-mode');introSetupMode=true;if(introCitySetup){introCitySetup.setupCity.visible=true;introCitySetup.sea.visible=false}$('#login').classList.remove('hidden');$('#player-name').focus()},420)};
function grantTutorialReward(){
 if(state.tutorialRewardGranted)return;
 state.tutorialRewardGranted=true;
 state.money+=2000;
 updateUI();
 refreshCampaignGoals();
 playSfx('coin');
 toast('🎓 Tutorial bonus +₹ 2,000 awarded! Build your city & deploy an Intel Office (₹ 10,000)!',4200);
}
function startGameBasicsTutorial(){
 launchGameBasicsTutorial({
  player:state.player,
  city:state.city,
  state,
  playSfx,
  onComplete:()=>{
   grantTutorialReward();
   showPostTutorialHighlight({durationMs:HIGHLIGHT_DURATION_MS,playSfx});
  }
 });
}
$('#guide-btn')?.addEventListener('click',()=>{playSfx('click');startGameBasicsTutorial()});
function startWithMissionComic(){
 $('#login').classList.add('hidden');
 launchIntroComicStory({
  player:state.player,
  city:state.city,
  playSfx,
  onComplete:()=>showGame(true),
  onCloudsCleared:()=>startGameBasicsTutorial()
 });
}
$('#start-city').onclick=()=>{ensureAudioEngine();playSfx('purchase');state.player=$('#player-name').value.trim()||'Aarav';state.city=$('#city-name').value.trim()||'Indiranagar';const saved=localStorage.getItem('aftershock-mvp-save-v1');if(saved){openModal('RESTORE CITY // SAVE FOUND','A local save was found. Continue or start a new city?',[{label:'NEW CITY',run:()=>{startWithMissionComic();return true}},{label:'RESTORE SAVE',primary:true,run:()=>{showGame(false);loadGame(JSON.parse(saved));updateUI();return true}}])}else startWithMissionComic()};
$$('.tab').forEach(b=>b.onclick=()=>{playSfx('click');state.tab=b.dataset.tab;$$('.tab').forEach(x=>x.classList.toggle('active',x===b));renderTools();if(state.tab==='infra')notifyGameTutorial('tab-infra');else if(state.tab==='city')notifyGameTutorial('tab-city')});
$('#next-day').onclick=()=>{playSfx('coin');advance()};
$('#save-btn').onclick=()=>{playSfx('click');saveGame()};
$('#gallery-btn')?.addEventListener('click',()=>openSavedCitiesGallery());
$('#fullscreen-btn')?.addEventListener('click',()=>{playSfx('click');if(!document.fullscreenElement)document.documentElement.requestFullscreen?.().catch(()=>{});else document.exitFullscreen?.().catch(()=>{})});
$('#quick-gallery')?.addEventListener('click',()=>openSavedCitiesGallery());
$('#rank-badges-btn')?.addEventListener('click',()=>openRankLeaderboardModal('personal'));
$('#hud-level-badge')?.addEventListener('click',openLevelSelectorModal);
renderLoginLevelSelector();
setInterval(()=>{
 if(!$('#game')?.classList.contains('hidden')&&!state.campaignEnded&&!state.simulationPaused){
  syncAchievementTelemetry();
 }
},15000);
$('#menu-btn').onclick=()=>{playSfx('modal');openModal('PAUSE // COMMAND MENU','<p>Save before returning to the title screen.</p>',[{label:'SAVE CITY',run:()=>{playSfx('click');saveGame();return false}},{label:'TITLE SCREEN',primary:true,run:()=>{saveGame();location.reload();return true}}])};
$('#zoom-in').onclick=()=>{playSfx('click');if(camera&&controls){const offset=camera.position.clone().sub(controls.target).multiplyScalar(.88);camera.position.copy(controls.target).add(offset);controls.update()}};
$('#zoom-out').onclick=()=>{playSfx('click');if(camera&&controls){const offset=camera.position.clone().sub(controls.target).multiplyScalar(1.12);camera.position.copy(controls.target).add(offset);controls.update()}};
$('#reset-view').onclick=()=>{playSfx('click');if(camera&&controls){camera.position.set(0,15.5,20.5);controls.target.set(0,0,.5);controls.update()}};
$('#rotate-building').onclick=rotateSelected;
$('#mode-view')?.addEventListener('click',()=>{playSfx('click');setGameMode('view');notifyGameTutorial('mode-view')});
$('#mode-edit')?.addEventListener('click',()=>{playSfx('click');setGameMode('edit')});
$('#action-add')?.addEventListener('click',()=>{playSfx('click');setEditAction('add')});
$('#action-level')?.addEventListener('click',()=>{playSfx('click');setEditAction('level')});
$('#action-move')?.addEventListener('click',()=>{playSfx('click');setEditAction('move')});
$('#action-remove')?.addEventListener('click',()=>{playSfx('click');setEditAction('remove')});
$$('.disaster-btn').forEach(button=>button.onclick=()=>{playSfx('modal');const type=button.dataset.disaster;openModal('DISASTER SIMULATION // CONFIRM',`<p>Trigger a controlled <b>${type.toUpperCase()}</b> stress test.</p><p>Current resilience: <b>${getStats().resilience}/100</b></p>`,[{label:'CANCEL'},{label:'TRIGGER EVENT',primary:true,run:()=>{disaster(type);return true}}])});
$('#ai-report')?.addEventListener('click',()=>{playSfx('modal');const s=getStats();openModal('RESILIENCE AI // CITY DIAGNOSTICS',`<div class="disaster-result"><small>CURRENT RESILIENCE INDEX</small><br><strong>${s.resilience}/100</strong><p>Power ${s.power}% · Water ${s.water}% · Green cover ${s.green}%</p></div><p>${s.resilience<50?'Add housing, health, power, water, drainage, and evacuation infrastructure to improve resilience.':'The city has a stable foundation. Expand carefully and test its disaster readiness.'}</p>`,[{label:'BACK TO CITY',primary:true}])});
$('#ai-more')?.addEventListener('click',()=>{if(trafficCrashes.length>0)showCrashModal(trafficCrashes[0]);else $('#ai-report')?.click()});
$('#weather-label')?.addEventListener('click',cycleRainMode);

function openIntelGrantMiniGame(rewardPerStage=500,missingNote='',onCustomClaim=null,onCloseWithoutClaim=null){
 playSfx('modal');
 state.isGrantModalOpen=true;
 syncSimulationPauseState();
 let creditedOnce=false;
 launchIntelPowerUpRescue({
  rewardPerStage,
  missingNote,
  playSfx,
  onPauseChange:paused=>{
   state.isGrantModalOpen=Boolean(paused);
   syncSimulationPauseState();
  },
  onInstantCredit:(amount,puzzleId)=>{
   if(creditedOnce)return;
   creditedOnce=true;
   intelBonusTracker.onGrantMiniGameWon();
   syncAchievementTelemetry({clearedPuzzleId:puzzleId});
   playSfx('coin');
   if(!onCustomClaim){
    state.money+=amount;
    updateUI();
    refreshCampaignGoals();
    toast(`✓ GRANT APPROVED: +₹${amount.toLocaleString('en-IN')} CREDITED!`,3200);
   }
  },
  onClaimFunds:(amount,puzzleId)=>{
   state.isGrantModalOpen=false;
   syncSimulationPauseState();
   if(onCustomClaim){onCustomClaim(amount);return}
   if(!creditedOnce){
    creditedOnce=true;
    state.money+=amount;
    updateUI();
    refreshCampaignGoals();
    syncAchievementTelemetry({clearedPuzzleId:puzzleId});
    playSfx('coin');
   }
   checkWinLoss();
  },
  onCloseWithoutClaim:()=>{
   state.isGrantModalOpen=false;
   syncSimulationPauseState();
   onCloseWithoutClaim?.();
  }
 });
}
/* Funds from Intel corporate grant triggers (awarded upon clearing challenge) */
$('#intel-grant-game-btn')?.addEventListener('click',()=>openIntelGrantMiniGame(500));
document.querySelectorAll('[data-dev-fund]').forEach(btn=>btn.addEventListener('click',()=>{
 const amt=Number(btn.dataset.devFund)||500;
 if(amt<=0)return;
 openIntelGrantMiniGame(amt,`TARGET GRANT: Beat this 1-minute challenge to earn ₹${amt.toLocaleString('en-IN')}!`);
}));
$('#dev-fund-add')?.addEventListener('click',()=>{
 const inp=$('#dev-fund-custom');
 const amt=Math.max(500,Math.round(Number(inp?.value||0)));
 if(!amt){playSfx('error');toast('Enter a valid Intel grant amount');return}
 openIntelGrantMiniGame(amt,`CUSTOM GRANT: Beat this 1-minute challenge to earn ₹${amt.toLocaleString('en-IN')}!`);
});
$('#ai-vision-btn')?.addEventListener('click',()=>{aiVisionEnabled=!aiVisionEnabled;$('#ai-vision-btn')?.classList.toggle('active',aiVisionEnabled);updateAiVisionOverlay()});
$('#ai-benchmark-btn')?.addEventListener('click',async()=>{
 playSfx('modal');
 const hw=intelHardware||detectHardwareProfile(renderer?.getContext());
 const res=runIntelBenchmark(4000);
 const workerRes=await runIntelWorkerBenchmark(4000);
 const caps=intelNpuCaps||(await probeIntelNpuCapabilities());
 const opt=intelOptimizer?.getTelemetry()||{emaFrameMs:16.7,p95FrameMs:16.7,tier:'balanced',mode:'auto'};
 const targets=intelOptimizer?.getTargets()||{label:'INTEL BALANCED',pixelRatio:1.35,shadowSize:1024};
 const rInfo=renderer?.info?.render||{calls:0,triangles:0};
 lastMeasuredInferenceMs=Number((workerRes?.workerMs??res.singleMs??0).toFixed(2));
 syncAchievementTelemetry();
 const webnnStatus=caps.webnnSupported?(caps.webnnDevice!=='none'?`READY (${caps.webnnDevice})`:'API PRESENT (FALLBACK TO WORKER)'):'NOT EXPOSED IN BROWSER (WORKER SIMD ACTIVE)';
 const webgpuStatus=caps.webgpuSupported?(caps.webgpuAdapter||'ADAPTER READY'):'WEBGL2 HARDWARE PATH';
 const modes=[['auto','AUTO (INTEL ADAPTIVE)'],['turbo','NPU TURBO (60 FPS)'],['balanced','BALANCED'],['ultra','ULTRA QUALITY']];
 openModal('⚡ INTEL AI PC & NPU OPTIMIZER',`
  <p>Real-time on-device MLP (6→8→2) + Adaptive WebGL Telemetry on your hardware:</p>
  <p><b>Processor & GPU:</b> ${hw.deviceLabel}</p>
  <p><b>WebNN / NPU Probe:</b> <b class="good">${webnnStatus}</b> · <b>WebGPU:</b> ${webgpuStatus}</p>
  <p><b>Main-Thread (4,000 inf):</b> <b class="good">${res.singleMs} ms</b> (${res.singleIps.toLocaleString('en-IN')} inf/s)</p>
  <p><b>Off-Thread Worker (4,000 inf):</b> <b class="good">${workerRes?`${workerRes.workerMs} ms (${workerRes.workerIps.toLocaleString('en-IN')} inf/s)`:'Main-thread fallback'}</b></p>
  <p><b>Render Pipeline:</b> Frame Avg <b>${opt.emaFrameMs} ms</b> · P95 <b>${opt.p95FrameMs} ms</b> · <b>${rInfo.calls}</b> draw calls · <b>${rInfo.triangles.toLocaleString('en-IN')}</b> tris</p>
  <p><b>Active Graphics Profile:</b> <b class="good">${targets.label}</b> (${Math.round(targets.pixelRatio*100)}% DPR · ${targets.shadowSize}px shadows)</p>
  <div class="signal-actions">${modes.map(([m,lbl])=>`<button type="button" class="signal-chip${opt.mode===m?' active':''}" data-intel-mode="${m}">${lbl}</button>`).join('')}</div>
 `,[{label:'CLOSE',primary:true,run:()=>true}]);
 $('#modal-root').querySelectorAll('[data-intel-mode]').forEach(btn=>btn.onclick=()=>{
  if(!intelOptimizer)return;
  intelOptimizer.setMode(btn.dataset.intelMode);
  applyIntelRenderTargets(true);
  playSfx('click');
  $('#modal-root').querySelectorAll('[data-intel-mode]').forEach(x=>x.classList.toggle('active',x===btn));
  toast(`Intel Graphics Profile: ${intelOptimizer.getTargets().label}`);
 });
});

function createStormSkyTexture(){
 const canvas=document.createElement('canvas'),cloudCanvas=document.createElement('canvas');canvas.width=512;canvas.height=256;cloudCanvas.width=512;cloudCanvas.height=128;const context=canvas.getContext('2d'),cloudContext=cloudCanvas.getContext('2d');if(!context||!cloudContext)return null;const image=context.createImageData(canvas.width,canvas.height),cloudImage=cloudContext.createImageData(cloudCanvas.width,cloudCanvas.height);let seed=7919;const random=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646};
 const fields=[[4,2],[8,4],[16,8],[32,16],[64,32]].map(([columns,rows])=>({columns,rows,values:Array.from({length:columns*rows},random)}));
 const sample=(field,x,y)=>{const fx=x*(field.columns-1),fy=y*(field.rows-1),x0=Math.floor(fx),y0=Math.floor(fy),x1=Math.min(field.columns-1,x0+1),y1=Math.min(field.rows-1,y0+1),tx=(fx-x0)**2*(3-2*(fx-x0)),ty=(fy-y0)**2*(3-2*(fy-y0)),a=field.values[y0*field.columns+x0],b=field.values[y0*field.columns+x1],c=field.values[y1*field.columns+x0],d=field.values[y1*field.columns+x1];return(a+(b-a)*tx)*(1-ty)+(c+(d-c)*tx)*ty};
 for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){const u=x/(canvas.width-1),v=y/(canvas.height-1),cloud=sample(fields[0],u,v)*.32+sample(fields[1],u,v)*.28+sample(fields[2],u,v)*.2+sample(fields[3],u,v)*.13+sample(fields[4],u,v)*.07,raw=Math.max(0,Math.min(1,(cloud-.34)/.34)),amount=raw*raw*(3-2*raw),horizon=v**1.25,base=[27+horizon*91,40+horizon*99,49+horizon*97],lightRaw=Math.max(0,Math.min(1,(cloud-.57)/.25)),light=lightRaw*lightRaw*(3-2*lightRaw),storm=[50+light*94,62+light*92,68+light*84],offset=(y*canvas.width+x)*4;image.data[offset]=base[0]*(1-amount)+storm[0]*amount;image.data[offset+1]=base[1]*(1-amount)+storm[1]*amount;image.data[offset+2]=base[2]*(1-amount)+storm[2]*amount;image.data[offset+3]=255}
 for(let y=0;y<cloudCanvas.height;y++)for(let x=0;x<cloudCanvas.width;x++){const u=x/(cloudCanvas.width-1),v=y/(cloudCanvas.height-1),cloud=sample(fields[0],u,v)*.32+sample(fields[1],u,v)*.28+sample(fields[2],u,v)*.2+sample(fields[3],u,v)*.13+sample(fields[4],u,v)*.07,raw=Math.max(0,Math.min(1,(cloud-.4)/.27)),density=raw*raw*(3-2*raw),lightRaw=Math.max(0,Math.min(1,(cloud-.59)/.22)),light=lightRaw*lightRaw*(3-2*lightRaw),offset=(y*cloudCanvas.width+x)*4;cloudImage.data[offset]=42+light*100;cloudImage.data[offset+1]=54+light*102;cloudImage.data[offset+2]=62+light*98;cloudImage.data[offset+3]=Math.min(220,density*235)*(1-v*.42)}
 context.putImageData(image,0,0);cloudContext.putImageData(cloudImage,0,0);const cover=$('#intro-cloud-cover');if(cover)cover.style.backgroundImage=`url("${cloudCanvas.toDataURL()}")`;const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.mapping=THREE.EquirectangularReflectionMapping;return texture;
}

async function buildIntroCity(city,random){
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(66,78),mat('#59645c'));ground.rotation.x=-Math.PI/2;ground.position.set(-17,-.09,0);city.add(ground);
 const sea=new THREE.Mesh(new THREE.PlaneGeometry(58,82),mat('#315c69',.3,.12));sea.rotation.x=-Math.PI/2;sea.position.set(44,-.13,0);city.add(sea);
 const setupCity=new THREE.Group();setupCity.name='setup-city-extension';setupCity.visible=false;city.add(setupCity);
 const setupGround=new THREE.Mesh(new THREE.PlaneGeometry(42,78),mat('#59645c'));setupGround.rotation.x=-Math.PI/2;setupGround.position.set(36.8,-.075,0);setupCity.add(setupGround);
 const setupRoad=mat('#39474b'),setupMark=mat('#d6cda9'),setupWindowMatrices=[],setupWindow=new THREE.Object3D();
 for(let z=-30;z<=30;z+=12){const street=new THREE.Mesh(new THREE.PlaneGeometry(43,1.65),setupRoad);street.rotation.x=-Math.PI/2;street.position.set(36.8,.008,z);setupCity.add(street);for(let x=16;x<58;x+=3.1)addBox(setupCity,x,.018,z,1.25,.012,.05,setupMark,false)}
 for(const x of [22,34,46,56]){const street=new THREE.Mesh(new THREE.PlaneGeometry(1.55,78),setupRoad);street.rotation.x=-Math.PI/2;street.position.set(x,.01,0);setupCity.add(street);for(let z=-36;z<39;z+=3.1)addBox(setupCity,x,.019,z,.05,.012,1.2,setupMark,false)}
 const setupMaterials=['#7b8380','#96968b','#707a7d','#aa9e89','#899393'].map(color=>mat(color));
 for(let z=-33;z<=33;z+=2.9)for(let x=17.5;x<=44;x+=2.9){const nearStreet=Math.min(...[22,34,46].map(road=>Math.abs(x-road)))<1.65||Math.min(...[-30,-18,-6,6,18,30].map(road=>Math.abs(z-road)))<1.65;if(nearStreet||(x>35&&z>-18)||random()<.1)continue;const edgeScale=x>29?.62:1,w=(1.65+random()*1.25)*edgeScale,d=(1.7+random()*1.1)*edgeScale,back=Math.max(0,(-z+4)/37),h=(4.8+random()*5.6+back*(4+random()*8))*edgeScale,body=setupMaterials[Math.floor(random()*setupMaterials.length)],roof=mat(random()>.65?'#4a5558':'#5f6969');addBox(setupCity,x,0,z,w,h,d,body);addBox(setupCity,x,h-.18,z,w+.1,.18,d+.1,roof);addBox(setupCity,x,0,z,w+.12,.14,d+.12,mat('#505858'));if(random()>.68)addBox(setupCity,x,h,z,.48*edgeScale,.65*edgeScale,.52*edgeScale,body);for(let floor=.55;floor<h-.45;floor+=.78){for(let offset=-w*.34;offset<=w*.34;offset+=.48*edgeScale){setupWindow.position.set(x+offset,floor,z+d/2+.025);setupWindow.rotation.set(0,0,0);setupWindow.updateMatrix();setupWindowMatrices.push(setupWindow.matrix.clone())}for(let offset=-d*.34;offset<=d*.34;offset+=.48*edgeScale){setupWindow.position.set(x+w/2+.025,floor,z+offset);setupWindow.rotation.y=Math.PI/2;setupWindow.updateMatrix();setupWindowMatrices.push(setupWindow.matrix.clone())}}if(random()>.76){const rooftop=new THREE.Mesh(new THREE.BoxGeometry(.52*edgeScale,.3*edgeScale,.46*edgeScale),mat('#485356'));rooftop.position.set(x,h+.22*edgeScale,z);setupCity.add(rooftop)}}
 const setupWindows=new THREE.InstancedMesh(new THREE.BoxGeometry(.3,.3,.045),new THREE.MeshStandardMaterial({color:'#e4e6d9',emissive:'#837354',emissiveIntensity:.52,roughness:.34}),setupWindowMatrices.length),setupWindowColor=new THREE.Color();setupWindowMatrices.forEach((matrix,index)=>{setupWindows.setMatrixAt(index,matrix);setupWindowColor.set(index%7===0?'#a1dfe0':index%3===0?'#ffe2a6':'#d8ddcf');setupWindows.setColorAt(index,setupWindowColor)});setupWindows.instanceMatrix.needsUpdate=true;if(setupWindows.instanceColor)setupWindows.instanceColor.needsUpdate=true;setupCity.add(setupWindows);
 const shoreline=new THREE.Mesh(new THREE.PlaneGeometry(.72,78),mat('#a59a7d'));shoreline.rotation.x=-Math.PI/2;shoreline.position.set(15.7,-.065,0);city.add(shoreline);
 const riverShape=new THREE.Shape();riverShape.moveTo(-5,-38);riverShape.bezierCurveTo(2,-25,-11,-13,-5,0);riverShape.bezierCurveTo(1,13,5,25,10,38);riverShape.lineTo(18,38);riverShape.bezierCurveTo(12,25,9,13,1,0);riverShape.bezierCurveTo(-5,-13,7,-25,2,-38);riverShape.closePath();
 const river=new THREE.Mesh(new THREE.ShapeGeometry(riverShape),mat('#477d89',.32,.08));river.rotation.x=-Math.PI/2;river.position.y=-.045;city.add(river);
 const roadMaterial=mat('#39474b'),marking=mat('#d6cda9');
 for(let z=-22;z<=26;z+=12){const road=new THREE.Mesh(new THREE.PlaneGeometry(63,1.35),roadMaterial);road.rotation.x=-Math.PI/2;road.position.set(-16,.005,z);city.add(road);for(let x=-44;x<15;x+=3.2)addBox(city,x,.014,z,1.2,.012,.045,marking,false)}
 for(let x=-26;x<=10;x+=12){const road=new THREE.Mesh(new THREE.PlaneGeometry(1.3,76),roadMaterial);road.rotation.x=-Math.PI/2;road.position.set(x,.008,0);city.add(road);for(let z=-35;z<37;z+=3.2)addBox(city,x,.016,z,.045,.012,1.15,marking,false)}
 for(const z of [-14,10,26]){const riverCenter=-2+z*.3;addBox(city,riverCenter,.18,z,10,.34,1.25,mat('#78817b'));for(const x of [riverCenter-4.2,riverCenter+4.2])addBox(city,x,-.1,z,.2,.45,.2,mat('#777f79'))}
 const windowMatrices=[],rows=[];for(let z=-32;z<=32;z+=2.8)rows.push(z);
 for(let row=0;row<rows.length;row++){
  const z=rows[row],riverCenter=-2+z*.3,mainRoad=Math.abs(((z+16)%12+12)%12-6)<.9;
  if(!mainRoad){for(let x=-36;x<=14;x+=2.8){const crossRoad=Math.abs(((x+26)%12+12)%12-6)<.85;if(crossRoad||Math.abs(x-riverCenter)<4.8||random()<.12)continue;
   const w=1.05+random()*.8,d=1.1+random()*.65,far=Math.max(0,(-z-3)/29),h=1.7+random()*3.5+far*(3+random()*9),body=mat(['#777f7e','#92938a','#686f73','#a49a87','#818b8c'][Math.floor(random()*5)]),roof=mat(random()>.7?'#545e60':'#626b69');
   addBox(city,x,0,z,w,h,d,body);addBox(city,x,h-.14,z,w+.08,.16,d+.08,roof);
   if(random()>.72)addBox(city,x,h,z,.28,.48,.28,body);
  const windowObject=new THREE.Object3D();for(let floor=.45;floor<h-.35;floor+=.57){for(let faceX=-.3;faceX<=.31;faceX+=.3){windowObject.position.set(x+faceX,floor,z+d/2+.018);windowObject.rotation.set(0,0,0);windowObject.updateMatrix();windowMatrices.push(windowObject.matrix.clone());windowObject.position.set(x+w/2+.018,floor,z+faceX);windowObject.rotation.y=Math.PI/2;windowObject.updateMatrix();windowMatrices.push(windowObject.matrix.clone())}}
   if(random()>.78){const rooftop=new THREE.Mesh(new THREE.BoxGeometry(.32,.22,.28),mat('#4b5557'));rooftop.position.set(x,h+.16,z);city.add(rooftop)}
  }}
  setIntroProgress(7+row/rows.length*78,'GENERATING CITY GRID...');
  await new Promise(resolve=>requestAnimationFrame(resolve));
 }
 const windows=new THREE.InstancedMesh(new THREE.BoxGeometry(.19,.2,.035),new THREE.MeshStandardMaterial({color:'#c6d6c7',emissive:'#716647',emissiveIntensity:.42,roughness:.36}),windowMatrices.length),windowColor=new THREE.Color();
 windowMatrices.forEach((matrix,index)=>{windows.setMatrixAt(index,matrix);windowColor.set(index%5===0?'#9ed0d1':index%3===0?'#f0d7a2':'#d6d7bd');windows.setColorAt(index,windowColor)});windows.instanceMatrix.needsUpdate=true;if(windows.instanceColor)windows.instanceColor.needsUpdate=true;city.add(windows);
 for(let i=0;i<42;i++){const z=-30+(i%14)*4.5,x=-34+Math.floor(i/14)*13+(random()-.5)*3;makeTree(city,x,z,.65+random()*.5)}
 const markerSpecs=[[-23,-15,'#58edda'],[7,-23,'#58edda'],[-28,8,'#f1d45c'],[2,17,'#64e7d4'],[11,1,'#ff9b62'],[-13,25,'#58edda']],markers=[];
 for(const [x,z,color] of markerSpecs){const group=new THREE.Group();group.position.set(x,.015,z);const glow=new THREE.Mesh(new THREE.CircleGeometry(1.45,40),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.075,depthWrite:false,side:THREE.DoubleSide}));glow.rotation.x=-Math.PI/2;glow.position.y=.012;group.add(glow);const ring=new THREE.Mesh(new THREE.TorusGeometry(1.28,.035,6,56),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.82,depthWrite:false}));ring.rotation.x=-Math.PI/2;ring.position.y=.05;group.add(ring);const inner=new THREE.Mesh(new THREE.TorusGeometry(.86,.012,5,48),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.48,depthWrite:false}));inner.rotation.x=-Math.PI/2;inner.position.y=.055;group.add(inner);const beam=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,1.2,6),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.22,depthWrite:false}));beam.position.y=.62;group.add(beam);city.add(group);markers.push({group,glow,phase:markers.length*.9})}
 return{markers,setupCity,sea};
}

function startIntroStorm(){const intro=$('#intro'),bolts=$$('.lightning');const strike=()=>{if(!intro.isConnected||intro.classList.contains('hidden'))return;const bolt=bolts[Math.floor(Math.random()*bolts.length)];intro.classList.add('flash');bolt.classList.add('active');if(Math.random()>.42){intro.classList.add('quake-hit');setTimeout(()=>intro.classList.remove('quake-hit'),260)}setTimeout(()=>{intro.classList.remove('flash');bolt.classList.remove('active')},150+Math.random()*100);setTimeout(strike,2200+Math.random()*3900)};setTimeout(strike,900)}

const introCanvas=$('#intro-canvas');
let introSetupMode=false,introCitySetup=null;
async function initializeIntro(){
 if(!introCanvas)return;
 const sceneIntro=new THREE.Scene();sceneIntro.background=createStormSkyTexture()||new THREE.Color('#64747a');sceneIntro.fog=new THREE.FogExp2('#64747a',.009);const cameraIntro=new THREE.PerspectiveCamera(41,1,.1,180);cameraIntro.position.set(22,25,40);cameraIntro.lookAt(0,2,0);
 try{
  const rendererIntro=new THREE.WebGLRenderer({canvas:introCanvas,antialias:true,powerPreference:'high-performance'});rendererIntro.setPixelRatio(Math.min(devicePixelRatio,1.5));rendererIntro.shadowMap.enabled=true;rendererIntro.shadowMap.type=THREE.PCFSoftShadowMap;rendererIntro.outputColorSpace=THREE.SRGBColorSpace;rendererIntro.toneMapping=THREE.ACESFilmicToneMapping;rendererIntro.toneMappingExposure=1.05;
  sceneIntro.add(new THREE.HemisphereLight('#d9e8e8','#384b4c',1.65));const cityLight=new THREE.DirectionalLight('#f0dfc4',2.35);cityLight.position.set(-12,28,18);cityLight.castShadow=true;cityLight.shadow.mapSize.set(1024,1024);sceneIntro.add(cityLight);const city=new THREE.Group();sceneIntro.add(city);
  const resize=()=>{const width=introCanvas.clientWidth||innerWidth,height=introCanvas.clientHeight||innerHeight;cameraIntro.aspect=width/height;cameraIntro.updateProjectionMatrix();rendererIntro.setSize(width,height,false)};new ResizeObserver(resize).observe(introCanvas);resize();
  let time=0;introCitySetup={markers:[],setupCity:null,sea:null};const renderIntro=()=>{if($('#intro')?.classList.contains('hidden'))return;requestAnimationFrame(renderIntro);time+=.0038;const driftX=Math.sin(time),driftZ=Math.cos(time*.72);if(introSetupMode){cameraIntro.position.x+=(18+driftX*1.5-cameraIntro.position.x)*.025;cameraIntro.position.y+=(22+Math.sin(time*.55)*.4-cameraIntro.position.y)*.025;cameraIntro.position.z+=(36+driftZ*1.2-cameraIntro.position.z)*.025;cameraIntro.lookAt(6+Math.sin(time*.42)*.5,3.8,Math.cos(time*.35)*.35)}else{cameraIntro.position.x=22+driftX*2.8;cameraIntro.position.y=25+Math.sin(time*.55)*.55;cameraIntro.position.z=40+driftZ*1.6;cameraIntro.lookAt(Math.sin(time*.42)*.65,2,Math.cos(time*.35)*.45)}const targetFov=introSetupMode?45:41;if(Math.abs(cameraIntro.fov-targetFov)>.02){cameraIntro.fov+=(targetFov-cameraIntro.fov)*.025;cameraIntro.updateProjectionMatrix()}introCitySetup.markers.forEach(marker=>{const pulse=.96+Math.sin(time*4+marker.phase)*.055;marker.group.scale.set(pulse,1,pulse);marker.group.rotation.y=time*.12;marker.glow.material.opacity=.045+(Math.sin(time*4+marker.phase)+1)*.025});rendererIntro.render(sceneIntro,cameraIntro)};renderIntro();
  setIntroProgress(4,'PREPARING COASTLINE...');introCitySetup=await buildIntroCity(city,(()=>{let seed=1357;return()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646}})());
  setIntroProgress(91,'CALIBRATING WEATHER...');await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));setIntroProgress(100,'SIMULATION READY');$('#loading-detail').textContent='CITY GRID LIVE · WEATHER MONITOR ONLINE';$('#enter-game').disabled=false;startIntroStorm();
 }catch(error){console.error('Title scene could not initialize',error);setIntroProgress(100,'GRAPHICS FALLBACK READY');$('#loading-detail').textContent='SIMULATION READY';$('#enter-game').disabled=false;startIntroStorm()}
}
initializeIntro();

$('#player-name').addEventListener('keydown',event=>{if(event.key==='Enter')$('#city-name').focus()});
$('#city-name').addEventListener('keydown',event=>{if(event.key==='Enter')$('#start-city').click()});

