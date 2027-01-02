import {assetBytes} from './asset'
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
import { cameraHands } from './gesture'

let model: HandLandmarker
type Delegate = 'GPU' | 'CPU'
let delegate: Delegate = 'CPU'
let fallback: (() => Promise<void>) | undefined
type Input = { base: string, preferGpu?: boolean } | { frame: ImageBitmap | VideoFrame, time: number, epoch: number }

function warm(candidate: HandLandmarker) {
  // Compile and run the complete detector before asking for the camera.
  // The blank image has no relation to the video element or a real person.
  const canvas = new OffscreenCanvas(640,480)
  const context = canvas.getContext('2d',{alpha:false})
  if (!context) throw new Error('Canvas 2D')
  context.fillRect(0,0,640,480)
  const image = canvas.transferToImageBitmap()
  try { candidate.detectForVideo(image,0) }
  finally { image.close() }
}

function release(candidate: HandLandmarker) {
  try { candidate.close() } catch { /* The driver may already have lost this context. */ }
}

async function init(base: string, preferGpu: boolean) {
  const path = new URL('vision/v1/', base)
  if (path.origin !== self.location.origin) throw new Error('origin')
  const files = await FilesetResolver.forVisionTasks(path.href.slice(0, -1), true)
  const modelAssetPath = new URL('hand_landmarker.task', path).href
  // MediaPipe includes a metrics transport. No uploads, telemetry, redirects or CDN.
  const allowed = new Set([files.wasmBinaryPath, files.wasmLoaderPath, modelAssetPath])
  const localFetch = globalThis.fetch.bind(globalThis)
  // Count each verified resource once, even if a delegate needs a retry.
  const verified=new Set<string>()
  let preparing=true
  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init)
    if (!allowed.has(req.url) || req.method !== 'GET') throw new Error('Solo risorse locali')
    const type=req.url===modelAssetPath?'application/octet-stream':req.url===files.wasmBinaryPath?'application/wasm':'text/javascript'
    const bytes=await assetBytes(req.url,req.signal,localFetch)
    if(preparing&&!verified.has(req.url)){
      verified.add(req.url)
      self.postMessage({preparation:verified.size/5})
    }
    return new Response(bytes,{headers:{'Content-Type':type}})
  }
  const build = async (target: Delegate) => {
    const candidate = await HandLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath, delegate: target },
      runningMode: 'VIDEO',
      numHands: 2,
      minTrackingConfidence: 0.55,
      minHandDetectionConfidence: 0.58,
      minHandPresenceConfidence: 0.6,
    })
    if(preparing)self.postMessage({preparation:.8})
    try { warm(candidate) }
    catch (error) { release(candidate); throw error }
    preparing=false
    model = candidate
    delegate = target
  }
  if (preferGpu) {
    try {
      await build('GPU')
      fallback = () => build('CPU')
      return
    } catch { /* Unsupported driver or failed warm-up. Retry locally. */ }
  }
  await build('CPU')
}

self.onmessage = async ({ data }: MessageEvent<Input>) => {
  try {
    if ('base' in data) {
      await init(data.base,data.preferGpu === true)
      self.postMessage({ ready: true, delegate, videoFrame: typeof globalThis.VideoFrame === 'function' })
      return
    }
    const { frame, time, epoch } = data
    const start = performance.now()
    const result = model.detectForVideo(frame, time)
    const duration = performance.now()-start
    const hands = 'displayWidth' in frame
      ? cameraHands(result.landmarks, frame.displayWidth, frame.displayHeight, result.handedness)
      : cameraHands(result.landmarks, frame.width, frame.height, result.handedness)
    self.postMessage({ hands, time, epoch, duration, delegate })
  } catch {
    // Drop the failed vote. Never replay a camera frame across delegates.
    if ('frame' in data && fallback) {
      const retry = fallback
      fallback = undefined
      release(model)
      try {
        await retry()
        self.postMessage({ hands: [], time: data.time, epoch: data.epoch, delegate, dropped: true })
      } catch { self.postMessage({ failed: true }) }
    } else if ('frame' in data && 'displayWidth' in data.frame) {
      self.postMessage({ hands: [], time: data.time, epoch: data.epoch, delegate, retryBitmap: true })
    } else self.postMessage({ failed: true })
  } finally {
    if ('frame' in data) data.frame.close()
  }
}
