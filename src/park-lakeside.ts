import * as THREE from 'three'

const waterLevel = -.16
const extent = 18
const columns = 192

function bankNoise(x:number) {
  const hash = (k:number) => THREE.MathUtils.euclideanModulo(Math.sin(k*127.1+17.7)*43758.5453,1)
  const i=Math.floor(x), t=x-i
  return THREE.MathUtils.lerp(hash(i),hash(i+1),t*t*(3-2*t))
}

export function shoreline(x:number) {
  return -6.5+2.1*Math.cos(x*.25)+.52*Math.sin(x*.52+.7)
    +1.35*(bankNoise(x*.69)-.5)+.32*(bankNoise(x*1.8)-.5)
}
export function bankWidth(x:number) {return 1.15+1.44*bankNoise(x*.55+12)}
export function bankHeight(x:number,z:number) {
  const distance=z-shoreline(x)
  if(distance>=0) return waterLevel*(1-THREE.MathUtils.smoothstep(distance,0,bankWidth(x)))
  return waterLevel+distance*(.23+.11*bankNoise(x*.38))
}

// Matching columns and shoreline rows make both surfaces meet along the same edges.
function bankGeometry(water:boolean) {
  const rows=water ? [0,.05,.14,.4,1] : [-1,-.7,-.35,0,.05,.14,.4,1]
  const geo=new THREE.PlaneGeometry(1,1,columns,rows.length-1)
  const points=geo.getAttribute('position'), uv=geo.getAttribute('uv')
  const depths=[]
  for(let i=0;i<points.count;i++){
    const x=(i%(columns+1)/columns*2-1)*extent
    const row=rows[rows.length-1-Math.floor(i/(columns+1))]!
    const edge=shoreline(x), width=bankWidth(x)
    const z=row===-1 ? extent : row<0 ? edge-row*width/.7 : THREE.MathUtils.lerp(edge,-extent,row)
    const floor=bankHeight(x,z)
    points.setXYZ(i,x,water ? waterLevel : floor,z)
    uv.setXY(i,(x+extent)/(2*extent),(extent-z)/(2*extent))
    depths.push(Math.max(0,waterLevel-floor))
  }
  geo.setAttribute('bedDepth',new THREE.Float32BufferAttribute(depths,1))
  geo.computeVertexNormals()
  return geo
}

export function makeBankGeometry(){return bankGeometry(false)}

export function paintBank(ctx:CanvasRenderingContext2D) {
  const {width,height}=ctx.canvas
  const img=ctx.getImageData(0,0,width,height)
  for(let ix=0;ix<width;ix++){
    const x=(ix+.5)/width*2*extent-extent, edge=shoreline(x), band=bankWidth(x)
    for(let iy=0;iy<height;iy++){
      const z=(iy+.5)/height*2*extent-extent, d=z-edge
      if(d>band+.28)break
      const grain=bankNoise(ix*2.841+iy*4.113)-.5
      const mix=1-THREE.MathUtils.smoothstep(d+.085*grain,band*.49,band+.15)
      const dry=THREE.MathUtils.smoothstep(d,0,band*.78)
      const submerged=THREE.MathUtils.smoothstep(-d,0,.85)
      const tone=21*dry+22*submerged+grain*17+6*Math.sin(x*3+z*4)
      const index=4*(iy*width+ix)
      for(const [ch,base] of [166,144,112].entries())
        img.data[index+ch]=THREE.MathUtils.lerp(img.data[index+ch]!,base+tone,mix)
    }
  }
  ctx.putImageData(img,0,0)
}

export function makeLakeside(scene:THREE.Scene) {
  const geo=bankGeometry(true)
  const time={value:0}, debug={value:0}
  const water=new THREE.ShaderMaterial({
    lights:true, transparent:true, depthWrite:false,
    uniforms:{...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),clock:time,waterLayer:debug},
    vertexShader:`
      #include <common>
      #include <shadowmap_pars_vertex>
      attribute float bedDepth;
      varying vec2 lake;
      varying float depth;
      void main(){
        lake=position.xz;
        depth=bedDepth;
        #include <beginnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        #include <project_vertex>
        #include <worldpos_vertex>
        #include <shadowmap_vertex>
      }
    `,fragmentShader:`
      #include <common>
      #include <bsdfs>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      uniform float clock;
      uniform int waterLayer;
      varying vec2 lake;
      varying float depth;

      float hashCell(vec2 cell) {
        vec3 p=fract(vec3(cell.xyx)*.1031);
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float noise2(vec2 p) {
        vec2 cell=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hashCell(cell),hashCell(cell+vec2(1,0)),f.x),
                   mix(hashCell(cell+vec2(0,1)),hashCell(cell+1.),f.x),f.y);
      }

      // Each cell holds a single intermittent facet. Keep the cell lattice fixed
      // to the lake so camera motion never drags highlights along with it.
      float facets(vec2 q, float scale, float tilt, float band) {
        q*=scale;
        q.x+=.34*sin(q.y*.71)+.18*sin(q.y*1.91);
        vec2 id=floor(q);
        float seed=hashCell(id+band);
        float kind=hashCell(id+17.4);
        vec2 centre=.5+(vec2(hashCell(id+4.7),hashCell(id+8.2))-.5)*.44;
        vec2 d=fract(q)-centre;
        d.y+=d.x*tilt;
        float rare=pow(seed,3.);
        float len=kind<.40 ? .045+.045*seed : .10+.21*rare;
        float thickness=(kind<.40 ? .040 : .018)+.016*rare;
        if(kind>.76) d.x=abs(d.x)-len*.52;
        float shape=length(vec2(d.x/len,d.y/thickness));
        float aa=clamp(fwidth(shape)*.5,.09,1.2);
        float stamp=1.-smoothstep(1.-aa,1.+aa,shape);
        if(kind>.55 && kind<=.76) stamp*=smoothstep(.009,.034,abs(d.x+.02));
        float pulse=.5+.5*sin(clock*(.68+seed)+6.283*hashCell(id+5.8));
        return stamp*smoothstep(.15,.91,pulse)*(.13+2.3*rare);
      }

      void main(){
        vec2 p=lake;
        vec2 drift=p*.30+vec2(-.015,.009)*clock;
        float wind=.74*noise2(drift)+.26*noise2(vec2(-drift.y,drift.x)*2.17+5.8);
        float gust=smoothstep(.64,.73,wind);
        float rippleNoise=noise2(p*.72+vec2(.032,-.019)*clock);
        float swell=sin(dot(p,vec2(.57,2.23))-.83*clock);
        float chop=sin(dot(p,vec2(-2.74,8.13))-1.17*clock+.83*swell);

        vec3 toEye= cameraPosition-vec3(p.x,-.16,p.y);
        vec3 viewRay=normalize(toEye);
        float path=0.;
        #if NUM_DIR_LIGHTS > 0
          vec3 sunDir=transformDirectionByInverseViewMatrix(directionalLights[0].direction,viewMatrix);
          vec3 mirror=reflect(-sunDir,vec3(0.,1.,0.));
          // Slope spread across the track is narrower than along its length.
          vec2 across=normalize(vec2(-mirror.z,mirror.x));
          // Keep the glint track on the visible centreline while retaining its solar azimuth.
          vec3 forward=-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
          float midZ=clamp(cameraPosition.z-23.,-15.,-5.5);
          vec2 mid=cameraPosition.xz+forward.xz*((midZ-cameraPosition.z)/forward.z);
          vec2 centreRay=normalize(cameraPosition-vec3(mid.x,-.16,mid.y)).xz;
          float sideError=dot(viewRay.xz-centreRay,across);
          float alignment=max(0.,dot(mirror,viewRay));
          path=exp(-38.*sideError*sideError)*(.65+.35*alignment);
        #endif
        float distanceBand=smoothstep(19.,37.,length(toEye));
        float tilt=.255*(2.*rippleNoise-1.);
        float nearMarks=facets(p+vec2(.032,-.012)*clock,2.15,tilt,21.);
        float farMarks=facets(p+vec2(-.017,.011)*clock,4.81,tilt,51.);
        float sunlight=getShadowMask();
        float highlights=mix(nearMarks,farMarks,distanceBand)*max(gust,.58*path*path)
                      *(.025+2.9*path*path)*mix(.09,1.,sunlight);

        vec3 col=mix(vec3(.088,.52,.38),vec3(.022,.155,.26),
                     smoothstep(.05,3.8,depth+.12*(rippleNoise-.5)));
        col*=mix(.88,1.11,wind);
        col+=vec3(.010,.023,.022)*(swell*.48+chop*.52)*(.28+.72*gust);
        col*=mix(vec3(.74,.83,.88),vec3(1.),sunlight);
        col+=vec3(1.32,1.20,.78)*highlights;
        float runup=.045+.026*sin(clock*.68+p.x*.85)+.012*(rippleNoise-.5);
        float foam=(1.-smoothstep(.006,.022+fwidth(depth),abs(depth-runup)))
                  *smoothstep(.44,.68,noise2(vec2(p.x*1.32,clock*.084)));
        col=mix(col,vec3(.9,.93,.79),foam*.86);
        float opacity=mix(.025,.995,smoothstep(.0,.49,depth));
        opacity=max(opacity,.82*foam);
        if(waterLayer==5){gl_FragColor=vec4(vec3(sqrt(clamp(depth/4.6,0.,1.))),1.);return;}
        if(waterLayer>0){
          float grey=waterLayer==1 ? gust : waterLayer==2 ? path :
                     waterLayer==3 ? min(1.,highlights) : dot(col,vec3(.2126,.7152,.0722));
          gl_FragColor=vec4(vec3(grey),1.);
          if(waterLayer<4) return;
        } else gl_FragColor=vec4(col,opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const surface=new THREE.Mesh(geo,water)
  surface.receiveShadow=true
  scene.add(surface)
  return {update(t:number){time.value=t}, setLayer(layer:number){debug.value=layer}}
}
