import {createVial} from './art/vial'
import type {Startup} from './tracking'

const el=(id:string)=>document.getElementById(id)!
const panel=el('admission'), status=el('procedure'),detail=el('instruction'),count=el('units')
const tube=el('level'),piston=el('piston'),mark=el('measure')
let glass:ReturnType<typeof createVial>|undefined
const retry=el('retry')
retry.onclick=()=>location.reload()

/** Milestones, not a timer or an estimate of remaining seconds. The
 * last unit is held until the GPU fence and the first visible frame. */
const weights={engine:3,world:39,audio:29,decode:4,vision:16,type:1,draw:7,ready:1}
type Job=keyof typeof weights
const work:Record<Job,number>={engine:0,world:0,audio:0,decode:0,vision:0,type:0,draw:0,ready:0}
let stopped=false
export function complete(job:Job,ratio=1){
  if(stopped)return
  if(job==='engine'){
    try{
      glass=createVial(panel.querySelector<HTMLElement>('.vialrig')!)
      el('glassFallback').style.visibility='hidden'
    }catch{/* The vector gauge stays visible while WebGL is unavailable. */}
  }
  work[job]=Math.max(work[job],Math.min(1,ratio))
  const value=Object.entries(work).reduce((sum,[k,v])=>sum+weights[k as Job]*v,0)
  const percent=Object.values(work).every(v=>v===1)?100:Math.min(99,Math.floor(value))
  const title=!work.engine?'Avvio del motore':work.world<1?'Ricostruzione del tunnel':
    !work.vision?'Riconoscimento delle mani':work.audio<1?'Caricamento audio':
    !work.decode?'Preparazione audio':!work.type?'Caratteri e simboli':!work.draw?'Preparazione della scena':percent===100?'Tutto pronto':'Verifica della scena'
  if(status.textContent!==title)status.textContent=title
  count.textContent=String(percent)
  mark.setAttribute('aria-valuenow',String(percent))
  glass?.set(percent/100)
  tube.setAttribute('transform','translate(0 '+(321*(1-percent/100)).toFixed(2)+')')
  piston.setAttribute('transform','translate(0 '+(155*percent/100).toFixed(2)+')')
  detail.textContent=percent===100?'Puoi entrare':Math.round(work.world*5)+' / 5 gruppi 3D  ·  '+Math.round(work.audio*92)+' / 92 suoni'
}

export function interrupted(reason:string){
  stopped=true
  status.textContent='Caricamento interrotto'
  detail.textContent=reason
  panel.hidden=false
  retry.hidden=false
}

const camera:Record<Startup,[string,string]>={
  permission:['Consenti la videocamera','Solo sul dispositivo. Microfono spento.'],
  stream:['Videocamera autorizzata','Attendo il primo fotogramma.'],
  model:['Lettura delle mani','Tieni le mani separate e ben illuminate.'],
  frames:['Mostra le mani','Apri i palmi verso la videocamera.']
}
export function cameraStep(step?:Startup){
  // Permissions are a separate operation. They must never rewind a completed bar.
  if(stopped)return
  if(glass){
    glass.dispose()
    glass=undefined
    el('glassFallback').style.visibility=''
  }
  panel.hidden=!step||step==='frames'
  if(!step||step==='frames')return
  panel.dataset.camera='on'
  status.textContent=camera[step][0]
  detail.textContent=camera[step][1]
}
