import {OrthographicCamera,Scene,WebGLRenderer} from 'three'
import {createInjector} from './art/injector'
import {createVial} from './art/vial'

const scope=self as unknown as DedicatedWorkerGlobalScope
type Msg={canvas?:OffscreenCanvas,height?:number,value?:number,still?:boolean,paused?:boolean}
let render:((v:number,t:number)=>void)|undefined
let renderer:WebGLRenderer|undefined
let target=0,level=0,still=false,paused=false,scheduled=false,failed=false
let last=0,start=0,frames=0,reportAt=0,worst=0

function schedule(){
  if(!render||scheduled||paused||failed)return
  scheduled=true
  if(typeof scope.requestAnimationFrame==='function')scope.requestAnimationFrame(frame)
  else setTimeout(()=>frame(performance.now()),16)
}
function fail(){
  if(!failed)scope.postMessage({failed:true})
  failed=true
}
function frame(now:number){
  scheduled=false
  if(failed||paused||!render)return
  try{
    if(!start)start=reportAt=now
    const dt=last?Math.max(0,now-last):16
    last=now
    worst=Math.max(worst,dt)
    // Only interpolate up to a completed unit. Stalled requests never move
    // the piston forward, and finishing never waits for this interpolation.
    level=still||target-level<.0005?target:level+(target-level)*(1-Math.exp(-dt/69))
    render(level,still?0:(now-start)/1000)
    frames++
    if(frames===1||now-reportAt>=500){
      scope.postMessage({frames,elapsed:Math.round(now-start),worst:Math.round(worst),level})
      reportAt=now
      worst=0
    }
    if(!still)schedule()
  }catch{fail()}
}
scope.onmessage=async({data}:MessageEvent<Msg>)=>{
  try{
    if(data.canvas){
      const canvas=data.canvas
      canvas.addEventListener('webglcontextlost',fail)
      const gl=new WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'})
      gl.debug.onShaderError=fail
      const camera=new OrthographicCamera(-128,128,410,-410,1,1600)
      camera.position.z=1000
      const scene=new Scene()
      const vial=createVial(scene),injector=createInjector(scene)
      renderer=gl
      if(data.height)gl.setSize(Math.round(data.height*256/820),data.height,false)
      still=!!data.still
      paused=!!data.paused
      // Compile every material, including the first rising bubbles, while
      // the compositor is still animating the lightweight fallback.
      await gl.compileAsync(scene,camera)
      if(failed)return
      render=(v,t)=>{
        injector.set(v,t)
        vial.set(v,t)
        gl.render(scene,camera)
      }
      schedule()
      return
    }
    if(data.height)renderer?.setSize(Math.round(data.height*256/820),data.height,false)
    if(data.value!==undefined)target=Math.max(target,Math.min(data.value,1))
    if(data.still!==undefined)still=data.still
    if(data.paused!==undefined){paused=data.paused;last=0}
    schedule()
  }catch{fail()}
}
