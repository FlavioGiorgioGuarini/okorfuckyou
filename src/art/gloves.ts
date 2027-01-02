import { Matrix4, Mesh, Quaternion, Vector3, type DataTexture, type ShaderMaterial } from 'three'
import { GloveSkin } from './gloveSkin'
import { Ink, clamp, cross, lerp, pigment, plus, smooth, sub, unit, type P } from './ink'
import { validLandmarks, type Hand } from '../gesture'
import type { WorldState } from '../world'

import { gloveMask } from './verdict'
import type { Shot } from './cinema'

const rest: P[] = [
  [0,0,0],
  [.052,.052,.013],[.087,.094,.035],[.102,.124,.047],[.112,.148,.053],
  [.046,.143,.001],[.053,.201,.015],[.061,.234,.044],[.062,.236,.069],
  [.006,.148,0],[.008,.206,.014],[.014,.235,.051],[.018,.228,.076],
  [-.035,.135,.002],[-.046,.185,.021],[-.039,.201,.053],[-.032,.186,.078],
  [-.069,.111,.008],[-.087,.146,.021],[-.079,.166,.043],[-.068,.154,.064],
]

export function glovePose(hand:Hand|undefined,aspect:number,sign:number,t:number):P[] {
  const edge=Math.max(.194,aspect*.5-.134)
  if(!hand || !validLandmarks(hand.points, hand.aspect)) {
    const off= Math.cos(t*2.7+sign)*.013
    return rest.map(([x,y,z]) => [sign*(edge-.024-x-.32*y),-.411+y+off,z])
  }
  const lm=hand.points
  // First establish the shape in camera coordinates. The viewport ratio
  // determines the anchor on screen, never the proportions of the fingers.
  const sensor=hand.aspect ?? 1
  const rel=lm.map<P>(p=>[(p.x-lm[9].x)*sensor,lm[9].y-p.y,(lm[9].z-p.z)*sensor])
  const length=Math.hypot(...rel[0]) + Math.hypot(...sub(rel[5],rel[17]))
  // Keep the full set of tracked joints inside the frame even with a wide thumb.
  let left=0,right=0,bottom=0,top=0
  for(const [x,y] of rel){
    left=Math.min(left,x);right=Math.max(right,x)
    bottom=Math.min(bottom,y);top=Math.max(top,y)
  }
  const pad=.048
  const scale=Math.min(clamp(.268/Math.max(.04,length),.25,4),
    Math.max(.01,aspect-2*pad)/Math.max(.001,right-left),(1-2*pad)/Math.max(.001,top-bottom))
  const x=clamp(clamp((lm[9].x-.5)*aspect*1.04,-edge,edge),-aspect/2+pad-left*scale,aspect/2-pad-right*scale)
  const y=clamp(clamp((.5-lm[9].y)*.73-.109,-.287,.165),-.5+pad-bottom*scale,.5-pad-top*scale)
  return rel.map(q=>plus([x,y,0],q,scale))
}

// Adaptive low-pass in render space only. The palm follows translation and
// rotation as a unit. Relative movement can open the cutoff for one digit
// without releasing sensor noise on four stationary fingertips.
export function followGlove(previous:P[],target:P[],dt:number,tracked:boolean):P[] {
  if(previous.length!==target.length || !Number.isFinite(dt) || dt<=0 || dt>=.2) return target
  // A tracked palm and the idle pose can have opposite handedness in
  // projection. Align their finger order before blending, otherwise all
  // four fingers cross the centre of the palm during reacquisition.
  const facing=(v:P[])=>cross(sub(v[5],v[17]),sub(v[9],v[0]))
  const a=facing(previous),b=facing(target)
  // When turning naturally through edge-on the palm retains its depth.
  // Reflect only on a sudden reversal, never at the zero of the projection.
  if(a[2]*b[2]<0 && a[0]*b[0]+a[1]*b[1]+a[2]*b[2]<0) {
    const source=tracked?previous:target
    const vertical=unit(sub(source[9],source[0]))
    const lateral=unit(cross(vertical,[0,0,1]))
    const aligned=source.map(p=>{
      const delta=sub(p,source[9])
      return plus(p,lateral,-2*(delta[0]*lateral[0]+delta[1]*lateral[1]))
    })
    if(tracked)previous=aligned
    else target=aligned
  }
  if(!tracked){
    const weight=-Math.expm1(-dt*15)
    return target.map((p,i)=>lerp(previous[i],p,weight))
  }
  const error=(i:number)=>{
    const a=previous[i], b=target[i]
    const dx=a[0]-b[0], dy=a[1]-b[1], dz=a[2]-b[2]
    return dx*dx+dy*dy+dz*dz
  }
  const fast=125*Math.max(1,1/(60*dt))
  const weight=(peak:number)=>-Math.expm1(-dt*(14+(fast-14)*smooth((Math.sqrt(peak)-.0025)/.019)))
  const palm=Math.max(error(0),error(1),error(5),error(9),error(13),error(17))
  const base=weight(palm)
  const result=[lerp(previous[0],target[0],base)]
  for(let i=1;i<21;i+=4){
    const flex=weight(Math.max(palm,error(i+1),error(i+2),error(i+3)))
    for(let j=i;j<i+4;j++)result.push(lerp(previous[j],target[j],j===i?base:flex))
  }
  return result
}

type Slots=[Hand|undefined,Hand|undefined]
function trackedPose(hand:Hand){
  if(!validLandmarks(hand.points,hand.aspect))return false
  for(let i=1;i<=20;i++){
    const a=hand.points[i],b=hand.points[i%4===1?0:i-1]
    // A duplicated joint has no direction. Don't feed a fallback bone
    // vector to the live renderer as though it had been seen.
    if((a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2<1e-8)return false
  }
  return true
}
// The gesture gate owns screen order. The two meshes instead follow an
// anatomical hand across the midline, even if the detector reorders input.
export function gloveSlots(hands:Hand[],prior:Slots):Slots{
  const [a,b]=hands.filter(trackedPose)
  if(!a)return [undefined,undefined]
  const distance=(h:Hand,k:Hand)=>{
    let d=0
    for(const i of [0,5,9,17]){
      const p=h.points[i],q=k.points[i]
      d+=(p.x-q.x)**2+((p.y-q.y)/(h.aspect??1))**2
    }
    return d*.25
  }
  const slot=(h:Hand)=>h.anatomy==='Left'?0:h.anatomy==='Right'?1:undefined
  const x=slot(a),y=b?slot(b):undefined
  if(!b||distance(a,b)<.00001){
    const cost=(i:number)=>prior[i]?distance(a,prior[i]!):.04
    const left=cost(0),right=cost(1)
    const selected=x??(Math.abs(left-right)<.0005||Math.min(left,right)>.09?Number(a.side==='right'):Number(left>right))
    return selected?[undefined,a]:[a,undefined]
  }
  if(x!==y)return (x===0||y===1)?[a,b]:[b,a]
  const diff=(i:number)=>prior[i]?distance(a,prior[i]!)-distance(b,prior[i]!):0
  const shift=diff(0)-diff(1)
  return (Math.abs(shift)<.0005?a.side==='left':shift<0)?[a,b]:[b,a]
}

// Relative projected size from two rigid palm spans, independent of finger
// extension. This is a visual scale estimate, not a metric depth reading.
export function gloveScale(hand:Hand){
  const d=(i:number,j:number)=>{
    const a=hand.points[i],b=hand.points[j]
    return Math.hypot(a.x-b.x,(a.y-b.y)/(hand.aspect??1),a.z-b.z)
  }
  return clamp(.65+1.5*(d(0,9)+d(5,17)),.81,1.21)
}

// Canonical glove lengths in viewport-height units, from thumb to little finger.
// Detection controls joint directions, not the physical length of each phalanx.
const bones = [
  [.053,.042,.032], [.063,.038,.032], [.069,.043,.033],
  [.064,.041,.031], [.049,.032,.026],
]
const magnitude=(v:P)=>Math.hypot(...v)
const axisOf=(v:P,fallback:P)=>magnitude(v)>.0001 ? unit(v) : fallback

function pinch(chain:P[],root:number,goal:P) {
  const base=chain[root], segments=bones[(root-1)/4]
  // Short backward/forward passes restore pad contact while fixing the knuckle.
  for(let n=0;n<9;n++) {
    chain[root+3]=goal
    for(let i=2;i>=0;i--) {
      const j=root+i
      chain[j]=plus(chain[j+1],axisOf(sub(chain[j],chain[j+1]),[0,-1,0]),segments[i])
    }
    chain[root]=base
    for(let i=0;i<3;i++) {
      const j=root+i
      chain[j+1]=plus(chain[j],axisOf(sub(chain[j+1],chain[j]),[0,1,0]),segments[i])
    }
  }
}

export function rigGlove(p:P[],aspect:number,palmSide?:number,mode:'free'|'fist'|'hook'='free'):P[] {
  const up=axisOf(sub(p[9],p[0]),[0,1,0])
  const normal=axisOf(cross(sub(p[5],p[17]),up),[0,0,1])
  const across=axisOf(cross(up,normal),[1,0,0])
  const curl:P=(palmSide??normal[2])<0 ? [-normal[0],-normal[1],-normal[2]] : normal
  const q:P[]=[]
  q[9]=[...p[9]]
  q[0]=plus(q[9],up,-.147)
  // Opposition moves the thumb base out of the flat metacarpal plane.
  q[1]=mode==='fist'?plus(plus(plus(q[0],across,.073),up,.055),curl,.023)
    :plus(plus(q[0],across,.066),up,.046)
  q[5]=plus(plus(q[9],across,.040),up,-.006)
  q[13]=plus(plus(q[9],across,-.039),up,-.012)
  q[17]=plus(plus(q[9],across,-.073),up,-.032)
  for(let finger=0;finger<5;finger++) {
    const start=finger*4+1
    let previous=up
    for(let segment=0;segment<3;segment++) {
      const i=start+segment
      let d=axisOf(sub(p[i+1],p[i]),previous)
      if(i===1)d=unit(plus(d,across,Math.max(0,.88-(across[0]*d[0]+across[1]*d[1]+across[2]*d[2]))*2))
      const dot=d[0]*previous[0]+d[1]*previous[1]+d[2]*previous[2]
      // A folded fingertip can be inferred straight back through its proximal joint.
      if(segment && dot<-.07) {
        const tangent=axisOf(plus(d,previous,-dot),curl)
        d=unit(plus(plus([0,0,0],previous,-.07),tangent,Math.sqrt(1-.07*.07)))
      }
      q[i+1]=plus(q[i],d,bones[finger][segment])
      previous=d
    }
  }
  // A fist viewed head on collapses the tips into the palm in the camera.
  // Infer flexion from the three folded fingers together, independently of
  // the verdict. Recover depth and seat the thumb against the curled index.
  const projected=(i:number)=>{
    const d=sub(p[i+3],p[i])
    return d[0]*up[0]+d[1]*up[1]+d[2]*up[2]
  }
  const flex=mode==='fist'?1:smooth((.075-Math.max(projected(5),projected(13),projected(17)))/.076)
  if(flex>0){
    // Let the middle finger fold with a fist. An outstretched middle
    // finger keeps its live landmarks, even while the others are hidden.
    const middle=mode==='hook'?0:mode==='fist'?1:flex*smooth((.075-projected(9))/.076)
    const thumb=mode==='free'&&palmSide!==undefined?flex*smooth((.149-magnitude(sub(p[4],p[9])))/.048):flex
    for(const f of [1,2,3,4,0]){
      const amount=f===2?middle:f===0?thumb:flex
      if(!amount)continue
      const root=1+4*f
      const grip=mode==='fist'
      // Each digit keeps its own measured flexion. The short fifth ray
      // meets its web earlier than the index, middle and ring fingers.
      const bend=grip?clamp((-.024-projected(root))*2.5,-.038,.038):0
      const lift=grip?clamp((projected(1)-.1)*1.6,-.03,.024):0
      const angles=!grip?[.64,2.35,3.68]:f===4?[.68,2.55,3.59]:[1.04,2.71,3.76]
      for(let j=0;j<3;j++){
        const i=root+j
        const a=f ? angles[j]+bend+(f-1)*.012 : 0
        const aim=f ? plus(plus(plus([0,0,0],up,Math.cos(a)),curl,Math.sin(a)),across,(f-2)*.034)
          :grip ? plus(plus(plus([0,0,0],across,[.37,-.5,-.94][j]),up,[.65,.68,.34][j]+lift),curl,[.82,.67,.39][j])
          : plus(plus(plus([0,0,0],across,[.31,-.26,-.88][j]),up,[.12,.51,.28][j]),curl,[1,1.05,.51][j])
        const d=axisOf(lerp(unit(sub(q[i+1],q[i])),unit(aim),amount),unit(aim))
        const offset=sub(plus(q[i],d,bones[f][j]),q[i+1])
        for(let k=i+1;k<=root+3;k++)q[k]=plus(q[k],offset)
      }
    }
  }
  const span=magnitude(sub(p[4],p[8]))
  if(span<.06&&flex<1) {
    const blend=smooth((.06-span)/.036)*(1-flex)
    // Close the pads on opposing tangents. The tracked midpoint remains the
    // target, constrained to the common reach of the two digit chains.
    const delta=sub(lerp(q[4],q[8],.5),q[0])
    const project=(v:P)=>delta[0]*v[0]+delta[1]*v[1]+delta[2]*v[2]
    const center=plus(plus(plus(q[0],across,clamp(project(across),.11,.128)),up,
      clamp(project(up),.132,.146)),curl,clamp(project(curl),-.03,.042))
    const direction=axisOf(plus(up,across,-.14),up)
    const thumb=lerp(q[4],plus(center,direction,-.017),blend)
    const index=lerp(q[8],plus(center,direction,.013),blend)
    // Select the outward bending branch of the IK solution, rather than a
    // zigzag of the thumb when the two fingertips coincide in the camera.
    q[2]=lerp(q[2],plus(plus(lerp(q[1],thumb,.46),across,.019),up,-.026),blend)
    q[3]=lerp(q[3],plus(thumb,direction,-.032),blend)
    q[6]=lerp(q[6],plus(plus(q[5],up,.052),across,.026),blend)
    q[7]=lerp(q[7],plus(plus(index,up,.028),across,-.015),blend)
    pinch(q,1,thumb)
    pinch(q,5,index)
    const gap=sub(q[8],q[4]),length=magnitude(gap)
    if(length<.0302){
      const shift=axisOf(gap,direction),delta=(.0302-length)*.5
      pinch(q,1,plus(q[4],shift,-delta))
      pinch(q,5,plus(q[8],shift,delta))
    }
  }
  // The sleeve can continue outside the view. Keep the fingertip caps visible.
  let dx=0,dy=0
  for(const [x,y] of q) {
    const edge=aspect*.5-.045
    dx=clamp(x+dx,-edge,edge)-x
    dy=clamp(y+dy,-.455,.455)-y
  }
  if(dx||dy) for(const joint of q){
    joint[0]+=dx
    joint[1]+=dy
  }
  return q
}

// Use a wrist frame, not screen coordinates. A palm facing the player can
// turn by half a revolution during a contact. A Cartesian blend would sweep
// the four fingers through each other at the halfway point.
function wristFrame(p:P[]){
  const up=new Vector3(...unit(sub(p[9],p[0])))
  const normal=new Vector3(...sub(p[5],p[17])).cross(up).normalize()
  const across=new Vector3().crossVectors(up,normal)
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(across,up,normal))
}
function moveHand(from:P[],to:P[],k:number){
  if(k<=0)return from
  if(k>=1)return to
  const start=wristFrame(from),end=wristFrame(to)
  const roll=start.clone().slerp(end,k)
  start.invert();end.invert()
  const q:P[]=[lerp(from[0],to[0],k)]
  const a=new Vector3(),b=new Vector3()
  const openingRing=magnitude(sub(from[4],from[8]))<.055
  let bendA=0,bendB=0
  const unfold=(v:Vector3,prior:number)=>{
    const angle=Math.atan2(v.z,v.y)
    return angle+Math.PI*2*Math.round((prior-angle)/(Math.PI*2))
  }
  for(let i=1;i<=20;i++){
    const parent=i%4===1?0:i-1
    a.fromArray(sub(from[i],from[parent])).applyQuaternion(start)
    b.fromArray(sub(to[i],to[parent])).applyQuaternion(end)
    const length=a.length()*(1-k)+b.length()*k
    if(i>5&&parent&&!(i<=8&&openingRing)){
      // A fingertip folded into the palm can pass 180 degrees. Unwrap
      // against the preceding bone to open the finger at its own hinge.
      bendA=unfold(a,bendA)
      bendB=unfold(b,bendB)
      const flexion=bendA+(bendB-bendA)*k
      const lateral=clamp((a.x*(1-k)+b.x*k)/length,-1,1)
      const radial=Math.sqrt(1-lateral*lateral)
      a.set(lateral,radial*Math.cos(flexion),radial*Math.sin(flexion))
    }else{
      bendA=bendB=0
      a.lerp(b,k)
      if(a.lengthSq()<1e-10)a.copy(b)
    }
    a.setLength(length).applyQuaternion(roll)
    q.push(plus(q[parent],a.toArray()))
  }
  return q
}

// Only during the cutscene, frame the tracked fingertips around a narrative contact.
export function directedGlove(points:P[],dir:number,c:Shot):P[] {
  const grip=c.hold, reach=c.reach
  const out=c.escape || (c.lost?smooth((c.t-12.31)/1.31):0)
  const stage=Math.max(grip,reach,out,c.echo)
  const brace=smooth((c.t-8.8)/1.66)
  const impact=smooth((c.t-12.15)/.264)
  if(!stage) return points
  const script=glovePose(undefined,1.77,dir,0)
  const goal:P=c.echo ? [dir*.61,-.218,.004]
    : out&&!reach ? [dir*.65,-.90,0]
    : grip ? [dir*.19,.027,.004] : [dir*(.197+.188*brace+.081*impact),.018-.089*brace-.068*impact-.85*out+.017*dir,.002]
  const blended=points.map((p,i)=>{
    const follow=sub(p,points[0]), pose=sub(script[i],script[0])
    const offset=lerp(pose,follow,.22)
    if(i>=5) offset[1]+=(reach?.024:c.echo?.012:0)*((i-1)%4)
    if(i>0&&reach){
      const j=Math.max(0,((i-1)%4)-.05)
      const flex=brace*smooth((c.t-9.16-.17*Math.floor((i-1)/4))/.64)
      offset[1]-=flex*j*j*.013
      offset[2]+=flex*j*.014
      offset[0]+=dir*(.024*flex-.013*impact)*j
    }
    return plus(goal,offset)
  })
  // Solve the blended directions once more, then pin to the scripted wrist.
  // The return stroke can take the whole rig beyond the edge of the frame.
  // The hooked middle finger has a prescribed contact with the lip.
  const solved=rigGlove(blended,2,undefined,'hook')
  const shift=sub(blended[0],solved[0])
  return moveHand(points,solved.map(joint=>plus(joint,shift)),stage)
}

// A section is oriented in the moving palm frame. Transport the side
// vector around the bent knuckle so the seam cannot flip at a right angle.
const circle=Array.from({length:14},(_,j)=>[Math.cos(j*Math.PI/7),Math.sin(j*Math.PI/7)])
type Sample = P & {surface?:P}
function loft(p:Ink) {
  let last:Sample[]=[],tangent:P|undefined
  return (origin:P,axis:P,across:P,width:number,depth:number,light:number,lip=0,tilt=0,round=0,pad=0)=>{
    const y=unit(cross(axis,tangent??across))
    const x=tangent=unit(cross(y,axis))
    const ring=circle.map(([u,v],j)=>{
      const fold=Math.sin(j*3.4+origin[2]*8)
      const offset=tilt*u+.00036*fold
      // The material gathers towards the two seams under compression.
      const gather=Math.min(.00079,width*.061)*fold*Math.abs(round)*Math.abs(u)
      const seam=j===0||j===7?.00043:0
      // Continuous thenar roll on the thumb side and a smaller ulnar ridge.
      const rise=pad*(.68*u+.4)*(.55+.45*Math.abs(v))
      const pt:Sample=plus(plus(plus(origin,x,u*(width+seam+pad*.26)),y,v*(depth+gather+rise)),axis,offset)
      pt.surface=unit(plus(plus([0,0,0],x,u*depth/width),plus(y,axis,0),v))
      pt.surface=unit(plus(pt.surface,axis,round))
      return pt
    })
    if(last.length)for(let i=0;i<circle.length;i++){
      const n=(i+1)%circle.length
      p.quad(last[i],ring[i],ring[n],last[n],light-(i===0||i===7?lip:0))
    }
    last=ring
  }
}

export function finger(p:Ink,bones:P[],axis:P,width:number,col:number,dye=true){
  const ring=loft(p)
  for(let i=0;i<3;i++){
    const a=bones[i],b=bones[i+1],dir=unit(sub(b,a))
    const w=width*(1.04-.105*i)
    const end=i===2?dir:unit(plus(dir,unit(sub(bones[i+2],b))))
    if(dye)p.stain=.36+.223*i
    if(!i){
      ring(plus(a,dir,-w*.82),dir,axis,w*.77,w*.61,col)
      ring(a,dir,axis,w*1.04,w*.91,col*.81,.05)
    }
    if(i>0){
      const base=unit(sub(a,bones[i-1])),compression=Math.hypot(...sub(dir,base))*.5
      ring(lerp(a,b,.173),dir,axis,w*.94,w*(.866-.12*compression),col*(.92-.13*compression),.058,0,-.17)
      ring(lerp(a,b,.24),dir,axis,w*.961,w*(.91+.038*compression),col*.99,.044,0,.19)
    }
    ring(lerp(a,b,.35),dir,axis,w*.949,w*.927,col*.97,.046)
    ring(lerp(a,b,.71),dir,axis,w*.96,w*.89,col,.052)
    if(i<2){
      ring(lerp(a,b,.89),end,axis,w,w*.90,col*.94,.04,.0007,-.15)
      ring(lerp(a,b,.94),end,axis,w*.967,w*.837,col*.82,.04,.0006,.25)
      ring(b,end,axis,w*.974,w*.888,col*.94,.04,0,-.16)
      ring(lerp(b,bones[i+2],.109),end,axis,w*.94,w*.86,col,.045,0,.12)
    }else{
      if(dye)p.stain=1
      ring(b,dir,axis,w*.88,w*.84,col,.05,0,.21)
      ring(plus(b,dir,w*.48),dir,axis,w*.73,w*.64,col,.04,0,.68)
      ring(plus(b,dir,w*.716),dir,axis,w*.43,w*.34,col,.04,0,1.7)
      ring(plus(b,dir,w*.79),dir,axis,.00005,.00005,col,.01,0,8)
    }
  }
}

// During the last reverse pull the fingers hook over the lip. Solve each
// phalanx from its metacarpal, with independent lag and opposing thumbs.
// Projected knuckles can move closer, bone lengths never change.
export function contactPose(dir:number,age:number,elapsed:number,soft=false,action:'reverse'|'palms'|'double'='reverse'){
  const glass=action==='palms'
  const brace=action==='double'
  const shift=dir<0?.089:0
  const flex=action==='reverse'?smooth((age-.45-shift)/1.26):0
  const spread=glass?smooth((elapsed+.04)/(soft?.54:.29)):0
  const strain=soft||brace?0:Math.sin(elapsed*13+.8*dir)*.033*smooth((elapsed+.3)/.27)*(1-smooth((elapsed-1.11)/1.08))
  const load=(1-smooth((elapsed-1.39-shift)/1.72))*flex
  const roll=brace?0:glass?.247-.166*spread+.014*dir:.219+dir*.083+.056*load+strain
  const up:P=[-dir*Math.sin(roll),Math.cos(roll),0]
  const across:P=[-dir*Math.cos(roll),-Math.sin(roll),0]
  const depth:P=[0,0,1]
  const point=(x:number,y:number,z:number)=>plus(plus(plus([0,0,0],up,y),across,x),depth,z)
  const hand:P[]=[[0,0,0]]
  for(let f=0;f<5;f++){
    const root=f*4+1
    const delay=[.31,.24,.093,0,.15][f]
    const lock=flex*(1-smooth((elapsed-1.21-delay-shift)/1.92))
    hand[root]=point([.066,.041,0,-.04,-.076][f],[.046,.141,.147,.135,.115][f],f===0?0:.002*(f-2)**2)
    for(let i=0;i<3;i++){
      const tilt=[.039,.29,.73][i]+(f-2)*.063+lock*[.53,1.56,2.1][i]+strain
      const axis=f===0 ? point([.97,.28,-.19][i]-[.055,.16,.34][i]*lock,[.39,.76,.62][i],.21+[.16,.52,.57][i]*lock)
        :point((2.31-f)*(.097+.061*spread)*(1-.53*lock),Math.cos(tilt),Math.sin(tilt))
      hand.push(plus(hand[root+i],unit(axis),bones[f][i]))
    }
  }
  return hand
}

export class Gloves extends Mesh<GloveSkin,ShaderMaterial> {
  readonly cuffs: [P,P]=[[0,0,0],[0,0,0]]
  private left:P[]=[]
  private right:P[]=[]
  private tracked=[false,false]
  private slots:Slots=[undefined,undefined]
  private built:P[][]=[[],[]]
  private live=false
  private aspect=0
  private palmSides=[1,-1]
  private fists=[false,false]
  constructor(noise:DataTexture){
    super(new GloveSkin(),pigment(noise,'GLOVE'))
    this.material.uniforms.palmSides={value:this.palmSides}
    this.frustumCulled=false
    for(const dir of [-1,1])this.geometry.hand(glovePose(undefined,1.77,dir,0),dir)
    this.geometry.end()
  }
  draw(s:Pick<WorldState,'deaths'|'phase'|'time'|'dt'|'reduced'|'hands'|'introId'|'event'>,aspect:number,cut?:Shot) {
    this.visible=s.phase!=='entry' && (s.phase!=='intro' || s.introId===10)
    if(!this.visible) {
      // Re-enter without the previous run's pose.
      this.left=[];this.right=[]
      this.live=false
      this.tracked.fill(false)
      this.slots=[undefined,undefined]
      this.cuffs[0].fill(0);this.cuffs[1].fill(0)
      return
    }
    this.material.uniforms.gore.value=gloveMask(s.deaths)
    const live=s.phase==='calibration'||s.phase==='menu'||s.phase==='play'
    if(live!==this.live||this.aspect!==aspect||s.dt<=0||s.dt>=.2){
      this.tracked.fill(false)
      this.built=[[],[]]
      this.slots=[undefined,undefined]
      this.left=[];this.right=[]
    }
    this.live=live
    this.aspect=aspect
    if(live)this.slots=gloveSlots(s.hands,this.slots)
    let visible=0
    this.geometry.begin()
    for(const dir of [-1,1]) {
      const first=dir<0
      const i=first ? 0 : 1
      const hand=live?this.slots[i]:s.hands.find(h=>h.side===(first?'left':'right')&&validLandmarks(h.points,h.aspect))
      const previous=first?this.left:this.right
      // Only a current detection may draw a live glove. Reacquire directly
      // at the measured pose, without travelling from the last known wrist.
      if(live&&!hand){
        this.tracked[i]=false
        this.cuffs[i].fill(0)
        this.built[i]=[]
        if(first)this.left=[]
        else this.right=[]
        this.geometry.skipHand()
        continue
      }
      visible|=1<<i
      const target=glovePose(hand,aspect,dir,s.reduced||s.phase==='replay' ? 0 : s.time)
      if(live&&hand){
        const depth=(gloveScale(hand)-1)*.65
        for(const p of target)p[2]+=depth
      }
      const from=!hand&&this.tracked[i] ? rigGlove(previous,aspect) : previous
      const points=live&&!this.tracked[i]?target:followGlove(from,target,s.dt,!!hand)
      // Camera landmarks are mirrored, but MediaPipe handedness is from
      // the unmirrored frame. Keep the anatomical side during a wrist roll.
      const facing=Math.sign(cross(sub(target[5],target[17]),sub(target[9],target[0]))[2])||-dir
      const side=hand?.face==='back'?-facing:hand?.face==='palm'?facing:
        hand?.anatomy==='Right'?-1:hand?.anatomy==='Left'?1:
        hand?.face==='edge'&&this.tracked[i]?this.palmSides[i]:-dir
      const fist=live&&!!hand?.fist
      const changedPose=this.palmSides[i]!==side||this.fists[i]!==fist
      this.palmSides[i]=side
      this.fists[i]=fist
      this.tracked[i]=!!hand
      if(first) this.left=points
      else this.right=points
      // Compare against the last *uploaded* pose. Slow movements accumulate
      // and become visible even if each individual sample is subpixel.
      const built=this.built[i]
      if(live&&!changedPose&&built.length&&points.every((p,k)=>
        Math.abs(built[k][0]-p[0])<.0005&&Math.abs(built[k][1]-p[1])<.0005&&Math.abs(built[k][2]-p[2])<.0005)){
        this.geometry.skipHand()
        continue
      }
      this.built[i]=points
      const displayed=rigGlove(points,aspect,live?side:undefined,fist?'fist':'free')
      let rendered=cut ? directedGlove(displayed,dir,cut) : displayed
      if(cut?.live){
        const t=cut.t,lower=(1-smooth((t-1.11)/1.21))+smooth((t-4)/.87)*(1-smooth((t-8.28)/1.18))
        if(lower>0){
          const y=Math.max(...rendered.map(v=>v[1]))
          const dx=dir*(dir<0&&t>4?.31:Math.min(aspect*.41,.58))-rendered[0][0]
          rendered=rendered.map(v=>plus(v,[dx,Math.min(0,(dir<0&&t>4?-.322:-.12)-y),0],lower))
        }
      }
      const e=s.event
      if(e&&e.kind!=='calm'){
        const u=e.age-e.impact
        const rise=smooth(1+u/(s.reduced?.73:e.rush))
        if(!e.final){
          const hit=rise*(1-smooth((u-.28)/.68))*(s.reduced?.15:1)
          const guard=glovePose(undefined,aspect,dir,s.time)
          rendered=rendered.map((joint,k)=>{
            const recoil=.011*Math.sin(u*19+dir)*Math.exp(-5*Math.max(0,u))
            const reflex=k===0?0:((k-1)%4)**2
            const bend=reflex*(.0028+.0023*Math.sin((k>>2)+e.seed*5.2))
            const aim=plus(guard[k],[-dir*.038+.14*recoil,(e.kind==='fall'?.135:.06)+recoil+.04*dir-bend,.5*bend])
            return lerp(joint,aim,hit*.82)
          })
          rendered=rigGlove(rendered,aspect)
        }
        // Lock the sleeve before the other arm enters. Start to follow
        // live input again only when the last finger has cleared the cuff.
        const meet=s.reduced?.66:.211
        const reach=e.kind==='double'?smooth(1+(u+meet)/(s.reduced?.92:.353))*(1-smooth((u-3.77)/1.37)):
          e.kind==='palms'?rise*(1-smooth((u-.61)/1.75)):
          e.kind==='reverse'?smooth(e.age/1.53)*(1-smooth((u-2.9)/2.59)):0
        if(reach>0){
          const goal:P=[dir*Math.min(aspect*.37,e.kind==='double'?.396:e.kind==='palms'?.498:.227),
            e.kind==='double'?-.158:e.kind==='palms'?-.398+.027*dir:-.184-.41*smooth((u+.15)/.15)*(1-smooth((u-.39)/1.9)),.008]
          if(e.kind==='reverse'||e.kind==='palms'||e.kind==='double'){
            const pose=contactPose(dir,e.age,u,s.reduced,e.kind)
            if(e.kind==='reverse')goal[1]+=.019*dir-.009*smooth((u-.33)/.49)
            rendered=moveHand(rendered,pose.map(joint=>plus(goal,joint)),reach)
          }
        }
      }
      // The foreground camera is orthographic. Size the whole glove about
      // the palm after IK so wrist, skin thickness and bones scale together.
      const pivot=rendered[9],scale=live?1+pivot[2]/.65:1
      if(scale>1){
        let dx=0,dy=0
        const edge=aspect*.5-.045
        for(const joint of rendered){
          const x=pivot[0]+(joint[0]-pivot[0])*scale
          const y=pivot[1]+(joint[1]-pivot[1])*scale
          dx=clamp(x+dx,-edge,edge)-x
          dy=clamp(y+dy,-.455,.455)-y
        }
        if(dx||dy)for(const joint of rendered){joint[0]+=dx;joint[1]+=dy}
      }
      const wrist=this.cuffs[i]
      for(let j=0;j<3;j++)wrist[j]=pivot[j]+(rendered[0][j]-pivot[j])*scale
      this.geometry.hand(rendered,dir,side,scale)
    }
    this.visible=visible!==0
    this.geometry.end(visible)
  }
}
