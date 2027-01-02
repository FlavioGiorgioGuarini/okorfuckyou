import workerURL from './vial.worker.ts?worker&url'

// The indicator has an independent frame clock even during model decoding,
// shader compilation or a busy main thread. No game state or video crosses it.
export function instrument(host:HTMLElement){
  if(!HTMLCanvasElement.prototype.transferControlToOffscreen)return
  const canvas=document.createElement('canvas')
  const fallback=host.querySelector('svg')!
  const quiet=matchMedia('(prefers-reduced-motion: reduce)')
  const worker=new Worker(workerURL,{type:'module',name:'prelievo'})
  const size=()=>Math.min(host.clientHeight,host.clientWidth*820/360)
  const pixels=()=>Math.min(2160,Math.max(1,Math.round(size()*Math.min(3,devicePixelRatio))))
  const layout=()=>{
    canvas.style.height=size()+'px'
    canvas.style.width=size()*256/820+'px'
  }
  let ended=false,shown=false,height=pixels()
  const observer=new ResizeObserver(()=>{
    layout()
    const next=pixels()
    if(next!==height){height=next;worker.postMessage({height})}
  })
  const sync=()=>worker.postMessage({paused:document.hidden,still:quiet.matches})
  function dispose(){
    if(ended)return
    ended=true
    observer.disconnect()
    worker.terminate()
    document.removeEventListener('visibilitychange',sync)
    quiet.removeEventListener('change',sync)
    canvas.remove()
    fallback.style.visibility=''
  }
  try{
    canvas.style.visibility='hidden'
    layout()
    host.append(canvas)
    const surface=canvas.transferControlToOffscreen()
    worker.onerror=e=>{e.preventDefault();dispose()}
    worker.onmessage=({data})=>{
      if(ended)return
      if(data.failed){dispose();return}
      if(!data.frames)return
      if(!shown){
        shown=true
        fallback.style.visibility='hidden'
        canvas.style.visibility=''
      }
      canvas.dataset.live=String(data.frames)
      canvas.dataset.elapsed=String(data.elapsed)
      canvas.dataset.worst=String(data.worst)
    }
    worker.postMessage({canvas:surface,height,paused:document.hidden,still:quiet.matches},[surface])
    observer.observe(host)
    document.addEventListener('visibilitychange',sync)
    quiet.addEventListener('change',sync)
    return {set(value:number){if(!ended)worker.postMessage({value})},dispose}
  }catch{dispose()}
}
