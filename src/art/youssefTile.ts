import {
  BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, DoubleSide, Euler, Group, Mesh,
  MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, TubeGeometry, Vector3,
  type PerspectiveCamera, type SkinnedMesh
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {ramp,span,type Player,type Pose} from './castMotion'
import {mortuaryDate} from './liaDrain'
import type {WorldState} from '../world'

const {sin,cos,min,max,PI,abs}=Math
const cx=2.942,cy=2.438,cz=-5.838
const floor=.061,impact=.73,rest=.945
const touch=.268,release=.88
const sweep=(u:number)=>ramp(u,touch,release)
const pinch=(u:number)=>span(u,-.142,.081,.195,.43)
export function youssefPose(p:Pose,u:number,result:boolean,dead:boolean){
  if(!result)u=-8
  const recoil=dead?pinch(u):0
  const sink=dead?ramp(u,.124,.789):0
  const fall=dead?ramp(u,.246,.707):0
  const nod=dead?0:span(u,.207,.623,.821,1.276)
  const breath=(p.quiet??1)*sin(2.93*p.t)*(1-sink)
  p.tile=dead?-20-u:u
  p.x=2.079-.076*recoil-.156*sink
  p.yaw=0
  p.z=-5.511+.119*recoil+.153*fall
  p.travel=p.pace=0
  p.hold=1
  p.touch=0
  p.target=undefined
  p.gesture=.22
  p.spare=.041
  p.brace=.39+.35*sink
  p.lean=.052+.049*nod-.234*recoil+.753*fall+.012*breath
  p.shift=.14+.032*breath-.239*recoil-.4*sink
  p.collapse=.01+.018*recoil+.42*sink
  p.roll=.016-.064*nod+.253*recoil+.414*sink
  p.torsion=.342-.28*recoil-.39*fall
  p.look=1.307+.025*breath-.24*nod-.774*recoil-1.08*fall
  p.tilt=.039*nod-.196*recoil+.113*sink
  p.dip=.146+.17*nod-.526*recoil+.849*fall
  p.flinch=recoil
  p.exhausted=dead?ramp(u,.336,.886):0
  p.breath=(1+.46*recoil-.39*nod)*(1-sink)
}

const touchTurn=new Quaternion().setFromEuler(new Euler(2.34,.8,-.94,'ZXY'))
const limpTurn=new Quaternion().setFromEuler(new Euler(.41,.44,.227))
const tmp=new Vector3(),raise=new Euler()
// Profile of the ceramic cheek at x = -96 mm, sampled from the mould at
// equal distances. The small clearance compensates for linear interpolation.
const profile=[
  .03782,.03760,.03748,.03762,.03787,.03831,.03886,.03953,.04026,
  .04095,.04156,.04188,.04191,.04163,.04099,.04015,.03929,.03846,
  .03793,.03745,.03711,.03679,.03660,.03642,.03630
]
function cheek(t:number){
  const u=t*(profile.length-1),i=min(profile.length-2,Math.floor(u))
  return profile[i]+(profile[i+1]-profile[i])*(u-i)+.00013
}
// Measured on Ward in the bind pose. The pad, not the wrist, follows
// the glaze at the outer corner of the eye and down to the cheek.
export function youssefHand(p:Pose,goal:Vector3,hand:Quaternion,pole:number[],actor:Player){
  const dead=p.tile!< -12,u=dead?-20-p.tile!:p.tile!
  const alarm=dead?ramp(u,-.2,.111):0
  const relax=dead?ramp(u,.059,.841):ramp(u,release,1.532)
  const brush=dead?0:span(u,-.084,touch,release,1.248)
  const t=dead?0:sweep(u)
  const count=sin(3.21*p.t)*(p.quiet??1)*(1-brush)*(1-relax)
  goal.set(cx-.096-.159*(1-brush)-.235*alarm-.09*relax,
    p.floor+cy+.019-.14*t+.043*count+.089*alarm-.253*relax,
    cz+cheek(t)+.202*(1-brush)+.164*alarm)
  hand.copy(touchTurn).slerp(limpTurn,dead?ramp(u,.376,.713):0)
  goal.sub(actor.frame.position).divide(actor.frame.scale)
    .sub(tmp.set(-.02671,-.15762,.03744).applyQuaternion(hand))
  if(dead)goal.lerp(tmp.set(.378,.261,.181),relax)
  // Let the fingertips clear the ceramic before the forearm folds.
  // The hand turns palm-in through the catch, never through the cuff.
  const roll=dead?ramp(u,.181,.482):ramp(u,1.052,1.354)
  const a=dead?ramp(u,.127,.347):ramp(u,1.035,1.261)
  if(a>0){
    const drop=dead?ramp(u,.362,.613):0
    hand.setFromEuler(raise.set(2.34+1.489*a-.973*drop,.8-.48*roll,
      -.94+(dead?4.132:2.55)*roll,'ZXY'))
  }
  pole[0]=.522+.932*relax
  pole[1]=-.774
  pole[2]=1.077-.56*relax
}

const focus=new Vector3()
export function youssefLens(camera:PerspectiveCamera,actor:Player,u:number,dead:boolean){
  const follow=dead?ramp(u,.284,.833):0
  const caress=dead?0:span(u,.123,.574,.865,1.517)
  actor.joints.head.bone.localToWorld(focus.set(0,.084,.056))
  if(actor.focusItem)focus.lerp(actor.focusItem,.457+.543*follow+.351*caress)
  camera.position.set(-.079+.015*follow+.122*caress,.248+1.26*follow,
    1.979-1.371*follow-.487*caress).add(focus)
  camera.lookAt(focus)
  camera.rotateZ(-.032+.053*follow)
  camera.updateProjectionMatrix()
  const e=camera.projectionMatrix.elements
  const zoom=min(1,camera.aspect/1.53)*(1.762+.831*follow+.496*caress)
  e[0]*=zoom;e[5]*=zoom;e[8]=.008-.228*caress;e[9]=-.164
}

class Kiln {
  private parts:BufferGeometry[]=[]
  add(piece:BufferGeometry,c:number,stain=false){
    const g=piece.index?piece.toNonIndexed():piece
    if(g!==piece)piece.dispose()
    g.deleteAttribute('uv')
    const p=g.attributes.position
    const color=new BufferAttribute(new Float32Array(p.count*3),3)
    for(let i=0;i<p.count;i++){
      const a=c*(.919+.058*sin(83*p.getX(i)+34*p.getY(i))+.048*cos(64*p.getZ(i)-32*p.getY(i)))
      color.setXYZ(i,a,stain?.001:a,stain?.002:a)
    }
    g.setAttribute('color',color)
    this.parts.push(g)
  }
  finish(){
    const g=mergeGeometries(this.parts)
    for(const piece of this.parts)piece.dispose()
    g.computeBoundingBox()
    return g
  }
}

function niche(){
  const k=new Kiln()
  k.add(new BoxGeometry(1.09,3.54,.158).translate(.235,1.77-cy,-.131),.041)
  // Teeth left in the bed of mortar, visible only once the slab breaks free.
  for(let i=0;i<20;i++)k.add(new BoxGeometry(.018,.541,.012).rotateZ(.071).translate((i-9.5)*.026,0,-.0465),.122)
  for(let row=-4;row<=1;row++)for(let col=0;col<=1;col++){
    if(!row&&!col)continue
    const x=col*.542,w=col?.454:.605
    const h=row===-4?.27:row===1?.774:.605
    const y=row===-4?-cy+h/2:row===1?.702:row*.617
    k.add(new RoundedBoxGeometry(w,h,.084,1,.011).translate(x,y,-.018),.202+.087*sin(row*8+col*1.7))
    if(row===1)continue
    let a=x-.1+.09*sin(5*row),b=y-.49*h
    for(let i=0;i<6;i++){
      const u=a+.042*sin(7*row+4*i+col*2),v=b+.126*h
      k.add(new BoxGeometry(.004,Math.hypot(u-a,v-b),.002).rotateZ(-Math.atan2(u-a,v-b)).translate((u+a)/2,(v+b)/2,.024),.016)
      a=u;b=v
    }
  }
  return k.finish()
}
function clay(){
  const k=new Kiln()
  k.add(new RoundedBoxGeometry(.604,.604,.044,2,.009).translate(0,0,-.011),.516)
  for(const sign of [-1,1]){
    for(const side of [-1,1]){
      const x=.262*sign,y=.262*side
      k.add(new TorusGeometry(.022,.0034,6,16).translate(x,y,.013),.118)
      k.add(new SphereGeometry(.018,12,8).scale(1,1,1.5).translate(x,y,.034),.282)
    }
    for(const z of [-.033,.011]){
      k.add(new BoxGeometry(.536,.004,.002).translate(0,.283*sign,z),.12)
      k.add(new BoxGeometry(.004,.536,.002).translate(.283*sign,0,z),.12)
    }
  }
  const frame=new TorusGeometry(.214,.008,8,64).scale(.911,1.219,1).translate(0,0,.011)
  k.add(frame,.176)
  k.add(new TorusGeometry(.224,.003,6,64).scale(.91,1.212,1).translate(0,0,.011),.304)
  return k.finish()
}

// The mould comes from the same weighted face as the living tiler. Keep
// its eyelid seams and UVs separate, so the two rims can meet over the iris.
function impression(source:SkinnedMesh){
  const g=source.geometry,{position,uv,_cloth}=g.attributes
  const indices:number[]=[],points:number[]=[],closed:number[]=[],colors:number[]=[]
  const remap=new Int32Array(position.count).fill(-1)
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    if(y<1.536||z<-.016)continue
    const code=Math.round(_cloth.getX(i))
    remap[i]=points.length/3
    const a=2*x,b=1.994*(y-1.672),c=.005+.398*z
    points.push(a,b,c)
    let dy=0,dz=0
    if(code===17||code===18){
      const f=sin(PI*uv.getX(i)),t=uv.getY(i)
      const width=max(0,f)**.76,roll=1-t*t*(3-2*t)
      const open=code===17?.0055:-.00398
      const next=open+(-.00104-.00046*f-open)*roll
      dy=width*(next-open)
      dz=width*.00163*(1-(next/(next<0?.00398:.0055))**2)
    }
    const tone=code===7?.019:code===26?.004:code===19?.16:code===20?.245:
      code===21||code===22?.023:code===18||code===17?.369:.477
    const shade=tone*min(1,max(.39,.386+6*z))
    colors.push(shade,shade,shade)
    closed.push(a,b+1.994*dy,c+.398*dz)
  }
  for(let i=0;i<(g.index?.count??position.count);i+=3){
    const a=remap[g.index?.getX(i)??i],b=remap[g.index?.getX(i+1)??i+1],c=remap[g.index?.getX(i+2)??i+2]
    if(a>=0&&b>=0&&c>=0)indices.push(a,b,c)
  }
  const geo=new BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position',new BufferAttribute(new Float32Array(points),3))
  geo.setAttribute('color',new BufferAttribute(new Float32Array(colors),3))
  geo.morphAttributes.position=[new BufferAttribute(new Float32Array(closed),3)]
  geo.computeVertexNormals()
  geo.computeBoundingBox()
  return geo
}

// Curved strokes survive the grazing angle while the plate turns over.
// Reversing the y coordinate on the back keeps the inscription upright.
const digit:Record<string,number[][]>={
  '0':[[2,0],[.4,.7],[0,3.8],[.4,6.3],[2,7],[3.6,6.3],[4,3.8],[3.6,.7],[2,0]],
  '1':[[.5,1.3],[2.5,0],[2.5,7]],
  '2':[[0,1.8],[.68,.37],[2,0],[3.7,.67],[3.9,2.4],[2.2,4.7],[.1,6.77],[4,6.77]],
  '3':[[0,.96],[2,.04],[3.82,.78],[3.7,2.44],[2,3.35],[3.83,4.5],[3.79,6.04],[2,7],[.04,6.29]],
  '4':[[4,4.92],[0,4.92],[3.14,.04],[3.14,7]],
  '5':[[4,.1],[.3,.1],[.13,3.02],[2.62,2.78],[3.9,4.13],[3.7,6.09],[2,7],[.04,6.29]],
  '6':[[3.47,.05],[1.23,1.35],[.13,3.74],[.51,6.28],[2,7],[3.7,6.31],[3.7,3.79],[2.36,3.1],[.13,3.74]],
  '7':[[0,.1],[4,.1],[1.13,7]],
  '8':[[2,3.32],[.36,2.25],[.5,.51],[2,.04],[3.5,.51],[3.64,2.25],[2,3.32],[.12,4.75],[.56,6.57],[2,7],[3.44,6.57],[3.88,4.75],[2,3.32]],
  '9':[[.49,7],[2.8,5.92],[3.9,3.4],[3.6,.7],[2,0],[.28,.78],[.16,2.94],[1.64,3.82],[3.9,3.4]],
  '/':[[3.51,-.28],[.48,7.28]]
}
function imprint(date:string){
  const k=new Kiln()
  for(let i=0;i<date.length;i++){
    const path=digit[date[i]].map(([x,y])=>new Vector3((i-4.5)*.05+(x-2)*.008,(y-3.5)*.01,-.034))
    const curve=new CatmullRomCurve3(path,false,'catmullrom',.23)
    k.add(new TubeGeometry(curve,path.length*4,.00405,6,false),.012)
  }
  for(const d of [-1,1]){
    k.add(new BoxGeometry(.491,.003,.001).translate(0,d*.072,-.033),.107)
    for(let i=0;i<4;i++)k.add(new BoxGeometry(.487,.011,.013).translate(0,d*(.122+.036*i),-.034),.293)
  }
  return k.finish()
}

export class YoussefTile extends Group{
  private readonly glaze=new MeshStandardMaterial({roughness:.323,metalness:.066,vertexColors:true,transparent:true})
  private readonly facialGlaze=new MeshStandardMaterial({roughness:.393,metalness:.066,vertexColors:true,transparent:true,side:DoubleSide})
  private readonly chalk=new MeshStandardMaterial({roughness:.74,vertexColors:true,transparent:true})
  readonly wall=new Mesh(niche(),this.chalk)
  readonly slab=new Mesh(clay(),this.glaze)
  readonly portrait=new Mesh(new BufferGeometry(),this.facialGlaze)
  private day=mortuaryDate(new Date())
  private readonly seal=new Mesh(imprint(this.day),this.chalk)
  private active=false
  constructor(){
    super()
    this.name='Youssef · ceramica votiva'
    this.facialGlaze.forceSinglePass=true
    this.slab.name='Piastrella · bassorilievo'
    this.portrait.name='Calco · palpebre'
    this.seal.name=this.day
    this.add(this.wall,this.slab)
    this.slab.add(this.portrait,this.seal)
    this.visible=false
  }
  fit(source:SkinnedMesh){
    this.portrait.geometry.dispose()
    this.portrait.geometry=impression(source)
    this.portrait.updateMorphTargets()
  }
  draw(s:WorldState,actor:Player,p:Pose,deck:number,item:Mesh,u:number,dead:boolean){
    this.visible=true
    item.visible=false
    this.position.set(cx,deck+cy,cz)
    this.facialGlaze.opacity=this.glaze.opacity=this.chalk.opacity=p.opacity
    if(dead&&!this.active){
      const day=mortuaryDate(new Date())
      if(day!==this.day){
        this.day=this.seal.name=day
        this.seal.geometry.dispose()
        this.seal.geometry=imprint(day)
      }
    }
    this.active=dead&&s.phase==='result'
    const t=dead?max(0,u):0
    const flight=min(1,t/impact)
    const settle=min(1,max(0,(t-impact)/(rest-impact)))
    const bounce=sin(PI*settle)
    const roll=PI*.5*flight+.083*bounce
    const drift=flight+.074*settle*(2-settle)
    // The four rounded feet on the glazed corners take the impulse.
    const bottom=max(floor,abs(cos(roll))*.302+sin(roll)*floor)
    const high=max(bottom,cy-(cy-floor)*flight*flight)+.085*bounce
    this.slab.position.set(.18*drift+.063*ramp(t,.08,.381),high-cy,1.28*drift)
    this.slab.rotation.set(roll,-.103*drift,0,'YXZ')
    if(this.portrait.morphTargetInfluences)this.portrait.morphTargetInfluences[0]=dead?0:ramp(u,.324,.663)
    item.position.copy(this.position).add(this.slab.position)
    item.quaternion.copy(this.slab.quaternion)
    actor.focusItem=item.position
  }
  dispose(){
    this.facialGlaze.dispose()
    this.glaze.dispose()
    this.chalk.dispose()
    for(const m of [this.portrait,this.wall,this.slab,this.seal])m.geometry.dispose()
  }
}
