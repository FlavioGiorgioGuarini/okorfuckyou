import { BufferAttribute, type DataTexture } from 'three'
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

// Smooth render-space joints only. All joints share one coefficient so that
// fingertips and knuckles move together and a fast gesture stays responsive.
export function followGlove(previous:P[],target:P[],dt:number,tracked:boolean):P[] {
  if(previous.length!==target.length || !Number.isFinite(dt) || dt<=0 || dt>=.2) return target
  let rate=15
  if(tracked) {
    let peak=0
    for(let i=0;i<target.length;i++){
      const a=previous[i], b=target[i]
      const dx=a[0]-b[0], dy=a[1]-b[1], dz=a[2]-b[2]
      peak=Math.max(peak,dx*dx+dy*dy+dz*dz)
    }
    const motion=clamp((Math.sqrt(peak)-.003)/.065)
    rate=14+58*motion*motion*(3-2*motion)
  }
  const weight=-Math.expm1(-dt*rate)
  return target.map((p,i)=>lerp(previous[i],p,weight))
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
  for(let n=0;n<3;n++) {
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

export function rigGlove(p:P[],aspect:number):P[] {
  const up=axisOf(sub(p[9],p[0]),[0,1,0])
  const normal=axisOf(cross(sub(p[5],p[17]),up),[0,0,1])
  const across=axisOf(cross(up,normal),[1,0,0])
  const curl:P=normal[2]<0 ? [-normal[0],-normal[1],-normal[2]] : normal
  const q:P[]=[]
  q[9]=[...p[9]]
  q[0]=plus(q[9],up,-.147)
  q[1]=plus(q[0],axisOf(sub(p[1],p[0]),across),.072)
  q[5]=plus(plus(q[9],across,.040),up,-.006)
  q[13]=plus(plus(q[9],across,-.039),up,-.012)
  q[17]=plus(plus(q[9],across,-.073),up,-.032)
  for(let finger=0;finger<5;finger++) {
    const start=finger*4+1
    let previous=up
    for(let segment=0;segment<3;segment++) {
      const i=start+segment
      let d=axisOf(sub(p[i+1],p[i]),previous)
      const dot=d[0]*previous[0]+d[1]*previous[1]+d[2]*previous[2]
      // A folded fingertip can be inferred straight back through its proximal joint.
      if(segment && dot<-.55) {
        const tangent=axisOf(plus(d,previous,-dot),curl)
        d=unit(plus(plus([0,0,0],previous,-.55),tangent,Math.sqrt(1-.55*.55)))
      }
      q[i+1]=plus(q[i],d,bones[finger][segment])
      previous=d
    }
  }
  const span=magnitude(sub(p[4],p[8]))
  if(span<.06) {
    const blend=smooth((.06-span)/.036)
    const center=lerp(q[4],q[8],.5)
    const direction=axisOf(sub(q[3],q[7]),across)
    pinch(q,1,lerp(q[4],plus(center,direction,.016),blend))
    pinch(q,5,lerp(q[8],plus(center,direction,-.016),blend))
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

// Only during the cutscene, frame the tracked fingertips around a narrative contact.
export function directedGlove(points:P[],dir:number,c:Shot):P[] {
  const grip=c.hold, reach=c.reach
  const out=c.escape || (c.reverse ? 1 : 0)
  const stage=grip||reach||out||c.echo
  if(!stage) return points
  const script=glovePose(undefined,1.77,dir,0)
  const goal:P=c.echo ? [dir*.61,-.218,.004]
    : out ? [dir*.65,-.90,0]
    : grip ? [dir*.19,.027,.004] : [dir*.197,.092+.067*c.bite,.002]
  const blended=points.map((p,i)=>{
    const follow=sub(p,points[0]), pose=sub(script[i],script[0])
    const offset=lerp(pose,follow,.22)
    if(i>=5) offset[1]+=(reach?.024:c.echo?.012:0)*((i-1)%4)
    return lerp(p,plus(goal,offset),stage)
  })
  // Solve the blended directions once more, then pin to the scripted wrist.
  // The return stroke can take the whole rig beyond the edge of the frame.
  const solved=rigGlove(blended,2)
  const shift=sub(blended[0],solved[0])
  return solved.map(joint=>plus(joint,shift))
}

function sketch(p:Ink,points:P[],side:number) {
  const wrist=points[0], axis=unit(sub(points[9],wrist))
  const across=unit(sub(points[5],points[17]))
  const normal=unit(cross(across,axis))
  const size=clamp(Math.hypot(...sub(points[5],points[17]))/.115,.81,1.24)
  const base=plus(wrist,axis,.032*size)
  const left=plus(base,across,.054*size),right=plus(base,across,-.061*size)
  const palm=[left,points[2],points[5],points[9],points[13],points[17],right]
  p.stain=.267
  const center=lerp(wrist,points[9],.57)
  for(let i=0;i<palm.length;i++) {
    const a=palm[i],b=palm[(i+1)%palm.length]
    const h=(i===1?.018:.023)*size
    const l=plus(a,normal,h),r=plus(b,normal,h)
    const m=plus(a,normal,-h),n=plus(b,normal,-h)
    p.tri(l,r,plus(center,normal,.041*size),.97)
    p.tri(m,n,plus(center,normal,-.041*size),.98)
    p.quad(l,r,n,m,.89)
    if(i>1 && i<6) {
      p.tube(plus(a,axis,-.014),b,.022*size,.96)
    }
  }
  // Wrist wrap, cuff seams and first-person sleeve.
  const below:P=[wrist[0]+side*.16,-.71,-.063]
  p.stain=.046
  p.tube(below,wrist,.106,.76,.054*size,9)
  p.tube(plus(wrist,axis,-.026),plus(wrist,axis,.048),.057*size,.94,.068*size,10)
  p.tube(plus(wrist,axis,-.021),plus(wrist,axis,-.014),.058*size,.28,.059*size,10)
  p.tube(plus(wrist,axis,-.012),plus(wrist,axis,-.003),.061*size,.97,.061*size,10)
  for(let i=0;i<5;i++){
    const j=i*4+1
    const width=[.023,.0195,.0201,.019,.016][i]*size
    for(let k=0;k<3;k++){
      const a=points[j+k], b=points[j+k+1],dir=unit(sub(b,a))
      const w=width*(1.09-.12*k)
      const A=plus(a,dir,-w*.44), B=plus(b,dir,w*.21)
      p.stain=.375+.207*k+.025*i
      p.tube(A,B,w,.995,w*.94,8)
      if(k<2) {
        p.tube(plus(b,dir,-.0052),b,w*1.03,.69,w*1.02,8)
        p.tube(b,plus(b,dir,.0068),w*1.035,.98,w*.88,8)
      } else {
        p.stain=1
        const tip=plus(b,dir,w*.78)
        p.tube(B,tip,w*.94,.98,w*.59,8)
        p.tube(tip,plus(b,dir,w*1.05),w*.59,.93,0,8)
      }
    }
  }
}

export class Gloves extends Ink {
  readonly cuffs: [P,P]=[[0,0,0],[0,0,0]]
  private left:P[]=[]
  private right:P[]=[]
  private tracked=[false,false]
  constructor(noise:DataTexture) {
    super(pigment(noise,'GLOVE'),14700)
    // Fix the stains to the glove's surface before tracking deforms it.
    for(const dir of [-1,1]) sketch(this,glovePose(undefined,1.77,dir,0),dir)
    this.finish()
    const vertices=this.geometry.getAttribute('position')
    const uv=new BufferAttribute(new Float32Array(this.geometry.drawRange.count*2),2)
    for(let i=0;i<uv.count;i++)
      uv.setXY(i,vertices.getX(i)+.29*vertices.getZ(i),vertices.getY(i)+.63*vertices.getZ(i))
    this.geometry.setAttribute('restUV',uv)
  }
  draw(s:Pick<WorldState,'deaths'|'phase'|'time'|'dt'|'reduced'|'hands'|'introId'|'event'>,aspect:number,cut?:Shot) {
    this.visible=s.phase!=='entry' && (s.phase!=='intro' || s.introId===10)
    if(!this.visible) {
      // Re-enter without the previous run's pose.
      this.left.length=this.right.length=0
      this.tracked.fill(false)
      this.cuffs[0].fill(0);this.cuffs[1].fill(0)
      return
    }
    this.material.uniforms.gore.value=gloveMask(s.deaths)
    this.clearInk()
    for(const dir of [-1,1]) {
      const first=dir<0
      const hand=s.hands.find(h=>h.side===(first?'left':'right'))
      const target=glovePose(hand,aspect,dir,s.reduced ? 0 : s.time)
      const previous=first?this.left:this.right
      const i=first ? 0 : 1
      const from=!hand&&this.tracked[i] ? rigGlove(previous,aspect) : previous
      this.tracked[i]=!!hand
      const points=followGlove(from,target,s.dt,!!hand)
      if(first) this.left=points
      else this.right=points
      const displayed=hand||cut ? rigGlove(points,aspect) : points
      let rendered=cut ? directedGlove(displayed,dir,cut) : displayed
      const e=s.event
      if(e&&e.kind!=='calm'){
        const u=e.age-e.impact
        const rise=smooth(1+u/(s.reduced?.73:e.rush))
        const reach=e.kind==='double'?rise*(1-smooth((u-2.31)/1.69)):
          e.kind==='palms'?rise*(1-smooth((u-.61)/1.75)):
          e.kind==='reverse'?smooth(e.age/1.53)*(1-smooth((u-2.9)/2.59)):0
        if(reach>0){
          const goal:P=[dir*Math.min(aspect*.37,e.kind==='double'?.396:e.kind==='palms'?.498:.227),
            e.kind==='double'?-.158:e.kind==='palms'?-.228:-.184-.41*smooth((u+.15)/.15)*(1-smooth((u-.39)/1.9)),.008]
          const rest=glovePose(undefined,aspect,dir,0)
          const grip=e.kind==='reverse'?smooth((e.age-.5)/1.2)*(1-smooth((u-1.42)/2.2)):0
          rendered=rendered.map((joint,k)=>{
            const q=sub(rest[k],rest[0])
            if(k>=5){
              const j=(k-1)%4
              q[1]-=grip*.021*j*j
              q[2]+=grip*.018*j
            }
            return lerp(joint,plus(goal,q),reach)
          })
        }
      }
      const wrist=this.cuffs[i]
      wrist[0]=rendered[0][0];wrist[1]=rendered[0][1];wrist[2]=rendered[0][2]
      sketch(this,rendered,dir)
    }
    this.finish()
  }
}
