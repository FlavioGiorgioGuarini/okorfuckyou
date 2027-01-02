import {booth,floodedLevel} from './submerged'
import {knock as lastKnock} from '../sound/witness'
import {
  BoxGeometry, Color, BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide,
  DynamicDrawUsage, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial,
  PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry, TorusGeometry, Vector3, type PerspectiveCamera
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import type {WorldState} from '../world'
import {ramp,span,measures,type Player,type Pose} from './castMotion'

const {PI,sin,cos,min,max,sqrt}=Math
const {cx,front,half}=booth
const top=3.294,sill=.027
const palm=new Vector3(-.034,-.082,.002)
const knock=new Vector3(-.033488,-.106625,-.009661)
const face=.01485
export {lastKnock}
export const boothFront=front
const waltz=(t:number)=>{
  const a=((t%4.97)+4.97)%4.97
  return span(a,.22,.35,.366,.482)+span(a,.59,.731,.747,.876)+span(a,.96,1.116,1.136,1.263)
}
const tap=(t:number,u:number,dead:boolean)=>{
  const choice=ramp(u,-.34,-.142)
  return (1-choice)*waltz(t)+(dead?span(u,.371,lastKnock,lastKnock+.023,.708):0)
}
const release=(u:number,dead:boolean)=>dead?ramp(u,.594,1.124):ramp(u,.012,.387)

// One last knock after the body has begun to sink. Solve from the metal
// face back to the carpus. Grip and wrist use the same local basis.
export function guidoPose(p:Pose,u:number,result:boolean,dead:boolean){
  const [height,breadth,,,,,,stride]=measures(0)
  const k=p.quiet??1
  const exit=result&&!dead?ramp(u,.32,1.387):0
  const hit=span(u,-.09,.088,.15,.394)
  const sink=dead?ramp(u,.075,1.18):0
  const last=dead?span(u,.296,.497,.58,.737):0
  const relax=release(u,dead),beat=tap(p.t,u,dead)
  const step=.5*stride*height*exit
  // The kiosk stands on the 14 mm raised strip of the first ward.
  p.floor*=3.57/3.584
  p.x=cx
  p.z=front-.938+step
  p.yaw=0
  p.hold=1
  p.brace=0
  p.lean=.029-.108*hit*k+.153*sink+.19*exit
  p.collapse=.052+.317*sink
  p.dip=-.146-.117*hit-.149*last+.47*sink+.08*exit+.016*k*sin(3*p.t)
  p.shift=-.17-.132*sink+.248*last
  p.look=.107-.32*hit+.216*last+.165*exit
  p.roll=.058*sink-.095*hit*k
  p.tilt=.086-.15*last+.166*sink
  p.stop=.5*stride-.03
  p.travel=step/height
  p.pace=.76*span(u,.295,.57,1.062,1.405)*(dead?0:1)
  p.gesture=.316-.18*sink+.137*hit-.171*exit
  p.extend=-.087+.021*hit
  p.flinch=hit*k
  p.exhausted=dead?ramp(u,.61,1.21):0
  p.lateral=-1
  const turn=new Quaternion().setFromEuler(new Euler(-PI/2+.92*relax,-.71*relax,-.15*relax,'YXZ'))
  p.grasp=turn
  // The target of the general arm solver is the conventional palm centre.
  const pad=knock.clone()
  pad.y-=face
  const delta=palm.clone().sub(pad).applyQuaternion(turn)
  const stroke=.112*(1-beat)
  const wristHeight=1.415-.15*sink+.055*last-(dead?.441:.239)*relax+.016*sin(p.t*3.1)*(1-relax)
  p.target=new Vector3(
    p.x+(.146+delta.x)*height*breadth,
    p.floor+(wristHeight+delta.y)*height,
    front+delta.z*height-stroke-(dead?.221:.186)*relax+step)
}

const view=new Vector3(),centre=new Vector3()
export function guidoLens(camera:PerspectiveCamera,actor:Player,u:number,dead:boolean){
  // The final knock is still in the same take as his face. Hold back on
  // the rescue to keep the escaping shoulder and the broken rim in frame.
  const pull=dead?span(u,.19,.53,.78,1.164):0
  const exit=dead?0:ramp(u,.14,1.06)
  actor.joints.head.bone.localToWorld(view.set(0,.098,.068))
  if(actor.focusItem)view.lerp(actor.focusItem,.126+.183*pull-.065*exit)
  // Look back from the aisle. Parallax puts the lower shackle beyond the
  // ear while keeping the line of sight inside the right jamb. Hold the
  // ring to the left of the mouth as he reaches the glass.
  camera.position.copy(centre.set(1.32-.072*pull,.219+.088*pull+.166*exit,1.76-.24*pull+.363*exit)).add(view)
  camera.lookAt(view)
  camera.rotateZ(-.031+.072*pull)
  camera.updateProjectionMatrix()
  const e=camera.projectionMatrix.elements
  e[0]*=1.91+.181*pull;e[5]*=1.91+.181*pull
  e[8]=.024;e[9]=-.219
}

function join(pieces:BufferGeometry[]){
  const g=mergeGeometries(pieces)
  for(const a of pieces)a.dispose()
  g.computeBoundingBox()
  return g
}
function metal(g:BufferGeometry,shade:number){
  const rgb=new BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(shade),3)
  g.setAttribute('color',rgb)
  return g
}
function signet(){
  // Axis along the proximal phalanx. The flattened crown projects above
  // the curled fingers and the knurled band narrows between the digits.
  const a=[metal(new TorusGeometry(.00991,.00109,8,36)
    .rotateY(PI/2).scale(2.94,1.016,.972),.79)]
  for(const d of [-1,1])a.push(metal(new TorusGeometry(.01013,.00054,6,36)
    .rotateY(PI/2).scale(1,1.018,.963).translate(.00297*d,0,0),.34))
  a.push(metal(new CylinderGeometry(.0057,.0066,.0032,14).translate(0,-.01181,0),.58),
    metal(new CylinderGeometry(.0066,.00576,.00144,14).translate(0,-.01413,0),.94),
    metal(new TorusGeometry(.00428,.00022,5,21).rotateX(PI/2).translate(0,-.01459,0),.041))
  return join(a)
}

function frame(){
  const parts:BufferGeometry[]=[]
  for(const d of [-1,1]){
    const x=(half+.043)*d
    parts.push(metal(new BoxGeometry(.086,top,.114).translate(x,top/2,-.038),.206),
      metal(new BoxGeometry(.009,top,.022).translate(x-.038*d,top/2,.03),.45),
      metal(new BoxGeometry(.021,top,.012).translate(x+.021*d,top/2,.025),.048))
    for(let i=0;i<10;i++){
      const y=.142+i*.332
      parts.push(metal(new CylinderGeometry(.021,.021,.008,16).rotateX(PI/2).translate(x-.01*d,y,.023),.068),
        metal(new CylinderGeometry(.015,.017,.013,6).rotateX(PI/2).translate(x-.01*d,y,.0335),.56))
    }
  }
  parts.push(metal(new BoxGeometry(2*half,sill,.102).translate(0,sill/2,-.03),.142),
    metal(new BoxGeometry(2*half+.172,.062,.141).translate(0,top+.031,-.04),.243))
  return join(parts)
}

// Fracture cells from the actual impact. Shared edges stay sealed until
// the specimen cracks, then travel shell-outwards in a single draw.
const fractureX=.22,fractureY=2.541
type Pair=[number,number]
type Chip={a:number,b:number,x:number,y:number,distance:number}
const hash=(n:number)=>{const a=sin(.921+n*78.23)*5336.19;return a-Math.floor(a)}
function breakage(){
  const sites:Pair[]=[]
  for(let i=0;i<48;i++){
    const x=(hash(2*i)*2-1)*half,y=sill+hash(2*i+1)*(top-sill)
    sites.push([x,y])
  }
  for(let i=0;i<16;i++){
    const angle=2*PI*i/16,r=.035+hash(i+270)*.335
    sites.push([fractureX+r*cos(angle),fractureY+r*sin(angle)])
  }
  const pos:number[]=[],gap:number[]=[],parts:Chip[]=[]
  for(const [x,y] of sites){
    let poly:Pair[]=[[-half,sill],[half,sill],[half,top],[-half,top]]
    for(const [u,v] of sites){
      if(u===x&&v===y)continue
      const d=(p:Pair)=>(p[0]-(x+u)/2)*(u-x)+(p[1]-(y+v)/2)*(v-y)
      const next:Pair[]=[]
      for(let j=0;j<poly.length;j++){
        const a=poly[j],b=poly[(j+1)%poly.length],da=d(a),db=d(b)
        if(da<=0)next.push(a)
        if((da<0&&db>0)||(da>0&&db<0)){
          const t=da/(da-db)
          next.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])
        }
      }
      poly=next
    }
    const a=pos.length/3
    for(let j=0;j<poly.length;j++){
      const b=poly[j],c=poly[(j+1)%poly.length]
      pos.push(x,y,0,...b,0,...c,0)
      gap.push(Math.abs((b[0]-x)*(c[1]-y)-(b[1]-y)*(c[0]-x))/Math.hypot(c[0]-b[0],c[1]-b[1]),0,0)
    }
    parts.push({a,b:pos.length/3,x,y,distance:Math.hypot(x-fractureX,y-fractureY)})
  }
  const g=new BufferGeometry()
  const origin=new Float32Array(pos)
  g.setAttribute('position',new BufferAttribute(origin.slice(),3).setUsage(DynamicDrawUsage))
  g.setAttribute('rest',new BufferAttribute(origin,3))
  g.setAttribute('rim',new BufferAttribute(new Float32Array(gap),1))
  return {g,origin,parts}
}
function pane(){
  return new ShaderMaterial({
    transparent:true,depthWrite:false,side:DoubleSide,forceSinglePass:true,
    uniforms:{clock:{value:0},level:{value:0},burst:{value:-5},force:{value:0},alpha:{value:1}},
    vertexShader:`
      attribute vec3 rest;
      attribute float rim;
      varying vec3 sheet;
      varying float lip;
      void main(){
        sheet=vec3(rest.xy,position.z);
        lip=rim;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      uniform float clock,level,burst,force,alpha;
      varying vec3 sheet;
      varying float lip;
      float rnd(vec2 p){return fract(sin(dot(p,vec2(12.741,87.895)))*4764.12);}
      void main(){
        vec2 p=sheet.xy;
        float phase=clock*3.1;
        float d=distance(p,vec2(.22,2.541));
        float shake=force*sin(d*66.-phase*4.)*exp(-6.*d);
        float edge=level-p.y+.011*sin(14.*p.x-phase)+.008*sin(21.*p.x+phase*1.6)+.047*shake;
        float under=smoothstep(-.003,.009,edge);
        float crest=exp(-134.*abs(edge))+.33*exp(-183.*abs(edge-.016));
        float body=exp(-6.*abs(edge))*.07+under*(.138+.21*smoothstep(.15,1.8,edge));
        float paneX=p.x+p.y*.214+.016*shake;
        float streak=.19*exp(-64.*abs(paneX-.181))+.066*exp(-22.*abs(paneX-1.071))+.11*exp(-109.*abs(paneX-.22));
        float salt=rnd(floor(p*vec2(496.,33.)));
        float bloom=.028+.032*salt+streak+body;
        vec2 drops=p*vec2(53.,25.);
        drops.y+=.4*rnd(vec2(floor(drops.x),0.));
        vec2 id=floor(drops);
        float size=rnd(id);
        vec2 a=(fract(drops)-.5)*vec2(.85,1.62);
        float speck=length(a);
        float bead=step(.73,size)*exp(-45.*abs(speck-.153*size))*(1.-under);
        float front=smoothstep(d-.2,d+.15,(burst+.065)*27.);
        float crack=front*(1.-smoothstep(.0008,.003+fwidth(lip),lip));
        float detach=smoothstep(.001,.057,sheet.z);
        float shimmer=abs(sin(68.*sheet.z+rnd(floor(p*2.))*2.));
        float bright=crack*.61+.49*bead+.73*crest+detach*.21*shimmer;
        float grey=mix(.43,.11,under)+streak+bright;
        gl_FragColor=vec4(vec3(grey),min(.9,bloom+bright)*alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
}
function water(shader:ShaderMaterial){
  return new ShaderMaterial({
    uniforms:shader.uniforms,
    side:DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float clock,level,force;
      varying vec3 sheet;
      void main(){
        float x=position.x,z=position.z;
        float d=distance(vec2(x,z),vec2(.22,0.));
        float a=3.1*clock;
        float wave=.011*sin(14.*x-a+7.*z)+.008*sin(21.*x+a*1.6-4.*z);
        wave+=.028*force*exp(-2.2*d)*sin(52.*d-4.*a);
        sheet=vec3(x,level+wave,z);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(sheet,1.);
      }
    `,
    fragmentShader:`
      varying vec3 sheet;
      uniform float clock,level,alpha;
      void main(){
        float h=sheet.y-level;
        float sheen=.12+.62*smoothstep(.008,.025,abs(h));
        float wash=sin(21.*sheet.z-13.*sheet.x+1.79*clock+4.*cos(sheet.x*13.));
        float edge=1.-smoothstep(.0,.018,abs(sheet.z));
        gl_FragColor=vec4(vec3(.29+.36*wash+sheen),alpha*(.115+.28*sheen+.205*edge));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
}

// Advance torn triangles relative to their own centre, not the camera.
// Limit travel before the turnstile and shed all but the last wet edge
// before Guido can step through the window.
export class GuidoBooth extends Group{
  private readonly band=signet()
  private readonly frame=new Mesh(frame(),new MeshStandardMaterial({
    vertexColors:true,transparent:true,metalness:.37,roughness:.48
  }))
  private readonly cells=breakage()
  private readonly glass=new Mesh(this.cells.g,pane())
  private readonly surface=new Mesh(new PlaneGeometry(half*2,booth.depth,48,20)
    .rotateX(-PI/2).translate(0,0,-.657),water(this.glass.material))
  private readonly air=new InstancedMesh(new SphereGeometry(1,8,6),new MeshStandardMaterial({
    color:0xbcbcbc,transparent:true,metalness:.45,roughness:.29,depthWrite:false
  }),44)
  private readonly centre=new Vector3()
  private readonly lip=new Vector3()
  private readonly bubbleMatrix=new Matrix4()
  private intact=true
  constructor(){
    super()
    this.name='Guido · garitta sommersa'
    this.glass.name='Garitta · vetro'
    this.air.name='Guido · ultima espirazione'
    this.surface.name='Garitta · pelo dell’acqua'
    this.surface.renderOrder=4
    this.surface.frustumCulled=this.glass.frustumCulled=this.air.frustumCulled=false
    this.glass.renderOrder=5
    const light=new Color()
    for(let i=0;i<this.air.count;i++)this.air.setColorAt(i,light.setScalar(.78+.22*hash(i+726)))
    this.air.instanceMatrix.setUsage(DynamicDrawUsage)
    this.add(this.frame,this.glass,this.air,this.surface)
  }
  private split(age:number){
    const {parts,origin,g}=this.cells
    const a=g.attributes.position
    if(age<=0){
      if(!this.intact){a.array.set(origin);a.needsUpdate=true}
      this.intact=true
      return
    }
    this.intact=false
    for(const {a:start,b:end,x,y,distance} of parts){
      const t=max(0,age-distance/29)
      const fast=.79+.35*hash(start)
      const k=ramp(t,0,.26/fast)
      const spin=ramp(k,.24,1)
      const wave=(1.34*hash(end)-.67)*spin
      const c=cos(wave),s=sin(wave)
      const side=sqrt(1-.024*spin*spin)
      const thrust=.289*k
      const dx=(x-fractureX)*spin*.092
      const fall=4.905*t*t
      let minY=Infinity
      for(let i=start;i<end;i++){
        const nx=origin[i*3]-x,ny=origin[i*3+1]-y
        const ry=nx*s+ny*c
        const px=x+dx+(nx*c-ny*s),py=y+ry*side-fall
        a.setXYZ(i,px,py,max(0,thrust+.145*spin*ry))
        minY=min(minY,py)
      }
      if(minY<sill)for(let i=start;i<end;i++)a.setY(i,a.getY(i)+sill-minY)
    }
    a.needsUpdate=true
  }
  draw(s:WorldState,actor:Player,p:Pose,deck:number,item:Mesh,u:number,dead:boolean){
    this.visible=true
    const base=deck*(3.57/3.584)
    this.position.set(cx,base,front)
    this.frame.material.opacity=p.opacity
    const f=actor.frame,w=actor.joints.wristL
    item.geometry=this.band
    item.position.copy(knock).applyQuaternion(w.q).add(w.p).multiply(f.scale).add(f.position)
    item.quaternion.copy(w.q)
    item.scale.setScalar(f.scale.y)
    actor.focusItem=item.position
    const k=s.reduced?.32:1
    const burst=dead?-5:u
    const units=this.glass.material.uniforms
    const level=(dead?floodedLevel(u):2.607-2.95*ramp(u,.006,.492))
      +.018*k*sin(p.t*3.54)+.011*k*sin(p.t*5.31)
    const alpha=p.opacity*(1-ramp(burst,.207,.396))
    this.glass.visible=alpha>.001
    this.surface.visible=this.glass.visible&&level>.063
    if(this.glass.visible)this.split(burst)
    units.alpha.value=alpha
    units.level.value=level
    units.clock.value=p.t
    units.burst.value=burst
    units.force.value=k*(tap(p.t,u,dead)+span(u,-.043,.056,.09,.241))
    const air=dead?span(u,.066,.155,.456,1.161)+.42*span(u,.678,.743,.839,1.337):
      .32*span(u,-.045,.056,.21,.401)
    const head=actor.joints.head
    this.lip.set(0,.073,.12).applyQuaternion(head.q).add(head.p)
      .multiply(f.scale).add(f.position).sub(this.position)
    this.air.count=0
    this.air.material.opacity=.57*p.opacity*k
    if(air>0)for(let i=0;i<44;i++){
      const dt=u-.057-.744*hash(i+3)
      if(dt<=0)continue
      const x=this.lip.x+sin(11*dt+8*hash(i))*(.017+.11*dt)
      const y=this.lip.y+dt*(.875+hash(i+189))
      const z=min(-.026,this.lip.z+.044+.085*hash(i+485)+.194*dt)
      if(y>=level-.024)continue
      const r=(.005+.012*hash(75+i))*min(1,air*2)*ramp(dt,0,.038)
      if(r<.001)continue
      this.centre.set(x,y,z)
      this.air.setMatrixAt(this.air.count++,this.bubbleMatrix.makeScale(r,r*.81,r).setPosition(this.centre))
    }
    this.air.visible=this.air.count>0
    if(this.air.visible)this.air.instanceMatrix.needsUpdate=true
  }
  dispose(){
    this.band.dispose()
    this.frame.geometry.dispose();this.frame.material.dispose()
    this.glass.geometry.dispose();this.glass.material.dispose()
    this.surface.geometry.dispose();this.surface.material.dispose()
    this.air.dispose();this.air.geometry.dispose();this.air.material.dispose()
  }
}
