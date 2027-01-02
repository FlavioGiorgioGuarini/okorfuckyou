import {Vector3,type PerspectiveCamera} from 'three'
import {people} from '../story'
import {catalogue} from '../campaign'
import {injury} from './trauma'
import {reactionTiming} from '../reactions'
import type {WorldState} from '../world'
import type {Player} from './castMotion'
import {smooth} from './ink'

// Lateral distance inwards, relative camera height, reach, focal ratio,
// seat of the actor in frame and time held past the accent. The hand,
// cable, hose or passing object motivates the open side of the shot.
const bearings=[
  [1.2,.39,1.9,1.99,.23,1.31], // Lea
  [.62,.28,2.13,1.91,.13,1.49],
  [1.52,.28,1.98,1.65,.145,1.46],
  [.38,1.21,1.58,2.02,-.18,1.36], // Ivo
  [1.01,.18,2.08,1.57,.14,1.41],
  [.93,.57,1.86,1.95,.13,1.37],
  [1.22,-.31,2.05,1.94,.18,1.46],
  [1.08,.32,1.95,1.64,.18,1.24],
  [.91,.54,1.93,2.03,.13,1.52],
  [1.07,.26,2.08,1.93,.19,1.32],
  [1.14,-.28,1.95,1.97,.2,1.45],
  [1.21,1.19,1.43,1.98,-.23,1.47], // Bruno
  [1.19,.25,2.13,1.55,.14,1.39],
  [1.16,.22,1.82,2.18,.13,1.55],
  [.38,.13,2.13,1.72,.035,1.55],
  [1.32,.19,1.76,1.74,.19,1.47] // inboard sightline past the sliding drawers
] as const

/** Keep the stitch in view for its entire release. Only the interval
 * between the shock and the return to the tunnel uses the reverse angle.
 * No tween across the rails. Derive the pose from the audio playhead, so
 * pauses, a lost context and replay do not change the cut. */
export function witnessWindow(s:WorldState){
  if(s.phase!=='result'||s.reduced)return
  const i=s.stage,dead=s.torn.includes(i)
  const age=s.shotAge??3.5*s.progress
  const u=age-reactionTiming(i,dead)
  // Cut just before the punch so the two pads and the last resistance are visible.
  const id=people[i].id
  // Leave the sound and suture on their exact clocks. Let the audience see
  // the resisting movement before the first pulse, including both clamps.
  const start=dead?(id==='V078'?-.29:id==='V092'?-.34:id==='V022'?-.47:id==='V050'?-.36:id==='V057'?-.32:id==='V001'?-.162:-.128):.514
  const end=Math.min(bearings[people[i].wardId][5],(dead?2.055:2.41)-reactionTiming(i,dead))
  if(u<start||u>end)return
  return {dead,t:smooth((u-start)/(end-start))}
}

const aim=new Vector3()
const torso=new Set<string>(catalogue.filter(p=>injury(p.id).joint==='ribcage').map(p=>p.id))
export function witnessLens(s:WorldState,camera:PerspectiveCamera,actor?:Player){
  const cut=witnessWindow(s)
  if(!cut||!actor?.frame.visible)return false
  const {dead,t}=cut
  const person=people[s.stage]
  const ward=person.wardId
  const angle=ward===3&&person.id==='V024'?5:ward===11&&person.id!=='V078'?15:
    ward===3&&person.id==='V028'?14:ward
  // Look just past Bruno's raised forearm as the drawer retracts.
  const [offset,height,reach,focal,seat]=angle===11&&dead
    ?[-1.19,1.51,0.91,2.22,-0.23]
    :bearings[angle]
  aim.set(0,.086,.061)
  actor.joints.head.bone.localToWorld(aim)
  const d=Math.sign(aim.x)
  // A chest wound needs room below the chin. In the two high-armed
  // wards move across the forearm instead of drifting behind the fist.
  const chest=dead&&torso.has(person.id)&&angle!==11&&angle!==3
  const sideStep=chest&&(angle===8||angle===6||angle===5)
  // Stay inside the overhead service rail throughout the recoil, including
  // the brief upward kick when the watch slips from the palm.
  const inside=person.id==='V062'||person.id==='V060'
  const turn=inside?.32-.12*t:sideStep?-.46+.22*t:dead?-.19*t:.21*t
  camera.position.set(aim.x-d*(offset+turn),aim.y+height+(dead?.3*t:-.12*t),aim.z+reach+(dead?.25:-.23)*t)
  camera.lookAt(aim)
  camera.rotateZ(d*(dead?.058:-.019)*t)
  camera.updateProjectionMatrix()
  const p=camera.projectionMatrix.elements
  const framing=focal*(angle===3?1.09:angle===11?1.12:angle===2?1.22:1.32)
  const lens=chest?framing*(sideStep?.78:.88):framing
  p[0]*=lens;p[5]*=lens
  p[8]=-seat*d*Math.min(1,camera.aspect*.72)
  p[9]=chest?-.323-.069*Math.sin(Math.PI*t):angle===2?-.077+.093*t:-.195+(dead?.19:-.045)*t
  if(person.id==='V092'&&dead){
    // Leave room for the wax to break before easing in to the last look.
    const u=(s.shotAge??3.5*s.progress)-reactionTiming(s.stage,true)
    const close=smooth((u-.15)/.41)
    const rise=smooth((u-.51)/.61)
    const magnification=.95+.192*close-.257*rise
    p[0]*=magnification
    p[5]*=magnification
    p[9]+=.072*close-.106*rise
  }
  if(person.id==='V036'){
    const u=(s.shotAge??3.5*s.progress)-reactionTiming(s.stage,dead)
    // Keep his eyes in the top of the frame as the packet hits the floor.
    const follow=dead?smooth((u-.183)/.46):0
    p[0]*=.91-.54*follow
    p[5]*=.91-.54*follow
    p[8]+=.18*d
    p[9]-=dead?.11+.61*follow:.112
  }
  if(person.id==='V085'&&dead){
    // Widen from the face to include the first bounce of the mask.
    const follow=smooth(((s.shotAge??3.5*s.progress)-reactionTiming(s.stage,true)-.31)/.5)
    p[0]*=1-.54*follow
    p[5]*=1-.54*follow
    p[9]+=.49*follow
  }
  if(person.id==='V057'){
    p[0]*=.9
    p[5]*=.9
    p[8]+=d*(dead?.18:.71/camera.aspect)
    p[9]-=dead?.045:.175
  }
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  return true
}
