import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {activate,draw,people} from '../src/campaign'
import {resolve} from '../src/story'
import {reactionFor,reactionTiming} from '../src/reactions'
import {Sound} from '../src/audio'
import {recordId,recordings} from '../src/sound/impact'
import {accent,otherContacts,filterKnocks,pipeBeats} from '../src/sound/witness'

test('Oggetti · un solo suono registrato per gesto, sincronizzato anche se il verdetto si ripete',()=>{
  try{
    for(const id of ['V004','V005','V006','V008','V009','V010','V011','V012','V013','V014','V092'])for(const dead of [true,false]){
      const ids=draw(0,0n)
      const slot=id==='V092'?7:id>='V008'?1:0
      ids[slot]=id
      activate(ids)
      const history=people.slice(0,slot+1).map((p,i)=>resolve(i,p.yesSaves!==(dead&&i===slot)?'yes':'no'))
      const r=reactionFor(slot,dead,false,history)
      const sounds:{cue:string,asset:string,time:number}[]=[]
      const ctx={
        currentTime:8,state:'running',
        createBufferSource:()=>({
          playbackRate:{value:0},cue:'',asset:'',
          start(time:number){sounds.push({cue:this.cue,time,asset:this.asset})},
          connect:(n:unknown)=>n
        }),
        createGain:()=>({gain:{},connect:(n:unknown)=>n}),
        createStereoPanner:()=>({pan:{},connect:(n:unknown)=>n})
      }
      const audio=new Sound()
      Object.assign(audio,{ctx,paused:false,reduced:false,prepareVoices:()=>{},
        recorded:new Map(recordings.map(k=>[k,{}])),vocals:new Map([[r.key,{}]])})
      audio.react(r)
      audio.react(r)
      assert.equal(sounds.filter(s=>s.cue.startsWith('grate:')).length,id==='V005'&&!dead?3:0)
      const strikes=sounds.filter(s=>/^prop:|^object:|^repair:/.test(s.cue))
      assert.equal(strikes.length,1)
      const struck=strikes[0],fx=accent(id,dead)!
      const file=recordId(fx.name)
      assert.ok(file>=28)
      assert.equal(readFileSync('public/sound/v3/'+file+'.flac').toString('ascii',0,4),'fLaC')
      assert.equal(struck.asset,'v3/'+file)
      assert.equal(struck.cue,'prop:'+id)
      const onset=sounds.find(s=>s.cue.startsWith('voice:'))!.time
      const delay=struck.time-onset-reactionTiming(slot,dead)
      const events=sounds.filter(s=>s.cue.startsWith('contact:'))
      const expected=otherContacts(id,dead)
      assert.equal(events.length,expected.length)
      for(const [j,hit] of expected.entries()){
        assert.equal(events[j].asset,'v3/'+recordId(hit.name))
        assert.ok(Math.abs(events[j].time-onset-reactionTiming(slot,dead)-hit.offset)<1/44100)
        assert.ok(hit.offset>(expected[j-1]??fx).offset&&clip(hit.name).duration>0)
      }
      if(!dead&&id==='V008')assert.deepEqual([fx.offset,expected[0].offset],filterKnocks)
      if(!dead&&id==='V013')assert.deepEqual(expected.slice(0,2).map(h=>h.offset),pipeBeats)
      assert.ok(Math.abs(delay-fx.offset)<1/44100)
      if(dead&&id==='V005')assert.ok(Math.abs(delay-.56)<1/44100)
      if(dead&&id==='V006')assert.ok(delay>.9&&delay<1.1)
    }
  }finally{activate(draw(0,0n))}
})

test('Ripresa senza introduzione · l’incontro prepara i due esiti e la risposta delle grate',()=>{
  try{
    const audio=new Sound(),primed=new Set<string>()
    Object.assign(audio,{prepareVoices:()=>{},play:()=>{},
      prime:(...names:string[])=>names.forEach(name=>primed.add(name))})
    for(const id of ['V004','V005','V006','V008','V009','V010','V011','V012','V013','V014','V092']){
      const ids=draw(0,0n),slot=id==='V092'?7:id>='V008'?1:0
      ids[slot]=id
      activate(ids)
      primed.clear()
      audio.encounter(slot,[])
      for(const dead of [false,true])assert.ok(primed.has(accent(id,dead)!.name))
      if(id==='V005')for(const name of ['jointA','jointB','jointC'])assert.ok(primed.has(name))
      else if(slot===1){
        for(const dead of [false,true])for(const hit of otherContacts(id,dead))assert.ok(primed.has(hit.name))
      }
      else assert.ok(!primed.has('jointA')&&!primed.has('jointC'))
    }
  }finally{activate(draw(0,0n))}
})

function clip(name:string){
  const file=readFileSync('public/sound/v3/'+recordId(name)+'.flac')
  assert.equal(file.toString('ascii',0,4),'fLaC')
  return {duration:file.readUInt32BE(22)/(file.readUInt32BE(18)>>>12)}
}

test('Guido · il vetro si spegne prima delle tre risposte, anche col campione di riserva',()=>{
  try{
    const ids=draw(0,0n)
    ids[0]='V005'
    activate(ids)
    const r=reactionFor(0,false,false,[resolve(0,'yes')])
    for(const missing of [false,true]){
      const audio=new Sound()
      const recorded=new Map((missing?['object0','needle','splice']:['glass','jointA','jointB','jointC','splice'])
        .map(name=>[name,clip(name)]))
      const sounds:{cue:string,asset:string,time:number,end:number}[]=[]
      const stops=new Map<string,number>()
      const ctx={
        currentTime:8,state:'running',suspend:async()=>{},resume:async()=>{},
        createBufferSource:()=>({
          playbackRate:{value:1},cue:'',asset:'',buffer:{duration:0},
          start(time:number){
            sounds.push({cue:this.cue,time,asset:this.asset,end:time+this.buffer.duration/this.playbackRate.value})
          },
          stop(time:number){stops.set(this.cue,time)},
          connect:(n:unknown)=>n
        }),
        createGain:()=>({gain:{setValueAtTime(){},linearRampToValueAtTime(){}},connect:(n:unknown)=>n}),
        createStereoPanner:()=>({pan:{},connect:(n:unknown)=>n})
      }
      Object.assign(audio,{ctx,paused:false,reduced:missing,prepareVoices:()=>{},recorded,
        vocals:new Map([[r.key,{duration:3.4}]])})
      audio.react(r)
      // No new booking when the missing recording becomes available after resume.
      audio.pause(true)
      if(missing)recorded.set('glass',clip('glass'))
      audio.pause(false)
      audio.react(r)
      const hits=sounds.filter(s=>/^prop:|^object:|^repair:|^grate:/.test(s.cue))
      assert.deepEqual(hits.map(s=>s.cue),['prop:V005','grate:V005:1','grate:V005:2','grate:V005:3'])
      const clips=missing?['object0','needle','needle','needle']:['glass','jointC','jointB','jointA']
      assert.deepEqual(hits.map(s=>s.asset),clips.map(name=>'v3/'+recordId(name)))
      const onset=sounds.find(s=>s.cue.startsWith('voice:'))!.time
      const contact=onset+reactionTiming(0,false)
      assert.ok(Math.abs(hits[0].time-contact-.012)<1/44100)
      for(let i=1;i<hits.length;i++)assert.ok(hits[i].time>hits[i-1].end+.04)
      assert.ok(Math.abs(hits[2].time-hits[1].time-.381)<1/44100)
      assert.ok(Math.abs(hits[3].time-hits[2].time-.385)<1/44100)
      assert.ok(hits[3].end-onset<3.4)
      ctx.currentTime=hits[1].end
      audio.skipCut()
      for(const hit of hits.slice(2))assert.equal(stops.get(hit.cue),ctx.currentTime)
    }
  }finally{activate(draw(0,0n))}
})
