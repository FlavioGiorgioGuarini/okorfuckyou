import {
  BoxGeometry, Color, CylinderGeometry, DynamicDrawUsage, Group, InstancedMesh,
  Matrix4, Quaternion, ShaderMaterial,Vector3
} from 'three'
import {mix} from './ink'
import {SiroMask} from './siroMask'
import {ramp,span} from './castMotion'
import type {Shot} from './cinema'
const {cos,sin,PI}=Math
const black=.085,iron=.29,edge=.68
const Y=new Vector3(0,1,0)
const v=(x:number,y:number,z:number)=>new Vector3(x,y,z)
const shaft=v(-1.981,0,-5.64)
export const gateAxis=shaft
export const fenceX=-3.282
export const guideZ=-5.87
export const gripRadius=.0245
export const doorZ=-11.24
const light=new ShaderMaterial({
  uniforms:{reveal:{value:1}},
  vertexShader:`
    varying vec3 normal3,pos;
    varying float shade;
    void main(){
      pos=(instanceMatrix*vec4(position,1.)).xyz;
      normal3=normalize(mat3(instanceMatrix)*normal);
      shade=instanceColor.r;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
    }`,
  fragmentShader:`
    varying vec3 normal3,pos;
    varying float shade;
    uniform float reveal;
    void main(){
      vec3 n=normalize(normal3),v=normalize(cameraPosition-pos);
      vec3 l=normalize(vec3(-4.3,2.4,-3.75)-pos);
      float worn=.85+.15*sin(dot(floor(pos*vec3(16.,33.,119.)),vec3(3.21,17.4,8.48)));
      float gleam=pow(max(0.,dot(n,normalize(l+v))),26.);
      float paint=shade*(.31+.74*max(0.,dot(l,n)))+.49*gleam+.26*shade*(1.-abs(dot(n,v)));
      gl_FragColor=vec4(vec3(worn*paint*reveal),1.);
    }`
})

export function pull(t:number){return ramp(t,6.36,7.44)}
export function spindle(t:number,deck:number){
  const a=mix(1.39,-1.03,pull(t))
  return v(shaft.x+.231*cos(a),deck+2.012+.231*sin(a),-5.533)
}

/** The hand locks to a rotating crank. Its pin and the barrier share their
 * bearing. A short amount of free travel precedes the turn of the barrier. */
export class Threshold extends Group{
  private readonly porcelain=new SiroMask()
  private readonly board=new InstancedMesh(new BoxGeometry(1,1,1),light,112)
  private readonly tubes=new InstancedMesh(new CylinderGeometry(1,1,1,15),light,96)
  private readonly m=new Matrix4()
  private readonly q=new Quaternion()
  private readonly hue=new Color()
  private readonly size=new Vector3()
  constructor(){
    super()
    this.add(this.board,this.tubes,this.porcelain)
    this.porcelain.visible=false
    for(const mesh of [this.board,this.tubes]){
      mesh.frustumCulled=false
      mesh.setColorAt(0,this.hue.setRGB(0,0,0))
      mesh.instanceColor!.setUsage(DynamicDrawUsage)
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      mesh.count=0
    }
  }
  private box(x:number,y:number,z:number,w:number,h:number,l:number,c:number,turn=0){
    this.board.setMatrixAt(this.board.count,this.m.compose(v(x,y,z),this.q.setFromAxisAngle(Y,turn),this.size.set(w,h,l)))
    this.board.setColorAt(this.board.count++,this.hue.setRGB(c,c,c))
  }
  private rod(a:Vector3,b:Vector3,r:number,c:number) {
    this.q.setFromUnitVectors(Y,b.clone().sub(a).normalize())
    this.size.set(r,a.distanceTo(b),r)
    this.tubes.setMatrixAt(this.tubes.count,this.m.compose(a.clone().lerp(b,.5),this.q,this.size))
    this.tubes.setColorAt(this.tubes.count++,this.hue.setRGB(c,c,c))
  }
  private bearing(x:number,y:number,z:number,length:number,r:number,c:number) {
    this.rod(v(x,y,z),v(x,y,z+length),r,c)
  }
  private gate(c:Shot,deck:number){
    const t=c.t,x=shaft.x,z=shaft.z-.33,y=deck+2.012
    const handle=spindle(t,deck)
    this.box(x,deck+.061,z,.514,.122,.52,iron)
    this.box(x,deck+1.061,z,.319,1.98,.33,black)
    this.box(x,deck+1.061,z+.158,.247,1.933,.034,iron)
    this.box(x,y,z,.471,.526,.42,.18)
    this.box(x,y+.282,z,.501,.051,.451,edge)
    for(const d of [-1,1]) {
      this.box(x+.162*d,deck+.967,z+.163,.013,1.837,.012,edge)
      for(const s of [-1,1])this.bearing(x+.192*d,y+.214*s,z+.206,.024,.022,edge)
    }
    this.bearing(x,y,z+.21,.06,.163,iron)
    this.bearing(x,y,z+.27,.064,.109,black)
    this.bearing(x,y,z+.29,.063,.072,edge)
    this.rod(v(x,y,z+.32),v(handle.x,handle.y,z+.32),.036,.61)
    this.bearing(handle.x,handle.y,handle.z-.126,.255,gripRadius,black)
    this.bearing(handle.x,handle.y,handle.z-.151,.041,.045,edge)
    this.bearing(handle.x,handle.y,handle.z+.123,.023,.038,edge)
    const open=c.latch*1.52,bar=3.33
    const point=(u:number,h:number)=>v(x+u*cos(open),deck+h,z-u*sin(open))
    for(const h of [.716,1.511]){
      this.rod(point(0,h),point(bar,h),.045,.54)
      for(let j=1;j<=7;j+=2)this.rod(point(bar*j/8,h),point(bar*(j+1)/8,h),.046,black)
    }
    this.rod(point(bar,.711),point(bar,1.521),.047,iron)
    for(let i=1;i<=9;i++)this.rod(point(i*.328,.716),point(i*.328,1.511),.012,.21)
    for(const h of [.716,1.511])this.rod(point(0,h-.136),point(0,h+.136),.224,iron)
  }
  private grate(deck:number){
    const x=fenceX,z=guideZ
    for(const dir of [-1,1]){
      const zz=z+dir*1.95
      this.box(x,deck+.092,zz,.396,.184,.441,iron)
      this.box(x,deck+1.64,zz,.122,3.151,.159,.246)
      this.box(x+.063,deck+1.64,zz,.012,3.156,.116,edge)
      this.box(x,deck+3.183,zz,.188,.113,.215,.126)
      for(const h of [1.961,.841])this.bearing(x+.042,deck+h,zz,.103,.057,.69)
    }
    for(const h of [.49,1.105,1.82,2.49,3.12]){
      this.box(x-.034,deck+h,z,.071,.047,3.86,.39)
      this.box(x-.007,deck+h+.026,z,.032,.011,3.86,.78)
    }
    for(let j=-10;j<=10;j++)this.rod(v(x,deck+.47,z+j*.176),v(x,deck+3.125,z+j*.176),.013,j%3===0?.73:.35)
    this.rod(v(x+.049,deck+1.964,z-1.947),v(x+.049,deck+1.964,z+1.947),.043,.68)
  }
  private passage(t:number,deck:number,x:number,d:number,close:number){
    const z=doorZ
    for(const side of [-1,1]){
      this.box(x+side*1.036,deck+1.763,z,.135,3.526,.22,iron)
      this.box(x+side*.963,deck+1.763,z+.105,.015,3.521,.024,edge)
    }
    this.box(x,deck+3.58,z,2.31,.174,.256,.324)
    // A continuous return to the side wall keeps the inner post clear
    // of the restrained head, including when the lens moves laterally.
    this.box(x+1.14,deck+1.799,z-.471,.167,3.568,1.121,.116)
    this.box(x+1.093,deck+3.684,z-.471,.332,.144,1.234,.535)
    this.box(x+.926,deck+3.516,z-.971,1.067,.184,.236,iron)
    this.box(x+.361,deck+3.514,z-.526,.107,.177,1.007,.215)
    this.box(x,deck+3.47,z,1.88,.07,.092,1.56)
    this.box(x,deck+.04,z,2.196,.08,.28,.192)
    // The jamb actually masks the performer. A leaf closes across the empty half.
    const bx=x+d*(.54-.53*close)
    this.box(bx,deck+1.747,z-.074,.971,3.48,.167,black)
    this.box(bx,deck+1.74,z+.03,.922,3.43,.045,.202)
    this.box(bx,deck+2.38,z+.057,.594,.658,.014,.017)
    this.box(bx,deck+2.38,z+.07,.531,.57,.009,.38)
    for(let i=-1;i<=1;i++)this.box(bx+.129*i,deck+2.38,z+.08,.013,.59,.017,.106)
    this.box(bx-d*.387,deck+1.629,z+.115,.048,.282,.076,.683)
    this.box(bx,deck+.341,z+.077,.906,.43,.015,iron)
  }
  /** Reversible ward entrance. Crossbeams extend into the roof rather than
   * leaving a door outline suspended against the white exit. */
  private exit(deck:number,reverse:boolean,t:number){
    const z=reverse?3.29:-14.261
    const front=reverse?-1:1
    const gap=reverse?1.304:2.514+.804*ramp(t,14.54,17.93)
    const h=reverse?4.07:4.63
    this.box(0,deck+h+.118,z,7.77,.242,.307,.187)
    this.box(0,deck+h-.037,z,7.64,.073,.237,edge)
    this.box(0,deck+h+.285,z,6.69,.097,.238,.443)
    if(reverse){
      this.box(0,deck+h+1.24,z,7.134,.109,.173,.329)
      this.box(0,deck+h+2.06,z,7.134,.084,.173,.195)
    }
    this.box(0,deck+h+2.944,z,7.214,.22,.223,.171)
    this.box(0,deck+h+3.143,z,7.762,.182,.194,.317)
    for(let j=0;j<(reverse?2:1);j++) {
      const by=deck+h+.638+j*.344
      this.box(0,by,z,7.023,.053,.146,.352)
    }
    for(const d of [-1,1]){
      const cheek=3.539*d
      this.box(cheek,deck+h*.5,z,.201,h,.397,.247)
      this.box(cheek,deck+h*.5,z+front*.211,.126,h,.042,.136)
      this.box(cheek,deck+.098,z,.366,.196,.591,iron)
      this.box(cheek,deck+h+1.563,z,.16,3.131,.24,.315)
      this.box(cheek,deck+h+5.293,z,.24,4.32,.341,.15)
      this.box(cheek,deck+h+3.643,z,.528,.61,.48,.316)
      if(reverse)for(let j=0;j<4;j++){
        this.box(d*(.533+j*.808),deck+h+1.534,z,.048,2.964,.074,iron)
      }
      const center=d*(gap+3.46)*.5,w=3.46-gap
      this.box(center,deck+h*.5,z,w,h,.181,.144)
      this.box(center,deck+h*.5,z+.093*front,w-.089,h-.117,.047,iron)
      this.box(d*gap,deck+h*.5,z,.029,h,.253,edge)
      this.box(center,deck+.389,z+.137*front,w-.086,.547,.042,.414)
      for(let j=0;j<6;j++){
        this.box(center,deck+.167+j*.082,z+.167*front,Math.max(.018,w-.152),.024,.021,black)
      }
      if(reverse){
        this.box(center,deck+2.748,z-.137,1.81,1.518,.103,black)
        this.box(center,deck+2.748,z-.199,1.652,1.392,.021,.874)
        for(let i=0;i<8;i++)this.box(center,deck+2.164+i*.166,z-.224,1.688,.044,.032,.105)
        this.box(d*(gap+.198),deck+1.751,z-.198,.054,.369,.174,.727)
      }
      this.box(cheek*.88,deck+h-.072,z+front*.195,.469,.246,.21,.115)
      this.box(cheek*.88,deck+h-.081,z+front*.308,.344,.147,.024,.88)
    }
  }
  draw(c:Shot,deck:number){
    this.visible=!c.lost||c.reverse
    if(!this.visible)return
    this.board.count=this.tubes.count=0
    this.porcelain.visible=false
    const t=c.t
    if(c.live){
      // Low light until the recognition beat has passed. Avoid hard cuts in an
      // otherwise still shot by staging the rising latch behind the rail.
      const rise=ramp(t,3.69,5.08)
      this.gate(c,deck-2.44*(1-rise))
      this.exit(deck,false,t)
    }else if(c.reverse){
      this.exit(deck,true,t)
    }else{
      this.grate(deck)
      if(c.siroMask)this.porcelain.drop(t,deck,fenceX+.049,guideZ)
      this.passage(t,deck,2.808,1,span(t,9.24,10.43,14.4,17.4))
    }
    for(const mesh of [this.board,this.tubes]){
      mesh.instanceMatrix.needsUpdate=true
      mesh.instanceColor!.needsUpdate=true
    }
  }
}
