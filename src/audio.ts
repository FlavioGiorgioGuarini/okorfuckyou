import { downbeat, LOOP_BEATS, markerPulse, score, secondsPerBeat } from './sound/timing'
import { foley, type Cue } from './sound/foley'
import { CutClock, recallTime } from './sound/recall'

type Transport = {
  source: AudioBufferSourceNode
  gain: GainNode
  start: number
  seconds: number
  track: number
}

const levelsOff = {kick:0, bass:0, high:0, beat:0}
const file = (track: number) => (import.meta.env?.BASE_URL ?? './') + 'sound/v1/' + String(track).padStart(2,'0') + '.flac'

const retryAfter = [800, 2200]

// Measure network inactivity, not total time. A slow stream that makes progress
// keeps its original request and does not compete with its own retry.
async function download(track: number, request: AbortController) {
  let timeout: ReturnType<typeof setTimeout>
  const renew = () => {
    clearTimeout(timeout)
    timeout = setTimeout(() => request.abort(), 12000)
  }
  renew()
  try {
    const {signal} = request
    const response = await fetch(file(track), {credentials:'omit',signal})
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
  private spectrum = new Uint8Array(512)
  private buffers = new Map<number, Promise<AudioBuffer>>()
  private downloads = new Map<number, AbortController>()
  private retry?: ReturnType<typeof setTimeout>
  private deferred?: () => void
  private sfx = new Map<string, AudioBuffer>()
  private lost = new Set<number>()
  private voices = new Map<AudioBufferSourceNode, GainNode>()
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
      this.bus.connect(this.fft).connect(ctx.destination)
      this.clock = setInterval(() => this.remember(), 66)
    }
    if (this.paused) return
    const resumed = this.ctx.resume()
    if (!this.current && !this.pending) this.play(this.wanted)
    // An autoplay-blocked resume can remain pending indefinitely.
    void resumed.catch(() => {})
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

  play(track: number) {
    if (!score[track]) throw new RangeError('Brano sconosciuto')
    if (track!==this.wanted) {
      this.cut = new CutClock()
      this.previousClock = -1
      if (track>=16 || this.wanted>=16) this.fadeVoices()
    }
    if (track===0) this.reset()
    this.wanted = track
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
    source.connect(gain).connect(this.bus)
    source.start(start)
    // Native looping continues even when JS stalls.
    this.pending = {start, source, gain, seconds, track}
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
    source.connect(gain).connect(panner).connect(this.bus)
    source.start(at)
    this.voices.set(source,gain)
    source.onended = () => this.voices.delete(source)
  }

  private fadeVoices() {
    const now = this.ctx?.currentTime ?? 0
    for (const [source,gain] of this.voices) {
      gain.gain.setValueAtTime(gain.gain.value,now)
      gain.gain.linearRampToValueAtTime(0,now+.03)
      source.stop(now+.03)
    }
    this.voices.clear()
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

  effect(name: Exclude<Cue,'echo'>, index: number) {
    index = Math.max(0,Math.min(13,index|0))
    if (name==='death') this.lost.add(index)
    if (!this.ctx || this.paused) return
    const volume = {stitch:.21, save:.29, death:.39, confirm:.13}[name]
    this.oneShot(name,index,this.ctx.currentTime,volume,name==='stitch' ? (index-6.5)/12 : 0)
    if (name==='death') this.oneShot('echo',index,this.ctx.currentTime+.34,.23,index%2 ? .52 : -.52)
  }

  private remember() {
    if (this.paused || !this.ctx || this.ctx.state!=='running') return
    const now = this.ctx.currentTime
    const current = this.advance(now)
    if (!current || this.wanted>=16 || !this.lost.size) return
    const tick = Math.floor((now+.13-current.start)/current.seconds)
    if (tick===this.lastTick) return
    this.lastTick = tick
    if (tick%2===0) {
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
    for (const v of this.voices.keys()) v.stop()
    this.voices.clear()
  }

  dispose() {
    clearInterval(this.clock)
    clearTimeout(this.retry)
    this.deferred = undefined
    for (const request of this.downloads.values()) request.abort()
    this.downloads.clear()
    ++this.revision
    this.reset()
    this.buffers.clear()
    this.sfx.clear()
    void this.ctx?.close()
    this.ctx = this.pending = this.current = undefined
  }
}
