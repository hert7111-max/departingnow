import * as THREE from 'three'

function wovenCloth(style:number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const [base,ink,trim,accent]=[
    ['#954445','#34283a','#f0ce9a','#477777'],
    ['#326669','#193e49','#efd8ac','#cb714f'],
    ['#eed7ae','#804434','#bf8559','#42696a'],
    ['#60334b','#382841','#eeb988','#b95946'],
    ['#bb6540','#643844','#f4dcb4','#273d54']
  ][style]
  ctx.fillStyle=base
  ctx.fillRect(0,0,512,512)
  function stripe(y:number,h:number,color:string){
    ctx.fillStyle=color
    ctx.fillRect(0,y,512,h)
  }
  if(style===2){
    // Thin checks in sun-bleached linen.
    ctx.globalAlpha=.65
    for(let i=0;i<512;i+=128){
      stripe(i,6,accent)
      stripe(i+11,2,ink)
      ctx.fillStyle=trim
      ctx.fillRect(i,0,13,512)
    }
    ctx.globalAlpha=1
  }else for(let y=0;y<512;y+=256){
    stripe(y,21,ink)
    stripe(y+27,6,trim)
    stripe(y+52,style===1?18:43,accent)
    stripe(y+201,26,ink)
    stripe(y+209,6,trim)
    if(style===1 || style===4){
      for(let j=0;j<3;j++){
        ctx.strokeStyle=[trim,ink,accent][j]
        ctx.lineWidth=10
        ctx.beginPath()
        for(let x=-32;x<=544;x+=32)ctx.lineTo(x,y+92+j*30+Math.abs(x%64))
        ctx.stroke()
      }
    }else{
      for(let x=0;x<512;x+=64){
        ctx.save()
        ctx.translate(x+32,y+147)
        ctx.scale(.76,1.28)
        ctx.rotate(Math.PI/4)
        for(const [size,color] of [[27,trim],[20,ink],[10,accent],[4,trim]] as const){
          ctx.fillStyle=color
          ctx.fillRect(-size,-size,2*size,2*size)
        }
        ctx.restore()
      }
    }
  }
  for(let i=0;i<512;i+=3) {
    ctx.fillStyle='#fff0cd25';ctx.fillRect(i,0,1,512)
    ctx.fillStyle='#27152436';ctx.fillRect(0,i,512,1)
  }
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  map.wrapS=map.wrapT=THREE.RepeatWrapping
  map.anisotropy=8
  return new THREE.MeshStandardMaterial({map,side:THREE.DoubleSide,roughness:1})
}

export function makeAwning(scene:THREE.Scene) {
  const cloth=[0,1,2,3,4].map(wovenCloth)
  const panels: Array<(time:number,camera:THREE.Vector3,player:THREE.Vector3,dt:number,rest:number)=>void>=[]
  function hang(width:number,length:number,x:number,z:number,yaw:number,style:number,lift=0) {
    const outer=Math.abs(x)>3.6
    const geometry=new THREE.PlaneGeometry(width,length,outer?64:112,14)
    const split=.5+.27*Math.sin(x*3.7+z)
    const points=geometry.getAttribute('position'), uv=geometry.getAttribute('uv')
    const fabric=new THREE.Mesh(geometry,cloth[style].clone())
    fabric.position.set(x,3.12,z)
    fabric.rotation.y=yaw
    fabric.castShadow=fabric.receiveShadow=true
    scene.add(fabric)
    const vertices: {u:number,drop:number,y:number,fold:number}[]=[]
    for(let i=0;i<points.count;i++){
      const u=uv.getX(i), drop=1-uv.getY(i)
      const tear=Math.max(0,1-Math.abs(u-.21)*62,1-Math.abs(u-.785)*86,1-Math.abs(u-.64)*44)
      const sag=Math.sin(u*Math.PI)*(.10+.09*Math.abs(lift))
      const edge=.022*Math.sin(130*u)+.014*Math.sin(283*u)+tear*.15
      const slit=outer && lift!==0 ? .42*Math.max(0,1-Math.abs(u-split)*17) : 0
      const corner=lift>0?u:1-u
      const y=-drop*(length+sag-edge-slit-Math.abs(lift)*corner**1.65)
      points.setX(i,(u-.5)*width+lift*.25*drop*drop)
      const fold=Math.sin(44*u+x)*.068+Math.sin(81*u)*.028
      vertices.push({u,drop,y,fold})
      uv.setXY(i,u*width*.72,1-drop*length*.72)
    }
    geometry.computeBoundingBox()
    const bounds=new THREE.Box3()
    const sight=new THREE.Ray()
    const hit=new THREE.Vector3()
    const local=new THREE.Vector3()
    const rise=new Float32Array(points.count)
    const speed=new Float32Array(points.count)
    fabric.material.transparent=true
    panels.push((time,camera,player,dt,rest)=>{
      fabric.worldToLocal(local.copy(player))
      const top=local.y+1.55-.34*rest
      sight.origin.copy(camera)
      sight.direction.set(player.x,player.y+.73,player.z).sub(camera)
      const distance=sight.direction.length()
      sight.direction.normalize()
      bounds.copy(geometry.boundingBox!).applyMatrix4(fabric.matrixWorld).expandByScalar(.24)
      const blocking=sight.intersectBox(bounds,hit) && hit.distanceTo(camera)<distance
      fabric.material.opacity=THREE.MathUtils.lerp(fabric.material.opacity,blocking ? .12 : 1,1-Math.exp(-dt*14))
      for(let i=0;i<vertices.length;i++){
        const {u,drop,y,fold}=vertices[i]
        const wind=Math.sin(time*(1.08+style*.08)+u*6+x+z)+.38*Math.sin(time*2.16+u*12)
        const h=y+.025*drop*wind
        const depth=fold*(.3+drop)+drop*drop*.095*wind
        // Lift approaching cloth up the head, pin the hem outside the body,
        // and let each fold settle under a damped spring after contact.
        const r=Math.hypot(points.getX(i)-local.x,depth-local.z)
        const contact=1-THREE.MathUtils.smoothstep(r,.32,.68)
        const target=Math.max(0,top-h+.09)*contact*(.88+.12*drop)
        speed[i]+=(target-rise[i])*110*dt
        speed[i]*=Math.exp(-dt*10)
        rise[i]=Math.max(target,rise[i]+speed[i]*dt)
        points.setY(i,h+rise[i])
        points.setZ(i,depth+rise[i]*.055*Math.sin(u*18+time*2))
      }
      points.needsUpdate=true
      geometry.computeVertexNormals()
      geometry.computeBoundingBox()
    })
  }
  // Leave narrow openings between the hanging panels and the timber posts.
  for(const side of [-1,1]){
    const yaw=-side*Math.PI/2
    const styles=side<0?[1,2,0,3,2]:[0,2,3,1,2]
    const lifts=side<0?[-1.61,.56,1.28,-.74,1.42]:[.72,-1.79,.94,1.52,-.53]
    const widths=side<0?[1.86,1.71,1.95,1.78,1.91]:[1.73,1.93,1.8,1.88,1.76]
    for(let i=0;i<styles.length;i++){
      hang(widths[i],2.87-.17*(i%3),side*8.65,.69+i*2.06,yaw,styles[i],lifts[i])
    }
    hang(1.58,2.82,side*8.11,-.24,0,side<0?1:3,side*1.42)
    hang(1.60,2.43,side*6.35,-.23,0,side<0?0:1,-side*.61)
    hang(1.29,2.93,side*4.82,-.21,0,side<0?3:4,side*.84)
    hang(1.26,side<0?2.45:2.82,side*3.48,-.22,0,side<0?2:0,-side*1.52)
  }
  // Offcuts tied to the crossbeam, with shorter pieces framing the sea.
  hang(1.38,1.47,-2.02,-.26,0,1,1.18)
  hang(1.75,.27,-.48,-.26,0,2,.13)
  hang(1.16,.36,.95,-.26,0,0,-.17)
  hang(1.45,1.05,2.23,-.26,0,4,-.85)
  // Leave open bays along both sides of the pergola.
  hang(1.24,2.32,-3.31,.37,Math.PI/2,3,-1.45)
  hang(1.54,1.31,-3.31,2.87,Math.PI/2,2,.89)
  hang(.79,2.66,-3.31,5.16,Math.PI/2,0,.43)
  hang(.94,1.89,3.54,.26,-Math.PI/2,2,1.12)
  hang(1.31,.84,3.54,1.91,-Math.PI/2,1,-.48)
  hang(1.65,2.48,3.54,4.62,-Math.PI/2,3,-1.74)
  return (time:number,camera:THREE.Vector3,player:THREE.Vector3,dt:number,rest:number)=>panels.forEach(update=>update(time,camera,player,dt,rest))
}
