import { Mesh, Sphere, Vector3, type DataTexture } from 'three'
import { Ink, clamp, lerp, mix, pigment, plus, rng, smooth, type P } from './ink'
import { stitch } from './verdict'
import type { WorldState } from '../world'
import type { FacialMaterials } from './faceMaterial'
import type { FacePose } from './faceMotion'
import type { FacialRig } from './faceRig'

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
      const root=g.onSkin('pin'+dir,.827*dir,.247,.043)
      brush.stain=steel
      brush.tube(plus(root,[0,0,-.224]),root,.126,.22,.115,9)
      brush.disc(advance(root,.003),.091,.102,.47,10)
      brush.disc(advance(root,.006),.062,.062,.025,7)
      brush.line(plus(root,[-.04,-.032,.009]),plus(root,[.04,.032,.009]),.006,.67)
      for(let j=0;j<5;j++) {
        const height=(j-2)*.496
        const elbow=plus(root,[dir*(.18+.027*j),height*.389,-.27])
        const tie:P=[dir*2.35,height*2.2,-1.34]
        brush.tube(root,elbow,.019,.113,.018,5)
        brush.tube(elbow,tie,.017,.068,.023,4)
        brush.tube(lerp(elbow,tie,.018),lerp(elbow,tie,.051),.031,.54,.029,5)
      }
      const tag=dir<0?'L':'R'
      // Strands sprout irregularly from sockets that follow the brow muscles.
      for(let j=0;j<39;j++) {
        const u=(j+.38)/39
        const base=advance(g.at('Brow'+tag,u),.023)
        const height=.032+.028*random()-.023*u
        base[1]+=.024*(random()-.5)-.013
        const tip=plus(base,[dir*(.022+.021*random()),height*(1.3-1.6*u),.005])
        brush.stain=wire
        brush.line(base,tip,.004+.008*(1-u),.018+random()*.048,.001)
      }
      for(const upper of [true,false]){
        const row=g.curve((upper?'EyeHigh':'EyeLow')+tag)
        for(let i=1;i<row.length;i++){
          const a=advance(row[i-1],.008),b=advance(row[i],.008)
          brush.stain=wire
          brush.tube(a,b,upper?.009:.006,.009,upper?.009:.006,4)
          if(!upper){
            brush.stain=clear
            brush.line(advance(a,.008),advance(b,.008),.0029,.63)
          }
        }
      }
      const index=dir<0?0:1
      const center=g.sockets[index]
      const open=1-g.skin.morphTargetInfluences![g.skin.morphTargetDictionary!['AU43_Blink_'+tag]]
      if(open>.26) {
        brush.stain=shine
        brush.disc(plus(center,[-.023,.022,.004]),.012,.013*open,.89,8)
        brush.disc(plus(center,[.019,-.022,.003]),.004,.003,.55,5)
      }
      const scarStart=dir<0?.224:.476
      let current=g.onSkin('scar'+tag,scarStart*dir,.936,.034)
      const width=.005+.007*p.warp
      for(let j=0;j<13;j++){
        const x=dir*(scarStart+(random()-.5)*.045+j*.0017)
        const y=.904-j*.031
        const next=g.onSkin('crack'+tag+j,x,y,.033)
        brush.stain=clot
        brush.line(current,next,width,p.level>=4?-.163:.033,width*.56)
        if(j%3===0) {
          const endpoint=g.onSkin('fork'+tag+j,x+dir*.089,y+.024,.036)
          brush.line(current,endpoint,.004,.046,.001)
        }
        if(j%3===1&&dir<0){
          brush.stain=steel
          const a=g.onSkin('stapleA'+j,x-.046,y-.012,.048)
          const b=g.onSkin('stapleB'+j,x+.036,y+.012,.045)
          brush.tube(a,b,.006,.56,.006,5)
          brush.disc(a,.009,.009,.031,6)
          brush.disc(b,.009,.009,.031,6)
        }
        current=next
      }
      const wet=p.level>=3 || p.crying>.044
      for(let k=0;k<4;k++){
        const u=.204+.139*k
        let here=advance(g.at('EyeLow'+tag,u),.016)
        for(let i=1;i<6;i++) {
          const x=dir*(.211+.061*k+i*.013+random()*.011)
          const y=.123-.045*i*(.8+.27*random())
          const next=g.onSkin('rain'+tag+k+'-'+i,x,y,.04)
          const fresh=wet && k===1 && p.level>=3
          brush.stain=fresh?plasma:wire
          brush.line(here,next,.012*(6-i)/5,fresh?-.51:.042,.009*(5-i)/5)
          here=next
        }
      }
      if(p.crying>.018){
        const start=g.at('EyeLow'+tag,.355)
        let prev=advance(start,.025)
        const dist=clamp(1.7*p.crying)
        for(let n=0;n<10;n++){
          const q=g.onSkin('tear'+tag+n,dir*(.267+n*.013),.097-n*.041,.052)
          const k=clamp(dist*10-n)
          if(k<=0) break
          const next=lerp(prev,q,k)
          brush.stain=clear
          brush.tube(prev,next,.008,.76,.007,4)
          prev=next
        }
        brush.stain=shine
        brush.disc(prev,.013,.022,.65,6)
      }
    }
    if(p.scar>0 && old)for(let i=0;i<14;i++){
      if(!(old&(1<<i)))continue
      const x=(i-6.5)*.048
      const q=g.onSkin('memory'+i,x,.732,.052)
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
      const cut=(p.emotion.cuts&(1<<j))!==0
      const recall=s.phase==='ending' ? s.recall===undefined
        ? Math.exp(-(((s.progress*14-index-.5)*2.1)**2)) : Number(index===s.recall) : 0
      const current=s.phase==='result'&&s.stage===index
      const snap=current ? max(0,1-p.elapsed/.87)**3:0
      const tension=clamp(.24*p.grief+.42*p.jaw+.25*p.strain)
      const fresh=cut && (current||index===s.deaths+s.saves-1)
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
        const sag=.044*(1-tension)+.012*sin(p.t*3.43+j)*p.micro
        const recoil=current?.13*snap+.026*p.tremor:0
        const center=plus(lerp(a,end,.49),[sag*.41,-sag*.27,.138*k+recoil])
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
        const arc=(.045+.026*p.level/5)*p.micro
        const v=sin(p.t*3.17+j+.24*p.breath)*arc
        const q=plus(a,[.023+v+.147*snap,-.041+.229*snap,.069+.171*snap])
        const w=plus(b,[-.013-v-.087*snap,-.049-.11*snap,.064])
        brush.stain=wire
        brush.tube(a,q,.008,.01,.004,5)
        brush.tube(b,w,.008,.01,.004,5)
        brush.stain=fresh?plasma:clot
        for(const [anchor,dir] of [[a,1],[b,-1]] as const) {
          const lip=g.at(dir>0?'Upper':'Lower',point(j,dir>0))
          const edge=advance(lip,.026)
          const gash=plus(lerp(anchor,edge,.57),[.018*random(),.006,.043])
          const color=fresh?-.71:-.233
          brush.tube(anchor,gash,.013,color,.021,5)
          brush.tube(gash,edge,.021,color,.007,5)
          for(let n=0;n<3;n++){
            const start=lerp(anchor,gash,n*.34)
            brush.line(start,plus(start,[(random()-.5)*.082,.04*dir,.011]),.008,color,.001)
          }
        }
        // A persistent clot stays on the puncture. Only the free end swings with gravity.
        const length=.042+.12*random()*(.61+p.joy)
        const bend=plus(advance(b,.024),[.017*sin(j),-.034,.013])
        const drop=plus(plus(bend,gravity,length),[v*.23,0,.026])
        brush.stain=fresh?plasma:clot
        brush.tube(b,bend,.023,fresh?-.7:-.27,.012,6)
        brush.tube(bend,drop,.012,fresh?-.57:-.17,.003,5)
        brush.disc(drop,.007,.013,fresh?-.81:-.23,6)
        if(current&&p.elapsed<1.46&&!s.reduced){
          brush.stain=plasma
          const count=s.reaction?.pair?27:16
          const release=lerp(a,b,.51)
          for(let i=0;i<count;i++){
            const dt=clamp(p.elapsed-i*.009)
            const speed=s.reaction?.pair?1.69:1.04
            const v:P=[(random()-.5)*1.31*speed,random()*.84,(.23+random()*.79)*speed]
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
    if(p.jaw>.1) for(const u of [.139,.227,.612,.812,.84]){
      const a=advance(g.at('Upper',u),.004),b=advance(g.at('Lower',u),.004)
      const mid=plus(lerp(a,b,.42+.071*sin(p.t*1.32+u*5)),[.009*cos(p.t*3.1+u),0,-.016])
      const r=clamp((p.jaw-.10)/.22)
      brush.stain=p.level>=4?plasma:clear
      const color=p.level>=4?-.369:.37
      brush.tube(a,mid,.005*r,color,.001*r,4)
      brush.tube(mid,b,.001*r,color,.008*r,4)
      brush.disc(mid,.003*r,.007*r,color,6)
    }
  }

  draw(g:FacialRig,s:WorldState,p:FacePose,gravity:Vector3){
    this.gravity=gravity.toArray()
    this.pen.clearInk()
    this.temples(g,p,s.previousMask??0)
    this.sutures(g,s,p)
    this.pen.finish()
  }

  release(){
    this.pen.material.dispose()
    this.mesh.geometry.dispose()
  }
}
