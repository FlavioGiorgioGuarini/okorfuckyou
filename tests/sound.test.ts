import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { score, markers, downbeat, markerPulse, secondsPerBeat } from '../src/sound/timing.ts'
import { foley } from '../src/sound/foley.ts'

test('19 master unici, 14 fasi crescenti, sedici battute ciascuno', () => {
  assert.equal(score.length, 19)
  assert.deepEqual(markers,[0,16,32,48])
  assert.equal(new Set(score.map(t=>t.sha256)).size,19)
  assert.equal(new Set(score.map(t=>t.sections)).size,19)
  assert.equal(new Set(score.map(t=>JSON.stringify(t.kicks))).size,19)
  assert.deepEqual(score.slice(2,16).map(t=>t.bpm),[130,133,136,139,142,145,148,151,154,157,160,163,166,170])
  for (const [i,track] of score.entries()) {
    assert.equal(secondsPerBeat(i),60/track.bpm)
    const data = readFileSync('public/sound/v1/'+String(i).padStart(2,'0')+'.flac')
    assert.equal(createHash('sha256').update(data).digest('hex'),track.sha256)
    assert.equal(data.subarray(0,4).toString(),'fLaC')
    const info = data.readBigUInt64BE(18)
    const frames = Number(info & ((1n<<36n)-1n))
    const rate = Number(info >> 44n)
    assert.equal(rate,32000)
    assert.equal(frames,Math.round(64*60/track.bpm*rate))
    assert.equal(track.sections.length,16)
    for (const m of markers) assert.equal(markerPulse(i,m),1)
    assert.equal(markerPulse(i,64),1)
    assert.ok(track.kicks.every(k=>k>=0 && k<256 && markerPulse(i,k/4)>=.9))
  }
})

test('salto di tempo dopo un decode lento, sempre in battuta', () => {
  for (const track of score) {
    const beat = 60/track.bpm, start = 2.375
    for (const now of [start,start+.15,start+beat*4-.006,31.927,692.2]) {
      const t = downbeat(now,start,beat)
      assert.ok(t>=now+.03599 && t <= now+.036+4*beat)
      const bars = (t-start)/(4*beat)
      assert.ok(Math.abs(bars-Math.round(bars))<.00001)
    }
  }
})

test('quattordici echi distinguibili e inviluppi chiusi', () => {
  const calls = new Set<string>()
  for (let i=0;i<14;i++) {
    for (const cue of ['save','death','stitch','confirm','echo'] as const) {
      const pcm = foley(cue,i,48000)
      assert.ok(pcm.every(x=>Number.isFinite(x) && Math.abs(x)<2))
      assert.ok(Math.abs(pcm[0])+Math.abs(pcm[pcm.length-1]) < .01)
      if (cue==='echo') calls.add(createHash('sha256').update(pcm).digest('hex'))
    }
  }
  assert.equal(calls.size,14)
})
