import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
import { cameraHands } from './gesture'

let model: HandLandmarker
type Input = { base: string } | { frame: ImageBitmap, time: number, epoch: number }

async function init(base: string) {
  const path = new URL('vision/v1/', base)
  if (path.origin !== self.location.origin) throw new Error('origin')
  const files = await FilesetResolver.forVisionTasks(path.href.slice(0, -1), true)
  const modelAssetPath = new URL('hand_landmarker.task', path).href
  // MediaPipe includes a metrics transport. No uploads, telemetry, redirects or CDN.
  const allowed = new Set([files.wasmBinaryPath, files.wasmLoaderPath, modelAssetPath])
  const localFetch = globalThis.fetch.bind(globalThis)
  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init)
    if (!allowed.has(req.url) || req.method !== 'GET') throw new Error('Solo risorse locali')
    return localFetch(req, { redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer' })
  }
  model = await HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath, delegate: 'CPU' },
    runningMode: 'VIDEO',
    numHands: 2,
    minTrackingConfidence: 0.55,
    minHandDetectionConfidence: 0.58,
    minHandPresenceConfidence: 0.6,
  })
}

self.onmessage = async ({ data }: MessageEvent<Input>) => {
  try {
    if ('base' in data) {
      await init(data.base)
      self.postMessage({ ready: true })
      return
    }
    const { frame, time, epoch } = data
    const result = model.detectForVideo(frame, time)
    const hands = cameraHands(result.landmarks, frame.width, frame.height)
    self.postMessage({ hands, time, epoch })
  } catch {
    self.postMessage({ failed: true })
  } finally {
    if ('frame' in data) data.frame.close()
  }
}
