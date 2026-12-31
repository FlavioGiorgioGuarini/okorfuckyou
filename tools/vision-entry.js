import { Gate, Tracker } from '../src/tracking'

window.visionTest = async (fixtures) => {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 480
  const ctx = canvas.getContext('2d')
  const stream = canvas.captureStream(24)
  const timer = setInterval(()=>ctx.fillRect(0,0,1,1),43)
  let permission = false
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async options=>{
    if (!permission) throw new DOMException('Denied','NotAllowedError')
    if (options.audio !== false || !options.video) throw Error()
    return stream
  }})
  let frame, error
  const tracker = new Tracker((hands,time)=>frame?.({hands,time}),reason=>{error=reason;frame?.({})})
  await tracker.start()
  if (!error?.includes('Consenti')) throw Error('permission denial')
  error = undefined
  permission = true
  await tracker.start()
  async function next() {
    if (error) throw Error(error)
    const result = await new Promise((resolve,reject)=>{
      const timeout = setTimeout(()=>reject(Error('frame timeout')),15000)
      frame = value=>{clearTimeout(timeout);resolve(value)}
    })
    if (error) throw Error(error)
    return result
  }
  const results = {}
  await next()
  tracker.pause(true)
  let pausedCallbacks = 0
  frame = () => pausedCallbacks++
  await new Promise(resolve=>setTimeout(resolve,300))
  tracker.pause(false)
  if (pausedCallbacks) throw Error('capture during pause')
  await next()
  const images = {}
  for (const [name,src] of Object.entries(fixtures)) {
    const img = new Image()
    img.src=src
    await img.decode()
    images[name] = img
  }

  const single = (img,width = 560,height = 420) => {
    const f = Math.min(width/img.width,height/img.height)
    ctx.drawImage(img,-img.width*f/2,-img.height*f/2,img.width*f,img.height*f)
  }
  const pair = (a,b) => {
    for (const [i,img] of [a,b].entries()) {
      ctx.save()
      ctx.translate(i ? 480 : 160,240)
      if (i) ctx.scale(-1,1)
      if (img===images.two) ctx.drawImage(img,360,0,360,382,-91,-96,182,192)
      else single(img,310)
      ctx.restore()
    }
  }
  const gate = new Gate()
  async function probe(name,draw,pair=false) {
    ctx.fillStyle = '#aaa'
    ctx.fillRect(0,0,640,480)
    for (let i=0;i<4;i++) await next()
    ctx.save()
    draw()
    ctx.restore()
    let confirmed
    const counts = {}, hints = {}, sizes = [], gaps = []
    let last = 0
    gate.reset(false)
    for (let i=0;i<(pair ? 36 : 22);i++) {
      const {hands,time} = await next()
      if (i < 2) continue
      const tag = hands.map(h=>h.gesture).join(',') || 'absent'
      counts[tag] = (counts[tag] || 0) + 1
      if (last) gaps.push(time-last)
      last = time
      for (const {points:p} of hands) sizes.push(Math.round(1000*Math.hypot(p[0].x-p[9].x,p[0].y-p[9].y)))
      if (!confirmed) {
        const sample = name==='calibration'?gate.calibrate(hands,time):gate.update(hands,time,pair)
        hints[sample.hint] = (hints[sample.hint] || 0) + 1
        confirmed = sample.ready || sample.choice
      }
    }
    results[name] = {counts,confirmed,hints,size:Math.min(...sizes),gap:Math.round(Math.max(...gaps))}
  }

  for (const [name,img] of Object.entries(images)) await probe(name,()=>{ctx.translate(320,240);single(img)})
  await probe('calibration',()=>pair(images.two,images.two),true)
  await probe('okPair',()=>pair(images.yes2,images.yes2),true)
  await probe('noPair',()=>pair(images.no1,images.no1),true)
  await probe('conflict',()=>pair(images.yes2,images.no1),true)
  clearInterval(timer)
  tracker.stop()
  if (stream.active) throw Error('track active after stop')
  return results
}
