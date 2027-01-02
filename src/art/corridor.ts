import {roomAt} from './route'
import {
  BufferAttribute, BufferGeometry, DataTexture, Group, InstancedMesh, Matrix4, Mesh,
  PlaneGeometry, Points, ShaderMaterial,
} from 'three'
import { Ink, pigment, rng, smooth, type P } from './ink'
import { Trestles,shellPoint } from './trestles'
import { Machinery,servicePose } from './places'
import {WardArchitecture} from './wards'
import { gallery, places, RailTravel, roomPose } from './placePlan'
import { paintRoom } from './placeMaterial'
import type { Shot } from './cinema'
import type { WorldState } from '../world'

const { PI, sin, cos } = Math

// Concrete wetness, particulate density and illumination along the maintenance route.
export const air=places.map(p=>[p.water,p.mist,p.exposure] as const)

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
  const bay=places[stage]
  const section=bay.sides
  const rim=(i:number,z:number,r=1)=>shellPoint(stage,i,z,r)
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
  // Light wells are mounted on one side only. Their centres are also the
  // shader's local light sources. Cables and trays disappear into the wall.
  const [lightX,ly,lz]=bay.lamp
  const lx=lightX+gallery*Math.sign(lightX)
  const lampDir=lx<0?-1:1
  const arch=bay.ceiling*.88+.15
  const yDuct=Math.min(arch-.27,4.34)
  const lane=lampDir*(stage%2?7.77:8.51)
  box(lane,yDuct,-4,.42,.18,4,.36)
  box(lane,yDuct-.18,-4,.36,.027,4,.12)
  for(const z of [-1.17,-4.24,-6.59]){
    box(lane,yDuct-.05,z,.46,.21,.062,.61)
    p.tube([lane,yDuct,z],[lane,arch+.28,z],.05,.48,.05,4)
  }
  if(stage!==8){
    const w=stage===4?.57:stage===7?.13:.31
    const h=stage===6?.21:stage===7?.94:.14
    box(lx,ly,lz,w+.08,h+.088,.2,.08)
    box(lx,ly,lz+.21,w,h,.03,1.94)
    box(lx-lampDir*(w+.088),ly,lz,.026,h,.18,1.68)
    p.tube([lx,ly+h,lz],[lampDir*(bay.radius+gallery-.45),ly+.47,lz],.071,.35)
  }
  p.stain=1
  p.quad([-6,-3.72,0],[6,-3.72,0],[6,-3.72,-8],[-6,-3.72,-8],.21)
  p.stain=0
  for (const dir of [-1,1]) {
    let offset=0
    const block=(x:number,y:number,z:number,X:number,Y:number,Z:number,c:number) => box((offset+x)*dir,y,z,X,Y,Z,c)
    const wall=(x:number)=>dir*(x+gallery+(stage===13?.78*Math.max(0,3.42-x):0))
    const rod=(a:P,b:P,w:number,c:number,r=w,n=6) => p.tube([wall(a[0]),a[1],a[2]],[wall(b[0]),b[1],b[2]],w,c,r,n)
    // Wet service walk, catwalk rails and recessed fluorescent strips.
    p.stain=2
    // The grating continues above a real pit. Keep all bearing plates on
    // concrete through maximum compression of the corridor shell.
    const well=[1,2,4,10].includes(stage)
    const edge=well?7.04:4.51+gallery
    block((edge+1.25)*.5,-3.85,-4,(edge-1.25)*.5,.19,4,.28)
    p.stain=17
    block((edge+1.25)*.5,-3.595,-4,(edge-1.25)*.5,.011,4,.25)
    p.stain=0
    block(1.33,-3.47,-4,.083,.05,4,.77)
    block(7.31,-3.47,-4,.061,.063,4,.82)
    for(let i=0;i<20;i++) block(2.81+gallery*.5,-3.63,-i*.4-.1,1.33+gallery*.5,.038,.054,.11)
    if(dir===-1&&stage===0){
      p.stain=1
      p.quad([-3.34,-3.57,0],[-2.15,-3.57,0],[-2.15,-3.57,-8],[-3.34,-3.57,-8],.18)
      p.stain=0
    }
    offset=gallery
    for(let j=0;j<2;j++) {
      const z=-2-4*j
      const enabled=(j===0)===(dir===lampDir)
      const shift=dir===lampDir?0:-.33
      block(5.96,2.14+shift,z,.19,.26,1.78,.075)
      block(5.74,2.14+shift,z,.05,.099,1.61,enabled?1.56:.18)
      block(5.75,1.91+shift,z,.045,.02,1.46,enabled?1.33:.29)
      block(4.07,-2.23,z,.089,1.33,.083,.35)
      block(4.02,-.92,z,.146,.11,.21,.35)
    }
    block(4.05,.05,-4,.11,.13,4,.32)
    for (const y of [-.91,-1.68,-2.47]) rod([4.04,y,0],[4.04,y,-8],.066,.42)
    block(4.02,-.849,-4,.05,.027,4,.91)
    // Seven enamel sockets on each safety rail. The light and the stain
    // travel with the iron, preserving the identities across room changes.
    for(let i=0;i<7;i++){
      const z=-(i+.55)*8/7
      block(4.01,-1.15,z,.14,.164,.245,.097)
      p.stain=3+(dir===1?7:0)+i
      block(3.848,-1.15,z,.028,.102,.157,.69)
      p.stain=0
    }
    if(dir!==lampDir){
      // A recessed corridor threshold broken by a single fire door.
      const z=stage%2?-6.34:-2.41
      block(5.61,-.58,z,.21,2.44,1.43,.04)
      block(5.36,-.61,z,.047,2.24,1.29,.34)
      block(5.29,.41,z+.2,.032,.58,.68,.054)
      block(5.25,.42,z+.2,.021,.5,.61,1.53)
      block(5.2,.39,z+.2,.023,.04,.62,.096)
      block(5.28,-.48,z-.92,.071,.082,.23,.91)
    }
    for(let i=0;i<3;i++) {
      const y=1.42-.19*i
      rod([6.04,y,0],[6.04,y,-8],.056,.08+.17*i)
    }
    if (stage===0) { // Turnstiles
      for(const z of [dir>0?-1.4:-5.4]) {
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
      for(let j=0;j<(dir<0?2:3);j++) {
        const y=2.91-j*1.41,x=5.04-j*.13
        rod([x,y,0],[x,y,-8],.53,.61-j*.12,.53,10)
        for(const z of [-1,-4,-7]) rod([x,y,z],[x,y,z-.19],.61,.14,.61,10)
      }
    } else if (stage===2) { // Lift shaft
      p.stain=18
      block(5.72,.1,-4,.19,2.73,3.98,1.61)
      p.stain=0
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
      for(let j=0;j<(dir>0?51:31);j++) {
        const x=3.28+rand()*2.01,z=-8*rand()
        const bottom= x<3.96 ? 3.78-rand()*.99 : 2.98-rand()*3.8
        rod([x,4.62,z],[x-.16,bottom,z],.092+rand()*.29,.61+.39*rand(),.001,4)
      }
    } else if (stage===6) { // Files
      for(let i=0;i<5;i++) for(let j=0;j<7;j++) {
        const z=-.8-i*1.6,y=3.15-j*.9,x=5.16-rand()**5
        block(x,y,z,.42,.424,.771,.24+.35*rand())
        block(x-.46,y,z,.057,.137,.286,.94)
        block(x-.47,y-.24,z,.073,.043,.184,.076)
      }
    } else if(stage===7) { // Chapel
      for(let i=0;i<10;i++){
        const x=5.28,z=-.35-i*.72,top=3.84-.26*Math.abs(5-i)
        rod([x,-1.4,z],[x,top,z],.212,.48,.25,7)
        rod([x,top,z],[x,top+.09,z],.276,.91,.279,7)
      }
      for(const z of [-1.21,-5.21]) {
        rod([4.61,-3.58,z],[4.61,1.4,z],.31,.45,.43,8)
        rod([4.61,1.4,z],[3.81,4.4,z],.43,.45,.22)
        p.tube([dir*(3.81+gallery),4.4,z],[0,6.53,z],.22,.45,.34)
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
        const reach=1.46+rand()*1.97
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
        block(4.21,0,-.25-.5*j,.063,4.48,.077,j%4 ? .35 : .71)
        // Cut the lintels flanking each upper post back to the side wall.
        // Leave the crossbars at full length in the open bays.
        const byPost=j%8===3||j%8===4
        block(byPost?3.165:2.1,4.44,-.25-.5*j,byPost?1.105:2.17,.069,.077,.32)
      }
      for(let k=0;k<3;k++) block(4.18,-2+k*2,-4,.14,.12,4,.12)
    } else { // Throat
      for(let j=0;j<27;j++) {
        const a=(rand()-.5)*PI*.80,z=-8*rand()
        const x=5.99*cos(a),y=5.12*sin(a)+.21
        const c:P=[x,y,z], root:P=[x*.86,y*.86,z+.17]
        rod(c,root,.39,rand()>.42 ? -.83 : .32,.27,5)
        const r=.73+rand()*.115+.073*Math.abs(sin(a))
        rod(root,[x*r,y*r,z+.08],.26,.91,.018,5)
      }
    }
  }
  p.finish()
}

function halo() {
  const mat = new ShaderMaterial({
    uniforms: { time: { value:0 }, pulse: { value:0 }, shade:{value:0} },
    vertexShader:`
      varying vec2 v;
      void main(){
        v=uv-.5;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 v;
      uniform float time, pulse, shade;
      void main(){
        float a=atan(v.y,v.x), r=length(v);
        float rays=sin(a*39.+time)*sin(a*61.-time*.72);
        // Backlight from a frosted service door, its mullions and ribbed glass.
        float rib=abs(sin(v.y*216.));
        float jamb=1.-smoothstep(.002,.006,abs(abs(v.x)-.142));
        float braces=1.-smoothstep(.001,.0035,abs(abs(v.y)-.109));
        float frost=.014*rib+.019*rays+.016*sin(floor(v.y*123.)+.3*time);
        float l=.988-.58*smoothstep(.114,.334,r)+frost+.026*pulse;
        l=(l-.32*jamb-.19*braces)*(1.-.44*shade);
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
  readonly rail=new RailTravel()
  get travel(){return this.rail.distance}
  private module: Ink
  private row: InstancedMesh
  private machinery:Machinery
  readonly wards:WardArchitecture
  private trestles:Trestles
  private transform = new Matrix4()
  private light = halo()
  private opposite = this.light.clone()
  private ash = debris()

  constructor(noise:DataTexture) {
    super()
    this.module = new Ink(pigment(noise,'TUNNEL'), 40000)
    this.row = new InstancedMesh(this.module.geometry,this.module.material,5)
    this.row.frustumCulled=false
    this.machinery=new Machinery(noise)
    this.wards=new WardArchitecture(noise)
    this.trestles=new Trestles(noise)
    this.opposite.position.z=3.81
    this.opposite.rotation.y=Math.PI
    this.add(this.row,this.ash,this.light,this.machinery,this.trestles,this.opposite,this.wards)
  }
  // Only the two animated uniforms change while the rails are stationary.
  breathe(time:number){
    this.ash.material.uniforms.time.value=time
    this.light.material.uniforms.time.value=time
  }
  draw(s:WorldState,height:number,cut?:Shot) {
    const k= roomAt(s.stage)
    if (k!==this.stage) {
      this.stage=k
      carve(this.module,k)
    }
    const calm = s.reduced ? .18 : 1
    const end=s.phase==='ending' ? smooth(s.progress) : s.phase==='replay' ? 1 : 0
    const r=s.phase==='play' || s.phase==='result' || s.phase==='ending' ? 5.86+k*.24 : 1.63
    const expand=(cut?.breath??0)*(.23+.046*calm*sin(s.time*2))
    const fold=cut?.narrow??0
    const compression=1-s.kick*.052*calm+expand-fold*.23
    this.rail.advance(s.dt,r*(1-end*.96)*calm,compression,compression)
    const {width,vertical,length,distance,module}=this.rail
    this.opposite.visible=!!cut?.lost&&(cut.reverse||cut.t<7.85)
    this.row.count=this.opposite.visible?5:4
    for(let i=0;i<this.row.count;i++) {
      this.transform.makeScale(width,vertical,length)
      this.transform.setPosition(0,0,(module-8*(i===4?-1:i))*length)
      this.row.setMatrixAt(i,this.transform)
    }
    this.row.instanceMatrix.needsUpdate=true
    const place=roomPose(s)
    paintRoom(this.module.material,s,place,k,distance)
    this.machinery.draw(s,place,vertical,width)
    this.wards.draw(s,place,this.rail,servicePose(s))
    // Preserve the exit's angular size, reveal the following vestibule.
    this.light.position.z=this.wards.visible?-21.62:-16.1
    this.light.scale.setScalar(this.wards.visible?21.62/16.1:1)
    this.trestles.draw(k,this.rail)
    const a=this.ash.material.uniforms
    a.time.value=s.time*calm; a.distanceRun.value=distance
    a.height.value=height; a.top.value=s.high*calm
    this.light.material.uniforms.time.value=s.time*calm
    this.light.material.uniforms.pulse.value=s.kick*calm
    this.light.material.uniforms.shade.value=place.shade+memoryShadow(s)
  }
  release() {this.row.dispose();this.wards.release()}
}

// The light behind a repaired ward lags a breath. On a return after the
// last ending it inhales first. This does not move the camera or the rails.
function memoryShadow(s:WorldState) {
  if(s.reduced||!s.lastWin||s.phase!=='play')return 0
  const t=s.shotAge??0,v=s.variation??0,habit=(s.introId??0)
  const recovery=smooth(t/1.26)
  if(s.lastWin==='Pacifist')return -.11+.089*(1-recovery)
  const delay=habit===11?1.26:.85
  const pulse=(.5-.5*Math.cos(t*delay+v*.54))**3
  return s.lastWin==='Genocide'?.24*(1-recovery)+.13*pulse:
    .054*pulse+.12*Number(!!((s.previousMask??0)&(1<<s.stage)))
}
