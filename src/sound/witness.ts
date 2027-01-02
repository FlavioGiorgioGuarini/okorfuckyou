// All offsets refer to the physical contact, not to the start of the vote.
// The prop has one voice. It replaces the ward's opening chime in these shots.
export const pipeBeats=[.553,.553+2*Math.PI/10.7] as const
export const wrenchRelease=.075
export const wrenchImpact=.777
export const filterKnocks=[.798,1.218] as const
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
  V008:[mark('jointA',filterKnocks[0],.238,.86),mark('dive',-.16,.24,1.08)],
  V009:[mark('thread',.38,.158,1.09),mark('steam',-.07,.295,1.06)],
  V010:[mark('bond',.02,.18,1.08),mark('slip',.025,.168,1.23)],
  V011:[mark('pullB',-.35,.188,1.04),mark('crack',-.69,.247,.91)],
  V012:[mark('brake',-.26,.144,.86),mark('suck',-.25,.213,1.08)],
  V013:[mark('pullA',.01,.135,1.09),mark('glass',.044,.18,1.13)],
  V014:[mark('needle',.268,.091,1.16),mark('crack',-.16,.251,.98)],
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

// Separate contact points on the same photographed action. They stay on
// the audio clock even if a frame was dropped between two impacts.
const contact=(name:string,offset:number,level:number,rate:number,pan:number):Reply=>
  ({...mark(name,offset,level,rate),pan})
const contacts:Record<string,[Reply[],Reply[]]>={
  V008:[[contact('jointB',filterKnocks[1],.205,.94,.33)],
        [contact('thread',.108,.152,1.24,.27),contact('washer',wrenchImpact,.204,.84,.42)]],
  V009:[[contact('linkA',.63,.092,.97,-.11),contact('jointC',1.11,.105,.76,.14)],
        [contact('slip',.21,.085,1.13,-.09),contact('jointA',.98,.132,.71,-.25)]],
  V010:[[contact('squeal',.83,.098,.84,-.38),contact('needle',1.215,.134,1.16,.14)],
        [contact('suck',.39,.175,.84,.22)]],
  V011:[[contact('jointB',.19,.18,.81,.29),contact('thread',.84,.093,1.04,.04)],
        [contact('jaw',0,.22,.85,.22),contact('linkC',.43,.107,1.18,-.21)]],
  V012:[[contact('jointC',.48,.121,.81,-.12),contact('slip',.84,.082,1.23,.12)],
        [contact('pin',.63,.164,1.15,.22)]],
  V013:[[contact('jointB',pipeBeats[0],.18,1.04,.32),contact('jointA',pipeBeats[1],.159,1.16,.31),
         contact('needle',1.25,.076,1.31,-.27)],
        [contact('dive',.168,.171,1.18,.19),contact('drip',.865,.123,.87,-.25)]],
  V014:[[contact('slip',.496,.104,1.17,.23)],
        [contact('breath',.31,.154,1.06,.21),contact('jointC',.73,.18,1.16,-.31),
         contact('linkA',.945,.08,.91,-.21)]]
}
export function otherContacts(id:string,dead:boolean):readonly Reply[]{
  return contacts[id]?.[+dead]??[]
}
