import {Vector3,type PerspectiveCamera} from 'three'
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
  [1.16,.22,1.82,2.18,.13,1.55]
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
  const start=dead?.135:.514
  const end=Math.min(bearings[i][5],(dead?2.055:2.41)-reactionTiming(i,dead))
  if(u<start||u>end)return
  return {dead,t:smooth((u-start)/(end-start))}
}

const aim=new Vector3()
export function witnessLens(s:WorldState,camera:PerspectiveCamera,actor?:Player){
  const cut=witnessWindow(s)
  if(!cut||!actor?.frame.visible)return false
  const {dead,t}=cut
  // Look just past Bruno's raised forearm as the drawer retracts.
  const [offset,height,reach,focal,seat]=s.stage===11&&dead
    ?[-1.19,1.51,0.91,2.22,-0.23]
    :bearings[s.stage]
  aim.set(0,.086,.061)
  actor.joints.head.bone.localToWorld(aim)
  const d=Math.sign(aim.x)
  const turn=dead?-.19*t:.21*t
  camera.position.set(aim.x-d*(offset+turn),aim.y+height+(dead?.3*t:-.12*t),aim.z+reach+(dead?.25:-.23)*t)
  camera.lookAt(aim)
  camera.rotateZ(d*(dead?.058:-.019)*t)
  camera.updateProjectionMatrix()
  const p=camera.projectionMatrix.elements
  const framing=focal*(s.stage===3?1.09:s.stage===11?1.12:s.stage===2?1.22:1.32)
  p[0]*=framing;p[5]*=framing
  p[8]=-seat*d*Math.min(1,camera.aspect*.72)
  p[9]=s.stage===2?-.077+.093*t:-.195+(dead?.19:-.045)*t
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  return true
}
