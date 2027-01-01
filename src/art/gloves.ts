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
    return lerp(p,plus(goal,offset),stage)
  })
  // Solve the blended directions once more, then pin to the scripted wrist.
  // The return stroke can take the whole rig beyond the edge of the frame.
  const solved=rigGlove(blended,2)
  const shift=sub(blended[0],solved[0])
  return solved.map(joint=>plus(joint,shift))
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

function sketch(p:Ink,points:P[],side:number) {
  const wrist=points[0], axis=unit(sub(points[9],wrist))
  const across=unit(sub(points[5],points[17]))
  const size=clamp(Math.hypot(...sub(points[5],points[17]))/.115,.81,1.24)
  const palm=loft(p)
  const elbow:P=[wrist[0]+side*.115,-.79,-.063]
  const forearm=unit(sub(wrist,elbow))
  p.stain=.038
  palm(elbow,forearm,across,.092,.081,.55)
  const arc=plus(wrist,unit(plus(axis,forearm)),-.062*size)
  palm(lerp(elbow,arc,.51),forearm,across,.076,.064,.63)
  palm(lerp(elbow,arc,.86),forearm,across,.061,.049,.74)
  palm(arc,unit(plus(axis,forearm)),across,.054,.044,.78)
  for(const [h,w,d,l,tip] of [
    [-.043,.051,.041,.72,.28],[-.037,.055,.043,.47,-.22],
    [-.033,.061,.049,.76,-.8],[-.029,.062,.05,.97,0],[-.026,.061,.048,.97,.66],
    [-.023,.055,.043,.69,.58],[-.014,.054,.041,.93,-.2],[-.009,.055,.042,.97,.22],
    [-.003,.053,.04,.82,.4],[.003,.054,.042,.93,-.24],[.018,.054,.041,.99,.14],
    [.039,.059,.044,.97,-.11],[.068,.071,.044,.965,-.02],[.096,.078,.04,.99,.07],
    [.119,.077,.033,.96,.16],[.134,.068,.025,.91,.65],[.145,.052,.007,.76,1.8]
  ]){
    p.stain=.05+.22*smooth(h/.1)
    const c=plus(plus(wrist,axis,h*size),across,.004*Math.sin(h*21))
    palm(c,axis,across,w*size,d*size,l,.064,.005*Math.cos(h*95)+.011*smooth(h/.076),tip,.009*size*smooth(h/.068)*(1-smooth((h-.067)/.062)))
  }
  for(let i=0;i<5;i++){
    const j=i*4+1
    p.stain=.293
    const knuckle=points[j]
    const root=lerp(knuckle,plus(wrist,axis,i?.073:.036),i?.56:.9)
    const cushion=loft(p), bridge=unit(sub(knuckle,root))
    const breadth=size*[.031,.024,.024,.023,.019][i]
    cushion(root,bridge,across,breadth*.73,breadth*.76,.87)
    cushion(lerp(root,knuckle,.71),bridge,across,breadth,breadth*1.03,.96)
    cushion(knuckle,bridge,across,breadth*.91,breadth*.9,.94,.045,0,.32)
    cushion(plus(knuckle,bridge,.007),bridge,across,.002,.003,.94,.02,0,1.3)
    finger(p,points.slice(j,j+4),i?across:axis,[.023,.0194,.0198,.0189,.016][i]*size,.968)
  }
}

export class Gloves extends Ink {
  readonly cuffs: [P,P]=[[0,0,0],[0,0,0]]
  private left:P[]=[]
  private right:P[]=[]
  private tracked=[false,false]
  private smooth=new BufferAttribute(new Float32Array(31680*3),3)
  private index=0
  override clearInk(){super.clearInk();this.index=0}
  override tri(a:Sample,b:Sample,c:Sample,col:number){
    for(const pt of [a,b,c])this.smooth.setXYZ(this.index++,...pt.surface!)
    super.tri(a,b,c,col)
  }
  override finish(){super.finish();this.smooth.needsUpdate=true}
  constructor(noise:DataTexture) {
    super(pigment(noise,'GLOVE'),31680)
    this.geometry.setAttribute('section',this.smooth)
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
        const reach=e.kind==='double'?rise*(1-smooth((u-2.31)/1.69)):
          e.kind==='palms'?rise*(1-smooth((u-.61)/1.75)):
          e.kind==='reverse'?smooth(e.age/1.53)*(1-smooth((u-2.9)/2.59)):0
        if(reach>0){
          const goal:P=[dir*Math.min(aspect*.37,e.kind==='double'?.396:e.kind==='palms'?.498:.227),
            e.kind==='double'?-.158:e.kind==='palms'?-.398+.027*dir:-.184-.41*smooth((u+.15)/.15)*(1-smooth((u-.39)/1.9)),.008]
          const rest=glovePose(undefined,aspect,dir,0)
          const grip=e.kind==='reverse'?smooth((e.age-.5)/1.2)*(1-smooth((u-1.42)/2.2)):0
          rendered=rendered.map((joint,k)=>{
            const q=sub(rest[k],rest[0])
            if(k>=5){
              const j=(k-1)%4
              if(e.kind==='palms'){
                q[0]+=dir*(.012*j-.033)*smooth((u+.04)/.28)
                q[1]-=.012*j*smooth((u+.03)/.32)
              }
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
