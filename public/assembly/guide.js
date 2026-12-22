import * as THREE from 'three';
import {OrbitControls} from './vendor/OrbitControls.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';

const $=id=>document.getElementById(id);
const steps=[
 {title:'Meet the pieces',short:'The pieces',sub:'An exploded overview',view:'front',description:'Four decorative rails, two structural carriers, two snap-in backs and 16 small keys. Gold faces the room; the blue backs face the wall.',detail:'The model uses your actual design. Display meshes are simplified for smooth rotation; print files are unchanged. The tablet and charging cable are reference shapes.',labels:[['Gold ornaments',[115,150,-65]],['Blue snap-in backs',[-95,55,125]],['Tablet',[0,-118,45]]]},
 {title:'Join the two carriers',short:'Join carriers',sub:'Built-in dovetails & catches',view:'rear',description:'Align the lower carrier’s dovetails with the upper carrier’s sockets. Seat the lower half from the rear until the front faces are flush and the shallow catches engage.',detail:'The joint moves front-to-back, perpendicular to the portrait—not along the long side. Support both sides of the seam. Stop if it binds.',labels:[['Carrier seam · 20 mm below center',[110,-20,22]]]},
 {title:'Seat the 16 ornament keys',short:'Insert keys',sub:'Short end into the ornament',view:'rear',description:'Press each key’s shorter end into the back of its gold ornament. Use six keys in each end rail and two in each side rail. Support the plastic immediately around each socket.',detail:'Short end: about 2.35 mm into the trim. Long end: about 4 mm remains for the carrier. The keys turn amber here so you can see them; they are gold in the print.',labels:[['Six keys per end rail',[0,140,-65]],['Two per side rail',[110,0,-65]]]},
 {title:'Fit the four gold rails',short:'Fit gold trim',sub:'End rails, then sides',view:'front',description:'Bring each ornament onto the carrier, lining up all its keys before pressing. Fit the two end rails, then the side rails. The camera-side ornament goes on the viewer’s right.',detail:'Press close to the keys, a little at a time. Never press on a leaf tip. The side ornaments cover the carrier seam.',labels:[['Camera opening · viewer’s right',[-90,0,-10]]]},
 {title:'Lower the tablet into its pocket',short:'Insert tablet',sub:'Screen toward the gold face',view:'rear',description:'Lay the frame face down on a soft surface, without loading the leaf tips. Lower the tablet into the rear pocket. Its screen faces the gold trim; its front camera is on the right when viewed from the front.',detail:'USB-C is at the bottom. The bezel rests on the pads; the lit screen must not touch the frame. Check this before clipping the backs on.',labels:[['From the rear',[0,125,60]],['USB-C at bottom',[0,-130,28]]]},
 {title:'Connect and route the power cable',short:'Route power',sub:'Right-angle USB-C, bottom exit',view:'rear',description:'Plug the right-angle USB-C cable into the tablet and route it through the bottom cable groove. Leave the cable free of the panel hooks and do not trap it beneath a back panel.',detail:'The gray plug and cable illustrate the route only. Your purchased plug’s envelope and bend direction still need checking against the real pocket.',labels:[['Bottom cable groove',[0,-153,24]]]},
 {title:'Clip in the lower back first',short:'Lower back',sub:'Hooks & springs face inward',view:'rear',description:'Align the larger lower panel with the rear opening. Its hooks and spring bumps face the tablet. Seat the hooks progressively, pressing close to each hook’s root.',detail:'The lower panel spans the carrier seam. Check it is flat after cooling. Do not force a warped panel into the brittle gold carrier.',labels:[['Larger lower panel',[85,-110,45]]]},
 {title:'Clip in the upper back',short:'Upper back',sub:'Finish closing the frame',view:'rear',description:'Fit the smaller upper panel the same way, with its hooks and spring bumps facing the tablet. Work around the perimeter and check every catch has engaged.',detail:'The animation moves the whole panel to show placement. In your hands, engage the hooks one at a time—do not slam the panel flat.',labels:[['Smaller upper panel',[85,105,45]]]},
 {title:'Check her before hanging',short:'Final checks',sub:'Support the assembly as you test',view:'front',description:'With the frame supported, confirm that the tablet is captured and the screen is clear. Check charging, the camera, power and volume keys, all four speakers and the microphones.',detail:'Check retention before hanging. Use wall fixings suited to the wall and loaded weight. For service, take the frame off the wall and release the back hooks through the pry slots; leave the gold trim attached.',labels:[]}
];
let index=0, progress=1, playing=false, playAll=false, speed=1, root, parts={}, loaded=false;
let completed=new Set();try{completed=new Set(JSON.parse(localStorage.getItem('ruby-assembly-checks-v1')||'[]').filter(n=>Number.isInteger(n)&&n>0&&n<steps.length));}catch{}
let renderer,scene,camera,controls; const labels=[];
function buildSteps(){
 $('steps').replaceChildren();
 steps.forEach((s,i)=>{const b=document.createElement('button');b.className='step'+(completed.has(i)?' complete':'');b.setAttribute('aria-current',i===index?'step':'false');b.innerHTML=`<span class="number">${completed.has(i)?'✓':i===0?'•':String(i).padStart(2,'0')}</span><span class="text">${s.short}<small>${s.sub}</small></span>`;b.addEventListener('click',()=>go(i));$('steps').append(b);});
 $('count').textContent=`${completed.size} / 8 done`;
}
function saveChecks(){try{localStorage.setItem('ruby-assembly-checks-v1',JSON.stringify([...completed]));}catch{}buildSteps();}
function pause(){playing=false;playAll=false;$('play').textContent='Play assembly';}
function view(side){
 if(!camera)return;
 controls.target.set(0,-8,index===0?25:8);
 camera.position.set(side==='front'?280:260,125,side==='front'?-650:650);
 if(index===0)camera.position.set(470,140,-620);
 camera.up.set(0,1,0);camera.lookAt(controls.target);controls.update();
 $('viewName').textContent=index===0?'Exploded overview':side==='front'?'Front · faces the room':'Back · faces the wall';
}
function go(i,{auto=false}={}){
 index=Math.max(0,Math.min(steps.length-1,i));if(!auto)pause();progress=index===0||index===8?1:0;
 const s=steps[index];$('kicker').textContent=index===0?'START HERE':`STEP ${String(index).padStart(2,'0')} OF 08`;$('title').textContent=s.title;$('description').textContent=s.description;$('detail').textContent=s.detail;$('doneRow').style.display=index===0?'none':'flex';$('done').checked=completed.has(index);$('prev').disabled=index===0;$('next').disabled=index===steps.length-1;$('focusJoint').hidden=![1,2].includes(index);$('replay').disabled=index===0||index===8;
 $('labels').replaceChildren();labels.length=0;for(const [text,pos] of s.labels){const el=document.createElement('span');el.className='label';el.textContent=text;$('labels').append(el);labels.push({el,pos:new THREE.Vector3(...pos)});}
 buildSteps();view(s.view);updateParts();
}
const ease=t=>{t=THREE.MathUtils.clamp(t,0,1);return t*t*(3-2*t);};
function groupForKey(name){const i=Number(name.slice(4));const sign=i<8?-1:1;const j=i%8;if(j>=4)return sign===1?'trim_top':'trim_bottom';const y=[-96,-39,44,96][j];if(y<-76.2)return 'trim_bottom';if(y>76.2)return 'trim_top';return sign===-1?'trim_camera':'trim_plain';}
function updateParts(){
 if(!loaded)return;const p=ease(progress),trim=['trim_top','trim_bottom','trim_camera','trim_plain'];
 for(const [name,o] of Object.entries(parts)){
  o.position.copy(o.userData.base);o.visible=true;
  const carrier=name.startsWith('carrier'),key=name.startsWith('key_'),art=name.startsWith('trim'),tab=name==='tablet'||name==='screen'||name==='camera_dot'||name==='portrait';
  if(index===0){if(art)o.position.z-=65;if(key)o.position.z-=35;if(tab)o.position.z+=45;if(name==='back_lower')o.position.z+=95;if(name==='back_upper')o.position.z+=140;if(name==='carrier_lower')o.position.y-=15;}
  if(index===1){o.visible=carrier;if(name==='carrier_lower')o.position.z+=55*(1-p);}
  if(index===2){o.visible=art||key;if(art)o.position.z-=70;if(key)o.position.z+=-70+28*(1-p);}
  if(index===3){o.visible=carrier||art||key;const g=key?groupForKey(name):name;const order=trim.indexOf(g);if(order>=0)o.position.z-=60*(1-ease(progress*4-order));}
  if(index>=4){if(tab&&index===4)o.position.z+=75*(1-p);if(name==='back_lower')o.visible=index>=6;if(name==='back_upper')o.visible=index>=7;}
  if(index===6&&name==='back_lower')o.position.z+=65*(1-p);
  if(index===7&&name==='back_upper')o.position.z+=65*(1-p);
  if(key)o.material=index===2?materials.key:materials.gold;
 }
 cable.visible=index>=5;cable.position.y=index===5?-35*(1-p):0;
 $('scrub').value=Math.round(progress*1000);$('motionPercent').textContent=`${Math.round(progress*100)}%`;
}
const materials={};let cable;
async function init(){
 try{
 renderer=new THREE.WebGLRenderer({canvas:$('scene'),antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setClearColor(0x182128);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.35;
 scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(36,1,1,3000);controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.08;controls.minDistance=130;controls.maxDistance=1400;controls.addEventListener('start',()=>{if(playing)pause();});
 scene.add(new THREE.HemisphereLight(0xfff6dd,0x5c6c83,2.0));for(const [pos,color,intensity] of [[[250,350,-400],0xffe9bd,3.8],[[-300,80,350],0xc8ddff,3.2],[[0,-250,-200],0xffffff,1.8]]){const l=new THREE.DirectionalLight(color,intensity);l.position.set(...pos);scene.add(l);}
 materials.gold=new THREE.MeshStandardMaterial({color:0xcda349,metalness:.48,roughness:.38});materials.carrier=materials.gold.clone();materials.carrier.flatShading=true;materials.blue=new THREE.MeshStandardMaterial({color:0x3469c5,metalness:0,roughness:.48});materials.key=new THREE.MeshStandardMaterial({color:0xff963f,metalness:.15,roughness:.4});materials.tablet=new THREE.MeshStandardMaterial({color:0x242b32,metalness:.35,roughness:.32});materials.screen=new THREE.MeshStandardMaterial({color:0x30443d,roughness:.45});
 const gltf=await new GLTFLoader().loadAsync(new URL('./ruby-assembly.glb',import.meta.url).href);root=gltf.scene;scene.add(root);
 root.traverse(o=>{if(!o.isMesh)return;o.geometry.computeVertexNormals();parts[o.name]=o;o.userData.base=o.position.clone();o.material=o.name.startsWith('back')?materials.blue:o.name==='tablet'?materials.tablet:o.name==='screen'?materials.screen:o.name.startsWith('carrier')?materials.carrier:materials.gold;});
 const dot=new THREE.Mesh(new THREE.SphereGeometry(1.8,16,10),new THREE.MeshBasicMaterial({color:0x090b10}));dot.name='camera_dot';dot.position.set(-75.85,0,8.4);dot.userData.base=dot.position.clone();root.add(dot);parts.camera_dot=dot;
 const portraitTexture=new THREE.TextureLoader().load(new URL('./ruby.jpg',import.meta.url).href);portraitTexture.colorSpace=THREE.SRGBColorSpace;
 const portrait=new THREE.Mesh(new THREE.PlaneGeometry(141.5,226.4),new THREE.MeshBasicMaterial({map:portraitTexture}));portrait.name='portrait';portrait.rotation.y=Math.PI;portrait.position.set(0,0,8.60);portrait.userData.base=portrait.position.clone();root.add(portrait);parts.portrait=portrait;
 // Cable is schematic, not a dimensional model of the purchased plug.
 cable=new THREE.Group();const gray=new THREE.MeshStandardMaterial({color:0x919da4,metalness:.25,roughness:.5});const plug=new THREE.Mesh(new THREE.BoxGeometry(10,8,4),gray);plug.position.set(0,-127,12.15);cable.add(plug);
 const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(0,-130,12.15),new THREE.Vector3(0,-138,20),new THREE.Vector3(0,-151,23),new THREE.Vector3(0,-190,23)]);cable.add(new THREE.Mesh(new THREE.TubeGeometry(curve,40,1.4,8,false),gray));scene.add(cable);
 loaded=true;$('loading').hidden=true;go(0);new ResizeObserver(resize).observe($('viewport'));resize();
 let last=performance.now();function animate(now){requestAnimationFrame(animate);const dt=Math.min((now-last)/1000,.1);last=now;if(playing){progress=Math.min(1,progress+dt*speed/(index===3?8:5));if(progress>=1){if(playAll&&index<8){go(index+1,{auto:true});}else pause();}updateParts();}controls.update();renderer.render(scene,camera);for(const {el,pos} of labels){const v=pos.clone().project(camera);el.style.left=`${(v.x*.5+.5)*$('viewport').clientWidth}px`;el.style.top=`${(-v.y*.5+.5)*$('viewport').clientHeight}px`;el.hidden=v.z>1||Math.abs(v.x)>1||Math.abs(v.y)>1;}}
 requestAnimationFrame(animate);
 }catch(e){console.error(e);$('loading').innerHTML='The 3D view could not load.<br>Use the written instructions above, or try a browser with WebGL enabled.';}
}
function resize(){if(!renderer)return;const w=$('viewport').clientWidth,h=$('viewport').clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
$('prev').onclick=()=>go(index-1);$('next').onclick=()=>go(index+1);$('play').onclick=()=>{if(!loaded)return;if(playing){pause();return;}if(index===0||index===8)go(1);if(progress>=1)progress=0;playing=true;playAll=true;$('play').textContent='Pause';};$('replay').onclick=()=>{if(!loaded)return;pause();progress=0;playing=true;playAll=false;$('play').textContent='Pause';};$('scrub').oninput=e=>{pause();progress=Number(e.target.value)/1000;updateParts();};$('speed').onchange=e=>speed=Number(e.target.value);$('front').onclick=()=>{pause();view('front');};$('rear').onclick=()=>{pause();view('rear');};$('focusJoint').onclick=()=>{pause();const p=index===1?new THREE.Vector3(90,-20,10):new THREE.Vector3(87,135,-70);controls.target.copy(p);camera.position.copy(p).add(new THREE.Vector3(60,40,145));controls.update();};$('resetView').onclick=()=>view(steps[index].view);$('done').onchange=e=>{if(index===0)return;e.target.checked?completed.add(index):completed.delete(index);saveChecks();};$('resetChecks').onclick=()=>{completed.clear();saveChecks();$('done').checked=false;};
$('scene').addEventListener('keydown',e=>{if(e.key==='ArrowRight'){e.preventDefault();go(index+1);}if(e.key==='ArrowLeft'){e.preventDefault();go(index-1);}if(e.code==='Space'){e.preventDefault();$('play').click();}});
// Exposed read-only state supports integration smoke checks without driving the UI.
Object.defineProperty(window,'rubyAssemblyState',{get:()=>({loaded,index,progress,playing,meshNames:Object.keys(parts),completed:[...completed]})});
buildSteps();init();
