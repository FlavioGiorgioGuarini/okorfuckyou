import {instrument} from './instrument'

const el=(id:string)=>document.getElementById(id)!
const panel=el('admission'), status=el('procedure'),detail=el('instruction'),count=el('units')
const tube=el('level'),piston=el('piston'),mark=el('measure')
let glass:ReturnType<typeof instrument>|undefined
const retry=el('retry')
retry.onclick=()=>location.reload()

/** Milestones, not a timer or an estimate of remaining seconds. The
 * last unit is held until the GPU fence and the first visible frame. */
const weights={engine:3,world:39,audio:29,decode:4,vision:16,type:1,draw:7,ready:1}
type Job=keyof typeof weights
const work:Record<Job,number>={engine:0,world:0,audio:0,decode:0,vision:0,type:0,draw:0,ready:0}
let stopped=false
export function complete(job:Job,ratio=1){
  if(stopped||ratio<=work[job])return
  if(job==='engine'){
    try{
      glass=instrument(panel.querySelector<HTMLElement>('.vialrig')!)
    }catch{/* The vector gauge stays visible while WebGL is unavailable. */}
  }
  work[job]=Math.max(work[job],Math.min(1,ratio))
  const value=Object.entries(work).reduce((sum,[k,v])=>sum+weights[k as Job]*v,0)
  const percent=Object.values(work).every(v=>v===1)?100:Math.min(99,Math.floor(value))
  const title=!work.engine?'Avvio del motore':work.world<1?'Ricostruzione del tunnel':
    work.vision<1?'Riconoscimento delle mani':work.audio<1?'Caricamento audio':
    work.decode<1?'Preparazione audio':!work.type?'Caratteri e simboli':work.draw<1?'Preparazione della scena':percent===100?'Tutto pronto':'Verifica della scena'
  if(status.textContent!==title)status.textContent=title
  if(count.textContent!==String(percent)){
    count.textContent=String(percent)
    mark.setAttribute('aria-valuenow',String(percent))
  }
  const real=percent===100?1:Math.min(.99,value/100)
  glass?.set(real)
  tube.style.transform='translateY('+(321*(1-real)).toFixed(2)+'px)'
  piston.style.transform='translateY('+(155*real).toFixed(2)+'px)'
  detail.textContent=percent===100?'Puoi entrare':Math.round(work.world*5)+' / 5 gruppi 3D  ·  '+Math.round(work.audio*92)+' / 92 suoni'
}

export function interrupted(reason:string){
  stopped=true
  glass?.dispose()
  glass=undefined
  status.textContent='Caricamento interrotto'
  detail.textContent=reason
  panel.hidden=false
  retry.hidden=false
}

// Once ready the overlay is retired. Camera prompts live directly in the
// calibration HUD, so the 3D viewport stays on screen behind the permission.
export function finishAdmission(){
  if(stopped)return
  panel.hidden=true
  glass?.dispose()
  glass=undefined
}
