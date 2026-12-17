import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {cafePhysics} from '../src/dahab-motion.ts'

test('fast movement cannot cross a table, thin post or rotated cushion',()=>{
  for(const shape of ['table','post','cushion']){
    const physics=cafePhysics()
    if(shape==='table')physics.circle(0,0,.6)
    else if(shape==='post')physics.box(0,0,.073,.075)
    else physics.box(0,0,.52,.365,Math.PI/4)
    const pos=new Vector3(-2,0,0)
    physics.move(pos,4,0)
    assert.ok(pos.x<-.3)
    assert.ok(physics.clear(pos.x,pos.z))
  }
})

test('walk to a chair around a wall, approaching on the seating side',()=>{
  const physics=cafePhysics()
  physics.box(0,-.61,2,.18)
  const seat={x:0,z:-1.31,yaw:0,chair:true}
  physics.box(seat.x,seat.z,.34,.46)
  const pos=new Vector3(0,0,1)
  const path=physics.route(pos,seat.x,seat.z,seat)
  for(const p of path.reverse()){
    physics.move(pos,p.x-pos.x,p.z-pos.z)
    assert.ok(pos.distanceTo(p)<.001)
  }
  assert.ok(pos.z<-.61 && Math.hypot(pos.x,pos.z-seat.z)<1)
})

test('walking and click paths reach the dogs and return from the outer shallows',()=>{
  const physics=cafePhysics()
  const p=new Vector3(0,0,2)
  physics.move(p,0,-20)
  assert.ok(p.z<=-12.5 && p.z>=-13.5)
  for(const [x,z] of [[6,-12.5],[0,2],[-6,-12.5]]){
    for(const step of physics.route(p,x,z).reverse())physics.move(p,step.x-p.x,step.z-p.z)
    assert.ok(Math.hypot(p.x-x,p.z-z)<.01)
  }
})

test('click and keyboard movement end at the last ivory cushion',()=>{
  const physics=cafePhysics()
  const p=new Vector3(-1,0,2)
  physics.move(p,0,6)
  assert.ok(p.z<=4.31 && p.z>4.28)
  const path=physics.route(p,2,8)
  assert.ok(path.length && path.every(step=>step.z<=4.31))
  assert.ok(physics.clear(.36,4.31))
  assert.ok(!physics.clear(.36,4.32))
})
