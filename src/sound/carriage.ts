import type {RailMotion} from '../art/rail'

const clamp=(x:number)=>Math.max(0,Math.min(x,1))
type Signal={name:string,gain:number,pan:number,tag:string,rate:number,at:number}

// The rolling recordings include a struck chain at each loop boundary.
// This transport has no access to the audio graph. It can only emit a
// single transient on a physical event, never start a continuous source.
export class Carriage {
  private soundedJoint=false
  private pulled=false
  private last=-1
  private speed=0
  private strain=0
  private random=1
  private seed?:number
  private previous:Record<string,number>={}
  private pick(type:string,n:number){
    this.random=(Math.imul(this.random,1664525)+1013904223)>>>0
    const skip=this.previous[type]
    let i=Math.floor(this.random/4294967296*(skip===undefined?n:n-1))
    if(skip!==undefined&&i>=skip)i++
    this.previous[type]=i
    return type+'ABC'[i]
  }
  clear(){
    this.last=-1
    this.speed=this.strain=0
    this.soundedJoint=this.pulled=false
    this.seed=undefined
  }
  update(m:RailMotion,t:number,play:(s:Signal)=>void,reduced:boolean){
    // Keep measuring across a cut so an already rolling trolley won't
    // manufacture a new start, a brake or a tug when it enters the shot.
    // Unscored rail measurements (no phase) expose every axle for inspection.
    const v=Math.abs(m.speed)
    const strain=clamp(m.strain)
    if(m.phase!==undefined&&m.phase!=='scare'){
      this.soundedJoint=this.pulled=false
      this.last=t
      this.speed=v
      this.strain=strain
      return
    }
    const dt=this.last<0?.016:Math.max(.001,t-this.last)
    if(this.last===t)return
    if(this.seed!==(m.seed??0)){
      this.seed=m.seed??0
      this.random=Number.isInteger(this.seed)?this.seed>>>0:Math.floor(this.seed*4294967296)>>>0
      this.previous={}
    }
    const speed=clamp(v/6.5)
    const damping=(m.phase==='scare'?.42:1)*(reduced?.73:1)
    const snap=clamp((strain-this.strain)/dt*.17)
    // scoreImpact already contains the loaded links and arrest. Keep the
    // wheel contact, but do not strike the same chain twice at contact.
    const until=m.contactIn??Infinity
    const arrest=until<.096&&until>-.22
    const side=m.pan*.82
    const emit=(name:string,tag:string,gain:number,pan=side,rate=1,at=0)=>
      play({name,tag:'rail:'+tag,gain:gain*damping,pan,rate,at})
    if(v>.12&&this.speed<=.12&&this.last<0)emit('slip','start',.085)
    // An axle burst from the four carts would otherwise stack up to
    // eight samples after a slow frame. Keep the first contact in the shot.
    for(const {side,ago,cart,axle} of m.hits){
      if(ago<0||ago>.205)continue
      if(m.phase&&this.soundedJoint)break
      this.soundedJoint=true
      emit(this.pick('joint',3),'joint:'+cart+':'+axle,(.049+.069*speed)*(axle?.79:1),
        side*(cart<2?.61:.82),.92+.113*speed+axle*.062,Math.max(0,.005-ago))
    }
    if(m.bolt)emit('squeal','bolt',.29,.84)
    if(arrest||m.stop){
      this.pulled=true
    }else if(!this.pulled&&strain>.54&&snap>.23&&this.last>=0&&dt<.22){
      this.pulled=true
      emit(this.pick('pull',2),'tension',.086+.105*snap,side,.92+.09*strain)
    }
    this.speed=v
    this.strain=strain
    this.last=t
  }
}
