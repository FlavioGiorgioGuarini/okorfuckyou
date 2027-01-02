import type { Cue } from './foley'

export type CuePoint = [at:number, name:Cue, person:number, gain:number, pan:number]

export function threshold(replay:boolean):CuePoint[] {
  return replay
    ? [[.06,'thread',5,.17,-.43],[.69,'jaw',12,.21,.35],[.93,'breath',4,.23,0],[2.75,'whisper',13,.17,-.65]]
    : [[.16,'breath',2,.16,.51],[1.89,'thread',0,.19,-.46],[2.65,'jaw',7,.18,.27],[3.24,'whisper',12,.16,-.63],[4.17,'breath',13,.21,.16]]
}

/** Normalized cue locations. The duration is selected by the actual camera cut. */
export function introduction(number:number,duration:number,previousTorn:number[]):CuePoint[] {
  const prior=previousTorn.filter(i=>Number.isInteger(i) && i>=0 && i<15)
  const memory=(i:number):CuePoint=>{
    const person=prior[i%prior.length] ?? [0,7,13][i%3]
    return [.12+i*.26, prior.length ? 'echo':'save',person,.17,i%2 ? .54 : -.54]
  }
  const lines:CuePoint[][]=[
    [[.03,'breath',0,.18,0],[.83,'thread',13,.15,-.31]],
    [[.052,'jaw',1,.16,-.23],[.59,'whisper',3,.2,.27]],
    [[.022,'whisper',8,.2,.44],[.21,'jaw',2,.15,-.17],[.76,'breath',4,.16,0]],
    [memory(0),[.47,'breath',6,.22,0],[.79,'thread',1,.13,-.37]],
    [[.13,'thread',3,.15,-.57],[.28,'thread',7,.19,.59],[.69,'whisper',7,.2,-.33]],
    [[.04,'breath',6,.14,.67],[.78,'jaw',5,.23,0]],
    [[.17,'whisper',4,.19,-.88],[.17,'breath',12,.26,.88],[.61,'thread',6,.14,0]],
    [[.07,'jaw',7,.24,-.21],[.21,'thread',8,.18,.17],[.39,'jaw',7,.19,.42],[.57,'breath',8,.21,0]],
    [memory(0),memory(1),memory(2)],
    [[.12,'save',9,.15,0],[.43,'whisper',10,.23,-.52],[.75,'jaw',10,.2,.32]],
    [[.14,'thread',2,.15,-.73],[.22,'thread',3,.15,.73],[.49,'breath',11,.26,0]],
    [[.06,'breath',10,.16,-.33],[.27,'jaw',11,.2,.25],[.38,'breath',3,.22,.46],[.73,'thread',11,.17,-.56]],
    [[.78,'jaw',12,.19,.05]],
    [memory(0),memory(1),[.54,'whisper',13,.17,.22],[.79,'jaw',13,.22,-.16]],
    [[.06,'thread',14,.15,-.12],[.892,'breath',14,.21,.24],[.985,'jaw',14,.13,.04]],
  ]
  const line=lines[Math.max(0,Math.min(14,Math.floor(number)-1))]
  return line.map(([f,name,person,gain,pan])=>[f*duration,name,person,gain,pan])
}
