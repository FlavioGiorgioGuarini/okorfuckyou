import type {RailMotion} from '../art/rail'
import {recordId} from './impact'

const clamp=(x:number)=>Math.max(0,Math.min(x,1))
type Bed={source:AudioBufferSourceNode,gain:GainNode,tone:BiquadFilterNode,pan:StereoPannerNode}
type Signal={name:string,gain:number,pan:number,tag:string,rate:number,at:number}

// Only physical axle crossings fire a joint. Reusing an 8 m mesh cannot emit
// any sound. The two unsynchronized stereo beds represent the rolling mass.
export class Carriage {
  private beds:Bed[]=[]
  private last=-1
  private speed=0
  private strain=0
  private nextLink=0
  private nextPull=0
  private nextBrake=0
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
    for(const bed of this.beds)bed?.source.stop()
    this.beds=[]
    this.last=-1
    this.speed=this.strain=this.nextPull=this.nextLink=this.nextBrake=0
    this.seed=undefined
  }
  update(m:RailMotion,ctx:AudioContext,out:AudioNode,records:Map<string,AudioBuffer>,
    play:(s:Signal)=>void,reduced:boolean){
    const t=ctx.currentTime
    const dt=this.last<0?.016:Math.max(.001,t-this.last)
    if(this.last===t)return
    if(this.seed!==(m.seed??0)){
      this.seed=m.seed??0
      this.random=Number.isInteger(this.seed)?this.seed>>>0:Math.floor(this.seed*4294967296)>>>0
      this.previous={}
    }
    const v=Math.abs(m.speed)
    const speed=clamp(v/6.5)
    const motion=clamp((v-.018)/.44)
    const damping=(m.phase==='scare'?.52:m.phase==='ending'?.54:1)*(reduced?.73:1)
    const slowing=clamp((this.speed-v)/dt*.09)
    const strain=clamp(m.strain)
    const snap=clamp((strain-this.strain)/dt*.17)
    // scoreImpact already contains the loaded links and arrest. Keep the
    // bearings rolling, but do not strike the same chain twice at contact.
    const until=m.contactIn??Infinity
    const arrest=until<.096&&until>-.22
    const side=m.pan*.82
    const emit=(name:string,tag:string,gain:number,pan=side,rate=1,at=0)=>
      play({name,tag:'rail:'+tag,gain:gain*damping,pan,rate,at})
    for(const [i,name] of ['wheel','bearing'].entries()){
      const buffer=records.get(name)
      if(!buffer)continue
      let bed=this.beds[i]
      if(!bed&&v>.018){
        const source=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createStereoPanner(),tone=ctx.createBiquadFilter()
        Object.assign(source,{cue:'rail:'+name,asset:'v3/'+recordId(name)})
        source.loop=true
        source.buffer=buffer
        gain.gain.value=0
        tone.type='lowpass'
        tone.Q.value=.49
        source.connect(tone).connect(gain).connect(pan).connect(out)
        source.start(t,buffer.duration*(this.random%127/127))
        bed=this.beds[i]={source,gain,pan,tone}
      }
      if(!bed)continue
      const {gain,source,tone,pan}=bed
      const rolling=motion*(.073+.07*speed+.032*strain)
      const bearing=motion*(.012+.082*speed+.05*slowing)
      gain.gain.setTargetAtTime((i?bearing:rolling)*damping,t,v>.018?.043:.009)
      tone.frequency.setTargetAtTime((i?1750:770)+2150*speed+1310*strain+1740*slowing,t,.06)
      source.playbackRate.setTargetAtTime((i?.64:.58)+speed*(i?.69:.52),t,.045)
      pan.pan.setTargetAtTime(.42*side+(i?.09:-.09),t,.07)
    }
    if(v>.12&&this.speed<=.12)emit('slip','start',.116)
    if(v<this.speed&&slowing>.23&&t>=this.nextBrake&&this.speed>.23){
      this.nextBrake=t+.54
      emit('brake','brake',.078+.062*slowing,side,.88+.17*speed)
    }
    for(const {side,ago,cart,axle} of m.hits){
      if(ago<0||ago>.205)continue
      emit(this.pick('joint',3),'joint:'+cart+':'+axle,(.049+.069*speed)*(axle?.79:1),
        side*(cart<2?.61:.82),.92+.113*speed+axle*.062,Math.max(0,.005-ago))
    }
    if(m.bolt)emit('squeal','bolt',.29,.84)
    if(arrest||m.stop){
      // A scored arrest already includes the pin and release, except for
      // reverse where the room vanishes. The physical flag never doubles it.
      if(!arrest&&m.phase!=='scare'&&m.phase!=='ending')emit(strain>.62?'pin':'bond','stop',.33)
      this.nextPull=t+.29
      this.nextLink=t+.16
    }else if(snap>.23&&t>=this.nextPull&&this.last>=0&&dt<.22){
      this.nextPull=t+.31
      this.nextLink=t+.11
      emit(this.pick('pull',2),'tension',.116+.143*snap,side,.92+.09*strain)
    }else if(m.rattle>.081&&t>=this.nextLink){
      this.nextLink=t+.13+.47*(1-clamp(m.rattle))
      emit(this.pick('link',3),'link',.046+.108*clamp(m.rattle),side,.94+.15*strain)
    }
    this.speed=v
    this.strain=strain
    this.last=t
  }
}
