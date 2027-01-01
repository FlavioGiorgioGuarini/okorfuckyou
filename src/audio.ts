import { downbeat, LOOP_BEATS, markerPulse, score, secondsPerBeat } from './sound/timing'
import { foley, type Cue } from './sound/foley'
import { chainRate, restraintImpact } from './sound/restraint'
import { CutClock, recallTime } from './sound/recall'
import { rescueRate, rescueVoice } from './sound/rescue'
import { introduction, threshold, type CuePoint } from './sound/direction'
import type { Reaction } from './reactions'

type Transport = {
  source: AudioBufferSourceNode
  gain: GainNode
  start: number
  seconds: number
  track: number
}

const levelsOff = {kick:0, bass:0, high:0, beat:0}
const file = (track: number, version: 1|2) => (import.meta.env?.BASE_URL ?? './') + 'sound/v'+version+'/' + String(track).padStart(2,'0') + '.flac'

const retryAfter = [800, 2200]

// Measure network inactivity, not total time. A slow stream that makes progress
// keeps its original request and does not compete with its own retry.
async function download(track: number, request: AbortController, version:1|2=1) {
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
  private trim?: GainNode
  private volumes=[1,1,1]
  private reduced=false
  private inEntry=false
  private prologue?: {number:number,points:CuePoint[],cursor:number}
  private reaction?: {clock:CutClock,start:number,key:number}
  private vocalPair = -1
  private vocals = new Map<number,AudioBuffer>()
  private vocalRequests = new Map<number,AbortController>()
  private spectrum = new Uint8Array(512)
  private buffers = new Map<number, Promise<AudioBuffer>>()
  private downloads = new Map<number, AbortController>()
  private retry?: ReturnType<typeof setTimeout>
  private deferred?: () => void
  private sfx = new Map<string, AudioBuffer>()
  private lost = new Set<number>()
  private voices = new Map<AudioBufferSourceNode, GainNode>()
  private chainSource?: AudioBufferSourceNode
  private starts = new WeakMap<AudioBufferSourceNode,number>()
  private cancelWake?: () => void
  private cut = new CutClock()
  private previousClock = -1
  private current?: Transport
  private pending?: Transport
  private wanted = 0
  private revision = 0
  private paused = false
  private lastTick = -1
  private nextVoice = 0
  private clock?: ReturnType<typeof setInterval>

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
      this.music.connect(this.scoreVolume).connect(this.bus)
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
      this.chainBuffer(ctx)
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
    if (!this.ctx || this.paused || this.ctx.state!=='running') return
    this.fadeVoices()
    this.inEntry=true
    const base=this.ctx.currentTime
    for (const [at,name,index,gain,pan] of threshold(replay)) {
      this.oneShot(name,index,base+at,gain,pan)
    }
  }

  intro(number:number,duration=14,previousTorn:number[]=[]) {
    this.prologue={number,points:introduction(number,duration,previousTorn),cursor:0}
    // The penultimate introduction withdraws all music until the next scene.
    if (number===13 && this.music && this.ctx) {
      this.music.gain.cancelScheduledValues(this.ctx.currentTime)
      this.music.gain.setTargetAtTime(0,this.ctx.currentTime,.075)
    }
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
      void download(key,request,2)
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

  play(track: number) {
    if (!score[track]) throw new RangeError('Brano sconosciuto')
    this.cancelWake?.()
    if (track!==this.wanted) {
      if (this.prologue || this.inEntry) this.skipCut()
      this.cut = new CutClock()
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
    this.advance(this.ctx.currentTime)
    // Cancel a queued switch immediately, even if the new choice is slow to load.
    if (this.pending && this.pending.track!==track) {
      this.pending.source.stop()
      this.current?.gain.gain.cancelScheduledValues(this.pending.start)
      this.pending = undefined
    }
    this.queue(track,revision,0)
  }

  private queue(track: number, revision: number, attempt: number) {
    if (!this.ctx || revision!==this.revision) return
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
      for (const key of next) void this.read(key)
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
    const start = old ? downbeat(now,old.start,old.seconds) : now+.036
    if (old) {
      old.gain.gain.setValueAtTime(.77,start)
      old.gain.gain.linearRampToValueAtTime(0,start+.055)
    }
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0,start)
    gain.gain.linearRampToValueAtTime(.77,start+.006)
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    // Compensate for fractional-sample rounding so the OSSIA beat grid stays exact.
    const seconds = secondsPerBeat(track)
    source.playbackRate.value = buffer.duration / (LOOP_BEATS*seconds)
    source.connect(gain).connect(this.music ?? this.bus)
    source.start(start)
    // Native looping continues even when JS stalls.
    this.pending = {start, source, gain, seconds, track}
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
    source.buffer=this.chainBuffer(ctx)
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

  private oneShot(name: Cue, index: number, at: number, volume: number, pan: number) {
    const ctx = this.ctx!
    const key = name+index
    let buffer = this.sfx.get(key)
    if (!buffer) {
      const rate = name==='echo' ? 24000 : ctx.sampleRate
      const samples = foley(name,index,rate)
      buffer = ctx.createBuffer(1,samples.length,rate)
      buffer.copyToChannel(samples,0)
      this.sfx.set(key,buffer)
    }
    const source = ctx.createBufferSource()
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
    if(this.reaction?.key===r.key) return
    this.cancelWake?.()
    const ctx=this.ctx
    const clock=new CutClock()
    this.reaction={clock,start:0,key:r.key}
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
    this.effect(r.dead?'death':'save',r.index)
    const source=ctx.createBufferSource(), gain=ctx.createGain()
    source.buffer=buffer
    source.playbackRate.value=r.rate
    gain.gain.value=r.gain
    source.connect(gain).connect(this.effects ?? this.bus)
    const start=this.reaction!.start=ctx.currentTime+.012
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
    this.prepareVoices(r.index+1)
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
    this.cut.nextCue=14
    this.prologue=undefined
    this.inEntry=false
    this.fadeVoices()
    this.reaction=undefined
    const now=this.ctx?.currentTime ?? 0
    const bed=this.music?.gain
    if (bed) {
      bed.cancelScheduledValues(now)
      bed.setValueAtTime(bed.value,now)
      bed.linearRampToValueAtTime(1,now+.03)
    }
  }

  /** age is an independent, pause-aware graphics clock in seconds. */
  cinematic(age: number, torn: number[]) {
    if (this.paused) return this.cut.seconds
    const ctx = this.ctx
    const running = ctx?.state==='running'
    const now = ctx?.currentTime ?? 0
    const current = running ? this.advance(now) : undefined
    const elapsed = current?.track===this.wanted ? now-current.start : undefined
    const seconds = this.cut.update(age,running,elapsed)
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
      // Only a short lookahead. An interrupted frame never queues a pile of old calls.
      while (this.cut.nextCue<14) {
        const index = this.cut.nextCue
        const delta = recallTime(this.wanted,index)-seconds
        if (delta>.15) break
        this.cut.nextCue++
        if (delta<-.065) continue
        const lost = torn.includes(index)
        this.oneShot(lost?'echo':'save',index,now+Math.max(0,delta),lost ? .19 : .24,index%2 ? .38 : -.38)
      }
    }
    return seconds
  }

  effect(name: 'stitch'|'save'|'death'|'confirm', index: number) {
    if (name==='stitch' && this.prologue?.number===13 && index!==13) return
    index = Math.max(0,Math.min(13,index|0))
    if (name==='death') this.lost.add(index)
    if (!this.ctx || this.paused || this.ctx.state!=='running') return
    const volume = {stitch:.21, save:.29, death:.39, confirm:.13}[name]
    this.oneShot(name,index,this.ctx.currentTime,volume,name==='stitch' ? (index-6.5)/12 : 0)
    if (name==='death') this.oneShot('echo',index,this.ctx.currentTime+.34,.23,index%2 ? .52 : -.52)
  }

  private remember() {
    if (this.paused || !this.ctx || this.ctx.state!=='running') return
    const now = this.ctx.currentTime
    const current = this.advance(now)
    if (!current || this.wanted<2 || this.wanted>=16 || this.reaction) return
    const tick = Math.floor((now+.13-current.start)/current.seconds)
    if (tick===this.lastTick) return
    this.lastTick = tick
    if (tick%8===1 && !this.reduced) {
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
    if (ctx) void (value ? ctx.suspend() : ctx.resume()).catch(() => {})
    if (!value && this.deferred) {
      const resume = this.deferred
      this.deferred = undefined
      resume()
    }
  }

  reset() {
    this.lost.clear()
    this.nextVoice = 0
    this.lastTick = -1
    this.skipCut()
    this.cut=new CutClock()
    this.previousClock=-1
  }

  dispose() {
    clearInterval(this.clock)
    clearTimeout(this.retry)
    this.deferred = undefined
    for (const request of this.downloads.values()) request.abort()
    this.downloads.clear()
    ++this.revision
    this.reset()
    this.prepareVoices(-1)
    this.music=this.effects=this.scoreVolume=this.trim=undefined
    this.buffers.clear()
    this.sfx.clear()
    void this.ctx?.close()
    this.ctx = this.pending = this.current = undefined
  }
}
