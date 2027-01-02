import {tapeBounds,tapeLevel} from './giadaTape'
import {bladeContact} from './claudiaCable'
import {well as wellBounds,wellLevel} from './valerioWell'
import {
  Color, DynamicDrawUsage, InstancedMesh, Matrix4, Quaternion,
  ShaderMaterial, SphereGeometry, Vector3, type Vector4
} from 'three'
import {wardOf,ordinal} from '../campaign'
import {rhythm} from './castPulse'
import {hitAdaGlass} from './adaGlass'
import {Diffusion,drift,floodedLevel} from './submerged'
import {Flow} from './flow'
import {part,signature} from './castScore'
import type {Player} from './castMotion'

const {sin,cos,min,max,sqrt}=Math
const fall=9.81
const up=new Vector3(0,1,0)
const bursts=14, count=18
const clamp=(x:number)=>max(0,min(1,x))
const unit=(i:number)=>{const a=sin(i*137.174+9.32)*7314.372;return a-Math.floor(a)}
const drops=Array.from({length:bursts*count},(_,i)=>[unit(i),unit(i+316),unit(i+22),unit(i+63),unit(i+108)])

export function injury(id:string){
  const kind=part(id)[6],direction=signature(id,2)>.5?1:-1
  const neck=kind==='hang'||kind==='snap'||['V007','V026','V044','V066','V087','V100'].includes(id)
  const breath=!neck&&['choke','drown','freeze','wind','echo','burn'].includes(kind)
  const crush=kind==='slam'||kind==='flatten'||kind==='drop'||kind==='bite'
  const joint=neck?'cervical':breath?'head':'ribcage'
  const y=neck?1.515:breath?1.607:crush?1.375:1.324
  const x=breath?.012*direction:neck?.042*direction:crush?.082*direction:.057
  const z=neck?.056:breath?.118:.157
  const pressure=neck?1.13:crush?1:breath?.61:.82
  const spread=kind==='drown'?.27:crush?.71:.43
  const fan=(crush?1.63:breath?.73:neck?1.18:.93)*(.88+.26*signature(id,37))
  const bias=(signature(id,38)-.5)*.49
  return {apron:wardOf(ordinal(id))===0,x,y,z,joint,pressure,direction,spread,breath,neck,fan,bias,beat:rhythm(id)}
}

/** World space from the instant each pulse detaches. The point on the skin
 * follows the articulated joint, the detached blood no longer follows it.
 * A single instanced draw handles filaments, ballistic beads and wet spots. */
export class Trauma extends InstancedMesh<SphereGeometry,ShaderMaterial>{
  readonly flow=new Flow()
  readonly plume=new Diffusion(bursts*5)
  private actorId=''
  private clock=-1
  private active=0
  private spec=injury('V001')
  private roots=this.spec.beat.times.map(()=>new Vector3())
  private readonly bearings=this.spec.beat.times.map(()=>new Vector3())
  private readonly basis=new Vector3()
  private readonly previousBasis=new Vector3()
  private point=new Vector3()
  private previous=new Vector3()
  private pos=new Vector3()
  private axis=new Vector3()
  private q=new Quaternion()
  private size=new Vector3()
  private transform=new Matrix4()
  private tint=new Color()
  constructor(){
    super(new SphereGeometry(1,14,10),new ShaderMaterial({
      vertexShader:`
        varying vec3 normalV,eye,ink;
        varying float deposit;
        void main(){
          mat3 m=mat3(instanceMatrix);
          vec3 scales2=max(vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])),vec3(1.e-14));
          float ratio=scales2.y/scales2.x;
          // Carry the normal through the taper as well as the anisotropic
          // scale. Specular highlights should curl around the leading end.
          float tension=smoothstep(1.7,7.,ratio);
          float taper=1.+tension*(.47*position.y-.26);
          vec3 bead=position;
          bead.xz*=taper;
          vec3 n=normal;
          n.xz/=taper;
          n.y-=.47*tension*dot(n.xz,position.xz);
          normalV=normalize(m*(n/scales2));
          // The compressed footprints open unevenly along the grout.
          deposit=1.-smoothstep(.07,.55,ratio);
          if(deposit>0.){
            vec2 tile=instanceMatrix[3].xz;
            float vein=sin(dot(tile,vec2(57.,39.))+bead.z*6.7+bead.x*3.1);
            bead.xz*=1.+deposit*(.17*vein+.073*sin(83.*tile.y+9.*bead.x));
            normalV=mix(normalV,vec3(.23*bead.x,1.,.23*bead.z),deposit*.94);
          }
          vec4 p=modelMatrix*instanceMatrix*vec4(bead,1.);
          eye=cameraPosition-p.xyz;
          ink=instanceColor;
          gl_Position=projectionMatrix*viewMatrix*p;
        }`,
      fragmentShader:`
        varying vec3 normalV,eye,ink;
        varying float deposit;
        void main(){
          vec3 n=normalize(normalV),v=normalize(eye);
          vec3 l=normalize(vec3(.48,.72,.44));
          float gloss=pow(max(0.,dot(n,normalize(v+l))),32.);
          float rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
          float strip=smoothstep(.86,.99,abs(dot(reflect(-v,n),vec3(.26,.65,.71))));
          gl_FragColor=vec4(vec3(.12*strip*deposit)+ink*(.39+.65*max(0.,dot(n,l)))+vec3(.236*gloss+.021*rim),1.);
        }`
    }),bursts*count)
    this.add(this.flow,this.plume)
    this.name='Impatto_ematico'
    // One representative bead for the hidden warm pass. Never draw
    // the full uninitialised pool over the camera at the origin.
    this.count=1
    this.setMatrixAt(0,new Matrix4().makeTranslation(0,0,-18))
    this.setColorAt(0,this.tint)
    this.instanceMatrix.setUsage(DynamicDrawUsage)
    this.instanceColor!.setUsage(DynamicDrawUsage)
    this.frustumCulled=false
    this.visible=false
  }
  override dispose(){
    this.flow.dispose()
    this.plume.dispose()
    this.geometry.dispose()
    this.material.dispose()
    super.dispose()
  }
  reset(){
    this.flow.clearHistory()
    this.plume.clearWater()
    this.visible=false
    this.clock=-1
    this.active=0
  }
  draw(actor:Player,id:string,age:number,deck:number,reduced:boolean,site:Vector4,width=1){
    if(id!==this.actorId||age<this.clock){
      this.reset()
      this.actorId=id
      this.spec=injury(id)
    }
    const {apron,x,y,z,joint,pressure,direction,spread,breath,neck,fan,bias,beat}=this.spec
    const times=beat.times
    site.set(x,y,z,pressure)
    if(age<0||reduced){this.reset();return}
    const origin=actor.joints[joint]
    this.point.set(x,y-(neck?1.466:breath?1.559:1.14),z-(neck?-.006:breath?.019:0))
      .applyQuaternion(origin.q).add(origin.p).multiply(actor.frame.scale)
      .applyQuaternion(actor.frame.quaternion).add(actor.frame.position)
    // A twist of the ribcage changes the next pulse only. The flight
    // of each ejected group is independent of later skeletal motion.
    this.basis.set(0,0,1).applyQuaternion(origin.q)
    const yaw=actor.frame.rotation.y+Math.atan2(this.basis.x,Math.max(.16,this.basis.z))*.72
    const pitch=bias+this.basis.y*(breath?1.57:1.04)
    this.basis.set(sin(yaw),pitch,cos(yaw))
    const shredder=id==='V011'
    while(this.active<times.length&&times[this.active]<=age){
      const k=this.active++
      const f=this.clock<0||age===this.clock?1:clamp((times[k]-this.clock)/(age-this.clock))
      if(shredder){
        bladeContact(this.roots[k],times[k],deck)
        this.bearings[k].set(.29*cos(k*2),1.42+.18*sin(k*3.1),-1)
      }else{
        this.roots[k].lerpVectors(this.previous,this.point,f)
        this.bearings[k].lerpVectors(this.previousBasis,this.basis,f)
      }
    }
    this.clock=age
    this.previous.copy(this.point)
    this.previousBasis.copy(this.basis)
    this.visible=true
    let at=0
    const side=shredder?0:direction*(breath?.57:neck?.81:.91)*(.96+.38*bias)
    const well=id==='V010',tape=id==='V013',submerged=id==='V005'||well||tape
    const level=tape?deck+tapeLevel(age)-.081:well?deck+wellLevel(age)-.081:submerged?deck*(3.57/3.584)+floodedLevel(age)-.081:0
    if(submerged)this.plume.clearWater()
    if(shredder){
      bladeContact(this.point,age,deck)
      this.flow.draw(age,this.point,Math.PI,0,pressure,false,deck,1.42,fan,beat)
    }else this.flow.draw(age,this.point,yaw,side,pressure,breath,deck,pitch,fan,beat,submerged)
    for(let k=0;k<this.active;k++){
      const dt=age-times[k],p=this.roots[k]
      const bearing=this.bearings[k]
      const azimuth=Math.atan2(bearing.x,bearing.z)
      const power=pressure*beat.power[k]
      const sweep=k<8?beat.reach*(k/7)**2:k<11?beat.reach:-.23*beat.reach
      for(let j=0;j<count;j++){
        const [a,b,c,e,h]=drops[k*count+j]
        // A heavy fraction falls under the injury. The faster, finer
        // droplets leave a directional fan beyond the body.
        const heavy=j>=15
        const speed=heavy?.23+.36*power*a:(1.34+2.35*a)*power
        const theta=azimuth+side*(1+sweep)+(b-.5)*spread*(j<7?.38:2.9)+.16*sin(1.7*k)
        const vx=sin(theta)*speed,vz=cos(theta)*speed
        const vy=heavy?-.84-.69*power:power*((breath?-.51:neck?.67:.35)+bearing.y+(k<11?beat.lift:-.39)+(c-.5)*(j<7?.93:3.64)*fan)
        let land=(vy+sqrt(vy*vy+2*fall*max(0,p.y-deck)))/fall
        let floor=deck
        if(apron){
          const raised=deck*(3.57/3.584)
          const t=(vy+sqrt(vy*vy+2*fall*max(0,p.y-raised)))/fall
          const at=p.x+(submerged?drift(t):t)*vx
          if(at>-3.34*width&&at<-2.15*width){
            floor=raised
            land=t
          }
        }
        const t=min(dt,land)
        const r=beat.width*(heavy?.006+.008*e*e:(.0016+.0088*e*e)*(j<7?1.02:.68))*(k<11?1:.74)
        // The narrow opening at the lips throws longer, finer drops.
        // Leave the accumulated volume on the floor and glass intact.
        const airborne=r*(breath?(heavy?.44+.18*a:.53+.19*b):1)
        const travel=submerged?drift(t):t
        this.pos.set(p.x+travel*vx,p.y+t*(vy-.5*fall*t),p.z+travel*vz)
        const fade=1-clamp((age-1.42-h*.36)*1.6)
        if(fade<.003)continue
        if(submerged&&j<5){
          this.plume.shed(level,dt,this.pos.x,p.y+travel*vy,this.pos.z,deck,e*6.28,h,fade,tape?tapeBounds:well?wellBounds:undefined)
        }
        const onGlass=id==='V029'&&hitAdaGlass(actor,deck,p,vx,vy,vz,fall,dt,land,r*fade,this.pos,this.q,this.size)
        if(!onGlass&&dt>=land){
          const spread=heavy?1-Math.exp(-4.3*(dt-land)):clamp((dt-land)*12)
          const stain=r*(1+spread*(heavy?4.7+2.2*a:1.5+a*3.3))*fade
          this.pos.y=floor+.0025+h*.0016
          this.size.set(stain,.0024,stain*(1+(heavy?.44:.97)*b))
          this.q.setFromAxisAngle(up,theta)
        }else if(!onGlass){
          const drag=submerged?Math.exp(-6.3*t):1
          // The finest drops round off first. At contact compress the
          // leading end against the floor before it spreads into a stain.
          const stretch=1+min(t*55,1)*(j<7?4.7:1.65)*max(0,1-1.9*t)*power*drag*(.28+.85*e)*(breath?1.62:1)
          this.axis.set(vx*drag,vy-fall*t,vz*drag).normalize()
          this.q.setFromUnitVectors(up,this.axis)
          const beadRadius=airborne*fade,dy=this.axis.y
          const lateral=1.21*beadRadius*sqrt(max(0,1-dy*dy))
          const reach=Math.hypot(stretch*beadRadius*dy,lateral)
          const room=max(0,this.pos.y-floor)
          const squeeze=clamp(room/Math.max(.000001,reach))
          this.size.set(beadRadius,max(.0001,squeeze*beadRadius*stretch),beadRadius)
          this.pos.y=max(this.pos.y,floor+Math.hypot(this.size.y*dy,lateral)+.0001)
        }
        this.setMatrixAt(at,this.transform.compose(this.pos,this.q,this.size))
        this.setColorAt(at++,this.tint.setRGB((dt<land&&!onGlass?.097:.052)+.238*h/(1+dt*6),.0014,.0033))
      }
    }
    if(submerged)this.plume.flush()
    this.count=at
    this.instanceMatrix.needsUpdate=this.instanceColor!.needsUpdate=true
  }
}
