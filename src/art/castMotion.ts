import {ernestoHand} from './ernestoPump'
import {youssefHand} from './youssefTile'
import {valerioHand} from './valerioWell'
import {wrenchRelease} from '../sound/witness'
import {darioHand,darioSlip,darioStep} from './darioFilter'
import {nadiaArm,nadiaFoot} from './nadiaVent'
import {samiraStep} from './samiraShaft'
import {
  Bone, Euler, Group, Quaternion, SkinnedMesh, Vector3,type ShaderMaterial
} from 'three'
import {martaHand} from './martaPortrait'
import {joint} from './kinematics'
import {people} from '../story'
import {part,signature} from './castScore'
import {role} from './castIdentity'
import {clamp,mix,smooth,type P} from './ink'

const {sin,cos,abs,PI,floor}=Math
const v=(x=0,y=0,z=0)=>new Vector3(x,y,z)
const rot=(x=0,y=0,z=0)=>new Quaternion().setFromEuler(new Euler(x,y,z,'YXZ'))
const down=v(0,-1,0)
const holdPaper=rot(PI/2,PI/2,0)
const waxRoll=rot(0,0,-.335)
const holdSeal=waxRoll.clone().multiply(rot(PI,-PI/2,0))
const side=(d:number)=>d<0?'R':'L'
export function ramp(t:number,a:number,b:number){return smooth((t-a)/(b-a))}
export function span(t:number,a:number,b:number,c:number,d:number){
  return ramp(t,a,b)*(1-ramp(t,c,d))
}

// Height, breadth, lightness of uniform, trousers and hair, coiffure, work
// garment or personal token, step length, rounded shoulders and gait phase.
export const wardrobe=[
  [1.73,.92,.72,.23,.093,1,0,1.01,.077,.44], // Lea, keys
  [1.75,1.06,.47,.12,.17,0,1,1.19,.114,.29], // Dario, apron
  [1.69,.99,.84,.38,.072,1,2,1.12,.105,.63],
  [1.57,.96,.53,.42,.3,-1,3,.77,.186,.33],
  [1.67,1.07,.27,.15,.082,1,1,1.09,.088,.49],
  [1.76,.94,.33,.23,.054,0,4,1.2,.056,.17],
  [1.58,1.01,.52,.14,.32,0,5,.88,.197,.12],
  [1.69,.92,.31,.16,.17,2,5,.97,.055,.77],
  [1.64,.95,.94,.31,.061,3,6,.99,.088,.96],
  [1.73,1.03,.38,.21,.046,3,4,1.05,.133,.04],
  [1.62,.92,.22,.11,.06,0,7,1.04,.082,.55],
  [1.83,1.11,.66,.29,.098,-1,1,1.18,.165,.67],
  [1.66,.94,.59,.22,.058,0,2,.87,.104,.15],
  [1.63,.93,.91,.34,.094,2,3,1.08,.054,.31],
  [1.86,.98,.402,.12,.049,0,4,1.46,.103,.75],
  [1.672,.979,.396,.247,.32,0,-1,.91,.109,.391]
]

// Original measurements and anchors remain exact on legacy roles. A new
// sitter can share a coat block but has independent stature, build and gait.
// Measurements are cached by stable ID, including across requests for replay.
const sizes=new Map<string,number[]>()
export function costume(slot:number){
  return slot===15?14:part(people[slot].id)[0]
}
export function measures(slot:number){
  if(slot===15)return wardrobe[14]
  const {id}=people[slot]
  const cached=sizes.get(id)
  if(cached)return cached
  const [cut,age,build]=part(id)
  const m=wardrobe[cut].slice()
  if(age){
    m[0]=1.57+.248*signature(id,2)
    m[1]=.981+.112*build
    m[2]=.34*m[2]+.16+.38*signature(id,3)
    m[3]=.1+.31*signature(id,4)
    m[4]=.032+.21*signature(id,6)+Math.max(0,age-44)*.009
    m[7]=1.02+build*.061+.238*(signature(id,7)-.5)
    m[8]=.039+.08*signature(id,5)+Math.max(0,age-45)*.00256
    m[9]=signature(id,8)
    // Height/width constraints of a fixed handle are solved by IK.
    if(id==='V092'){m[0]=1.672;m[1]=1}
    if(id==='V019'){m[0]=wardrobe[2][0];m[1]=wardrobe[2][1]}
  }
  sizes.set(id,m)
  return m
}

export type Pose={
  t:number
  x:number
  floor:number
  z:number
  yaw:number
  travel:number
  pace:number
  stop?:number
  look:number
  dip:number
  shift?:number
  lean?:number
  hold?:number
  touch?:number
  target?:Vector3
  grasp?:Quaternion
  brace?:number
  run?:number
  opacity:number
  focus?:number
  gesture?:number
  spare?:number
  extend?:number
  tilt?:number
  handset?:number
  photo?:number
  lateral?:number
  collapse?:number
  flinch?:number
  breath?:number
  recline?:number
  aerial?:number
  surveyor?:number
  tile?:number
  pump?:number
  sump?:number
  spill?:number
  vent?:number
  shaft?:number
  quiet?:number
  letter?:{offer:number,open:number,limp:number,beat:number,appeal:number,grasp:number,
    lift:number,slide:number,shape:number,pulse:number}
  exhausted?:number
  sleeveL?:number
  sleeveR?:number
  roll?:number
  torsion?:number
}

export function footAt(d:number,travel:number,stride:number,phase:number,pace:number) {
  // At stance the root moves in +Z precisely as fast as the sole moves back.
  // Altered speed, a hold and a seek do not change this relationship.
  const phi=travel/stride+phase+(d===1?.5:0),cycle=phi-floor(phi)
  const swing=smooth((cycle-.58)/.42)
  return {cycle,depth:(.29-cycle+swing)*stride,lift:.134*pace*sin(PI*swing),
    toe:pace*.35*sin(2*PI*swing),wave:sin(2*PI*cycle)}
}

type Joint={bone:Bone,q:Quaternion,p:Vector3,parent?:Joint}
export class Player {
  readonly frame=new Group()
  readonly joints:Record<string,Joint>={}
  readonly feet=[v(),v()]
  readonly cycles=[0,0]
  readonly pressure=[0,0]
  readonly handle=v()
  focusItem?:Vector3
  readonly letterWrist=v()
  readonly letterTurn=new Quaternion()
  height=1
  private width=1
  private morph:number[]
  private root:Joint
  constructor(readonly id:number,readonly body:SkinnedMesh, readonly outfit:SkinnedMesh[],tree:Bone) {
    this.frame.name='Personaggio_'+id
    this.frame.add(tree,body,...outfit)
    for(const child of [body,...outfit])child.frustumCulled=false
    this.morph=body.morphTargetInfluences!
    tree.traverse(node=>{
      const bone=node as Bone
      this.joints[node.name]={bone,p:v(),q:rot(),parent:this.joints[node.parent?.name??'']}
    })
    this.root=this.joints.pelvis
    this.joints.cervical.bone.position.y-=.008
    this.headRest=this.joints.head.bone.position.y
    this.fit()
  }
  private headRest:number
  fit(){
    const m=measures(this.id)
    this.height=m[0]
    this.width=m[0]*m[1]
    this.frame.scale.set(this.width,this.height,this.height)
    this.joints.head.bone.position.y=this.headRest-.014-.009*role[costume(this.id)][2]
  }
  private locate(name:string){
    const j=this.joints[name],p=j.parent!
    return j.p.copy(j.bone.position).applyQuaternion(p.q).add(p.p)
  }
  private set(name:string,q:Quaternion) {
    const j=this.joints[name]
    if(j.parent){
      this.locate(name)
      j.bone.quaternion.copy(j.parent.q).invert().multiply(q)
    }else{
      j.p.copy(j.bone.position)
      j.bone.quaternion.copy(q)
    }
    j.q.copy(q)
  }
  private hinge(a:string,b:string,c:string,end:Vector3,pole:P) {
    const base=this.locate(a),u=this.joints[b].bone.position,l=this.joints[c].bone.position
    const solved=joint(base.toArray(),end.toArray(),pole,u.length(),l.length())
    const first=v(...solved.hinge).sub(base).normalize(),second=v(...solved.end).sub(v(...solved.hinge)).normalize()
    this.set(a,new Quaternion().setFromUnitVectors(u.clone().normalize(),first))
    this.set(b,new Quaternion().setFromUnitVectors(l.clone().normalize(),second))
    return clamp((1-first.dot(second))*.85)
  }
  pose(p:Pose){
    const {t,pace,travel,look,dip,shift=0,lean=0,hold=0,touch=0,brace=0,run=0}=p
    const [, , , , , , ,stride,hunch,seed]=measures(this.id)
    const [, ,build,lag,leading]=role[costume(this.id)]
    const room=people[this.id]?.wardId
    const quiet=(p.quiet??1)*(1-(p.exhausted??0))
    // A quicker intake, a brief hold and a slow return. The pause in
    // the chest changes with exertion and never drags a planted sole.
    const lung=t*(1.71+seed*.83+.86*run)+seed*11+.122*sin(t*.812+build)
    const breath=clamp((.48+.472*sin(lung)-.124*sin(2*lung+.57))*(p.breath??1))
    const wait=(t+seed*3.84)%(4.94+lag*8.01)
    const check=span(wait,1.66,1.88,2.067,2.532)-.62*span(wait,2.804,3.257,3.384,4.517)
    const settle=quiet*(1-Math.max(hold,touch))*(1-(p.flinch??0))
    const crossed=settle*leading*check
    const collapse=p.collapse??0
    const offset=p.stop===undefined?seed:.039+(seed>.5?.5:0)-p.stop/stride
    const phase=2*PI*(travel/stride+offset),wave=sin(phase),turn=cos(phase-.22)
    this.frame.position.set(p.x,p.floor,p.z)
    this.frame.rotation.set(p.recline??0,p.yaw,0,'YXZ')
    const support=.18*hold+.5*brace+.63*touch
    const wake=pace*(p.stop===undefined?1:ramp(abs(travel-p.stop),.015,.198))
    const sway=.022*pace*wave+.046*shift+.008*crossed*(1-pace)
    // Pelvic drop at double support, with the opposite shoulder in front.
    const extension=.29*stride
    const downstroke=Math.sqrt(Math.max(.44,.82*.82-extension*extension))
    const bottom=.912+(.08+downstroke-.912)*pace-.011*pace*cos(2*phase)-.018*support-.011*abs(shift)-.018*run-.012*(1-pace)
    this.root.bone.position.set(sway,bottom-collapse,lean*.14-.62*collapse)
    this.set('pelvis',rot(p.vent!==undefined?1.18:.032*pace,-turn*.082*pace,.034*pace*wave-.039*shift))
    const react=.018*settle*(breath-.51)
    this.set('ribcage',rot(hunch+lean+.17*run-react,turn*.121*pace+.19*look+.023*crossed+(p.torsion??0),
      -.082*shift+.046*pace*sin(phase+.62)+.016*crossed+(p.roll??0)))
    this.set('cervical',rot(dip*.46+.042+.024*breath,look*.53+.033*crossed,-.043*shift))
    this.set('head',rot(.043+.012*vel(phase)*pace+dip+.017*breath-.032*check*quiet,
      look+.081*leading*check*quiet,(p.tilt??0)-.064*shift-.028*wave*pace+.027*leading*breath*quiet))
    this.morph[4]=breath
    const paper=p.letter
    const uniforms=(this.body.material as ShaderMaterial).uniforms
    const grip=uniforms?.letterGrip
    // Keep the thumb on the near side of the shaft until the jet has
    // carried the steel past its pad. Release it last, even on a seek.
    if(uniforms?.thumbHold)uniforms.thumbHold.value=p.spill===undefined?0:1-ramp(p.spill,.115,.209)
    // The wrist gives before the fingertips unpin the envelope.
    if(grip)grip.value=paper?(paper.shape>0?4+paper.shape:1+clamp((paper.open-.62)/.38)+paper.limp):
      p.photo!==undefined?2-ramp(p.photo,-.13,.052):0
    if(paper){
      // Both wrists need this frame, including on the very first seek.
      const {offer,beat,open,lift,slide}=paper
      const slack=open*open
      const tip=lift*(1-.65*slide)
      this.letterWrist.set(.182+.058*offer+.021*slack,1.276+.065*offer+.009*beat-.023*slack+.061*tip,
        .252+.134*offer+.013*open+.032*tip)
      this.letterTurn.setFromEuler(new Euler(-.17+.083*offer-.185*slack+.30*tip,.168-.207*offer-.156*slack,
        -.173+.116*offer+.03*beat+.104*open,'YXZ'))
    }
    for(const d of [-1,1]){
      const n=side(d),i=d<0?0:1,hip='thigh'+n,knee='knee'+n,ankle='ankle'+n
      const step=footAt(d,travel,stride,offset,pace)
      const foot=v(d*(.091+.046*brace),.093+step.lift,brace?-d*.079:step.depth)
      if(p.recline)foot.z=.012+.024*d
      if(p.aerial){
        foot.z+=p.aerial*(.09+.092*sin(t*2.7+d))
        foot.y+=p.aerial*(.014+.067*(1+.78*sin(t*2+d)))
      }
      if(p.sump!==undefined)darioStep(p.sump,d,foot,this.height)
      if(p.vent!==undefined)nadiaFoot(p,d,foot)
      if(p.shaft!==undefined)samiraStep(p.shaft,d,foot,this.height)
      this.hinge(hip,knee,ankle,foot,[d*.09,0,1])
      this.set(ankle,rot(step.toe+.27*(p.aerial??0),d*(.097+.11*brace),0))
      this.feet[i].copy(this.joints[ankle].p)
      this.cycles[i]=mix(1,step.cycle,wake)
      this.pressure[i]=clamp(1-step.lift*11)
      const grab=d===1?hold:touch
      const loose=(1-grab)*quiet
      const weight=d===leading?1:.48
      this.set('clavicle'+n,rot(hunch+.068*run-.021*breath*loose,
        .182*look+turn*.116*pace-d*.062*grab+.032*loose*check,
        d*(.088*grab+.032*pace*wave+(.039*breath-.023*weight)*loose)))
      const shoulder=this.locate('upper'+n)
      const arm=d*mix(turn,cos(phase-.22-lag*1.52),loose)*pace*(1-.073*weight)
      const forward=Math.max(0,arm)
      const goal=shoulder.clone().add(v(d*(.063-.039*forward-.118*forward*run),
        -.525+.052*arm*arm+.177*run+.226*forward*run,.018+.208*arm+.157*run))
      let hand=rot(-.079+arm*.26-.63*run,.084*d,-d*.058)
      const ward=p.gesture!==undefined
      const rise=ward?clamp((d===p.lateral?p.gesture!:(p.spare??.64*p.gesture!))+.22*(p.flinch??0)):0
      if(ward){
        // The free hand gathers the collar. Different shoulder and elbow
        // heights keep the negative space and silhouette of each actor.
        const recoil=seed>.5?1:-1
        goal.add(v(-d*rise*(.154+.099*seed),rise*(.524+.075*seed),
          .028+rise*(.19+.037*recoil)+.009*breath))
        const reach=d===p.lateral?(p.extend??0):0
        goal.add(v(d*.108*reach,.037*reach,.207*reach))
        hand=rot(-.25-rise*1.35-.26*reach,d*(.15+.61*rise-.37*reach),-d*(.08+.39*rise))
      }
      if(!p.recline&&p.aerial===undefined){
        // The custodian protects the keys, the welder checks the open
        // apron, and each other witness favours a different side.
        const leanIn=this.id===0?.146:this.id===1?.101:.031+.043*weight
        const reach=loose*(1-run)*(1-.59*pace)*weight
        const guard=reach*(.73+.27*check)
        goal.add(v(-d*leanIn*guard,.064*guard+.018*breath*reach,
          (.063+.05*seed)*guard+.016*react))
        hand.multiply(rot(-.22*guard,d*.36*guard,-d*.17*guard))
      }
      const palm=d<0?v(.029,-.161,.012):
        ward&&this.id===1?v(-.03889,-.080997,.002):
        ward&&this.id===2?v(-.03728,-.081887,.002):v(-.034,-.082,.002)
      if(grab>0&&p.target){
        // A hanging handle is gripped from below. Lea, instead, reaches
        // over the spindle with her thumb under the turning crank.
        const grasp=p.grasp??rot(0,-p.yaw,d<0?-.93:ward?-2.445:1.31)
        const target=p.target.clone().sub(this.frame.position).applyAxisAngle(v(0,1,0),-p.yaw).divide(this.frame.scale).sub(palm.clone().applyQuaternion(grasp))
        goal.lerp(target,grab)
        hand.slerp(grasp,grab)
      }
      // Route the welding sleeve under the tray. A rearward elbow pole
      // would fold the arm across Dario's chin at full grip.
      // In a ward the two elbows need independent lanes outside the ribs.
      // A backward pole flips through the torso when the target rises above
      // the shoulder. Keep the two wrist paths apart as the arms recoil,
      // easing out of the restriction for a constrained grip.
      const performing=ward&&!paper
      const pole:P=ward&&d===1&&this.id===1?[.21,-.89,.02]:
        ward&&d===1&&this.id===2?[.23,-.56,.31]:
        performing?[d*.44,-.89,.02]:[d*(.092+.101*grab),-.593,-1]
      if(performing){
        const lane=p.recline&&d>0&&room===3?.012:.108
        goal.x+=d*Math.max(0,d*(shoulder.x-goal.x)-lane)*(1-grab)
        const swing=d<0?p.sleeveR:p.sleeveL
        if(swing){
          // Keep the forearm outside the raised hem as the knees fold.
          // Follow the moving pelvis, keeping the wrist and elbow on the
          // same side of the cloth even when the shoulders turn inwards.
          const release=swing*(1-grab)
          const clearance=.375-d*(goal.x-this.root.p.x)
          goal.x+=d*Math.max(0,clearance)*release
          pole[0]+=d*.6*release
          if(d<0&&people[this.id]?.id==='V028'){
            goal.z+=.105*release
            // The forward sweep used to lock the elbow at full extension.
            // Ease into reach before the shoulder drops and the arm folds.
            const reach=this.joints.elbowR.bone.position.length()+this.joints.wristR.bone.position.length()
            const distance=goal.distanceTo(shoulder)
            const excess=.052*Math.log1p(Math.exp((distance-reach)/.052))
            goal.lerp(shoulder,release*excess/Math.max(.001,distance))
          }
        }
      }
      if(ward&&p.recline&&room===11){
        // Bruno has no room to swing an elbow behind his back. Let the
        // humerus follow the sidewall and the forearm fold over the bib.
        // Set the pole and wrist together, using the two actual bone lengths.
        const reach=d===p.lateral?(p.extend??0):0
        const lift=.235+.24*rise+.14*reach
        const bend=.41+2.17*rise-.24*reach
        const u=this.joints['elbow'+n].bone.position.length()
        const l=this.joints['wrist'+n].bone.position.length()
        const first=v((d*.206-shoulder.x)/u,-cos(lift),sin(lift)).normalize()
        const second=v(-d*(.11+.229*rise),-cos(bend),sin(bend)).normalize()
        goal.copy(shoulder).addScaledVector(first,u).addScaledVector(second,l)
        first.toArray(pole)
        // Pronate to catch the rail, supinate as the fingers give way.
        hand.multiply(rot(.09-.22*rise,-d*(.28+.58*rise),d*.29*rise))
      }
      if(paper&&d===-1){
        // The free hand meets the chest from the side. It stays behind
        // the dropping envelope even as the arm recoils on impact.
        const clasp=paper.open*(1-paper.limp)
        // Follow the descending shoulder instead of turning the elbow
        // inside out around a wrist pinned at the old chest height.
        const sink=paper.limp*collapse
        goal.set(-.185-.047*paper.limp-.34*sink,.97+.347*clasp-.137*paper.limp-.825*sink,.161+.027*clasp)
        hand=rot(-.36-1.6*clasp,-.86-.43*clasp,.091+.31*clasp)
        pole[0]=-.36
        pole[1]=-.68
        pole[2]=-.61
        if(paper.lift){
          const {lift,slide}=paper
          // The left pad stays on the outer edge. Work in its paper frame
          // so even the small roll of the envelope carries the right palm.
          const target=v(-.033,-.105-.129*(1-slide),-.037+.00209*paper.pulse/this.height).applyQuaternion(waxRoll)
            .add(v(-.057-.16/this.height,-.014-.00537/this.height,.033))
            .applyQuaternion(this.letterTurn).add(this.letterWrist)
          goal.lerp(target,lift)
          hand.slerp(this.letterTurn.clone().multiply(holdSeal),lift)
          pole[0]-=.38*lift
          pole[1]-=.20*lift
          pole[2]+=.51*lift
        }
      }
      if(paper&&d===1){
        // The elbow leads the offer. As pressure is lost the fingers part
        // first, then the shoulder goes slack, leaving the packet behind.
        const {limp}=paper
        // Keep the falling forearm outside the knee as the pelvis drops.
        goal.x+=.195*limp
        goal.lerp(this.letterWrist,1-limp)
        goal.z+=.152*paper.appeal
        goal.y+=.067*paper.appeal
        goal.x-=.042*paper.appeal
        hand.slerp(this.letterTurn.clone().multiply(holdPaper),1-limp)
        hand.multiply(rot(.33*paper.appeal,-.41*paper.appeal,.16*paper.grasp))
        pole[0]=.89-.51*limp
        pole[1]=-.624
        pole[2]=-.241
      }
      if(p.vent!==undefined)nadiaArm(p,d,goal,hand,pole,shoulder,this)
      if(p.sump!==undefined&&d<0)darioHand(p.sump,this,goal,hand,pole)
      if(p.surveyor!==undefined&&d<0)valerioHand(p.surveyor,goal,hand,pole)
      if(p.photo!==undefined)martaHand(this,p.photo,d,goal,hand,pole)
      if(p.tile!==undefined&&d===1)youssefHand(p,goal,hand,pole,this)
      if(p.pump!==undefined&&d<0)ernestoHand(p,this,goal,hand,pole)
      if(p.spill!==undefined&&d<0)darioSlip(p.spill,this,goal,hand)
      const flex=this.hinge('upper'+n,'elbow'+n,'wrist'+n,goal,pole)
      if(grab<1&&p.photo===undefined&&!((p.spill!==undefined||p.sump!==undefined||p.pump!==undefined)&&d<0)&&!(p.tile!==undefined&&d===1)){
        const free=p.surveyor!==undefined&&d<0?1-span(p.surveyor,.413,.891,1.215,1.646):1
        const align=.51*(1-grab)*free*(paper?(d===1?paper.limp:1-paper.lift):1)
        const armAxis=goal.sub(this.joints['elbow'+n].p).normalize()
        if(performing&&!p.recline){
          // Swing towards the forearm while retaining pronation. A rotation
          // from world down flips the held object when the arm points up.
          const aim=down.clone().applyQuaternion(hand)
          const swing=new Quaternion().setFromUnitVectors(aim,armAxis)
          hand.premultiply(new Quaternion().slerp(swing,align*ramp(aim.dot(armAxis),-.999,-.88)))
        }else hand.slerp(new Quaternion().setFromUnitVectors(down,armAxis),align)
      }
      const weightless=(p.exhausted??0)*(1-grab)*(paper&&d===1?paper.limp:1)
      if(weightless>0)hand.multiply(rot(.38*weightless,-d*.11*weightless,.21*d*weightless))
      this.set('wrist'+n,hand)
      this.morph[i]=mix(.14+.27*run+.24*rise+.15*weight+.083*check*quiet,d===1?1:.063,grab)
      if(paper&&d===1)this.morph[i]=.041+.68*paper.grasp
      if(paper&&d<0)this.morph[i]*=1-ramp(paper.lift,.18,.53)
      if((p.photo!==undefined||p.tile!==undefined)&&d===1)this.morph[i]=0
      if(p.pump!==undefined&&d<0)this.morph[i]=.085
      if(p.surveyor!==undefined&&d<0)this.morph[i]*=1-span(p.surveyor,.413,.891,1.215,1.646)
      if(p.vent!==undefined)this.morph[i]=.055
      if(d<0&&ward&&people[this.id]?.id==='V008')this.morph[i]=1-(p.exhausted??0)
      if(p.spill!==undefined&&d<0)this.morph[i]*=1-.94*span(p.spill,.01,wrenchRelease,.257,.47)
      if(p.handset!==undefined&&d<0)this.morph[i]=mix(this.morph[i],1,p.handset)
      this.morph[i]*=1-.86*weightless
      if(paper)this.morph[i]+=(d===1?.146:.093)*weightless
      this.morph[2+i]=flex
      if(grab>0){
        this.handle.copy(palm).applyQuaternion(hand)
         .add(this.joints['wrist'+n].p).multiply(this.frame.scale).applyQuaternion(this.frame.quaternion).add(this.frame.position)
      }
    }
  }
}
function vel(phase:number){return sin(phase*2-.48)}
