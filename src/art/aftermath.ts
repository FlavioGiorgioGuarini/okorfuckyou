import {type DataTexture} from 'three'
import {Ink,pigment,plus,smooth,type P} from './ink'
import type {WorldState} from '../world'
import type {Gloves} from './gloves'
import type {Shot} from './cinema'
const {sin,PI}=Math

/** Only the final stroke belongs to the player. Alma and the gatekeeper are posed in 3D. */
export class Aftermath extends Ink {
  constructor(noise:DataTexture, _gloves:Gloves) {
    super(pigment(noise,'INK'),1200)
    this.visible=false
  }

  private lastStitch(c:Shot){
    // The operator starts again behind us.
    const u=smooth((c.t-20.4)/2.3)
    const here:P=[-.245+.49*u,.287,-.064]
    if(u>0){
      const eye=plus(here,[.044,.173+.032*sin(u*PI*8),0])
      this.tube(here,eye,.001,.038,.007,5)
      this.disc(eye,.009,.013,.011,8)
      this.disc(plus(eye,[0,0,.01]),.004,.008,1.95,7)
      this.line(eye,plus(eye,[.18,.19,0]),.003,.011)
      this.line([-.27,.287,-.043],here,.003,.016)
      for(let j=0;j<15*u;j++){
        const x=-.236+j*.0337
        this.line([x-.005,.306,-.023],[x+.009,.267,-.023],.004,.038)
      }
    }
  }


  draw(_s:WorldState,c:Shot|undefined,_aspect:number){
    this.visible=!!c?.live&&c.t>20.4
    if(!this.visible||!c){
      this.geometry.setDrawRange(0,0)
      return
    }
    this.clearInk()
    this.lastStitch(c)
    this.finish()
  }
}
