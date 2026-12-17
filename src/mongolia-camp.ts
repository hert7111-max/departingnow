import * as T from 'three'

const tau=Math.PI*2
function painted(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  draw(canvas.getContext('2d')!)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return map
}

export function makeCamp(scene:T.Scene){
  let seed=472
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  scene.background=new T.Color('#101729')
  scene.fog=new T.FogExp2('#152136',.017)
  // The camera never rotates. Sample only the sky above the photographed ridge.
  const photo=new T.TextureLoader().load(`${import.meta.env.BASE_URL}mongolia-night.jpg`)
  photo.colorSpace=T.SRGBColorSpace
  photo.wrapS=T.MirroredRepeatWrapping
  const sky=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    depthWrite:false,depthTest:false,
    uniforms:{photo:{value:photo},aspect:{value:1},time:{value:0}},
    vertexShader:`varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}`,
    fragmentShader:`
    varying vec2 v;uniform sampler2D photo;uniform float aspect,time;
    float rand(vec2 p){return fract(sin(dot(p,vec2(71.43,13.57)))*4363.57);}
    void main(){
      vec2 uv=vec2(.5+(v.x-.5)*clamp(aspect*1.13,.71,2.8),.32+(v.y-.44)*1.20);
      vec3 col=texture2D(photo,uv).rgb;
      // Extend the dark margins without mirroring the bright galactic core.
      float edge=smoothstep(.35,.53,abs(uv.x-.5));
      vec2 border=vec2(.035+abs(mod(uv.x,.38)-.19),uv.y);
      col=mix(col,texture2D(photo,border).rgb*.77,edge);
      col=col*vec3(1.13,1.33,1.92)+vec3(.002,.004,.014);
      vec2 p=v*vec2(aspect,1.)*96.;
      vec2 id=floor(p);
      float n=rand(id);
      vec2 d=fract(p)-.15-.7*vec2(rand(id+3.),rand(id+9.));
      float r=length(d);
      float light=exp(-r*r*410.)+.13*exp(-r*r*29.);
      col+=step(.90,n)*light*(.6+.38*sin(time*1.4+252.*n))*mix(vec3(.45,.7,1.),vec3(1.,.81,.57),rand(id+5.));
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`
  }))
  sky.frustumCulled=false;sky.renderOrder=-100
  scene.add(sky)
  const glow=painted(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64)
    g.addColorStop(0,'white');g.addColorStop(.32,'#ffffff88');g.addColorStop(1,'#ffffff00')
    c.fillStyle=g;c.fillRect(0,0,128,128)
  })
  const meadow=painted(1024,1024,c=>{
    c.fillStyle='#566145';c.fillRect(0,0,1024,1024)
    for(let i=0;i<95000;i++){
      c.fillStyle=i%2?'#1e291e55':'#c0a96759'
      c.fillRect(random()*1024,random()*1024,1+random()*3,1+random()*6)
    }
  })
  meadow.wrapS=meadow.wrapT=T.RepeatWrapping;meadow.repeat.set(22,22);meadow.anisotropy=8
  const field=new T.Mesh(new T.PlaneGeometry(200,200),new T.MeshStandardMaterial({map:meadow,roughness:1}))
  field.rotation.x=-Math.PI/2;field.receiveShadow=true;scene.add(field)
  const blades:number[]=[]
  for(let i=0;i<14000;i++){
    const x=random()*34-17,z=random()*25-16,h=.022+random()**3*.12
    for(let j=0;j<4;j++){
      const u=x+random()*.1
      blades.push(u,0,z,u+.014,0,z,u+random()*.07-.02,h*random()+.02,z+.02)
    }
  }
  const grass=new T.BufferGeometry()
  grass.setAttribute('position',new T.Float32BufferAttribute(blades,3))
  const normals=new Float32Array(blades.length)
  for(let i=1;i<normals.length;i+=3)normals[i]=1
  grass.setAttribute('normal',new T.BufferAttribute(normals,3))
  const tufts=new T.Mesh(grass,new T.MeshLambertMaterial({color:'#7e804c',side:T.DoubleSide}))
  tufts.receiveShadow=true;scene.add(tufts)
  for(let j=0;j<3;j++){
    const ridge=new T.PlaneGeometry(280,1,300,1)
    const v=ridge.getAttribute('position')
    for(let i=0;i<v.count;i++){
      const x=v.getX(i)
      const h=2+j*1.45+Math.sin(x*.19+j*7)+.55*Math.cos(x*.37+j)+random()*.28
      v.setY(i,v.getY(i)>0?h:-2)
    }
    const hills=new T.Mesh(ridge,new T.MeshBasicMaterial({color:['#0a1120','#111d30','#1c263b'][j],fog:false,toneMapped:false}))
    hills.position.z=-38-j*15;scene.add(hills)
  }
  scene.add(new T.HemisphereLight('#adcaff','#88759a',.68))
  const moon=new T.DirectionalLight('#99caff',1.24)
  moon.position.set(-6,10,-7);moon.castShadow=true
  Object.assign(moon.shadow.camera,{left:-16,right:16,top:16,bottom:-16,far:45})
  moon.shadow.camera.updateProjectionMatrix()
  moon.shadow.mapSize.set(2048,2048);moon.shadow.normalBias=.015;moon.shadow.radius=2.5
  scene.add(moon)
  const felt=painted(1024,256,c=>{
    c.fillStyle='#e5dbbd';c.fillRect(0,0,1024,256)
    for(let x=0;x<1024;x+=32){
      const g=c.createLinearGradient(x,0,x+32,0)
      g.addColorStop(0,'#57423644');g.addColorStop(.2,'#57423600');g.addColorStop(.9,'#ffffff22');g.addColorStop(1,'#57423633')
      c.fillStyle=g;c.fillRect(x,0,32,256)
    }
    for(let i=0;i<42000;i++){
      c.fillStyle='#56402a20';c.fillRect(random()*1024,random()*256,1,2)
    }
    c.fillStyle='#842e1d';c.fillRect(0,3,1024,28)
    c.strokeStyle='#ffca6e';c.lineWidth=3
    for(let i=0;i<1024;i+=32){
      c.beginPath();c.moveTo(i,17);c.lineTo(i+16,7);c.lineTo(i+32,17);c.lineTo(i+16,27);c.closePath();c.stroke()
    }
  })
  const fabric=new T.MeshStandardMaterial({map:felt})
  const roof=new T.MeshStandardMaterial({color:'#dbd1bb'})
  const rope=new T.MeshStandardMaterial({color:'#602d21'})
  const brass=new T.MeshStandardMaterial({color:'#b45b22'})
  const flame=new T.MeshBasicMaterial({color:'#fff3a0',toneMapped:false})
  const smoke=painted(128,128,c=>{
    for(let i=0;i<90;i++){
      const a=random()*tau,r=random()*39
      c.fillStyle='#ffffff14';c.beginPath();c.arc(64+r*Math.sin(a),64+r*Math.cos(a),random()*17+6,0,tau);c.fill()
    }
  })
  const effects:((t:number)=>void)[]=[]
  function ger(x:number,z:number,yaw:number,scale:number){
    const group=new T.Group()
    scene.add(group);group.position.set(x,0,z);group.rotation.y=yaw;group.scale.setScalar(scale)
    function part(g:T.BufferGeometry,m:T.Material,x:number,y:number,z:number){
      const obj=new T.Mesh(g,m)
      obj.position.set(x,y,z);obj.receiveShadow=obj.castShadow=m!==flame;group.add(obj)
      return obj
    }
    function beam(x:number,y:number,w:number,h:number,mat:T.Material,d=2.45){
      part(new T.BoxGeometry(w,h,.07),mat,x,y,d)
    }
    part(new T.CylinderGeometry(2.34,2.44,1.72,64),fabric,0,.86,0)
    part(new T.CylinderGeometry(.49,2.42,.75,64),roof,0,2.09,0)
    for(const h of [.12,.69,1.36,1.71]){
      part(new T.TorusGeometry(2.445-h*.058,.029,8,72),rope,0,h,0).rotation.x=Math.PI/2
    }
    for(let i=0;i<20;i++){
      const a=i*tau/20
      const rib=part(new T.CylinderGeometry(.012,.018,2.08,7),brass,1.45*Math.sin(a),2.095,1.45*Math.cos(a))
      rib.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(-Math.sin(a),.39,-Math.cos(a)).normalize())
    }
    part(new T.CylinderGeometry(.46,.5,.09,40),flame,0,2.49,0)
    part(new T.CylinderGeometry(.064,.075,1.03,16),rope,.23,2.98,0)
    part(new T.CylinderGeometry(.098,.098,.065,16),brass,.23,3.47,0)
    beam(0,.85,1.04,1.7,rope)
    beam(0,.84,.87,1.57,flame,2.5)
    for(const s of [-1,1]){
      beam(.46*s,.86,.077,1.67,brass,2.56)
      beam(.215*s,.84,.027,1.53,brass,2.56)
    }
    for(const h of [.13,.52,1.11,1.57])beam(0,h,.91,.046,brass,2.56)
    for(const y of [1.34,.78,.32])for(const s of [-1,1]){
      part(new T.BoxGeometry(.28,.028,.04),brass,s*.10,y,2.58).rotation.z=s*Math.PI/4
    }
    const lamp=new T.PointLight('#ff841e',6.5,6,1.6)
    lamp.position.set(0,.87,2.88);group.add(lamp)
    const pool=painted(128,256,c=>{
      for(let y=0;y<256;y++){
        const f=y/256
        const g=c.createLinearGradient(0,0,128,0)
        g.addColorStop(0,'#ffffff00');g.addColorStop(.32,'white');g.addColorStop(.68,'white');g.addColorStop(1,'#ffffff00')
        c.fillStyle=g;c.globalAlpha=(1-f)**1.65;c.fillRect(0,y,128,1)
      }
    })
    const light=part(new T.PlaneGeometry(1.86,6.8),new T.MeshBasicMaterial({map:pool,color:'#ff8219',transparent:true,depthWrite:false,blending:T.AdditiveBlending}),0,.012,5.94)
    light.rotation.x=-Math.PI/2;light.castShadow=false
    for(const [y,z,size] of [[.92,2.67,3.2],[2.53,.22,1.66]]){
      const halo=new T.Sprite(new T.SpriteMaterial({map:glow,color:'#ff8a28',opacity:.49,blending:T.AdditiveBlending,depthWrite:false}))
      halo.position.set(0,y,z);halo.scale.set(size,size*(z>1?1:.37),1);group.add(halo)
    }
    const puffs=Array.from({length:17},()=>{
      const puff=new T.Sprite(new T.SpriteMaterial({map:smoke,color:'#a7b4cc',depthWrite:false}))
      group.add(puff);return puff
    })
    effects.push(t=>{
      lamp.intensity=6.5+.29*Math.sin(t*4+x)+.17*Math.sin(t*9+z)
      puffs.forEach((p,i)=>{
        const age=(t*.133+i/puffs.length+scale)%1
        p.position.set(.23+age*age*2.5+.24*age*Math.sin(t*1.6-i),3.49+age*3.15,age*.3)
        p.scale.setScalar(.13+age*1.62)
        p.material.opacity=.29*(1-age)**1.55
        p.material.rotation=i+t*.23
      })
    })
  }
  ger(-4.35,-7,.66,1);ger(2.3,-12,.43,.93);ger(7.55,-16,.28,.85)
  return (t:number,aspect:number)=>{
    sky.material.uniforms.time.value=t
    sky.material.uniforms.aspect.value=aspect
    effects.forEach(update=>update(t))
  }
}
