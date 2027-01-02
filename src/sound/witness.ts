// All offsets refer to the physical contact, not to the start of the vote.
// The prop has one voice. It replaces the ward's opening chime in these shots.
export const knock=.56
export const unfold=.497
export const coinDeparture=(i:number)=>-.061+.028*i
export const coinSpeed=(i:number)=>3.67+.224*Math.cos(3*i)
export const coinHeight=1.074+.331+.002
export const grateHeight=.51
export function coinFlight(i:number){
  const v=coinSpeed(i)
  return (v+Math.sqrt(v*v+19.62*(coinHeight-grateHeight)))/9.81
}

type Strike={name:string,offset:number,level:number,rate:number}
const mark=(name:string,offset:number,level:number,rate=1):Strike=>({name,offset,level,rate})
const accents:Record<string,[Strike,Strike]>={
  V004:[mark('jointB',.542,.21,.79),mark('dive',-.216,.26,.88)],
  V005:[mark('glass',.012,.29,1.08),mark('glass',knock,.19,.83)],
  V006:[mark('washer',.024,.16,1.14),mark('washer',coinDeparture(2)+coinFlight(2),.23,.94)],
  V092:[mark('needle',1.238,.124,.7),mark('slip',unfold,.17,.81)]
}

export function accent(id:string,dead:boolean):Strike|undefined{
  return accents[id]?.[+dead]
}

// Answer the spacing of Guido's three touches (.350, .731, 1.116).
// The glass has already gone silent when the metal behind him responds.
type Reply=Strike&{pan:number}
const grates:readonly Reply[]=[
  {...mark('jointC',.708,.161,.84),pan:-.49},
  {...mark('jointB',1.089,.135,.91),pan:.34},
  {...mark('jointA',1.474,.111,.77),pan:.59}
]
export function grateReply(id:string,dead:boolean):readonly Reply[]{
  return id==='V005'&&!dead?grates:[]
}
