import * as THREE from 'three'

// Loft from a fixed ring inside the armhole to the original arm profile.
// Each meridian bends separately so the inner elbow of the curve stays
// outside the shirt while the outer shoulder rounds over the pivot.
const segments=40
export function makeArmSurface(side:number){
  const blendRows=18, rows=36
  const geometry=new THREE.BufferGeometry()
  const pos=new THREE.BufferAttribute(new Float32Array((rows+1)*segments*3),3)
  pos.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position',pos)
  const indices:number[]=[]
  for(let j=0;j<rows;j++)for(let i=0;i<segments;i++){
    const a=j*segments+i,b=j*segments+(i+1)%segments
    indices.push(a,b,a+segments,b,b+segments,a+segments)
  }
  geometry.setIndex(indices)
  const end=new THREE.Vector3(),tangent=new THREE.Vector3(),start=new THREE.Vector3()
  const outer=new THREE.Vector3(),inner=new THREE.Vector3(),p=new THREE.Vector3()
  const join=.135
  const width=Math.sqrt(1-((join-.126)/.176)**2)
  // Offset whole cross-sections out of the jersey before blending back
  // into the forearm. Preserve the free end and the original pivot.
  function place(j:number,i:number,c:number,swing:number){
    const taper=THREE.MathUtils.smoothstep(j,17,32)
    const reach=THREE.MathUtils.smoothstep(j,1,14)*(1-swing*taper)*(1-THREE.MathUtils.smoothstep(j,24,36))
    p.x+=side*reach*.033*(1-.48*side*c)
    pos.setXYZ(j*segments+i,p.x,p.y,p.z)
  }
  function update(arm:THREE.Group){
    const swing=THREE.MathUtils.smoothstep(Math.abs(arm.rotation.x),.14,.54)
    for(let i=0;i<segments;i++){
      const angle=2*Math.PI*i/segments
      const c=Math.cos(angle),s=Math.sin(angle)
      start.set(side*.092,.31+side*c*.059,.048*s)
      outer.set(side*(.163+.016*side*c),start.y+.006*side*c,.057*s)
      end.set(.056*width*c,-join,.055*width*s).applyQuaternion(arm.quaternion).add(arm.position)
      tangent.set(-.056*c*(join-.126)/(.176**2*width),-1,-.055*s*(join-.126)/(.176**2*width))
        .applyQuaternion(arm.quaternion)
      inner.copy(end).addScaledVector(tangent,-(.075+.034*side*c))
      for(let j=0;j<=blendRows;j++){
        const t=j/blendRows,u=1-t
        p.copy(start).multiplyScalar(u**3).addScaledVector(outer,3*t*u*u)
          .addScaledVector(inner,3*t*t*u).addScaledVector(end,t**3)
        place(j,i,c,swing)
      }
      for(let j=blendRows+1;j<=rows;j++){
        const d=THREE.MathUtils.lerp(join,.282,(j-blendRows)/(rows-blendRows))
        const r=Math.sqrt(1-((d-.126)/.176)**2)
        p.set(.056*c*r,-d,.055*s*r).applyQuaternion(arm.quaternion).add(arm.position)
        place(j,i,c,swing)
      }
    }
    pos.needsUpdate=true
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
  }
  return {geometry,update}
}

// Project the strap along rays in the shoulder's local YZ cross section.
// Sample each moving arm ring once per meridian, then interpolate between
// adjacent meridians. The binding and shirt share these same vertices.
export function fitShoulder(shirt:THREE.BufferGeometry,arm:THREE.BufferGeometry,side:number){
  const cloth=shirt.getAttribute('position'),skin=arm.getAttribute('position')
  const arc=segments/2
  const targets:{id:number,x:number,y:number,z:number,r:number,weight:number}[]=[]
  const smooth=THREE.MathUtils.smoothstep
  for(let id=0;id<cloth.count;id++){
    const x=side*cloth.getX(id),y=cloth.getY(id)-.31,z=cloth.getZ(id)
    const weight=smooth(x,.093,.117)*smooth(y,.005,.043)
    if(!weight)continue
    const r=Math.hypot(y,z)
    targets.push({id,x,y:y/r,z:z/r,r,weight})
  }
  // Radial distances in torso space. Interpolate the actual shoulder triangles
  // in narrow x slices instead of raycasting against the whole character.
  const slices=24, samples=arc+1
  const heights=new Float32Array((slices+1)*samples)
  const depths=new Float32Array(heights.length)
  const xMin=.092,xMax=.156
  const clearance=.0024
  return ()=>{
    for(let k=0;k<samples;k++){
      const i=(segments+(side===1?0:arc)+side*(k-arc/2))%segments
      let a=i
      for(let j=0;j<=slices;j++){
        const x=xMin+(xMax-xMin)*j/slices
        while(a+segments<skin.count-segments && side*skin.getX(a+segments)<x)a+=segments
        const b=a+segments
        const t=THREE.MathUtils.clamp((side*x-skin.getX(a))/(skin.getX(b)-skin.getX(a)),0,1)
        heights[j*samples+k]=skin.getY(a)*(1-t)+skin.getY(b)*t-.31
        depths[j*samples+k]=skin.getZ(a)*(1-t)+skin.getZ(b)*t
      }
    }
    for(const {id,x,y,z,r,weight} of targets){
      const slice=Math.min(slices-.001,(x-xMin)*slices/(xMax-xMin))
      const j=Math.floor(slice),t=slice-j
      let result=0
      for(let n=0;n<2;n++){
        const base=(j+n)*samples
        let k=base
        while(k<base+arc-1 && depths[k+1]*y<heights[k+1]*z)k++
        const dy=heights[k+1]-heights[k],dz=depths[k+1]-depths[k]
        const radius=(heights[k]*dz-depths[k]*dy)/(y*dz-z*dy)
        result+=radius*(n?t:1-t)
      }
      const fitted=r+weight*(result+clearance-r)
      cloth.setXYZ(id,side*x,.31+fitted*y,fitted*z)
    }
    cloth.needsUpdate=true
  }
}
