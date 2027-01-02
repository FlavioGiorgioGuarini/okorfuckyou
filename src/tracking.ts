import { MAX_GAP, type Hand } from './gesture'
export { Gate, type Hand, type Point, type Choice } from './gesture'

export function cameraError(error: unknown) {
  const name = (error as { name?: string })?.name
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Webcam bloccata. Consenti la videocamera nelle impostazioni del sito e riprova.'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Nessuna webcam disponibile. Collegala e riprova.'
  if (name === 'NotReadableError' || name === 'AbortError') return 'Webcam occupata. Chiudi le altre app che la usano e riprova.'
  return 'Impossibile avviare la webcam. Verifica i permessi del dispositivo.'
}

const unavailable = 'Lettura delle mani non disponibile. Riprova in un browser aggiornato con WebGL attivo.'
const disconnected = 'Webcam interrotta. Verifica il collegamento e riprova.'

export type Startup = 'permission' | 'stream' | 'model' | 'frames'
export type TrackingSample = {
  kind: 'capture' | 'inference' | 'drop' | 'ready'
  time: number
  duration?: number
  delegate?: string
  hands?: Hand[]
}

const createWorker = () => new Worker(new URL('./vision.worker.ts', import.meta.url), { type: 'module' })
const loadModel = (worker: Worker) => {
  const ua = navigator.userAgent
  const preferGpu = /Macintosh/.test(ua) && /Chrome\//.test(ua)
    && !/Mobile|Android|iPhone|iPad|Edg\/|OPR\//.test(ua) && !navigator.maxTouchPoints
  worker.postMessage({ base: new URL(import.meta.env?.BASE_URL ?? './', document.baseURI).href, preferGpu })
}

export class Tracker {
  private onFrame: (hands: Hand[], time: number) => void
  private onStartup?: (step: Startup) => void
  private onError: (error: string) => void
  private onSample?: (sample: TrackingSample) => void
  private video = document.createElement('video')
  private worker?: Worker
  private warm?: { worker: Worker, ready: Promise<boolean>, discard: () => void }
  private stream?: MediaStream
  private session = 0
  private epoch = 0
  private paused = false
  private permissionTimer?: number
  private stopLoop?: () => void
  private dropLatest?: () => void

  constructor(onFrame: (hands: Hand[], time: number) => void, onError: (error: string) => void,
              onStartup?: (step: Startup) => void, onSample?: (sample: TrackingSample) => void) {
    this.onFrame = onFrame
    this.onError = onError
    this.onStartup = onStartup
    this.onSample = onSample
    this.video.playsInline = this.video.muted = this.video.autoplay = true
  }

  private sample(event: TrackingSample) {
    try { this.onSample?.(event) } catch { /* Local diagnostics must not interrupt capture. */ }
  }

  /** Load the local WASM and construct the actual model. No stream or
   * permission request until start(), and no camera frames in this worker. */
  async prepare(progress?:(value:number)=>void): Promise<void> {
    if (this.worker) return
    if (this.warm) { await this.warm.ready; return }
    if (!globalThis.Worker || !globalThis.createImageBitmap || !globalThis.OffscreenCanvas) throw new Error(unavailable)
    const worker = createWorker()
    let resolve!: (videoFrame: boolean) => void, reject!: (error: Error) => void
    const ready = new Promise<boolean>((yes,no) => {resolve=yes;reject=no})
    const discard = () => {
      if (this.warm?.worker !== worker) return
      this.warm = undefined
      clearTimeout(deadline)
      worker.terminate()
      reject(new Error(unavailable))
    }
    let loaded = false
    const deadline = window.setTimeout(discard,60_000)
    this.warm = {worker,ready,discard}
    worker.onerror = worker.onmessageerror = discard
    worker.onmessage = ({ data }) => {
      if (this.warm?.worker !== worker) return
      if (data.failed) return discard()
      if (typeof data.preparation==='number'&&!loaded)progress?.(data.preparation)
      if (!data.ready || loaded) return
      loaded = true
      clearTimeout(deadline)
      this.sample({kind:'ready',time:performance.now(),delegate:data.delegate})
      resolve(data.videoFrame === true)
    }
    try { loadModel(worker) } catch { discard() }
    await ready
  }

  async start() {
    this.stop(true)
    const session = this.session
    const fail = (text: string) => {
      if (session !== this.session) return
      this.stop(!this.stream)
      this.onError(text)
    }
    if (!navigator.mediaDevices?.getUserMedia) return fail('La webcam richiede HTTPS o localhost e un browser compatibile.')
    if (!globalThis.Worker || !globalThis.createImageBitmap || !globalThis.OffscreenCanvas) return fail(unavailable)
    const v = this.video
    this.onStartup?.('permission')
    // A macOS or browser permission prompt can remain pending indefinitely.
    const pending = this.permissionTimer = window.setTimeout(
      () => fail('La webcam non ha risposto. Verifica i permessi del sistema e del browser, poi riprova.'), 45_000)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30, max: 30 } },
      })
      if (session !== this.session) {
        stream.getTracks().forEach(t => t.stop())
        return
      }
      this.stream = stream
      this.onStartup?.('stream')
      const track = stream.getVideoTracks()[0]
      track.onended = () => fail(disconnected)
      track.onmute = track.onunmute = () => {
        if (session !== this.session) return
        this.dropLatest?.()
        this.epoch++
        this.onFrame([],performance.now())
      }
      v.srcObject = stream
      await v.play()
    } catch (e) { return fail(cameraError(e)) }
    finally {
      clearTimeout(pending)
      if (this.permissionTimer === pending) this.permissionTimer = undefined
    }
    if (session !== this.session) return

    try {
      this.onStartup?.('model')
      const warm = this.warm
      const supportsVideoFrame = warm && await warm.ready
      if (session !== this.session) return
      if (warm !== this.warm) return fail(unavailable)
      const worker = this.worker = warm?.worker ?? createWorker()
      this.warm = undefined
      let nativeFrames = false
      let callback = 0, lastVideo = -1, sent = -Infinity, last = performance.now()
      let busy = false, started = false, lost = false
      let inFlight: { time: number, epoch: number } | undefined
      let latest: { frame: VideoFrame, time: number, epoch: number } | undefined
      const drop = (time: number) => this.sample({kind:'drop',time})
      const dropLatest = this.dropLatest = () => {
        if (!latest) return
        latest.frame.close()
        drop(latest.time)
        latest = undefined
      }
      const track = this.stream.getVideoTracks()[0]
      const live = () => !this.paused && !document.hidden && this.stream?.active &&
        track.readyState === 'live' && track.enabled && !track.muted && v.readyState >= 2
      // An orientation change can replace the source dimensions without ending the track.
      v.onresize = () => {
        if (session !== this.session || !started) return
        dropLatest()
        this.epoch++
        lastVideo = -1
        this.onFrame([],performance.now())
      }
      const precise = typeof v.requestVideoFrameCallback === 'function'
      const request = () => {
        callback = precise ? v.requestVideoFrameCallback(capture) : requestAnimationFrame(capture)
      }
      const submit = async (now: number, epoch: number, frame?: VideoFrame | ImageBitmap) => {
        busy = true
        sent = now
        try {
          frame ??= await createImageBitmap(v)
          if (session !== this.session || epoch !== this.epoch || !live() ||
              performance.now()-now > MAX_GAP) {
            frame.close()
            busy = false
            drop(now)
            return
          }
          inFlight = {time:now,epoch}
          worker.postMessage({frame, time: now, epoch}, [frame])
        } catch {
          frame?.close()
          busy = false
          inFlight = undefined
          drop(now)
          if (nativeFrames) {
            // Some browsers can construct a VideoFrame but not transfer it.
            nativeFrames = false
            if (session === this.session && epoch === this.epoch) this.onFrame([],performance.now())
            return
          }
          if (epoch === this.epoch && !this.paused) fail(disconnected)
        }
      }
      const capture = async (now: number, info?: VideoFrameCallbackMetadata) => {
        if (session !== this.session) return
        request()
        // WebKit can report a constant mediaTime of zero for MediaStreams.
        if (!live() || !Number.isFinite(now) || now <= (latest?.time ?? sent)) return
        const frameId = info?.presentedFrames ?? (v.getVideoPlaybackQuality?.().totalVideoFrames || v.currentTime)
        if (!Number.isFinite(frameId) || frameId === lastVideo || (precise && frameId < lastVideo)) return
        lastVideo = frameId
        this.sample({kind:'capture',time:now})
        if ((busy && !nativeFrames) || (!precise && now-sent < 30)) return drop(now)
        let frame: VideoFrame | undefined
        if (nativeFrames) {
          dropLatest()
          try { frame = new VideoFrame(v) }
          catch { nativeFrames = false }
        }
        // At 24 Hz, a 50 ms inference would otherwise skip every second
        // callback. Keep only the newest decoder handle, never a bitmap queue.
        if (busy) {
          if (frame) latest = {frame,time:now,epoch:this.epoch}
          else drop(now)
          return
        }
        return submit(now,this.epoch,frame)
      }
      const begin = (videoFrame: boolean) => {
        if (started) return
        started = true
        nativeFrames = videoFrame && typeof globalThis.VideoFrame === 'function'
        this.onStartup?.('frames')
        last = performance.now()
        request()
      }
      worker.onerror = worker.onmessageerror = () => fail(unavailable)
      worker.onmessage = ({ data }) => {
        if (session !== this.session) return
        if (data.failed) return fail(unavailable)
        if (data.ready) {
          if (!started) this.sample({kind:'ready',time:performance.now(),delegate:data.delegate})
          return begin(data.videoFrame === true)
        }
        // A delayed or duplicate reply must not free a newer frame's slot.
        if (!inFlight || data.time !== inFlight.time || data.epoch !== inFlight.epoch) return
        busy = false
        inFlight = undefined
        if (data.retryBitmap) nativeFrames = false
        const now = performance.now()
        if (data.epoch === this.epoch && (!live() || now-data.time > MAX_GAP || data.dropped || data.retryBitmap)) {
          // Late replies cannot keep an unusable stream alive indefinitely.
          drop(data.time)
          dropLatest()
          if (!lost) this.onFrame([],now)
          lost = true
          return
        }
        if (data.epoch === this.epoch) {
          last = now
          lost = false
          this.onFrame(data.hands,data.time)
          this.sample({kind:'inference',time:data.time,duration:data.duration,delegate:data.delegate,hands:data.hands})
        } else drop(data.time)
        if (latest) {
          const next = latest
          latest = undefined
          // On the accelerated path the next camera sample can arrive
          // before an old one finishes. Budget queueing separately from
          // inference and the following display refresh.
          const ageLimit=data.delegate==='GPU'?20:MAX_GAP/4
          if (!nativeFrames || next.epoch !== this.epoch || !live() ||
              performance.now()-next.time > ageLimit) {
            next.frame.close()
            drop(next.time)
          }
          else void submit(next.time,next.epoch,next.frame)
        }
      }
      // A stalled camera never turns the last recognized frame into a decision.
      const watch = window.setInterval(() => {
        if (session !== this.session) return
        const now = performance.now()
        if (this.paused || document.hidden) { last = now; return }
        const streaming = live()
        if (started && !lost && (!streaming || now-last > MAX_GAP)) {
          // A delayed timer may run just AFTER capture has resumed. End the
          // previous hold at its deadline, before that new frame's timestamp.
          // Mute, pause and old inferences must still invalidate the slot.
          const renewed = streaming && busy && sent > last + MAX_GAP && now-sent <= MAX_GAP
          if (!renewed) { dropLatest(); this.epoch++ }
          lost = true
          this.onFrame([],renewed ? last + MAX_GAP : now)
        }
        if (now-last > (started ? 10_000 : 60_000)) fail(started ? disconnected : unavailable)
      },100)
      this.stopLoop = () => {
        if (inFlight) drop(inFlight.time)
        clearInterval(watch)
        if (precise) v.cancelVideoFrameCallback(callback)
        else cancelAnimationFrame(callback)
      }
      if (warm) begin(!!supportsVideoFrame)
      else loadModel(worker)
    } catch { fail(unavailable) }
  }

  pause(value: boolean) {
    if (value === this.paused) return
    this.dropLatest?.()
    this.paused = value
    this.epoch++
    if (value) this.onFrame([],performance.now())
  }

  stop(keepPrepared = false) {
    if (!keepPrepared) this.warm?.discard()
    this.dropLatest?.()
    this.dropLatest = undefined
    this.session++
    this.epoch++
    if (this.permissionTimer !== undefined) clearTimeout(this.permissionTimer)
    this.permissionTimer = undefined
    this.video.onresize = null
    this.stopLoop?.()
    this.stopLoop = undefined
    this.worker?.terminate()
    this.worker = undefined
    this.stream?.getTracks().forEach(t => {
      t.onended = t.onmute = t.onunmute = null
      t.stop()
    })
    this.stream = undefined
    this.video.srcObject = null
  }
}
