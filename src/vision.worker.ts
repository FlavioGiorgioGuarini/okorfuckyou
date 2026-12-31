import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
import { recognize, type Point } from './gesture'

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
    const hands = result.landmarks.map(hand => {
      const points: Point[] = hand.map(({x,y,z}) => ({ x: 1 - x, y, z }))
      const gesture = recognize(points, frame.width / frame.height)
      return { points, side: points[9].x < 0.5 ? 'left' : 'right', gesture }
    })
    // Screen side, not estimated anatomical handedness, drives the mirrored gloves.
    if (hands.length === 2) {
      hands.sort((a,b) => a.points[9].x - b.points[9].x)
      hands[0].side = 'left'
      hands[1].side = 'right'
      if (hands[1].points[9].x - hands[0].points[9].x < .1) {
        hands[0].gesture = hands[1].gesture = 'none'
      }
    }
    self.postMessage({ hands, time, epoch })
  } catch {
    self.postMessage({ failed: true })
  } finally {
    if ('frame' in data) data.frame.close()
  }
}
