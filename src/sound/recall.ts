import { secondsPerBeat } from './timing'

const boundaries = [0,4,7,11,14]

/** The 4 / 3 / 4 / 3 names each get a separate sixteenth-note onset. */
export function recallTime(track: number, index: number) {
  if (![16,17,18].includes(track) || !Number.isInteger(index) || index<0 || index>=14)
    throw new RangeError('Richiamo fuori dal finale')
  const card = boundaries.findIndex(end=>end>index)-1
  const size = boundaries[card+1]-boundaries[card]
  const target = 6*card + .1 + 6*(index-boundaries[card])/size
  const step = secondsPerBeat(track)/4
  return Math.round(target/step)*step
}

/** Predict the display, never the sound or input. A card boundary can
 * fall inside a slow frame, just before its first sixteenth-note attack.
 * Neither a timer nor a drop in the measured lead may undo a shown name. */
export function recallFrame(track:number,at:number,lead:number,lastCard:number,shown:number){
  const pictured=at+lead
  const card=Math.max(lastCard,Math.min(3,Math.floor(pictured/6)))
  const from=boundaries[card],to=boundaries[card+1]
  let next=card===lastCard?shown:-1
  for(let i=Math.max(from,next+1);i<to&&pictured>=recallTime(track,i);i++)next=i
  return {card,from,to,next}
}

/** Once graphics take over, a late decode cannot rewind or skip the cards. */
export class CutClock {
  seconds = 0
  nextCue = 0
  private lastAge = 0
  private lastAdvance = 0
  private mode: 'waiting'|'audio'|'graphics' = 'waiting'

  update(age: number, running: boolean, audioSeconds?: number, booked=false) {
    const dt = Math.max(0,age-this.lastAge)
    this.lastAge += dt
    if (this.mode==='waiting') {
      if (running && audioSeconds!==undefined && age-audioSeconds<=1.8) {
        this.mode = 'audio'
        this.lastAdvance = age
        this.seconds = audioSeconds
      } else if (running && age<1.8) return 0
      else {
        this.mode = 'graphics'
        this.seconds = running ? Math.max(0,age-1.8) : dt
      }
    } else if (this.mode==='audio') {
      const stalled = audioSeconds===this.seconds && age-this.lastAdvance>.2
      if (!running || audioSeconds===undefined || stalled ||
          audioSeconds<this.seconds || (!booked && audioSeconds>this.seconds+dt+.25)) {
        this.mode = 'graphics'
        this.seconds += dt
      } else {
        if (audioSeconds>this.seconds) this.lastAdvance = age
        this.seconds = audioSeconds
      }
    } else this.seconds += dt
    return this.seconds
  }

  get onMaster() {
    return this.mode==='audio'
  }

  get waiting() {
    return this.mode==='waiting'
  }
}
