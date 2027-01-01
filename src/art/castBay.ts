import {CylinderGeometry,Mesh,MeshStandardMaterial,Vector3} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {reactionTiming} from '../reactions'
import type {WorldState} from '../world'
import {servicePose} from './places'
import {ramp,span,wardrobe,type Pose} from './castMotion'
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
 [ .47,.129,.85,.23,.23,.41]
] as const

/** The witness on the outboard side of the footway remains bound to the
 * deck. The appliance slides into place before the hand closes on it. */
export function wardPose(s:WorldState,deck:number):Pose{
  const id=s.stage
  const socket=servicePose(s)
  const side=Math.sign(socket.sx)
  const [offset,bow,hand,force,drop,attention]=blocking[id]
  const seed=wardrobe[id][9]
  const t=s.time
  const age=s.shotAge??(s.phase==='result'?s.progress*3.5:t)
  const result=s.phase==='result',dead=result&&s.torn.includes(id)
  const u=result?age-reactionTiming(id,dead):-8
  const calm=s.reduced?.32:1
  const alert=span(u,-.19,.06,.24,.81)
  const tremor=calm*span(u,0,.052,.09,.43)*sin(21*u)
  const fall=dead?ramp(u,.094,.92+seed*.41):0
  const relief=result&&!dead?ramp(u,-.034,.84):0
  const brace=id===1?1:.54+.34*seed
  const weight=sin(t*(.67+seed*.13)+seed*13)*.11
  const listen=span((t+seed*3.72)%6.3,1.1,1.73,2.14,3.54)
  const shift=offset+.36*alert*side*calm+weight+.28*side*relief-.26*side*fall
  const gaze=mix(-.43,attention,listen)*(1-relief)
  // Shared world-space target. The wrist releases before the carriage moves.
  const hold=id===1?(result?1-ramp(u,dead?-.08:.19,dead?.21:.73):ramp(age,.78,1.34)):0
  const action=mix(hand,.19,fall)+.17*alert-.094*relief
  const pose:Pose={
    t,x:side*(id===1?2.384:id===2?2.534:2.869+.088*seed),floor:deck,z:id===1?-5.43:-5.68-.24*seed,
    yaw:id===1?.06:-side*(.097+.14*seed),travel:0,pace:0,brace,shift,
    dip:bow-.14*listen-.24*relief+.62*fall-.16*alert*calm+.09*tremor,
    lean:.042+.034*seed+.41*fall+.054*relief-.23*force*alert*calm,
    look:side*(gaze+.42*fall-.43*relief+.27*alert*calm+.11*tremor),
    hold,target:id===1?filterGrip(s):undefined,focus:.78+.19*alert,
    opacity:result?1-ramp(age,dead?2.11:2.49,3.18):ramp(age,.14,.67),
    gesture:action,lateral:side,collapse:drop*fall,flinch:alert*calm,breath:1+.16*cos(t+seed),quiet:calm
  }
  if(id===1&&dead){
    // The current flattens his shoulder under the flange before the knees
    // give out. No second approach, no residual pull on the freed grip.
    const hit=span(u,-.047,.212,.34,1.169)
    pose.x+=.26*hit
    pose.z+=.128*hit
    pose.lean!-=.134*hit
    pose.dip+=.215*hit
    pose.look-=.52*hit
    pose.gesture!+=.47*hit
  }
  if(id===2){
    const lift=1-ramp(u,dead?.027:.31,dead?.56:1.26)
    pose.floor=deck+lift*(.438+.032*sin(t*1.72))
    pose.aerial=lift
    pose.hold=lift
    pose.target=new Vector3(2.779,pose.floor+3.214,-5.534)
    pose.look=.239-.62*relief
    pose.dip=.109+.32*fall
  }
  if(id===3||id===11){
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
    pose.gesture=drawer?.83-.38*fall:.38+.24*alert
    pose.collapse=.017*fall
    pose.shift=.098*shift
  }
  return pose
}
