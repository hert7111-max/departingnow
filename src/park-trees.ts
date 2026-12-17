import * as THREE from 'three'

type Species = 'gum' | 'fig' | 'paperbark'
type Tree = { x: number; z: number; height: number; species: Species; spread: number }

const speciesTraits = {
  gum: { width: .39, fork: .5, trunk: .037, branches: 8, sprays: 7, leafWidth: .13, foliage: ['#93a878','#b1c3a0','#c3cd99'], bark: '#f3e2c6' },
  fig: { width: .52, fork: .28, trunk: .078, branches: 11, sprays: 10, leafWidth: .37, foliage: ['#738f50','#95aa57','#b9c96f'], bark: '#a7937c' },
  paperbark: { width: .26, fork: .34, trunk: .043, branches: 9, sprays: 8, leafWidth: .2, foliage: ['#a1ae63','#acbf72','#cbd48c'], bark: '#f1cf9f' },
}

export function makeParkGrove(random: () => number, onPath: (x: number, z: number) => boolean) {
  const trees: Tree[] = []
  function plant(x: number, z: number, species: Species, height: number) {
    const spread = height * speciesTraits[species].width
    if (Math.abs(x) > 17.8 || Math.abs(z) > 17.8 || onPath(x,z)) return
    if (Math.hypot(x / 3.7, z / 3) < 1 || trees.some(t => Math.hypot(x - t.x, z - t.z) < .6 + .48 * (spread + t.spread))) return
    trees.push({ x, z, height, species, spread })
  }
  plant(-4.9, -3.1, 'gum', 5.7)
  plant(5.8, -1.6, 'fig', 4.2)
  // Irregular stands with open lawn between them. The smaller trees grow in the same pockets.
  const stands: [number, number, number, number, Species, number][] = [
    [-12,-11,6,4,'fig',8], [-3,-14,6,3,'gum',5], [11,-10,7,4,'paperbark',11],
    [-13,2,4,8,'paperbark',9], [12,4,5,6,'gum',6], [-8,12,8,4,'fig',8], [9,14,6,3,'gum',5],
  ]
  for (const [cx, cz, rx, rz, native, count] of stands) {
    const start = trees.length
    for (let attempt = 0; attempt < count * 16 && trees.length - start < count; attempt++) {
      const angle = random() * Math.PI * 2, radius = Math.sqrt(random())
      const species = random() < .77 ? native : (['gum','fig','paperbark'] as const)[Math.floor(random()*3)]!
      const height = random() < .3 ? 1.8 + random() * 1.6 : 3.6 + random() * 3
      plant(cx + Math.cos(angle)*rx*radius, cz + Math.sin(angle)*rz*radius, species, height)
    }
  }
  return trees
}

function makeLeafSpray(species: Species, random: () => number) {
  const traits = speciesTraits[species]
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')!
  function twig(x: number, y: number, length: number, angle: number, depth: number) {
    const ex = x + Math.cos(angle)*length, ey = y + Math.sin(angle)*length
    ctx.strokeStyle = '#887b54'
    ctx.lineWidth = depth + .8
    ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(ex,ey); ctx.stroke()
    if (depth) {
      for (const side of [-1,1]) twig(ex, ey, length*(.67+random()*.09), angle+side*(.32+random()*.51), depth-1)
    }
    if (depth > 2) return
    for (let i = 0; i < 8; i++) {
      const t = (i+.3)/8, side = i%2 ? 1 : -1
      ctx.save()
      ctx.translate(x+(ex-x)*t,y+(ey-y)*t)
      ctx.rotate(angle+side*(.48+random()*.62))
      const l = 10+random()*15, w = l*traits.leafWidth
      ctx.fillStyle = traits.foliage[Math.floor(random()*3)]!
      ctx.beginPath(); ctx.moveTo(0,0); ctx.quadraticCurveTo(l*.48,-w,l,0); ctx.quadraticCurveTo(l*.45,w,0,0); ctx.fill()
      ctx.strokeStyle = '#e1dfa370'
      ctx.lineWidth = .8
      ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(l*.83,0); ctx.stroke(); ctx.restore()
    }
  }
  twig(126,248,65,-Math.PI/2,4)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function plantParkTrees(scene: THREE.Scene, random: () => number, trees: Tree[]) {
  const barkCanvas = document.createElement('canvas')
  barkCanvas.width = 96; barkCanvas.height = 256
  const b = barkCanvas.getContext('2d')!
  b.fillStyle = '#c7b99e'; b.fillRect(0,0,96,256)
  for (let i = 0; i < 680; i++) {
    const x = random()*96, y = random()*256
    b.strokeStyle = i%3 ? '#82705766' : '#ead9bd99'
    b.lineWidth = 1+random()*3
    b.beginPath(); b.moveTo(x,y); b.quadraticCurveTo(x+2,y+7,x-1,y+8+random()*32); b.stroke()
  }
  const bark = new THREE.CanvasTexture(barkCanvas)
  bark.colorSpace = THREE.SRGBColorSpace
  const stems: THREE.Matrix4[] = [], barkColors: THREE.Color[] = []
  const foliage: Record<Species, THREE.Matrix4[]> = { gum: [], fig: [], paperbark: [] }
  const pose = new THREE.Object3D(), up = new THREE.Vector3(0,1,0)
  for (const {x,z,height:h,species,spread} of trees) {
    const traits = speciesTraits[species], color = new THREE.Color(traits.bark)
    function limb(a: THREE.Vector3, b: THREE.Vector3, radius: number) {
      pose.position.copy(a).lerp(b,.5); pose.scale.set(radius,a.distanceTo(b),radius)
      pose.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize())
      pose.updateMatrix(); stems.push(pose.matrix.clone()); barkColors.push(color)
    }
    const lean = () => (random()-.5)*h*.16
    const fork = new THREE.Vector3(x+lean(),h*traits.fork,z+lean())
    limb(new THREE.Vector3(x,0,z), fork, h*traits.trunk)
    const phase = random()*Math.PI*2
    for (let j=0; j<traits.branches; j++) {
      const angle = phase+j*2.4+random()*.55
      const tier = (j+random())/traits.branches
      const radius = spread*(.45+.7*Math.sqrt(1-tier))
      const end = new THREE.Vector3(fork.x+Math.cos(angle)*radius,h*(.62+tier*.38),fork.z+Math.sin(angle)*radius)
      const elbow = fork.clone().lerp(end,.52)
      elbow.y += species==='gum' ? -.18 : .14
      limb(fork,elbow,h*.026); limb(elbow,end,h*.015)
      for (let k=0; k<3; k++) {
        const tip = end.clone().add(new THREE.Vector3(lean(),h*(.035+random()*.07),lean()))
        limb(end,tip,h*.006)
        for (let f=0; f<traits.sprays; f++) {
          const theta = random()*Math.PI*2, r = Math.sqrt(random())*h*.14
          pose.position.set(tip.x+Math.cos(theta)*r,tip.y+(random()-.5)*h*.13,tip.z+Math.sin(theta)*r)
          pose.rotation.set(-.4-random()*1.4,theta,(random()-.5)*1.8,'YXZ')
          pose.scale.setScalar(h*(.21+random()*.13)); pose.updateMatrix()
          foliage[species].push(pose.matrix.clone())
        }
      }
    }
  }
  const clock = {value:0}, reduced = matchMedia('(prefers-reduced-motion: reduce)')
  function batch(geometry: THREE.BufferGeometry, material: THREE.MeshStandardMaterial, matrices: THREE.Matrix4[], colors?: THREE.Color[]) {
    const mesh = new THREE.InstancedMesh(geometry,material,matrices.length)
    const depth = new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,map:material.map,alphaTest:material.alphaTest,side:material.side})
    for (const mat of [material,depth]) mat.onBeforeCompile = shader => {
      shader.uniforms.breeze = clock
      shader.vertexShader = 'uniform float breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
        float wave=sin(breeze*.83+p.x*.54+p.z*.31)+.35*sin(breeze*1.4+p.y*1.2);
        vec3 drift=vec3(wave*.004,0.,wave*.002)*p.y*p.y;
        transformed+=inverse(mat3(instanceMatrix))*drift;
      `)
    }
    matrices.forEach((matrix,i) => { mesh.setMatrixAt(i,matrix); if(colors) mesh.setColorAt(i,colors[i]!) })
    mesh.customDepthMaterial=depth; mesh.castShadow=mesh.receiveShadow=true; scene.add(mesh)
  }
  for (const species of Object.keys(foliage) as Species[]) {
    const material = new THREE.MeshStandardMaterial({map:makeLeafSpray(species,random),alphaTest:.32,side:THREE.DoubleSide,roughness:.93})
    batch(new THREE.PlaneGeometry(1,1),material,foliage[species])
  }
  batch(new THREE.CylinderGeometry(.65,1,1,9),new THREE.MeshStandardMaterial({map:bark,roughness:1}),stems,barkColors)
  return (time: number) => {clock.value = reduced.matches ? 0 : time}
}

// Feather palms share one crown mesh, with folded leaflets along arching fronds.
export function plantPalms(scene:THREE.Scene, sites:readonly number[][]) {
  const vertices:number[]=[], colors:number[]=[]
  function triangle(a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,color:THREE.Color) {
    vertices.push(...a.toArray(),...b.toArray(),...c.toArray())
    for(let i=0;i<3;i++) colors.push(color.r,color.g,color.b)
  }
  for(let j=0;j<14;j++){
    const angle=j*2.4, length=1.15+.45*Math.sin(j*2.1)
    const along=new THREE.Vector3(Math.cos(angle),0,Math.sin(angle))
    const lateral=new THREE.Vector3(-along.z,0,along.x)
    const curve=(t:number)=>along.clone().multiplyScalar(t*length).setY(.62*Math.sin(Math.PI*t)-.38*t+(j%3)*.14*t)
    const green=new THREE.Color(['#557c43','#87a44f','#668f4d'][j%3])
    for(let k=0;k<15;k++){
      const t=k/15, a=curve(t), b=curve((k+1)/15)
      triangle(a.clone().addScaledVector(lateral,-.012),a.clone().addScaledVector(lateral,.012),b,green)
      for(const side of [-1,1]){
        const tip=b.clone().addScaledVector(lateral,side*(.07+.26*Math.sin(Math.PI*t))).addScaledVector(along,.14)
        tip.y-=.11+.1*t
        const ridge=a.clone().lerp(tip,.47);ridge.y+=.042
        triangle(a,ridge,tip,green);triangle(b,tip,ridge,green);triangle(b,ridge,a,green)
      }
    }
  }
  const crown=new THREE.BufferGeometry()
  crown.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  crown.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  crown.computeVertexNormals()
  const leaf=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide})
  const wood=new THREE.MeshStandardMaterial({color:'#aa9071'})
  const crowns=sites.map(([x,z,h],i)=>{
    const profile=Array.from({length:31},(_,j)=>new THREE.Vector2(.15-.055*j/30+(j%3===0?.018:0),j*h/30))
    const trunk=new THREE.Mesh(new THREE.LatheGeometry(profile,10),wood)
    trunk.position.set(x,0,z);trunk.rotation.z=.075*Math.sin(i+1)
    const top=new THREE.Mesh(crown,leaf)
    top.position.set(0,h,0);top.scale.setScalar(h*.31);top.rotation.y=i*1.9
    trunk.castShadow=trunk.receiveShadow=top.castShadow=top.receiveShadow=true
    trunk.add(top);scene.add(trunk)
    return top
  })
  return (t:number)=>crowns.forEach((c,i)=>{c.rotation.z=.035*Math.sin(t*.77+i)})
}
