import {clamp,cross,lerp,plus,smooth,sub,unit,type Ink,type P} from './ink'

const {sin,cos,PI,exp,max}=Math
/** The two torn lengths share the last unbroken control polygon at t=0.
 * A short recoil runs from the free end back to the fixed stitch. Gravity
 * is world down expressed in the frame of the skull, including after a roll. */
export function tornThread(a:P,b:P,via:P,top:boolean,time:number,gravity:P,tail:P,soft:boolean){
  const root=top?a:b
  const speed=soft?.31:1
  const age=time*speed
  const release=smooth(age/.087)
  const lift=sin(PI*smooth(age/.229))*(soft?.12:1)
  const settle=age<.67?exp(-6*max(0,age))*(1-smooth((age-.41)/.26))*sin(26*age):0
  return (f:number)=>{
    const u=top?.5*f:1-.5*f
    const before=lerp(lerp(a,via,u),lerp(via,b,u),u)
    const bow=4*f*(1-f)
    const k=top?1:-1
    const bell=lift*f*f
    const sag=plus(lerp(root,tail,f),gravity,.017*bow-.045*bell*k)
    sag[0]+=k*(.012*bow+.026*f*settle*speed)
    sag[1]+=k*.009*bow
    sag[2]+=.022*bow+.051*bell
    return lerp(before,sag,release)
  }
}

/** Funnel-shaped puncture following both the slope and the tension of the lip.
 * Rim catches the key while the opening itself remains in shadow. */
export function puncture(pen:Ink,site:P,along:P,across:P,width:number,pressure:number,
  tint:number,finish:number,recall:number){
  const tangent=unit(along),n=unit(cross(tangent,across)),down=unit(cross(n,tangent))
  const outward=n[2]>0?n:unit(plus([0,0,0],n,-1))
  const pit=plus(site,outward,-.007),base=plus(site,outward,-.016)
  const pass=(angle:number)=>{
    const d=plus(plus([0,0,0],tangent,cos(angle)*width*(1-.22*pressure)),
      down,sin(angle)*width*(1.12+.44*pressure))
    const edge=plus(plus(site,d,.68),outward,.002+.005*pressure)
    const outer=plus(base,d,1.3)
    const inner=plus(pit,d,.28)
    return {edge,outer,inner}
  }
  let prev=pass(0)
  for(let i=1;i<=8;i++){
    const next=pass(i*PI*.25)
    pen.stain=finish
    pen.quad(prev.outer,next.outer,next.edge,prev.edge,tint)
    pen.stain=recall?5:0
    pen.quad(prev.edge,next.edge,next.inner,prev.inner,recall?.91:.012)
    pen.tri(pit,prev.inner,next.inner,.003)
    prev=next
  }
}

/** Separation follows necking. The central strand tears last, just after the
 * incisors meet. The preparatory gape stretches the strands without tearing
 * and rejoining before the actual contact. */
export function ligament(d:number,limit:number,bite:boolean,delay:number,age:number,soft:boolean,swallow?:number){
  const tension=smooth((d-limit+.092)/.125)
  const recoil=bite?smooth((age-delay)/(soft?.34:.123)):0
  // During the final pull the lip slips out of the grip. Once the bridge
  // has parted it must not reform as the jaw oscillates back past its limit.
  const part=swallow===undefined?0:smooth((swallow-.13-4*delay)/(soft?.54:.25))
  const tear=bite?recoil:swallow===undefined?smooth((tension-.7)/.3):part
  const size=clamp(smooth((d-.034)/.109)+.42*recoil)*(1-.18*tear)*(swallow===undefined?1:1-smooth((swallow-.52-4*delay)/.51))
  const neck=size*(1-tear)*(.00164-.00124*tension)
  return {tear,neck,size,tension}
}
