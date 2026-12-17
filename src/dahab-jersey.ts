import * as THREE from 'three'

const cols=96, rows=64, axilla=34, strap=24
const tau=2*Math.PI

// A single indexed surface. The front and back share both side seams up to
// the underarms. Shoulder rows reuse the top edges of both panels.
export function jerseyGeometry(){
  const positions:number[]=[],indices:number[]=[],uv:number[]=[],printHeight:number[]=[]
  function vertex(x:number,y:number,z:number,a:number){
    positions.push(x,y,z)
    // Angular coordinates avoid a UV discontinuity at the shared side seam.
    uv.push(Math.sin(a),Math.cos(a))
    printHeight.push((y+.015)/.401)
    return printHeight.length-1
  }
  function quad(a:number,b:number,c:number,d:number){
    indices.push(a,b,c,b,d,c)
  }
  const panels:number[][][]=[]
  for(const side of [1,-1]){
    const panel:number[][]=[]
    for(let j=0;j<=rows;j++){
      const v=j/rows,s=Math.max(0,(j-axilla)/(rows-axilla))
      const line:number[]=[]
      for(let i=0;i<=cols;i++){
        if(side<0 && j<=axilla && (i===0||i===cols)){
          line.push(panels[0][j][cols-i])
          continue
        }
        const u=i/cols*2-1
        const cut=.54*Math.sin(Math.PI*s)**.64
        const a=u*(Math.PI/2-cut)
        const x=Math.sin(a)*(.207-.072*v)
        const y=-.017+.402*v-s*s*(.029-.008*Math.abs(u))-.012*u*u*s**4
        const belly=1-THREE.MathUtils.smoothstep(v,0,.51)
        const depth=(.139-.048*v)*Math.cos(a)*(1+.40*belly*Math.sin(a)**2)
        const sideDepth=.067*Math.sqrt(Math.max(0,1-((s-.60)/.60)**2))
        const z=THREE.MathUtils.lerp(depth,sideDepth,Math.abs(u)**6*THREE.MathUtils.smoothstep(s,0,.16))
          +s**5*(1-Math.abs(u)**6)*(.043-depth)
        line.push(vertex(side*x,y,side*z,a+(side===1?0:Math.PI)))
      }
      if(j)for(let i=0;i<cols;i++)quad(panel[j-1][i],panel[j-1][i+1],line[i],line[i+1])
      panel.push(line)
    }
    panels.push(panel)
  }
  const [front,back]=panels
  const point=(i:number)=>new THREE.Vector3().fromArray(positions,3*i)
  // Sample the front, shoulders and back on the same ellipse. Both halves
  // meet with a horizontal tangent over the shoulder.
  const arc=Math.PI*strap/(2*strap+20)
  function neckline(angle:number,side:number){
    const c=Math.cos(angle)
    return new THREE.Vector3(.098*Math.sin(angle),.382-(side>0 ? .053 : .036)*c*c,side*.101*c)
  }
  const links:number[][]=Array.from({length:positions.length/3},()=>[])
  const pinned=new Set<number>()
  function setPoint(i:number,p:THREE.Vector3){
    p.toArray(positions,3*i)
  }
  for(const panel of panels){
    for(let i=strap;i<=cols-strap;i++){
      const id=panel[rows][i]
      const side=panel===front?1:-1
      setPoint(id,neckline(side*(i-cols/2)*arc/strap,side))
      pinned.add(id)
    }
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const id=panel[j][i]
      if(j<=rows-21 || i===0 || i===cols)pinned.add(id)
    }
  }
  for(const start of [0,cols-strap]){
    let prev=front[rows].slice(start,start+strap+1)
    for(let j=1;j<=20;j++){
      const t=j/20
      const line:number[]=[]
      for(let k=0;k<=strap;k++){
        const i=start+k
        const end=back[rows][cols-i]
        if(j===20){line.push(end);continue}
        const p=point(front[rows][i]).lerp(point(end),t)
        p.y+=.017*4*t*(1-t)
        const collar=i===strap||i===cols-strap
        if(collar)p.copy(neckline((start===0?-1:1)*(arc+Math.min(t,1-t)*(Math.PI-2*arc)),t<.5?1:-1))
        const id=vertex(p.x,p.y,p.z,Math.atan2(p.x,p.z))
        links.push([])
        if(collar||i===0||i===cols)pinned.add(id)
        line.push(id)
      }
      for(let k=0;k<strap;k++)quad(prev[k],prev[k+1],line[k],line[k+1])
      prev=line
    }
  }

  // Relax along the quad grid only, keeping both bindings and the chest fixed.
  for(let i=0;i<indices.length;i+=6){
    const [a,b,c,,d]=indices.slice(i,i+6)
    links[a].push(b,c)
    links[b].push(a,d)
    links[c].push(a,d)
    links[d].push(b,c)
  }
  const free=links.flatMap((_,i)=>pinned.has(i)?[]:[i])
  const next=new Float64Array(positions.length)
  function relax(){
    for(const i of free){
      for(let axis=0;axis<3;axis++){
        let sum=0
        for(const n of links[i])sum+=positions[3*n+axis]
        next[3*i+axis]=sum/links[i].length
      }
    }
    for(const i of free)for(let k=3*i;k<3*i+3;k++)positions[k]=next[k]
  }
  for(let pass=0;pass<140;pass++)relax()
  // Keep the relaxed cloth outside the rounded shoulder cap.
  for(const i of free){
    const p=point(i)
    const weight=THREE.MathUtils.smoothstep(Math.abs(p.x),.069,.091)
    if(weight && p.y>.31){
      const r=Math.hypot((p.y-.31)/.064,p.z/.055)
      if(r<1){
        const scale=1+weight*(1/r-1)
        p.y=.31+(p.y-.31)*scale
        p.z*=scale
        setPoint(i,p)
      }
    }
  }

  // Blend the cap correction back into the seam before mapping the print.
  for(let pass=0;pass<10;pass++)relax()
  for(const i of free)printHeight[i]=(positions[i*3+1]+.015)/.401

  // Distance to the three actual open edges, interpolated on the fabric
  // itself. This also carries the stripes over the tops of the shoulders.
  const count=printHeight.length
  const edges=new Set<number>()
  for(let i=0;i<indices.length;i+=3){
    for(let j=0;j<3;j++){
      const a=indices[i+j],b=indices[i+(j+1)%3]
      if(!edges.delete(b*count+a))edges.add(a*count+b)
    }
  }
  const distance=new Float32Array(count).fill(.04)
  const sample=new THREE.Vector3(),nearest=new THREE.Vector3()
  for(const edge of edges){
    const a=point(Math.floor(edge/count)),b=point(edge%count)
    if(a.y<.1)continue
    const line=new THREE.Line3(a,b)
    for(let i=0;i<count;i++){
      if(Math.abs(positions[i*3+1]-a.y)>.045||Math.abs(positions[i*3]-a.x)>.045)continue
      sample.fromArray(positions,3*i)
      line.closestPointToPoint(sample,true,nearest)
      distance[i]=Math.min(distance[i],sample.distanceTo(nearest))
    }
  }
  const geo=new THREE.BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  geo.setAttribute('printHeight',new THREE.Float32BufferAttribute(printHeight,1))
  geo.setAttribute('edging',new THREE.BufferAttribute(distance,1))
  geo.computeVertexNormals()
  return geo
}

export function bindJersey(material:THREE.MeshStandardMaterial){
  material.side=THREE.DoubleSide
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float edging, printHeight; varying vec2 vCloth;\n'+shader.vertexShader.replace(
      '#include <uv_vertex>','#include <uv_vertex>\nvCloth=vec2(edging,printHeight);')
    shader.fragmentShader='varying vec2 vCloth;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      float angle=atan(vMapUv.x,vMapUv.y);
      vec2 printUV=vec2(fract(.25+angle/${tau}),vCloth.y);
      vec4 cloth=texture2D(map,printUV);
      float edge=vCloth.x;
      float aa=clamp(.5*fwidth(edge),.0003,.003);
      float red=1.-smoothstep(.023-aa,.023+aa,edge);
      red*=smoothstep(.0022-aa,.0022+aa,abs(edge-.0115));
      diffuseColor.rgb*=mix(cloth.rgb,vec3(.59,.009,.017),red);
    `)
  }
}

// Only the lower rows follow the pelvis. Above the waist the shirt is
// rigidly parented to the torso, preserving the printed names and armholes.
export function hemMotion(geometry:THREE.BufferGeometry){
  const pos=geometry.getAttribute('position')
  const base=pos.array.slice()
  const lower:number[]=[]
  for(let i=0;i<pos.count;i++)if(pos.getY(i)<.106)lower.push(i)
  return (tilt:number,swing:number)=>{
    for(const i of lower){
      const x=base[i*3],y=base[i*3+1],z=base[i*3+2]
      const weight=1-THREE.MathUtils.smoothstep(y,.015,.106)
      const a=-tilt*weight
      const push=.012*swing*weight*x/.207
      pos.setXYZ(i,base[i*3],y*Math.cos(a)-(z+push)*Math.sin(a),y*Math.sin(a)+(z+push)*Math.cos(a))
    }
    pos.needsUpdate=true
    geometry.computeVertexNormals()
  }
}

// Blend the hidden waistband into the hip frame, retaining full motion at
// the cuffs. The original knee and hip pivots remain unchanged.
export function shortsLeg(){
  const geometry=new THREE.CylinderGeometry(.082,.101,.204,48,20)
  geometry.scale(1,1,1.02).translate(0,-.085,0)
  const pos=geometry.getAttribute('position'),base=pos.array.slice()
  function bend(angle:number,standing:number){
    for(let i=0;i<pos.count;i++){
      const y=base[i*3+1],z=base[i*3+2]
      const t=THREE.MathUtils.clamp((.017-y)/.204,0,1)
      const a=-angle*standing
      const section=a*(1-t)
      // Blend the waist and cuff centres linearly so the outer seam stays straight.
      pos.setXYZ(i,base[i*3],y+.017*(1-t)*(Math.cos(a)-1)-z*Math.sin(section),
        .017*(1-t)*Math.sin(a)+z*Math.cos(section))
    }
    pos.needsUpdate=true
    geometry.computeVertexNormals()
  }
  return {geometry,bend}
}
