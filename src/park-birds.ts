import * as THREE from 'three'

const between = (min: number, max: number) => min + Math.random() * (max - min)
const plumage = new THREE.SphereGeometry(1, 16, 12)
const dark = new THREE.MeshStandardMaterial({color:'#353139'})
const white = new THREE.MeshStandardMaterial({color:'#f7f3e6'})
const pearl = new THREE.MeshStandardMaterial({color:'#e6e5dd'})
const legColor = new THREE.MeshStandardMaterial({color:'#74646d'})
const yellow = new THREE.MeshStandardMaterial({color:'#ffdf47'})

function makeBird(cockatoo: boolean) {
  const root = new THREE.Group()
  function joint(parent: THREE.Group,x: number,y: number,z: number) {
    const g = new THREE.Group()
    g.position.set(x,y,z); parent.add(g)
    return g
  }
  function oval(parent: THREE.Group, mat: THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number) {
    const part = new THREE.Mesh(plumage,mat)
    part.position.set(x,y,z); part.scale.set(w,h,d)
    part.castShadow = part.receiveShadow = true
    parent.add(part)
    return part
  }
  const hip = cockatoo ? .17 : .32
  const body = joint(root,0,hip+.1,0)
  oval(body,white,0,0,0,.185,.18,.34)
  const tail = oval(body,cockatoo ? pearl : dark,0,.025,-.32,.105,.042,.19)
  tail.rotation.x = -.18
  const neck = joint(body,0,.035,.18)
  const headY = cockatoo ? .19 : .315
  oval(neck,white,0,.11,.02,.096,.19,.10).rotation.x=.18
  if (!cockatoo) oval(neck,dark,0,.24,.044,.067,.135,.072)
  oval(neck,cockatoo ? white : dark,0,headY,.075,cockatoo ? .142 : .093,cockatoo ? .15 : .096,cockatoo ? .13 : .10)
  for(const side of [-1,1]) {
    oval(neck,dark,side*(cockatoo ? .121 : .081),headY+.016,.115,.014,.018,.017)
    oval(neck,pearl,side*(cockatoo ? .133 : .093),headY+.022,.119,.004,.005,.005)
  }
  // Taper a curved bill all the way to the tip.
  const bill = new THREE.LatheGeometry(Array.from({length:15},(_,i) => {
    const t=i/14
    return new THREE.Vector2((cockatoo ? .055 : .034)*(1-t)**.65+.001,t)
  }),12)
  const points=bill.getAttribute('position')
  for(let i=0;i<points.count;i++) {
    const t=points.getY(i), vertical=points.getZ(i)
    points.setXYZ(i,points.getX(i),headY-vertical-(cockatoo ? .105 : .14)*t*t,
      .15+(cockatoo ? .082*Math.sin(t*Math.PI*.83) : .29*t))
  }
  bill.computeVertexNormals()
  const beak=new THREE.Mesh(bill,dark);neck.add(beak);beak.castShadow=true
  if(cockatoo) for(let i=0;i<4;i++) {
    const crest=oval(neck,yellow,(i-1.5)*.021,headY+.145,.04-i*.014,.017,.095+i*.007,.025)
    crest.rotation.x=-.68-i*.09
  }
  const sides=[-1,1].map(side=>{
    const wing=joint(body,side*.12,.067,.03)
    oval(wing,pearl,side*.14,0,-.052,.212,.048,.14)
    for(let i=0;i<3;i++) oval(wing,cockatoo ? white : dark,side*(.30+i*.025),0,-.115+i*.073,.17,.023,.044)
    const leg=joint(root,side*.077,hip,0)
    oval(leg,legColor,0,-hip*.48,0,.017,hip*.51,.017)
    for(const toe of [-1,0,1]) oval(leg,legColor,toe*.018,-hip+.012,.031,.01,.01,.052).rotation.y=toe*.42
    return {side,wing,leg}
  })
  root.scale.setScalar(cockatoo ? .69 : between(.91,1.09))
  return {root,pose(t:number,step:number,flight:number,peck:number) {
    body.rotation.x=.24*peck
    neck.rotation.x=(cockatoo ? .9 : 1.01)*peck+.025*Math.sin(t*2.4)*(1-peck)
    body.position.y=hip+.1+step*.012*Math.abs(Math.sin(t*7))-.045*peck
    for(const {side,wing,leg} of sides) {
      wing.rotation.order='YXZ'
      wing.rotation.y=side*1.24*(1-flight)
      wing.rotation.z=side*(-.52*(1-flight)+flight*.95*Math.sin(t*(cockatoo ? 12 : 8)))
      leg.rotation.x=side*Math.sin(t*7)*step*.48+flight*.95
    }
  }}
}

type Activity = 'away'|'arriving'|'walking'|'pecking'|'leaving'
export function makeParkBirds(scene: THREE.Scene, lawn: (x:number,z:number)=>boolean) {
  const ibisCount=7
  const flock=Array.from({length:ibisCount+7},(_,i)=>{
    const cockatoo=i>=ibisCount
    const outer=i>=3 && !cockatoo
    const grounded=i<3 || outer || (cockatoo && i<ibisCount+3)
    const bird=makeBird(cockatoo)
    scene.add(bird.root)
    return {...bird,cockatoo, outer, sector:(i-3)*Math.PI/2, initiallyGrounded:grounded, state:'away' as Activity, elapsed:0, duration:grounded ? 0 : between(2,15),
      phase:between(0,10), visits:0, from:new THREE.Vector3(), to:new THREE.Vector3(), stay:0}
  })
  function update(dt:number, focus:THREE.Vector3, walker:THREE.Vector3){
    for(const b of flock) {
      const pos=b.root.position
      function start(state:Activity, duration:number) {
        b.state=state;b.elapsed=0;b.duration=duration;b.from.copy(pos)
      }
      function flyPoint(base:THREE.Vector3) {
        const angle=b.outer ? Math.atan2(base.x,base.z)+between(-.6,.6) : between(0,2*Math.PI)
        return b.to.set(base.x+Math.sin(angle)*20,between(6,9),base.z+Math.cos(angle)*20)
      }
      b.elapsed+=dt;b.phase+=dt
      if(b.elapsed>=b.duration) {
        if(b.state==='away') {
          let found=false
          for(let n=0;n<24;n++) {
            const angle=b.sector+between(-.48,.48), radius=between(11,16)
            const x=b.outer ? Math.cos(angle)*radius : THREE.MathUtils.clamp(focus.x+between(-5.5,5.5),-16.8,16.8)
            const z=b.outer ? Math.sin(angle)*radius : THREE.MathUtils.clamp(focus.z+between(-4.3,4.3),-16.8,16.8)
            if(!lawn(x,z) || Math.hypot(x-walker.x,z-walker.z)<2.1 ||
              flock.some(o=>o!==b && o.state!=='away' && Math.hypot(o.to.x-x,o.to.z-z)<.8)) continue
            pos.set(x,0,z);found=true;break
          }
          if(!found){start('away',1);continue}
          const landing=pos.clone()
          pos.copy(flyPoint(landing))
          b.to.copy(landing)
          start('arriving',between(3.6,5.5));b.visits++;b.stay=b.cockatoo ? between(38,86) : between(36,80)
          if(b.visits===1 && b.initiallyGrounded) b.elapsed=b.duration
        } else if(b.state==='leaving') {
          start('away',b.cockatoo ? between(7,19) : between(2,7))
        } else if(b.stay<=0) {
          flyPoint(pos);start('leaving',between(3.5,5))
        } else if(b.state==='walking' || b.state==='arriving') {
          pos.copy(b.to);start('pecking',between(1.6,3.4))
        } else {
          const angle=between(0,Math.PI*2),range=between(.65,2)
          const x=pos.x+range*Math.sin(angle),z=pos.z+range*Math.cos(angle)
          if((!b.outer || Math.hypot(x,z)>11) && lawn(x,z) && lawn((x+pos.x)/2,(z+pos.z)/2)){
            b.to.set(x,0,z);start('walking',range/between(.35,.59))
          } else start('pecking',1.2)
        }
      }
      b.root.visible=b.state!=='away'
      if(!b.root.visible) continue
      // Take off away from the walker, including during the final landing approach.
      const dx=pos.x-walker.x, dz=pos.z-walker.z
      if(b.state!=='leaving' && pos.y<2.4 && Math.hypot(dx,dz)<1.85) {
        let escape=Math.atan2(dx,dz)+between(-.28,.28)
        if(b.outer && pos.x*Math.sin(escape)+pos.z*Math.cos(escape)<0) escape=Math.atan2(pos.x,pos.z)+(Math.sin(escape-Math.atan2(pos.x,pos.z))>0?1:-1)*1.52
        b.to.set(pos.x+18*Math.sin(escape),pos.y+7,pos.z+18*Math.cos(escape))
        start('leaving',2.9)
      }
      const p=Math.min(1,b.elapsed/b.duration)
      const flying=b.state==='arriving'||b.state==='leaving'
      const walking=b.state==='walking'
      if(flying||walking) {
        const travel=b.state==='arriving' ? 1-(1-p)**1.6 : p
        pos.lerpVectors(b.from,b.to,travel)
        if(flying) pos.y+=Math.sin(Math.PI*p)*.85
        const heading=Math.atan2(b.to.x-b.from.x,b.to.z-b.from.z)
        const delta=heading-b.root.rotation.y
        b.root.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*(flying ? 1 : 1-Math.exp(-dt*8))
      }
      if(!flying)b.stay-=dt
      const dip=b.state==='pecking' ? Math.sin(p*Math.PI*2)**4 : 0
      b.pose(b.phase,walking ? 1 : 0,flying ? THREE.MathUtils.smoothstep(pos.y,0,.6) : 0,dip)
    }
  }
  const ray = new THREE.Raycaster()
  function pick(nx:number, ny:number, camera:THREE.Camera, walker:THREE.Vector3) {
    ray.setFromCamera(new THREE.Vector2(2*nx-1,1-2*ny),camera)
    const nearby=flock.filter(b=>b.root.visible && b.root.position.distanceTo(walker)<4.5 && b.root.position.y<1.1)
    const hits=ray.intersectObjects(nearby.map(b=>b.root),true)
    let object:THREE.Object3D|null=hits[0]?.object ?? null
    while(object && object.parent!==scene) object=object.parent
    return object
  }
  return {update,pick}
}
