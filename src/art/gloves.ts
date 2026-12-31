import { BufferAttribute, type DataTexture } from 'three'
import { Ink, clamp, cross, lerp, pigment, plus, sub, unit, type P } from './ink'
import type { Hand } from '../tracking'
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

function place(hand:Hand|undefined,aspect:number,sign:number,t:number):P[] {
  const edge=Math.max(.194,aspect*.5-.134)
  if(!hand || hand.points.length!==21) {
    const off= Math.cos(t*2.7+sign)*.013
    return rest.map(([x,y,z]) => [sign*(edge-.024-x-.32*y),-.411+y+off,z])
  }
  const lm=hand.points
  // MediaPipe gives Z in units of image width. Keep depth to preserve foreshortening.
  const rel=lm.map<P>(p=>[(p.x-lm[9].x)*4/3,lm[9].y-p.y,(lm[9].z-p.z)*4/3])
  const length=Math.hypot(...rel[0]) + Math.hypot(...sub(rel[5],rel[17]))
  const scale=clamp(.268/Math.max(.04,length),.25,4)
  const x = clamp((lm[9].x-.5)*aspect*1.04,-edge,edge)
  const y = clamp((.5-lm[9].y)*.73-.109,-.287,.165)
  return rel.map(q=>plus([x,y,0],q,scale))
}

// Only during the cutscene, frame the tracked fingertips around a narrative contact.
function direct(points:P[],dir:number,c:Shot):P[] {
  const grip=c.hold, reach=c.reach
  const out=c.escape || (c.reverse ? 1 : 0)
  const stage=grip||reach||out||c.echo
  if(!stage) return points
  const script=place(undefined,1.77,dir,0)
  const goal:P=c.echo ? [dir*.61,-.218,.004]
    : out ? [dir*.65,-.90,0]
    : grip ? [dir*.19,.027,.004] : [dir*.148,.092+.067*c.bite,.002]
  return points.map((p,i)=>{
    const follow=sub(p,points[0]), pose=sub(script[i],script[0])
    const offset=lerp(pose,follow,.22)
    if(reach && i>=5) offset[1]+=.024*(i%4)
    if(c.echo && i>=5) offset[1]+=.012*(i%4)
    return lerp(p,plus(goal,offset),stage)
  })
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
  private left:P[]=[]
  private right:P[]=[]
  constructor(noise:DataTexture) {
    super(pigment(noise,'GLOVE'),14700)
    // Fix the stains to the glove's surface before tracking deforms it.
    for(const dir of [-1,1]) sketch(this,place(undefined,1.77,dir,0),dir)
    this.finish()
    const vertices=this.geometry.getAttribute('position')
    const uv=new BufferAttribute(new Float32Array(this.geometry.drawRange.count*2),2)
    for(let i=0;i<uv.count;i++)
      uv.setXY(i,vertices.getX(i)+.29*vertices.getZ(i),vertices.getY(i)+.63*vertices.getZ(i))
    this.geometry.setAttribute('restUV',uv)
  }
  draw(s:Pick<WorldState,'deaths'|'phase'|'time'|'dt'|'reduced'|'hands'>,aspect:number,cut?:Shot) {
    this.visible=s.phase!=='entry' && s.phase!=='intro'
    if(!this.visible) return
    this.material.uniforms.gore.value=gloveMask(s.deaths)
    this.clearInk()
    for(const dir of [-1,1]) {
      const first=dir<0
      const hand=s.hands.find(h=>h.side===(first?'left':'right'))
      const target=place(hand,aspect,dir,s.reduced ? 0 : s.time)
      const prev=first?this.left:this.right
      const ease=1-Math.exp(-Math.max(s.dt,.001)*(hand?34:15))
      const points=prev.length===21?target.map((p,i)=>lerp(prev[i],p,ease)):target
      if(first) this.left=points
      else this.right=points
      sketch(this,cut ? direct(points,dir,cut) : points,dir)
    }
    this.finish()
  }
}
