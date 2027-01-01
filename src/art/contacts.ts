import type {DataTexture} from 'three'
import {Ink,lerp,plus,rng,smooth,pigment,type P} from './ink'
import type {WorldState} from '../world'
import {finger,type Gloves} from './gloves'
import {approach} from './attack'
import {JawsLid} from './jawsLid'

const {PI,sin,cos,min,max,exp,abs}=Math
/** The close camera is one metre behind the contact plane, one metre high.
 * All movements use the same local clock as the scored contact. */
export class Contacts extends Ink{
  private readonly aperture:JawsLid
  constructor(noise:DataTexture){
    super(pigment(noise,'INK'),42500)
    this.aperture=new JawsLid(noise)
    this.add(this.aperture)
  }
  private ring(x:number,y:number,z:number,r:number,h:number,w:number,col:number,tilt=0){
    const sample=(a:number):P=>[x+r*cos(a),y+h*sin(a)+tilt*cos(a),z+.009*sin(a)]
    let p=sample(0)
    for(let i=1;i<=28;i++){
      const q=sample(i*PI/14)
      this.tube(p,q,w,col,w,5)
      p=q
    }
  }
  private key(t:number,cx:number,soft:boolean){
    const lift=smooth((t-1.19)/.84),dy=lift*1.1
    const light=.22+.68*smooth(t/.65)
    const random=rng(1827)
    const z=-.1
    const y=.035-dy
    this.quad([-2,-1-dy,-.39],[2,-1-dy,-.39],[2,.89-dy,-.33],[-2,.89-dy,-.33],.056)
    for(let i=0;i<206;i++){
      const a:P=[random()*2.75-1.27,random()*1.34-.72-dy,-.24+.09*random()]
      const v=.1*random()
      this.line(a,plus(a,[.036+random()*.23,.004*sin(3*i+t),.014]),.0005+.004*random(),.065+v*light)
    }
    const a:P=[cx-.057,y-.016,z]
    const b:P=[cx+.274,y+.108,z+.024]
    this.ring(cx-.133,y-.046,z,.102,.069,.023,light*.82,.03)
    this.ring(cx-.133,y-.046,z+.017,.102,.069,.004,light,.03)
    this.tube(a,b,.026,light*.76,.019,9)
    this.line(plus(a,[0,.02,.018]),plus(b,[0,.015,.018]),.0028,light,.0018)
    for(let i=0;i<4;i++){
      const at=lerp(a,b,.69+i*.09)
      this.tube(at,plus(at,[.017,i%2?-.048:-.085,.009]),.016,light*.68,.014,5)
    }
    for(const sign of [-1,1]){
      const age=t-(sign<0?.12:.79)
      if(age<=0)continue
      for(let i=0;i<3;i++){
        const r=(age-i*.094)*(soft?.35:.51)
        if(r>.02&&r<.69)this.ring(cx+sign*.22,y+.032*sign,-.046,r,r*.49,
          .0023*(1-r),.08+(.37-.081*i)*(1-r))
      }
    }
    for(let j=0;j<52;j++){
      const v=random()
      const a:P=[cx+random()*.67-.34,y+v*.193-.073,-.03]
      this.line(a,plus(a,[random()*.034,.001*sin(t*4+j),0]),.0008,.22+.38*random())
    }
  }
  private grille(u:number,w:number,soft:boolean){
    const travel=1-smooth((u-.29)/.95)
    const strain=(soft?.035:.092)*w
    for(let j=-3;j<=3;j++){
      let p:P|undefined
      for(let k=0;k<=14;k++){
        const y=k*.105-.714
        const flex=strain*exp(-5*y*y)
        const x=(j+.21)*.354-1.3*(1-travel)+.038*sin(y*2)-.024*w
        const q:P=[x,y,-.132+flex]
        if(p){
          this.tube(p,q,.024,.185,.024,12)
          this.line(plus(p,[.013,0,.019]),plus(q,[.013,0,.019]),.003,.072)
          this.line(plus(p,[-.011,0,.019]),plus(q,[-.011,0,.019]),.002,.57)
          if(u>=0&&abs(y)<.27&&(k%3||j%2))this.line(plus(p,[.008,.01,.021]),plus(q,[.008,-.022,.021]),.004,.69,.001)
        }
        p=q
      }
    }
  }
  private beam(u:number,w:number){
    const fall=smooth((u+.58)/.28)
    const kick=u>0?Math.exp(-u*11)*sin(37*u):0
    const y=.18+.49*(1-fall)-.47*w-.39*smooth((u-.16)/.5)-.055*kick
    if(u<-.033){
      const h=max(0,u+.73)
      const p:P=[-.13+.037*h,.67-1.42*h*h,-.042]
      this.tube(p,plus(p,[.002,.03+.057*h,0]),.008,.68,.001,8)
      this.line(p,plus(p,[-.002,.016,.009]),.0028,1.96,.001)
    }
    for(let i=0;i<3;i++){
      const z=-.3+.028*i
      this.tube([-2,y+i*.041,z],[2,y+i*.041,z],i===1?.036:.021,[.11,.204,.45][i])
    }
    for(let i=-9;i<=9;i++){
      this.disc([i*.121,y+.049,-.229],.012,.013,.73,6)
      this.disc([i*.121,y+.049,-.228],.007,.007,.128,6)
    }
    const rand=rng(342)
    for(let i=0;i<102;i++){
      const t=u+(i<8?.5:-.045)-rand()*.21
      if(t<0)continue
      const x=(rand()-.5)*1.62
      const p:P=[x,(i<8?.32:-.1)-2.89*t*t,-.1+rand()*.22]
      const r=.0018+.004*rand()
      this.tube(p,plus(p,[r,.004+min(t*.085,i<8?.065:.011),.004]),r,i<8?.91:rand()*.51+.22,.0012,4)
    }
  }
  private claws(t:number,gloves:Gloves){
    const lift=smooth((t+.15)/.15)
    const release=smooth((t-2.27)/1.44)
    const rand=rng(1134)
    for(const d of [-1,1]){
      const wrist=gloves.cuffs[d<0?0:1]
      const x=wrist[0]+d*(.015+.23*release)
      const y=wrist[1]-.59*(1-lift)-.65*release
      const p:P=[x*.97,y-.082,-.074]
      const elbow:P=[d*.147,-.73,-.215]
      this.tube(elbow,p,.079,.32,.053,9)
      this.tube(p,plus(p,[0,.114,0]),.065,.42,.056,8)
      for(let i=0;i<5;i++){
        const thumb=i===4,dir=d*(thumb?-1:1)
        const k=smooth((t+.127-i*.031-(d>0?.019:0))/.169)*(1-release)
        const lag=.0037*sin(16*t-i)*exp(-6*max(t,0))
        const a=plus(p,[dir*.049,thumb?.016:.113-i*.027,.034])
        const b=plus(a,[dir*(thumb?.031:.039),.092*(1-k)+(thumb?.006:.012),.089])
        const c=plus(b,[-dir*(.017+.024*k),.065*(1-k)+(thumb?.009:-.004)+lag,.038+.004*k])
        const q=plus(c,[-dir*(thumb?.029:.044-.002*i),.016-(thumb?.016:.027)*k,-.011*k])
        finger(this,[a,b,c,q],[0,1,0],thumb?.019:.0159-.00085*i,.397+.052*sin(i*8),false)
        const tip=plus(q,[dir*.012,.003,.013])
        this.tube(tip,plus(q,[-dir*.006,0,.01]),.008,.245,.003,8)
      }
    }
    for(let i=0;i<147;i++){
      const age=t+.063-rand()*.23
      if(age<0||age>1.46)continue
      const a=(rand()-.5)*2.71
      const x=(i%2?1:-1)*(.24+.08*rand())+a*age
      const y=-.31+age*(1.31+2.7*rand())-4.9*age*age
      const p:P=[x,y,-.18+rand()*.38]
      this.tube(p,plus(p,[.007*a,.015-.062*age,.004]),.0015+.005*rand(),.58+.41*rand(),.0007,4)
    }
  }
  draw(s:WorldState,aspect:number,gloves:Gloves){
    this.visible=false
    const age=s.shotAge??s.time
    const e=s.event
    this.clearInk()
    if(s.phase==='entry'&&age<2.1)this.key(age,aspect>=1.22?aspect*.18:0,s.reduced)
    else if(e&&e.kind!=='calm'){
      const {u,reach}=approach(e)
      if(e.kind==='eye')this.grille(u,reach,s.reduced)
      if(e.kind==='fall')this.beam(u,reach)
      if(e.kind==='double')this.claws(u,gloves)
    }
    this.aperture.draw(this,s,aspect)
    this.finish()
    this.visible=this.aperture.visible||this.geometry.drawRange.count>0
  }
}
