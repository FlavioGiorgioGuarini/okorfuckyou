import {part,signature} from './castScore'

// Seconds from the impact in the soundtrack. The columns give the length
// of the first outflow, two returns of pressure, their relative strengths,
// lateral sweep, elevation, breakup distance factor and section at source.
// Drowning catches twice in the throat. A press expels most on contact.
// Electrical tetany interrupts the second outflow before a final spasm.
type Loss=ReturnType<typeof part>[6]
type Take=readonly [number,number,number,number,number,number,number,number,number,number]
const score:Record<Loss,Take>={
  snap:    [.116,.187,.412,1.21,.71,.23, .47, .31,1.11,1.08],
  flatten: [.185,.285,.536,1.18,.34,.17,-.43,-.13, .86,1.38],
  slam:    [.089,.218,.476,1.29,.49,.21, .29, .45, .97,1.32],
  drown:   [.093,.324,.618, .78,1.43,.88,-.13,-.01, .81,1.34],
  drop:    [.107,.308,.494,1.08,.94,.18,-.34, .57, .93,1.18],
  choke:   [.126,.254,.578, .91,1.33,.84, .19, .23, .9, 1.21],
  burn:    [.149,.354,.551,1.17,1.02,.52,-.29, .35, .76,1.27],
  drain:   [.211,.382,.664, .81,.55,.44, .12,-.57,1.22,1.36],
  stop:    [.176,.309,.534,1.03,.86,.27,-.23,-.19,1.03,1.12],
  freeze:  [.084,.186,.397, .88,1.02,.67, .21,-.12, .68,1.04],
  hang:    [.13, .338,.647, .86,.79,.43,-.18,-.48,1.2, 1.21],
  pierce:  [.194,.29, .512,1.26,.94,.32, .16, .15,1.23, .91],
  charge:  [.071,.162,.369,1.14,1.04,.91,-.57, .42, .78,1.14],
  wind:    [.117,.297,.513,1.15,.88,.57, .62, .18, .86,1.18],
  bite:    [.158,.237,.467,1.22,.96,.29,-.58, .48, .89,1.3 ],
  echo:    [.096,.283,.49, 1.13,1.06,.79, .37, .22, .84,1.22]
}

function arrange(id:string){
  const [length,beat,after,gain,returnGain,tail,arc,lift,life,width]=score[part(id)[6]]
  const stretch=.91+.18*signature(id,41)
  const first=length*stretch,second=beat*stretch,third=after*stretch
  const spread=.88+.24*signature(id,42)
  const attack=gain*(.95+.1*signature(id,43))
  const reach=arc*spread
  const breath=returnGain*(.93+.14*signature(id,44))
  const finish=third+.173
  // Each detached group and each tube belongs to the same contraction.
  // Time stays in real seconds during flight. No retiming of gravity.
  const times=[0,first*.09,first*.19,first*.33,first*.46,first*.59,first*.73,first*.9,
    second,second+.024,second+.06,third,finish,finish+.154]
  const power=[attack,attack*.94,attack*.88,attack*.79,attack*.69,attack*.61,attack*.51,attack*.37,
    breath,breath*.8,breath*.54,tail,tail*.44,tail*.24]
  const jets=[
    [0,first,.176*life,0,.32+lift,3.8*attack,.022*width],
    [times[1],first*.81,.143*life,-.18,.75+lift,3.43*attack,.011*width],
    [times[2],first*.74,.162*life,.13,-.41+lift,3.03*attack,.012*width],
    [times[5],first*.85,.137*life,reach,-.36,2.38*attack,.014*width],
    [second,.125,.145*life,reach,-.07+lift,3.14*breath,.017*width],
    [times[9],.088,.13*life,reach+.17,.49+lift,2.47*breath,.009*width],
    [third,.112,.121*life,-.23*reach,-.43,2.65*tail,.014*width],
    [finish,.198,.169*life,.026,-.66,1.52*tail,.011*width],
    [times[13],.171,.159*life,-.087,-.81,tail,.009*width]
  ]
  return {first,second,third,attack,breath,tail,reach,lift,life,width,times,power,jets}
}
export type Rhythm=ReturnType<typeof arrange>
const takes=new Map<string,Rhythm>()
export function rhythm(id:string){
  let r=takes.get(id)
  if(!r) takes.set(id,r=arrange(id))
  return r
}

// One quick intake, then a slower release of tension. Zero value and
// velocity at both ends, including on a replay seek or a missed frame.
function contract(t:number,rise:number,fall:number){
  if(t<=-rise||t>=fall)return 0
  const a=1-Math.abs(t)/(t<0?rise:fall)
  return a*a*(3-2*a)
}
export function contraction(r:Rhythm,t:number){
  return r.breath*contract(t-r.second,.102,.164)+r.tail*contract(t-r.third,.085,.155)
}
