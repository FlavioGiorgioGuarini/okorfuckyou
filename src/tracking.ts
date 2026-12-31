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
    const pending = window.setTimeout(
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
      track.onmute = () => {
        if (session !== this.session) return
        this.epoch++
        this.onFrame([],performance.now())
      }
      v.srcObject = stream
      await v.play()
    } catch (e) { return fail(cameraError(e)) }
    finally { clearTimeout(pending) }
    if (session !== this.session) return

    try {
      this.onStartup?.('model')
      const worker = this.worker = new Worker(new URL('./vision.worker.ts', import.meta.url), { type: 'module' })
      let callback = 0, lastVideo = -1, sent = -Infinity, last = performance.now()
      let busy = false, started = false, lost = false
      const precise = typeof v.requestVideoFrameCallback === 'function'
      const request = () => {
        callback = precise ? v.requestVideoFrameCallback(capture) : requestAnimationFrame(capture)
      }
      const capture = async (now: number, info?: VideoFrameCallbackMetadata) => {
        if (session !== this.session) return
        request()
        // WebKit can report a constant mediaTime of zero for MediaStreams.
        const frameId = info?.presentedFrames ?? v.currentTime
        if (this.paused || busy || now-sent < 30 || frameId === lastVideo || v.readyState < 2 ||
            !this.stream?.active || this.stream.getVideoTracks()[0].muted) return
        sent = now
        lastVideo = frameId
        busy = true
        const epoch = this.epoch
        try {
          const frame = await createImageBitmap(v)
          if (session !== this.session || epoch !== this.epoch || this.paused) {
            frame.close()
            busy = false
            return
          }
          worker.postMessage({frame, time: now, epoch}, [frame])
        } catch { fail(disconnected) }
      }
      worker.onerror = worker.onmessageerror = () => fail(unavailable)
      worker.onmessage = ({ data }) => {
        if (session !== this.session) return
        if (data.failed) return fail(unavailable)
        if (data.ready) {
          started = true
          this.onStartup?.('frames')
          last = performance.now()
          request()
          return
        }
        busy = false
        if (this.paused || data.epoch !== this.epoch) return
        last = performance.now()
        lost = false
        if (last-data.time > MAX_GAP) this.onFrame([],last)
        else this.onFrame(data.hands,data.time)
      }
      // A stalled camera never turns the last recognized frame into a decision.
      const watch = window.setInterval(() => {
        const now = performance.now()
        if (this.paused || document.hidden) { last = now; return }
        if (started && !lost && now-last > MAX_GAP) {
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
      worker.postMessage({ base: new URL(import.meta.env.BASE_URL, document.baseURI).href })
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
    this.stopLoop?.()
    this.stopLoop = undefined
    this.worker?.terminate()
    this.worker = undefined
    this.stream?.getTracks().forEach(t => t.stop())
    this.stream = undefined
    this.video.srcObject = null
  }
}
