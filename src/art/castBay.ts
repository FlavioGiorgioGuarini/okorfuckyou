import {giadaPose} from './giadaTape'
import {youssefPose} from './youssefTile'
import {ernestoPose} from './ernestoPump'
import {claudiaPose} from './claudiaCable'
import {nadiaPose} from './nadiaVent'
import {valerioPose} from './valerioWell'
import {wrenchRelease} from '../sound/witness'
import {darioPose} from './darioFilter'
import {irenePose} from './ireneTill'
import {guidoPose} from './guidoBooth'
import {samiraPose} from './samiraShaft'
import {CylinderGeometry,Mesh,MeshStandardMaterial,Vector3} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {people,memoryOf} from '../story'
import {giulioPose} from './giulioShutter'
import {martaPose} from './martaPortrait'
import {ettorePose} from './ettoreLine'
import {rhythm,contraction} from './castPulse'
import {part,signature,type Token} from './castScore'
import {reactionTiming} from '../reactions'
import type {WorldState} from '../world'
import {servicePose} from './places'
import {ramp,span,measures,type Pose} from './castMotion'
import {mix} from './ink'

const {sin,cos}=Math
const port=new Vector3(.46,-1.073,-.42)
export const filterGripRadius=.026
export function filterGrip(s:WorldState){
  const socket=servicePose(s)
  return new Vector3(socket.x-port.x,socket.y+port.y,socket.z+port.z)
}

/** The flanges brace the shaft from both sides, outside the five digit spans.
 * Keep the shaft in world Z like Lea's crank, independent of the front grille. */
export class SumpLever extends Mesh<ReturnType<typeof mergeGeometries>,MeshStandardMaterial>{
  constructor(){
    const pin=(a:number,b:number,r:number,end=r)=>
      new CylinderGeometry(end,r,b-a,18).rotateX(Math.PI/2).translate(0,0,(a+b)*.5)
    const parts=[pin(-.135,.135,filterGripRadius)]
    for(const d of [-1,1]){
      const z=d*.136
      parts.push(pin(z-.014,z+.014,.049),pin(z-.017,z+.017,.032))
      // The lower reinforcement of the tray ends at -.834. Keep the
      // brackets just inside its edge and clear of Dario's fingers.
      const mount=new CylinderGeometry(.032,.023,.166,12)
      mount.translate(0,.083,z)
      parts.push(mount)
    }
    const geometry=mergeGeometries(parts)
    parts.forEach(p=>p.dispose())
    super(geometry,new MeshStandardMaterial({color:0x9b9b9b,metalness:.69,roughness:.36}))
    this.name='Presa_filtro'
    this.visible=false
  }
}

// Lateral transfer, baseline pitch, resting gesture height, recoil of the
// shoulders, knee drop and look toward the service hatch in each ward.
const blocking=[
 [-.58,.077,.32,.13,.27,.54],  // Lea measures the key before the turn
 [ .46,.112,.23,.27,.36,.78],  // Dario hangs on to the filter
 [-.43,.063,.73,.11,.21,.76],
 [ .31,.231,.82,.22,.38,.16],
 [-.68,.084,.59,.19,.23,.47],
 [ .37,.102,.47,.12,.19,.57],
 [-.31,.229,.31,.17,.41,.69],
 [ .41,.14,.56,.14,.26,.29],
 [-.51,.062,.77,.13,.22,.82],
 [ .26,.168,.52,.21,.32,.42],
 [-.68,.12,.19,.23,.36,.54],
 [ .53,.201,.41,.22,.29,.71],
 [-.38,.098,.69,.14,.31,.32],
 [ .47,.129,.85,.23,.23,.41],
 [ .36,.124,.74,.19,.3,.38]
] as const

// Countermovements through the shoulder and the neck after contact.
// Each pair is authored for release and loss, respectively. Timing of
// the peak, head turn, nod, tilt, leading arm, spare arm and extension.
// A zero on the brace arm leaves the physical constraints in charge.
const responses=[
  [[.68,-.46,.24,-.11,.63,.03,.1],[.48,.61,-.49,.18,.58,.09,.63]], // key
  [[.98,.49,.25,.13,.19,.56,0],[.44,0,0,0,0,0,0]], // valve
  [[.73,-.51,-.24,.19,0,.29,0],[.62,-.52,.25,-.2,0,.33,0]], // cable
  [[.8,.26,.06,.12,.02,.22,.21],[.41,-.37,-.074,.12,.324,-.08,.67]], // bellows
  [[.76,.49,.32,.17,-.22,.08,.56],[.62,-.92,-.55,-.16,.47,.23,.09]],
  [[.87,-.47,.12,-.2,.43,-.11,.23],[.56,.54,-.22,.28,.13,.58,.42]],
  [[.67,-.17,-.29,-.13,.14,.32,.81],[.4,.74,-.64,.13,.12,.38,.76]],
  [[.89,.59,.19,.09,-.22,.31,.05],[.45,-.66,-.2,.33,.49,0,.21]],
  [[.63,-.52,.35,.15,-.31,.15,.36],[.69,.67,-.66,-.22,.47,.26,.74]],
  [[.93,-.33,.02,.16,.25,-.13,.3],[.37,.64,-.52,-.14,.28,.27,.12]],
  [[.82,.33,-.36,-.09,.41,.26,.47],[.59,-.76,-.77,.12,.59,.18,.62]],
  [[.8,-.4,.11,-.13,-.31,.04,.05],[.42,.51,-.28,.19,.16,-.32,.08]],
  [[.91,.37,.22,.22,-.48,.27,.56],[.54,-.57,-.3,-.25,.54,-.19,.47]],
  [[.74,-.14,-.17,-.18,.08,-.32,.63],[.34,.4,-.54,-.02,.57,.18,.86]],
  [[.86,-.25,.18,-.07,-.32,.16,.12],[.47,.16,-.33,.15,-.38,.13,.79]]
] as const

/** The witness on the outboard side of the footway remains bound to the
 * deck. The appliance slides into place before the hand closes on it. */
export function wardPose(s:WorldState,deck:number):Pose{
  const person=people[s.stage],id=person.wardId
  const socket=servicePose(s)
  const side=Math.sign(socket.sx)
  const [offset,bow,hand,force,drop,attention]=blocking[id]
  const seed=measures(s.stage)[9]
  const t=s.time
  const age=s.shotAge??(s.phase==='result'?s.progress*3.5:t)
  const result=s.phase==='result',dead=result&&s.torn.includes(s.stage)
  const u=result?age-reactionTiming(s.stage,dead):-8
  const calm=s.reduced?.32:1
  const alert=span(u,-.19,.06,.24,.81)
  const tremor=calm*span(u,0,.052,.09,.43)*sin(21*u)
  const fall=dead?ramp(u,.094,.92+seed*.41):0
  const relief=result&&!dead?ramp(u,-.034,.84):0
  const valve=person.id==='V008'
  const brace=valve?1:.54+.34*seed
  const weight=sin(t*(.67+seed*.13)+seed*13)*.11
  const listen=span((t+seed*3.72)%6.3,1.1,1.73,2.14,3.54)
  const shift=offset+.36*alert*side*calm+weight+.28*side*relief-.26*side*fall
  const gaze=mix(-.43,attention,listen)*(1-relief)
  // Shared world-space target. The wrist releases before the carriage moves.
  const hold=valve?(result?1-ramp(u,dead?-.08:.19,dead?.21:.73):ramp(age,.78,1.34)):0
  const action=mix(hand,.19,fall)+.17*alert-.094*relief
  const pose:Pose={
    t,x:side*(id===1?2.17:id===2?2.534:2.869+.088*seed),floor:deck,z:id===1?-5.29:-5.68-.24*seed,
    yaw:id===1?.06:-side*(.097+.14*seed),travel:0,pace:0,brace,shift,
    dip:bow-.14*listen-.24*relief+.62*fall-.16*alert*calm+.09*tremor,
    lean:.042+.034*seed+.41*fall+.054*relief-.23*force*alert*calm,
    look:side*(gaze+.42*fall-.43*relief+.27*alert*calm+.11*tremor),
    hold,target:valve?filterGrip(s):undefined,focus:.78+.19*alert,
    opacity:result?1-ramp(age,dead?2.11:2.49,3.18):ramp(age,.14,.67),
    gesture:action,lateral:side,collapse:drop*fall,flinch:alert*calm,breath:1+.16*cos(t+seed),quiet:calm
  }
  if(valve&&dead){
    // The wash throws his upper body inboard as the last finger
    // releases. His goggles must clear both the lip and the bracket.
    const hit=span(u,-.047,.212,.34,1.169)
    pose.x-=.244*span(u,.025,.259,.63,1.16)
    pose.z+=.128*hit
    pose.lean!-=.134*hit
    pose.dip+=.215*hit
    pose.look-=.52*hit
    pose.gesture!+=.47*hit
  }
  if(person.id==='V015'||person.id==='V019'){
    const lift=1-ramp(u,dead?.027:.31,dead?.56:1.26)
    pose.floor=deck+lift*(.438+.032*sin(t*1.72))
    pose.aerial=lift
    // On rescue the winch still carries her weight until her heels meet
    // the sill. On the other branch she lets go as the handle kicks up.
    pose.hold=1-ramp(u,dead?-.088:1.156,dead?.169:1.597)
    pose.target=new Vector3(2.779,pose.floor+3.214,-5.534)
    pose.look=.239-.62*relief
    pose.dip=.109+.32*fall
  }
  if(person.id==='V022'||person.id==='V023'||person.id==='V025'||person.id==='V026'||person.id==='V027'||person.id==='V078'){
    const drawer=id===11
    pose.z=drawer?-5.044-.537*fall:-5.11
    pose.x=drawer?-2.314:-2.252
    pose.floor=deck+(drawer?1.39:1.036)
    pose.recline=drawer?-1.49:-1.285
    pose.yaw=0
    pose.brace=0
    pose.dip=(drawer?.76:.476)+.083*sin(3*t)-.43*fall+.061*alert
    pose.lean=drawer?.095:.117
    pose.look=-.192+.34*relief+.21*listen
    pose.gesture=drawer?.83-.38*fall:.38+.107*alert
    pose.collapse=.017*fall
    pose.shift=.098*shift
  }
  if(result){
    const [peak,turn,nod,tilt,lead,spare,extend]=responses[id][dead?1:0]
    const start=valve&&!dead?.73:.051
    const attack=span(u,start,peak,peak+.093,peak+(dead?.66:.87))*calm
    const follow=span(u,start+.061,peak+.156,peak+.26,peak+.92)*calm
    pose.look+=turn*attack*side
    pose.dip+=nod*follow
    pose.tilt=side*tilt*follow
    pose.spare=pose.gesture!*.64+spare*follow
    pose.gesture!+=lead*attack
    pose.extend=extend*attack
  }
  if(id===11&&person.id!=='V078')pose.x=-2.42
  if(id===14){pose.x=2.38;pose.z=-5.66;pose.yaw=-.28}
  return interpret(pose,person.id,calm,u,result,dead,side)
}

/** The contact and response are two separate beats. Preserve driven
 * joints (the trolley handle, cable, drawer and face mask) while the
 * free hand, weight, eye line and breathing perform the human response. */
// Pitch, lateral give, twist, reach with the leading / free arm, time
// between the two releases. Negative delay lets the free hand fall first.
type Wound=ReturnType<typeof part>[6]
const yielding:Record<Wound,readonly [number,number,number,number,number,number]>={
  snap:   [-.17,.23,.14,-.38, .11, .13],
  flatten:[ .24,.08,.04,-.29,-.47,-.15],
  slam:   [-.32,.19,.32,-.46, .06, .23],
  drown:  [-.17,.14,.08, .08,-.42,-.22],
  drop:   [ .09,.21,.18,-.34, .18, .24],
  choke:  [-.09,.10,.08,-.23, .15, .16],
  burn:   [ .16,.16,.28, .04,-.39,-.27],
  drain:  [ .06,.31,.23, .11,-.47,-.19],
  stop:   [ .09,.26,.12,-.45, .05, .24],
  freeze: [-.26,.12,.17,-.18,-.38,-.16],
  hang:   [-.31,.08,.13,-.33, .09, .12],
  pierce: [ .16,.18,.12,-.41, .02, .25],
  charge: [-.27,.14,.20,-.08,-.57,-.23],
  wind:   [-.16,.22,.33, .04,-.48,-.17],
  bite:   [ .08,.21,.16,-.19,-.32,-.16],
  echo:   [ .19,.14,.23,-.27, .16, .29]
}
// These witnesses let go before the reflex lifts the hand to the face.
const firstReflex=new Set(['V020','V028','V030','V033','V045','V047','V049','V084','V095','V096','V098'])
export function earlyRelease(id:string){return firstReflex.has(id)}
export const paper=new Set<Token>(['letter','mail','card','notice','tag','portrait','cloth','film','ticket','sheet','negative','map'])
export const pages=new Set<Token>(['letter','mail','recipes','book','chart','register','notice','score','map','tile','tag',
  'portrait','card','foil','ticket','badge','film','negative','sheet'])

export function releaseDelay(p:Pose,key:Token,early:boolean,light:boolean){
  if(key==='wrench')return wrenchRelease
  return early?.056:p.letter?.134:p.recline!==undefined?.074:key==='mask'?.04:light?.19:.075
}

function interpret(p:Pose,id:string,motion:number,u:number,result:boolean,dead:boolean,side:number){
  const [,age,build,key,wait,rescue,loss]=part(id)
  const past=memoryOf(id)
  const seed=signature(id,17),offset=signature(id,18)
  const period=2.45+1.9*seed
  const tm=(p.t+offset*2)%period
  const beat=span(tm,.07,.29,.43,1.08)
  const pulse=sin(tm*11.9)*span(tm,.05,.22,.78,1.33)
  const stop=dead?ramp(u,.36,.91):0
  const ease=(1-stop)*motion
  const free=1-(p.hold??0)
  const prone=p.recline!==undefined
  if(age){
    p.breath=(.89+.31*sin(p.t*(1.16+seed)+offset)+.09*pulse)*ease+.19
    p.shift!+=ease*(build*.16+.17*beat)*(prone?.14:free)
    p.tilt=(p.tilt??0)+ease*(offset-.5)*.24
    p.dip+=ease*((age-44)*.002+.046*sin(p.t*1.6+offset))
    const gesture=motion*(1-ramp(u,-.19,.18))
    p.spare=p.spare??.42
    switch(wait){
      case 'count':p.look-=.4*gesture;p.dip+=.19*gesture;p.gesture!+=.17*pulse*gesture;break
      case 'guard':p.spare+=.39*gesture;p.lean!+=.064*gesture;p.dip+=.14*gesture;break
      case 'tap':p.spare+=.12*pulse*gesture;p.extend=.29*beat*gesture;break
      case 'read':p.dip+=.27*gesture;p.look= mix(p.look,-.15*side+.14*beat,gesture);p.spare+=.18*gesture;break
      case 'call':p.dip-=.26*gesture;p.gesture!+=.32*gesture;p.look+=.47*beat*gesture;break
      case 'anchor':p.lean!+=.056*gesture*free;p.shift!-=.14*side*gesture*free;break
      case 'sing':p.dip-=.24*beat*gesture;p.tilt+=.09*gesture;p.breath+=.21*beat*gesture;break
      case 'reach':p.gesture!+=.13*gesture;p.extend=(p.extend??0)+.64*gesture;break
      case 'watch':p.look+=gesture*.49*side*beat;p.spare+=.27*gesture;break
    }
    const a=span(u,-.047,.204+.12*seed,.37+.18*seed,.91+.21*seed)*motion
    const b=ramp(u,.13,.51+.38*offset)*motion
    const c=span(u,.33,.56+.22*offset,.8+.24*offset,1.51+.23*seed)*motion
    if(dead){
      switch(loss){
        case 'snap':p.look-=.77*a*side;p.dip-=.37*a;p.tilt+=.43*b*side;break
        case 'flatten':p.collapse!+=.23*b*(prone?.1:1);p.lean!+=.27*a;p.dip+=.16*b;break
        case 'slam':p.tilt-=.34*a*side;p.lean!-=.5*a;p.spare+=.42*c;break
        case 'drown':p.dip-=.61*a;p.spare+=.45*a;p.look-=.31*c;p.lean!-=.14*b;break
        case 'drop':p.gesture!+=.54*b;p.spare+=.45*b;p.collapse!+=.24*b;p.tilt+=.26*b;break
        case 'choke':p.gesture!+=.48*a;p.spare+=.56*a;p.dip-=.48*a;p.tilt+=.16*c;break
        case 'burn':p.look+=.67*a*side;p.gesture!+=.64*a;p.spare+=.48*a;break
        case 'drain':p.lean!+=.173*b;p.look-=.63*b*side;p.spare-=.48*c;break
        case 'stop':p.spare+=.52*a;p.tilt-=.37*b;p.gesture!-=.44*b;p.breath*=1-b;break
        case 'freeze':p.flinch!+=.21*sin(u*39)*a;p.shift!+=.06*sin(u*26)*a;p.spare+=.51*b;break
        case 'hang':p.dip-=.9*b;p.collapse!*=1-b;p.gesture!+=.47*a;break
        case 'pierce':p.lean!-=.28*a;p.dip-=.42*a;p.spare+=.43*c;p.look+=.31*c;break
        case 'charge':p.lean!-=.24*a;p.tilt+=.22*sin(u*31)*a;p.flinch!+=.5*a;break
        case 'wind':p.look+=.78*a*side;p.tilt+=.47*b;p.shift!-=.42*b;break
        case 'bite':p.dip-=.62*a;p.extend=.8*c;p.look+=.44*c;break
        case 'echo':p.breath+=.51*a;p.tilt+=.3*c;p.spare-=.35*b;break
      }
    }else if(result){
      switch(rescue){
        case 'pass':p.extend=.83*c;p.gesture!+=.09*a;p.look-=.24*c;break
        case 'polish':p.spare+=.33*c;p.gesture!+=.28*a;p.tilt+=.089*sin(17*u)*c;break
        case 'pull':p.lean!-=.18*a;p.shift!+=.24*c*side;p.gesture!+=.32*a;break
        case 'climb':p.gesture!+=.53*a;p.spare+=.42*c;p.dip-=.29*a;break
        case 'knock':p.gesture!+=.17*sin(15*u)*c;p.dip+=.07*sin(15*u)*c;break
        case 'jump':p.collapse!+=.24*a;p.lean!+=.17*c;p.spare+=.47*c;break
        case 'breath':p.dip-=.26*a;p.breath+=.68*c;p.lean!-=.071*c;break
        case 'point':p.extend=.91*c;p.look+=.57*c*side;p.dip+=.22*c;break
        case 'wipe':p.gesture!+=.44*a;p.spare+=.38*c;p.tilt+=.26*a;break
        case 'return':p.extend=.58*a;p.gesture!+=.29*c;p.spare+=.31*c;p.dip+=.31*c;break
        case 'fold':p.spare+=.38*c;p.gesture!+=.19*c;p.look+=.31*a;break
        case 'sign':p.spare+=.44*a;p.gesture!+=.28*b;p.extend=.64*c;break
        case 'listen':p.tilt+=.21*a;p.spare+=.33*c;p.look+=.51*c*side;break
        case 'bow':p.lean!+=.17*a;p.dip+=.32*c;p.spare-=.26*b;break
        case 'step':p.shift!+=.27*a*side;p.lean!+=.093*c;p.gesture!-=.32*c;break
        case 'turn':p.tilt+=.17*c;p.look+=.8*a*side;p.gesture!-=.19*a;break
        case 'play':p.spare+=.087*sin(17*u)*c;p.dip+=.14*a;p.gesture!+=.18*c;break
        case 'hide':p.gesture!-=.32*c;p.look+=.4*c*side;p.spare+=.15*b;break
        case 'kiss':p.gesture!+=.51*a;p.extend=.72*c;p.dip+=.24*a;break
        case 'beat':p.tilt+=.046*sin(10*u)*c;p.spare+=.22*sin(10*u)*c;p.dip+=.14*a;break
      }
    }
  }
  if(past.last!==null){
    const surprise=past.streak>=2&&past.last!==dead
    const recall=(1-ramp(u,.07,surprise?.87:.42))*motion
    const hand=p.gesture??0
    if(past.last){
      // A person who died twice still protects the wound for half a breath.
      p.spare=mix(p.spare??hand*.64,loss==='choke'||loss==='hang'?.97:.72,recall)
      p.look-=.37*side*recall
      p.dip+=.184*recall
      if(surprise&&result)p.breath!+=.55*span(u,.49,.79,.96,1.18)*motion
    }else{
      const greet=dead&&surprise?span(u,-.28,.071,.162,.31)*motion:0
      p.extend=(p.extend??0)+(.32*recall+.45*greet)*free
      p.dip-=.11*recall
      p.spare=(p.spare??hand*.64)+.38*greet
    }
  }
  if(id==='V028'||id==='V098'||id==='V084'){
    const display=1-ramp(u,.025,.29)*Number(dead)
    p.gesture=mix(p.gesture??.3,Math.min(.52,p.gesture??.3),display)
    p.extend=(p.extend??0)+.38*display
  }
  // A last attempt at the obstruction precedes the weight transfer.
  // Time relative to the sound cue, shared by live, replay and seeks.
  if(dead&&result&&id!=='V022'){
    const airway=loss==='choke'||loss==='hang'||loss==='drown'
    const crush=loss==='flatten'||loss==='slam'||loss==='drop'
    const fast=loss==='snap'||loss==='bite'||loss==='charge'||loss==='pierce'
    const nerve=loss==='charge'||loss==='freeze'
    const locked=prone||p.aerial!==undefined
    const weight=.97+.14*build+.19*seed
    const recoil=airway?.29:fast?.062:crush?.1:.15
    const fatigue=(airway?.84:fast?.31:crush?.43:.61)*weight
    const hit=span(u,-.024,recoil,recoil+.06,recoil+.29)*motion
    const claw=span(u,-.067,.14+.13*seed,.33+.17*seed,fatigue+.39)*motion
    const resist=span(u,.133,.27,.39,.79)*motion*motion
    const slack=ramp(u,fatigue*.74,fatigue+.49)
    const impact=span(u,fatigue+.12,fatigue+.28,fatigue+.301,fatigue+.53)*motion
    const pull=side*(seed>.52?1:-1)
    const strain=(.55+.45*cos((u-.17)*(nerve?52:airway?19:13)))*resist
    // The effort starts before the second outflow. The head tips back
    // on intake and comes forward as the shoulders give, never after rest.
    const beats=rhythm(id)
    const gasp=contraction(beats,u)*motion*(1-slack)
    const yieldHead=contraction(beats,u-.083)*motion*(1-slack)
    // Lea, Mina, Vera and Matilde have a constrained neck, suture,
    // needle or grip. Their own rig controls the physical recoil.
    const guided=id==='V001'||id==='V050'||id==='V057'||id==='V092'
    const resistance=locked||guided?0:free
    p.exhausted=slack
    p.look+=pull*((fast?.4:.18)*hit-.29*impact+.17*strain)
    p.tilt=(p.tilt??0)+pull*((fast?.54:.16)*hit+.077*strain+.31*slack)
    p.dip+=(crush?.29:airway?-.32:fast?-.35:-.13)*hit+.12*impact-.09*strain
    if(!prone){
      p.lean!+=(-.13*hit+.12*impact+.05*strain)*free
      p.shift!+=pull*(.27*hit-.24*impact+.15*strain)*free
      if(!locked&&loss!=='hang')p.collapse=Math.min(.57,p.collapse!+.091*slack+.028*impact)
      // On the narrow stance the right knee used to pass above the hip.
      // Absorb the last part of the drop without snapping at a hard limit.
      if(id==='V028'&&p.collapse!>.24)p.collapse=.24+.09*Math.tanh((p.collapse!-.24)/.09)
      if(id==='V028'||id==='V055'||id==='V057'||id==='V059'){
        p.sleeveR=ramp(u,.42,.714)
        // Only at full recoil does Vera's left hand cross the path of
        // the needle. Wait for its withdrawal on that side.
        p.sleeveL=id==='V057'&&motion===1?ramp(u,.57,.8):p.sleeveR
      }
    }
    p.dip+=resistance*(airway||loss==='burn'?.215:.122)*(yieldHead-gasp)
    p.tilt!+=resistance*pull*(.047*gasp-.018*yieldHead)
    p.lean!+=resistance*(.051*yieldHead-.029*gasp)
    const hang=loss==='hang'
    p.dip=mix(p.dip,hang?-.43:prone?.21:.51+.14*offset,slack)
    p.look=mix(p.look,pull*(.14+.27*seed),slack)
    // Keep the drawer clearances calibrated in castSupport.
    if(id!=='V078'){
      p.gesture=mix((p.gesture??0)+free*(.29*claw+.14*strain),prone?.39:.018,slack)
      p.spare=mix((p.spare??.34)+(airway?.49:.27)*claw-.17*strain,prone?.27:.025,slack)
      p.extend=mix((p.extend??0)+(airway?-.16:.18)*claw*free,0,slack)
    }
    p.flinch=(p.flinch??0)+(.29*hit+.23*strain+.117*gasp*resistance)*(1-slack)
    p.breath=((p.breath??1)+.51*claw+.27*strain+.63*gasp*resistance)*(1-slack)
    if(!prone){
      // Respect the last guided contact before the torso can turn away.
      const pinned=id==='V001'?.47:id==='V057'?.93:id==='V050'?.24:id==='V092'?.27:0
      const freed=ramp(u,pinned,pinned+(id==='V057'?.39:.127))*motion*free
      const [pitch,roll,turn,arm,other,delay]=yielding[loss]
      const pullTime=span(u,.006,.182+.08*offset,.29+.17*seed,.74+.16*build)*freed
      const uncoil=ramp(u,.18+.12*seed,.64+.24*offset)
      const buckle=span(u,.08,.37,.45,.83)
      const fatigueLag=delay*(.72+.41*offset)
      const keep=span(u,.19,.34,.45,fatigue+.52+Math.abs(fatigueLag))*freed
      p.roll=pull*roll*freed*(uncoil-.46*buckle+.14*impact)
      p.torsion=side*turn*freed*(buckle-.58*uncoil)
      p.lean!+=pitch*freed*(.54*buckle+uncoil)
      p.gesture!+=arm*pullTime+(fatigueLag<0?-fatigueLag*keep:0)
      p.spare!+=other*pullTime+(fatigueLag>0?fatigueLag*keep:0)
      // The leading shoulder takes the shock, then the forearm drops.
      p.extend!+=(crush?.44:nerve?.24:airway?-.14:.11)*pullTime
    }
  }
  // Lea is caught between the jaws. Keep the cervical base square
  // until the rails retract; only then does her full weight drop away.
  if(id==='V001'&&dead&&result){
    const pin=span(u,-.32,-.15,.42,.71)
    const snap=span(u,0,.058,.094,.21)*motion
    p.lean=mix(p.lean??0,.061-.02*snap,pin)
    p.shift=mix(p.shift??0,-.26,pin)
    p.look=mix(p.look,-.071+.12*snap,pin)
    p.dip=mix(p.dip,.135-.273*snap,pin)
    p.tilt=mix(p.tilt??0,.094*snap,pin)
    p.collapse=mix(p.collapse??0,.038*ramp(u,.18,.39),pin)
    p.gesture=mix(p.gesture??0,.388+.061*snap,pin)
    p.spare=mix(p.spare??0,.35,pin)
  }
  if(id==='V092'){
    // To withdraw the envelope she folds her elbow, pinching the flap.
    // On the other path the heart stops before the arm can pull it back.
    const recoil=dead?ramp(u,-.064,.049):0
    const offer=1-(dead?.24*recoil:.91*ramp(u,.04,.89))
    const beat=sin(p.t*3.67)*motion*(1-recoil)
    // When the letter has already slipped, the empty hand reaches after
    // the recipient. The fingers close too late and the elbow gives way.
    const appeal=dead?span(u,.387,.512,.552,.753)*motion:0
    const grasp=dead?span(u,.442,.565,.64,.87)*motion:0
    // Let her feel the beat before she believes the seal has held.
    // The hand turns palm-up under the envelope before sliding onto it.
    const lift=dead?0:ramp(u,.15,.78)
    const slide=dead?0:ramp(u,.77,1.067)
    const pinch=dead?0:ramp(u,1.067,1.238)
    const pulse=span((p.t+.17)%.85,0,.078,.115,.31)*motion
    const shape=dead?0:ramp(u,.49,.729)+pinch
    p.letter={offer,beat,appeal,grasp,lift,slide,shape,pulse:pulse*pinch,open:dead?ramp(u,.019,.202):0,limp:dead?ramp(u,.38,.77):0}
    p.spare=.23+(dead?.61*span(u,-.13,.052,.245,.66):.21*ramp(u,.12,.87))
    p.gesture=.22
    p.dip=mix(p.dip,.11+.16*(1-offer),dead?1-ramp(u,.1,.4):.59)
    if(!dead){
      const listen=span(u,.45,1.02,1.36,1.94)
      p.look=mix(p.look,.092,listen*.79)
      p.dip=mix(p.dip,.442+.022*pulse,listen*.88)
    }else{
      const stiff=ramp(u,.31,.52)
      p.look=mix(p.look,-.071,appeal*.82)
      p.dip-=.096*appeal
      p.collapse!*=stiff
      p.lean!*=.13+.87*stiff
    }
  }
  if(dead&&result){
    // He tries to show the warning one last time. Open the grasp before
    // the defensive reflex can lift the sheet in front of the eyes.
    if(earlyRelease(id)){
      const hold=span(u,-.41,-.135,.059,.243)
      const offer=id==='V095'?.61:id==='V045'?.53:.576
      // The burned patient's combined reflex can exceed twice the reachable
      // arm lift. Blend toward its physical limit before easing the grip,
      // otherwise the elbow reaches full extension in a single frame.
      const flinch=.22*(p.flinch??0)
      const lift=p.gesture??0
      p.gesture=mix(id==='V028'?Math.min(lift,1-flinch):lift,offer-flinch,hold)
      p.extend=mix(p.extend??0,.48,hold)
    }
    p.breath!*=1-stop
  }
  // Evaluate the extended arm as part of the authored pose. The exact
  // same rig is used on a seek, on a replay and when detaching the prop.
  if(!p.letter&&!prone&&pages.has(key)){
    const ext=p.extend??0
    const release=releaseDelay(p,key,earlyRelease(id),paper.has(key))
    const hold=result&&dead?1-ramp(u,release,release+.29):1
    p.extend=ext+hold*Math.max(0,.53-.56*ext)
  }
  if(id==='V043'&&result&&!dead){
    // Withdraw from the press, then lift the impression to eye level.
    // Hold through the reverse angle before returning the book to the chest.
    const offer=span(u,.12,.49,1.43,2.1)
    const turn=span(u,.48,.89,1.08,1.72)
    p.gesture=mix(p.gesture??0,.772+.154*turn-.22*(p.flinch??0),offer)
    p.extend=mix(p.extend??0,.316+.126*turn,offer)
    p.dip=mix(p.dip,.19-.154*turn,offer)
  }
  if(id==='V008')darioPose(p,u,result,dead)
  if(id==='V007')ettorePose(p,u,dead,motion)
  if(id==='V003')giulioPose(p,u,dead,result)
  if(id==='V004')samiraPose(p,u,dead,result,p.floor)
  if(id==='V005')guidoPose(p,u,result,dead)
  if(id==='V006')irenePose(p,u,dead,result)
  if(id==='V010')valerioPose(p,u,result,dead)
  if(id==='V009')nadiaPose(p,u,result,dead)
  if(id==='V011')claudiaPose(p,u,result,dead)
  if(id==='V012')ernestoPose(p,u,result,dead)
  if(id==='V014')youssefPose(p,u,result,dead)
  if(id==='V013')giadaPose(p,u,result,dead)
  if(id==='V002')martaPose(p,u,result,dead)
  return p
}
