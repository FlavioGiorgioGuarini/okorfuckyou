import {sceneAsset} from '../asset'
import {
  Bone,Group,Mesh,type Object3D,type MeshStandardMaterial,ShaderMaterial,Skeleton,SkinnedMesh,Vector3,Vector4,type PerspectiveCamera,type Texture
} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {people, CHOICES} from '../story'
import {roomAt} from './route'
import {part,serial,signature} from './castScore'
import {rhythm,contraction} from './castPulse'
import {lastWord,sockets,splash} from './portraitReflex'
import {Trauma} from './trauma'
import {VeraNeedle} from './vera'
import {Flood} from './flood'
import {OrganThread} from './organThread'
import {LiveWire} from './liveWire'
import {Keepsakes} from './castProps'
import {reactionTiming} from '../reactions'
import type {WorldState} from '../world'
import type {Shot} from './cinema'
import {gallery,places,type RailTravel} from './placePlan'
import {Player,ramp,span,wardrobe,measures,costume,type Pose} from './castMotion'
import {Threshold,fenceX,spindle,guideZ} from './castSet'
import {robe,portraits,Footfalls,knuckles,tailorWard} from './castLight'
import {fitFeatures} from './castFeatures'
import {SumpLever,wardPose,filterGrip} from './castBay'
import {WardSupports} from './castSupport'
import {fitBeard,trimMoustache} from './castBeard'
import {tailored,longCoat,role} from './castIdentity'

const {PI,sin,min,max,cos}=Math
const slots=Array.from({length:CHOICES},(_,i)=>i)

export function survivors(torn:readonly number[]){
  return slots.filter(id=>!torn.includes(id))
}

/** A straight path is parametrised by metres travelled, including the
 * deceleration around the empty place. Stance is a function of distance. */
function walk(id:number,t:number,x:number,deck:number,z:number,yaw:number,travel:number,opacity:number):Pose{
  const [height]=measures(id)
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
  const seed=measures(id)[9]
  const focus=active===id?1:.27
  if(index===0){
    const alone=count===1
    const tempo=.895+.127*seed
    const pause=stopped(t,2.37,7.193,9.816,tempo,measures(id)[0])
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
    const pause=stopped(t,2.45,6.813,9.336,tempo,measures(id)[0])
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
  const seed=measures(id)[9]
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
  const p=walk(CHOICES,t,.117,floor,2.511,PI,distance,1)
  return {...p,pace:ramp(t,19.35,20.13),dip:-.242+.166*push,shift:-wait+.88*push,
    lean:.132*push,look:.164*wait-.081*run,run,focus:.984}
}

export function returning(id:number,t:number,deck:number):Pose{
  const soul=id===14
  const shoulder=span(t,5.25,7.37,9.24,10.48)
  const open=ramp(t,8.12,10.97)
  const visible=soul?span(t,2.14,3.98,23.7,24):span(t,2.14,3.98,14.18,16.91)
  const z=guideZ+(soul?.37:-.64)
  const approach=.53*ramp(t,2.88,5.21)
  return {
    t,x:soul?fenceX-1.42+approach:fenceX-1.52+approach-.51*open,
    floor:deck,z,yaw:soul?1.13:1.04-.67*open,pace:0,travel:0,opacity:visible,
    look:soul?-.34+shoulder*.13:.14-.72*open,dip:soul?.21-.18*shoulder:.118+.27*open,
    lean:.071+.092*shoulder,shift:(soul?.18:-.26)*shoulder,
    gesture:soul?.49+.39*shoulder:.28+.69*shoulder,
    lateral:1,spare:.32+.18*open,extend:soul?.61*shoulder:.25*open,
    focus:1,breath:.81+.19*sin(2.36*t)
  }
}
export class Cast extends Group{
  readonly ready:Promise<void>
  readonly people:Player[]=[]
  readonly trauma=new Trauma()
  readonly flood=new Flood()
  readonly organThread=new OrganThread()
  readonly wire=new LiveWire()
  private readonly set=new Threshold()
  private readonly keepsakes=new Keepsakes()
  private readonly vera=new VeraNeedle(this.keepsakes)
  private readonly suits:SkinnedMesh[][]=[]
  private castKey?:object
  private readonly heads=new Map<string,Object3D>()
  private readonly portraits=new Map<string,Mesh>()
  private readonly faceCues=new Map<string,Vector4>()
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
    this.add(this.set,this.steps,this.lever,this.supports,this.keepsakes,this.trauma,this.flood,this.organThread,this.wire)
    const asset=sourceScene?Promise.resolve({scene:sourceScene}):sceneAsset(new GLTFLoader(),import.meta.env.BASE_URL+'art/v9/cast.glb')
    this.ready=Promise.all([asset,this.keepsakes.ready]).then(([{scene}])=>{
      if(!this.closed)this.keepsakes.add(this.vera)
      const source=scene.getObjectByName('Ward') as SkinnedMesh
      if(!source?.skeleton||source.morphTargetInfluences?.length!==5)throw new Error('Armatura dei superstiti incompleta')
      const mesh=(name:string)=>scene.getObjectByName(name) as SkinnedMesh
      if(!this.closed){
        fitBeard(source,mesh('Token8'))
        tailorWard(source)
        this.keepsakes.youssef.fit(source)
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
        this.suits.push(outfit.map(x=>x.clone(false)))
        const actor=new Player(id,attach(source),outfit,tree)
        this.people.push(actor)
        this.add(actor.frame)
        actor.frame.visible=false
      }
      if(!this.closed)this.costumes()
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
  /** Changing the cast swaps immutable garment references on existing
   * skeletons. No GLB fetch, decoding or shader recompile on the replay. */
  private costumes(){
    const pin=people[CHOICES-1]
    if(this.castKey===pin)return
    this.castKey=pin
    for(const head of this.heads.values())this.add(head)
    for(const actor of this.people){
      const id=actor.id,person=people[id],cut=costume(id)
      const source=this.suits[cut]
      const suit=person?.id==='V032'||person?.id==='V086'?source.slice(0,-1):source
      actor.fit()
      const mat=actor.body.material as ShaderMaterial
      while(actor.outfit.length>suit.length)actor.frame.remove(actor.outfit.pop()!)
      for(let j=0;j<suit.length;j++){
        const dress=suit[j]
        let clothed=actor.outfit[j]
        if(!clothed){
          clothed=new SkinnedMesh(dress.geometry,mat)
          clothed.bind(actor.body.skeleton,dress.bindMatrix)
          clothed.frustumCulled=false
          actor.frame.add(clothed)
          actor.outfit.push(clothed)
        }
        clothed.geometry=dress.geometry
        clothed.name='Abito_'+(person?.name??'Corridore')
      }
      const m=measures(id),u=mat.uniforms
      const [,age,build]=person?part(person.id):[0,0,0]
      u.albedo.value.set(m[2],m[3],m[4])
      u.identity.value=age?serial(person.id)*.823:cut*.773
      fitFeatures(u.features.value,person?.id)
      u.gauntlet.value=cut===1?1:cut===4?2:cut===11?3:cut===6?4:0
      u.silhouette.value.set(age?build:role[cut][2],Number(longCoat(cut)),0,0)
      u.form.value.set(...portraits[cut])
      if(age){
        const jaw=.51*build+.84*(signature(person.id,2)-.5)
        u.form.value.set(jaw,Math.min(1,(age-16)/55),1.74*(signature(person.id,3)-.5),portraits[cut][3])
      }
      u.portrait.value=0
      const head=this.heads.get(person?.id)
      if(head){
        actor.joints.head.bone.add(head)
        u.portrait.value=person.id==='V007'?3:person.id==='V001'?2:1
      }
    }
  }
  fitMatilde(letter?:Object3D,head?:Object3D,lea?:Object3D,ettore?:Object3D){
    this.keepsakes.fit(letter)
    if(head)this.sculpt('V092',head)
    if(lea)this.sculpt('V001',lea)
    if(ettore)this.sculpt('V007',ettore)
    this.castKey=undefined
    this.costumes()
  }
  private sculpt(id:keyof typeof sockets,head:Object3D){
    const reflex=new Vector4(-1,0,0,0)
    this.faceCues.set(id,reflex)
    const first=id==='V001',fitted=id==='V007'
    this.heads.set(id,head)
    this.add(head)
    head.visible=false
    // Measured in head bind space. Place the new chin at 1.558 and keep
    // the eye centres on the same line as the original rig.
    if(first){
      head.scale.set(.154,.15,.146)
      head.position.set(0,.1,-.016)
    }else if(!fitted){
      head.scale.set(.37,.366,.37)
      head.position.set(0,.067,-.014)
    }
    head.traverse(child=>{
      if(!(child instanceof Mesh))return
      this.portraits.set(id,child)
      // The scan stops on a flared bust. Tuck that base inside the
      // knitted cowl, so it cannot peek above the shoulders on a turn.
      const vertices=child.geometry.getAttribute('position')
      for(let i=0;!fitted&&i<vertices.count;i++){
        if(first){
          // Keep the vertex of the fitted skull below the roots of the
          // fringe. The upper scalp tapers faster than the temporal bone.
          const h=vertices.getY(i)
          const apex=ramp(h,.27,.87)
          vertices.setY(i,h-.091*apex)
          vertices.setX(i,vertices.getX(i)*(1-.106*apex))
          vertices.setZ(i,vertices.getZ(i)*(1-.119*apex))
          continue
        }
        const w=ramp(-vertices.getY(i),.193,.365)
        vertices.setX(i,vertices.getX(i)*(1-.77*w))
        vertices.setZ(i,vertices.getZ(i)*(1-.72*w))
      }
      vertices.needsUpdate=true
      if(!first&&!fitted)child.geometry.computeVertexNormals()
      const mat=child.material as MeshStandardMaterial
      mat.metalness=.025
      mat.roughness=.69
      mat.normalScale.set(.48,.48)
      mat.transparent=true
      mat.customProgramCacheKey=()=>fitted?'switchboard':'portraits'
      mat.onBeforeCompile=shader=>{
        shader.uniforms.reflex={value:reflex}
        shader.uniforms.socket={value:new Vector4(...sockets[id])}
        shader.uniforms.neckHit={value:first||fitted?1:0}
        shader.vertexShader='varying vec3 skinAt; uniform vec4 reflex,socket;\n'+shader.vertexShader.replace(
          '#include <morphtarget_vertex>','#include <morphtarget_vertex>\n'+lastWord)
        shader.fragmentShader='varying vec3 skinAt; uniform vec4 reflex; uniform float neckHit;\n'+shader.fragmentShader
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          diffuseColor.rgb=vec3(dot(diffuseColor.rgb,vec3(.2126,.7152,.0722))*.78);
        `).replace('#include <opaque_fragment>',`
          // A reflected strip from the sorting desk on the shadow side.
          vec3 n=normalize(normal);
          float lamp=max(0.,dot(n,normalize(vec3(-.72,.34,.81))));
          float gloss=pow(max(0.,dot(n,normalize(vec3(-.46,.11,1.)))),27.);
          outgoingLight=outgoingLight*.71+(.095+.43*lamp)*diffuseColor.rgb+vec3(.026*gloss);
          #include <opaque_fragment>
        `)
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',splash)
      }
      child.frustumCulled=false
    })
  }
  private expression(id:number,u:ShaderMaterial['uniforms'],opacity:number,release=0){
    const face=this.portraits.get(people[id]?.id)
    if(!face)return
    const cue=u.finalReflex.value
    this.faceCues.get(people[id].id)!.set(u.stainAge.value,cue.x,cue.y,cue.z)
    const d=face.morphTargetDictionary!,m=face.morphTargetInfluences!
    if(m&&d){
      if(d.Slack!==undefined)m[d.Slack]=release
      if(d.Panic!==undefined)m[d.Panic]=(1-release)*min(1,.15+u.effort.value.y*.71+.56*u.expression.value.w)
      m[d.Chin]=max(0,min(1,u.effort.value.x+.09*u.expression.value.w))
      m[d.Blink]=max(0,min(1,u.expression.value.x+.18*u.effort.value.y))
    }
    ;(face.material as MeshStandardMaterial).opacity=opacity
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
    u.stainAge.value=-1
    u.surge.value=0
    u.finalReflex.value.set(0,0,0,0)
    u.reveal.value=p.opacity
    u.focus.value=p.focus??0
    u.flip.value=reverse?-1:1
    u.deck.value=p.floor
    u.grille.value=Number(this.fence)
    if(this.ward){
      const [x,y,z]=places[roomAt(id)].lamp
      u.lamp.value.set(x+Math.sign(x)*gallery,y,z)
    }
    else u.lamp.value.set(-5.4,.56,-7.41)
    const seed=measures(id)[9]
    const lag=2*PI*(p.travel/measures(id)[7]+seed)-.58
    u.silhouette.value.z=p.pace*sin(lag)+.27*(p.shift??0)
    u.silhouette.value.w=p.pace*cos(lag)+.44*(p.flinch??0)
    const blink=(p.t+seed*3.192)%(3.34+seed*.91)
    const close=span(blink,.073,.136,.171,.296)
    const intake=actor.body.morphTargetInfluences![4]
    const drift=span((p.t+seed*3.71)%5.89,1.31,1.43,1.71,2.13)
    const listen=span((p.t+seed*3.71)%5.89,3.55,3.64,4.2,4.29)
    const dart=(drift-.72*listen)*(id%2?1:-1)
    u.expression.value.set(close,p.look+.37*dart+.042*sin(4*p.t+seed),p.dip,p.flinch??.11)
    u.effort.value.set(people[id]?.id==='V022'?0:.14*intake,.12+.17*seed,.16*dart,0)
    const sculpt=this.heads.get(people[id]?.id)
    if(sculpt){
      sculpt.visible=true
      this.expression(id,u,p.opacity)
    }
    if(!p.recline&&!p.aerial)this.steps.addSteps(actor,p.opacity,reverse,u.lamp.value)
  }
  draw(s:WorldState,c:Shot|undefined,camera:PerspectiveCamera,rail:RailTravel){
    const ward=!c&&(s.phase==='play'||s.phase==='result')
    this.ward=ward
    this.fence=!!c?.mixed
    if(this.people.length===CHOICES+1)this.costumes()
    if(!ward||s.phase!=='result'||!s.reaction?.dead)this.trauma.reset()
    this.vera.visible=this.flood.visible=this.organThread.visible=this.wire.visible=false
    this.keepsakes.visible=false
    for(const head of this.heads.values())head.visible=false
    this.visible=this.people.length===CHOICES+1&&(ward||!!c&&(!c.lost||c.reverse))
    this.lever.visible=this.visible&&ward&&people[s.stage].id==='V008'
    this.supports.visible=false
    if(!this.visible)return
    const deck=-3.584*rail.vertical
    this.steps.count=0
    for(const a of this.people)a.frame.visible=false
    if(ward){
      this.set.visible=false
      if(this.lever.visible)this.lever.position.copy(filterGrip(s))
      const pose=wardPose(s,deck)
      const code=people[s.stage].id
      const theatre=code==='V057'
      if(code==='V064')this.wire.prepare(s,pose,deck)
      if(theatre)this.vera.prepare(s,pose,deck)
      this.play(s.stage,pose)
      if(this.lever.visible)this.flood.draw(this.people[s.stage],s,deck)
      const r=s.reaction
      if(s.phase==='result'&&r&&this.people[s.stage].frame.visible){
        const {uniforms:u}=this.people[s.stage].body.material as ShaderMaterial
        const age=r.seconds,rate=measures(s.stage)[9]
        const local=age-reactionTiming(s.stage,r.dead)
        if(r.dead){
          u.stainAge.value=local*(s.reduced?.48:1)
          this.trauma.draw(this.people[s.stage],people[s.stage].id,local,deck,s.reduced,u.cutSite.value,rail.width)
        }
        const still=span(local,.21,.49,.79,1.21)
        const recoil=span(local,-.012,.11,.29,.74)
        const eased=s.reduced?.29:1
        const gasp=(.42+.45*rate)*recoil+(.12+.37*rate)*still
        const drop=r.dead?span(local,.19,.56,1.8,2.6):0
        const exhale=r.dead?0:span(local,.33,.62,.81,1.16)
        u.effort.value.set(people[s.stage].id==='V022'?0:
          eased*(r.dead?gasp+.24*r.breath:.42*gasp+.23*exhale)+.067*r.breath,
          (.27*recoil+(.42+.68*rate)*exhale+.76*drop)*eased,
          (.78*recoil+.68*still-.57*drop-.48*exhale)*eased,
          r.dead?-.26*drop:.39*exhale)
        const eye=u.expression.value
        eye.y+=(s.stage%2?-1:1)*(.51*recoil-.41*still)*eased
        eye.z+=eased*(r.dead?.86*drop:-.33*still)
        if(r.dead){
          // This is the last blink. Look for the player, flinch on contact,
          // then release the eyelids at a different rate from the jaw.
          const id=people[s.stage].id
          const beats=rhythm(id)
          const drawBreath=contraction(beats,local+.038)*eased
          const spasm=contraction(beats,local-.019)*eased
          u.surge.value=spasm
          const strain=signature(id,22),late=signature(id,25)
          const guard=span(local,-.032,.04+.037*rate,.091+.06*rate,.21+.095*strain)
          const lost=ramp(local,.39+.36*late,.85+.42*late)
          const dying=span(local,.12,.306+.13*strain,.53,.845+.24*rate)
          const effort=u.effort.value
          eye.x=max(guard*eased,eye.x*(1-span(local,-.16,.038,1.9,2.4)),
            lost*(.34+.66*strain))
          eye.y=eye.y*(1-lost)+(.35-rate)*.86*lost
          eye.z=eye.z*(1-lost)+(.67+.34*late)*lost
          eye.w=max(eye.w*(1-lost),guard*eased)
          if(id!=='V022')effort.x=min(1,effort.x+.31*dying*eased+.19*lost)
          const tension=(1-lost)*(1-.45*guard)
          eye.x=max(eye.x,tension*.56*spasm)
          eye.w=max(eye.w,tension*.78*drawBreath)
          if(id!=='V022')effort.x=min(1,effort.x+tension*(.36*drawBreath-.12*spasm))
          effort.z+=.24*dying*eased+.19*tension*drawBreath
          // The eyes find the player once, just before the second pulse.
          // An attempt to speak follows, then one corner of the mouth
          // releases early. These cues are absolute, even after a seek.
          const seek=span(local,.088,beats.second-.022,beats.second+.028,beats.third)*eased*(1-lost)
          const answer=span(local,beats.second-.049,beats.second+.055,beats.second+.083,beats.third+.096)*eased*(1-lost)
          const catchBreath=span(local,beats.third-.116,beats.third-.008,beats.third+.028,beats.third+.177)*eased*(1-lost)
          const sign=beats.reach<0?-1:1
          eye.y+=(.09*sign-eye.y)*seek*.92
          eye.z+=(.042-eye.z)*seek*.84
          if(id!=='V022')effort.x=max(0,effort.x*(1-.53*answer)+.13*catchBreath)
          u.finalReflex.value.set(seek,answer,sign*catchBreath,id==='V022'?0:1)
        }
        this.expression(s.stage,u,pose.opacity,r.dead?ramp(local,.4,.92):0)
      }
      this.supports.draw(s,pose,this.people[s.stage],deck)
      if(theatre)this.vera.draw(s,this.people[s.stage],pose,deck)
      else this.keepsakes.draw(s,this.people[s.stage],pose,deck)
      if(code==='V050')this.organThread.draw(s,this.people[s.stage],pose)
      if(code==='V064')this.wire.draw(s,this.people[s.stage],pose,deck)
      return
    }
    if(!c)return
    const t=c.t
    this.set.draw(c,deck)
    if(c.reverse)this.play(CHOICES,runner(t,-3.72*rail.vertical,camera.position.z),true)
    else if(c.live){
      if(t<14){
        const p=custodian(t,deck)
        this.play(0,p)
        this.keepsakes.passage(this.people[0],p)
      }
      else if(t>15.5)for(const id of slots)this.play(id,processionPose(id,t,deck))
    }else{
      const alive=survivors(s.torn)
      // Leave the grille clear for Alma. On the other path, the donor
      // turns to the vacant space and steps aside.
      const last=c.almaAlive?14:alive.includes(13)?13:-1
      let line=0
      for(const id of alive){
        if(id===last){
          const p=returning(id,t,deck)
          this.play(id,p)
          if(people[id].id==='V085')this.keepsakes.unmask(this.people[id],p)
          if(c.almaAlive&&id===14){
            const u=(this.people[id].body.material as ShaderMaterial).uniforms
            const word=span(t,20.25,20.48,22.47,22.75)
            const lips=.52+.28*sin((t-20.25)*11.48)+.18*sin((t-20.25)*17.71)
            u.effort.value.x+=word*lips
            u.effort.value.w-=.41*word
            u.expression.value.y-=.28*word
          }
        }else this.play(id,witness(id,line++,alive.length,t,deck,c.active))
      }
    }
  }
  warm(on:boolean){
    // Off-screen, scissored to a single pixel. Include the shader variants
    // introduced by the isolated witness props even on the first play.
    this.trauma.visible=this.flood.visible=this.wire.visible=on
    this.organThread.visible=this.vera.visible=this.keepsakes.visible=this.keepsakes.insert.visible=on
    const k=this.keepsakes
    k.guido.visible=k.samira.visible=k.irene.visible=on
    k.dario.visible=k.nadia.visible=k.valerio.visible=k.claudia.visible=on
    k.ernesto.visible=k.giada.visible=k.youssef.visible=on
  }
  release(){
    this.closed=true
    this.trauma.dispose()
    this.vera.dispose()
    this.flood.dispose()
    this.organThread.dispose()
    this.wire.dispose()
    this.keepsakes.dispose()
    for(const suit of this.suits)suit[0].geometry.dispose()
    for(const actor of this.people){
      actor.body.skeleton.dispose()
      ;(actor.body.material as ShaderMaterial).dispose()
    }
  }
}
