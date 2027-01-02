import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Mesh,PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Cast} from '../src/art/cast'
import {RailTravel} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {filterKnocks} from '../src/sound/witness'
import {frame} from '../tools/face-scan'

test('Dario · due colpi sotto il filtro, peso sui gradini, chiave libera nella caduta',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),camera=new PerspectiveCamera()
  const v=new Vector3()
  const plate=()=>Math.max(Math.abs(v.x-2.542)-.165,Math.abs(v.z+4.499)-.0895,Math.abs(v.y+.82)-.021)
  function floor(){
    if(v.x<1.375||v.x>2.805||v.z< -4.582||v.z> -3.934)return 0
    const index=Math.round((v.z+4.558)/.05)
    return index>=0&&index<13&&Math.abs(v.z+4.558-index*.05)<=.0175?.176:.153
  }
  let gap=Infinity,poses=0
  try{
    await cast.ready
    const actor=cast.people[1]
    for(const dead of [false,true])for(const scale of [1,.974]){
      rail.vertical=scale
      const deck=-3.584*scale,cut=reactionTiming(1,dead)
      const times=Array.from({length:108},(_,i)=>(i-15)/60).concat(...filterKnocks,.777).sort((a,b)=>a-b)
      let hits=0,landed=false
      for(const u of times){
        const s=frame('result',1,dead?2:0,cut+u)
        cast.draw(s,undefined,camera,rail)
        actor.frame.updateMatrixWorld(true)
        const item=cast.getObjectByName('wrench') as Mesh
        item.updateMatrixWorld(true)
        const pos=item.geometry.attributes.position
        let nearest=Infinity,bottom=Infinity
        for(let j=0;j<pos.count;j++){
          v.fromBufferAttribute(pos,j).applyMatrix4(item.matrixWorld)
          nearest=Math.min(nearest,plate())
          bottom=Math.min(bottom,v.y-deck-floor())
        }
        assert.ok(nearest>=0&&bottom>=-1e-6,'Chiave a '+u+' s')
        if(nearest<.00001)hits++
        if(dead&&u===.777)landed=bottom<.00001
        let support=Infinity
        for(const m of [actor.body,...actor.outfit])if(m.visible){
          for(let j=0;j<m.geometry.attributes.position.count;j++){
            m.getVertexPosition(j,v).applyMatrix4(m.matrixWorld)
            if(v.y>deck+.44)gap=Math.min(gap,plate())
            else support=Math.min(support,v.y-deck-floor())
          }
        }
        assert.ok(Math.abs(support)<.001,'Suola a '+u+' s · '+support)
        poses++
      }
      assert.equal(hits,dead?0:2)
      assert.equal(landed,dead)
    }
    assert.ok(gap>.03)
    t.diagnostic(poses+' pose · margine minimo dalla staffa '+(1000*gap).toFixed(2)+' mm')
  }finally{cast.release()}
})
