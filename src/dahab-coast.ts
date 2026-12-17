import * as THREE from 'three'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'

export function makeCoast(scene: THREE.Scene) {
  const clock={value:0}
  const sky = new THREE.Mesh(new THREE.SphereGeometry(370,64,32),new THREE.ShaderMaterial({
    uniforms:{clock},side:THREE.BackSide,depthWrite:false,
    vertexShader:`varying vec3 direction;
      void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 direction;
      uniform float clock;
      float cloudHash(vec2 p){
        vec3 q=fract(p.xyx*.1031);
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float mist(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(cloudHash(i),cloudHash(i+vec2(1,0)),f.x),
          mix(cloudHash(i+vec2(0,1)),cloudHash(i+1.),f.x),f.y);
      }
      float cloud(vec2 p){
        float density=0., weight=.55;
        for(int i=0;i<6;i++){
          density+=weight*mist(p);
          p=mat2(1.66,1.23,-1.23,1.66)*p+4.1;
          weight*=.48;
        }
        return density;
      }
      void main(){
        vec3 ray=normalize(direction);
        float height=smoothstep(-.075,.65,ray.y);
        vec3 sky=mix(vec3(.68,.84,.94),vec3(.09,.34,.79),pow(height,.55));
        sky+=vec3(.28,.21,.14)*pow(max(0.,dot(ray,normalize(vec3(-.8,.54,-.5)))),6.);
        if(ray.y>.035){
          vec2 p=vec2(atan(ray.x,-ray.z)*4.2,ray.y*12.);
          p+=vec2(6.2-clock*.023,3.9);
          float billow=cloud(p);
          float cover=smoothstep(.46,.66,billow)*smoothstep(.035,.115,ray.y);
          vec3 lit=mix(vec3(.58,.71,.85),vec3(1.,.988,.954),
            smoothstep(.39,.74,billow+.9*(billow-cloud(p+vec2(-.095,.14)))));
          sky=mix(sky,lit,.92*cover);
        }
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`
  }))
  scene.add(sky)
  const stoneNoise=new ImprovedNoise()
  // Stagger the ridges and carve gullies into the seaward slopes.
  for(let layer=0;layer<3;layer++){
    const ridge=new THREE.PlaneGeometry(1,1,1440,52)
    const positions=ridge.getAttribute('position'), uv=ridge.getAttribute('uv')
    const colors:number[]=[]
    for(let i=0;i<positions.count;i++){
      const a=uv.getX(i)===1 ? -Math.PI : (uv.getX(i)-.5)*Math.PI*2, v=uv.getY(i)
      const u=a*38+layer*71
      const valley=u+.62*Math.sin(v*4+u*.21)+.36*stoneNoise.noise(u*.9,v*3,layer)
      const crag=stoneNoise.noise(valley*3.8,v*8,layer+.5)
      const fracture=Math.abs(Math.sin(valley*4.6+v*7+Math.sin(u*2.8+v*11)))
      const strata=Math.sin(v*49+u*1.8+3*Math.sin(u*.95+v*3))
      const radius=122+layer*38+v*15+2*Math.sin(u*.65)+.74*Math.sin(valley*2.9)+.54*crag
      // Broad overlapping shoulders, with erosion concentrated below the skyline.
      const h=9+layer*3.4+2.55*Math.sin(u*.21)+1.44*Math.sin(u*.48)+.52*Math.sin(u*1.32)
      const relief=(1-v)*(.94*fracture+.85*crag)+.19*crag
      positions.setXYZ(i,Math.sin(a)*radius,Math.pow(v,.83)*(h+relief)-1.65,-Math.cos(a)*radius)
      const rock=new THREE.Color(['#936f60','#878699','#98a9bf'][layer])
      rock.multiplyScalar(.81+.17*v+.07*Math.cos(valley*3.2)+.06*strata+.13*crag)
      colors.push(rock.r,rock.g,rock.b)
    }
    ridge.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
    ridge.computeVertexNormals()
    const material=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true})
    scene.add(new THREE.Mesh(ridge,material))
  }
  const wakes=Array.from({length:6},()=>new THREE.Vector4(0,0,-10,0))
  const spray=makeSpray(scene)
  let cursor=0
  const water=new THREE.Mesh(new THREE.PlaneGeometry(560,290),new THREE.ShaderMaterial({
    uniforms:{clock,wakes:{value:wakes}},vertexShader:`
      varying vec3 world;
      void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
    fragmentShader:`
      varying vec3 world; uniform float clock; uniform vec4 wakes[6];
      float hash(vec2 p){
        vec3 k=fract(vec3(p.xyx)*.1031);
        k+=dot(k,k.yzx+33.33);
        return fract((k.x+k.y)*k.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec2 p=world.xz;
        float t=clock*.45;
        float d=-p.y-4.05-.18*sin(p.x*1.7)-.09*cos(p.x*3.4);
        float crest=0.;
        if(d<12.){
          for(int i=0;i<6;i++){
            vec4 w=wakes[i];
            float age=clock-w.z;
            if(age>1.55)continue;
            vec2 offset=p-w.xy-vec2(.07,.13)*age;
            float r=length(offset);
            float delta=r-.09-age*(.72+.26*w.w);
            float wave=cos(25.*delta)*exp(-40.*delta*delta)*w.w*(1.-smoothstep(.05,1.55,age));
            p+=offset/max(.06,r)*wave*.075;
            crest+=wave;
          }
        }
        float shelf=noise(p*.28);
        float swell=noise(p*vec2(1.5,4.)+vec2(-t*.17,t*.6));
        float ripple=noise(p*vec2(5.,17.)+vec2(t*.6,-t*1.8)+swell);
        float chop=noise(p*vec2(12.,38.)+t+ripple);
        float nearDetail=1.-smoothstep(12.,55.,d);
        vec3 shallow=mix(vec3(.28,.43,.36),vec3(.045,.39,.41),shelf);
        vec3 sea=mix(shallow,vec3(.014,.115,.255),smoothstep(2.,15.,d+shelf*5.));
        sea+=vec3(.12,.15,.16)*((swell-.5)+(ripple+chop-1.)*nearDetail);
        float foam=sin(d*2.8+t*2.5+shelf*3.+swell*.65);
        sea+=vec3(.45,.58,.57)*smoothstep(.955,1.,foam)*smoothstep(.48,.82,ripple)*nearDetail*smoothstep(1.,4.,d);
        sea+=vec3(1.2,1.1,.9)*smoothstep(1.54,1.85,chop+ripple)*nearDetail;
        float edge=d-.09*sin(t*2.3+p.x*.83)-.065*swell;
        sea=mix(vec3(.56,.41,.29),sea,smoothstep(0.,1.3,d));
        sea+=vec3(.45,.49,.48)*(1.-smoothstep(.02,.14,abs(edge-.16)))*smoothstep(.12,.69,swell);
        sea=mix(sea,vec3(.24,.43,.62),smoothstep(25.,150.,d));
        sea*=1.+.26*clamp(crest,-1.,0.);
        sea+=vec3(.24,.42,.44)*max(crest,0.)*(.32+chop);
        gl_FragColor=vec4(sea,1.);
        #include <colorspace_fragment>
      }`
  }))
  water.rotation.x=-Math.PI/2
  water.position.set(0,-.12,-148)
  scene.add(water)
  function splash(p:THREE.Vector3,velocity:THREE.Vector3,strength:number){
    wakes[cursor++%wakes.length].set(p.x,p.z,clock.value,strength)
    spray.hit(p,velocity,strength)
  }
  function update(t:number,dt:number){
    clock.value=t
    spray.update(dt)
  }
  return {splash,update}
}

export function makeBeachDogs(scene:THREE.Scene) {
  const sphere=new THREE.SphereGeometry(1,24,16)
  const positions=[new THREE.Vector3(-1.65,-.12,-8.2),new THREE.Vector3(1.6,-.12,-9.45)]
  const dogs=['#c18a54','#45342f'].map((coat,index)=>{
    const root=new THREE.Group(),body=new THREE.Group()
    scene.add(root);root.add(body)
    const fur=new THREE.MeshStandardMaterial({color:coat})
    const dark=new THREE.MeshStandardMaterial({color:'#211d1a'})
    const cream=new THREE.MeshStandardMaterial({color:'#eadcc2'})
    function part(parent:THREE.Group,mat:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number) {
      const m=new THREE.Mesh(sphere,mat)
      m.scale.set(w,h,d);m.position.set(x,y,z)
      m.castShadow=m.receiveShadow=true;parent.add(m)
      return m
    }
    part(body,fur,0,0,0,.18,.195,.45)
    part(body,fur,0,.03,.24,.19,.24,.21)
    part(body,fur,0,.18,.34,.14,.25,.145).rotation.x=.6
    part(body,cream,0,.08,.382,.115,.17,.073).rotation.x=.45
    const head=new THREE.Group();body.add(head);head.position.set(0,.34,.46)
    part(head,fur,0,0,0,.148,.157,.161)
    part(head,fur,0,-.037,.15,.095,.079,.133)
    part(head,dark,0,-.018,.26,.067,.047,.04)
    part(head,dark,0,-.102,.17,.081,.026,.09)
    part(head,new THREE.MeshStandardMaterial({color:'#d88580'}),0,-.145,.225,.04,.068,.018)
    const legs:THREE.Group[]=[]
    for(const side of [-1,1]){
      part(head,dark,side*.09,.032,.112,.021,.022,.021)
      const ear=new THREE.Mesh(new THREE.ConeGeometry(.079,.19,16),fur)
      ear.position.set(side*.092,.155,-.04);ear.rotation.z=-side*.27;head.add(ear)
      for(const end of [-1,1]){
        const limb=new THREE.Group();body.add(limb);legs.push(limb)
        limb.position.set(.109*side,0,.273*end)
        part(limb,fur,0,-.128,0,.066,.205,end<0?.109:.077).rotation.x=end*.18
        part(limb,fur,0,-.326,0,.038,.148,.043).rotation.x=-end*.15
        part(limb,cream,0,-.45,.04,.052,.044,.083)
      }
    }
    const tail=new THREE.Group();body.add(tail);tail.position.set(0,.05,-.34)
    const arc=new THREE.CatmullRomCurve3([new THREE.Vector3(),new THREE.Vector3(0,.04,-.2),new THREE.Vector3(0,.19,-.39),new THREE.Vector3(0,.21,-.54)])
    tail.add(new THREE.Mesh(new THREE.TubeGeometry(arc,20,.043,10),fur))
    const reflection=new THREE.Mesh(new THREE.PlaneGeometry(.69,1.65),new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,
      vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 v;void main(){gl_FragColor=vec4(.06,.12,.13,.44*(1.-smoothstep(.04,.49,length(v-.5))));}`
    }))
    reflection.rotation.x=-Math.PI/2;reflection.position.y=.006;root.add(reflection)
    const splash=makeSpray(scene)
    const paw=new THREE.Vector3()
    const touching=legs.map(()=>false)
    root.position.copy(positions[index])
    const peer=positions[1-index]
    const target=new THREE.Vector3()
    const velocity=new THREE.Vector3()
    const desired=new THREE.Vector3()
    const separation=new THREE.Vector3()
    let action:'sprint'|'chase'|'sniff'|'bow'|'bound'='sprint'
    let elapsed=0, duration=0, stride=index*2
    function nextAction(){
      const roll=Math.random()
      const wasIdle=action==='sniff'||action==='bow'
      elapsed=0
      if(!wasIdle && roll<.43){
        action=roll<.23?'sniff':'bow'
        duration=1.1+Math.random()*1.65
      } else {
        action=roll<.32?'chase':roll<.58?'bound':'sprint'
        duration=1.7+Math.random()*2.4
        target.set((Math.random()-.5)*12.6,-.12,-7.5-Math.random()*4.6)
      }
    }
    function run(time:number,dt:number,player:THREE.Vector3){
      elapsed+=dt
      if(elapsed>=duration) nextAction()
      const idle=action==='sniff'||action==='bow'
      if(action==='chase')target.copy(peer)
      desired.subVectors(target,root.position)
      const distance=desired.length()
      const speed=action==='bound'?2.45:3.45
      desired.setLength(idle?0:Math.min(speed,distance*2.3))
      if(!idle && distance<.65)duration=elapsed
      separation.subVectors(root.position,peer)
      const spacing=separation.length()
      if(spacing<1.65)desired.addScaledVector(separation.normalize(),(1.65-spacing)*4.6)
      const px=root.position.x-player.x,pz=root.position.z-player.z
      const gap=Math.hypot(px,pz)
      if(gap<1.65){
        const push=(1.65-gap)*6/Math.max(.01,gap)
        desired.x+=px*push
        desired.z+=pz*push
      }
      velocity.lerp(desired,1-Math.exp(-dt*6))
      root.position.addScaledVector(velocity,dt)
      root.position.z=THREE.MathUtils.clamp(root.position.z,-12.5,-7.25)
      const pace=Math.min(1,velocity.length()/3.1)
      if(pace>.05 || action==='bow'){
        const facing=pace>.05?velocity:separation.negate()
        const angle=Math.atan2(facing.x,facing.z)-root.rotation.y
        root.rotation.y+=Math.atan2(Math.sin(angle),Math.cos(angle))*(1-Math.exp(-dt*10))
      }
      const gesture=Math.sin(Math.PI*Math.min(1,elapsed/duration))**.75
      const sniff=action==='sniff'?gesture:0
      const bow=action==='bow'?gesture:0
      stride+=dt*(7+pace*6+index*.8)
      const leap=action==='bound' ? Math.max(0,Math.sin(stride))**2*pace : 0
      body.position.y=.475+.052*Math.sin(stride*2)*pace+.31*leap-.12*bow-.055*sniff
      body.rotation.x=.1*Math.sin(stride)*pace+.38*bow+.24*sniff
      head.rotation.x=-.14*Math.sin(stride)*pace+.92*sniff+.14*bow
      head.rotation.y=sniff*.49*Math.sin(time*5)+bow*.18*Math.sin(time*3)
      head.position.y=.34-.28*sniff
      legs.forEach((leg,i)=>{
        const front=i%2===1
        const phase=stride+(front?Math.PI:0)+(i>1?.82:0)
        leg.rotation.x=pace*.86*Math.sin(phase)-(front?1.04:-.12)*bow+(front?-.6:.49)*leap
      })
      tail.rotation.y=(.28+.46*bow+.14*pace)*Math.sin(time*(7+index))
      tail.rotation.x=.32*bow-.42*sniff
      root.updateMatrixWorld()
      legs.forEach((leg,i)=>{
        paw.set(0,-.49,.04).applyMatrix4(leg.matrixWorld)
        const contact=paw.y<=-.085
        if(contact && !touching[i] && pace>.12) splash.hit(paw,velocity,pace)
        touching[i]=contact
      })
      splash.update(dt)
    }
    return {run,root}
  })
  let lastTime=0
  return (time:number,player:THREE.Vector3)=>{
    const dt=THREE.MathUtils.clamp(time-lastTime,0,.05)
    lastTime=time
    dogs.forEach((dog,i)=>positions[i].copy(dog.root.position))
    dogs.forEach(dog=>dog.run(time,dt,player))
  }
}

// World-space pools keep the wake at the impact site even during sharp turns.
function makeSpray(scene:THREE.Scene){
  const material=new THREE.MeshBasicMaterial({color:'#edffff',transparent:true,opacity:.83,depthWrite:false})
  const drops=new THREE.InstancedMesh(new THREE.SphereGeometry(1,7,5),material,144)
  const foam=material.clone()
  foam.opacity=.55
  foam.blending=THREE.AdditiveBlending
  const ring=new THREE.RingGeometry(.87,1,36).rotateX(-Math.PI/2)
  const ripples=new THREE.InstancedMesh(ring,foam,24)
  drops.frustumCulled=ripples.frustumCulled=false
  scene.add(drops,ripples)
  const particles=Array.from({length:drops.count},()=>({
    p:new THREE.Vector3(),v:new THREE.Vector3(),size:0
  }))
  const waves=Array.from({length:ripples.count},()=>({p:new THREE.Vector3(),age:1}))
  const direction=new THREE.Vector3(), tint=new THREE.Color()
  const instance=new THREE.Object3D(), up=new THREE.Vector3(0,1,0)
  let cursor=0,wave=0
  function hit(p:THREE.Vector3,velocity:THREE.Vector3,pace:number){
    const wake=waves[wave++%waves.length]
    wake.p.set(p.x,-.108,p.z)
    wake.age=0
    for(let i=0;i<6+12*pace;i++){
      const d=particles[cursor++%particles.length]
      const angle=Math.random()*Math.PI*2, speed=(.45+Math.random()*1.8)*pace
      d.p.set(p.x,-.1,p.z)
      d.v.set(Math.cos(angle)*speed,(.85+Math.random()*2.3)*pace,Math.sin(angle)*speed)
      d.v.addScaledVector(velocity,-.28)
      d.size=(.012+Math.random()*.023)*pace
    }
  }
  function update(dt:number){
    drops.count=ripples.count=0
    for(const d of particles){
      if(!d.size)continue
      d.p.addScaledVector(d.v,dt)
      d.p.y-=4.905*dt*dt
      d.v.y-=9.81*dt
      if(d.p.y<-.12){d.size=0;continue}
      instance.quaternion.setFromUnitVectors(up,direction.copy(d.v).normalize())
      instance.position.copy(d.p)
      instance.scale.set(d.size,d.size*(1+d.v.length()*.45),d.size)
      instance.updateMatrix()
      drops.setMatrixAt(drops.count++,instance.matrix)
    }
    instance.quaternion.identity()
    for(const w of waves){
      w.age+=dt
      if(w.age>=1)continue
      instance.position.copy(w.p)
      instance.scale.setScalar(.064+.55*w.age)
      instance.updateMatrix()
      ripples.setMatrixAt(ripples.count,instance.matrix)
      ripples.setColorAt(ripples.count++,tint.setScalar((1-w.age)**2))
    }
    drops.instanceMatrix.needsUpdate=ripples.instanceMatrix.needsUpdate=true
    if(ripples.instanceColor)ripples.instanceColor.needsUpdate=true
  }
  return {hit,update}
}
