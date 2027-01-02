import {clamp,smooth} from './ink'
import type {WorldState} from '../world'

// One continuous optical shift. Changing permission, receiving the first
// landmark or finishing calibration must never restart the camera move.
export class LobbyFraming {
  private at?:number
  advance(s:Pick<WorldState,'phase'|'reduced'|'dt'>,wide:boolean){
    const target=s.phase==='entry'&&wide?1:0
    if(this.at===undefined||s.reduced||!wide)this.at=target
    else {
      const travel=clamp(s.dt,0,.05)/.84
      this.at+=clamp(target-this.at,-travel,travel)
    }
    return smooth(this.at)
  }
}
