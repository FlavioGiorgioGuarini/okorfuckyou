import {joint,step,reachAlma,approach,procession,walkContact,type Walk} from './kinematics'
import { Mesh, type DataTexture } from 'three'
import { Ink, clamp, lerp, mix, pigment, plus, rng, smooth, type P } from './ink'
import type { WorldState } from '../world'
import type { Gloves } from './gloves'
import type { Shot } from './cinema'

const {sin,cos,abs,min,max,PI} = Math

/** Orthographic foreground. All positions are in units of viewport height. */
export class Aftermath extends Ink {
  private reflection:Mesh<Gloves['geometry'],Gloves['material']>
  constructor(noise:DataTexture, private gloves:Gloves) {
    super(pigment(noise,'INK'),79000)
    this.reflection=new Mesh(gloves.geometry,pigment(noise,'GLOVE'))
    this.reflection.material.uniforms.echo.value=1
    this.reflection.frustumCulled=false
    this.add(this.reflection)
    this.visible=false
  }

  private panel(x:number,y:number,z:number,w:number,h:number,tone:number){
    this.quad([x-w,y-h,z],[x+w,y-h,z],[x+w,y+h,z],[x-w,y+h,z],tone)
  }

  private walker(x:number,y:number,z:number,h:number,stride:number,face:number,dead=false,lit=false,walking:Walk|false=false,identity=0) {
    const p=(u:number,v:number,w=0):P=>[x+h*u,y+h*v,z+h*w]
    const shoulder=dead?.525:.72
    const receding=walking&&!lit
    const coat=dead?.056:lit?.72:receding?.093+.044*(identity%4):.33+.061*(identity%4)
    for(const dir of [-1,1]){
      const contact=walking?walkContact(walking,dir,receding,z):undefined
      const gait=contact?.gait??step(stride,dir,0)
      const hip=contact?.hip??p(dir*.066,.413)
      const leg=contact??joint(hip,p(dir*.094,.049),[dir*.04,0,1],.207*h,.205*h)
      const knee=leg.hinge,heel=leg.end
      this.tube(hip,knee,h*.068,.108,h*.049,5)
      this.tube(knee,heel,h*.047,.166,h*.029,5)
      this.tube(heel,plus(heel,[0,-.018*h,(receding?-.083:.083)*h]),h*.036,.053,h*.031,5)
      if(contact){
        const {floor,sole}=contact
        const base:P=[floor[0],floor[1],receding?-.374:-.248]
        const shadow:P=receding?[x*(1+.21*h),y-.29*h,-.39]:[x+.019,y-.22*h,-.27]
        this.line(base,shadow,h*.022,receding?1.49:.089,h*.031)
        this.disc(base,h*.059,h*.012,receding?1.42:.049,8)
        this.disc(plus(sole,[0,.008*h,.014*h]),.031*h,.008*h,.047,6)
      }
      const arm=p(dir*.132,shoulder,.028)
      const {hinge:elbow,end:hand}=joint(arm,p(dir*.175,shoulder-.298+.056*gait.arm,.081-.156*gait.arm),
        [dir*.46,0,-1],.193*h,.188*h)
      this.tube(arm,elbow,h*.058,coat,.037*h,5)
      this.tube(elbow,hand,h*.035,coat*.79,h*.027,5)
      this.disc(hand,h*.029,h*.048,dead?-.57:.82,5)
    }
    const a=p(-.141,shoulder),b=p(.141,shoulder),d=p(-.104,.356),e=p(.116,.356)
    const center=p(.036,.488,.103)
    this.tri(a,b,center,coat)
    this.tri(a,d,center,coat*.77)
    this.tri(b,e,center,coat*.56)
    this.tri(d,e,center,coat*.89)
    const neck=p(0,shoulder+.081,.026)
    this.tube(p(0,shoulder),neck,h*.055,.23,.041*h)
    const head=p(.026*face,shoulder+.157,.039)
    const cut=identity%4
    if(cut===1)this.disc(plus(head,[-.052*h,.044*h,-.007*h]),h*.084,h*.112,.12,7)
    if(cut===2)this.tube(p(-.116,shoulder+.235,.051),p(.108,shoulder+.246,.057),h*.026,.37)
    if(cut===3)this.disc(plus(head,[.065*h,.077*h,0]),h*.043,h*.053,.061,6)
    this.disc(head,h*.097,h*.12,.063,8)
    if(receding){
      this.line(p(-.127,shoulder,.05),p(.132,shoulder,.05),.014*h,.052)
      this.line(p(-.01,shoulder,.109),p(-.01,.421,.131),.009*h,.067)
      this.line(p(-.098,.39,.099),p(.09,.407,.099),.012*h,.036)
      this.disc(plus(head,[0,-.015*h,.01*h]),h*.071,h*.093,.049,9)
      return
    }
    this.disc(plus(head,[.033*h*face,-.018*h,h*.02]),h*.076,h*.093,dead?.29:.75,7)
    if(dead) {
      this.line(p(-.062,shoulder+.17,.074),p(.066,shoulder+.17,.074),.021*h,-.65)
      this.line(p(0,shoulder+.13,.073),p(.012,.43,.153),.016*h,-.72,.002*h)
    } else {
      for(const d of [-1,1]){
        const u=.031*d+.038*face
        const rise=.007*(identity%3-1)
        this.line(p(u-.014,shoulder+.164-rise,.085),p(u+.013,shoulder+.166+rise,.086),.006*h,.031)
        this.disc(p(u,shoulder+.147,.092),.012*h,.007*h,lit?1.99:.17,5)
      }
      this.line(p(-.02+.03*face,shoulder+.103,.093),p(.026+.03*face,shoulder+.106,.093),h*(lit?.008:.004),.04)
    }
  }

  private witnesses(s:WorldState,c:Shot,edge:number) {
    const wake= c.live ? c.arrival*(1-smooth((c.t-4.8)/1.44)) : c.arrival*(1-.52*c.echo)
    if(wake<=.01)return
    const distance=min(edge-.046,.89)
    for(let i=0;i<14;i++){
      const sign=i%2===0 ? -1 : 1
      const step=Math.floor(i/2), far=step/6
      const dead=s.torn.includes(i), lit=c.active===i
      const h=(.133+.155*far)*wake*(.89+.12*sin(2.4*i))
      const x=sign*mix(.265,distance,far)*(1-c.narrow*.23)
      const y=.124-.157*far-.022*Number(dead)
      const drift=dead&&!c.calm?.003*sin(c.t*2.7+i):0
      const z=-.39+far*.22
      this.line([x-sign*h*.23,y-.002,z-.023],[x+sign*h*.22,y-.002,z-.023],.007,.085)
      if(!dead){
        this.line([x-sign*h*.56,y-.01,z-.029],[x+sign*h*.49,y-.01,z-.029],.012,.094)
        this.line([x-sign*h*.56,y,z-.029],[x+sign*h*.49,y,z-.029],.002,.59)
      }
      this.line([x-sign*h*.18,y-.009,z-.024],[x+sign*h*.11,y-.109,z-.024],.005,.19,.001)
      if(dead) {
        this.line([x,y+h*.63,z-.004],[x+.024*sign,.56,z-.004],.0025,.032)
      }
      this.walker(x,y+drift,z,h,i*.56,sign*mix(-1,lit?-.94:.84,c.turn),dead,lit,false,i)
      if(c.live) {
        const wind=c.calm?.54:(c.t*.57+i*.41)%1
        for(let k=0;k<4;k++){
          const v=wind+k*.12
          this.line([x-sign*h*.061,y+h*(.856+v*.45),-.01],[x-sign*h*(.084+v*.082),y+h*(.951+v*.49),-.01],
            .0025,1.91-.39*wind,.0006)
        }
      } else {
        const width=.016*wake+h*.031
        const base:P=[x-sign*h*.187,-.58,.15]
        const top:P=[x-sign*h*.179,.6,.139]
        if(dead) {
          this.tube(base,top,width,.046,width,5)
          this.line(plus(top,[.005,0,.033]),plus(base,[.005,0,.033]),.002,.66)
        }
        if(lit || (dead&&c.turn>0&&c.t<11.8)) {
          const echo=c.calm?.55:(c.t*1.1+i*.36)%1
          for(let j=0;j<2;j++) {
            const r=h*(.119+echo*.18+j*.066)
            const a:P=[x,y+h*(dead?.7:.86),.204]
            for(let k=-3;k<3;k++){
              const arc=(a0:number):P=>plus(a,[-sign*r*cos(a0*.43),r*sin(a0*.43),0])
              this.line(arc(k),arc(k+1),.0025,dead?1.67:1.99)
            }
          }
        }
      }
    }
  }

  private rescue(c:Shot,edge:number){
    const visible=c.gate
    if(visible<.005)return
    const offset=.68*(1-visible)
    const x=min(.43,edge-.159)+offset
    const front=smooth((c.t-6.64)/1.31)*(1-smooth((c.t-12.31)/1.09))
    const body=x*(1-front)
    const height=.187
    // Lea turns the mechanical lock from the far side of the gate.
    // Keep her whole uniform, the lock and the rails behind the lifting gloves.
    this.layerZ=-.84
    this.bust(-x,height,false,c)
    const pivot:P=[-x+.112,.098,.079]
    this.panel(pivot[0],pivot[1],.07,.062,.105,.17)
    this.disc(pivot,.049,.049,1.94)
    this.disc(plus(pivot,[0,0,.005]),.033,.033,.031)
    const lever:P=plus(pivot,[.112*sin(2.28*c.latch),.112*cos(2.28*c.latch),.067])
    this.tube(pivot,lever,.009,1.86)
    const shoulder:P=[-x+.068,height-.084,.056]
    const arm=joint(shoulder,lever,[-.31,-.92,.14],.114,.119)
    const left:P=[-x-.083,height-.10,.026]
    this.tube(left,plus(left,[-.039,-.188,.02]),.035,.166,.024)
    this.tube(plus(left,[-.039,-.188,.02]),plus(left,[-.016,-.338,.047]),.026,.127,.019)
    this.tube(shoulder,arm.hinge,.039,.26,.033)
    this.tube(arm.hinge,arm.end,.029,.36,.017)
    this.disc(plus(arm.end,[0,0,.022]),.023,.022,.85,7)
    for(let j=0;j<4;j++){
      const knuckle=plus(arm.end,[-.014,-.012+.008*j,.029])
      this.tube(knuckle,plus(knuckle,[.026,.006,.003]),.004,.86,.004,5)
    }
    for(const sign of [-1,1]) {
      const rail:P=[sign*(x-.032),.019,.087]
      const theta=c.latch*1.45
      const end=plus(rail,[-sign*(x-.079)*cos(theta),-.016,-.43*sin(theta)])
      this.tube(rail,end,.014,.61)
      for(let j=1;j<9;j+=2){
        this.tube(lerp(rail,end,j/10),lerp(rail,end,(j+1)/10),.015,.082)
      }
    }
    // Alma reaches across the threshold. Her hands close on the player's cuffs.
    this.layerZ=-.48
    this.bust(body,height,true,c)
    this.layerZ=0
    for(const dir of [-1,1]) {
      const wrist=this.gloves.cuffs[dir<0?0:1]
      const {shoulder:start,hinge:elbow,end:cuff}=reachAlma(dir,body,c.hold,wrist)
      this.tube(start,elbow,.039,.86,.031)
      this.tube(elbow,cuff,.026,.64,.019)
      this.tube(lerp(elbow,cuff,.76),lerp(elbow,cuff,.88),.024,1.97)
      this.disc(cuff,.03,.032,.64,8)
      this.tube(plus(cuff,[0,.02,.025]),plus(cuff,[-dir*.043,.043,.013]),.01,.48,.008)
      for(let i=0;i<4;i++){
        const a=plus(cuff,[-dir*.006,.022-.012*i,.024])
        const knuckle=plus(a,[-dir*.028,.007,.017])
        const bend=plus(knuckle,[-dir*.022,.002,.008-.006*c.hold])
        const tip=plus(bend,[-dir*.016*(1-.67*c.hold),-.004,-.018*c.hold])
        this.tube(a,knuckle,.007,.43,.006)
        this.tube(knuckle,bend,.006,.33,.005)
        this.tube(bend,tip,.005,.49,.004)
        this.disc(tip,.005,.005,.43,6)
      }
    }
  }

  private bust(x:number,y:number,alma:boolean,c:Shot){
    const p=(u:number,v:number,z=0):P=>[x+u,y+v,z]
    const cloth=alma?.66:.225
    const worry=alma?c.hold:c.latch
    const breath=.004*sin(c.t*2.7)*(c.calm?0:1)
    // Structured tunic and lapels. Continue out of frame below the card.
    const bodice=[
      [.044,-.066,.028],[.112,-.112,.045],[.104,-.209,.066],[.083,-.331,.042],[.132,-.81,.061]
    ]
    for(const d of [-1,1]){
      const fold=(i:number,j:number):P=>{
        const [w,v,z]=bodice[i]
        return p(d*w*j*.25,v+breath*(1-i*.25),z*(1-.036*j*j)+.009*cos(i+3*j)-.035)
      }
      for(let j=0;j<4;j++)for(let i=0;i<4;i++)
        this.quad(fold(i,j),fold(i+1,j),fold(i+1,j+1),fold(i,j+1),cloth*(.96-.087*j+.05*cos(j*11+i)))
      this.tri(p(0,-.201,.044),p(d*.06,-.085,.024),p(d*.025,-.051,.032),cloth*.57)
      this.line(p(d*.095,-.136,.032),p(d*.053,-.367,.016),.002,cloth*.45,.004)
      this.line(p(d*.08,-.347,.045),p(d*.102,-.633,.047),.002,cloth*.39,.006)
    }
    this.tube(p(0,-.118,-.015),p(0,-.034,.009),.032,.29,.027)
    this.line(p(.006,-.178,.045),p(.006,-.77,.061),.002,cloth*.32)
    for(let i=0;i<5;i++)this.disc(p(.015,-.189-i*.051,.048),.004,.004,.119,6)
    if(alma){
      this.line(p(-.068,-.104,.043),p(-.046,-.139,.04),.003,.084)
      this.line(p(-.069,-.111,.048),p(-.054,-.14,.049),.002,1.94)
      this.tri(p(-.087,-.182,.041),p(-.039,-.182,.042),p(-.051,-.219,.044),.39)
    }else{
      this.line(p(-.039,-.093,.048),p(0,-.19,.049),.002,.84)
      this.line(p(.044,-.089,.048),p(0,-.19,.049),.002,.84)
      this.panel(x,y-.209,.052,.025,.023,.82)
      for(let j=0;j<3;j++)this.line(p(-.012,-.2-j*.007,.056),p(.018,-.2-j*.007,.056),.001,.062)
    }
    const dir=alma?-1:1
    const turn=(alma?1-c.hold:c.latch)*dir
    const head=(u:number,v:number,z:number):P=>p(u+turn*(z-.033)*.31,v+breath-.006*worry,z)
    const lid=1-.96*Math.exp(-(((c.t-(alma?8.72:7.45))/.095)**2))
    this.disc(head(0,.006,-.025),.077,.098,.044,12)
    if(alma){
      this.disc(head(.045,.089,-.025),.036,.039,.037)
      for(let i=0;i<9;i++){
        const w=.009*i
        this.line(head(.039+w*.38,.112-w,.028),head(.084-.25*w,-.131+.047*cos(i*3),.006),.008,.041+.008*i,.002)
      }
    }else{
      this.tube(head(-.073,.056,.031),head(.073,.057,.032),.034,.096,.03,8)
      this.line(head(-.088,.046,.069),head(.084,.049,.072),.006,.399)
      this.disc(head(0,.061,.082),.01,.01,1.92,7)
      this.disc(head(0,.061,.085),.006,.006,.136,7)
    }
    // Bilateral cheek planes, recessed sockets, bridge of the nose and lower lip.
    const ring=[
      [.055,.061,.055],[.065,.024,.062],[.062,.003,.052],[.057,-.024,.059],
      [.048,-.048,.052],[.033,-.074,.042],[.013,-.086,.034]
    ]
    const complexion=alma?.64:.52
    for(const d of [-1,1]){
      const at=(i:number,j:number):P=>{
        const [w,v,z]=ring[i]
        const bridge=i===3?.106:i===2?.094:i===4?.082:i===5?.076:.069
        return head(d*w*j*.25,v,z+(bridge-z)*(1-j*.25)+(.008*sin(j*.92))*(i===2?-1:1))
      }
      for(let j=0;j<4;j++)for(let i=0;i<6;i++){
        const dark=i===1||i===2?.58:i===5?.74:1
        this.quad(at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1),complexion*dark*(.99-j*.048))
      }
      this.tri(at(0,0),at(0,4),head(d*.021,.081,.017),alma?.053:.071)
      this.line(head(.009*d,.019+.009*worry,.089),head(.044*d,.024,.072),.004,.061,.0014)
      this.disc(head(d*.028,.003,.092),.017,.009*lid,.052,8)
      this.disc(head(d*.028,.003,.094),.013,.005*lid,.66,8)
      this.disc(head(d*.028+.004*turn,.003,.096),.005,.005*lid,.027,6)
      this.disc(head(d*.028+.004*turn-.001,.005,.097),.0015,.0015*lid,1.97,6)
      this.line(head(.006*d,-.029,.106),head(.013*d,-.028,.105),.0016,.11)
      this.line(head(.002,-.046,.096),head(.019*d,-.046-.006*worry,.089),.0025,.102,.001)
      if(alma)this.line(head(.025*d,-.008,.089),head(.032*d,-.015-.036*worry,.089),.0011,1.75,.0006)
    }
  }

  private beyond(c:Shot,edge:number){
    if(c.escape<=.004)return
    const opening=c.escape
    const w=opening*edge
    this.panel(0,0,-.59,w,.505,1.91)
    const horizon=.224
    for(const d of [-1,1]){
      this.tri([0,horizon,-.572],[d*w,-.36,-.572],[d*w,-.52,-.572],1.84)
      this.line([0,horizon,-.571],[d*w,-.11,-.571],.0004,1.84,.003)
      for(let j=0;j<6;j++){
        const x=d*(.26+j*.109)*opening
        this.line([x,horizon,-.58],[x*1.07,.6,-.58],.001,1.86,.014)
      }
    }
    // Reveal the procession from behind the jambs. Moving the walkers with
    // the opening would shear the planted feet away from their contact shadows.
    const inset=min(w,.174)*(1-smooth((opening-.78)/.124))
    for(const dir of [-1,1]){
      this.panel(dir*(w-inset*.5),0,.017,inset*.5,.505,1.91)
      this.panel(dir*w,0,.026,.012,.505,.106)
      this.panel(dir*(w-inset),0,.024,.006,.505,.63)
    }
    for(let i=0;i<14;i++) {
      const walk=procession(c.t,i,edge,c.calm)
      const {x,y,h}=walk
      if(abs(x)+.087>w)continue
      this.line([x*(1+.21*h),y-h*.29,-.39],[x*(1+.41*h),y-h*.65,-.393],h*.088,1.53,h*.058)
      this.disc([x*(1+.41*h),y-h*.69,-.391],h*.058,h*.064,1.55,7)
      this.walker(x,y,-.33+i*.009,h,0,.04,false,false,walk,i)
    }
    // The operator starts again behind us.
    const u=smooth((c.t-20.4)/2.3)
    const here:P=[-.245+.49*u,.287,-.064]
    if(u>0){
      const eye=plus(here,[.044,.173+.032*sin(u*PI*8),0])
      this.tube(here,eye,.001,.038,.007,5)
      this.disc(eye,.009,.013,.011,8)
      this.disc(plus(eye,[0,0,.01]),.004,.008,1.95,7)
      this.line(eye,plus(eye,[.18,.19,0]),.003,.011)
      this.line([-.27,.287,-.043],here,.003,.016)
      for(let j=0;j<14*u;j++){
        const x=-.245+j*.035
        this.line([x-.005,.306,-.023],[x+.009,.267,-.023],.004,.038)
      }
    }
  }

  private bite(c:Shot,edge:number){
    const random=rng(981)
    this.panel(0,0,-.56,edge,.54,1.017)
    const mid=.158
    const gap=.176-.135*c.bite
    for(const d of [-1,1]){
      const edgeY=(u:number)=>mid+d*(gap+.074-.087*u*u)
      const x0=min(.76,edge+.014)
      const n=Math.ceil(x0*23)
      this.panel(0,d*.42+mid,-.075,edge,.24,-.26)
      for(let i=0;i<2*n;i++){
        const a=(i-n)/n,b=a+1/n
        const root=(u:number,h:number,z:number):P=>[u*x0,edgeY(u)+d*h,z]
        const behind=i%3===0 ? -.18+.44*c.bite : .26
        const wrist=1-smooth((abs(abs(a*x0)-.148)-.026)/.057)
        const length=min(.055+random()*.067+.029*c.bite,gap+.07-.087*a*a-.019*wrist)
        const tint=.65+.26*random()
        const tip=root(a+(.38+.24*random())/n,-length,behind+.032)
        this.quad(root(a,0,.221),root(b,0,.221),root(b,.62,.21),root(a,.62,.21),.091+random()*.105)
        const gum=a+.019*random()
        const bone=root(gum,.045+random()*.045,.237)
        this.tri(root(a,0,.236),root(b,0,.236),bone,-.48-random()*.26)
        this.line(bone,root(a-.031,.238,.246),.005,-.51,.0008)
        this.line(bone,root(b+.011,.136,.247),.004,-.36,.0006)
        for(let j=0;j<5;j++) {
          const fleck=root(a+random()*.041,.031+random()*.18,.251)
          this.disc(fleck,.003+random()*.004,.007*random(),j%2===0?.049:-.62,5)
        }
        const ridge=root(a+.33/n,-length*.49,behind+.04)
        this.tri(root(a,0,behind),root(b,0,behind),ridge,tint*.94)
        this.tri(root(a,0,behind),ridge,tip,tint)
        this.tri(root(b,0,behind),ridge,tip,tint*.56)
        this.tri(root(a,0,behind+.003),root(a+.031,0,behind+.019),tip,.99)
        this.line(root(b,0,.286),root(b-.034,-length*.54,.299),.009,-.66,.001)
        this.line(root(a,0,.301),root(b,0,.301),.008,-.79)
        if(i%4===0) {
          const strand=root(a+.044,-gap*.74,.32)
          this.line(root(a,0,.32),strand,.004,-.71,.001)
          this.disc(strand,.002,.006,-.91,6)
        }
      }
    }
    for(const sign of [-1,1]){
      for(const lid of [-1,1]) {
        const a:P=[sign*.716,mid,.39]
        this.tri(a,[sign*.481,.70*lid,.39],[sign*(edge+.11),.70*lid,.39],.035)
        this.tri(a,[sign*(edge+.11),.7*lid,.39],[sign*(edge+.11),mid,.39],.035)
      }
      if(c.bite>0)for(let j=0;j<31;j++){
        const u=(c.t-12.14)*(.44+.24*random())
        const x=sign*.137+(random()-.5)*.41*u
        const y=mid+u*(random()*.41-.092)-.184*u*u
        this.disc([x,y,.35],.001+.012*random(),.016*random(),-.96,6)
      }
    }
  }

  private eyes(c:Shot,edge:number){
    const rise=1-c.blink
    const walk=approach(c.t,c.calm)
    const {x,y,h}=walk
    this.line([x+.019,y-.22*h,-.28],[x+.038,y-.22,-.28],h*.104,.097,h*.042)
    this.walker(x,y,-.1,h,0,.1,false,true,walk,6)
    for(const side of [-1,1]) {
      for(const lid of [-1,1]){
        const curve=(u:number):P=>[u*edge*side,.138+lid*rise*(.115+.115*sin(PI*u)**.62-.092*u**5),.54]
        for(let j=0;j<21;j++){
          const u=j/21,v=(j+1)/21
          const a=curve(u),b=curve(v)
          this.quad(a,b,[b[0],.72*lid,.54],[a[0],.72*lid,.54],1.008)
          this.line(plus(a,[0,0,.012]),plus(b,[0,0,.012]),.007,-.44)
          if(j%2===1){
            this.line(plus(a,[0,0,.018]),plus(a,[side*.012,-lid*.028,.018]),.005,.057,.001)
          }
        }
      }
    }
  }

  draw(s:WorldState,c:Shot|undefined,aspect:number){
    this.visible=!!c
    if(!c)return
    const edge=aspect*.5
    this.clearInk()
    this.reflection.visible=c.echo>0
    if(c.echo>0){
      const r=.045+c.echo*.52
      this.reflection.material.uniforms.gore.value=this.gloves.material.uniforms.gore.value
      this.reflection.scale.set(-r,r,r)
      this.reflection.position.set(0,.052+.174*c.echo,.32)
    }
    if(!c.lost){
      this.layerZ=c.live?-1.24:0
      this.witnesses(s,c,edge)
      this.layerZ=0
    }
    if(c.live) {
      this.rescue(c,edge)
      this.beyond(c,edge)
    }
    if(c.inside)this.bite(c,edge)
    if(c.reverse)this.eyes(c,edge)
    if(c.blink>0){
      for(const d of [-1,1]){
        const line=mix(.71,-.005,c.blink)
        this.panel(0,.11+d*(line+.37),.85,edge,.37,1.004)
      }
    }
    this.finish()
  }
}
