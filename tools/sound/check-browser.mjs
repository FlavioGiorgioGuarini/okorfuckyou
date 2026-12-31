// Run with Node from the project root. Isolated local page, offline renders, no webcam.
import { webkit, chromium } from 'playwright'
import { createServer } from 'vite'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'

const dev = await createServer({server:{host:'127.0.0.1',port:4792},logLevel:'error'})
await dev.listen()
try {
  for (const engine of [webkit,chromium]) {
    const browser = await engine.launch(engine===chromium && existsSync('/Applications/Google Chrome.app') ? {channel:'chrome'} : {})
    try {
      const page = await browser.newPage()
      page.on('pageerror', console.error)
      page.on('console',m=>{ if (['error','warning'].includes(m.type())) console.log(m.text()) })
      await page.route('**/sound-check',route=>route.fulfill({contentType:'text/html',body:'<button>Play</button>'}))
      await page.goto(dev.resolvedUrls.local[0]+'sound-check')
      await page.evaluate(async () => {
        const {Sound} = await import('/okorfuckyou/src/audio.ts')
        const {score} = await import('/okorfuckyou/src/sound/timing.ts')
        window.testScore = score
        window.sound = new Sound()
        document.querySelector('button').onclick=()=>{
          void sound.unlock()
          sound.fft.disconnect()
          const mute = sound.ctx.createGain()
          mute.gain.value = 0
          sound.fft.connect(mute).connect(sound.ctx.destination)
        }
      })
      await page.click('button')
      await page.waitForFunction(()=>window.sound?.levels().bass>0,undefined,{timeout:10000})
      const metrics = await page.evaluate(async () => {
        const current = sound.current
        const short = ms => new Promise(resolve=>setTimeout(resolve,ms))
        for (let i=0;i<14;i++) sound.effect('death',i)
        const effects = sound.lost.size
        sound.play(1)
        const deadline = performance.now()+10000
        while(!sound.pending) {
          if (performance.now()>deadline) throw Error('Nessuna transizione')
          await short(5)
        }
        const bar = (sound.pending.start-current.start)/(current.seconds*4)
        const levels = []
        while (sound.current.track!==1) {
          if (performance.now()>deadline) throw Error('Clock fermo')
          levels.push(sound.levels())
          await short(22)
        }
        sound.pause(true)
        await short(75)
        const paused = sound.ctx.state
        const tick = sound.ctx.currentTime
        await short(110)
        const pauseDrift = sound.ctx.currentTime-tick
        sound.pause(false)
        await short(75)
        const resumed = sound.ctx.state
        sound.play(0)
        const lost = sound.lost.size
        let minRMS=1, maxJump=0, maxTimingError=0
        for (const [i,track] of testScore.entries()) {
          const buffer = await sound.read(i)
          const fs = buffer.sampleRate
          maxTimingError = Math.max(maxTimingError,Math.abs(buffer.duration-64*60/track.bpm))
          const offline = new OfflineAudioContext(1,8192,fs)
          const loop = offline.createBufferSource()
          loop.buffer = buffer
          loop.loop = true
          loop.playbackRate.value = buffer.duration*track.bpm/(64*60)
          loop.connect(offline.destination)
          loop.start(0,buffer.duration-4096*loop.playbackRate.value/fs)
          const samples = (await offline.startRendering()).getChannelData(0)
          maxJump = Math.max(maxJump,Math.abs(samples[4096]-samples[4095]))
          for(let offset=0;offset<8192;offset+=512) {
            let sum=0
            for(let j=offset;j<offset+512;j++) sum+=samples[j]**2
            minRMS=Math.min(minRMS, Math.sqrt(sum/512))
          }
          sound.buffers.delete(i)
        }
        sound.dispose()
        return {decoded:testScore.length, bar, effects, lost, paused, pauseDrift, resumed, minRMS, maxJump, maxTimingError,
          maxBass:Math.max(...levels.map(l=>l.bass)),
          maxHigh:Math.max(...levels.map(l=>l.high)),
          maxKick:Math.max(...levels.map(l=>l.kick))}
      })
      console.log(engine.name(), browser.version(), metrics)
      assert.equal(metrics.decoded,19)
      assert.ok(Math.abs(metrics.bar-Math.round(metrics.bar)) < .00001)
      assert.equal(metrics.effects,14)
      assert.equal(metrics.lost,0)
      assert.equal(metrics.paused,'suspended')
      assert.equal(metrics.pauseDrift,0)
      assert.equal(metrics.resumed,'running')
      assert.ok(metrics.minRMS>.0001 && metrics.maxJump<.18 && metrics.maxTimingError<.0002)
      assert.ok(metrics.maxBass>0 && metrics.maxHigh>0 && metrics.maxKick>0)
    } finally { await browser.close() }
  }
} finally { await dev.close() }
