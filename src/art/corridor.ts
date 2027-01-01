import {
  BufferAttribute, BufferGeometry, DataTexture, Group, InstancedMesh, Matrix4, Mesh,
  PlaneGeometry, Points, ShaderMaterial,
} from 'three'
import { Ink, pigment, rng, smooth, type P } from './ink'
import type { Shot } from './cinema'
import type { WorldState } from '../world'

const { PI, sin, cos } = Math

// Concrete wetness, particulate density and illumination along the maintenance route.
export const air=[
  [.64,.43,1.06],[.98,.65,.87],[.43,.39,.86],[.49,.47,1.15],
  [.88,.79,1.02],[.73,.63,1.14],[.16,.33,.82],[.29,.56,.77],
  [.47,.40,1.23],[.59,.48,.92],[1,.74,.98],[.68,.64,1.18],
  [.27,.38,.76],[.91,.73,.96],
] as const

/** A single eight metre module, instanced end to end to avoid spawns and seams. */
function carve(p: Ink, stage: number) {
  const rand = rng(760+stage)
  const box = (x:number,y:number,z:number,X:number,Y:number,Z:number,c:number) => {
    const a:P=[x-X,y-Y,z-Z], b:P=[x+X,y-Y,z-Z], d:P=[x-X,y+Y,z-Z], e:P=[x+X,y+Y,z-Z]
    const f:P=[x-X,y-Y,z+Z], g:P=[x+X,y-Y,z+Z], h:P=[x-X,y+Y,z+Z], j:P=[x+X,y+Y,z+Z]
    p.quad(a,b,e,d,c); p.quad(f,g,j,h,c)
    p.quad(a,d,h,f,c); p.quad(b,e,j,g,c)
    p.quad(a,b,g,f,c); p.quad(d,e,j,h,c)
  }
  const section = stage===1 || stage===13 || stage===10 ? 16 : 8
  const rim = (i:number,z:number,r=1):P => {
    const a=(i+.5)*2*PI/section
    return [cos(a)*6.85*r, sin(a)*5.56*r+.36, z]
  }
  p.clearInk()
  for(let i=0;i<section;i++){
    p.quad(rim(i,0),rim(i+1,0),rim(i+1,-8),rim(i,-8),.32+rand()*.21)
    for (const z of [-.14,-4.14]) {
      p.tube(rim(i,z),rim(i+1,z),.168,.16,.168,5)
      p.tube(rim(i,z-.12,.976),rim(i+1,z-.12,.976),.048,.63,.048,5)
    }
    p.tube(rim(i,0,.98),rim(i,-8,.98),.126,.21,.126,6)
    if(i%3===0) p.tube(rim(i,0,.948),rim(i,-8,.948),.032,.71,.032,5)
  }
  p.stain=1
  p.quad([-6,-3.86,0],[6,-3.86,0],[6,-3.86,-8],[-6,-3.86,-8],.21)
  p.stain=0
  for (const dir of [-1,1]) {
    const block=(x:number,y:number,z:number,X:number,Y:number,Z:number,c:number) => box(x*dir,y,z,X,Y,Z,c)
    const rod=(a:P,b:P,w:number,c:number,r=w,n=6) => p.tube([dir*a[0],a[1],a[2]],[dir*b[0],b[1],b[2]],w,c,r,n)
    // Wet service walk, catwalk rails and recessed fluorescent strips.
    block(2.88,-3.70,-4,1.63,.19,4,.28)
    block(1.33,-3.47,-4,.083,.05,4,.77)
    block(4.21,-3.47,-4,.061,.063,4,.82)
    for(let i=0;i<20;i++) block(2.81,-3.5,-i*.4-.1,1.33,.038,.054,.11)
    for(let j=0;j<2;j++) {
      const z=-2-4*j
      block(5.96,2.14,z,.19,.26,1.78,.075)
      block(5.74,2.14,z,.05,.099,1.61,1.83)
      block(5.75,1.91,z,.045,.02,1.46,1.59)
      block(4.07,-2.23,z,.089,1.33,.083,.35)
      block(4.02,-.92,z,.146,.11,.21,.35)
    }
    for (const y of [-.91,-1.68,-2.47]) rod([4.04,y,0],[4.04,y,-8],.066,.42)
    block(4.02,-.849,-4,.05,.027,4,.91)
    for(let i=0;i<3;i++) {
      const y=1.42-.19*i
      rod([6.04,y,0],[6.04,y,-8],.056,.08+.17*i)
    }
    if (stage===0) { // Turnstiles
      for(const z of [-1.4,-5.4]) {
        block(4.63,.24,z,.48,.73,.46,.39)
        block(4.14,.24,z,.044,.46,.26,.064)
        block(4.08,.24,z,.032,.24,.14,1.82)
        rod([4.62,.24,z+.4],[4.62,.24,z+.72],.223,.42)
        for(let i=0;i<3;i++) {
          const a=i*PI*2/3-.16
          rod([4.62,.24,z+.7],[4.62+1.44*cos(a),.24+1.44*sin(a),z+.7],.07,.62)
        }
      }
    } else if (stage===1) { // Drainage pipes
      for(let j=0;j<3;j++) {
        const y=2.91-j*1.41,x=5.04-j*.13
        rod([x,y,0],[x,y,-8],.53,.61-j*.12,.53,10)
        for(const z of [-1,-4,-7]) rod([x,y,z],[x,y,z-.19],.61,.14,.61,10)
      }
    } else if (stage===2) { // Lift shaft
      for(let j=0;j<5;j++) block(5.1+j*.16,.01,-4,.063,3.54,.079,.26+j*.16)
      for(const y of [2.91,-2.84]) {
        rod([5.04,y,0],[5.04,-y,-4],.17,.41)
        rod([5.04,y,-4],[5.04,-y,-8],.17,.41)
        block(4.96,y,-4,.19,.17,4,.13)
      }
    } else if (stage===3) { // Ward windows
      for(let j=0;j<2;j++) {
        const z=-2-j*4
        block(5.06,.16,z,.1,3.12,2,.75)
        block(4.93,.18,z,.12,1.35,1.61,.12)
        for(let i=0;i<4;i++) block(4.80,.18,z+i*.76-1.14,.024,1.16,.33,1.72)
        block(4.75,.41,z,.049,.036,1.64,.21)
        block(4.75,2.71,z,.11,.11,1.36,1.98)
      }
    } else if (stage===4) { // Boiler valves
      rod([5.65,0,0],[5.65,0,-8],1.61,.32,1.61,12)
      for(const z of [-1.61,-5.61]) {
        rod([4.36,0,z],[3.57,0,z],.18,.66)
        const wheel=(i:number):P=>[3.57,sin(i*PI/6),z+cos(i*PI/6)]
        for(let i=0;i<12;i++){
          rod(wheel(i),wheel(i+1),.072,.66)
          if(i%3===0) rod([3.57,0,z],wheel(i),.047,.36)
        }
      }
      for(let i=0;i<12;i++) block(5.41,2.69,-.21-i*.67,.12,.64,.078,1.91)
    } else if (stage===5) { // Cold room
      for(let j=0;j<48;j++) {
        const x=2.49+rand()*2.68,z=-8*rand()
        rod([x,4.62,z],[x-.16,2.98-rand()*3.8,z],.092+rand()*.29,.61+.39*rand(),.001,4)
      }
    } else if (stage===6) { // Files
      for(let i=0;i<5;i++) for(let j=0;j<7;j++) {
        const z=-.8-i*1.6,y=3.15-j*.9,x=5.16-rand()**5
        block(x,y,z,.42,.424,.771,.24+.35*rand())
        block(x-.46,y,z,.057,.137,.286,.94)
        block(x-.47,y-.24,z,.073,.043,.184,.076)
      }
    } else if(stage===7) { // Chapel
      for(const z of [-1.21,-5.21]) {
        rod([4.61,-3.58,z],[4.61,1.4,z],.31,.45,.43,8)
        rod([4.61,1.4,z],[3.81,3.17,z],.43,.45,.22)
        rod([3.81,3.17,z],[0,4.83,z],.22,.45,.34)
        block(5.13,.14,z-1.74,.19,1.99,.23,1.93)
        block(5.13,.92,z-1.74,.19,.22,1.28,1.93)
      }
    } else if(stage===8) { // Theatre lamps
      const z=dir>0?-1.24:-5.28
      rod([5.94,1.6,z],[4.28,2.46,z],.149,.74)
      rod([4.28,2.46,z],[3.67,1.18,z],.104,.62)
      rod([3.67,1.18,z],[3.67,1.18,z+.5],.53,.38,.96,12)
      for(let i=0;i<7;i++) {
        const x=3.67+(i===6?0:.56*cos(i*PI/3)),y=1.18+(i===6?0:.56*sin(i*PI/3))
        rod([x,y,z+.51],[x,y,z+.59],.244,1.95,.001,8)
      }
    } else if(stage===9) { // Cable bay
      for(let j=0;j<19;j++) {
        const z=-8*rand(), f=rand()*.96+1.91, w=.018+rand()*.092
        const reach=2.26+rand()*2.51
        const cable=(t:number):P => [5.82-t*reach,1.58+2.67*t-sin(t*PI)*f,z+.73*t]
        for(let i=0;i<7;i++) rod(cable(i/7),cable((i+1)/7),w,.11+j%4*.11,w,4)
      }
    } else if(stage===10) { // Pumps
      for(let j=0;j<5;j++) {
        const z=-.8-j*1.6,y=1.98*sin(j*2.7),x=4.57
        rod([x,-3.55,z],[x,3.54,z],.24,.94)
        rod([x,4.11,z],[x,y,z],.61,.37)
        rod([x,-3.55,z],[x,y-.81,z],.61,.27)
        rod([x,y,z],[x,y+.19,z],.68,1.88)
      }
    } else if(stage===11) { // Mortuary
      for(let j=0;j<2;j++) for(let i=0;i<3;i++) {
        const z=-2-j*4,y=2.18-i*2.18,x=5.41-rand()
        block(5.66,y,z,.33,1.04,1.96,.053)
        block(x,y-.88,z,1.14,.097,1.82,.81)
        rod([x,y-.41,z-1.74],[x,y-.42,z+1.08],.39,.67,.59,8)
        rod([x,y-.41,z+1.24],[x,y-.41,z+1.67],.35,.61,.082,8)
        for(let k=0;k<4;k++) block(x,y-.44,z-1.24+k*.72,.57,.53,.047,.03)
      }
    } else if(stage===12) { // Cage
      for(let j=0;j<16;j++) {
        block(4.21,0,-.25-.5*j,.063,4,.077,j%4 ? .35 : .71)
        block(2.1,3.93,-.25-.5*j,2.17,.069,.077,.32)
      }
      for(let k=0;k<3;k++) block(4.18,-2+k*2,-4,.14,.12,4,.12)
    } else { // Throat
      for(let j=0;j<27;j++) {
        const a=(rand()-.5)*PI*.80,z=-8*rand()
        const x=5.59*cos(a),y=4.92*sin(a)+.21
        const c:P=[x,y,z], root:P=[x*.86,y*.86,z+.17]
        rod(c,root,.39,rand()>.42 ? -.83 : .32,.27,5)
        const r=.68+rand()*.14+.058*Math.abs(sin(a))
        rod(root,[x*r,y*r,z+.08],.26,.91,.018,5)
      }
    }
  }
  p.finish()
}

function halo() {
  const mat = new ShaderMaterial({
    uniforms: { time: { value:0 }, pulse: { value:0 } },
    vertexShader:`
      varying vec2 v;
      void main(){
        v=uv-.5;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 v;
      uniform float time, pulse;
      void main(){
        float a=atan(v.y,v.x), r=length(v);
        float rays=sin(a*39.+time)*sin(a*61.-time*.72);
        float l=1.2-.84*smoothstep(.145,.409,r)+.064*rays+.12*pulse;
        gl_FragColor=vec4(vec3(l),1.);
      }
    `,
  })
  const plane=new Mesh(new PlaneGeometry(30,30),mat)
  plane.position.z=-16.1
  return plane
}

function debris() {
  const geometry=new BufferGeometry()
  const rand=rng(819)
  geometry.setAttribute('position',new BufferAttribute(Float32Array.from({length: 3*690},rand),3))
  const points=new Points(geometry,new ShaderMaterial({
    uniforms: { time:{value:0}, distanceRun:{value:0}, top:{value:0}, height:{value:1} },
    vertexShader:`
      uniform float time, distanceRun, top, height;
      varying float shade;
      void main(){
        float z=mod(position.z*14.-distanceRun*.65,14.);
        float wave=sin(time+position.z*31.+position.y*12.);
        vec3 p=vec3((position.x-.5)*12.+(.42+top*.56)*wave,
          mod(position.y*9.-time*.25+top*position.x*.37,9.)-3.85,-z-.3);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=clamp(height*(.004+.018*position.y)/(z+.6),1.,height*.012);
        shade=.11+.86*step(.59,position.z);
      }
    `,
    fragmentShader:`
      varying float shade;
      void main(){
        if(abs(gl_PointCoord.x-.5)+abs(gl_PointCoord.y-.5)>.64) discard;
        gl_FragColor=vec4(vec3(shade),1.);
      }
    `,
  }))
  points.frustumCulled=false
  return points
}

export class Corridor extends Group {
  private stage = -1
  private distance = 0
  private module: Ink
  private row: InstancedMesh
  private transform = new Matrix4()
  private light = halo()
  private ash = debris()

  constructor(noise:DataTexture) {
    super()
    this.module = new Ink(pigment(noise,'TUNNEL'), 40000)
    this.row = new InstancedMesh(this.module.geometry,this.module.material,4)
    this.row.frustumCulled=false
    this.add(this.row,this.ash,this.light)
  }
  draw(s:WorldState,height:number,cut?:Shot) {
    const k= Math.min(13,Math.max(0,s.stage))
    if (k!==this.stage) {
      this.stage=k
      carve(this.module,k)
    }
    const calm = s.reduced ? .18 : 1
    const end=s.phase==='ending' ? smooth(s.progress) : s.phase==='replay' ? 1 : 0
    const r=s.phase==='play' || s.phase==='result' || s.phase==='ending' ? 5.86+k*.24 : 1.63
    this.distance+=s.dt*r*(1-end*.96)*calm
    const expand=(cut?.breath??0)*(.23+.046*calm*sin(s.time*2))
    const fold=cut?.narrow??0
    const compression=1-s.kick*.052*calm+expand-fold*.23
    const length=1-.30*fold
    for(let i=0;i<4;i++) {
      this.transform.makeScale(compression,compression,length)
      this.transform.setPosition(0,0,(this.distance%8 - 8*i)*length)
      this.row.setMatrixAt(i,this.transform)
    }
    this.row.instanceMatrix.needsUpdate=true
    const u=this.module.material.uniforms
    u.time.value=s.time*calm; u.gore.value=s.deaths/14
    u.stage.value=k; u.kick.value=s.kick*calm
    const [moisture,haze,bank]=air[k]
    u.moisture.value=moisture;u.haze.value=haze;u.bank.value=bank
    const a=this.ash.material.uniforms
    a.time.value=s.time*calm; a.distanceRun.value=this.distance
    a.height.value=height; a.top.value=s.high*calm
    this.light.material.uniforms.time.value=s.time*calm
    this.light.material.uniforms.pulse.value=s.kick*calm
  }
  release() {this.row.dispose()}
}
