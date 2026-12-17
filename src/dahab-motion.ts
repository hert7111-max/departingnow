import * as THREE from 'three'

export type Seat={x:number,z:number,yaw:number,chair:boolean}
type Solid={x:number,z:number,w:number,d:number,c:number,s:number}
const radius=.30
const stride=.10
const seaRows=135
export const rearCushionZ=4.31
const columns=197,rows=seaRows+1+Math.floor(rearCushionZ/stride)

// A vertical capsule sliding against static circles and oriented boxes on the sand.
export function cafePhysics(){
  const solids:Solid[]=[]
  function box(x:number,z:number,w:number,d:number,yaw=0){
    solids.push({x,z,w,d,c:Math.cos(yaw),s:Math.sin(yaw)})
  }
  function circle(x:number,z:number,r:number){box(x,z,-r,0)}
  function clear(x:number,z:number){
    if(x< -9.8||x>9.8||z< -seaRows*stride||z>rearCushionZ || (z>-.35 && Math.abs(x)>8.54))return false
    for(const b of solids){
      const dx=x-b.x,dz=z-b.z
      if(b.w<0){
        if(dx*dx+dz*dz<(radius-b.w)**2)return false
      }else{
        const u=Math.max(0,Math.abs(dx*b.c-dz*b.s)-b.w)
        const v=Math.max(0,Math.abs(dx*b.s+dz*b.c)-b.d)
        if(u*u+v*v<radius*radius)return false
      }
    }
    return true
  }
  function move(pos:THREE.Vector3,dx:number,dz:number){
    const n=Math.ceil(Math.hypot(dx,dz)/.018)
    for(let i=0;i<n;i++){
      const x=pos.x+dx/n,z=pos.z+dz/n
      if(clear(x,z)){pos.x=x;pos.z=z;continue}
      if(clear(x,pos.z))pos.x=x
      if(clear(pos.x,z))pos.z=z
    }
  }
  // Cache the static walkable cells. Flood from the player so a click on
  // furniture approaches a reachable side instead of crossing a neighbouring seat.
  const cellX=(i:number)=>(i%columns-98)*stride
  const cellZ=(i:number)=>(Math.floor(i/columns)-seaRows)*stride
  let open:Uint8Array|undefined
  function route(from:THREE.Vector3,x:number,z:number,seat?:Seat){
    const size=columns*rows
    open??=Uint8Array.from({length:size},(_,i)=>Number(clear(cellX(i),cellZ(i))))
    const queue=new Int32Array(size),prev=new Int32Array(size).fill(-1)
    const start=Math.round(from.x/stride)+98+columns*(Math.round(from.z/stride)+seaRows)
    queue[0]=prev[start]=start
    let best=start,distance=Infinity,end=1
    for(let j=0;j<end;j++){
      const i=queue[j],u=cellX(i),v=cellZ(i)
      const score=(x-u)**2+(z-v)**2
      const acrossWall=seat && (seat.z<-.61)!==(v<-.61)
      if(!acrossWall && score<distance){best=i;distance=score}
      if(score<.0025)break
      for(const offset of [1,-1,columns,-columns,columns+1,columns-1,1-columns,-1-columns]){
        const k=i+offset
        if(!open[k]||prev[k]!==-1||Math.abs(cellX(k)-u)>.11)continue
        if(!clear((u+cellX(k))/2,(v+cellZ(k))/2))continue
        prev[k]=i
        queue[end++]=k
      }
    }
    const path:THREE.Vector3[]=[]
    for(let i=best;i!==start;i=prev[i])path.push(new THREE.Vector3(cellX(i),0,cellZ(i)))
    return path
  }
  return {box,circle,clear,move,route}
}
