import * as THREE from 'three'
import { fitShoulder, makeArmSurface } from './dahab-arm'
import { bindJersey, hemMotion, jerseyGeometry, shortsLeg } from './dahab-jersey'

function paint(draw:(ctx:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement('canvas')
  canvas.width=2048
  canvas.height=1024
  draw(canvas.getContext('2d')!)
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  map.anisotropy=8
  return new THREE.MeshStandardMaterial({map,roughness:.91})
}

function portrait(c:CanvasRenderingContext2D,closed:boolean){
  c.fillStyle='#e5965f'
  c.fillRect(0,0,2048,1024)
  const fade=c.createLinearGradient(0,330,0,772)
  fade.addColorStop(0,'#201b19')
  fade.addColorStop(.45,'#2b221eea')
  fade.addColorStop(1,'#3b251800')
  c.fillStyle=fade
  c.beginPath()
  c.moveTo(0,590)
  c.quadraticCurveTo(115,516,158,313)
  c.quadraticCurveTo(512,232,873,321)
  c.quadraticCurveTo(909,516,1024,590)
  c.lineTo(1024,800)
  c.lineTo(2048,800)
  c.lineTo(2048,590)
  c.lineTo(2048,0)
  c.lineTo(0,0)
  c.fill()
  // Feather the hairline behind both ears into the nape.
  const edge=c.createLinearGradient(1024,0,2048,0)
  for(const u of [0,1]){
    edge.addColorStop(u,'#e5965f')
    edge.addColorStop(.12+.76*u,'#e5965f00')
  }
  c.fillStyle=edge
  c.save()
  for(let y=590;y<772;y++){
    c.globalAlpha=THREE.MathUtils.smoothstep(y,590,654)
    c.fillRect(1024,y,1024,1)
  }
  c.restore()
  c.fillStyle='#271c18'
  c.beginPath()
  c.ellipse(512,642,143,106,0,0,Math.PI*2)
  c.ellipse(512,631,95,65,0,0,Math.PI*2)
  c.fill('evenodd')
  c.lineCap='round'
  c.strokeStyle='#38221a'
  c.lineWidth=14
  for(const x of [385,639]){
    c.save()
    c.translate(x+(x<512?-55:55),553)
    c.scale(1,.55)
    const blush=c.createRadialGradient(0,0,0,0,0,84)
    blush.addColorStop(0,'#ce503c99')
    blush.addColorStop(.56,'#d4563c6a')
    blush.addColorStop(1,'#dc513600')
    c.fillStyle=blush
    c.fillRect(-85,-85,170,170)
    c.restore()
    c.beginPath()
    if(closed){
      c.moveTo(x-51,478)
      c.bezierCurveTo(x-28,504,x+28,504,x+51,478)
    }else{
      c.moveTo(x-51,488)
      c.lineTo(x+51,488)
    }
    c.stroke()
  }
  c.beginPath()
  c.moveTo(479,624)
  c.quadraticCurveTo(512,658,545,624)
  c.stroke()
}

// Athletic block lettering, drawn with outlines so it is independent of system fonts.
const letters:Record<string,string>={
  B:'M0 0H32L40 8V35L34 40L40 45V72L32 80H0ZM12 12V34H28V12ZM12 46V68H28V46Z',
  U:'M0 0H13V67H27V0H40V72L32 80H8L0 72Z',
  L:'M0 0H13V67H28V58H40V80H0Z',
  S:'M8 0H32L40 8V24H27V12H13V32L40 41V72L32 80H8L0 72V56H13V68H27V50L0 41V8Z',
  R:'M0 0H32L40 8V41L31 49L41 80H27L17 50H13V80H0ZM13 12V37H27V12Z',
  O:'M8 0H32L40 8V72L32 80H8L0 72V8ZM13 12V68H27V12Z',
  E:'M0 0H40V12H13V33H34V46H13V68H40V80H0Z',
  1:'M3 12L15 0H29V64H38V80H2V64H11V19H3Z'
}
function jersey(c:CanvasRenderingContext2D){
  c.fillStyle='#fff8f2'
  c.fillRect(0,0,2048,1024)
  const red='#c41824'
  for(const center of [512,1536]){
    const name=center===512?'BULLS':'ROSE'
    function print(letter:string,x:number,y:number,sx:number,sy:number,slope:number){
      c.save()
      c.translate(center+x,y)
      c.transform(sx,slope,0,sy,0,0)
      c.translate(-20,0)
      const path=new Path2D(letters[letter])
      c.lineWidth=7
      c.strokeStyle='#181515'
      c.stroke(path)
      c.fillStyle=red
      c.fill(path,'evenodd')
      c.restore()
    }
    Array.from(name).forEach((l,i)=>{
      const x=(i-(name.length-1)/2)*104
      print(l,x,250+x*x*.00155,2,2.45,x*.006)
    })
    print('1',0,511,3.25,3.92,0)
  }
  c.fillStyle='#e9dfda'
  c.fillRect(0,951,2048,5)
}

// Head-local coordinates in thousandths of a scene unit. +Z faces the viewer.
// A broad buried root, an exposed tip, half-width and a sideways bend.
type Lock = [number,number,number,number,number,number,number,number]
function spikyHair(){
  const locks:Lock[]=[
    // Broken fringe sweeping out from the part above the left temple.
    [-92,222,112,-162,180,195,63,-10],
    [-103,224,125,-159,159,206,56,13],
    [-112,222,121,76,155,251,75,6],
    [-44,224,134,169,130,214,65,8],
    [34,210,149,242,106,151,63,7],
    // Low side and nape layer. Keep the ears and the fade clear.
    [-139,195,95,-290,79,24,75,16],
    [-176,182,32,-277,95,-108,67,-9],
    [-143,191,-41,-219,47,-203,76,17],
    [-87,202,-87,-126,66,-268,73,8],
    [-17,210,-111,-27,47,-300,78,-17],
    [83,213,-104,82,56,-288,73,16],
    [122,199,-51,184,66,-234,72,-11],
    [168,180,-24,270,60,-128,77,13],
    [174,180,71,298,78,13,68,-7],
    // Overlapping lateral sweeps.
    [-102,225,91,-288,153,62,65,-8],
    [-145,198,111,-251,116,151,52,9],
    [-79,238,74,-268,195,-82,72,11],
    [-54,246,14,-222,181,-182,78,8],
    [-47,245,-59,-73,130,-273,63,10],
    [-60,244,-48,61,152,-269,69,-9],
    [2,242,-42,177,133,-217,72,-13],
    [67,234,37,276,146,-74,68,17],
    [52,237,96,259,166,82,62,-8],
    // Three short raised tips break the silhouette at the crown.
    [-78,227,129,-61,345,42,54,6],
    [-102,232,105,97,340,-61,64,5],
    [-35,252,69,215,278,-88,66,-14],
    [-51,231,140,-233,238,41,65,9],
    [-28,249,94,271,190,109,63,-7],
    [-55,248,85,-84,298,-193,73,2],
    [6,237,89,113,241,-217,64,8]
  ]
  const vertices:number[]=[],indices:number[]=[]
  const sides=10,rows=8
  for(const [x,y,z,tx,ty,tz,width,bend] of locks){
    const root=new THREE.Vector3(x,y,z),tip=new THREE.Vector3(tx,ty,tz)
    const axis=tip.clone().sub(root).normalize()
    const across=root.clone().cross(axis).normalize()
    const outward=axis.clone().cross(across)
    const rise=Math.max(0,296-root.clone().lerp(tip,.5).length())
    const start=vertices.length/3
    for(let j=0;j<rows;j++){
      const t=j/rows
      const center=root.clone().lerp(tip,t)
      const arc=4*t*(1-t)*(1.14-.34*t)
      // Anchor the middle of the lock to the crown over long sweeps.
      center.addScaledVector(outward,arc*rise).addScaledVector(across,arc*bend)
      const taper=(1-t)**.8*(.96+.34*Math.sin(Math.PI*t))
      for(let k=0;k<sides;k++){
        const a=k*2*Math.PI/sides
        const lateral=width*taper*Math.cos(a)
        const height=width*taper*.53*Math.sin(a)-lateral*lateral*.0018
        const p=center.clone().addScaledVector(across,lateral).addScaledVector(outward,height)
        vertices.push(p.x*.001,p.y*.001,p.z*.001)
        const left=start+j*sides+k,right=start+j*sides+(k+1)%sides
        if(j)indices.push(left-sides,right-sides,left,right-sides,right,left)
        else if(k>0 && k<sides-1)indices.push(start,right,left)
        if(j===rows-1)indices.push(left,right,start+rows*sides)
      }
    }
    vertices.push(tx*.001,ty*.001,tz*.001)
  }
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

// The arch and toe box share the sole datum. The inner surface clears the
// instep and curves down into the sole at both sides.
function sandalBand(){
  const band=new THREE.CylinderGeometry(1,1,1,64,18,true,-Math.PI/2,Math.PI)
  const p=band.getAttribute('position')
  for(let i=0;i<p.count;i++){
    const t=p.getY(i)+.5
    const z=.032+.071*t
    p.setXYZ(i,.076*p.getX(i),-.028+(.09-.018*t)*p.getZ(i),z)
  }
  // Cylinder axis is now +Z, so reverse the original winding.
  const index=band.index!
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i)
    index.setX(i,index.getX(i+1))
    index.setX(i+1,a)
  }
  band.computeVertexNormals()
  return band
}

// Closed horizontal rings, in torso-local coordinates. Keep the waist inside
// the moving hem and taper the shoulders into the existing neck and arm joints.
function torsoGeometry(){
  const profile=[
    // height, half width, half depth
    [.002,0,0], [.002,.127,.084], [.016,.159,.099],
    [.071,.163,.106], [.145,.154,.101], [.20,.147,.096],
    [.25,.142,.089], [.304,.139,.084], [.338,.127,.077],
    [.357,.111,.068], [.371,.091,.053], [.375,.069,.041], [.375,0,0]
  ]
  const segments=64
  const body=new THREE.LatheGeometry(profile.map(([y,w])=>new THREE.Vector2(w,y)),segments)
  const pos=body.getAttribute('position')
  for(let i=0;i<=segments;i++){
    const sin=Math.sin(i*2*Math.PI/segments),cos=Math.cos(i*2*Math.PI/segments)
    profile.forEach(([y,w,d],j)=>pos.setXYZ(i*profile.length+j,w*sin,y,d*cos))
  }
  body.computeVertexNormals()
  return body
}

export function makeTraveler(scene:THREE.Scene){
  const skin=new THREE.MeshStandardMaterial({color:'#e5965f'})
  const hair=new THREE.MeshStandardMaterial({color:'#292522',emissive:'#171413',roughness:1,flatShading:true})
  const black=new THREE.MeshStandardMaterial({color:'#242122'})
  const root=new THREE.Group()
  scene.add(root)
  function joint(parent:THREE.Group,x=0,y=0,z=0){
    const group=new THREE.Group()
    parent.add(group)
    group.position.set(x,y,z)
    return group
  }
  function add(parent:THREE.Group,geo:THREE.BufferGeometry,mat:THREE.Material,x=0,y=0,z=0){
    const mesh=new THREE.Mesh(geo,mat)
    mesh.position.set(x,y,z)
    mesh.castShadow=mesh.receiveShadow=true
    parent.add(mesh)
    return mesh
  }
  const sphere=new THREE.SphereGeometry(1,64,44)
  function oval(parent:THREE.Group,mat:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number){
    const mesh=add(parent,sphere,mat,x,y,z)
    mesh.scale.set(w,h,d)
    return mesh
  }
  const hips=joint(root), torso=joint(hips), head=joint(torso,0,.679)
  const awake=paint(c=>portrait(c,false)),asleep=paint(c=>portrait(c,true))
  const face=add(head,new THREE.SphereGeometry(1,128,96),awake)
  face.scale.set(.286,.293,.279)
  for(const side of [-1,1])oval(head,skin,side*.276,-.069,0,.048,.066,.05)
  add(head,spikyHair(),hair)
  add(torso,torsoGeometry(),skin)
  oval(torso,skin,0,.384,0,.095,.112,.084)
  const fabric=paint(jersey)
  bindJersey(fabric)
  const shirt=jerseyGeometry()
  add(torso,shirt,fabric)
  const sway=hemMotion(shirt)
  const outline=new THREE.Shape()
  outline.absarc(0,.038,.075,0,Math.PI)
  outline.absarc(0,-.038,.075,Math.PI,Math.PI*2)
  const sole=new THREE.ExtrudeGeometry(outline,{depth:.023,bevelThickness:.006,bevelSize:.005,bevelSegments:4})
  sole.rotateX(-Math.PI/2).center()
  const band=sandalBand()
  const rubber=new THREE.MeshStandardMaterial({color:'#201e1e',side:THREE.DoubleSide})
  const toe=new THREE.SphereGeometry(1,60,36)
  const tp=toe.getAttribute('position')
  for(let i=0;i<tp.count;i++){
    tp.setXYZ(i,tp.getX(i)*.068,tp.getY(i)*(tp.getY(i)>0 ? .05 : .022),tp.getZ(i)*.104)
  }
  toe.computeVertexNormals()
  const limbs=[-1,1].map(side=>{
    const arm=joint(torso,side*.138,.318)
    const sleeve=makeArmSurface(side)
    add(torso,sleeve.geometry,skin)
    sleeve.update(arm)
    const fit=fitShoulder(shirt,sleeve.geometry,side)
    oval(arm,skin,0,-.277,0,.063,.066,.062)
    const thigh=joint(hips,side*.092)
    const shorts=shortsLeg()
    add(thigh,shorts.geometry,black)
    const knee=joint(thigh,0,-.186)
    oval(knee,skin,0,-.082,0,.054,.146,.048)
    const foot=joint(knee,0,-.218)
    add(foot,toe,skin,0,-.005,.036)
    add(foot,sole,black,0,-.044,.04)
    add(foot,band,rubber)
    return {side,arm,thigh,knee,foot,shorts,sleeve,fit}
  })
  function pose(t:number,phase:number,walking:number,rest:number,chair=false,air=0,compress=0){
    face.material=rest>.72?asleep:awake
    const sit=THREE.MathUtils.smoothstep(rest,0,1)
    const lie=THREE.MathUtils.smoothstep(rest,1,2)
    const bend=Math.sin(sit*Math.PI)
    const swing=Math.sin(phase)*walking*(1-air)
    hips.position.y=.466-.361*sit+.034*lie+.019*Math.abs(swing)-.04*compress
    torso.rotation.x=.16*compress+.37*bend-.12*sit-1.23*lie+.012*Math.sin(t*2.4)
    const standing=1-THREE.MathUtils.smoothstep(rest,0,.55)
    head.rotation.x=-.062+.021*Math.sin(t*1.7)+.11*lie
    head.rotation.z=.032*Math.sin(t*1.5)
    for(const {side,arm,thigh,knee,foot,shorts,sleeve,fit} of limbs){
      const step=side*swing
      arm.rotation.z=side*(.39+.59*air-(chair ? .19*sit : 0)+.21*lie+.04*Math.sin(t*2))
      arm.rotation.x=.54*step-.66*bend+.20*sit-.31*lie
      thigh.rotation.x=-1.64*sit-.55*bend-.56*step-.43*compress-(.45+.16*side)*air
      knee.rotation.x= .86*compress+.88*air+.24*sit+.89*bend+.42*Math.max(0,-side*Math.cos(phase))*walking
      foot.rotation.x=-.43*compress-.16*air-.12*sit-.29*lie
      shorts.bend(thigh.rotation.x,standing)
      if(chair){
        thigh.rotation.x+=.06*sit
        knee.rotation.x+=1.30*sit
        foot.rotation.x=.04*sit
        arm.rotation.x-=.95*sit
      }
      sleeve.update(arm)
      fit()
    }
    // Recompute shirt normals once after both shoulders and the hem move.
    sway(torso.rotation.x*standing,swing*standing)
  }
  return {root,pose}
}
