import test from 'node:test'
import assert from 'node:assert/strict'
import {raster} from '../src/format'
const limit={side:8192,pixels:8388608}
test('Cinema mantiene 1080p, 1440p e UHD senza ingrandire lo schermo',()=>{
  for(const [w,h,dpr] of [[1920,1080,1],[1280,720,2],[1920,1080,2],[3840,2160,1],[960,540,1]]){
    assert.deepEqual(raster(w,h,dpr,1,true,limit),[w*dpr,h*dpr])
    assert.deepEqual(raster(h,w,dpr,1,true,limit),[h*dpr,w*dpr])
  }
  assert.deepEqual(raster(1920,1080,2,1,false,limit),[1600,900])
})
test('Il formato rispetta sia il budget di memoria sia le dimensioni WebGL',()=>{
 for(const [w,h]of [[8192,1376],[2160,3840],[768,1024],[16384,16384],[1985,827]]){
   const cap={side:2048,pixels:1887436}
   const [x,y]=raster(w,h,3,1,true,cap)
   assert.ok(x<=cap.side&&y<=cap.side&&x*y<=cap.pixels)
   assert.ok(Math.abs(x*h-y*w)<Math.max(w,h))
 }
})
