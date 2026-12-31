// Keep the remainder when a display interval does not divide 1/30 s.
// Reset on a pause or resolution change so there are no catch-up bursts.
export class FramePacer {
  private next=0
  private static interval=1000/30

  reset(){this.next=0}

  admit(now:number,minimum:boolean){
    if(!minimum){this.reset();return true}
    if(now+.5<this.next)return false
    const step=FramePacer.interval
    this.next=(!this.next||now-this.next>=step ? now : this.next)+step
    return true
  }
}
