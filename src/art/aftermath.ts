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
    super(pigment(noise,'INK'),46500)
    this.reflection=new Mesh(gloves.geometry,pigment(noise,'GLOVE'))
    this.reflection.material.uniforms.echo.value=1
    this.reflection.frustumCulled=false
    this.add(this.reflection)
    this.visible=false
  }

  private panel(x:number,y:number,z:number,w:number,h:number,tone:number){
    this.quad([x-w,y-h,z],[x+w,y-h,z],[x+w,y+h,z],[x-w,y+h,z],tone)
  }

  private walker(x:number,y:number,z:number,h:number,stride:number,face:number,dead=false,lit=false) {
    const p=(u:number,v:number,w=0):P=>[x+h*u,y+h*v,z+h*w]
    const shoulder=dead?.525:.72
    const coat=dead?.056:lit?.94:.48
    for(const dir of [-1,1]){
      const phase=dir*sin(stride), depth=.105*phase
      const hip=p(dir*.066,.413)
      const knee=p(dir*.081,.226+.064*phase,depth)
      const heel=p(dir*.094,.051+max(0,phase)*.162,depth-.08)
      this.tube(hip,knee,h*.071,.108,h*.049,4)
      this.tube(knee,heel,h*.047,.166,h*.029,4)
      this.tube(heel,plus(heel,[h*.035*dir,-.031*h,.058*h]),h*.041,.053,h*.046,4)
      const arm=p(dir*.132,shoulder,.028)
      const elbow=p(dir*(.183+.061*phase),shoulder-.19,.102-depth)
      const hand=p(dir*.154,shoulder-.223-.119*phase,.189-depth)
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
    this.disc(head,h*.097,h*.12,.063,8)
    this.disc(plus(head,[.033*h*face,-.018*h,h*.02]),h*.076,h*.093,dead?.29:.75,7)
    if(dead) {
      this.line(p(-.062,shoulder+.17,.074),p(.066,shoulder+.17,.074),.021*h,-.65)
      this.line(p(0,shoulder+.13,.073),p(.012,.43,.153),.016*h,-.72,.002*h)
    } else {
      this.line(p(-.039+.041*face,shoulder+.15,.085),p(.048+.041*face,shoulder+.15,.085),.016*h,.03)
      this.disc(p(.064*face,shoulder+.15,.092),.012*h,.012*h,1.98,5)
    }
  }

  private witnesses(s:WorldState,c:Shot,edge:number) {
    const wake= c.live ? c.arrival*(1-smooth((c.t-4.8)/1.44)) : c.arrival*(1-.82*c.echo)
    if(wake<=.01)return
    const distance=min(edge-.046,.89)
    for(let i=0;i<14;i++){
      const sign=i%2===0 ? -1 : 1
      const step=Math.floor(i/2), far=step/6
      const dead=s.torn.includes(i), lit=c.active===i
      const h=(.13+.168*far)*wake*(.89+.12*sin(2.4*i))
      const x=sign*mix(.24,distance,far)*(1-c.narrow*.31)
      const y=.124-.157*far-.022*Number(dead)
      const drift=(c.calm?0:.009*sin(c.t*2.7+i))
      const z=-.39+far*.22
      this.line([x-sign*h*.23,y-.01,z-.023],[x+sign*h*.22,y-.01,z-.023],.007,.085)
      this.line([x-sign*h*.18,y-.009,z-.024],[x+sign*h*.11,y-.109,z-.024],.005,.19,.001)
      if(dead) {
        this.line([x,y+h*.63,z-.004],[x+.024*sign,.56,z-.004],.0025,.032)
      }
      this.walker(x,y+drift,z,h,i*.56,sign*mix(-1,lit?-.94:.84,c.turn),dead,lit)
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
    const height=.187
    // Lea turns the mechanical lock from the far side of the gate.
    this.bust(-x,height,false)
    const pivot:P=[-x+.112,.098,.079]
    this.panel(pivot[0],pivot[1],.07,.062,.105,.17)
    this.disc(pivot,.049,.049,1.94)
    this.disc(plus(pivot,[0,0,.005]),.033,.033,.031)
    const lever:P=plus(pivot,[.112*sin(2.28*c.latch),.112*cos(2.28*c.latch),.067])
    this.tube(pivot,lever,.009,1.86)
    this.tube([-x-.047,height-.084,.056],[-x-.065,.017,.106],.039,.26,.033)
    this.tube([-x-.065,.017,.106],lever,.029,.36,.017)
    this.disc(plus(lever,[0,0,.029]),.023,.022,.85,7)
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
    this.bust(x,height,true)
    for(const dir of [-1,1]) {
      const start:P=[x+dir*.079,height-.094,.067]
      const cuff:P=lerp([x+dir*.091,-.08,.12],[dir*.188,.056,.082],c.hold)
      const elbow=plus(lerp(start,cuff,.48),[.031,-.045,-.018])
      this.tube(start,elbow,.039,.86,.031)
      this.tube(elbow,cuff,.026,.64,.019)
      this.tube(lerp(elbow,cuff,.76),lerp(elbow,cuff,.88),.024,1.97)
      this.disc(cuff,.033,.029,.76,8)
      for(let i=0;i<4;i++){
        const a=plus(cuff,[-.012,.025-.012*i,.025])
        const tip=plus(a,[-.062*c.hold,.026*(1-c.hold),-.008])
        this.tube(a,tip,.006,.74,.005)
        this.disc(tip,.006,.006,.43,6)
      }
    }
  }

  private bust(x:number,y:number,alma:boolean){
    const p=(u:number,v:number,z=0):P=>[x+u,y+v,z]
    const cloth=alma?.88:.26
    this.quad(p(-.109,-.111),p(.105,-.111),p(.075,-.402),p(-.076,-.402),cloth)
    this.tri(p(-.109,-.111),p(.105,-.111),p(0,-.045,.021),cloth*.87)
    this.tube(p(0,-.118),p(0,-.035),.029,.54,.026)
    this.disc(p(0,.006,.006),.074,.095,.044,10)
    if(alma){
      this.disc(p(.043,.092),.037,.039,.048)
      this.tri(p(-.066,.046,.023),p(-.09,-.137,.034),p(.089,-.138,.034),.109)
    } else {
      this.panel(x,y+.069,.039,.084,.023,.163)
      this.panel(x,y+.061,.041,.093,.003,1.87)
      this.disc(p(.005,.076,.048),.011,.011,1.98,7)
      this.line(p(-.039,-.093,.048),p(0,-.19,.049),.002,.84)
      this.line(p(.044,-.089,.048),p(0,-.19,.049),.002,.84)
      this.panel(x,y-.209,.052,.025,.023,1.86)
    }
    const dir=alma?-1:1
    const nose=p(dir*.018,-.024,.084)
    const outline=[[-.062,.032],[-.016,.057],[.057,.032],[.052,-.037],[.012,-.084],[-.04,-.061],[-.058,-.014]]
    for(let i=0;i<outline.length;i++) {
      const spot=(j:number)=>p(dir*outline[j][0],outline[j][1],.048)
      this.tri(spot(i),spot((i+1)%outline.length),nose,.54+i*.044)
    }
    for(const sign of [-1,1]) {
      this.line(p(sign*.024+dir*.007,.013,.081),p(sign*.039,.009,.074),.005,.044)
      this.disc(p(sign*.023+dir*.011,.003,.085),.013,.008,.024,7)
      this.disc(p(sign*.023+dir*.014,.003,.087),.003,.003,1.97,6)
    }
    this.line(p(-.014,-.044,.076),p(.021,-.044,.078),.003,.082)
  }

  private beyond(c:Shot,edge:number){
    if(c.escape<=.004)return
    const opening=c.escape
    const w=opening*edge
    this.panel(0,.14,-.59,w,.433,1.97)
    for(const dir of [-1,1]){
      this.panel(dir*w,.14,-.51,.012,.43,.106)
      this.panel(dir*w*.92,.14,-.52,.005,.43,.63)
    }
    const stride=c.calm ? 0 : c.t*6.9
    for(let i=0;i<14;i++) {
      const k=clamp((c.t-17.7-i*.094)/4.92)
      const x=(i-6.5)*.117*opening*(1-k*.53)
      const h=(.195+.044*(i%3))*opening*(1-k*.84)
      const y=-.027+.191*k
      this.line([x,y,-.374],[x*1.25,y-h*.51,-.39],h*.11,1.56,h*.022)
      this.walker(x,y,-.33+i*.009,h,stride+i,.04)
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
        const behind=(i%3===0 && !c.bite) ? -.18 : .26
        const length=(.055+random()*.067+.029*c.bite)*(1-.49*a*a*c.bite)
        const tint=.65+.26*random()
        const tip=root(a+.033+.024*random(),-length,behind+.032)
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
        this.tri(root(a,0,behind),root(b,0,behind),tip,tint)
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
    const now=clamp((c.t-17.4)/6.6)
    const rise=1-c.blink
    const h=mix(.071,.376,now*now)
    const x=.091+(c.calm?0:.016*sin(c.t*3)),y=.137-h*.468
    this.disc([x,y,-.24],h*.18,h*.027,.049,8)
    this.line([x,y,-.26],[x+.038,y-.22,-.28],h*.104,.097,h*.042)
    this.walker(x,y,-.1,h,c.calm?.27:c.t*10.4,.1,false,true)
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
    if(!c.lost)this.witnesses(s,c,edge)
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
