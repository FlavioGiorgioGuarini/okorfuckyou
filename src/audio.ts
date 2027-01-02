import {accent,grateReply,otherContacts} from './sound/witness'
import {assetBytes} from './asset'
import { downbeat, LOOP_BEATS, markerPulse, score, secondsPerBeat } from './sound/timing'
import { foley, type Cue } from './sound/foley'
import { chainRate, restraintImpact } from './sound/restraint'
import { CutClock, recallTime } from './sound/recall'
import { rescueRate, rescueVoice } from './sound/rescue'
import { introduction, threshold, type CuePoint } from './sound/direction'
import {people} from './story'
import { voiceKey,reactionTiming, type Reaction } from './reactions'
import { materialPcm, prelude, scoreImpact, mixes, thirdTracks, resonanceRate, type Material, type Emission } from './sound/impact'
import type { EventFrame, Kind } from './events'
import { recordings, recordId } from './sound/impact'
import { Carriage } from './sound/carriage'
import type { RailMotion } from './art/rail'

type Transport = {
  source: AudioBufferSourceNode
  gain: GainNode
  start: number
  seconds: number
  track: number
}

const keepsake=(slot:number)=>'object'+(people[slot]?.wardId===14?6:people[slot]?.wardId??0)
const levelsOff = {kick:0, bass:0, high:0, beat:0}
const file = (track: number, version: 1|2|3) => (import.meta.env?.BASE_URL ?? './') + 'sound/v'+version+'/' + String(track).padStart(2,'0') + '.flac'

const bank=new Map<string,ArrayBuffer>()
export async function preloadAudio(done:(count:number,total:number)=>void){
  // v2 contains superseded performances. v3 begins with the active
  // dialogue pairs, followed by the mixes (including all 14 keepsakes).
  const unused=new Set(['draw','wheel','bearing','brake','linkA','linkB','linkC','bond','pin'])
  const files=[
    ...score.map((_,track)=>({version:1 as const,track})),
    ...Array.from({length:28},(_,track)=>({version:3 as const,track})),
    ...recordings.filter(name=>!unused.has(name)).map(name=>({version:3 as const,track:recordId(name)}))
  ]
  let next=0,loaded=0
  async function lane(){
    while(next<files.length){
      const {track,version}=files[next++]
      const path=file(track,version)
      for(let attempt=0;!bank.has(path);attempt++){
        try{
          const bytes=await download(track,new AbortController(),version)
          if(bytes.byteLength<42||new DataView(bytes).getUint32(0)!==0x664c6143)throw Error('FLAC')
          bank.set(path,bytes)
        }catch(e){
          if(attempt>=retryAfter.length)throw Error('Audio non disponibile · '+path.split('/').slice(-2).join('/'),{cause:e})
          await new Promise(resolve=>setTimeout(resolve,retryAfter[attempt]))
        }
      }
      done(++loaded,files.length)
    }
  }
  await Promise.all(Array.from({length:5},lane))
}

const retryAfter = [800, 2200]

// Measure network inactivity, not total time. A slow stream that makes progress
// keeps its original request and does not compete with its own retry.
async function download(track: number, request: AbortController, version:1|2|3=1) {
  // decodeAudioData detaches its input. Keep the compressed bank intact for retries and replay.
  const source=bank.get(file(track,version))
  if(source)return source.slice(0)
  if(import.meta.env?.BASE_URL)return assetBytes(file(track,version),request.signal)
  let timeout: ReturnType<typeof setTimeout>
  const renew = () => {
    clearTimeout(timeout)
    timeout = setTimeout(() => request.abort(), 12000)
  }
  renew()
  try {
    const {signal} = request
    const response = await fetch(file(track,version), {credentials:'omit',signal})
    if (!response.ok) throw Object.assign(new Error('HTTP '+response.status), {status:response.status})
    renew()
    if (!response.body || typeof TransformStream==='undefined') return await response.arrayBuffer()
    const progress = new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        if (chunk.length) renew()
        controller.enqueue(chunk)
      }
    })
    return await new Response(response.body.pipeThrough(progress,{signal})).arrayBuffer()
  } finally { clearTimeout(timeout!) }
}

export class Sound {
  private ctx?: AudioContext
  private bus!: DynamicsCompressorNode
  private fft!: AnalyserNode
  private music?: GainNode
  private scoreVolume?: GainNode
  private effects?: GainNode
  private notch?: BiquadFilterNode
  private waiting?: {phase:'entry'|'play',cursor:number,cycle:number}
  private shot?: {key:string,kind:Kind,clock:CutClock,origin:number,sounding:boolean,booked:boolean}
  private seam?: {track:number,at:number,joined:boolean,omit:boolean,torn?:readonly number[]}
  private trim?: GainNode
  private volumes=[1,1,1]
  private reduced=false
  private inEntry=false
  private prologue?: {number:number,points:CuePoint[],cursor:number}
  private reaction?: {clock:CutClock,start:number,key:number,index:number}
  private vocalPair = -1
  private vocals = new Map<number,AudioBuffer>()
  private vocalRequests = new Map<number,AbortController>()
  private spectrum = new Uint8Array(512)
  private buffers = new Map<number, Promise<AudioBuffer>>()
  private downloads = new Map<number, AbortController>()
  private retry?: ReturnType<typeof setTimeout>
  private deferred?: () => void
  private sfx = new Map<string, AudioBuffer>()
  private recorded = new Map<string,AudioBuffer>()
  private loading = new Map<string,AbortController>()
  private pendingMixes = new Set<string>()
  private carriage = new Carriage()
  private breathTake = 0
  private wakeUntil = 0
  private lost = new Set<number>()
  private voices = new Map<AudioBufferSourceNode, GainNode>()
  private chainSource?: AudioBufferSourceNode
  private starts = new WeakMap<AudioBufferSourceNode,number>()
  private cancelWake?: () => void
  private cut = new CutClock()
  private previousClock = -1
  // A system interruption cancels future sources. Explicit pause suspends
  // the context and leaves them in place, relative to the original master.
  private pendingRecall:number[]=[]
  private current?: Transport
  private pending?: Transport
  private wanted = 0
  private revision = 0
  private paused = false
  private lastTick = -1
  private nextVoice = 0
  private clock?: ReturnType<typeof setInterval>

  private prepared?:Promise<void>

  /** Decode into the same pools used by read() and prime(). This context
   * has no hardware output and never starts rendering. A serial decode keeps
   * only one disposable copy of a compressed file alive at a time. */
  prepare(progress?:(value:number)=>void):Promise<void>{
    return this.prepared??=this.decodeEntry(progress).catch(error=>{
      this.prepared=undefined
      throw error
    })
  }
  private async decodeEntry(progress?:(value:number)=>void){
    const voices=['needle','thread','jaw','airA','airB','airC','airD',
      ...recordings.filter(name=>name.startsWith('object'))]
    let ready=0
    const step=()=>progress?.(++ready/(voices.length+3))
    const decoder=new OfflineAudioContext(1,1,44100)
    const revision=this.revision
    const decode=async(track:number,version:1|3)=>{
      const path=file(track,version)
      try{
        const bytes=bank.get(path)
        if(!bytes)throw Error('FLAC assente')
        // STREAMINFO. A partial response can still decode a short prefix.
        const header=new DataView(bytes)
        const format=header.getUint32(18)
        const duration=header.getUint32(22)/(format>>>12)
        const channels=1+((format>>>9)&7)
        const clip=await decoder.decodeAudioData(bytes.slice(0))
        if(revision!==this.revision)throw Error('Avvio interrotto')
        if(!Number.isFinite(duration)||duration<=0||clip.numberOfChannels!==channels||
          !clip.length||Math.abs(clip.duration-duration)>.005)throw Error('FLAC incompleto')
        return clip
      }catch(error){
        throw Error('Audio non disponibile · '+path.split('/').slice(-2).join('/'),{cause:error})
      }
    }
    for(const track of [0,1]){
      if(!this.buffers.has(track))this.buffers.set(track,Promise.resolve(await decode(track,1)))
      step()
    }
    // A replay's prologue may call back any previous victim, including 14.
    for(const name of voices){
      if(!this.recorded.has(name))this.recorded.set(name,await decode(recordId(name),3))
      step()
    }
    this.foleyBuffer(decoder,'confirm',0)
  }

  /** Safe for an autoplay attempt. Call again synchronously in the ENTRA handler. */
  async unlock() {
    if (!this.ctx) {
      const ctx = this.ctx = new AudioContext({latencyHint:'interactive'})
      this.bus = ctx.createDynamicsCompressor()
      this.bus.threshold.value = -6
      this.bus.knee.value = 6
      this.bus.ratio.value = 12
      this.bus.attack.value = .002
      this.bus.release.value = .11
      this.fft = ctx.createAnalyser()
      this.fft.fftSize = 1024
      this.fft.smoothingTimeConstant = .39
      this.fft.minDecibels = -85
      this.fft.maxDecibels = -15
      this.music = ctx.createGain()
      this.scoreVolume=ctx.createGain()
      this.effects=ctx.createGain()
      this.trim=ctx.createGain()
      this.notch=ctx.createBiquadFilter()
      this.notch.type='peaking'
      this.notch.gain.value=0
      this.notch.Q.value=.74
      this.music.connect(this.notch).connect(this.scoreVolume).connect(this.bus)
      this.effects.connect(this.bus)
      this.scoreVolume.gain.value=this.volumes[1]
      this.effects.gain.value=this.volumes[2]
      this.trim.gain.value=.84*this.volumes[0]
      // Unity slope up to 0.75. Soft limiting before the master trim, with
      // inter-sample headroom, applies equally to score, Foley and the creature.
      const ceiling=ctx.createWaveShaper()
      ceiling.curve=Float32Array.from({length:4097},(_,i)=>{
        const x=i/2048-1
        return Math.abs(x)<.75 ? x : Math.sign(x)*(.75+.23*Math.tanh((Math.abs(x)-.75)/.23))
      })
      this.bus.connect(ceiling).connect(this.trim).connect(this.fft).connect(ctx.destination)
      this.clock = setInterval(() => this.remember(), 66)
      // Give the camera and scene priority over attack-only samples.
      this.prime('needle','thread','jaw','airA')
      ctx.addEventListener('statechange',()=>{
        // A system interruption may suspend only Web Audio. Explicit pauses
        // freeze the whole timeline and therefore keep the booked sources.
        if (ctx!==this.ctx || this.paused || ctx.state==='running') return
        this.cancelRecall()
        this.abandonBooking()
        this.fadeVoices()
      })
    }
    if (this.paused) return
    const resumed = this.ctx.resume()
    if (!this.current && !this.pending) this.play(this.wanted)
    // An autoplay-blocked resume can remain pending indefinitely.
    void resumed.catch(() => {})
  }

  mix(master:number, music:number, effects:number, reduced=false) {
    this.reduced=reduced
    this.volumes=[master,music,effects*(reduced ? .68 : 1)]
      .map(x=>Number.isFinite(x) ? Math.min(1,Math.max(0,x)) : 0)
    const now=this.ctx?.currentTime ?? 0
    this.trim?.gain.setTargetAtTime(.84*this.volumes[0],now,.012)
    this.scoreVolume?.gain.setTargetAtTime(this.volumes[1],now,.012)
    this.effects?.gain.setTargetAtTime(this.volumes[2],now,.012)
  }

  entry(replay:boolean) {
    if(!replay&&this.waiting?.phase==='entry'){this.inEntry=true;return}
    this.waiting=undefined
    if (!this.ctx || this.paused || this.ctx.state!=='running') return
    this.fadeVoices()
    this.inEntry=true
    if(!replay)return
    const base=this.ctx.currentTime
    for (const [at,name,index,gain,pan] of threshold(replay)) {
      this.oneShot(name,index,base+at,gain,pan)
    }
  }

  intro(number:number,duration=14,previousTorn:number[]=[]) {
    this.prologue={number,points:introduction(number,duration,previousTorn),cursor:0}
    for(const [,cue,i] of this.prologue.points)if(cue==='echo'||cue==='save')this.prime(keepsake(i))
    // The penultimate introduction withdraws all music until the next scene.
    if (number===13 && this.music && this.ctx) {
      this.music.gain.cancelScheduledValues(this.ctx.currentTime)
      this.music.gain.setTargetAtTime(0,this.ctx.currentTime,.075)
    }
  }

  private material(ctx:AudioContext,name:Material){
    let b=this.sfx.get(name)
    if(!b){
      const pcm=materialPcm(name)
      b=ctx.createBuffer(1,pcm.length,resonanceRate)
      b.copyToChannel(pcm,0)
      this.sfx.set(name,b)
    }
    return b
  }

  // Only short, already mixed cues are public. Keep at most three FLAC
  // decoders in flight, plus the active music and the next dialogue pair.
  private prime(...names:string[]){
    const ctx=this.ctx
    if(typeof window==='undefined'||!ctx)return
    for(const name of names)if(!this.recorded.has(name)&&!this.loading.has(name))this.pendingMixes.add(name)
    while(this.pendingMixes.size&&this.loading.size<3){
      const name=this.pendingMixes.values().next().value!
      this.pendingMixes.delete(name)
      const request=new AbortController()
      this.loading.set(name,request)
      void download(recordId(name),request,3).then(data=>ctx.decodeAudioData(data))
        .then(buffer=>{
          if(!request.signal.aborted&&this.ctx===ctx)this.recorded.set(name,buffer)
        }).catch(()=>{ /* The local acoustic model can still cover an unavailable recording. */ })
        .finally(()=>{
          if(this.loading.get(name)===request)this.loading.delete(name)
          if(this.ctx===ctx)this.prime()
        })
    }
  }

  rail(motion:RailMotion){
    const ctx=this.ctx
    if(!ctx||ctx.state!=='running'||this.paused||!this.effects)return
    const now=ctx.currentTime
    this.carriage.update(motion,now,c=>this.soundAt(c,now,false),this.reduced)
  }

  private soundAt(c:Omit<Emission,'name'>&{name:string},origin:number,reduced:boolean){
    const ctx=this.ctx
    if(!ctx||ctx.state!=='running'||this.paused)return
    const at=origin+c.at
    if(at<ctx.currentTime-.07)return
    const recorded=this.recorded.get(c.name)
    if(!recorded&&c.tag.startsWith('rail:'))return
    const source=ctx.createBufferSource(), gain=ctx.createGain(),pan=ctx.createStereoPanner()
    Object.assign(source,{cue:c.tag,asset:recorded?'v3/'+recordId(c.name):'model:'+c.name})
    source.buffer=recorded??this.material(ctx,c.name as Material)
    source.playbackRate.value=c.rate
    pan.pan.value=c.pan
    const start=Math.max(ctx.currentTime,at)
    if(reduced){
      // Reduce the gradient as well as the peak of each contact.
      gain.gain.setValueAtTime(0,start)
      gain.gain.linearRampToValueAtTime(c.gain*.76,start+.071)
    }else gain.gain.value=c.gain
    source.connect(gain).connect(pan).connect(this.effects??this.bus)
    this.starts.set(source,start)
    this.voices.set(source,gain)
    source.onended=()=>this.voices.delete(source)
    source.start(start)
  }

  /** The silent first load is allowed to pass unplayed cues. Nothing queued on
   * a blocked context will suddenly play when the visitor presses ENTRA. */
  omen(phase:'entry'|'play',age:number,reduced:boolean){
    if(this.paused)return
    if(this.waiting?.phase!==phase)this.waiting={phase,cursor:0,cycle:-1}
    const w=this.waiting, title=phase==='entry'
    const origin=(this.ctx?.currentTime??0)-age
    if(title)while(w.cursor<prelude.length&&prelude[w.cursor].at<=age+.066){
      const c=prelude[w.cursor]
      // On a cold load give the first breath its full preload window.
      // Let the image continue in silence if the recording misses its cue.
      if(c.tag==='condensation'&&!this.recorded.has(c.name)){
        if(age<c.at+.068)break
      }else if(age<=c.at+.068)this.soundAt(c,origin,reduced)
      w.cursor++
    }
    const first=(title?8.22:9.5)-.79,period=title?16.73:14.19
    const cycle=Math.floor((age+.06-first)/period)
    if(cycle<=w.cycle)return
    w.cycle=cycle
    const at=first+period*cycle
    const variation='air'+'ABCD'[(cycle+(title?0:1))%4]
    if(age<=at+.068&&!reduced)this.soundAt({at,name:this.recorded.has(variation)?variation:'draw',gain:title?.179:.141,
      pan:.28*(cycle%2?1:-1),tag:'hesitation',rate:.98+.03*(cycle%3)},origin,false)
  }

  private shapeBed(f:EventFrame,origin:number){
    const now=this.ctx?.currentTime??0
    const music=this.music?.gain, notch=this.notch
    if(!music||f.kind==='calm')return
    const {freq,depth,bed}=mixes[f.kind]
    // Let the most characteristic register through the music. No added gain.
    const at=origin+f.impact, pull=f.reduced?.32:1
    const m=Math.max(now,at-f.rush-.04)
    music.cancelScheduledValues(now)
    music.setValueAtTime(music.value,now)
    music.linearRampToValueAtTime(1-(1-bed)*pull,Math.min(m,now+.42))
    music.linearRampToValueAtTime(1-(1-bed*.53)*pull,m)
    music.linearRampToValueAtTime(1,at+(f.final?.36:.52))
    if(notch){
      notch.frequency.setValueAtTime(freq,now)
      notch.gain.cancelScheduledValues(now)
      notch.gain.setValueAtTime(notch.gain.value,now)
      notch.gain.linearRampToValueAtTime(-depth*pull,m)
      notch.gain.linearRampToValueAtTime(0,at+.41)
    }
  }

  /** Reserve all impacts against the very same origin used by eventTime.
   * The origin and the score survive tracking recalibration and explicit pause. */
  event(f:EventFrame,torn?:readonly number[]){
    if(this.paused)return
    const ctx=this.ctx
    const sounding=ctx?.state==='running'
    const previous=this.shot?.key===f.key?this.shot:undefined
    // A blocked first frame owns the graphics clock only. If sound returns
    // before contact, rebase once at the current pose. Never repeat an event
    // that was already booked or play a knock from the silent interval.
    const age=Math.max(f.age,previous?.clock.seconds??0)
    if(previous&&(previous.booked||!sounding||age>=f.impact||f.kind==='calm'||this.seam?.joined))return
    const origin=(ctx?.currentTime??0)-age
    const clock=new CutClock()
    clock.update(age,sounding,age)
    if(f.final&&f.kind in thirdTracks){
      const track=thirdTracks[f.kind as keyof typeof thirdTracks]
      this.seam={track,at:origin+f.impact,joined:false,omit:!sounding,torn:torn?.slice()}
      this.transition(track)
    }
    this.shot={key:f.key,kind:f.kind,clock,origin,sounding,booked:sounding}
    if(!sounding||f.kind==='calm')return
    this.shapeBed(f,origin)
    for(const c of scoreImpact(f))if(!previous||c.at>=age)this.soundAt(c,origin,f.reduced)
  }

  private abandonBooking(){
    if(!this.shot?.sounding||this.paused)return
    this.shot.sounding=false
    this.cancelRecall()
    if(this.seam&&!this.seam.joined){
      this.seam.omit=true
      if(this.pending?.track===this.seam.track){
        this.pending.source.stop()
        this.current?.gain.gain.cancelScheduledValues(this.ctx?.currentTime??0)
        this.pending=undefined
      }
    }
    this.fadeVoices()
    this.restoreBed()
  }

  eventTime(kind:Kind,rawAge:number){
    const shot=this.shot
    if(!shot||shot.kind!==kind)return rawAge
    if(this.paused||this.wakeUntil>performance.now()&&this.ctx?.state==='suspended')return shot.clock.seconds
    const ctx=this.ctx, elapsed=(ctx?.currentTime??0)-shot.origin
    const running=shot.sounding&&ctx?.state==='running'
    // A render stall caps rawAge's step, but cannot move a source which
    // Web Audio has already scheduled. Follow forward progress on that
    // context; freeze, suspension and clock reversal still fall back.
    const t=shot.clock.update(rawAge,running,elapsed,running&&shot.booked)
    if(!running||Math.abs(elapsed-t)>.085)this.abandonBooking()
    return t
  }

  private read(track: number) {
    let promise = this.buffers.get(track)
    if (!promise) {
      const ctx = this.ctx!
      const request = new AbortController()
      this.downloads.set(track,request)
      promise = download(track,request)
        .finally(() => {
          if (this.downloads.get(track)===request) this.downloads.delete(track)
        })
        .then(data => ctx.decodeAudioData(data))
      this.buffers.set(track, promise)
      void promise.catch(() => {
        if (this.buffers.get(track)===promise) this.buffers.delete(track)
      })
    }
    return promise
  }

  private prepareVoices(index: number) {
    const ctx = this.ctx
    if (!ctx || index===this.vocalPair) return
    this.vocalPair=index
    for (const request of this.vocalRequests.values()) request.abort()
    this.vocalRequests.clear()
    this.vocals.clear()
    if (index<0 || index>=14) return
    for (const key of [2*index,2*index+1]) {
      const request = new AbortController()
      this.vocalRequests.set(key,request)
      void download(key,request,3)
        .then(data => ctx.decodeAudioData(data))
        .then(buffer => {
          if (!request.signal.aborted && this.ctx===ctx) this.vocals.set(key,buffer)
        })
        .catch(() => { /* rescueVoice follows the same score without a connection. */ })
        .finally(() => {
          if (this.vocalRequests.get(key)===request) this.vocalRequests.delete(key)
        })
    }
  }

  private primeProps(id:string){
    const save=accent(id,false),death=accent(id,true)
    if(save&&death)this.prime(save.name,death.name,...[...grateReply(id,false),
      ...otherContacts(id,false),...otherContacts(id,true)].map(hit=>hit.name))
  }

  encounter(slot:number,torn:readonly number[]){
    // Resuming a stored run bypasses track 1. prime also coalesces in-flight decodes.
    this.primeProps(people[slot].id)
    for(const i of torn)this.lost.add(i)
    const ward=people[slot].wardId
    this.play(2+(ward===14?people[slot-1].wardId:ward))
    this.prepareVoices(voiceKey(slot,false)/2)
    if(ward===14)this.prime('object6')
  }

  play(track: number) {
    if (!score[track]) throw new RangeError('Brano sconosciuto')
    if(track===this.seam?.track){
      // change('ending') confirms a transition booked during the preparation.
      // Let the contact, its tail, and the sample-zero loop live through the cut.
      if(!this.seam.joined){
        this.seam.joined=true
        this.advance(this.ctx?.currentTime??0)
        if(this.current?.track!==track&&this.pending?.track!==track){
          this.seam.omit=true
          const now=this.ctx?.currentTime??0
          if(this.current){
            const bed=this.current.gain.gain
            bed.cancelScheduledValues(now)
            bed.setValueAtTime(bed.value,now)
            bed.linearRampToValueAtTime(0,now+.03)
            this.current.source.stop(now+.035)
            this.current=undefined
          }
        }
      }
      return
    }
    this.shot=this.waiting=this.seam=undefined
    this.transition(track)
  }

  private transition(track:number){
    this.cancelWake?.()
    if (track!==this.wanted) {
      if (this.prologue || this.inEntry) this.skipCut()
      this.cut = new CutClock()
      this.pendingRecall.length=0
      this.reaction = undefined
      this.previousClock = -1
      if (track>=16 || this.wanted>=16) this.fadeVoices()
    }
    if (track===0) this.reset()
    this.wanted = track
    this.prepareVoices(track===1 ? 0 : track>=2 && track<=15 ? track-2 : -1)
    clearTimeout(this.retry)
    this.deferred = undefined
    const revision = ++this.revision
    if (!this.ctx) return
    if(track===1)for(const person of people)this.primeProps(person.id)
    if(track===1)this.prime('needle','thread','jaw','object0','crack','splice','airB','airC','airD','breath')
    if(track>=2&&track<=15){
      this.prime('object'+(track-2),'crack','splice','thread')
      if(track<15)this.prime('object'+(track-1))
      if(this.lost.size===2)this.prime('bite','breath','jointA','jointB','jointC','slip','pullA','pullB')
      if(this.lost.size===5)this.prime('eye','blind')
      if(this.lost.size===8)this.prime('fall','drip')
      if(this.lost.size===11)this.prime('plate','washer','squeal')
      if(track===15)this.prime('palms','double','reverse','steam','dive','suck','glass','jointA','jointB','jointC','slip','pullA','pullB')
    }
    this.advance(this.ctx.currentTime)
    // Cancel a queued switch immediately, even if the new choice is slow to load.
    if (this.pending && this.pending.track!==track) {
      this.pending.source.stop()
      this.current?.gain.gain.cancelScheduledValues(this.pending.start)
      this.pending = undefined
    }
    if(track===15)for(const route of [16,17,18])void this.read(route)
    this.queue(track,revision,0)
  }

  private queue(track: number, revision: number, attempt: number) {
    if (!this.ctx || revision!==this.revision) return
    if (this.seam?.track===track && (this.seam.joined || this.seam.omit))return
    if (this.paused) {
      this.deferred = () => this.queue(track,revision,attempt)
      return
    }
    // Keep the current loop playing while the next file is fetched and decoded.
    void this.read(track).then(buffer => {
      if (revision !== this.revision) return
      this.schedule(track, buffer)
      const next = track===15 ? [16,17,18] : track>=16 ? [0] : [track+1]
      for (const key of this.buffers.keys()) {
        if (key !== track && !next.includes(key)) {
          this.downloads.get(key)?.abort()
          this.buffers.delete(key)
        }
      }
      if(!this.seam)for (const key of next) void this.read(key)
    }, error => {
      if (revision !== this.revision) return
      const transient = error.name==='AbortError' || error.name==='TypeError' ||
        error.name==='NetworkError' || error.status>=500 || [408,425,429].includes(error.status)
      if (transient && attempt<retryAfter.length) {
        this.retry = setTimeout(() => this.queue(track,revision,attempt+1),retryAfter[attempt])
      } else console.warn('Audio locale non disponibile', track, error)
    })
  }

  private advance(now: number) {
    if (this.pending && now >= this.pending.start) {
      // Commit the old stop only once the next loop has actually started.
      this.current?.source.stop(this.pending.start+.06)
      this.current = this.pending
      this.pending = undefined
      this.lastTick = -1
    }
    return this.current
  }

  private schedule(track: number, buffer: AudioBuffer) {
    const ctx = this.ctx!
    const now = ctx.currentTime
    const old = this.advance(now)
    if (this.pending || old?.track===track) return
    const join=this.seam?.track===track?this.seam:undefined
    if(join&&(join.omit||join.joined||join.at<now+.022))return
    const start = join ? join.at : old ? downbeat(now,old.start,old.seconds) : now+.036
    if (old) {
      old.gain.gain.setValueAtTime(.77,start-(join?.054:0))
      old.gain.gain.linearRampToValueAtTime(0,start+(join?0:.055))
    }
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0,start)
    gain.gain.linearRampToValueAtTime(.77,start+.006)
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    Object.assign(source,{cue:'loop:'+track,asset:'v1/'+track})
    // Compensate for fractional-sample rounding so the OSSIA beat grid stays exact.
    const seconds = secondsPerBeat(track)
    source.playbackRate.value = buffer.duration / (LOOP_BEATS*seconds)
    source.connect(gain).connect(this.music ?? this.bus)
    source.start(start)
    // Native looping continues even when JS stalls.
    this.pending = {start, source, gain, seconds, track}
    // Web Audio can cross the first name while the renderer is still
    // drawing the approach. Reserve already decoded objects with the loop,
    // before waiting for a visual acknowledgement of the impact.
    if(join?.torn&&ctx.state==='running'&&!this.paused){
      while(this.cut.nextCue<15&&this.recorded.has(keepsake(this.cut.nextCue))){
        const index=this.cut.nextCue++
        this.recallObject(index,join.torn,start+recallTime(track,index))
      }
    }
  }

  private chainBuffer(ctx:AudioContext) {
    let buffer=this.sfx.get('chain')
    if (!buffer) {
      const [left,right]=restraintImpact()
      buffer=ctx.createBuffer(2,left.length,chainRate)
      buffer.copyToChannel(left,0)
      buffer.copyToChannel(right,1)
      this.sfx.set('chain',buffer)
    }
    return buffer
  }

  /** One audible impact at the travel limit, never an accumulating loop. */
  chain(strength:number) {
    const ctx=this.ctx
    if (!ctx || !this.effects || this.paused || ctx.state!=='running' ||
        !Number.isFinite(strength) || strength<=0 || this.chainSource) return
    const force=Math.min(1,strength)
    const source=ctx.createBufferSource(), gain=ctx.createGain()
    source.buffer=this.recorded.get('bond')??this.chainBuffer(ctx)
    Object.assign(source,{cue:'chain',asset:this.recorded.has('bond')?'v3/'+recordId('bond'):'model:chain'})
    source.playbackRate.value=.965+.052*force
    gain.gain.value=.58*Math.sqrt(force)
    source.connect(gain).connect(this.effects)
    const at=ctx.currentTime
    this.chainSource=source
    this.starts.set(source,at)
    this.voices.set(source,gain)
    source.onended=()=>{
      this.voices.delete(source)
      if (this.chainSource===source) this.chainSource=undefined
    }
    source.start(at)
  }

  private foleyBuffer(ctx:BaseAudioContext,name:Cue,index:number){
    const key = name+index
    let buffer = this.sfx.get(key)
    if (!buffer) {
      const rate = name==='echo'||name==='death'||name==='rescue' ? 24000 : ctx.sampleRate
      const samples = foley(name,index,rate)
      buffer = ctx.createBuffer(1,samples.length,rate)
      buffer.copyToChannel(samples,0)
      this.sfx.set(key,buffer)
    }
    return buffer
  }

  private oneShot(name: Cue, index: number, at: number, volume: number, pan: number, tag?:string, rate=1) {
    const ctx=this.ctx!
    const target=name==='breath'||name==='whisper'?'air'+'ABCD'[this.breathTake++%4]:
      name==='echo'||name==='rescue'||name==='save'?keepsake(index):
      name==='death'?'crack':name==='stitch'?'needle':name
    const take=this.recorded.get(target)
    const buffer=take??this.foleyBuffer(ctx,name,index)
    const source = ctx.createBufferSource()
    Object.assign(source,{cue:tag??'foley:'+name+':'+index,
      asset:take?'v3/'+recordId(target):(name==='confirm'?'ui:confirm':'model:'+name+':'+index)})
    // The undamaged keepsake rings shorter, with its weight lifted.
    source.playbackRate.value=rate*(take&&(name==='save'||name==='rescue')?1.14:1)
    source.buffer = buffer
    const gain = ctx.createGain()
    gain.gain.value = volume
    const panner = ctx.createStereoPanner()
    panner.pan.value = pan
    source.connect(gain).connect(panner).connect(this.effects ?? this.bus)
    source.start(at)
    this.starts.set(source,at)
    this.voices.set(source,gain)
    source.onended = () => this.voices.delete(source)
  }

  private fadeVoices() {
    const now = this.ctx?.currentTime ?? 0
    for (const [source,gain] of this.voices) {
      // A scheduled attack must not sound inside the fade of a skipped cut.
      if ((this.starts.get(source) ?? -1)>=now) {
        source.stop(now)
        continue
      }
      gain.gain.setValueAtTime(gain.gain.value,now)
      gain.gain.linearRampToValueAtTime(0,now+.03)
      source.stop(now+.03)
    }
    this.voices.clear()
    this.chainSource=undefined
  }

  /** The face samples the same timeline as the unpitched master. */
  react(r: Reaction) {
    if(this.reaction?.key===r.key&&this.reaction.index===r.index) return
    this.cancelWake?.()
    const ctx=this.ctx
    const clock=new CutClock()
    this.reaction={clock,start:0,key:r.key,index:r.index}
    if (!ctx || this.paused || ctx.state!=='running') {
      if (r.dead) this.lost.add(r.index)
      clock.update(0,false)
      if (ctx && !this.paused && ctx.state!=='closed') this.waitForWake(ctx,r)
      return
    }
    this.voice(ctx,r,0)
  }

  // resume() is asynchronous. Let graphics advance normally, and take only the
  // leading edge of a prompt wake-up. Never replay a stale verdict later.
  private waitForWake(ctx:AudioContext, r:Reaction) {
    const revision=this.revision, event=this.reaction!, deadline=performance.now()+80
    const wake=()=>{
      if (ctx.state!=='running') return
      cancel()
      if (this.paused || this.ctx!==ctx || this.revision!==revision || this.reaction!==event ||
          performance.now()>deadline || event.clock.seconds>.08) return
      this.voice(ctx,r,event.clock.seconds+.012)
    }
    const cancel=()=>{
      clearTimeout(timer)
      ctx.removeEventListener('statechange',wake)
      if (this.cancelWake===cancel) this.cancelWake=undefined
    }
    const timer=setTimeout(cancel,80)
    this.cancelWake=cancel
    ctx.addEventListener('statechange',wake)
  }

  private voice(ctx:AudioContext,r:Reaction,offset:number) {
    this.fadeVoices()
    let buffer=this.vocals.get(r.key)
    if (!buffer) {
      const pcm=rescueVoice(r)
      buffer=ctx.createBuffer(1,pcm.length,rescueRate)
      buffer.copyToChannel(pcm,0)
    }
    const start=this.reaction!.start=ctx.currentTime+.012
    const origin=start-offset
    const contact=reactionTiming(r.index,r.dead)
    const id=people[r.index].id
    const strike=accent(id,r.dead)
    const inflection=.97+.06*((r.seed%7841)/7841)
    if(strike){
      // Book once at the contact even if a decode failed. Never replay a
      // late decode over the keepsake, which is already in the entry bank.
      const name=this.recorded.has(strike.name)?strike.name:keepsake(r.index)
      const take=this.recorded.get(name)
      const at=contact+strike.offset,pan=r.performance.lateral*.54,tag='prop:'+id
      if(take)this.soundAt({at,name,gain:strike.level,pan,tag,rate:strike.rate},origin,this.reduced)
      else this.oneShot('echo',r.index,origin+at,strike.level,pan,tag,strike.rate)
      for(const [i,hit] of otherContacts(id,r.dead).entries()){
        if(this.recorded.has(hit.name))this.soundAt({at:contact+hit.offset,name:hit.name,gain:hit.level,
          pan:hit.pan,rate:hit.rate,tag:'contact:'+id+':'+i},origin,this.reduced)
      }
      const answer=grateReply(id,r.dead)
      if(answer.length){
        // A replacement may have a longer tail. Move the reply as a group
        // without changing its rhythm or using timers outside the audio clock.
        const played=take??this.foleyBuffer(ctx,'echo',r.index)
        const tail=(played.duration??0)/strike.rate+strike.offset
        const delay=Math.max(0,tail+.05-answer[0].offset)
        answer.forEach((hit,i)=>{
          const name=this.recorded.has(hit.name)?hit.name:'needle'
          if(this.recorded.has(name))this.soundAt({at:contact+delay+hit.offset,name,gain:hit.level,
            pan:hit.pan,rate:hit.rate,tag:'grate:'+id+':'+(i+1)},origin,this.reduced)
        })
      }
    }
    if(r.dead){
      this.lost.add(r.index)
      // The material starts the action, the break waits for the actual suture.
      if(!strike)this.oneShot('echo',r.index,start,.256,r.performance.lateral*.54,'object:'+r.index)
      this.oneShot('death',r.index,origin+contact,.31+.063*r.deaths/15,
        r.side*.29,'tear:'+r.index,inflection)
    }else{
      if(!strike)this.oneShot('rescue',r.index,start,.29,r.performance.lateral*.49,'repair:'+r.index,inflection)
      this.soundAt({at:contact-.086,name:'splice',gain:this.reduced?.084:.224,pan:r.side*.61,
        tag:'glitch:'+r.index,rate:inflection},origin,this.reduced)
    }
    const source=ctx.createBufferSource(), gain=ctx.createGain()
    source.buffer=buffer
    source.playbackRate.value=r.rate
    gain.gain.value=r.gain
    source.connect(gain).connect(this.effects ?? this.bus)
    Object.assign(source,{cue:'voice:'+r.key,asset:this.vocals.has(r.key)?'v3/'+r.key:'model:voice:'+r.key})
    const bed=this.music?.gain
    if (bed) {
      bed.cancelScheduledValues(ctx.currentTime)
      bed.setValueAtTime(bed.value,ctx.currentTime)
      bed.linearRampToValueAtTime(.57,start+.078)
      bed.setValueAtTime(.57,start+2.81)
      bed.linearRampToValueAtTime(1,start+3.38)
    }
    source.start(start,offset*r.rate)
    this.starts.set(source,start)
    this.voices.set(source,gain)
    source.onended=()=>this.voices.delete(source)
    if(r.index+1<people.length)this.prepareVoices(voiceKey(r.index+1,false)/2)
  }

  resultTime(rawAge:number) {
    if (!this.reaction) return rawAge
    const {clock,start}=this.reaction
    if (this.paused) return clock.seconds
    const running=this.ctx?.state==='running'
    const elapsed=running ? Math.max(0,this.ctx!.currentTime-start) : undefined
    return clock.update(rawAge,running,elapsed)
  }

  skipCut() {
    this.cancelWake?.()
    this.abandonBooking()
    this.shot=this.seam=this.waiting=undefined
    this.cut.nextCue=15
    this.pendingRecall.length=0
    this.prologue=undefined
    this.inEntry=false
    this.fadeVoices()
    this.reaction=undefined
    this.restoreBed()
  }

  private restoreBed(){
    const now=this.ctx?.currentTime ?? 0
    if(this.notch){
      const filter=this.notch.gain
      filter.cancelScheduledValues(now)
      filter.setValueAtTime(filter.value,now)
      filter.linearRampToValueAtTime(0,now+.03)
    }
    const bed=this.music?.gain
    if (bed) {
      bed.cancelScheduledValues(now)
      bed.setValueAtTime(bed.value,now)
      bed.linearRampToValueAtTime(1,now+.03)
    }
  }

  private recallObject(index:number,torn:readonly number[],at:number){
    const lost=torn.includes(index)
    this.oneShot(lost?'echo':'save',index,at,lost ? .19 : .24,index%2 ? .38 : -.38)
    if(index===4&&this.wanted===17&&people[13].id==='V085'&&torn.includes(13)&&!torn.includes(14))
      this.soundAt({at:7.65-recallTime(17,index),name:'washer',gain:.18,pan:-.47,tag:'Siro',rate:.79},at,this.reduced)
    this.pendingRecall[index]=at
  }

  private cancelRecall(){
    const now=this.ctx?.currentTime??0
    const first=this.pendingRecall.findIndex(at=>at>now)
    if(first>=0)this.cut.nextCue=Math.min(this.cut.nextCue,first)
    this.pendingRecall.length=0
  }

  /** Only a loop actually booked at the contact can own the epilogue.
   * In the nearest display frame it can still be a few ms in the future. */
  private recallOrigin(){
    const join=this.seam
    if(!join?.joined||join.omit||!this.shot?.sounding||this.wanted!==join.track)return
    const bed=this.pending?.track===join.track?this.pending:this.current
    if(bed?.track===join.track&&bed.start===join.at)return join.at
  }

  /** Read the live transport between slow frames without advancing any cues. */
  recallPosition(){
    if(this.paused||!this.cut.onMaster||this.ctx?.state!=='running')return
    const start=this.recallOrigin()
    if(start!==undefined)return Math.max(0,this.ctx.currentTime-start)
  }

  /** age is an independent, pause-aware graphics clock in seconds. */
  cinematic(age: number, torn: number[]) {
    if(this.paused||this.wakeUntil>performance.now()&&this.ctx?.state==='suspended')return this.cut.seconds
    const ctx = this.ctx
    const running = ctx?.state==='running'
    const now = ctx?.currentTime ?? 0
    const current = running ? this.advance(now) : undefined
    const origin=running?this.recallOrigin():undefined
    const elapsed = origin!==undefined?Math.max(0,now-origin):current?.track===this.wanted?now-current.start:undefined
    // At a booked join, never let CutClock wait for a late decoder. A silent
    // master leaves the picture and all fourteen recall cues on graphics time.
    const joined=this.seam?.joined
    // A long driver stall can exceed the bounded visual dt. Follow the
    // booked master through forward jumps just as we do for the preceding hit.
    const seconds=this.cut.update(age,running&&(!joined||origin!==undefined),elapsed,origin!==undefined)
    const moving = now>this.previousClock
    this.previousClock = now
    const intro=this.prologue
    if (this.wanted===1 && intro && running && moving && !this.cut.waiting) {
      while (intro.cursor<intro.points.length) {
        const [at,name,index,volume,pan]=intro.points[intro.cursor]
        if (at>seconds+.15) break
        intro.cursor++
        if (at>=seconds-.065) this.oneShot(name,index,now+Math.max(0,at-seconds),volume,pan)
      }
    }
    if (this.wanted>=16 && running && moving && !this.cut.waiting && seconds<24) {
      // Reserve exactly against the same sample-zero as the impact, with
      // enough lead to survive a slow frame. Never replay a queue of stale calls.
      const fixed=origin!==undefined&&this.cut.onMaster
      const start=fixed?origin:now-seconds
      while (this.cut.nextCue<15) {
        const index = this.cut.nextCue
        const at=start+recallTime(this.wanted,index)
        const delta=at-now
        // Already decoded samples cost only a source node. Book the entire
        // score when available. Keep synthesis out of the contact frame.
        if(delta>(fixed?.92:.15)&&!(fixed&&this.recorded.has(keepsake(index))))break
        this.cut.nextCue++
        if (delta<-.065) continue
        this.recallObject(index,torn,Math.max(now,at))
      }
    }
    return seconds
  }

  effect(name: 'stitch'|'save'|'death'|'confirm', index: number) {
    if (name==='stitch' && this.prologue?.number===13 && index!==14) return
    index = Math.max(0,Math.min(14,index|0))
    if (name==='death') this.lost.add(index)
    if (!this.ctx || this.paused || this.ctx.state!=='running') return
    const volume = {stitch:.21, save:.29, death:.39, confirm:.13}[name]
    this.oneShot(name,index,this.ctx.currentTime,volume,name==='stitch' ? (index-7)/13 : 0)
    if (name==='death') this.oneShot('echo',index,this.ctx.currentTime+.34,.23,index%2 ? .52 : -.52)
  }

  private remember() {
    if (this.paused || !this.ctx || this.ctx.state!=='running') return
    const now = this.ctx.currentTime
    const current = this.advance(now)
    if (!current || this.wanted<2 || this.wanted>=16 || this.reaction || this.shot) return
    const tick = Math.floor((now+.13-current.start)/current.seconds)
    if (tick===this.lastTick) return
    this.lastTick = tick
    if (tick%16===1 && !this.reduced) {
      const stage=this.wanted-2
      const near=.11+stage*.004
      this.oneShot(tick%24===17 ? 'whisper':'breath',stage,
        Math.max(now,current.start+tick*current.seconds),near,stage%2 ? .37 : -.37)
    }
    if (tick%2===0 && this.lost.size) {
      // Rotate across scene changes. Short decisions must not starve any victim.
      const person = [...this.lost][this.nextVoice++%this.lost.size]
      this.oneShot('echo',person,Math.max(now,current.start+tick*current.seconds),.115,person%2 ? .77 : -.77)
    }
  }

  levels() {
    if (this.paused || !this.ctx || this.ctx.state!=='running') return levelsOff
    const now = this.ctx.currentTime
    const current = this.advance(now)
    if (!current) return levelsOff
    const beat = (now-current.start)/current.seconds
    this.fft.getByteFrequencyData(this.spectrum)
    const scale = this.fft.fftSize / this.ctx.sampleRate
    const band = (low: number, high: number) => {
      let total = 0
      const first = Math.max(1,Math.round(low*scale)), end = Math.min(this.spectrum.length, Math.ceil(high*scale))
      for (let k=first; k<end; k++) total += this.spectrum[k]**2
      return Math.sqrt(total/Math.max(1,end-first))/255
    }
    return {
      kick:markerPulse(current.track,beat),
      bass:band(30,170)**2,
      high:Math.min(1,band(4400,11500)*2.1),
      beat
    }
  }

  pause(value: boolean) {
    if (value) this.cancelWake?.()
    this.paused = value
    const ctx = this.ctx
    if (ctx) {
      this.wakeUntil=value?0:performance.now()+80
      void (value ? ctx.suspend() : ctx.resume()).catch(() => {}).finally(()=>{
        if(!value)this.wakeUntil=0
      })
    }
    if (!value && this.deferred) {
      const resume = this.deferred
      this.deferred = undefined
      resume()
    }
  }

  reset() {
    this.carriage.clear()
    this.breathTake=0
    this.lost.clear()
    this.nextVoice = 0
    this.lastTick = -1
    this.skipCut()
    this.cut=new CutClock()
    this.pendingRecall.length=0
    this.previousClock=-1
  }

  dispose() {
    this.prepared=undefined
    for(const request of this.loading.values())request.abort()
    this.loading.clear()
    this.pendingMixes.clear()
    this.recorded.clear()
    clearInterval(this.clock)
    clearTimeout(this.retry)
    this.deferred = undefined
    for (const request of this.downloads.values()) request.abort()
    this.downloads.clear()
    ++this.revision
    this.reset()
    this.prepareVoices(-1)
    this.music=this.effects=this.scoreVolume=this.trim=this.notch=undefined
    this.buffers.clear()
    this.sfx.clear()
    void this.ctx?.close()
    this.ctx = this.pending = this.current = undefined
  }
}
