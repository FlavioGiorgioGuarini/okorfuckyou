import { Mesh, Sphere, Vector3, type DataTexture } from 'three'
import { Ink, clamp, lerp, mix, pigment, plus, rng, smooth, type P } from './ink'
import { stitch } from './verdict'
import type { WorldState } from '../world'
import type { FacialMaterials } from './faceMaterial'
import type { FacePose } from './faceMotion'
import type { FacialRig } from './faceRig'
import { shackle } from './chains'

const {sin,cos,abs,min,max,PI}=Math
const wire=0,steel=1,plasma=2,clot=3,clear=4,shine=5
const advance=(a:P,d:number):P=>[a[0],a[1],a[2]+d]
const point=(i:number,top:boolean)=>(i+.5+(top?.081:-.081))/14
export const personAtStitch=Array.from({length:14},(_,i)=>stitch.indexOf(i))
export const sewnCount=(s:WorldState)=>s.phase==='intro'?14*clamp(s.progress):
  ['entry','menu','calibration'].includes(s.phase)?0:14
export function attachment(rig:FacialRig,i:number,top:boolean){
  return advance(rig.at(top?'AnchorTop':'AnchorBottom',point(i,top)),.012)
}

/** A single dynamic batch for the deforming thread, fluids and polished fittings. */
export class Tissues {
  readonly mesh:Mesh
  readonly anchors:P[]=[]
  private pen:Ink
  private gravity:P=[0,-1,0]

  constructor(noise:DataTexture,m:FacialMaterials) {
    this.pen=new Ink(pigment(noise,'INK'),32500)
    this.mesh=new Mesh(this.pen.geometry,m.details)
    this.mesh.frustumCulled=false
    this.mesh.geometry.boundingSphere=new Sphere(new Vector3(),3.6)
    this.mesh.castShadow=true
    this.mesh.receiveShadow=true
  }

  private temples(g:FacialRig,p:FacePose,old:number){
    const brush=this.pen
    const random=rng(21907)
    for(const dir of [-1,1]){
      const tag=dir<0?'L':'R'
      // Strands sprout irregularly from sockets that follow the brow muscles.
      for(let j=0;j<18;j++) {
        const u=(j+.38)/18
        const base=advance(g.at('Brow'+tag,u),.023)
        const height=.008+.025*random()-.013*u
        base[1]+=.024*(random()-.5)-.013
        const tip=plus(base,[dir*(.013+.018*random()),height*(1.3-1.6*u),.007])
        brush.stain=wire
        brush.line(base,tip,.002+.003*(1-u),.011+random()*.028,.0004)
      }
      for(const upper of [true,false]){
        const row=g.curve((upper?'EyeHigh':'EyeLow')+tag)
        for(let i=1;i<row.length;i++){
          const a=advance(row[i-1],.008),b=advance(row[i],.008)
          brush.stain=wire
          brush.tube(a,b,upper?.009:.006,.009,upper?.009:.006,4)
          if(!upper){
            brush.stain=clear
            brush.line(advance(a,.008),advance(b,.008),.0014,.086)
          }
        }
      }
      const open=1-g.skin.morphTargetInfluences![g.skin.morphTargetDictionary!['AU43_Blink_'+tag]]
      // A real rim catches the moving service lamp. No floating glints on
      // the eyeball when the lid closes or the head changes direction.
      if(open>.13) {
        const corner=g.at('EyeLow'+tag,dir<0?.93:.07)
        brush.stain=clear
        brush.tube(advance(corner,.011),advance(plus(corner,[.018*dir,.003,0]),.012),.008*open,.116,.015*open,8)
        const swell=.0045+.0061*p.crying+.003*p.act.press
        brush.stain=clear
        let a=advance(g.at('EyeLow'+tag,.109),.009)
        for(let n=1;n<=10;n++){
          const b=advance(g.at('EyeLow'+tag,.109+.078*n),.01)
          brush.tube(a,b,swell*open,.301+.101*Math.sin(n*.66),swell*.73*open,8)
          a=b
        }
      }
      const scarStart=dir<0?.224:.476
      let current=g.onSkin('scar'+tag,scarStart*dir,.936,.003)
      const width=.005+.007*p.warp
      for(let j=0;j<13;j++){
        const x=dir*(scarStart+(random()-.5)*.045+j*.0017)
        const y=.904-j*.031
        const next=g.onSkin('crack'+tag+j,x,y,.003)
        brush.stain=clot
        brush.line(current,next,width,p.level>=4?-.163:.033,width*.56)
        if(j%3===0) {
          const endpoint=g.onSkin('fork'+tag+j,x+dir*.082,y+.024,.004)
          brush.line(current,endpoint,.004,.046,.001)
        }
        if(j%3===1&&dir<0){
          brush.stain=steel
          const a=g.onSkin('stapleA'+j,x-.046,y-.012,.008)
          const b=g.onSkin('stapleB'+j,x+.036,y+.012,.008)
          brush.tube(a,b,.006,.56,.006,5)
          brush.disc(a,.009,.009,.031,6)
          brush.disc(b,.009,.009,.031,6)
        }
        current=next
      }
      const wet=p.level>=3 || p.crying>.044
      // Narrow tracks of dried serum descend from the load-bearing pins.
      for(const high of [true,false]){
        const x=high?.69:.641,y=high?.348:-.243
        let last=g.onSkin('wound'+tag+high,x*dir,y-.036,.054)
        const size=.21+.057*dir+(high?.06:0)
        for(let i=1;i<=9;i++){
          const v=i/9
          const next=g.onSkin('pinWound'+tag+high+i,
            dir*(x-.066*v+.016*sin(i*1.14+dir)),y-size*v,.043)
          brush.stain=clot
          brush.line(last,next,.016*(1-v)+.003,p.level>0?-.098:.009,.008*(1-v))
          last=next
        }
      }
      for(let k=0;k<4;k++){
        const u=.204+.139*k
        let here=advance(g.at('EyeLow'+tag,u),.016)
        for(let i=1;i<6;i++) {
          const x=dir*(.211+.061*k+i*.013+random()*.011)
          const y=.123-.045*i*(.8+.27*random())
          const next=g.onSkin('rain'+tag+k+'-'+i,x,y,.04)
          const fresh=wet && k===1 && p.level>=3
          brush.stain=fresh?plasma:wire
          if(wet)brush.tube(here,next,.005*(6-i)/5,fresh?-.41:.015,.004*(5-i)/5+.0004,4)
          here=next
        }
      }
      if(p.crying>.018){
        const start=g.at('EyeLow'+tag,.355)
        let prev=advance(start,.025)
        const dist=clamp((dir>0?1.13:1.47)*p.crying-.046*dir)
        const width=.0024+.0019*p.crying
        for(let n=0;n<10;n++){
          const q=g.onSkin('tear'+tag+n,dir*(.267+n*.013+.008*sin(n*1.173+dir)),.097-n*.041,.023)
          const k=clamp(dist*10-n)
          if(k<=0) break
          const next=lerp(prev,q,k)
          brush.stain=clear
          brush.tube(prev,next,width,.175,width*.88,5)
          prev=next
        }
        const bead=plus(prev,this.gravity,.012)
        brush.tube(prev,bead,.004,.205,.008,6)
        brush.tube(bead,plus(bead,this.gravity,.007),.008,.196,.001,6)
      }
    }
    if(p.scar>0 && old)for(let i=0;i<14;i++){
      if(!(old&(1<<i)))continue
      const x=(i-6.5)*.048
      const q=g.onSkin('memory'+i,x,.732,.005)
      brush.stain=wire
      brush.line(q,plus(q,[.012,.084,.013],p.scar),.008*p.scar,.061,.003)
    }
  }

  private sutures(g:FacialRig,s:WorldState,p:FacePose) {
    const brush=this.pen,count=sewnCount(s)
    const gravity=this.gravity
    const knots=Math.ceil(count)
    for(let j=0;j<knots;j++) {
      const index=personAtStitch[j]
      const random=rng(901+j*108)
      const a=attachment(g,j,true),b=attachment(g,j,false)
      const cut=(p.ruptured&(1<<j))!==0
      const recall=s.phase==='ending' ? s.recall===undefined
        ? Math.exp(-(((s.progress*14-index-.5)*2.1)**2)) : Number(index===s.recall) : 0
      const current=s.phase==='result'&&s.stage===index
      const time=p.cutAge
      const mark=current&&time>=0
      const pressure=current?smooth((time+.173)/.174)*(1-smooth(max(0,time)/.59)):0
      const snap=mark ? max(0,1-time/(s.reduced?1.06:.71))**3*(s.reduced?.12:1):0
      const tension=clamp(.32*p.grief+.46*p.jaw+.25*p.strain+.65*pressure+.374*Number(index<s.deaths+s.saves))
      if(pressure>0){
        const compression=.014*pressure
        a[1]-=compression;b[1]+=compression
        a[2]+=.017*pressure;b[2]+=.013*pressure
      }
      const fresh=cut && (current||index===s.deaths+s.saves-1)
      if(current&&!cut){
        brush.stain=clear
        const tighten=s.reduced?p.focus.heal:pressure
        const upper=g.at('Upper',point(j,true)),lower=g.at('Lower',point(j,false))
        for(const [anchor,lip] of [[a,upper],[b,lower]]){
          const q=advance(lerp(anchor,lip,.86*tighten),.013)
          brush.tube(anchor,q,.008*tighten,.66,.003*tighten,5)
        }
      }
      for(const anchor of [a,b]){
        const radius=.015+recall*.015+.006*Number(cut)
        brush.stain=cut?(fresh?plasma:clot):wire
        brush.disc(anchor,radius,radius*1.15,cut?-(fresh?.72:.22)-recall*.33:.012,8)
        brush.stain=recall?shine:wire
        brush.disc(advance(anchor,.004),radius*.51,radius*.61,recall?.96:.005,6)
      }
      if(!cut) {
        const k=smooth(count-j)
        const end=lerp(a,b,k)
        const sag=.044*(1-tension)+.008*sin(p.t*3.43+j)*p.micro
          +.012*sin(p.elapsed*19+j*.77)*p.attack.rattle
        const recoil=current?.13*snap+.026*p.tremor:0
        const center=plus(lerp(a,end,.49),[sag*.41,-sag*.27,(.109-.029*tension)*k+recoil])
        const m=advance(center,max(0,g.at('Upper',(j+.5)/14)[2]+.051-center[2]))
        let last=a
        brush.stain=wire
        for(let i=1;i<=5;i++){
          const f=i/5,point=lerp(lerp(a,m,f),lerp(m,end,f),f)
          brush.tube(last,point,.009,.008,.009,5)
          last=point
        }
        brush.tube(a,plus(a,[.022,.013,.016]),.009,.025,.004,5)
      } else {
        const arc=(.016+.014*p.level/5)*p.micro
        const v=sin(p.t*3.17+j+.24*p.breath)*arc
        const whip=index===2?.178:0
        const scarShift=index===6?-.034:index===10?.061:0
        const tornEnd=.019+.055*random()
        const q=plus(a,[.011+scarShift+v+(.091+whip)*snap,.012-tornEnd*.62+.163*snap,.039+.112*snap])
        const w=plus(b,[-.017-v+scarShift-(.079+whip)*snap,-tornEnd-.072*snap,.049])
        brush.stain=wire
        brush.tube(a,q,.008,.01,.004,5)
        brush.tube(b,w,.008,.01,.004,5)
        brush.stain=fresh?plasma:clot
        for(const [anchor,dir] of [[a,1],[b,-1]] as const) {
          const lip=g.at(dir>0?'Upper':'Lower',point(j,dir>0))
          // A shallow split immediately under the puncture, bending into
          // the vermilion. End below the lip rather than beyond the wet line.
          const edge=advance(lip,-.003)
          const gash=plus(lerp(anchor,edge,.57),[.011*(random()-.5)+.39*scarShift,.002,.003+.014*snap])
          const color=fresh?-.51:-.141
          const width=.004+.005*random()+.003*p.strain+.004*snap
          brush.tube(anchor,gash,.007,color,width,7)
          brush.tube(gash,edge,width,color,.002,7)
          for(let n=0;n<3;n++){
            const start=lerp(anchor,gash,.17+n*.24)
            const branch=plus(start,[(random()-.5)*.035,.007*dir,-.006])
            brush.line(start,branch,.002,color,.0004)
          }
        }
        // Gather at the lowest margin. Only selected cuts sustain a hanging
        // droplet. Neighbours merge onto the lip instead of forming a fringe.
        const pooled=(index===1||index===4||index===10||index===13)
        const stream=mark?smooth((time-.09)/.382):1
        const length=(pooled?.041+.049*random():.006+.012*random())*stream
        const bend=plus(advance(b,.005),[.009*sin(j),-.012,.001])
        const pull=index===10?.052*stream:0
        const drop=plus(plus(bend,gravity,length),[v*.39+pull+.014*p.attack.rattle,0,.005])
        brush.stain=fresh?plasma:clot
        brush.tube(b,bend,.011,fresh?-.47:-.14,.005,6)
        brush.tube(bend,drop,.005,fresh?-.41:-.11,.0015,6)
        if(pooled)brush.disc(drop,.003,.006,fresh?-.69:-.21,8)
        if(mark&&time<1.46&&!s.reduced){
          brush.stain=plasma
          const count=s.reaction?.pair?17:9
          const release=lerp(a,b,.51)
          for(let i=0;i<count;i++){
            const dt=clamp(time-i*.013)
            const speed=(s.reaction?.pair?1.26:.81)*(.83+.29*random())
            const v:P=[(random()-.5)*1.23*speed+scarShift*9,random()*.72,(.18+random()*.65)*speed]
            const at=plus(plus(release,v,dt),gravity,2.13*dt*dt)
            const size=.018*(1-dt)
            brush.tube(at,plus(at,v,size*1.23),size,-.67,size*.41,4)
          }
        }
      }
    }
    if(count>0 && count<14){
      const j=Math.floor(count),k=count-j
      const a=attachment(g,j,true), b=attachment(g,j,false), e=attachment(g,min(13,j+1),true)
      const tip=k<.7 ? lerp(a,b,smooth(k/.7)) : lerp(b,e,smooth((k-.7)/.3))
      tip[2]+=.16*abs(sin(k*PI/.7))
      const head=plus(tip,[.211*sin(k*PI*2),.34+.076*cos(k*2*PI),.314])
      brush.stain=steel
      brush.tube(tip,head,.002,.67,.015,8)
      brush.stain=shine
      brush.line(advance(tip,.006),advance(head,.016),.002,.86,.004)
      brush.disc(head,.024,.036,.83,8)
      brush.stain=wire
      brush.disc(advance(head,.004),.013,.019,.002,6)
      let last=head
      for(let n=1;n<14;n++){
        const f=n/13,now=plus(head,[sin(f*6+p.t*3)*f*.42,f*1.5,-f*.91])
        brush.tube(last,now,.008,.011,.008,4)
        last=now
      }
    }
    if(p.jaw>.079||s.event?.kind==='bite'){
      const surge=s.event?s.event.age-s.event.impact:-1
      const bite=s.event?.kind==='bite'
      const retract=clamp((surge+.101)/.14)
      for(const [u,limit,offset] of [[.157,.19,.021],[.554,.324,-.049],[.794,.214,.024]]){
        const a=advance(g.at('Upper',u),.006)
        const b=advance(g.at('Lower',u+offset),.006)
        const d=Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
        const tension=smooth((d-limit+.043)/.112)
        const tear=bite?max(retract,tension):tension
        const k=smooth((d-.057)/.11)*(1-.18*tear)
        const shear=s.reaction?.dead&&s.stage===10?.061*p.amount:0
        const mid=plus(plus(lerp(a,b,.41+.078*sin(p.t*1.32+u*5)),gravity,.018+.022*tension),
          [.009*cos(p.t*3.1+u)+shear+.026*p.attack.rattle,0,.004])
        brush.stain=clear
        const color=.175+.035*sin(5*p.t+u)
        const neck=k*(1-tear)*.00072
        const curve=(x:number)=>lerp(lerp(a,mid,x),lerp(mid,b,x),x)
        const top=curve(.47-.408*tear)
        const low=curve(.47+.431*tear)
        for(const [root,end,t] of [[a,top,0],[b,low,1]] as const){
          const arc=curve(t===0?.241-.212*tear:.74+.211*tear)
          brush.tube(root,arc,.0022*k,color,neck+.00041,5)
          brush.tube(arc,end,neck+.00041,color,neck+.00023,5)
        }
        const bead=k*(.00082+.0026*tear)
        brush.disc(top,bead,bead*1.3,color,6)
        if(tear>0)brush.disc(low,bead*.87,bead*1.5,color,6)
        if(!s.reduced&&u===.554&&bite&&surge>0&&surge<.411){
          const drift=surge/.411
          const from=advance(lerp(a,b,.543),.04)
          const to=advance(g.at('AnchorBottom',.649),.017)
          const split=lerp(from,to,drift*drift)
          split[2]+=.061*sin(PI*drift)
          brush.disc(split,.002,.0034,color,7)
        }
      }
    }
  }

  draw(g:FacialRig,s:WorldState,p:FacePose,gravity:Vector3){
    this.gravity=gravity.toArray()
    this.pen.clearInk()
    for(let i=0;i<4;i++)this.anchors[i]=shackle(g,i,this.pen)
    this.temples(g,p,s.previousMask??0)
    this.sutures(g,s,p)
    this.pen.finish()
  }

  release(){
    this.pen.material.dispose()
    this.mesh.geometry.dispose()
  }
}
