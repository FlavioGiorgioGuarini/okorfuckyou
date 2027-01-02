import {
  BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, DynamicDrawUsage,
  Mesh, MeshStandardMaterial, Sphere, Vector3
} from 'three'
import {reactionTiming} from '../reactions'
import type {WorldState} from '../world'
import {ramp,type Player} from './castMotion'

const {PI,sin,cos}=Math
const port=new Vector3(-.328,1.879,-2.259)
const dial=new Vector3(-.46,2.008,-2.251)
const forward=new Vector3(0,0,1)
const upright=new Vector3(0,1,0)

/** Chassis, outlet and dial in the trolley frame, merged into its static draw. */
export function ventilator(append:(g:BufferGeometry,tone:number)=>void){
  const block=(x:number,y:number,z:number,w:number,h:number,l:number,c:number,b=0)=>{
    const g=new BoxGeometry(w,h,l,b?3:1,b?3:1,b?3:1)
    if(b){
      const a=g.attributes.position,p=new Vector3(),q=new Vector3()
      const extent=new Vector3(w*.5-b,h*.5-b,l*.5-b)
      for(let i=0;i<a.count;i++){
        p.fromBufferAttribute(a,i)
        q.copy(p).clamp(extent.clone().negate(),extent)
        p.sub(q).setLength(b).add(q)
        a.setXYZ(i,p.x,p.y,p.z)
      }
      g.computeVertexNormals()
    }
    append(g.translate(x,y,z),c)
  }
  const boss=(x:number,y:number,z:number,r:number,h:number,c:number,n=16)=>
    append(new CylinderGeometry(r,r,h,n).rotateX(PI/2).translate(x,y,z),c)
  // Two clamped rails carry the case. The deep grille is open between fins.
  block(-.404,1.74,-2.434,.32,.045,.316,.084,.012)
  block(-.404,1.927,-2.442,.293,.337,.269,.184,.023)
  block(-.404,1.93,-2.315,.286,.315,.041,.039,.013)
  block(-.404,1.93,-2.299,.272,.3,.031,.286,.009)
  block(-.404,1.812,-2.285,.254,.042,.011,.036)
  for(const x of [-.54,-.27]){
    block(x,1.793,-2.439,.02,.055,.254,.056,.006)
    block(x,2.062,-2.439,.021,.051,.23,.063,.006)
  }
  for(const x of [-.497,-.311]){
    block(x,2.12,-2.45,.025,.089,.057,.086,.009)
    block(x,2.092,-2.45,.046,.017,.07,.316)
  }
  block(-.404,2.162,-2.45,.21,.03,.046,.049,.009)
  // Side ventilation and a recessed slatted intake alongside the manometer.
  block(-.258,1.929,-2.441,.007,.155,.187,.013)
  for(let i=0;i<8;i++)block(-.25,1.858+i*.02,-2.441,.018,.009,.19,.181)
  block(-.333,2.004,-2.282,.092,.116,.007,.007)
  for(let i=0;i<6;i++)block(-.333,1.954+.02*i,-2.273,.094,.009,.019,.157)
  for(let i=0;i<8;i++)block(-.489+i*.024,2.096,-2.367,.011,.003,.055,.023)
  for(const x of [-.524,-.284])for(const y of [2.068,1.83])boss(x,y,-2.283,.005,.006,.071,7)

  const {x,y,z}=dial
  boss(x,y,z-.028,.062,.032,.014,28)
  boss(x,y,z-.014,.058,.015,.479,28)
  boss(x,y,z-.008,.052,.009,.029,28)
  boss(x,y,z-.004,.048,.005,.781,28)
  for(let i=-6;i<=6;i++){
    const t=i*.36
    append(new BoxGeometry(i%2?.002:.004,i%2?.007:.012,.003)
      .rotateZ(-t).translate(x+.039*sin(t),y+.039*cos(t),z-.001),.012)
  }
  boss(x,y,z+.004,.007,.013,.024,12)
  for(const x of [-.492,-.42]){
    boss(x,1.876,-2.281,.031,.013,.059)
    boss(x,1.876,-2.266,.025,.031,.416)
    boss(x,1.876,-2.25,.019,.01,.129)
    block(x,1.884,-2.244,.004,.015,.004,.733)
  }
  for(let i=0;i<10;i++)boss(-.509+i*.023,1.812,-2.277,.004,.006,i===0?.81:.115,7)
  const a=port
  boss(a.x,a.y,a.z-.02,.046,.039,.055)
  boss(a.x,a.y,a.z-.002,.036,.025,.422,8)
  boss(a.x,a.y,a.z+.008,.03,.022,.021)
  boss(a.x,a.y,a.z+.014,.025,.024,.274)
}

const ribs=26,around=12
const radial=Array.from({length:around},(_,j)=>[cos(2*PI*j/around),sin(2*PI*j/around)])
// Axial offset, radius and reflectance, in order from device to patient.
const outlet=[
  [.014,.021,.174],[.027,.023,.174],[.029,.026,.441],[.036,.026,.418],
  [.038,.022,.086],[.053,.022,.113],[.056,.018,.153],
]
const ferrule=[
  [.071,.018,.173],[.066,.022,.39],[.059,.022,.341],[.056,.019,.069],
  [.042,.019,.086],[.04,.021,.424],[.034,.021,.267],[.031,.016,.119],
  [.019,.014,.132],[.015,.026,.081],[.01,.028,.132],[.005,.027,.093],
  [.003,.015,.032],[-.006,.013,.041],
]
const stations=outlet.length+3*ribs-1+ferrule.length
const tubeCount=stations*around
const jawAt=[.267,.588]
const boxes=15
const cube=new BoxGeometry(1,1,1)
const cubePoints=cube.attributes.position,cubeFaces=cube.index!.array
cube.dispose()

/** One indexed skin. The flexible portion shares rings with both couplings.
 * Every pose comes from the current skull and verdict, including after seek. */
export class Ventilation extends Mesh<BufferGeometry,MeshStandardMaterial>{
  private readonly coords:BufferAttribute
  private readonly tint:BufferAttribute
  private readonly end=new Vector3()
  private readonly axis=new Vector3()
  private readonly a=new Vector3()
  private readonly b=new Vector3()
  private readonly c=new Vector3()
  private readonly d=new Vector3()
  private readonly center=new Vector3()
  private readonly tangent=new Vector3()
  private readonly x=new Vector3()
  private readonly y=new Vector3()
  private readonly direction=new Vector3()
  private readonly cross=new Vector3()
  private readonly clampPose=jawAt.map(()=>({p:new Vector3(),x:new Vector3(),y:new Vector3(),z:new Vector3()}))
  private cursor=0

  constructor(){
    const g=new BufferGeometry()
    super(g,new MeshStandardMaterial({vertexColors:true,metalness:.15,roughness:.43}))
    this.name='Circuito_Ivo'
    const size=tubeCount+boxes*cubePoints.count
    const field=()=>new BufferAttribute(new Float32Array(size*3),3).setUsage(DynamicDrawUsage)
    this.coords=field()
    this.tint=field()
    g.setAttribute('position',this.coords)
    g.setAttribute('color',this.tint)
    g.setAttribute('normal',field())
    const triangles:number[]=[]
    for(let i=0;i<stations-1;i++)for(let j=0;j<around;j++){
      const u=i*around+j,v=i*around+(j+1)%around
      triangles.push(u,v,v+around,u,v+around,u+around)
    }
    const last=tubeCount-around
    for(let j=1;j<around-1;j++)triangles.push(0,j+1,j,last,last+j,last+j+1)
    for(let i=0;i<boxes;i++){
      const base=tubeCount+i*cubePoints.count
      for(const j of cubeFaces)triangles.push(base+j)
    }
    g.setIndex(triangles)
    g.boundingSphere=new Sphere(new Vector3(-.2,2.07,-2.081),.69)
  }

  private ring(radius:number,shade:number,flat=0,flood=0){
    for(const [u,v] of radial){
      const a=u*radius*(1+.21*flat),b=v*radius*(1-.82*flat)
      const {x,y,center:p}=this
      this.coords.setXYZ(this.cursor,p.x+x.x*a+y.x*b,p.y+x.y*a+y.y*b,p.z+x.z*a+y.z*b)
      const dark=shade*(1-flood*.983)
      this.tint.setXYZ(this.cursor++,dark+flood*(.249+.26*shade),dark,dark)
    }
  }

  private plate(p:Vector3,x:Vector3,y:Vector3,z:Vector3,w:number,h:number,l:number,tone:number){
    for(let i=0;i<cubePoints.count;i++){
      const a=w*cubePoints.getX(i),b=h*cubePoints.getY(i),c=l*cubePoints.getZ(i)
      this.coords.setXYZ(this.cursor,p.x+x.x*a+y.x*b+z.x*c,p.y+x.y*a+y.y*b+z.y*c,p.z+x.z*a+y.z*b+z.z*c)
      this.tint.setXYZ(this.cursor++,tone,tone,tone)
    }
  }

  draw(actor:Player,s:WorldState,base:Vector3,flinch:number){
    this.visible=true
    this.position.copy(base)
    this.cursor=0
    const head=actor.joints.head
    const {x,y,a,b,c,d,center:p,tangent:t}=this
    const dead=s.phase==='result'&&s.torn.includes(s.stage)
    const age=s.phase==='result'?(s.shotAge??s.progress*3.5)-reactionTiming(s.stage,dead):-5
    const breath=(1-ramp(age,.1,.79)*Number(dead))*(.48+.38*sin(2.94*s.time)+.14*sin(6.11*s.time))
    // The local origin of the head is (0,1.559,.019). Keep a short internal
    // stem behind the oral slit. Its flange stays outside the vermilion.
    this.end.set(0,.0372-.00014*flinch,.094).applyQuaternion(head.q).add(head.p)
      .multiply(actor.frame.scale).applyQuaternion(actor.frame.quaternion).add(actor.frame.position).sub(base)
    this.axis.copy(forward).applyQuaternion(head.q).multiply(actor.frame.scale).applyQuaternion(actor.frame.quaternion).normalize()
    x.set(1,0,0);y.copy(upright)
    for(const [z,r,k] of outlet){
      p.copy(port).addScaledVector(forward,z)
      this.ring(r,k)
    }
    a.copy(p)
    b.copy(a).addScaledVector(forward,.236)
    d.copy(this.end).addScaledVector(this.axis,ferrule[0][0])
    c.copy(d).addScaledVector(this.axis,.224)
    const bow=-.046+.009*breath
    for(let i=1;i<ribs*3;i++){
      const u=i/(ribs*3),v=1-u
      p.copy(a).multiplyScalar(v*v*v).addScaledVector(b,3*u*v*v)
        .addScaledVector(c,3*u*u*v).addScaledVector(d,u*u*u)
      t.copy(b).sub(a).multiplyScalar(v*v).addScaledVector(c,2*u*v)
        .addScaledVector(b,-2*u*v).addScaledVector(d,u*u).addScaledVector(c,-u*u)
      p.y+=16*bow*u*u*v*v
      t.y+=32*bow*u*v*(1-2*u)/3
      t.normalize()
      // Parallel transport keeps the corrugation and clamps from rolling.
      y.crossVectors(t,x).normalize()
      x.crossVectors(y,t).normalize()
      let squeeze=0
      for(let j=0;j<2;j++){
        const frame=this.clampPose[j],dist=Math.abs(u-jawAt[j])
        if(i===Math.round(jawAt[j]*ribs*3)){
          frame.p.copy(p);frame.x.copy(x);frame.y.copy(y);frame.z.copy(t)
        }
        const force=ramp(age,.047*j-.12,.047*j+.063)
        squeeze+=((1-force)*.21+Number(dead)*force)*(1-ramp(dist,.015,.061))
      }
      const fold=i%3===0
      const flood=dead?ramp(age-(1-u)*.74,-.08,.063):0
      this.ring((fold?.018:.0148)*(1+.03*breath),fold?.285:.106,squeeze,flood)
    }
    // A very short final reducer. Transition to the lip normal and the
    // elliptical mouthguard without resetting the transported seam.
    t.copy(this.axis).negate()
    y.crossVectors(t,x).normalize()
    x.crossVectors(y,t).normalize()
    // Let the round socket turn inside its collar, so the mouthguard's
    // major axis stays parallel to the lips during the recoil.
    const right=this.direction.set(1,0,0).applyQuaternion(head.q)
      .multiply(actor.frame.scale).applyQuaternion(actor.frame.quaternion)
    right.addScaledVector(t,-t.dot(right)).normalize()
    if(right.dot(x)<0)right.negate()
    this.cross.copy(x)
    for(const [z,r,k] of ferrule){
      x.lerpVectors(this.cross,right,ramp(.071-z,0,.04)).normalize()
      y.crossVectors(t,x).normalize()
      p.copy(this.end).addScaledVector(this.axis,z)
      this.ring(r,k,z<.031?.44:0,dead&&z<=.019?ramp(age,-.08,.063):0)
    }
    for(let j=0;j<2;j++){
      const f=this.clampPose[j],motion=ramp(age,.047*j-.12,.047*j+.063)
      const gap=.015+(dead?-.012:.009)*motion
      const {x,y,z}=f
      for(const sign of [-1,1]){
        p.copy(f.p).addScaledVector(y,sign*(gap+.004))
        this.plate(p,x,y,z,.056,.008,.019,.452)
        p.copy(f.p).addScaledVector(y,sign*((gap+.041)*.5))
        this.plate(p,x,y,z,.012,.042-gap,.011,.167)
        p.copy(f.p).addScaledVector(y,sign*.041).addScaledVector(x,-.004)
        this.plate(p,x,y,z,.06,.008,.018,.242)
      }
      p.copy(f.p).addScaledVector(x,-.031)
      this.plate(p,x,y,z,.009,.085,.018,.144)
    }
    const angle=-1.98+breath*2.85
    this.direction.set(sin(angle),cos(angle),0)
    this.cross.crossVectors(this.direction,forward)
    p.copy(dial).addScaledVector(this.direction,.017).addScaledVector(forward,.002)
    this.plate(p,this.cross,this.direction,forward,.004,.042,.003,.006)
    this.coords.needsUpdate=this.tint.needsUpdate=true
    this.geometry.computeVertexNormals()
  }
}
