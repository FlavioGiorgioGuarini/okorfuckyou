import {plus,sub,unit,cross,clamp,smooth,lerp,type P} from './ink'

// Analytic two-bone solution. Project the pole into the bend plane to avoid
// frame-dependent solver convergence, including the first frame after a pause.
export function joint(a:P,target:P,pole:P,upper:number,lower:number){
  const delta=sub(target,a)
  const length=Math.hypot(...delta)
  const axis:P=length>1e-8?unit(delta):[0,-1,0]
  const d=clamp(length,Math.abs(upper-lower)+.000001,upper+lower-.000001)
  let normal=cross(axis,pole)
  if(Math.hypot(...normal)<.00001)normal=cross(axis,Math.abs(axis[2])>.94?[1,0,0]:[0,0,1])
  const bend=unit(cross(normal,axis))
  const along=(upper*upper-lower*lower+d*d)/(2*d)
  const hinge=plus(plus(a,axis,along),bend,Math.sqrt(Math.max(0,upper*upper-along*along)))
  return {hinge,end:plus(a,axis,d)}
}

// One step traverses .21 body lengths in world space. Keep the sole fixed
// during support. The pelvis moves independently of the pendulum swing.
export function step(stride:number,side:number,speed=1){
  const t=stride/(Math.PI*2)+(side===1?.5:0), cycle=t-Math.floor(t)
  const swing=smooth((cycle-.56)/.44)
  return {depth:(.28-cycle+swing)*.42*speed,lift:.098*Math.sin(Math.PI*swing)*speed,
    arm:Math.sin(2*Math.PI*cycle+.31)*speed}
}
export function reachAlma(side:number,body:number,hold:number,wrist:P){
  const shoulder:P=[body+side*.079,.093,.067]
  // Approach the prescribed cuff, then attach to the live glove once it has
  // settled. Avoid following a reacquired, moving hand across the chest.
  const goal:P=[side*.19,.027,.004]
  const target=plus(lerp(goal,wrist,smooth((hold-.90)/.10)),[side*.042,-.009,.033])
  const hand=lerp([body+side*.107,-.11,.139],target,hold)
  const chain=joint(shoulder,hand,[side*.67,-1,-.28],.133,.128)
  return {shoulder,...chain}
}

// In the orthographic epilogue Z alone cannot convey motion along the floor.
// Sample the path at the middle of each support interval in projected space.
export function procession(t:number,identity:number,edge:number,calm:boolean){
  const lane=(identity-6.5)/6.5*Math.min(.714,.70*edge)
  const scale=Math.min(1,edge/.753)
  const sample=(at:number)=>{
    const recede=Math.exp(-.269*Math.max(0,at-17.70-identity*.067))
    return {x:lane*(.47+.53*recede),y:-.027+.219*(1-recede),
      h:(.195+.044*(identity%3))*recede*scale}
  }
  return {t,rate:calm?8.82:9.78,offset:identity,calm,sample,...sample(t)}
}

export function approach(t:number,calm:boolean){
  const sample=(at:number)=>{
    const now=clamp((at-17.4)/6.6)
    const h=.071+.305*now*now
    return {x:.091+(calm?0:.016*Math.sin(at*3)),y:.137-h*.468,h}
  }
  return {t,rate:calm?8.9:10.4,offset:0,calm,sample,...sample(t)}
}

export type Walk=ReturnType<typeof procession>

export function walkContact(w:Walk,side:number,receding:boolean,z:number){
  const stride=w.t*w.rate+w.offset
  const gait=step(stride,side,w.calm?.62:1)
  const period=2*Math.PI/w.rate
  const tick=stride/(2*Math.PI)+(side===1?.5:0)
  const cycle=tick-Math.floor(tick)
  const swing=smooth((cycle-.56)/.44)
  const center=w.t+(.28-cycle)*period
  const support=(t:number):P=>{
    const f=w.sample(t)
    return [f.x+side*.094*f.h,f.y,z]
  }
  const floor=lerp(support(center),support(center+period),swing)
  const hip:P=[w.x+side*.066*w.h,w.y+w.h*(.372+.012*gait.lift),z]
  const target:P=[floor[0],floor[1]+w.h*(.049+gait.lift),z+w.h*gait.depth*(receding?-.65:.65)]
  const {hinge,end}=joint(hip,target,[side*.04,0,receding?-1:1],.224*w.h,.220*w.h)
  const sole:P=[end[0],end[1]-.049*w.h,end[2]]
  return {hip,hinge,end,target,sole,floor,gait,cycle}
}
