import {
  Bone, Euler, Group, Quaternion, SkinnedMesh, Vector3
} from 'three'
import {joint} from './kinematics'
import {clamp,mix,smooth,type P} from './ink'

const {sin,cos,abs,PI,floor}=Math
const v=(x=0,y=0,z=0)=>new Vector3(x,y,z)
const rot=(x=0,y=0,z=0)=>new Quaternion().setFromEuler(new Euler(x,y,z,'YXZ'))
const down=v(0,-1,0)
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
  [1.86,.98,.402,.12,.049,0,4,1.46,.103,.75]
]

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
  brace?:number
  run?:number
  opacity:number
  focus?:number
  gesture?:number
  lateral?:number
  collapse?:number
  flinch?:number
  breath?:number
  recline?:number
  aerial?:number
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
  readonly height:number
  private width:number
  private morph:number[]
  private root:Joint
  constructor(readonly id:number,readonly body:SkinnedMesh, readonly outfit:SkinnedMesh[],tree:Bone) {
    this.frame.name='Personaggio_'+id
    this.height=wardrobe[id][0]
    this.width=this.height*wardrobe[id][1]
    this.frame.add(tree,body,...outfit)
    this.frame.scale.set(this.width,this.height,this.height)
    for(const child of [body,...outfit])child.frustumCulled=false
    this.morph=body.morphTargetInfluences!
    tree.traverse(node=>{
      const bone=node as Bone
      this.joints[node.name]={bone,p:v(),q:rot(),parent:this.joints[node.parent?.name??'']}
    })
    this.root=this.joints.pelvis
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
    const [, , , , , , ,stride,hunch,seed]=wardrobe[this.id]
    const breath=clamp((.5+.5*sin(t*(2.45+.73*seed)+seed*14))*(p.breath??1))
    const collapse=p.collapse??0
    const offset=p.stop===undefined?seed:.039+(seed>.5?.5:0)-p.stop/stride
    const phase=2*PI*(travel/stride+offset),wave=sin(phase),turn=cos(phase-.22)
    this.frame.position.set(p.x,p.floor,p.z)
    this.frame.rotation.set(p.recline??0,p.yaw,0,'YXZ')
    const support=.18*hold+.5*brace+.63*touch
    const wake=pace*(p.stop===undefined?1:ramp(abs(travel-p.stop),.015,.198))
    const sway=.022*pace*wave+.046*shift
    // Pelvic drop at double support, with the opposite shoulder in front.
    const extension=.29*stride
    const downstroke=Math.sqrt(Math.max(.44,.82*.82-extension*extension))
    const bottom=.912+(.08+downstroke-.912)*pace-.011*pace*cos(2*phase)-.018*support-.011*abs(shift)-.018*run-.012*(1-pace)
    this.root.bone.position.set(sway,bottom-collapse,lean*.14-.62*collapse)
    this.set('pelvis',rot(.032*pace,-turn*.082*pace,.034*pace*wave-.039*shift))
    this.set('ribcage',rot(hunch+lean+.17*run,turn*.121*pace+.19*look,-.082*shift+.046*pace*sin(phase+.62)))
    this.set('cervical',rot(dip*.46+.042+.024*breath,look*.53,-.043*shift))
    this.set('head',rot(.043+.012*vel(phase)*pace+dip+.017*breath,look+.032*sin(t*1.41+seed),-.064*shift-.028*wave*pace+.031*sin(t*.71+seed*3)))
    this.morph[4]=breath
    for(const d of [-1,1]){
      const n=side(d),i=d<0?0:1,hip='thigh'+n,knee='knee'+n,ankle='ankle'+n
      const step=footAt(d,travel,stride,offset,pace)
      const foot=v(d*(.091+.046*brace),.093+step.lift,brace?-d*.079:step.depth)
      if(p.recline)foot.z=.012+.024*d
      if(p.aerial){
        foot.z+=p.aerial*(.09+.092*sin(t*2.7+d))
        foot.y+=p.aerial*(.014+.067*(1+.78*sin(t*2+d)))
      }
      this.hinge(hip,knee,ankle,foot,[d*.09,0,1])
      this.set(ankle,rot(step.toe+.27*(p.aerial??0),d*(.097+.11*brace),0))
      this.feet[i].copy(this.joints[ankle].p)
      this.cycles[i]=mix(1,step.cycle,wake)
      this.pressure[i]=clamp(1-step.lift*11)
      const grab=d===1?hold:touch
      this.set('clavicle'+n,rot(hunch+.068*run,.182*look+turn*.116*pace-d*.062*grab,d*(.088*grab+.032*pace*wave)))
      const shoulder=this.locate('upper'+n)
      const arm=d*turn*pace
      const forward=Math.max(0,arm)
      const goal=shoulder.clone().add(v(d*(.063-.039*forward-.118*forward*run),
        -.525+.052*arm*arm+.177*run+.226*forward*run,.018+.208*arm+.157*run))
      let hand=rot(-.079+arm*.26-.63*run,.084*d,-d*.058)
      const ward=p.gesture!==undefined
      const rise=ward?clamp(p.gesture!*(d===p.lateral?1:.64)+.22*(p.flinch??0)):0
      if(ward){
        // The free hand gathers the collar. Different shoulder and elbow
        // heights keep the negative space and silhouette of each actor.
        const recoil=seed>.5?1:-1
        goal.add(v(-d*rise*(.154+.099*seed),rise*(.524+.075*seed),
          .028+rise*(.19+.037*recoil)+.009*breath))
        hand=rot(-.25-rise*1.35,d*(.15+.61*rise),-d*(.08+.39*rise))
      }
      const palm=d<0?v(.029,-.161,.012):
        ward&&this.id===1?v(-.03889,-.080997,.002):
        ward&&this.id===2?v(-.03728,-.081887,.002):v(-.034,-.082,.002)
      if(grab>0&&p.target){
        // A hanging handle is gripped from below. Lea, instead, reaches
        // over the spindle with her thumb under the turning crank.
        const grasp=rot(0,-p.yaw,d<0?-.93:ward?-2.445:1.31)
        const target=p.target.clone().sub(this.frame.position).applyAxisAngle(v(0,1,0),-p.yaw).divide(this.frame.scale).sub(palm.clone().applyQuaternion(grasp))
        goal.lerp(target,grab)
        hand.slerp(grasp,grab)
      }
      // Route the welding sleeve under the tray. A rearward elbow pole
      // would fold the arm across Dario's chin at full grip.
      const pole:P=ward&&d===1&&this.id===1?[.055,-.661,.42]:
        ward&&d===1&&this.id===2?[.23,-.56,.31]:[d*(.092+.101*grab),-.593,-1]
      const flex=this.hinge('upper'+n,'elbow'+n,'wrist'+n,goal,pole)
      if(grab<1)hand.slerp(new Quaternion().setFromUnitVectors(down,goal.sub(this.joints['elbow'+n].p).normalize()),.51*(1-grab))
      this.set('wrist'+n,hand)
      this.morph[i]=mix(.19+.28*run+.24*rise,d===1?1:.063,grab)
      this.morph[2+i]=flex
      if(grab>0){
        this.handle.copy(palm).applyQuaternion(hand)
         .add(this.joints['wrist'+n].p).multiply(this.frame.scale).applyQuaternion(this.frame.quaternion).add(this.frame.position)
      }
    }
  }
}
function vel(phase:number){return sin(phase*2-.48)}
