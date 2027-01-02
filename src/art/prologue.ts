import type {DataTexture} from 'three'
import {Ink, smooth, pigment, lerp, plus, type P} from './ink'
import {reels} from '../director'
import {CHOICES} from '../campaign'
import type {WorldState} from '../world'

const {PI,sin,cos,min}=Math
const getPreviousSize=(s:WorldState & {previousSize?:number})=>s.previousSize??CHOICES
const clock=(s:WorldState)=>s.shotAge??(s.phase==='intro'?s.progress*14:s.time)

// Evaluated at the audiovisual playhead. A focus pull or a freeze never modifies the clock.
export function move(s:WorldState){
  const t=clock(s), c=s.reduced?.12:1
  const ramp=(a:number,b:number)=>smooth((t-a)/(b-a))
  const hold=(a:number,b:number,d:number,e:number)=>ramp(a,b)*(1-ramp(d,e))
  let pan=0,roll=0,lift=0,dolly=0,iris=0,focus=0,focal=0,aim=0
  if(s.phase==='entry'){
    const gate=1-ramp(.15,5.9)
    dolly=1.4*gate-1.6*hold(1.7,3.8,4,5.94)
    pan=-.5*gate;lift=-.32*gate;roll=.046*gate
    iris=.95*(1-ramp(.05,2.4)); focus=gate
  }else if(s.phase==='replay'){
    const rewind=hold(0,1.8,2,4)
    dolly=1.55*rewind;pan=.4*rewind;roll=-.067*rewind
    iris=.88*rewind;focus=rewind
  }else if(s.phase==='intro'){
    const id=s.introId??0
    const [,,side,close,angle,height,,tempo]=reels[id]
    const v=s.variation??0
    const e=hold(0,3.2,10.4,14)
    // Each film has a different point of attention and a different time to cut.
    const action=[
      hold(1.6,6.1,8.5,13.8),                         // the needle
      hold(.2,1.78,6.4,11.8),                         // sudden stop
      hold(0,1.45,2,7.5)-.46*hold(5,9,10,14),         // first smile
      hold(.4,4,7,12)*(s.lastWin==='Genocide'?1:-.7),
      .45*hold(1,3,4,6)+hold(6,10,11,14),
      hold(8.7,9.3,10.6,13.75),                       // wait
      hold(1,5,8,13)*(1-2*ramp(4,9)),                 // split
      hold(0,2.5,4.7,10.6),
      hold(2,8,9,13.6)*(.58+.35*sin(t*2.7)),
      .36*hold(.1,2.8,4,6)+hold(4,10,11.5,14),
      hold(1,4,5.6,8.8),                             // eyes to gloves
      (.68+.21*sin(2.4*t)+.09*sin(7.5*t))*e,
      hold(7.7,8.5,11,13.99),
      hold(.2,3,3.6,5)+hold(4.4,7,8,9)+hold(8.4,11.3,12,14),
      .33*hold(1.1,4.4,8.3,10.2)+hold(8.3,10.86,12.76,14), // the offered lip
    ][id]
    const still=id===1||id===5||id===12||id===14
    const sway=still?action:e
    pan=(side+.24*v)*sway*(still?1:cos(t*tempo*.31+v))
    dolly=-(1.26+close+v*.2)*action
    lift=height*sway+(id===10?-.57: id===7?-.33:.09)*action
    roll=angle*sway*(still?1:sin(t*.67+v))
    iris=id===12?.93*(1-ramp(5.8,9.3)):id===7?.44*action:id===13?.55*action:.19*e
    focus=min(1,Math.abs(action))
    // Optical push-ins preserve the viewing axis so the pupils can keep contact.
    // Aim is measured in screen heights. Positive offsets bring the mouth up.
    focal=[.18,.87,.41,.13,.52,.65,.36,.78,-.13,.37,-.14,.29,1.14,.46,.91][id]*focus
    aim=[.012,-.225,.015,-.03,-.138,-.18,-.043,.096,-.01,-.051,.045,-.075,-.266,-.073,-.203][id]*focus
    if(id===13)aim+=.082*sin(1.3*t)*e
  }else if(s.phase==='result'){
    const r=s.reaction
    const k=(r?.amount??0)*hold(.06,.55,2.3,3.5)
    dolly=-k*(s.stage===11?1.42:.45)
    lift=.07*k;focus=.67*k
  }
  return {pan:pan*c,lift:lift*c,roll:roll*c,dolly:dolly*c,iris:iris*c,focus:focus*c,focal:focal*c,aim:aim*c}
}

export class Prologue extends Ink{
  constructor(noise:DataTexture){
    super(pigment(noise,'INK'),14000)
    this.visible=false
  }
  draw(s:WorldState,aspect:number,center:number){
    const t=clock(s)
    const x=(center-.5)*aspect
    const a=aspect*.5
    this.visible=false
    if(s.reduced)return
    this.clearInk()
    if(s.phase==='entry'&&t<2.61){
      // A chain-link portcullis is hoisted. From the last upright hang the 15 hospital tags.
      const k=smooth((t-1.24)/1.25)
      const y=-.52+1.23*k
      this.tube([-a,y,-.09],[a,y,-.09],.023,.136,.024,6)
      this.line([-a,y-.012,-.06],[a,y-.012,-.06],.002,1.87)
      for(let i=0;i<CHOICES;i++){
        const d=(i/(CHOICES-1)-.5)*aspect
        const base:P=[d,y,-.12]
        const match=i===7
        this.tube(base,[d,y+1.1,-.12],match?.018:.009,.074)
        this.line([d-.006,y,-.10],[d-.006,y+1.1,-.10],.001,.75)
        const tag:P=[d+.02*sin(i+t*2),y-.098+.012*cos(i*7),-.063]
        this.line(base,tag,.0012,.56)
        this.line(tag,plus(tag,[.004,-.043,.001]),.011,i%4===0?.34:.86)
        for(let j=0;j<3;j++){
          const l=plus(tag,[-.006,-.013-j*.007,.004])
          this.line(l,plus(l,[.011,0,0]),.001,.026)
        }
      }
    }else if(s.phase==='replay'&&t<4){
      // Thread returns to its spool in reverse narrative order.
      for(let i=CHOICES-1;i>=0;i--){
        const k=smooth((t-(CHOICES-1-i)*.104)/2.52)
        if(k>=1)continue
        const side=i%2?1:-1
        const origin:P=[side*(.21+.047*(i>>1)),.53,-.01]
        const tip:P=[side*(.042+.23*k),.16+.42*k,-.078]
        let prev=origin
        for(let j=1;j<=16;j++){
          const f=j/16
          const p=plus(lerp(origin,tip,f),[.019*sin(PI*f*3+t),-(1-k)*.41*sin(f*PI),0])
          this.line(prev,p,.0022,s.torn.includes(i)?-.7:1.9)
          prev=p
        }
      }
    }else if(s.phase==='intro'){
      const id=s.introId??0
      const lost=s.previousMask??0
      const strip=smooth(t/1.35)*(1-smooth((t-11)/3))
      if(id===3||id===4||id===8||id===13){
        // The departed leave broken pendulums. Their order is taken from the last run.
        for(let i=0;i<getPreviousSize(s);i++){
          const dead=!!(lost&(1<<i))
          const side=i%2?1:-1
          const mark=i>>1
          const echo=id===8||id===13
          const beat=echo?.5+.5*cos(t*2.7-i*.9):.62
          const fall=strip*(.18+mark*.053+.12*beat)
          const b=x+side*(.30+mark*.049)
          const end:P=[b+.029*sin(.93*t+i),.55-fall,-.074]
          this.line([b,.58,-.06],end,.0012,.15)
          const size=strip*(.009+.009*beat)
          this.disc(end,size,size*1.37,dead?-.72:1.87,8)
          if(dead)this.line(end,plus(end,[.013,-.039*strip,.03]),.003,-.61,.0003)
          else this.disc(plus(end,[0,0,.002]),size*.56,size*.88,.09,7)
        }
      }else if(id===6){
        const y=.53-.72*strip
        const A:P=[x,.56,-.1]
        this.line(A,[x,y,-.1],.0015,.04)
        this.disc([x,y,-.099],.004,.008,.94,7)
      }else if(id===12&&t<10){
        const gap=.07+.51*smooth((t-6.1)/3.9)
        for(const d of [-1,1]){
          const y=.092+d*gap
          this.quad([-a,y,-.1],[a,y,-.1],[a,y+d,-.1],[-a,y+d,-.1],.006)
          this.line([-a,y,-.07],[a,y,-.07],.001,.38)
        }
      }else return
    }else return
    this.finish()
    this.visible=true
  }
}
