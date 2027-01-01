import {films} from './catalogo.js'
const el=id=>document.getElementById(id)
const video=el('screen')
const url=new URL(location.href)
const initial=films.findIndex(x=>x.key===(url.searchParams.get('film')||url.hash.slice(1)))
let index=Math.max(0,initial),slow=false,open=false,seq=0
let quality=url.searchParams.get('q')==='4k'?'uhd':'hd'
el('quality').value=quality
const cover=(film,which)=>'v130/'+film.key+'-'+which+'.jpg'
function status(message){el('status').textContent=message}
function play(){
  const id=seq
  video.play().catch(e=>{if(id===seq&&e.name!=='AbortError')status('Premi Riproduci per continuare.')})
}
function choose(next,run=false,position=0){
  if(!open)return
  const token=++seq
  index=next
  const film=films[index]
  url.searchParams.set('film',film.key)
  if(quality==='uhd')url.searchParams.set('q','4k')
  else url.searchParams.delete('q')
  url.hash=''
  history.replaceState(null,'',url)
  for(const [i,b]of Array.from(el('reels').children).entries())b.setAttribute('aria-current',String(i===index))
  el('now').textContent=film.title
  el('description').textContent=film.description
  el('old').src=el('past').href=cover(film,'prima')
  el('new').src=el('future').href=cover(film,'dopo')
  el('evidence').textContent=film.note
  status('Render del gioco a passo fisso · '+film.fps+' fps · '+(quality==='uhd'?'3840 × 2160':'1920 × 1080')+' · '+film.seconds.toFixed(1).replace('.',',')+' s')
  video.pause()
  video.poster=cover(film,'dopo')
  video.src='v130/'+film.key+'-'+quality+'.mp4'
  video.defaultPlaybackRate=video.playbackRate=slow?.25:1
  video.onloadedmetadata=()=>{
    if(seq!==token)return
    if(position)video.currentTime=Math.min(position,video.duration-.01)
    video.playbackRate=slow?.25:1
  }
  if(run)play()
  else if(position)video.load()
}
function admit(){
  if(open)return
  open=true
  el('hall').hidden=false
  el('gate').hidden=true
  video.volume=Number(el('level').value)
  for(const [i,f] of films.entries()){
    const btn=document.createElement('button')
    const pic=new Image()
    pic.alt=''
    pic.src=cover(f,'dopo')
    const text=document.createElement('span'),tag=document.createElement('small')
    tag.textContent=f.section
    text.append(tag,f.title)
    btn.append(pic,text)
    btn.onclick=()=>{choose(i,true);video.scrollIntoView({block:'nearest'})}
    el('reels').append(btn)
  }
  const go=url.hash==='#confronto'
  choose(index)
  if(go)el('confronto').scrollIntoView()
  else el('start').focus({preventScroll:true})
}
el('admit').onclick=admit
el('link').onclick=e=>{
  if(!open){e.preventDefault();url.hash='confronto';el('admit').focus()}
}
el('start').onclick=()=>video.paused?play():video.pause()
video.onplay=()=>el('start').textContent='Pausa'
video.onpause=()=>el('start').textContent='Riproduci'
el('hit').onclick=()=>{
  const at=films[index].contact
  if(!video.readyState)choose(index,true,at)
  else {video.currentTime=at;play()}
}
el('slow').onclick=()=>{
  slow=!slow
  el('slow').setAttribute('aria-pressed',String(slow))
  video.defaultPlaybackRate=video.playbackRate=slow?.25:1
}
el('full').onclick=async()=>{
  try{
    if(video.requestFullscreen)await video.requestFullscreen()
    else if(video.webkitEnterFullscreen)video.webkitEnterFullscreen()
    else status('Usa il pulsante a schermo intero del lettore.')
  }catch{status('Usa il pulsante a schermo intero del lettore.')}
}
el('level').oninput=()=>{video.volume=Number(el('level').value);video.muted=false}
video.onvolumechange=()=>el('level').value=video.muted?0:video.volume
el('quality').onchange=()=>{
  quality=el('quality').value
  choose(index,!video.paused,video.currentTime)
}
video.onended=()=>{if(el('auto').checked&&index+1<films.length)choose(index+1,true)}
video.onerror=()=>{
  if(quality==='uhd'){
    quality=el('quality').value='hd'
    choose(index,false,video.currentTime)
    status('4K non disponibile su questo dispositivo. È selezionato il 1080p.')
  }else status('Filmato non disponibile. Riprova a selezionarlo.')
}
el('back').onclick=e=>{e.preventDefault();video.scrollIntoView()}
