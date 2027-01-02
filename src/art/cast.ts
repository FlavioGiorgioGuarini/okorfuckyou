import {sceneAsset} from '../asset'
import {
  Bone,Group,ShaderMaterial,Skeleton,SkinnedMesh,Vector3,type PerspectiveCamera,type Texture
} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {reactionTiming} from '../reactions'
import type {WorldState} from '../world'
import type {Shot} from './cinema'
import {gallery,places,type RailTravel} from './placePlan'
import {Player,ramp,span,wardrobe,type Pose} from './castMotion'
import {Threshold,fenceX,spindle} from './castSet'
import {robe,Footfalls,knuckles,tailorWard} from './castLight'
import {SumpLever,wardPose,filterGrip} from './castBay'
import {WardSupports} from './castSupport'
import {fitBeard,trimMoustache} from './castBeard'
import {tailored} from './castIdentity'

const {PI,sin,min,max,cos}=Math
const slots=Array.from({length:14},(_,i)=>i)

export function survivors(torn:readonly number[]){
  return slots.filter(id=>!torn.includes(id))
}

/** A straight path is parametrised by metres travelled, including the
 * deceleration around the empty place. Stance is a function of distance. */
function walk(id:number,t:number,x:number,deck:number,z:number,yaw:number,travel:number,opacity:number):Pose{
  const [height]=wardrobe[id]
  return {t,x:x+travel*sin(yaw),floor:deck,z:z+travel*cos(yaw),yaw,
    travel:travel/height,pace:1,look:0,dip:.096,opacity}
}

// Integral of a cubic velocity ramp. During the look back both shoes
// actually settle, even if the actor has a particularly short stride.
function stopped(t:number,origin:number,settle:number,depart:number,tempo:number,height:number){
  const duration=1.147
  function ease(t0:number){
    const u=(t-t0)/duration
    if(u<0)return 0
    return u>1?t-t0-duration*.5:duration*u*u*u*(1-.5*u)
  }
  return {distance:tempo*(t-origin-ease(settle-duration)+ease(depart)),
    stop:tempo*(settle-.5*duration-origin)/height}
}

export function custodian(t:number,deck:number):Pose{
  const contact=span(t,5.27,6.237,7.805,8.44)
  const force=span(t,5.99,7.27,7.68,8.71)
  const head=span(t,7.37,8.36,9.12,10.5)
  return {
    t,x:-2.801,floor:deck,z:-5.798,yaw:.134,pace:0,travel:0,
    opacity:span(t,4.31,5.11,12.41,13.97),look:.78+.22*contact-.57*head,
    dip:.174+.34*force-.31*head,shift:-.23+force,lean:.041+.118*force,
    hold:contact,brace:1,target:spindle(t,deck),focus:1
  }
}

/** First actor moves towards camera by the grille, second crosses a break
 * in the column, last walks behind the far door. No proxy for a dead ID. */
export function witness(id:number,index:number,count:number,t:number,deck:number,active:number):Pose{
  const seed=wardrobe[id][9]
  const focus=active===id?1:.27
  if(index===0){
    const alone=count===1
    const tempo=.895+.127*seed
    const pause=stopped(t,2.37,7.193,9.816,tempo,wardrobe[id][0])
    const distance=alone?pause.distance:tempo*(t-2.37)
    const p=walk(id,t,alone?-2.34:-2.456,deck,-9.244,0,distance,span(t,.73,2.38,15.92,16.98))
    const contact=span(p.z,-7.43,-6.8,-5.24,-4.32)
    const vacant=span(t,5.91,7.77,10.02,11.64)
    const finger=new Vector3(fenceX+.094,deck+1.964+.003*sin(t*1.84),p.z+.126)
    return {...p,stop:alone?pause.stop:undefined,target:finger,touch:contact,look:-.56*contact+(alone?1.41*vacant:0),
      dip:.157+.21*contact-.09*vacant,focus:alone?1:.684,shift:-.59*contact,lean:.033+.077*contact}
  }
  if(index===1){
    const tempo=.928-.128*seed
    const pause=stopped(t,2.45,6.813,9.336,tempo,wardrobe[id][0])
    const p=walk(id,t,2.13,deck,-10.387,.052,pause.distance,span(t,.4,1.96,16.71,18.14))
    const vacant=span(t,5.99,7.41,9.334,11.06)
    return {...p,stop:pause.stop,dip:.208*vacant+.038,look:-.09-1.11*vacant,shift:-.64*vacant,lean:.038*vacant,focus:.69}
  }
  if(index===2){
    const p=walk(id,t,1.741,deck,-13.952,1.57,.352*(t-3.17),span(t,.74,2.54,8.1,9.34))
    return {...p,look:-.448,dip:.176,focus:.66}
  }
  // Three independent streams of different lengths. In the full rescue the
  // next pair can only enter after the previous crossing has cleared.
  const i=index-3,slot=Math.floor(i/3),line=i%3
  const side=line===1?1:-1
  const lane=[-1.712,2.273,-2.839][line]
  const angle=[-.019,.004,-.009][line]
  const start=[3.03,7.54,6.41][line]+slot*4.28+seed*.53
  const metres=(t-start)*(.724+.117*seed)
  const p=walk(id,t,lane,deck,(line===1?-12.026:-12.753)-.34*seed,angle,metres,span(t,start-1.48,start+.34,start+5.612,start+7.553))
  return {...p,dip:.039+.211*seed,look:-side*(.138+.511*span(t,start+1.01,start+2,start+3,start+5)),
    focus}
}

export function processionPose(id:number,t:number,deck:number):Pose{
  const seed=wardrobe[id][9]
  // Lea clears the open barrier on the outside. Uneven spacing and lateral
  // exits avoid parallel rows and leave the far door readable behind them.
  const d=id%2===0?-1:1,j=Math.floor(id*.5)
  const metres=(t-17.11+seed*.31)*(.772+seed*.084)
  const lane=d*(j%2===0?2.88:1.851)
  const yaw=PI+d*(j%2===0?.021:.002)
  const z=(id===0?-7.153:id===1?-8.23:-9.342-.897*j-.252*seed)
  const p=walk(id,t,lane,deck,z,yaw,metres,span(t,15.57+seed,17.33+seed,23.94,24.8))
  const lastLook=span(t,17.64+seed,18.86+seed,19.86+seed,21.03+seed)
  return {...p,dip:.06+.164*seed,look:d*(.056+.94*lastLook*(id===0||id===1?.99:.16)),focus:.57+.37*lastLook}
}

export function runner(t:number,floor:number,viewZ:number):Pose{
  const wait=span(t,17.47,18.52,18.59,19.39)
  const push=span(t,18.58,19.53,19.56,20.33)
  const run=ramp(t,19.44,21.46)
  const metres=max(0,t-19.31)
  const distance=metres*metres*min(.343,max(.03,(2.511-viewZ-6.42)/22))
  const p=walk(14,t,.117,floor,2.511,PI,distance,1)
  return {...p,pace:ramp(t,19.35,20.13),dip:-.242+.166*push,shift:-wait+.88*push,
    lean:.132*push,look:.164*wait-.081*run,run,focus:.984}
}

export class Cast extends Group{
  readonly ready:Promise<void>
  readonly people:Player[]=[]
  private readonly set=new Threshold()
  private readonly steps=new Footfalls()
  private readonly lever=new SumpLever()
  private readonly supports=new WardSupports()
  private ward=false
  private fence=false
  private closed=false
  constructor(sourceScene?:Group){
    super()
    this.name='Oltre_la_soglia'
    this.visible=false
    this.add(this.set,this.steps,this.lever,this.supports)
    const asset=sourceScene?Promise.resolve({scene:sourceScene}):sceneAsset(new GLTFLoader(),import.meta.env.BASE_URL+'art/v9/cast.glb')
    this.ready=asset.then(({scene})=>{
      const source=scene.getObjectByName('Ward') as SkinnedMesh
      if(!source?.skeleton||source.morphTargetInfluences?.length!==5)throw new Error('Armatura dei superstiti incompleta')
      const mesh=(name:string)=>scene.getObjectByName(name) as SkinnedMesh
      if(!this.closed){
        fitBeard(source,mesh('Token8'))
        tailorWard(source)
      }
      if(!this.closed)for(const [id,part] of wardrobe.entries()){
        const tree=source.skeleton.bones[0].clone(true)
        const bones=source.skeleton.bones.map(b=>tree.getObjectByName(b.name) as Bone)
        const rig=new Skeleton(bones,source.skeleton.boneInverses)
        const material=robe(id)
        const attach=(original:SkinnedMesh)=>{
          knuckles(original)
          const item=new SkinnedMesh(original.geometry,material)
          item.name=original.name
          item.bind(rig,original.bindMatrix)
          return item
        }
        const outfit:SkinnedMesh[]=[]
        outfit.push(tailored(id,rig,material,source.bindMatrix))
        if(part[6]>=0&&id!==7&&id!==9)outfit.push(attach(mesh('Token'+part[6])))
        if(id===1||id===11){
          const beard=attach(mesh('Token8'))
          if(id===11)trimMoustache(beard)
          outfit.push(beard)
        }
        const actor=new Player(id,attach(source),outfit,tree)
        this.people.push(actor)
        this.add(actor.frame)
        actor.frame.visible=false
      }
      scene.traverse(n=>{
        const m=n as SkinnedMesh
        if(m.isSkinnedMesh){
          if(this.closed)m.geometry.dispose()
          m.skeleton.dispose()
        }
      })
      ;(source.material as ShaderMaterial).dispose()
    })
  }
  derma(map:Texture|undefined){
    if(!map)return
    for(const a of this.people){
      const u=(a.body.material as ShaderMaterial).uniforms
      u.derma.value=map
      u.mapped.value=1
    }
  }
  private play(id:number,p:Pose,reverse=false){
    const actor=this.people[id]
    if(p.opacity<=.001||p.z>-.69&&!reverse)return
    actor.frame.visible=true
    actor.pose(p)
    const u=(actor.body.material as ShaderMaterial).uniforms
    u.reveal.value=p.opacity
    u.focus.value=p.focus??0
    u.flip.value=reverse?-1:1
    u.deck.value=p.floor
    u.grille.value=Number(this.fence)
    if(this.ward){
      const [x,y,z]=places[id].lamp
      u.lamp.value.set(x+Math.sign(x)*gallery,y,z)
    }
    else u.lamp.value.set(-5.4,.56,-7.41)
    const seed=wardrobe[id][9]
    const lag=2*PI*(p.travel/wardrobe[id][7]+seed)-.58
    u.silhouette.value.z=p.pace*sin(lag)+.27*(p.shift??0)
    u.silhouette.value.w=p.pace*cos(lag)+.44*(p.flinch??0)
    const blink=(p.t+seed*3.192)%(3.34+seed*.91)
    const close=span(blink,.073,.136,.171,.296)
    const intake=actor.body.morphTargetInfluences![4]
    const drift=span((p.t+seed*3.71)%5.89,1.31,1.43,1.71,2.13)
    const listen=span((p.t+seed*3.71)%5.89,3.55,3.64,4.2,4.29)
    const dart=(drift-.72*listen)*(id%2?1:-1)
    u.expression.value.set(close,p.look+.37*dart+.042*sin(4*p.t+seed),p.dip,p.flinch??.11)
    u.effort.value.set(id===3?0:.14*intake,.12+.17*seed,.16*dart,0)
    if(!p.recline&&!p.aerial)this.steps.addSteps(actor,p.opacity,reverse,u.lamp.value)
  }
  draw(s:WorldState,c:Shot|undefined,camera:PerspectiveCamera,rail:RailTravel){
    const ward=!c&&(s.phase==='play'||s.phase==='result')
    this.ward=ward
    this.fence=!!c?.mixed
    this.visible=this.people.length===15&&(ward||!!c&&(!c.lost||c.reverse))
    this.lever.visible=this.visible&&ward&&s.stage===1
    this.supports.visible=false
    if(!this.visible)return
    const deck=-3.584*rail.vertical
    this.steps.count=0
    for(const a of this.people)a.frame.visible=false
    if(ward){
      this.set.visible=false
      if(this.lever.visible)this.lever.position.copy(filterGrip(s))
      const pose=wardPose(s,deck)
      this.play(s.stage,pose)
      const r=s.reaction
      if(s.phase==='result'&&r&&this.people[s.stage].frame.visible){
        const {uniforms:u}=this.people[s.stage].body.material as ShaderMaterial
        const age=r.seconds,rate=wardrobe[s.stage][9]
        const local=age-reactionTiming(s.stage,r.dead)
        const still=span(local,.21,.49,.79,1.21)
        const recoil=span(local,-.012,.11,.29,.74)
        const eased=s.reduced?.29:1
        const gasp=(.42+.45*rate)*recoil+(.12+.37*rate)*still
        const drop=r.dead?span(local,.19,.56,1.8,2.6):0
        const exhale=r.dead?0:span(local,.33,.62,.81,1.16)
        u.effort.value.set(s.stage===3?0:
          eased*(r.dead?gasp+.24*r.breath:.42*gasp+.23*exhale)+.067*r.breath,
          (.27*recoil+(.42+.68*rate)*exhale+.76*drop)*eased,
          (.78*recoil+.68*still-.57*drop-.48*exhale)*eased,
          r.dead?-.26*drop:.39*exhale)
        const eye=u.expression.value
        eye.y+=(s.stage%2?-1:1)*(.51*recoil-.41*still)*eased
        eye.z+=eased*(r.dead?.86*drop:-.33*still)
      }
      this.supports.draw(s,pose,this.people[s.stage],deck)
      return
    }
    if(!c)return
    const t=c.t
    this.set.draw(c,deck)
    if(c.reverse)this.play(14,runner(t,-3.72*rail.vertical,camera.position.z),true)
    else if(c.live){
      if(t<14)this.play(0,custodian(t,deck))
      else if(t>15.5)for(const id of slots)this.play(id,processionPose(id,t,deck))
    }else{
      const alive=survivors(s.torn)
      alive.forEach((id,index)=>this.play(id,witness(id,index,alive.length,t,deck,c.active)))
    }
  }
  release(){
    this.closed=true
    for(const actor of this.people){
      actor.body.skeleton.dispose()
      actor.outfit[0].geometry.dispose()
    }
  }
}
