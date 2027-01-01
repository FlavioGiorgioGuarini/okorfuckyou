import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import type {SkinnedMesh} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {glassPose,performance} from '../src/art/almaPose.ts'
import {tearCourse} from '../src/art/almaRig.ts'

test('Alma · la traccia umida passa per il centro della goccia anche alla doppia riga delle labbra',async()=>{
  const buffer=await readFile(new URL('../public/art/v7/alma.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(buffer).buffer,'')
  const face=scene.getObjectByName('Alma_skin') as SkinnedMesh
  tearCourse(face)
  const {course}=face.geometry.attributes
  const channel=face.userData.channel as [number,number][]
  assert.ok(channel.length>40)
  for(const [i,[k,f]] of channel.entries()){
    const x=course.getX(k)*(1-f)+course.getX(k+1)*f
    const y=i/(channel.length-1)
    assert.ok(Math.abs(x)<.00001,`riga ${i} fuori asse di ${x} mm`)
    assert.ok(Math.abs(course.getY(k)-y)<1e-6,`inizio riga ${i}`)
    assert.ok(Math.abs(course.getY(k+1)-y)<1e-6,`fine riga ${i}`)
  }
})

test('Alma · sguardo convergente e sollevato nel distacco, stesso aggancio a effetti ridotti',()=>{
  const act=(t:number,calm=false)=>performance(glassPose(t,16/9,calm))
  assert.ok(act(4.2).vergence>act(1.3).vergence)
  for(let i=180;i<314;i++){
    const a=act(i/60),b=act(i/60,true)
    assert.ok(a.vergence>0&&a.vergence<.05)
    assert.ok(Math.abs(a.gazeX)<.032&&a.gazeY>.038&&a.gazeY<.091)
    assert.equal(a.gazeX,b.gazeX)
    assert.equal(a.gazeY,b.gazeY)
    assert.equal(a.vergence,b.vergence)
  }
})
