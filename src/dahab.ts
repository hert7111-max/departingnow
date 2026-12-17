import * as THREE from 'three'
import { cafePhysics, rearCushionZ, type Seat } from './dahab-motion'
import { makeTraveler } from './dahab-traveler'
import { makeAwning } from './dahab-awning'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeBeachDogs, makeCoast } from './dahab-coast'

function texture(kind:'sand'|'wood'|'rug'|'braid'|'reed'|'linen') {
  const canvas=document.createElement('canvas')
  const size=canvas.width=canvas.height=1024
  const ctx=canvas.getContext('2d')!
  const striped=['#bb6057','#f0c09a','#37525d','#eadac4','#ae3e48','#ebd6ac','#d69a50','#313544','#e1c7ac','#6b9994','#e8d4ba','#84414c']
  ctx.fillStyle={sand:'#d8b499',wood:'#925f41',rug:'#e6caaa',braid:'#382f37',reed:'#c89962',linen:'#ece0c9'}[kind]
  ctx.fillRect(0,0,size,size)
  if(kind==='braid'||kind==='reed'){
    const pitch=kind==='reed'?10:21
    for(let r=1;r<740;r+=pitch){
      ctx.lineWidth=pitch*.95
      ctx.strokeStyle=kind==='reed' ? '#d3ac78' : Math.round(r/pitch)%2 ? '#d96d62' : '#35323f'
      ctx.beginPath();ctx.arc(512,512,r,0,Math.PI*2);ctx.stroke()
      ctx.lineWidth=2
      for(let a=0;a<Math.PI*2;a+=6/r){
        ctx.save();ctx.translate(512+r*Math.cos(a),512+r*Math.sin(a));ctx.rotate(a)
        ctx.strokeStyle='#24131285';ctx.beginPath();ctx.moveTo(-pitch*.46,-2);ctx.lineTo(0,2);ctx.lineTo(pitch*.46,-2);ctx.stroke()
        ctx.translate(0,2);ctx.strokeStyle='#fff2d95e';ctx.stroke();ctx.restore()
      }
    }
  }
  if(kind==='rug'){
    for(let y=0,i=0;y<size;i++){
      const h=6+Math.floor(Math.random()*24)
      ctx.fillStyle=striped[i%striped.length];ctx.fillRect(0,y,size,h)
      if(i%4===0)for(let x=0;x<size;x+=16){
        ctx.fillStyle='#fae6c5';ctx.fillRect(x,y+h*.4,8,3)
      }
      y+=h
    }
  }
  if(kind==='wood'){
    for(let i=0;i<1600;i++){
      const y=Math.random()*size
      ctx.strokeStyle=i%3?'#3b160c22':'#f3c79735'
      ctx.beginPath();ctx.moveTo(0,y);ctx.bezierCurveTo(300,y+15,620,y-14,1024,y);ctx.stroke()
    }
  }
  const pixels=ctx.getImageData(0,0,size,size)
  for(let i=0;i<pixels.data.length;i+=4){
    const x=i/4%size,y=Math.floor(i/4/size)
    const weave=kind==='rug'||kind==='linen' ? 10*Math.sin(x*1.5)+9*Math.sin(y*1.4) : 0
    const speckle=(Math.random()-.5)*(kind==='sand'?86:30)+weave
    for(let c=0;c<3;c++) pixels.data[i+c]+=speckle
  }
  ctx.putImageData(pixels,0,0)
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  map.wrapS=map.wrapT=THREE.RepeatWrapping
  map.anisotropy=8
  if(kind==='sand')map.repeat.set(12,6)
  if(kind==='rug')map.repeat.set(1,1)
  return new THREE.MeshStandardMaterial({map,bumpMap:map,bumpScale:kind==='sand'?.022:.009,roughness:.91})
}

export function makeDahab(){
  const scene=new THREE.Scene()
  scene.fog=new THREE.FogExp2('#b6d0df',.0061)
  const camera=new THREE.PerspectiveCamera(61,1,.035,460)
  const sun=new THREE.DirectionalLight('#ffe6bf',3.25)
  sun.position.set(-6,9,-4)
  sun.castShadow=true
  sun.shadow.radius=2.4
  Object.assign(sun.shadow.camera,{left:-11,right:11,top:10,bottom:-10,near:.1,far:38})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.009;sun.shadow.bias=-.00018
  scene.add(sun,new THREE.HemisphereLight('#dcefff','#e2b494',1.52))
  // Soft light reflected from the sunlit sand at the open front.
  const bounce=new THREE.PointLight('#ffdaac',4.2,7,1.4)
  bounce.position.set(-1.2,1.92,.68)
  scene.add(bounce)
  const awning=makeAwning(scene)
  const sea=makeCoast(scene),dogs=makeBeachDogs(scene)
  const wood=texture('wood'), rug=texture('rug'), linen=texture('linen')
  const braid=texture('braid'),reed=texture('reed'), sand=texture('sand')
  const cane=new THREE.MeshStandardMaterial({color:'#cca16e',roughness:.76})
  const dark=new THREE.MeshStandardMaterial({color:'#64412e'})
  const ceramic=new THREE.MeshStandardMaterial({color:'#f0e3c9',roughness:.4})
  const tea=new THREE.MeshStandardMaterial({color:'#3c2119'})
  const aqua=new THREE.MeshStandardMaterial({color:'#208f96',roughness:.15,transparent:true,opacity:.82})
  const contactMap=document.createElement('canvas')
  contactMap.width=contactMap.height=128
  const ctx=contactMap.getContext('2d')!
  const fade=ctx.createRadialGradient(64,64,0,64,64,64)
  fade.addColorStop(0,'#28150fa0');fade.addColorStop(.6,'#28150f72');fade.addColorStop(1,'#28150f00')
  ctx.fillStyle=fade;ctx.fillRect(0,0,128,128)
  const contact=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(contactMap),transparent:true,depthWrite:false})
  function shade(x:number,z:number,w:number,d:number,yaw:number){
    place(new THREE.PlaneGeometry(w,d).rotateX(-Math.PI/2),contact,x,.035,z,yaw)
  }
  const staticParts=new Map<THREE.Material,THREE.BufferGeometry[]>()
  // Bake static furniture by material. Individual woven strands share draw calls.
  function place(geo:THREE.BufferGeometry,mat:THREE.Material,x:number,y:number,z:number,yaw=0){
    geo.rotateY(yaw);geo.translate(x,y,z)
    if(!staticParts.has(mat))staticParts.set(mat,[])
    staticParts.get(mat)!.push(geo)
  }
  const box=(m:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number,yaw=0,r=.012)=>
    place(new RoundedBoxGeometry(w,h,d,2,r),m,x,y,z,yaw)
  const cylinder=(m:THREE.Material,x:number,y:number,z:number,r:number,h:number)=>
    place(new THREE.CylinderGeometry(r,r*.98,h,48),m,x,y,z)
  function rod(m:THREE.Material,points:number[][],r:number){
    const curve=new THREE.CatmullRomCurve3(points.map(([x,y,z])=>new THREE.Vector3(x,y,z)))
    place(new THREE.TubeGeometry(curve,points.length===2?1:24,r,8),m,0,0,0)
  }
  function sandHeight(x:number,z:number){
    const shore=3.45+.18*Math.sin(x*1.7)+.09*Math.cos(x*3.4)
    const depth=Math.max(0,-z-shore)
    return -Math.min(.2*depth,.16+.022*depth)
  }
  const beach=new THREE.PlaneGeometry(100,50,180,200)
  beach.rotateX(-Math.PI/2); beach.translate(0,0,10)
  const floor=beach.getAttribute('position')
  for(let i=0;i<floor.count;i++){
    const x=floor.getX(i)
    floor.setY(i,sandHeight(x,floor.getZ(i)))
  }
  beach.computeVertexNormals()
  place(beach,sand,0,0,0)
  const physics=cafePhysics()
  const seats:Seat[]=[],seatTargets:THREE.Mesh[]=[]
  const pickBox=new THREE.BoxGeometry()
  const pickMaterial=new THREE.MeshBasicMaterial()
  function registerSeat(x:number,z:number,yaw:number,chair:boolean){
    const seat={x,z,yaw,chair}
    seats.push(seat)
    physics.box(x,z,chair ? .34 : .52,chair ? .46 : .365,yaw)
    function target(w:number,h:number,d:number,y:number,offset:number){
      const mesh=new THREE.Mesh(pickBox,pickMaterial)
      mesh.scale.set(w,h,d)
      mesh.position.set(x+offset*Math.sin(yaw),y,z+offset*Math.cos(yaw))
      mesh.rotation.y=yaw
      mesh.userData.seat=seat
      mesh.updateMatrixWorld()
      seatTargets.push(mesh)
    }
    if(chair){
      target(.66,.14,.67,.39,0)
      target(.66,.65,.19,.73,-.35)
    }else target(1.04,.23,.73,.15,0)
  }
  function chair(x:number,z:number,yaw:number){
    registerSeat(x,z,yaw,true)
    function strand(points:number[][],r=.013){
      rod(cane,points.map(([u,y,v])=>[x+u*Math.cos(yaw)+v*Math.sin(yaw),y,z-u*Math.sin(yaw)+v*Math.cos(yaw)]),r)
    }
    for(const s of [-1,1]){
      const u=s*.31
      strand([[u,.02,.35],[u,.38,.29],[u,.43,-.26],[u,1.04,-.45]],.027)
      strand([[u,.02,-.36],[u,.4,-.21],[u,.62,-.31],[u,.62,.31],[u,.39,.32]],.023)
      strand([[u,.045,.29],[u,.37,-.28]],.02)
      strand([[u,.04,-.34],[u,.37,.27]],.02)
      strand([[-.31,.13,s*.32],[.31,.13,s*.32]],.017)
    }
    for(let i=0;i<=16;i++){
      const v=i/16
      strand([[-.31,.395,v*.58-.26],[.31,.395,v*.58-.26]],.016)
      strand([[-.31,.43+v*.61,-.26-v*.19],[.31,.43+v*.61,-.26-v*.19]],i%8===0?.022:.009)
    }
    for(let i=-5;i<=5;i++)strand([[i*.053,.42,-.25],[i*.053,1.055,-.44]],.012)
    for(const s of [-1,1])for(let i=0;i<3;i++)strand([[s*.29,.49+i*.12,-.26-i*.04],[-s*.29,.72+i*.12,-.34-i*.04]],.01)
  }
  function drinks(x:number,y:number,z:number){
    cylinder(ceramic,x,y+.066,z,.067,.132)
    cylinder(tea,x,y+.134,z,.058,.003)
    for(let i=-2;i<=2;i++)rod(cane,[[x,y+.13,z],[x+i*.024,y+.235+.016*Math.sin(i),z+i*.009]],.005)
    cylinder(aqua,x+.23,y+.094,z+.07,.054,.188)
    rod(dark,[[x+.23,y+.12,z+.07],[x+.17,y+.29,z+.06]],.006)
  }
  function table(x:number,z:number,r:number,h:number,mat:THREE.Material){
    physics.circle(x,z,r)
    shade(x,z,r*2.75,r*2.75,0)
    for(const s of [-1,1])for(const k of [-1,1]){
      const u=x+s*r*.52,v=z+k*r*.52
      rod(cane,[[u,0,v],[x+s*r*.36,h-.04,z+k*r*.36]],.034)
      rod(cane,[[u,.045,v],[x-s*r*.36,h-.055,z+k*r*.36]],.016)
    }
    cylinder(wood,x,h-.038,z,r,.071)
    cylinder(mat,x,h+.004,z,r*.996,.014)
    drinks(x-.11,h+.012,z)
  }
  for(const x of [-7.5,-4.2,4.3,7.8]){
    table(x,-2.35,.56,.68,reed)
    chair(x-.97,-2.28,1.82);chair(x+.94,-2.43,-1.52);chair(x,-1.31,Math.PI+.17)
  }
  function cushion(x:number,z:number,yaw:number,m:THREE.Material){
    // Turn inward without changing the oriented box footprint.
    const center=x< -3?-5.3:x>3?5.48:.31
    registerSeat(x,z,yaw+(x>center && x!==.36?Math.PI:0),false)
    shade(x,z,1.54,1.15,yaw)
    const geo=new RoundedBoxGeometry(1.04,.17,.73,6,.082)
    const p=geo.getAttribute('position')
    for(let i=0;i<p.count;i++){
      const u=p.getX(i),v=p.getZ(i)
      const puff=Math.max(0,1-(u/.52)**2)*Math.max(0,1-(v/.365)**2)
      p.setY(i,p.getY(i)*(1+.68*puff)+.005*Math.sin(38*u+v*11))
    }
    geo.computeVertexNormals()
    place(geo,m,x,.151,z,yaw)
  }
  box(rug,.43,.014,2.82,4.34,.028,4.7,.035)
  for(const s of [-1,1])for(let i=0;i<55;i++){
    const x=.43+(i-27)*.077
    const z=2.82+s*2.35-(x-.43)*.035
    rod(linen,[[x+s*.08,.02,z],[x+s*.08+.02*Math.sin(i),.012,z+s*.11]],.006)
  }
  table(.77,2.9,.78,.33,braid)
  table(.66,.88,.63,.31,reed)
  for(const s of [-1,1])for(let i=0;i<4;i++)cushion(.31+s*1.71,.95+i*1.13,1.57+.09*Math.sin(i*3+s),i%2===0?rug:linen)
  cushion(.36,rearCushionZ,-.14,linen)
  for(const x of [-5.3,5.48]){
    box(rug,x,.016,2.7,3.4,.03,3.8)
    table(x,2.4,.69,.34,reed)
    for(const s of [-1,1])cushion(x+s*1.17,2.55,1.47,rug)
  }
  chair(-1.95,1.13,1.91)
  chair(-2.09,3.16,1.34)
  chair(2.83,1.53,-1.76)
  chair(2.84,3.74,-1.16)
  // Weathered timber pergola and an open strip of sun down the middle.
  const posts:THREE.Mesh[]=[]
  for(const x of [-8,-2.72,2.95,8]){
    for(const z of [-.33,5.8]){
      const post=new THREE.Mesh(new RoundedBoxGeometry(.146,3.22,.15,2,.012),wood)
      post.position.set(x,1.61,z)
      post.castShadow=post.receiveShadow=true
      scene.add(post)
      posts.push(post)
      physics.box(x,z,.073,.075)
      for(let j=0;j<7;j++)cylinder(cane,x,2.73+j*.019,z,.112,.014)
      rod(wood,[[x,2.49,z],[x+.57,3.11,z]],.043)
    }
    box(wood,x,3.09,2.75,.14,.19,6.6)
  }
  for(const side of [-1,1]){
    const x=side*8.94
    physics.box(x,2.75,.1,3.15)
    for(const z of [-.34,1.72,3.78,5.84,7.9,9.96])box(wood,x,1.57,z,.19,3.14,.16)
    for(const y of [.09,1.04,3.08])box(wood,x,y,4.81,.19,.15,10.49)
  }
  for(const x of [-3.31,3.54])box(wood,x,3.09,2.75,.12,.14,6.2)
  for(const z of [-.33,5.8])box(wood,0,3.12,z,19,.19,.15)
  // Slats meet over the rafters. Stagger the wide openings between bays
  // so the cast light breaks into patches instead of crossing the entire floor.
  const rafters=[-9,-5.6,-2.72,.85,2.95,5.8,9]
  for(const x of [-5.6,.85,5.8])box(wood,x,3.18,4.84,.085,.11,10.38)
  for(let bay=0;bay<rafters.length-1;bay++){
    const left=rafters[bay],right=rafters[bay+1]
    const slope=.22+.06*Math.sin(bay*3.4)
    const reach=(right-left)*slope*.5
    let z=-.34-reach
    for(let i=0;z<10.04+reach;i++){
      const phase=i+bay*7
      const width=.185+.055*Math.sin(phase*2.31)
      const gap=.021+.012*Math.cos(phase*1.76)+.18*Math.max(0,Math.cos(phase*1.09))**4
      const slat=new THREE.BoxGeometry(right-left,.035,width)
      const v=slat.getAttribute('position')
      for(let j=0;j<v.count;j++){
        v.setZ(j,THREE.MathUtils.clamp(z+width*.5+v.getZ(j)+slope*v.getX(j),-.34,10.04))
      }
      slat.computeVertexNormals()
      place(slat,wood,(left+right)*.5,3.25,0)
      z+=width+gap
    }
  }
  // Low masonry edging separates the woven rugs from the beach seating.
  const stones=['#98715d','#b98d72','#b5a18a','#796e63'].map(color=>new THREE.MeshStandardMaterial({color}))
  for(const side of [-1,1])physics.box(side*5.48,-.61,3.25,.18)
  for(const side of [-1,1])for(let i=0;i<13;i++){
    const x=side*(2.6+i*.49)
    box(stones[(i+1)%4],x,.105,-.61,.49,.22,.32,0,.055)
    box(stones[(i+2)%4],x+.12,.236,-.61,.49,.06,.35,0,.02)
  }
  for(const [mat,parts] of staticParts){
    const merged=mergeGeometries(parts.map(g=>g.index?g.toNonIndexed():g))
    const object=new THREE.Mesh(merged,mat)
    object.castShadow=object.receiveShadow=mat!==contact
    scene.add(object)
    parts.forEach(g=>g.dispose())
  }
  const traveler=makeTraveler(scene)
  const player=traveler.root
  player.position.set(-.48,.03,2.29)
  player.rotation.y=.24
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),contact)
  scene.add(shadow)
  const keys=new Set<string>()
  const ray=new THREE.Raycaster()
  const beachPlane=new THREE.Plane(new THREE.Vector3(0,1,0),0)
  const goal=new THREE.Vector3(),cameraTarget=new THREE.Vector3()
  let path:THREE.Vector3[]=[]
  let pending:Seat|undefined,seat:Seat|undefined
  const approach=new THREE.Vector3()
  let phase=0,walking=0,rest=0,posture=0
  function stop(){keys.clear();path=[];pending=undefined}
  let restingYaw=0
  function chooseRestAngle(lying:boolean){
    const p=player.position
    for(let i=0;i<36;i++){
      const a=player.rotation.y+Math.ceil(i/2)*(i%2?1:-1)*Math.PI/18
      const free=(d:number)=>physics.clear(p.x+d*Math.sin(a),p.z+d*Math.cos(a))
      if(free(.24) && (!lying || (free(-.22)&&free(-.46)&&free(-.68)))){
        restingYaw=a
        return true
      }
    }
    return false
  }
  let jumpTime=1,elevation=0,wasWet=false
  const foot=new THREE.Vector3(),velocity=new THREE.Vector3()
  function jump(){
    if(jumpTime>=.9 && !seat && !rest && !posture)jumpTime=0
  }
  function relax(){
    if(jumpTime<.9 || player.position.y<-.12)return
    stop()
    if(seat){posture=0;return}
    if(!posture){
      const near=seats.filter(s=>(s.z<-.61)===(player.position.z<-.61) && Math.hypot(player.position.x-s.x,player.position.z-s.z)<.93)
        .sort((a,b)=>Math.hypot(player.position.x-a.x,player.position.z-a.z)-Math.hypot(player.position.x-b.x,player.position.z-b.z))[0]
      if(near){pending=near;return}
    }
    if(posture===2){posture=0;return}
    if(chooseRestAngle(posture===1))posture++
    else posture=0
  }
  function walkTo(x:number,y:number){
    ray.setFromCamera(new THREE.Vector2(x*2-1,1-y*2),camera)
    const hit=ray.intersectObjects(seatTargets,false)[0]
    if(!hit && !ray.ray.intersectPlane(beachPlane,goal))return
    if(!hit && goal.z< -4){
      beachPlane.constant=.12
      ray.ray.intersectPlane(beachPlane,goal)
      beachPlane.constant=0
    }
    stop()
    posture=0
    pending=hit?.object.userData.seat
    if(pending===seat && seat){pending=undefined;return}
    if(pending)goal.set(pending.x,0,pending.z)
    path=physics.route(seat?approach:player.position,goal.x,goal.z,pending)
  }
  function advance(t:number,dt:number){
    const held=(a:string,b:string)=>Number(keys.has(a)||keys.has(b))
    let dx=held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')
    let dz=held('KeyS','ArrowDown')-held('KeyW','ArrowUp')
    const pos=player.position
    pos.y-=elevation
    if(dx||dz){
      posture=0
      path=[]
      pending=undefined
      const a=yaw
      ;[dx,dz]=[dx*Math.cos(a)+dz*Math.sin(a),dz*Math.cos(a)-dx*Math.sin(a)]
    }else if(!seat && !path.length && pending && rest===0 && jumpTime>=.9){
      if(Math.hypot(pending.x-pos.x,pending.z-pos.z)<1.02){
        seat=pending
        approach.copy(pos)
        posture=1
      }
      pending=undefined
    }
    rest+=THREE.MathUtils.clamp(posture-rest,-dt*1.72,dt*1.72)
    const startX=pos.x,startZ=pos.z
    if(rest===0 && !seat){
      let budget=dt*1.68
      if(path.length){
        while(path.length && budget>0){
          const next=path[path.length-1]
          const vx=next.x-pos.x,vz=next.z-pos.z
          const distance=Math.hypot(vx,vz)
          if(distance<.0001){path.pop();continue}
          const step=Math.min(budget,distance)
          physics.move(pos,vx*step/distance,vz*step/distance)
          budget-=step
          if(Math.hypot(next.x-pos.x,next.z-pos.z)<.0001)path.pop()
          else if(step===distance){stop();break}
        }
      }else if(dx||dz){
        const scale=budget/Math.hypot(dx,dz)
        physics.move(pos,dx*scale,dz*scale)
      }
      dx=pos.x-startX
      dz=pos.z-startZ
    }
    const moving=Math.hypot(pos.x-startX,pos.z-startZ)>.001
    if(moving){
      const turn=Math.atan2(dx,dz)-player.rotation.y
      player.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-dt*13))
    }
    if(!seat && posture){
      const turn=restingYaw-player.rotation.y
      player.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-dt*14))
    }
    if(seat){
      const s=THREE.MathUtils.smoothstep(rest,0,1)
      const angle=seat.yaw-player.rotation.y
      player.rotation.y+=Math.atan2(Math.sin(angle),Math.cos(angle))*(1-Math.exp(-dt*13))
      const shift=seat.chair ? .11 : 0
      pos.set(THREE.MathUtils.lerp(approach.x,seat.x+shift*Math.sin(seat.yaw),s),
        THREE.MathUtils.lerp(approach.y,seat.chair ? .415 : .284,s)+(seat.chair ? .24 : .15)*Math.sin(s*Math.PI),
        THREE.MathUtils.lerp(approach.z,seat.z+shift*Math.cos(seat.yaw),s))
      if(!rest)seat=undefined
    }else{
      const carpet=pos.z>.43 && (Math.abs(pos.x-.43)<2.17 || Math.abs(Math.abs(pos.x)-5.4)<1.7)
      pos.y=THREE.MathUtils.lerp(pos.y,sandHeight(pos.x,pos.z)+(carpet ? .03 : 0),1-Math.exp(-dt*21))
    }
    const wet=pos.y<-.12
    shadow.visible=!seat && !wet
    shadow.position.copy(pos)
    shadow.position.y=Math.max(-.11,pos.y+.012)
    shadow.rotation.y=player.rotation.y
    shadow.scale.set(.94,1,.61+rest*.65)
    walking=THREE.MathUtils.lerp(walking,Number(moving),1-Math.exp(-dt*15))
    // Keep the grounded transform independent of the jump and its landing.
    const previous=jumpTime
    jumpTime=Math.min(1,jumpTime+dt)
    const flight=THREE.MathUtils.clamp((jumpTime-.12)/.64,0,1)
    const air=4*flight*(1-flight)
    const compress=jumpTime<.12?Math.sin(Math.PI*jumpTime/.12):
      jumpTime>.76 && jumpTime<.9?Math.sin(Math.PI*(jumpTime-.76)/.14):0
    elevation=.63*air
    pos.y+=elevation
    const lastStep=Math.floor(phase/Math.PI)
    phase+=dt*9*walking
    const step=Math.floor(phase/Math.PI)
    const landing=previous<.76 && jumpTime>=.76
    const takeoff=previous<.12 && jumpTime>=.12
    const touching=wet && pos.y<-.12
    if(wet && (landing || takeoff || (touching && (!wasWet || (moving && step!==lastStep))))){
      velocity.set(pos.x-startX,0,pos.z-startZ).multiplyScalar(1/Math.max(.001,dt))
      const side=step%2?-.10:.10
      foot.copy(pos)
      if(!landing && !takeoff){
        foot.x+=side*Math.cos(player.rotation.y)
        foot.z-=side*Math.sin(player.rotation.y)
      }
      sea.splash(foot,velocity,landing ? 1.28 : takeoff ? .88 : .62)
    }
    wasWet=touching
    traveler.pose(t,phase,walking,rest,seat?.chair,air,compress)
  }
  let yaw=0,pitch=-.23,fov=54
  camera.position.set(.04,1.62,5.43)
  function resize(w:number,h:number){
    camera.aspect=w/h
    camera.fov=Math.min(71,fov+Math.max(0,1-camera.aspect)*25,THREE.MathUtils.radToDeg(2*Math.atan(1.35/camera.aspect)))
    camera.updateProjectionMatrix()
    moveView(0,0)
  }
  function moveView(dx:number,dy:number){
    const half=THREE.MathUtils.degToRad(camera.fov/2)
    pitch=THREE.MathUtils.clamp(pitch-dy*.0026,-.42,-.085)
    // Keep even the extreme corner rays facing the beach at maximum zoom-out.
    const forward=Math.cos(pitch)-Math.abs(Math.sin(pitch))*Math.tan(half)
    const limit=Math.min(.74,Math.atan2(forward,camera.aspect*Math.tan(half))-.025)
    yaw=THREE.MathUtils.clamp(yaw-dx*.0026,-limit,limit)
  }
  function zoom(delta:number){
    fov=THREE.MathUtils.clamp(fov*Math.exp(delta*.001),25,62)
    resize(innerWidth,innerHeight)
  }
  function resetView(){yaw=0;pitch=-.23;fov=54;resize(innerWidth,innerHeight)}
  function animate(t:number,dt:number){
    advance(t,dt)
    const sit=THREE.MathUtils.smoothstep(rest,0,1)
    const lie=THREE.MathUtils.smoothstep(rest,1,2)
    const focus=cameraTarget.copy(player.position)
    focus.y+=.724-.54*elevation-.17*sit-.25*lie
    const half=THREE.MathUtils.degToRad(camera.fov/2)
    const distance=Math.max(4.58,.94/Math.tan(half),(.46+.56*lie)/(Math.tan(half)*camera.aspect))
    // Keep the follow camera inside the lined bays even in portrait mode.
    const rearLimit=rearCushionZ+4.58
    camera.position.set(focus.x+distance*Math.sin(yaw),Math.min(2.62,focus.y-distance*Math.tan(pitch)),Math.min(rearLimit,focus.z+distance*Math.cos(yaw)))
    if(Math.abs(player.position.x)<8.94 && camera.position.z>-.35){
      camera.position.x=THREE.MathUtils.clamp(camera.position.x,-8.72,8.72)
    }
    camera.lookAt(focus)
    camera.updateMatrixWorld()
    // Cull a post only while it would block the line of sight to the player.
    for(const post of posts){
      const along=(post.position.z-player.position.z)/Math.cos(yaw)
      const offset=post.position.x-player.position.x-along*Math.sin(yaw)
      post.visible=along<0 || along>distance+.12 || Math.abs(offset)>.44
    }
    sea.update(t,dt);dogs(t,player.position);awning(t,camera.position,player.position,dt,rest)
  }
  return {scene,camera,resize,moveView,zoom,resetView,animate,keys,stop,walkTo,relax,jump}
}
