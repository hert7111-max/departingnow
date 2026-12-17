import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { jerseyGeometry, hemMotion, shortsLeg } from '../src/dahab-jersey.ts'

test('jersey has a single connected surface and exactly four open loops',()=>{
  const g=jerseyGeometry()
  const index=g.index!.array
  const n=g.getAttribute('position').count
  const edges=new Set<number>()
  const neighbors=Array.from({length:n},()=>new Set<number>())
  for(let i=0;i<index.length;i+=3){
    for(let j=0;j<3;j++){
      const a=index[i+j],b=index[i+(j+1)%3]
      assert.ok(!edges.has(a*n+b))
      if(!edges.delete(b*n+a))edges.add(a*n+b)
      neighbors[a].add(b)
      neighbors[b].add(a)
    }
  }
  const seen=new Set([0])
  for(const i of seen)for(const next of neighbors[i])seen.add(next)
  assert.equal(seen.size,n)
  const boundary=new Map<number,number>()
  for(const e of edges)boundary.set(Math.floor(e/n),e%n)
  assert.equal(boundary.size,edges.size)
  let loops=0
  while(boundary.size){
    const start=boundary.keys().next().value!
    let i=start
    do{
      const next=boundary.get(i)
      assert.ok(next!==undefined)
      boundary.delete(i)
      i=next
    }while(i!==start)
    loops++
  }
  assert.equal(loops,4)
})

test('both shorts stay inside the flared hem throughout a full stride',()=>{
  const g=jerseyGeometry(),sway=hemMotion(g),leg=shortsLeg()
  const p=g.getAttribute('position'),q=leg.geometry.getAttribute('position')
  const v=new Vector3(),axis=new Vector3(1,0,0)
  // Recover horizontal rings from the mesh, without assuming vertex order.
  const rings=new Map<number,number[]>()
  for(let i=0;i<p.count;i++){
    const y=p.getY(i)
    if(y>.1)continue
    if(!rings.has(y))rings.set(y,[])
    rings.get(y)!.push(i)
  }
  const levels=[...rings.keys()].sort((a,b)=>a-b)
  for(let frame=0;frame<48;frame++){
    const phase=frame*Math.PI/24
    const swing=Math.sin(phase),tilt=.012*Math.cos(phase)
    sway(tilt,swing)
    for(const side of [-1,1]){
      const angle=-.56*side*swing
      leg.bend(angle,1)
      for(let i=0;i<q.count;i++){
        v.fromBufferAttribute(q,i).applyAxisAngle(axis,angle)
        v.x+=side*.092
        if(v.y<levels[0])continue
        const y=levels.find(h=>h>=v.y)!
        assert.ok(y!==undefined)
        const ring=rings.get(y)!
        let lo=Infinity,hi=-Infinity
        for(let j=0;j<ring.length;j++){
          const a=ring[j],b=ring[(j+1)%ring.length]
          const t=(v.x-p.getX(a))/(p.getX(b)-p.getX(a))
          if(!(t>=0 && t<=1))continue
          const z=(i:number)=>p.getZ(i)*Math.cos(tilt)+p.getY(i)*Math.sin(tilt)
          const depth=z(a)*(1-t)+z(b)*t
          lo=Math.min(lo,depth)
          hi=Math.max(hi,depth)
        }
        assert.ok(v.z<hi && v.z>lo,JSON.stringify({frame,side,v,lo,hi}))
      }
    }
  }
})

test('neck and shoulder triangles meet without sharp folds',()=>{
  const g=jerseyGeometry(),p=g.attributes.position,index=g.index!.array
  const edges=new Map<number,Vector3>()
  for(let j=0;j<index.length;j+=3){
    const [a,b,c]=[0,1,2].map(k=>new Vector3().fromBufferAttribute(p,index[j+k]))
    if(a.y<.24)continue
    const normal=b.sub(a).cross(c.sub(a)).normalize()
    for(let k=0;k<3;k++){
      const u=index[j+k],v=index[j+(k+1)%3]
      const neighbor=edges.get(v*p.count+u)
      if(neighbor)assert.ok(normal.dot(neighbor)>.9)
      edges.set(u*p.count+v,normal)
    }
  }
})
