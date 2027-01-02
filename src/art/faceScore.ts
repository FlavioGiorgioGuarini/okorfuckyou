import type {WorldState} from '../world'
import {reactionTiming} from '../reactions'
import {clamp,smooth} from './ink'
import {people,memoryOf} from '../story'
import {stitch} from './verdict'

const {sin,PI,max,min,exp}=Math
// Anchor in undeformed shell coordinates and radii of the displaced tissue.
// +x is the viewer’s right. These coordinates follow the rig, never the HUD.
const zones=[
  [0,-.441,.69,.206],[.423,-.118,.355,.403],[0,-.65,.954,.562],
  [0,.202,.711,.207],[.526,-.123,.352,.467],[0,-.488,.68,.26],
  [-.231,.743,.188,.354],[0,-.451,.66,.251],[.328,.103,.293,.156],
  [0,.214,.74,.242],[0,-.788,.548,.362],[-.317,.198,.355,.153],
  [0,-.079,.86,1.08],[0,-.472,.529,.249],
]
type Pair=[number,number]
export type ScarFocus={region:number[],style:number,heal:number,traction:number,age:number,chip:boolean}
const both=():Pair=>[0,0]
export function performance(s:WorldState,age:number){
  const r=s.reaction
  const slot=r?.index??s.stage
  const person=people[slot]
  const i=person.wardId===14?6:person.wardId
  const e=s.event
  const u=e?e.age-e.impact:0
  const reduced=s.reduced
  const dead=r?.dead??false
  const t=r?.seconds??age
  const timing=reactionTiming(slot,dead)
  const ramp=(a:number,b:number)=>smooth((t-a)/(b-a))
  const span=(a:number,b:number,c:number,d:number)=>ramp(a,b)*(1-ramp(c,d))
  const beat=(a:number,w:number)=>exp(-(((t-a)/w)**2))
  const still=reduced?.28:1
  const hasChip=s.deaths>3||s.deaths===3&&
    !(dead&&s.phase==='result')&&!(e?.kind==='bite'&&u<0)
  const focus:ScarFocus={
    region:zones[i],style:i,age:t-timing,chip:hasChip,
    heal:r&&!dead&&reduced?span(.13,.7,.85,2.52):0,
    traction:r?.pair?1.13:.94,
  }
  const act={
    focus,lids:both(),open:both(),brows:both(),cheeks:both(),lift:both(),corners:both(),
    nose:both(),puff:both(),pupil:both(),look:both(),pin:both(),smile:1,frown:1,
    inhale:1,jaw:0,lock:0,push:0,side:0,lip:0,chin:0,purse:0,tear:0,
    x:0,y:0,pitch:0,yaw:0,roll:0,chew:0,tip:0,tongue:0,hold:0,press:0,after:0,
  }
  if(s.phase==='entry'&&age<7){
    const fix=span(3.18,3.54,4.52,5.08)
    act.hold=1-ramp(3.43,4.07)
    act.look=[.21*fix,.21*span(3.31,3.69,4.62,5.19)]
    act.yaw=.124*span(3.45,3.98,4.87,5.39)
    act.y=.062*span(3.39,3.82,4.56,5.03)
    act.pin=[span(3.05,3.65,4.1,4.55),span(3.2,3.87,4.08,4.62)]
    act.lids[1]=.55*beat(4.96,.14)
    act.purse=.87*span(5.2,5.58,5.83,6.21)
    act.lip=.48*beat(5.8,.26)
    act.jaw=.19*beat(6.11,.22)
    act.chin=.78*span(5.41,5.72,5.88,6.35)+.63*beat(6.43,.132)
    act.inhale=1-span(4.23,4.51,5.16,5.42)
    act.nose=[.93*beat(5.38,.22),.78*beat(5.46,.21)]
    act.lock=.96*beat(6.43,.12)
    act.pitch=.046*beat(6.49,.18)
    act.tip=.36*beat(6.32,.116)
  }
  if(r){
    const move=span(.036,.16,2.93,3.44)
    const tug=span(timing-.17,timing,timing+.14,timing+.478)
    const lead=((s.variation??.5)+.37*s.deaths+(s.previousMask??0)*.021)%1<.5?0:1
    const weight=r.pair?.91:.72
    const human=span(.13,.375,1.34+.16*(s.variation??0),2.88)
    if(!dead){
      act.smile=1-.86*human
      act.chin=human*.63+.28*beat(timing+.28,.08)
      act.brows=[.4*human,.47*span(.2,.48,1.48,2.91)]
      act.lids[lead]=.34*beat(timing+.131,.14)
      act.lock=.49*tug
      act.jaw=.077*tug
      act.pitch=.086*span(timing+.078,timing+.294,1.06,2.46)
      act.inhale=1-.81*tug
    }else{
      const k=stitch[slot]<7?0:1
      act.corners[k]=weight*span(.23,.44,2.62,3.13)
      act.lift[k]=.62*span(.33,.56,2.61,3.15)
      act.cheeks[k]=.46*span(.432,.68,2.7,3.32)
      act.frown=1-.87*span(.23,.79,2.61,3.38)
      act.pupil[lead]=-.14*beat(timing-.08,.21)
    }
    switch(2*i+Number(dead)){
      case 0: // Lea swallows two interrupted coughs.
        act.purse=.83*beat(.34,.18)+.71*beat(.84,.24)
        act.pitch+=.144*beat(.49,.14)+.087*beat(.98,.15)
        act.lock=max(act.lock,.86*span(1.47,1.74,2.02,2.33))
        act.lip=.8*beat(1.86,.24)
        act.cheeks=[-.47*beat(.54,.18),-.31*beat(.93,.18)]
        break
      case 1: // Follow the key before three ratchet teeth engage.
        act.x=-.214*span(.025,.16,.89,1.63)
        act.y=-.23*span(.13,.74,1.14,1.57)
        act.yaw=-.103*span(.137,.39,1.05,1.49)
        act.corners=[(.28*ramp(.174,.271)+.32*ramp(.452,.548)+.4*ramp(.793,.89))*(1-ramp(2.41,3.1)),-.62*span(.08,.174,.893,1.33)]
        act.smile=.41+.59*ramp(.84,1.41)
        act.roll=-.089*beat(.94,.21)
        break
      case 2:
        act.puff=[.69*span(.14,.43,.72,1.22),span(.199,.52,.85,1.7)]
        act.lids=[.91*span(.44,.77,1.36,1.85),.92*span(.6,.81,1.42,1.92)]
        act.nose[1]=.923*beat(1.27,.28)
        act.push=.006*human
        act.yaw=.131*span(.36,.65,1.42,2.29)
        break
      case 3:
        act.puff=[beat(.39,.275),beat(.846,.33)]
        act.nose=[.71*beat(1.343,.281),.95*beat(1.178,.31)]
        act.tongue=.85*beat(1.036,.272)
        act.tip=.67*beat(1.153,.23)
        act.roll=.121*(beat(.441,.32)-beat(.913,.341))
        break
      case 4:
        act.lids=[span(.061,.34,.81,1.41),span(.119,.392,.93,1.53)]
        act.jaw=.27*span(.12,.42,.67,.992)
        act.y=.165*beat(1.227,.25)
        act.pitch+=.145*beat(.57,.215)
        break
      case 5:
        act.hold=span(.01,.161,.46,.64)
        act.y=-.377*span(.05,.313,.604,.917)
        act.pitch=-.212*beat(.736,.149)
        act.lock=.82*span(.375,.594,1.29,1.84)
        act.lift=[.81*tug,.65*beat(.93,.21)]
        act.corners=[.76*span(.642,.911,1.88,2.59),.34*human]
        break
      case 6:
        act.lids=[span(.039,.231,.461,.72),span(.064,.289,.583,.792)]
        act.open=[.82*beat(.78,.263),.74*beat(.87,.341)]
        act.nose=[.81*beat(.34,.123),.91*beat(.965,.32)]
        act.puff=[-.73*beat(.35,.211),-.83*beat(.97,.372)]
        act.y=.182*tug
        break
      case 7:
        act.inhale=1-span(.113,.25,1.16,1.489)
        act.open=[.83*span(.129,.33,1.09,1.63),.87*span(.398,.627,1.11,1.819)]
        act.lift=[.98*span(.23,.441,1.58,2.259),.87*span(.421,.714,1.14,2.51)]
        act.lock=.85*span(.21,.368,.998,1.45)
        act.smile=1-.91*human
        break
      case 8:
        act.lids[1]=span(.129,.383,.842,1.471)
        act.nose[0]=.92*span(.412,.74,1.05,1.593)
        act.yaw=-.115*human
        act.lift[0]=.7*human
        act.puff[1]=-.87*human
        break
      case 9:
        act.cheeks[1]=.93*span(.096,.49,1.24,2.123)
        act.lift[1]=.989*span(.244,.52,1.68,2.87)
        act.yaw=.163*span(.27,.642,1.31,2.37)
        act.roll=.135*beat(.88,.546)
        act.jaw=.17*beat(.72,.338)
        break
      case 10:
        act.lock=.93*span(.16,.33,.939,1.342)
        act.chew=.81*beat(.723,.102)
        act.chin+=.43*beat(.726,.079)
        act.roll=.105*beat(.769,.104)
        act.brows[0]=.93*human
        break
      case 11:
        act.lock=.785*span(.14,.219,.92,1.083)
        act.chew=.93*(beat(.21,.067)+beat(.56,.058)+beat(.824,.054)+beat(.996,.049))
        act.jaw=.45*span(1.016,1.156,1.688,2.43)
        act.hold=span(1.056,1.19,1.79,2.38)
        act.pitch=.129*beat(1.193,.235)
        break
      case 12:
        act.brows=[.99*human,.89*human]
        act.purse=.98*span(.193,.47,1.65,2.1)
        act.lock=.91*human
        act.lip=.69*human
        act.y=-.259*span(.067,.321,.894,1.334)
        break
      case 13:
        act.lock=span(.071,.23,.62,.86)
        act.lip=span(.094,.284,.72,.881)
        act.pitch=.128*(beat(.703,.132)+beat(1.31,.172)+beat(1.883,.164))
        act.jaw=.225*beat(.952,.198)
        act.lift[0]=.88*span(.58,.93,1.71,2.32)
        break
      case 14:
        act.purse=.991*span(.112,.537,1.17,1.553)
        act.jaw=.23*beat(.744,.375)
        act.lock=.87*beat(1.738,.341)
        act.lip=.961*beat(1.811,.3)
        act.roll=-.164*human
        break
      case 15:
        act.side=-.67*span(.26,.671,1.45,1.972)
        act.tongue=.934*span(.096,.528,1.217,1.67)
        act.tip=.91*span(.357,.578,1.33,1.91)
        act.smile=1-.94*span(.08,.16,1.872,2.31)
        act.corners=[.993*beat(2.36,.41),-.56*human]
        act.cheeks=[.91*beat(2.48,.451),-.35*human]
        break
      case 16:
        act.tear=.74*span(.421,.769,1.36,2.34)
        act.cheeks[1]=.92*beat(.69,.225)
        act.lids=[.23*beat(.542,.201),.88*beat(.642,.148)]
        act.y=.21*beat(.491,.26)
        break
      case 17:
        act.pin[1]=beat(.714,.191)+beat(1.26,.196)
        act.cheeks[1]=.87*(beat(.619,.151)+beat(1.181,.155))
        act.lift[1]=.91*beat(.475,.132)
        act.hold=span(1.29,1.46,1.87,2.189)
        act.yaw=.113*beat(.87,.261)
        break
      case 18:
        act.lids=[.88*span(.17,.335,.411,.633),.89*span(.195,.452,.663,.938)]
        act.look=[-.197*span(.333,.52,.946,1.232),-.191*span(.512,.718,1.14,1.435)]
        act.roll=.111*beat(.733,.31)
        act.cheeks[0]=.821*beat(.542,.178)
        break
      case 19:
        act.pin[0]=span(.108,.32,.646,.897)
        act.side=.91*span(.242,.751,1.18,1.675)
        act.lock=.77*beat(.813,.203)
        act.corners=[-.653*human,.95*span(.627,.84,1.816,2.71)]
        act.roll=.187*span(.313,.76,1.272,1.828)
        break
      case 20:
        act.lip=.825*span(.033,.32,.68,1.047)
        act.pitch+=-.272*span(.392,.733,1.022,1.691)
        act.jaw=.25*beat(.91,.233)
        act.open=[.75*beat(.844,.27),.72*beat(.946,.306)]
        break
      case 21:
        act.puff[1]=-span(.184,.493,1.57,2.409)
        act.lift[1]=.827*human
        act.yaw=.11*human
        act.side=.624*beat(.768,.337)
        act.nose[1]=.993*beat(1.11,.418)
        break
      case 22:
        act.x=-.27*span(.033,.253,1.067,1.572)
        act.y=-.188*span(.11,.351,1.186,1.626)
        act.yaw=-.142*span(.17,.463,1.25,1.92)
        act.lip=.95*human
        act.chin=.99*human
        break
      case 23:
        act.x=-.196*span(.031,.271,1.61,2.145)
        act.cheeks[0]=.91*(beat(.49,.12)+beat(.91,.132)+beat(1.318,.153))
        act.pitch=.132*beat(1.47,.233)
        act.smile=1-.81*span(.036,.119,1.473,1.949)
        act.corners=[.89*beat(1.93,.443),.17*human]
        break
      case 24:
        act.smile=1-span(.121,.364,1.89,2.7)
        act.lids[1]=.657*span(.175,.52,1.341,1.819)
        act.tear=.93*span(.42,.85,1.41,2.78)
        act.brows[0]=.95*human
        act.roll=-.143*human
        break
      case 25:
        act.side=.74*beat(.443,.256)-.92*beat(1.052,.33)
        act.chew=.94*beat(.491,.141)+.86*beat(1.049,.174)
        act.lift[1]=.89*span(.356,.736,1.274,1.461)
        act.roll=.142*act.side
        break
      case 26:
        act.lock=.89*span(.339,.584,.8,1.076)
        act.tongue=.62*beat(.542,.246)
        act.lip=span(.48,.757,.881,1.11)
        act.jaw=.243*beat(1.283,.27)
        act.tear=span(.736,1.084,1.89,2.91)
        act.inhale=1-span(.821,1.082,1.796,2.721)
        break
      case 27:
        act.lock=.89*beat(.412,.243)+.69*beat(.992,.193)
        act.chin=.91*beat(.416,.137)+.41*beat(.948,.169)
        act.pitch=-.139*beat(.458,.154)-.071*beat(.957,.178)
        act.smile=1-.95*span(.104,.285,1.328,1.944)
        act.brows=[.82*beat(.972,.489),.59*beat(1.081,.433)]
        act.tongue=.75*beat(1.462,.32)
        break
    }
    act.after=move
  }
  if(s.phase==='play'&&s.torn.length){
    // Residual motor memory at the next question. Lock it to the last victim,
    // keeping each echo smaller than the quietest intentional performance.
    const j=s.torn[s.torn.length-1],sign=stitch[j]<7?0:1
    const quiet=.146*exp(-(((age%8.76-1.236)/.39)**2))
    if(j===0||j===7||j===11)act.corners[sign]=quiet
    else if(j===1||j===4||j===8||j===10)act.cheeks[sign]=quiet
    else if(j===3||j===5||j===9)act.open[sign]=quiet
    else act.chin=quiet
  }
  if(e&&e.kind!=='calm'){
    const approach=smooth(e.age/max(.24,e.impact-e.rush))
    const close=smooth((u+e.rush)/e.rush)
    const exit=1-smooth(max(0,u)/max(.21,e.duration-e.impact))
    const charge=approach*exit
    const contact=close*exit
    const soft=reduced?smooth(e.age/e.impact)*exit:contact
    const rebound=sin(21*u)*exp(-6*max(u,0))*Number(u>0)*exit
    if(e.kind==='bite'){
      const fleck=still*rebound
      act.lock=charge*(1-close)
      act.chew=reduced?0:smooth((u+.063)/.056)*(1-smooth((u-.078)/.223))
      act.jaw=(reduced?.38:1.04)*soft+.053*fleck
      act.open=[.492*soft,.46*soft]
      act.pin=[charge,.86*charge]
      act.tip=.83*charge*(1-close)
      act.tongue=.731*charge*(1-close)
      act.y=-.279*span(0,.177,max(.211,e.impact-.298),e.impact-.163)
      act.x=(s.hands[0]?.points[0]?.x??.27)*.275*charge*(1-close)-.137*charge*(1-close)
    }else if(e.kind==='eye'){
      const wide=reduced?charge:smooth((u+.301)/.112)*(1-smooth((u-.5)/.536))
      act.open=[.092*soft,wide]
      act.lids=[.611*soft,.44*soft]
      act.pupil[1]=.312*wide
      act.press=soft
      act.cheeks[1]=.71*soft
      act.pin=[.82*soft,.17*soft]
      act.puff[1]=-.8*soft
      act.x=-.164*charge*(1-close)
      act.yaw=-.048*soft
    }else if(e.kind==='fall'){
      act.lift=[.812*charge,.624*charge]
      act.jaw=.521*charge
      act.chew=.49*soft
      act.y=.263*soft
      act.open=[.76*soft,.688*soft]
      act.chin=.75*soft
    }else if(e.kind==='plate'){
      act.lift=[.69*charge,.89*charge]
      act.open=[charge,charge]
      act.jaw=.85*charge
      act.smile=1-charge
      act.brows=[.91*soft,.72*soft]
      act.x=.295*soft
      act.y=.127*soft
      act.pin=[.883*soft,charge]
    }else if(e.kind==='palms'){
      act.tear=charge
      act.brows=[.86*charge,.79*charge]
      act.lids=[.42*charge,.59*charge]
      act.pitch=-.126*charge
    }else if(e.kind==='double'){
      act.pitch=.301*charge
      act.y=-.22*charge
      act.tear=.46*charge
    }else if(e.kind==='reverse'){
      act.smile=1-.87*charge
      act.lock=.962*charge*(1-close)
      act.jaw=.69*soft
      act.hold=.88*charge
      act.chew=still*.057*(beat(.496,.071)+beat(1.113,.074))
    }
  }
  if(s.phase==='ending'){
    const follow=1-smooth(t/.68)
    if(!s.deaths){
      act.tear=max(follow,span(0,1.2,2.1,4.9))
      act.pitch=-.126*follow
      act.brows=[.86*follow,.79*follow]
      act.lids=[.42*follow,.59*follow]
      act.jaw=.45*span(12,13.55,14.4,16.9)
      act.chin=.62*span(12,13.86,14.6,17.1)
    }else if(s.deaths===15){
      act.jaw=.69*follow
      act.smile=1-.87*follow
      act.tongue=.87*span(6.81,8.7,10.06,11.38)
      act.chew=.87*span(11.9,14.5,15.2,16.98)
    }else{
      act.pitch=.301*follow
      act.y=-.22*follow
      act.tear=max(.46*follow,.87*span(11.9,13.31,16.12,18.103))
    }
  }
  act.pitch*=still
  act.roll*=still
  act.yaw*=still
  if((r||s.phase==='intro'&&s.introId!==5)&&!reduced){
    // Gaze establishes a target before the neck, the lower cheek settles last.
    const tick=r?timing:Math.round(age-.315)+.315
    const direction=Math.sin((i+1)*2.1+(s.introId??0)*5.41)
    const glance=beat(tick-.127,.129)
    const after=beat(tick+.206,.162)
    for(const k of [0,1]){
      act.look[k]+=.091*direction*glance
      act.cheeks[k]+=(.092+.048*Math.sin(i+k))*after
    }
    act.yaw+=.037*direction*beat(tick+.029,.168)
    act.lip+=.073*after+.026*Math.sin(age*5.36+i)
  }
  if(r&&person.wardId===14){
    const read=span(.023,.285,.62,.94)
    act.y-=.22*read
    act.pitch+=.073*read
    act.pin[0]+=(dead?.91:.38)*beat(timing+.077,.156)
    act.lip+=(dead?-.311:.414)*span(timing,timing+.14,1.63,2.52)
  }
  if(s.phase==='intro'&&s.introId===14){
    const offer=span(12.49,13.04,13.67,13.99)
    act.press=.94*offer
    act.purse=.63*offer
    act.lip+=.71*offer
    act.pitch-=.064*offer
  }
  if(s.phase==='intro'&&s.introId===1){
    const fix=s.lastSide==='left'?-1:s.lastSide==='right'?1:0
    const hold=span(1.7,2.1,3.8,4.52)
    act.look[0]=act.look[1]=.48*fix*hold
  }
  if((s.phase==='play'||r)&&s.lastWin){
    const m=memoryOf(person.id)
    const prior=m.last
    const expectation=prior===null?0:(prior?1:-1)*Math.min(1,.32*m.streak)
    const suspense=r?1-ramp(timing,timing+.4):ramp(.44,1.9)
    act.corners[0]+=.39*expectation*suspense
    act.lift[1]+=.2*expectation*suspense
    if(r&&prior!==null&&prior!==dead){
      const surprise=beat(timing+.145,.146)*still
      act.yaw-=.118*surprise
      act.open[1]+=.83*surprise
      act.jaw+=.34*surprise
      act.pupil[0]-=.31*surprise
    }
    const recognition=Math.min(1,(s.introId??0)/10)
    act.look[0]+=.11*recognition*still*suspense
    act.pin[1]+=.23*recognition*suspense
  }
  return act
}
