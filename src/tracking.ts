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

export class Tracker {
  private onFrame: (hands: Hand[], time: number) => void
  private onStartup?: (step: Startup) => void
  private onError: (error: string) => void
  private video = document.createElement('video')
  private worker?: Worker
  private stream?: MediaStream
  private session = 0
  private epoch = 0
  private paused = false
  private permissionTimer?: number
  private stopLoop?: () => void

  constructor(onFrame: (hands: Hand[], time: number) => void, onError: (error: string) => void, onStartup?: (step: Startup) => void) {
    this.onFrame = onFrame
    this.onError = onError
    this.onStartup = onStartup
    this.video.playsInline = this.video.muted = this.video.autoplay = true
  }

  async start() {
    this.stop()
    const session = this.session
    const fail = (text: string) => {
      if (session !== this.session) return
      this.stop()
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
      const worker = this.worker = new Worker(new URL('./vision.worker.ts', import.meta.url), { type: 'module' })
      let callback = 0, lastVideo = -1, sent = -Infinity, last = performance.now()
      let busy = false, started = false, lost = false
      let inFlight: { time: number, epoch: number } | undefined
      const track = this.stream.getVideoTracks()[0]
      const live = () => !this.paused && !document.hidden && this.stream?.active &&
        track.readyState === 'live' && track.enabled && !track.muted && v.readyState >= 2
      // An orientation change can replace the source dimensions without ending the track.
      v.onresize = () => {
        if (session !== this.session || !started) return
        this.epoch++
        lastVideo = -1
        this.onFrame([],performance.now())
      }
      const precise = typeof v.requestVideoFrameCallback === 'function'
      const request = () => {
        callback = precise ? v.requestVideoFrameCallback(capture) : requestAnimationFrame(capture)
      }
      const capture = async (now: number, info?: VideoFrameCallbackMetadata) => {
        if (session !== this.session) return
        request()
        // WebKit can report a constant mediaTime of zero for MediaStreams.
        if (!live() || busy || !Number.isFinite(now) || now<=sent || (!precise && now-sent < 30)) return
        const frameId = info?.presentedFrames ?? (v.getVideoPlaybackQuality?.().totalVideoFrames || v.currentTime)
        if (!Number.isFinite(frameId) || frameId === lastVideo) return
        sent = now
        lastVideo = frameId
        busy = true
        const epoch = this.epoch
        let frame: ImageBitmap | undefined
        try {
          frame = await createImageBitmap(v)
          if (session !== this.session || epoch !== this.epoch || !live() ||
              performance.now()-now > MAX_GAP) {
            frame.close()
            busy = false
            return
          }
          inFlight = {time:now,epoch}
          worker.postMessage({frame, time: now, epoch}, [frame])
        } catch {
          frame?.close()
          busy = false
          inFlight = undefined
          if (epoch === this.epoch && !this.paused) fail(disconnected)
        }
      }
      worker.onerror = worker.onmessageerror = () => fail(unavailable)
      worker.onmessage = ({ data }) => {
        if (session !== this.session) return
        if (data.failed) return fail(unavailable)
        if (data.ready) {
          if (started) return
          started = true
          this.onStartup?.('frames')
          last = performance.now()
          request()
          return
        }
        // A delayed or duplicate reply must not free a newer frame's slot.
        if (!inFlight || data.time !== inFlight.time || data.epoch !== inFlight.epoch) return
        busy = false
        inFlight = undefined
        if (data.epoch !== this.epoch) return
        last = performance.now()
        lost = !live() || last-data.time > MAX_GAP
        if (lost) this.onFrame([],last)
        else this.onFrame(data.hands,data.time)
      }
      // A stalled camera never turns the last recognized frame into a decision.
      const watch = window.setInterval(() => {
        if (session !== this.session) return
        const now = performance.now()
        if (this.paused || document.hidden) { last = now; return }
        if (started && !lost && (!live() || now-last > MAX_GAP)) {
          this.epoch++
          lost = true
          this.onFrame([],now)
        }
        if (now-last > (started ? 10_000 : 60_000)) fail(started ? disconnected : unavailable)
      },100)
      this.stopLoop = () => {
        clearInterval(watch)
        if (precise) v.cancelVideoFrameCallback(callback)
        else cancelAnimationFrame(callback)
      }
      worker.postMessage({ base: new URL(import.meta.env?.BASE_URL ?? './', document.baseURI).href })
    } catch { fail(unavailable) }
  }

  pause(value: boolean) {
    if (value === this.paused) return
    this.paused = value
    this.epoch++
    if (value) this.onFrame([],performance.now())
  }

  stop() {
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
