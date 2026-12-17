import * as T from 'three'
import {makeCamp} from './mongolia-camp'
import {makeTraveler} from './dahab-traveler'

const smooth=T.MathUtils.smoothstep
const sphere=new T.SphereGeometry(1,24,16)
const materials=new Map<string,T.MeshStandardMaterial>()
function part(parent:T.Object3D,g:T.BufferGeometry,color:string,x:number,y:number,z:number){
  if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color}))
  const m=new T.Mesh(g,materials.get(color))
  m.castShadow=m.receiveShadow=true
  m.position.set(x,y,z);parent.add(m)
  return m
}
function oval(parent:T.Object3D,color:string,x:number,y:number,z:number,w:number,h:number,d:number){
  const m=part(parent,sphere,color,x,y,z)
  m.scale.set(w,h,d)
  return m
}
function group(parent:T.Object3D,x=0,y=0,z=0){
  const g=new T.Group()
  g.position.set(x,y,z);parent.add(g)
  return g
}
function campChair(parent:T.Object3D){
  const frame=group(parent)
  const legs:{bar:T.Mesh,side:number}[]=[]
  for(const x of [-.216,.216])for(const side of [-1,1]){
    const bar=part(frame,new T.CylinderGeometry(.017,.017,.525,10),'#b4bace',x,.17,0)
    legs.push({bar,side})
  }
  const seat=part(frame,new T.BoxGeometry(.49,.042,.426),'#da7137',0,.348,0)
  const back=group(frame,0,.34,-.203)
  for(const x of [-.217,.217])part(back,new T.CylinderGeometry(.016,.016,.38,10),'#c7c6bc',x,.19,0)
  part(back,new T.BoxGeometry(.48,.234,.042),'#c55224',0,.254,0)
  for(const y of [.17,.331])part(back,new T.BoxGeometry(.485,.015,.046),'#ffc15a',0,y,0)
  return (opening:number)=>{
    frame.visible=opening>0
    frame.scale.setScalar(smooth(opening,0,.47))
    const angle=1.02*opening
    for(const {bar,side} of legs){
      bar.rotation.x=side*angle
      bar.position.y=.2625*Math.cos(angle)
    }
    seat.position.y=back.position.y=.525*Math.cos(angle)
    seat.scale.z=.08+.92*opening
    back.position.z=-.203*opening
    back.rotation.x=-.2*opening
  }
}

function bankhar(scene:T.Scene){
  const dog=group(scene,4.7,0,-5.2)
  const body=group(dog,0,.48)
  const black='#363142',fur='#4b4351',tan='#c47a3d'
  oval(body,black,0,0,0,.257,.284,.478)
  const head=group(body,0,.214,.355)
  oval(head,fur,0,0,-.065,.335,.345,.30)
  oval(head,black,0,.08,.055,.277,.256,.262)
  for(let i=0;i<13;i++){
    const a=i*2*Math.PI/13
    oval(head,i%3?fur:black,.241*Math.cos(a),.226*Math.sin(a),-.055,.107,.137,.12).rotation.z=a
  }
  for(const s of [-1,1]){
    oval(head,black,s*.261,.091,.098,.086,.174,.113).rotation.z=s*.3
    oval(head,tan,s*.116,.163,.279,.048,.027,.023).rotation.z=-s*.22
    oval(head,'#130f12',s*.105,.096,.296,.029,.033,.022)
    oval(head,'#fff6ca',s*.105,.107,.316,.009,.009,.006)
    oval(head,tan,s*.059,.002,.292,.089,.073,.077)
  }
  oval(head,'#e78984',0,-.065,.339,.042,.059,.018)
  oval(head,'#15121a',0,.046,.361,.072,.045,.037)
  oval(body,'#e8be8c',0,-.035,.417,.108,.155,.06)
  const tail=group(body,0,.095,-.369)
  for(let i=0;i<9;i++){
    const a=i*.395
    oval(tail,i>6?'#b28962':fur,0,.177*(1-Math.cos(a)),-.192*Math.sin(a),.066,.087,.082)
  }
  const paws:{leg:T.Group,s:number,end:number}[]=[]
  for(const s of [-1,1])for(const end of [-1,1]){
    const leg=group(body,s*.147,-.024,end*.267)
    oval(leg,black,0,-.117,0,.091,.164,.104)
    oval(leg,tan,0,-.303,0,.061,.129,.066)
    oval(leg,tan,0,-.396,.028,.076,.058,.105)
    paws.push({leg,s,end})
  }
  let settle=0,step=0
  const home=dog.position.clone(),goal=new T.Vector3(),away=new T.Vector3()
  return (t:number,dt:number,p:T.Vector3,waiting:number)=>{
    const visit=waiting>2.5
    if(visit)goal.set(p.x+.88,0,p.z-.08)
    else goal.copy(home)
    const dx=goal.x-dog.position.x,dz=goal.z-dog.position.z
    const dist=Math.hypot(dx,dz)
    const arrived=dist<.035
    settle=T.MathUtils.damp(settle,Number(visit && arrived),5,dt)
    const travel=arrived?0:Math.min(dist,dt*Math.min(2.1,.45+dist*1.7)*(1-settle))
    if(travel){
      dog.position.x+=travel*dx/dist;dog.position.z+=travel*dz/dist
      step+=travel*9
    }
    away.subVectors(dog.position,p)
    if(!away.lengthSq())away.x=.01
    if(away.length()<.72)dog.position.copy(p).addScaledVector(away.normalize(),.72)
    const yaw=(arrived?(visit?-1.94:-.72):Math.atan2(dx,dz))-dog.rotation.y
    dog.rotation.y+=Math.atan2(Math.sin(yaw),Math.cos(yaw))*(1-Math.exp(-dt*8))
    const stride=arrived?0:Math.sin(step)*.52
    body.position.y=.48-.134*settle+.041*Math.abs(stride)
    body.rotation.x=-.38*settle
    head.rotation.y=.35*Math.sin(t*.9)+.61*settle
    head.rotation.x=.31*settle+.065*Math.sin(t*2)
    tail.rotation.y=Math.sin(t*6)*.83
    for(const {leg,s,end} of paws){
      leg.rotation.x=s*end*stride+(end<0?-.63:.38)*settle
      leg.scale.y=1-(end<0 ? .25 : .055)*settle
    }
  }
}

export function makeMongolia(){
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(57,1,.05,200)
  const camp=makeCamp(scene)
  const dog=bankhar(scene)
  const traveler=makeTraveler(scene)
  const actor=group(scene)
  actor.add(traveler.root)
  actor.rotation.y=Math.PI
  const chair=campChair(actor)
  const rim=new T.PointLight('#ffe0bd',3.65,4,1.6)
  scene.add(rim)
  const keys=new Set<string>()
  const ray=new T.Raycaster(),ground=new T.Plane(new T.Vector3(0,1,0),0)
  const p=actor.position,target=new T.Vector3()
  let walkingTo=false,sitting=false,progress=0,waiting=0,step=0
  function stop(){keys.clear();walkingTo=false}
  function relax(){stop();sitting=!sitting}
  function go(x:number,y:number){
    ray.setFromCamera(new T.Vector2(x*2-1,1-y*2),camera)
    if(ray.intersectObject(actor,true).length){relax();return}
    if(!ray.ray.intersectPlane(ground,target))return
    target.x=T.MathUtils.clamp(target.x,-7,7)
    target.z=T.MathUtils.clamp(target.z,-4,5)
    sitting=false;walkingTo=true
  }
  function resize(w:number,h:number){
    camera.aspect=w/h
    camera.fov=57+Math.max(0,1-camera.aspect)*22
    camera.updateProjectionMatrix()
  }
  function animate(t:number,dt:number){
    const held=(a:string,b:string)=>Number(keys.has(a)||keys.has(b))
    let dx=held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')
    let dz=held('KeyS','ArrowDown')-held('KeyW','ArrowUp')
    if(dx||dz){sitting=false;walkingTo=false}
    else if(walkingTo){dx=target.x-p.x;dz=target.z-p.z}
    const distance=Math.hypot(dx,dz)
    progress=T.MathUtils.clamp(progress+(sitting?dt:-dt)*.82,0,1)
    const sit=smooth(progress,.39,1)
    let moving=distance>.012 && progress===0
    if(distance<=.012)walkingTo=false
    if(moving){
      const x=p.x,z=p.z
      const amount=Math.min(2.24*dt,distance)
      p.x=T.MathUtils.clamp(p.x+amount*dx/distance,-7,7)
      p.z=T.MathUtils.clamp(p.z+amount*dz/distance,-4,5)
      const travel=Math.hypot(p.x-x,p.z-z)
      moving=travel>.0001
      step+=travel*4.5
    }
    if(moving||sitting){
      const turn=(sitting?Math.PI:Math.atan2(dx,dz))-actor.rotation.y
      actor.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-dt*11))
    }
    chair(smooth(progress,.03,.46))
    traveler.root.position.set(0,.289*sit,.30*smooth(progress,0,.36)-.28*sit)
    traveler.pose(t,step,Number(moving),sit,true)
    waiting=progress===1?waiting+dt:0
    dog(t,dt,p,waiting)
    rim.position.set(p.x-.44,1.94,p.z+1.05)
    camera.position.set(p.x,2.08,p.z+5.75)
    camera.rotation.x=.055
    camera.updateMatrixWorld()
    camp(t,camera.aspect)
  }
  return {scene,camera,animate,resize,keys,go,stop,relax}
}
