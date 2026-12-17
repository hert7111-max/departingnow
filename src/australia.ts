import * as THREE from 'three'
import { makeParkGrove, plantParkTrees, plantPalms } from './park-trees'
import { shoreline, bankWidth, bankHeight, paintBank, makeBankGeometry, makeLakeside } from './park-lakeside'
import { makeParkBirds } from './park-birds'
import { parkAmbience } from './park-ambience'
import { makeParkWalker } from './character'

export function makeAustralia() {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#c3c982')
  const camera = new THREE.OrthographicCamera(-6, 6, 4, -4, 0.1, 90)
  // Cool sky fill keeps detail in the shade while the low sun lights the clearing.
  scene.add(new THREE.HemisphereLight('#dbe8ff', '#928b64', .76))
  const sun = new THREE.DirectionalLight('#ffdfa6', 3.1)
  sun.position.set(-31, 33, -20)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, {left:-27, right:27, top:25, bottom:-25, near:12, far:82})
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = .018
  sun.shadow.bias = -0.00018
  scene.add(sun)
  let seed = 7182
  const random = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const parkRadius = 18
  const lawn = document.createElement('canvas')
  lawn.width = lawn.height = 1024
  const ctx = lawn.getContext('2d')!
  ctx.fillStyle = '#99ac51'
  ctx.fillRect(0,0,1024,1024)
  for (let i=0;i<210;i++) {
    const x=random()*1024,y=random()*1024,r=24+random()*115
    const gradient=ctx.createRadialGradient(x,y,0,x,y,r)
    gradient.addColorStop(0,i%3 ? '#53793d65' : '#eada776a')
    gradient.addColorStop(1,'#99ac5100')
    ctx.fillStyle=gradient; ctx.fillRect(x-r,y-r,r*2,r*2)
  }
  // A pale gravel path curves along the rear of the clearing.
  const path = new Path2D()
  path.moveTo(0,400); path.bezierCurveTo(370,385,520,175,1024,330)
  path.moveTo(150,1024)
  path.bezierCurveTo(100,845,435,721,343,557)
  path.bezierCurveTo(299,480,221,452,237,372)
  ctx.strokeStyle='#b5ac83'; ctx.lineWidth=51; ctx.stroke(path)
  ctx.strokeStyle='#d9c8a0'; ctx.lineWidth=44; ctx.stroke(path)
  for(let i=0;i<110000;i++) {
    ctx.fillStyle=i%3?'#67733227':'#ede89030'
    ctx.fillRect(random()*1024,random()*1024,1+random()*2,1+random()*2)
  }
  const pixelsPerUnit = lawn.width / (2 * parkRadius)
  ctx.lineWidth = 54
  const onPath = (x: number, z: number) => ctx.isPointInStroke(path,(x+parkRadius)*pixelsPerUnit,(z+parkRadius)*pixelsPerUnit)
  const trees = makeParkGrove(random,onPath).filter(t=>t.z>shoreline(t.x)+t.spread && (t.z>-7 || Math.abs(t.x)>9))
  const palmSites=[[-4.7,3.1,3.3],[-8,6.6,4.5],[8.2,1.9,4.2],[13,9,3.7],[-10,-1.4,4.6],[2.8,12.3,3.8]]
    .filter(([x,z])=>!onPath(x,z))
  const palmBreeze=plantPalms(scene,palmSites)
  const lake=makeLakeside(scene)
  // The canopy also blocks diffuse skylight near its trunk. Direct sunlight and
  // the moving leaf-shaped shadows are supplied separately by the shadow map.
  for (const tree of trees) {
    const x = (tree.x+parkRadius)*pixelsPerUnit, y = (tree.z+parkRadius)*pixelsPerUnit
    const r = (tree.spread+tree.height*.17)*pixelsPerUnit
    const shade = ctx.createRadialGradient(x,y,0,x,y,r)
    shade.addColorStop(0,'rgba(39,66,54,.36)')
    shade.addColorStop(.55,'rgba(46,77,58,.17)')
    shade.addColorStop(1,'rgba(46,77,58,0)')
    ctx.fillStyle = shade
    ctx.fillRect(x-r,y-r,2*r,2*r)
  }
  paintBank(ctx)
  const texture=new THREE.CanvasTexture(lawn); texture.colorSpace=THREE.SRGBColorSpace
  const ground=new THREE.Mesh(makeBankGeometry(),new THREE.MeshStandardMaterial({map:texture}))
  ground.receiveShadow=true; scene.add(ground)
  const shapes = { crown:new THREE.IcosahedronGeometry(1,1), rock:new THREE.IcosahedronGeometry(1,0),
    wood:new THREE.CylinderGeometry(0.75,1,1,8), leaf:new THREE.OctahedronGeometry(1), plank:new THREE.BoxGeometry(1,1,1) }
  const pose=new THREE.Object3D()
  type Shape=keyof typeof shapes
  const batches = new Map<Shape,{matrix:THREE.Matrix4,color:THREE.Color}[]>()
  function put(shape:Shape,x:number,y:number,z:number,sx:number,sy:number,sz:number,color:string,tilt=0,yaw=0) {
    pose.position.set(x,y,z);pose.scale.set(sx,sy,sz);pose.rotation.set(0,yaw,tilt);pose.updateMatrix()
    if(!batches.has(shape)) batches.set(shape,[])
    batches.get(shape)!.push({matrix:pose.matrix.clone(),color:new THREE.Color(color)})
  }
  const greens=['#536f39','#709345','#94a848','#acc755','#789d48']
  const breeze = plantParkTrees(scene, random, trees)
  const birds = makeParkBirds(scene,(x,z) =>
    Math.abs(x)<17 && Math.abs(z)<17 && !onPath(x,z) && z>shoreline(x)+.55
    && !(Math.abs(x+2.35)<1.2 && Math.abs(z+2.8)<.75)
    && palmSites.every(([px,pz])=>Math.hypot(x-px,z-pz)>.6)
    && trees.every(tree=>Math.hypot(x-tree.x,z-tree.z)>.75))
  const ambience = parkAmbience()
  for(let i=0;i<24000;i++){
    const x=random()*36-18,z=random()*36-18
    if(onPath(x,z) || z<shoreline(x)+.05) continue
    const grassCoverage=THREE.MathUtils.smoothstep(z-shoreline(x),bankWidth(x)*.48,bankWidth(x)+.18)
    if ((i*.61803398875)%1 >= grassCoverage) continue
    put('leaf',x,.045+bankHeight(x,z),z,.020,.052+random()*.07,.026,i%4?'#8ca543':'#c5be67',random()-.5)
    if(i%28===0) put('rock',x,.11,z,.035,.025,.036,i%3?'#fff0bc':'#e2b34d')
  }
  // Low banks of flowering groundcover frame the open walking area.
  for (const [cx,cz] of [[-3.7,1.9],[3.8,2.7],[-3.8,-1.5],[3.6,-1.4],[1.7,-4.6]]) {
    for(let i=0;i<65;i++){
      const x=cx+(random()-.5)*1.5,z=cz+(random()-.5)*.84,h=.14+random()*.26
      if(z<shoreline(x)+.08) continue
      put('leaf',x,h/2,z,.058,h*.62,.085,greens[i%5]!,random()-.5,random()*6)
      if(i%4===0){
        for(let j=0;j<5;j++){
          const a=j*Math.PI*2/5
          put('rock',x+Math.sin(a)*.044,h,z+Math.cos(a)*.044,.038,.023,.042,i%3?'#ffe5ac':'#eed3b6',0,a)
        }
        put('rock',x,h+.014,z,.024,.023,.024,'#d8a045')
      }
    }
  }
  let benchMesh: THREE.InstancedMesh
  // Backrest on the landward side, with the seat facing north across the lake.
  for(const x of [-2.9,-1.8]) put('plank',x,.22,-2.7,.09,.44,.46,'#505f50')
  for(let j=0;j<4;j++) put('plank',-2.35,.46,-2.92+j*.14,1.65,.08,.12,'#b38351')
  for(const x of [-2.99,-1.71]) put('plank',x,.66,-2.41,.07,.77,.07,'#586451')
  for(let j=0;j<2;j++) put('plank',-2.35,.77+j*.17,-2.42,1.67,.14,.07,'#b58555')
  for(const [shape,batch] of batches){
    const mesh=new THREE.InstancedMesh(shapes[shape],new THREE.MeshStandardMaterial({flatShading:true}),batch.length)
    if(shape==='plank') benchMesh=mesh
    batch.forEach((p,i)=>{mesh.setMatrixAt(i,p.matrix);mesh.setColorAt(i,p.color)})
    mesh.castShadow=shape!=='leaf';mesh.receiveShadow=true;scene.add(mesh)
  }
  const walker=makeParkWalker(), actor=new THREE.Group()
  actor.add(walker.root);actor.scale.setScalar(1.38);scene.add(actor)
  const ray=new THREE.Raycaster(), plane=new THREE.Plane(new THREE.Vector3(0,1,0),0)
  const goal=new THREE.Vector3(), direction=new THREE.Vector3(), focus=new THREE.Vector3()
  const cameraOffset=new THREE.Vector3(0,16,13.2)
  const keys=new Set<string>()
  let stride=0, lying=false, resting=0
  const benchFront=new THREE.Vector3(-2.35,0,-3.16)
  let benchPhase: 'none'|'around'|'approach'|'sit'='none', seated=0
  const pan = new THREE.Vector2()
  const limit=17
  const clamp=(v:number)=>THREE.MathUtils.clamp(v,-limit,limit)
  const desiredFocus = new THREE.Vector3()
  const focusHeight = .3
  const depthScale = cameraOffset.length()/cameraOffset.y
  // The oblique camera's central ray meets the lawn slightly behind its target.
  const groundOffsetZ = -focusHeight*cameraOffset.z/cameraOffset.y
  const safeRadius = parkRadius-.15
  let panLimitX = 0, panLimitZ = 0, viewportHeight = 1, aspect = 1, zoom = 1
  function constrainFocus(point: THREE.Vector3) {
    point.x = THREE.MathUtils.clamp(point.x,-panLimitX,panLimitX)
    point.y = focusHeight
    point.z = THREE.MathUtils.clamp(point.z+groundOffsetZ,-panLimitZ,panLimitZ)-groundOffsetZ
  }
  function positionCamera() {
    camera.position.copy(focus).add(cameraOffset)
    camera.lookAt(focus)
    camera.updateMatrixWorld()
  }
  const greetings = ["G’day, mate!", "Cheers!", "How ya going?", "What a ripper tune!", "Lovely day for some tunes, mate."]
  const bubble = document.createElement('div')
  bubble.className = 'park-bird-bubble'
  bubble.setAttribute('role','status')
  bubble.hidden=true
  document.body.append(bubble)
  let speaker: THREE.Object3D | null = null, remaining=0, phrase=-1
  const anchor=new THREE.Vector3()
  function greet(nx:number,ny:number) {
    const bird=birds.pick(nx,ny,camera,actor.position)
    if(!bird) return false
    speaker=bird
    remaining=3
    phrase=(phrase+1+Math.floor(Math.random()*(greetings.length-1)))%greetings.length
    bubble.textContent=greetings[phrase]
    goal.copy(actor.position)
    return true
  }
  function updateBubble(dt:number) {
    remaining-=dt
    if(!speaker || !speaker.visible || remaining<=0) {
      bubble.hidden=true
      speaker=null
      return
    }
    anchor.copy(speaker.position)
    anchor.y+=speaker.scale.y*.95
    anchor.project(camera)
    bubble.hidden=Math.abs(anchor.x)>1 || Math.abs(anchor.y)>1
    bubble.style.left=((anchor.x+1)*50)+'%'
    bubble.style.top=((1-anchor.y)*50)+'%'
  }
  function rest(){if(benchPhase!=='none' || seated>0)return;lying=true;goal.copy(actor.position);keys.clear()}

  function resize(w:number,h:number){
    viewportHeight = Math.max(1,h)
    aspect = Math.max(1,w)/viewportHeight
    updateFrustum()
  }
  function updateFrustum(){
    const half = Math.min(Math.max(5.25,3.3/aspect)/zoom,safeRadius/aspect,safeRadius/depthScale)
    panLimitX = Math.max(0,safeRadius-aspect*half)
    panLimitZ = Math.max(0,safeRadius-half*depthScale)
    constrainFocus(focus)
    positionCamera()
    camera.left=-aspect*half;camera.right=aspect*half;camera.top=half;camera.bottom=-half;camera.updateProjectionMatrix()
  }
  function animate(dt:number,time:number,music:boolean){
    breeze(time)
    palmBreeze(time)
    lake.update(time)
    if(keys.size){lying=false;benchPhase='none'}
    seated=THREE.MathUtils.clamp(seated+(benchPhase==='sit'?1:-1)*dt*1.8,0,1)
    resting=THREE.MathUtils.clamp(resting + (lying ? dt/2.25 : -dt/1.35),0,1)
    direction.copy(goal).sub(actor.position)
    direction.y=0
    if(keys.size) direction.set(Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft')),0,Number(keys.has('ArrowDown'))-Number(keys.has('ArrowUp')))
    const step=resting>0 || seated>0 || benchPhase==='sit'?0:Math.min(dt*3.1,direction.length())
    if(step>.001){
      direction.normalize()
      const nextX=clamp(actor.position.x+direction.x*step)
      if(actor.position.z>=shoreline(nextX)+.45) actor.position.x=nextX
      const nextZ=Math.max(shoreline(actor.position.x)+.45,clamp(actor.position.z+direction.z*step))
      actor.position.z=nextZ
      actor.position.x=clamp(actor.position.x)
      actor.position.z=clamp(actor.position.z)
      actor.rotation.y+=Math.atan2(Math.sin(Math.atan2(direction.x,direction.z)-actor.rotation.y),Math.cos(Math.atan2(direction.x,direction.z)-actor.rotation.y))*Math.min(1,dt*14)
      stride+=step*6.5
    }
    if(Math.hypot(actor.position.x-goal.x,actor.position.z-goal.z)<.03){
      if(benchPhase==='around'){benchPhase='approach';goal.copy(benchFront)}
      else if(benchPhase==='approach'){benchPhase='sit'}
    }
    if(benchPhase==='sit'){
      const delta=Math.PI-actor.rotation.y
      actor.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*Math.min(1,dt*12)
    }
    if(keys.size) goal.copy(actor.position)
    birds.update(dt,focus,actor.position)
    actor.position.y=bankHeight(actor.position.x,actor.position.z)
    walker.pose(stride,step>.001,music,time,resting,seated)
    desiredFocus.set(actor.position.x+pan.x,focusHeight,actor.position.z+pan.y)
    constrainFocus(desiredFocus)
    focus.lerp(desiredFocus,1-Math.exp(-dt*6))

    positionCamera()
    updateBubble(dt)
  }
  function zoomBy(factor: number, nx: number, ny: number) {
    const half = camera.top
    const previousFocus = focus.clone()
    zoom = THREE.MathUtils.clamp(zoom*factor,.8,3.4)
    updateFrustum()
    const change = half-camera.top
    focus.x = previousFocus.x+(nx*2-1)*aspect*change
    focus.z = previousFocus.z+(ny*2-1)*depthScale*change
    constrainFocus(focus)
    pan.set(focus.x-actor.position.x,focus.z-actor.position.z)
    positionCamera()
  }
  return {scene,camera,resize,animate,setWaterLayer:lake.setLayer,keys,rest,greet,ambience,zoomBy,pan(dx:number,dy:number){
    const unit = camera.top*2/viewportHeight
    focus.x -= dx*unit
    focus.z -= dy*unit*depthScale
    constrainFocus(focus)
    pan.set(focus.x-actor.position.x,focus.z-actor.position.z)
    positionCamera()
  },stop(){speaker=null;bubble.hidden=true;keys.clear();goal.copy(actor.position)}, go(x:number,y:number){
    lying=false;pan.set(0,0)
    ray.setFromCamera(new THREE.Vector2(x*2-1,1-y*2),camera)
    if(ray.intersectObject(benchMesh,false).length){
      if(benchPhase==='sit')return
      if(actor.position.z>benchFront.z+.1){
        benchPhase='around'
        goal.set(benchFront.x+(actor.position.x<benchFront.x?-1:1)*1.25,0,benchFront.z)
      }else{benchPhase='approach';goal.copy(benchFront)}
      return
    }
    benchPhase='none'
    if(ray.ray.intersectPlane(plane,goal)){goal.x=clamp(goal.x);goal.z=Math.max(shoreline(goal.x)+.45,clamp(goal.z))}
  }}
}
