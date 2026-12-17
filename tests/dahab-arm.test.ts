import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, DoubleSide, Group, Mesh, MeshBasicMaterial, Ray, Raycaster, Triangle, Vector3 } from 'three'
import { makeArmSurface, fitShoulder } from '../src/dahab-arm.ts'
import { jerseyGeometry } from '../src/dahab-jersey.ts'

const a=new Vector3(), b=new Vector3(), hit=new Vector3()
const segment=new Ray(), bounds=new Box3()

for(const side of [-1,1])test('arm clears the jersey throughout the stride, side '+side,()=>{
  const {geometry,update}=makeArmSurface(side)
  const shirt=jerseyGeometry()
  const fit=fitShoulder(shirt,geometry,side)
  const arm=new Group()
  arm.position.set(side*.138,.318,0)
  // Bin shirt triangles into horizontal slices for the segment tests.
  const bins=Array.from({length:22},()=>new Set<Triangle>())
  const bin=(y:number)=>Math.max(0,Math.min(21,Math.floor(y*50)+1))
  const idx=shirt.index!.array
  const edges=geometry.index!.array
  const skin=new Mesh(geometry,new MeshBasicMaterial({side:DoubleSide}))
  const ray=new Raycaster()
  const cloth=shirt.attributes.position
  const tips=Array.from({length:cloth.count},(_,i)=>i).filter(i=>
    side*cloth.getX(i)>.117 && cloth.getY(i)>.355 && Math.abs(cloth.getZ(i))<.016)
  assert.ok(tips.length>0)
  for(let step=-1;step<48;step++){
    const phase=step*Math.PI/24
    arm.rotation.set(step<0?0:.54*side*Math.sin(phase),0,side*(.39+.04*Math.sin(phase*2/9)))
    update(arm)
    fit()
    // Independently measure fitted clearance against the animated triangles.
    for(const i of tips){
      ray.ray.origin.set(cloth.getX(i),.31,0)
      const direction=ray.ray.direction.set(0,cloth.getY(i)-.31,cloth.getZ(i))
      const radius=direction.length()
      direction.normalize()
      const gap=radius-ray.intersectObject(skin)[0].distance
      assert.ok(gap>.0018 && gap<.003,'shoulder gap '+gap)
    }
    for(const bin of bins)bin.clear()
    for(let i=0;i<idx.length;i+=3){
      const t=new Triangle().setFromAttributeAndIndices(shirt.attributes.position,idx[i],idx[i+1],idx[i+2])
      if(Math.max(side*t.a.x,side*t.b.x,side*t.c.x)<.08)continue
      bounds.setFromPoints([t.a,t.b,t.c])
      for(let j=bin(bounds.min.y);j<=bin(bounds.max.y);j++)bins[j].add(t)
    }
    for(let i=0;i<edges.length;i++){
      const j=i%3===2?i-2:i+1
      if(edges[i]>edges[j])continue
      a.fromBufferAttribute(geometry.attributes.position,edges[i])
      b.fromBufferAttribute(geometry.attributes.position,edges[j])
      if(Math.min(side*a.x,side*b.x)>.21)continue
      segment.origin.copy(a)
      segment.direction.subVectors(b,a).normalize()
      for(let k=bin(Math.min(a.y,b.y));k<=bin(Math.max(a.y,b.y));k++){
        for(const t of bins[k]){
          if(!segment.intersectTriangle(t.a,t.b,t.c,false,hit))continue
          assert.ok(hit.distanceToSquared(a)>a.distanceToSquared(b),'jersey contact at '+hit.toArray())
        }
      }
    }
  }
})
