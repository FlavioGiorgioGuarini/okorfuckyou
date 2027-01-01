import { Mesh, Sphere, Vector3, type DataTexture } from 'three'
import { Ink, clamp, lerp, mix, pigment, plus, rng, smooth, sub, type P } from './ink'
import { innerMargin } from './faceAnatomy'
import { ligament,puncture,tornThread } from './faceThread'
import { stitch } from './verdict'
import type { WorldState } from '../world'
import type { FacialMaterials } from './faceMaterial'
import type { FacePose } from './faceMotion'
import type { FacialRig } from './faceRig'
import { shackle } from './chains'

const {sin,cos,abs,min,max,PI}=Math
const wire=0,steel=1,plasma=2,clot=3,clear=4,shine=5,skin=6,saliva=7,lowerFold=8,upperFold=9,meniscus=10,caruncle=11,lowerRoll=12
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
      const open=1-g.skin.morphTargetInfluences![g.skin.morphTargetDictionary!['AU43_Blink_'+tag]]
      const swell=(.0023+.0041*p.crying+.002*p.act.press)*open
      for(const upper of [true,false]){
        const row=g.curve((upper?'EyeHigh':'EyeLow')+tag)
        let inside=innerMargin(row[0],upper,0,open)
        // The rim turns inward to form the back face of the eyelid. Separate
        // the waterline from the lashes and let the two margins meet in a blink.
        for(let i=1;i<row.length;i++){
          const u=i/(row.length-1)
          const a=row[i-1],b=row[i]
          const next=innerMargin(b,upper,u,open)
          brush.stain=upper?upperFold:lowerFold
          const v=(i-1)/(row.length-1)
          brush.fold(a,b,next,inside,dir>0?v:1-v,dir>0?u:1-u)
          if(open>.06){
            brush.stain=meniscus
            // A narrow tear bead collects along the lower lid. Taper at
            // both corners and share the radius at each edge junction.
            const width=upper?.0012*open:swell*.62
            brush.tube(inside,next,width*(.41+.59*sin(PI*v)),upper?.057:.118,width*(.41+.59*sin(PI*u)),5)
          }
          inside=next
        }
      }
      // The soft pad at the nasal corner follows both folds. A closed
      // series of elliptical sections replaces two intersecting cones.
      if(open>.105){
        brush.stain=caruncle
        const rise=smooth((open-.105)/.59)
        let previous:P[]=[]
        for(let i=0;i<=10;i++){
          const v=i/10
          const u=dir<0?1-.092*v:.092*v
          const base=g.at('EyeLow'+tag,u),top=g.at('EyeHigh'+tag,u)
          const axis=lerp(base,top,.415-.094*sin(PI*v))
          const round=sin(PI*v)
          const notch=Math.exp(-((v-.67)**2)*166)
          const r=.0098*rise*round*(1-.23*notch)
          const h=min(.29*rise*abs(top[1]-base[1]),r*1.25)
          const ring:P[]=[]
          for(let j=0;j<10;j++){
            const angle=PI*.2*j
            ring.push(plus(axis,[0,h*cos(angle),r*sin(angle)-.0025*rise]))
          }
          if(i)for(let j=0;j<10;j++){
            const k=(j+1)%10
            const shade=.051+round*(.051-.046*notch)
            if(i===1)brush.tri(previous[j],ring[j],ring[k],shade)
            else if(i===10)brush.tri(previous[j],ring[j],previous[k],shade)
            else brush.quad(previous[j],ring[j],ring[k],previous[k],shade)
          }
          previous=ring
        }
      }
      // The lower roll uses coordinates of the cheek, not the mobile rim.
      // Its crease deepens on the crushed side of the S6 grille.
      const squeeze=dir>0?p.tissue.bar:0
      let below:P|undefined,peak:P|undefined,above:P|undefined
      for(let j=0;j<=12;j++){
        const u=j/12,x=dir*(.178+.315*u)
        const y=.047+.081*(2*u-1)**2+.035*u+.007*dir
        const k=sin(u*PI)
        const a=g.onSkin('furrow'+tag+j,x,y,.003)
        const b=g.onSkin('fold'+tag+j,x,y+.015,.002+k*(.006+.004*squeeze))
        const c=g.onSkin('ledge'+tag+j,x,y+.025,.001)
        if(below&&peak&&above){
          const v=(j-1)/12
          brush.stain=lowerRoll
          brush.fold(below,a,b,peak,v,u)
          brush.stain=lowerRoll+1
          brush.fold(peak,b,c,above,v,u)
        }
        below=a
        peak=b
        above=c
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
      const pressure=current?p.tissue.cinch:0
      const snap=mark ? max(0,1-time/(s.reduced?1.06:.71))**3*(s.reduced?.12:1):0
      const tension=clamp(.32*p.grief+.46*p.jaw+.25*p.strain+.65*pressure+.374*Number(index<s.deaths+s.saves))
      const fresh=cut && (current||index===s.deaths+s.saves-1)
      if(current&&!cut){
        brush.stain=clear
        const tighten=s.reduced?max(p.focus.heal,pressure):pressure
        const upper=g.at('Upper',point(j,true)),lower=g.at('Lower',point(j,false))
        for(const [anchor,lip] of [[a,upper],[b,lower]]){
          const q=advance(lerp(anchor,lip,.86*tighten),.013)
          brush.tube(anchor,q,.008*tighten,.66,.003*tighten,5)
        }
      }
      const k=smooth(count-j)
      for(const top of [true,false]){
        if(!top&&k<.32)continue
        const anchor=top?a:b
        const row=top?'AnchorTop':'AnchorBottom',f=point(j,top)
        const along=sub(g.at(row,f+.022),g.at(row,f-.022))
        const radius=(.014+recall*.012+.006*Number(cut))*(top?1:smooth((k-.32)/.4))
        const freshBlood=cut?-(fresh?.54:.113)-recall*.28:.053+pressure*.24
        puncture(brush,anchor,along,sub(a,b),radius,pressure,
          freshBlood,cut?(fresh?plasma:clot):skin,recall)
      }
      const end=lerp(a,b,k)
      const sag=.044*(1-tension)+.006*sin(p.t*3.43+j)*p.micro*p.breath
        +.012*sin(p.elapsed*19+j*.77)*p.attack.rattle
      const recoil=current&&!cut?.13*snap+.026*p.tremor:0
      const center=plus(lerp(a,end,.49),[sag*.41,-sag*.27,(.109-.029*tension)*k+recoil])
      const m=advance(center,max(0,g.at('Upper',(j+.5)/14)[2]+.051-center[2]))
      if(!cut) {
        let last=a
        brush.stain=wire
        for(let i=1;i<=5;i++){
          const f=i/5,point=lerp(lerp(a,m,f),lerp(m,end,f),f)
          brush.tube(last,point,.009,.008,.009,5)
          last=point
        }
        brush.tube(a,plus(a,[.022,.013,.016]),.009,.025,.004,5)
      } else {
        const arc=(.011+.008*p.level/5)*p.micro*p.breath
        const v=sin(p.t*3.17+j+.24*p.breath)*arc
        const whip=index===2?.178:0
        const scarShift=index===6?-.034:index===10?.061:0
        const tornEnd=.012+.067*random()
        const curl=.5+.5*sin(j*12.713+index*2.83)
        const q=plus(plus(a,gravity,tornEnd*.61),[.011+scarShift+v+(.091+whip)*snap,.012+.11*snap,.014+.021*curl+.112*snap])
        const w=plus(plus(b,gravity,tornEnd),[-.017-v+scarShift-(.079+whip)*snap,-.072*snap,.017+.022*(1-curl)])
        brush.stain=wire
        for(const top of [true,false]){
          const thread=tornThread(a,b,m,top,mark?time:3,gravity,top?q:w,s.reduced)
          let last=top?a:b
          for(let n=1;n<=5;n++){
            const t=n/5,now=thread(t)
            const radius=(x:number)=>.0085-.0042*x-.0034*smooth((x-.59)/.41)
            brush.tube(last,now,radius(t-.2),.009,radius(t),5)
            last=now
          }
        }
        brush.stain=fresh?plasma:clot
        for(const [anchor,dir] of [[a,1],[b,-1]] as const) {
          const lip=g.at(dir>0?'Upper':'Lower',point(j,dir>0))
          // A shallow split immediately under the puncture, bending into
          // the vermilion. End below the lip rather than beyond the wet line.
          const edge=advance(lip,-.003)
          const gash=plus(lerp(anchor,edge,.57),[.011*(random()-.5)+.39*scarShift,.002,.003+.014*snap])
          const color=fresh?-.51:-.141
          const width=.004+.005*random()+.003*p.strain+.004*snap
          // Follow the face into the margin. A shallow curved wet cut, never
          // a stiff spike sticking out toward the lens at grazing angles.
          const lipFold=advance(lerp(anchor,edge,.49),-.002+.008*snap)
          const line=lerp(gash,lipFold,.54)
          let from=anchor,r=.0053
          for(let n=1;n<=3;n++){
            const t=n/3
            const to=lerp(lerp(anchor,line,t),lerp(line,edge,t),t)
            const taper=n===3?.00081:width*(n===1?.71:.48)
            brush.tube(from,to,r,color,taper,6)
            from=to
            r=taper
          }
          for(let n=0;n<3;n++){
            const start=lerp(anchor,line,.17+n*.24)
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
        if(pooled){
          const thick=fresh?.005:.003
          const bead=plus(drop,gravity,thick)
          brush.tube(drop,bead,.0015,fresh?-.51:-.124,thick,6)
          brush.tube(bead,plus(bead,gravity,thick),thick,fresh?-.41:-.11,.0004,6)
        }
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
      const swallow=s.phase==='ending'&&s.deaths===14?24*s.progress:
        s.event?.kind==='reverse'?surge:undefined
      for(const [u,limit,offset,lag] of [[.157,.19,.021,.016],[.554,.324,-.049,.077],[.794,.214,.024,.044]]){
        const a=advance(g.at('Upper',u),.006)
        const b=advance(g.at('Lower',u+offset),.006)
        const d=Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
        const {tear,neck,size:k,tension}=ligament(d,limit,bite,lag,surge,s.reduced,swallow)
        if(k<.002)continue
        const shear=s.reaction?.dead&&s.stage===10?.061*p.amount:0
        const flutter=p.micro*p.breath
        const mid=plus(plus(lerp(a,b,.41+.078*flutter*sin(p.t*1.32+u*5)),gravity,.018+.022*tension),
          [.009*flutter*cos(p.t*3.1+u)+shear+.026*p.attack.rattle,0,.004])
        brush.stain=saliva
        const color=.175+.035*flutter*sin(5*p.t+u)
        const curve=(x:number)=>lerp(lerp(a,mid,x),lerp(mid,b,x),x)
        // The narrow capillary neck extends on a continuous wet curve. Most
        // of the volume stays in the meniscus, then recoils to either rim.
        const top=.47-.408*tear,low=.47+.431*tear
        for(const [root,tip] of [[0,top],[1,low]]){
          let last=curve(root),radius=k*.00211
          for(let j=1;j<=4;j++){
            const t=j*.25,next=curve(mix(root,tip,t))
            const to=k*(.000103+.00181*(1-t)**5)+.31*neck*(1.34-.45*t)
            brush.tube(last,next,radius,color,to,6)
            last=next
            radius=to
          }
        }
        const bead=k*(.00033+.00173*tear)
        if(tear>0)for(const point of [curve(top),curve(low)]){
          const drop=plus(point,gravity,bead)
          brush.tube(point,drop,.00041,color,bead,6)
          brush.tube(drop,plus(drop,gravity,bead),bead,color,.00013,6)
        }
        if(!s.reduced&&u===.554&&bite&&surge>0&&surge<.411){
          const drift=surge/.411
          const from=advance(lerp(a,b,.543),.04)
          const to=advance(g.at('AnchorBottom',.649),.017)
          const split=lerp(from,to,drift*drift)
          split[2]+=.061*sin(PI*drift)
          const fluid=plus(split,gravity,.004)
          brush.tube(split,fluid,.0004,color,.0035,6)
          brush.tube(fluid,plus(fluid,gravity,.003),.0035,color,.00031,6)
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
