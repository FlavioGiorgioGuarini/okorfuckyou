import {MAX_GAP} from '../gesture'

/** Estimates only delivery to the display. Never add this lead to the
 * transport, the attack clock, or the timestamps used to confirm a gesture. */
export class Presentation {
  private interval=0
  private cost=0
  private lastFrame=0
  private lastInput=0
  private congestedUntil=0
  private criticalUntil=0
  private quietUntil=0
  private windowEnd=0
  private refreshBy=0
  private reserveUntil=0
  private peak=0
  private contactUntil=0
  private impactTimer?:ReturnType<typeof setTimeout>
  private impactDeadline=0
  private caption=-1
  private captionUntil=0

  reset(){
    this.release()
    this.interval=this.cost=this.lastFrame=this.lastInput=0
    this.caption=-1;this.captionUntil=this.peak=0
    this.criticalUntil=this.quietUntil=this.congestedUntil=0
  }

  measure(start:number,end:number){
    const gap=this.lastFrame?start-this.lastFrame:0
    const work=Math.max(0,end-start)
    this.lastFrame=start
    // Reject a lone compilation or suspended interval when predicting the
    // next presentation. Repeated slow frames still influence the estimate.
    if(gap>0&&gap<MAX_GAP*1.5)this.interval+=.24*(gap-this.interval)
    this.cost+=.21*(Math.min(work,65)-this.cost)
    // A very slow driver can stall on the next swap even when the last
    // CPU submission was cheap. Decay the observed peak over several draws.
    this.peak=Math.max(this.peak*.925,Math.min(280,Math.max(gap,work)))
    if(work>MAX_GAP*.48||gap>MAX_GAP*.68){
      this.congestedUntil=end+1300
      if(work>MAX_GAP*.54||gap>MAX_GAP*.64)this.criticalUntil=end+1300
      // Even if all recent captures expired, leave a slot for a fresh one.
      this.quietUntil=end+(this.criticalUntil>end?49:23)
    }
  }

  get lead(){
    return Math.min(.073,(.5*this.interval+this.cost)/1000)
  }

  /** A backed-up driver must be able to drain before the last attack
   * hands the clock over to the first name. Only coalesce preparatory
   * draws, never a contact or any part of the epilogue. */
  yieldToImpact(now:number,remaining:number,wake?:()=>void){
    if(!(remaining>0)||this.interval<62&&this.cost<35)return false
    const ms=remaining*1000
    // The compositor can hold rAF even after submissions stop. Arrange a
    // second chance to sample the clock before the final two slow draws.
    // A quantised audio clock can wake us early. Bound any retries.
    if(wake&&ms<=420&&this.impactTimer===undefined){
      if(!this.impactDeadline)this.impactDeadline=now+ms+32
      if(now+ms<=this.impactDeadline)this.impactTimer=setTimeout(()=>{
        this.impactTimer=undefined
        wake()
      },Math.max(4,Math.ceil(ms)+2))
    }
    const reserve=Math.min(210,Math.max(this.peak-32,this.interval*1.35))
    if(ms>reserve)return false
    if(!this.contactUntil)this.contactUntil=now+reserve
    // Keep an early alarm from submitting a blocking draw a few ms
    // before contact. A stalled transport releases both windows.
    if(now>=this.contactUntil&&now>=this.impactDeadline)return false
    this.lastFrame=0
    return true
  }

  /** A long draw can block both the alarm and the DOM observer that paints
   * the next name. On a struggling renderer leave the main thread free for
   * the pending alarm. This neither presents a name early nor retimes audio.
   * Bound the hold even if the device clock stalls after scheduling. */
  yieldToCaption(now:number,index:number,untilAlarm:number){
    if(untilAlarm<=0||index<0||!Number.isFinite(untilAlarm))return false
    if(this.interval<57&&this.cost<34&&now>=this.congestedUntil)return false
    const horizon=Math.max(Math.min(116,Math.max(60,this.interval+this.cost)),Math.min(210,this.peak-58))
    if(untilAlarm*1000>horizon)return false
    if(index!==this.caption){
      this.caption=index
      this.captionUntil=now+horizon
    }
    if(now>=this.captionUntil)return false
    this.lastFrame=0
    return true
  }

  /** Under severe contention a long GPU submission can consume nearly all
   * of the valid capture window. Briefly give that slice to the camera and
   * the live HTML progress indicator. Never reuse or synthesize a hand. */
  sample(captured:number,now:number,holding:boolean){
    // A camera at 10–15 Hz can coexist with a responsive 60 Hz renderer.
    // Only measured rendering stalls justify yielding the display.
    if(this.cost>35||this.interval>64){
      const gap=captured-this.lastInput
      if(now-captured>MAX_GAP*.5||(this.lastInput&&gap>MAX_GAP*.68))
        this.congestedUntil=now+1300
      if(now-captured>MAX_GAP*.72||(this.lastInput&&gap>MAX_GAP*.87))
        this.criticalUntil=now+1300
    }
    this.lastInput=captured
    if(!holding){
      // A stale or missing capture still clears the gesture in Gate. Do not
      // start another costly draw before a fresh camera frame can arrive.
      this.refreshBy=0
      return
    }
    if(!this.windowEnd||now>=this.windowEnd+MAX_GAP)this.windowEnd=now+790
    this.refreshBy=Math.min(this.windowEnd,now+MAX_GAP*.91)
    if(this.congestedUntil>now)this.reserveUntil=this.windowEnd
  }

  release(){
    if(this.impactTimer!==undefined)clearTimeout(this.impactTimer)
    this.impactTimer=undefined
    this.contactUntil=this.impactDeadline=0
    this.windowEnd=this.refreshBy=this.reserveUntil=0
    this.lastInput=0
  }

  yieldToCamera(now:number){
    const priority=now<this.refreshBy
    const skip=now<this.reserveUntil||now<this.congestedUntil&&(
      now<this.quietUntil+(priority?37:0)||priority&&now<this.criticalUntil)
    // An intentional gap is not another instance of driver contention.
    if(skip)this.lastFrame=0
    return skip
  }
}
