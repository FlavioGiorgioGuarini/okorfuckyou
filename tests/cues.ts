import { test } from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {needle,music} from '../src/cues.json'
import score from '../src/sound/score.json'
test('La partitura di score e i messaggi libossia corrispondono ad ago, marker e brani',()=>{
 const script=readFileSync('tools/score/suture.js','utf8')
 const hits=JSON.parse(script.match(/var hits = (\[.*\])/)![1])
 assert.equal(hits.length,15)
 assert.deepEqual(needle.seconds,hits)
 assert.equal(needle.type,',f')
 assert.equal(needle.address,'/volto/ago')
 hits.forEach((value:number,i:number)=>assert.ok(value>(hits[i-1]??0)&&value<14))
 assert.deepEqual(music.bpm,score.map(s=>s.bpm))
 assert.deepEqual(music.markers,[0,16,32,48])
})
