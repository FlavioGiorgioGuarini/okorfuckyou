import {diagnostic} from './diagnostics'
import '@fontsource/anton/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import './style.css'
import {World,type WorldState} from './world'
import {Gate,Tracker,type Hand,type Startup} from './tracking'
import {Sound,preloadAudio} from './audio'
import {complete,interrupted,finishAdmission} from './admission'
import {FramePacer} from './pacing'
import {Sequence, plan, type EventFrame} from './events'
import {recallFrame,recallTime} from './sound/recall'
import {Presentation} from './sound/presentation'
import {resolve,ledger,people,epilogue,callback,type Verdict,type Answer} from './story'
import {needle,music} from './cues.json'
import {Director,CutSkip,reels} from './director'
import {reactionFor,reactionPose,type Reaction} from './reactions'

const el=(id:string)=>document.getElementById(id)!
const enter=el('enter') as HTMLButtonElement,full=el('full') as HTMLInputElement
const calm=el('calm') as HTMLInputElement
const canvas=el('world') as HTMLCanvasElement
const scene=el('scene'),guide=el('guide'),hint=el('hint'),error=el('error')
const bar=el('bar').firstElementChild as HTMLElement
const pad=(n:number)=>String(n).padStart(2,'0')
const sound=new Sound(),gate=new Gate(),pacer=new FramePacer()
const display=new Presentation()
let nextAlarm=-1,alarm:number|undefined
let sequence:Sequence|undefined
let current:EventFrame|undefined
let entryStart=7,unavailable=false,inputSince=0
function eventState(event:EventFrame|undefined){
  current=event&&event.reduced!==calm.checked?{...event,reduced:calm.checked}:event
  const body=document.body.dataset
  const kind=event?.kind??''
  const contact=event&&event.age>=event.impact?kind:''
  if(body.scare!==kind)body.scare=kind
  if(body.contact!==contact)body.contact=contact
}
const skip=new CutSkip(),skipLabel=el('skip'),forget=el('forget') as HTMLButtonElement
const director=new Director((()=>{try{return window.localStorage}catch{return undefined}})())
let cue:Reaction|undefined, needsVoice=false, eraseUntil=0
function resetButton(){
  forget.hidden=phase!=='entry'||resume!==null||!director.hasMemory
  forget.textContent='Azzera memoria'
  eraseUntil=0
}
forget.onclick=()=>{
  if(active||paused||resume||phase!=='entry')return
  if(performance.now()>eraseUntil){
    eraseUntil=performance.now()+4000
    forget.textContent='Confermi?'
    return
  }
  director.exclusive(()=>{
    if(!director.reset())error.textContent='Memoria del browser non accessibile.'
    resetButton()
  },conflict)
}
const bounds=matchMedia('(orientation: portrait)')
const mobile=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>1||/Android|iPhone|iPad/i.test(navigator.userAgent)
const handsLabel={yes:'OK',no:'MEDIO',open:'APERTO',none:'?'}
const mark=(hand:'ok'|'no')=>'<svg class="sign" viewBox="0 0 135 170" aria-hidden="true"><use href="./mark.svg#'+hand+'"/></svg>'
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const lines=(s:string)=>'<p>'+escape(s)+'</p>'
const title=(s:string)=>'<h2>'+escape(s)+'</h2>'
const over=(s:string)=>'<small>'+escape(s)+'</small>'
let phase:WorldState['phase']='entry',world:World
let time=0,age=0,last=0,quality=mobile?.75:1,paused=false,stitches=0,lastCard=-1
const preset=el('preset') as HTMLSelectElement
let maxQuality=1
preset.onchange=()=>{
  const cinema=preset.value==='cinema'
  maxQuality=cinema?1:Number(preset.value)
  const automatic=preset.value==='1'&&world.supportsCinema&&!mobile
  world.film(cinema||automatic,true,automatic)
  quality=maxQuality
  display.reset()
  pacer.reset()
  last=frames=measured=stableWindows=0
}
let stableWindows=0,measured=0,frames=0,stage=0,active=false,hands:Hand[]=[],history:Verdict[]=[]
let data=ledger(history),ending:ReturnType<typeof epilogue>|null=null
let resume:WorldState['phase']|null=null, resumeAge=0
let lastDraw:WorldState|undefined,restoreId=0
let graphicsLost=false,rawAge=0,resumeRaw=0,recall=-1,finalTrack=16
const waiting:Record<Startup,string>={
  permission:'Consenti la videocamera nel browser',
  stream:'Webcam autorizzata · attendo il video',
  model:'Video attivo · carico il modello locale',
  frames:'Modello pronto · cerco le mani'
}
let startup:Startup|undefined
const tracker=new Tracker(frame,failed,step=>{
  startup=step
  if(step==='stream')void expandAfterPermission()
  if(!paused&&phase==='calibration')meter(0,waiting[step])
},diagnostic?.sample)
calm.checked=matchMedia('(prefers-reduced-motion: reduce)').matches
const levels=['master','music','effects'].map(id=>el(id) as HTMLInputElement)
function mix(){
  document.body.classList.toggle('reduced',calm.checked)
  const [master,score,foley]=levels.map(el=>el.valueAsNumber*.01)
  sound.mix(master,score,foley,calm.checked)
}
for(const input of [...levels,calm])input.oninput=mix
mix()
const expand=el('expand') as HTMLButtonElement
const supported=document.fullscreenEnabled&&!!document.documentElement.requestFullscreen
if(!supported)full.parentElement!.hidden=true
let wantsFull=false
// A permission sheet may close an existing fullscreen. Request it only
// once the browser has actually granted the video stream. When the original
// activation has expired, keep the page usable and offer an explicit tap.
async function expandAfterPermission(){
  if(!wantsFull||!active||!supported||document.fullscreenElement)return
  try{
    if(navigator.userActivation&&!navigator.userActivation.isActive){expand.hidden=false;return}
    await document.documentElement.requestFullscreen()
    expand.hidden=true
  }catch{expand.hidden=!active||!wantsFull}
}
expand.onclick=()=>void expandAfterPermission()
document.addEventListener('fullscreenchange',()=>{
  if(document.fullscreenElement)expand.hidden=true
  else if(active&&wantsFull&&phase==='calibration')expand.hidden=false
})

function meter(value:number,text:string){
  bar.style.transform='scaleX('+Math.min(1,Math.max(0,value))+')'
  if(hint.textContent!==text) hint.textContent=text
}
function action(yes:string,no:string,pair=false){
  const sign=(t:'ok'|'no')=>mark(t).repeat(pair?2:1)
  el('action').innerHTML='<span>'+sign('ok')+'<b>OK'+(pair?' ×2':'')+'</b> '+escape(yes)+'</span><span>'+sign('no')+'<b>MEDIO'+(pair?' ×2':'')+'</b> '+escape(no)+'</span>'
}
function heading(){
  const p=people[stage]
  const playing=phase==='play'||phase==='result'
  el('chapter').textContent=playing?pad(stage+1)+' / 15  ·  '+p.place:phase==='intro'?'SUTURA  /  '+pad(stitches):phase==='entry'?'NIGHTMARE EDITION':'OK OR FUCK YOU'
  el('counter').textContent=playing||phase==='ending'||phase==='replay'?pad(data.saves)+' SALVI  /  '+pad(data.deaths)+' MORTI':phase==='intro'?'15 PUNTI':phase==='entry'?'15 PUNTI':'VIDEO LOCALE'
  el('seams').innerHTML=people.map((_,i)=>'<i class="'+(data.torn.includes(i)?'torn':i<(phase==='intro'?stitches:history.length)?'tied':'')+'"></i>').join('')
}
function change(next:WorldState['phase'],restore=false){
  stopAlarm()
  display.release()
  inputSince=performance.now()
  if(next==='entry')entryStart=7
  if(next!=='calibration'&&next!=='menu')expand.hidden=true
  phase=next;age=restore?resumeAge:next==='entry'?entryStart:0
  rawAge=restore?resumeRaw:age
  if(next!=='scare'&&next!=='ending')eventState(undefined)
  if(next==='ending')eventState(sequence?.tail(age))
  if(next==='scare')eventState(sequence?.sample(age))
  if(next!=='ending')delete document.body.dataset.arrival
  if(next==='result'||next==='scare'||next==='play'||next==='replay')gate.reset(true)
  recall=-1
  resetButton()
  skip.reset()
  skipLabel.hidden=phase!=='intro'&&phase!=='ending'
  skipLabel.style.setProperty('--held','0')
  if(phase==='intro'&&!restore)stitches=0
  document.body.dataset.phase=phase
  document.body.classList.toggle('reduced',calm.checked)
  el('door').hidden=phase!=='entry'
  el('mixer').hidden=phase!=='entry'
  if(phase!=='entry')(el('mixer') as HTMLDetailsElement).open=false
  scene.hidden=phase==='entry'||phase==='scare'
  guide.hidden=!['calibration','menu','play','replay'].includes(phase)
  scene.innerHTML=''
  el('action').replaceChildren()
  meter(0,phase==='calibration'?'Avvio della videocamera…':'Riapri i palmi')
  if(phase==='replay'&&age<4)meter(0,'Attendi il ritorno del filo')
  if(phase==='calibration')el('handL').textContent=el('handR').textContent='—'
  heading()
  const p=people[stage]
  switch(phase){
    case 'calibration':
      startup=undefined
      gate.reset()
      scene.innerHTML=over('Calibrazione  /  2 mani')+title('Mostra i palmi')+lines('Dita aperte verso la webcam, una mano per lato. Appoggia il dispositivo in orizzontale su un supporto.')
      break
    case 'menu':
      scene.innerHTML=over('Le mani sono i comandi')+title('Entri nel tunnel?')+lines('Sì con pollice e indice a cerchio. No con il solo medio alzato. Mantieni il gesto, poi riapri la mano.')
      action('Entra','Esci')
      break
    case 'intro':
      if(!restore){
        sound.play(1)
        const {id,previousMask}=director.take
        sound.intro(id+1,14,people.flatMap((_,i)=>previousMask&(1<<i)?[i]:[]))
      }
      skipLabel.hidden=!director.take.seen
      document.body.dataset.reel=String(director.take.id)
      introCard()
      break
    case 'play':
      if(!restore)sound.encounter(stage,data.torn)
      scene.innerHTML=over(callback(history))+title(p.name+' '+p.surname)+'<small class="ruolo">'+escape(p.role)+'</small>'+lines(p.lead)+'<strong>'+escape(p.ask)+'</strong>'
      action('Sì','No',p.pair)
      break
    case 'result': {
      const dead=history[stage].dead
      scene.innerHTML=over((history[stage].answer==='yes'?'SÌ':'NO')+' / '+(dead?'Punto strappato':'Filo teso'))+title(p.name+(dead?' muore':' vive'))+lines(dead?p.dead:p.alive)
      break
    }
    case 'scare':
      if(current&&!restore)sound.event(current,data.torn)
      break
    case 'ending': {
      document.body.dataset.arrival=age<.76?'contact':'memory'
      ending=epilogue(history)
      finalTrack=16+['Pacifist','Neutral','Genocide'].indexOf(ending.win)
      lastCard=-1
      if(!restore){
        sound.play(finalTrack)
        // A slow frame can already have crossed the first sound. Bring the
        // caption to the booked master now, before another GPU submission.
        age=sound.cinematic(0,data.torn)
      }
      memory(age,display.lead)
      break
    }
    case 'replay':
      if(!restore)sound.entry(true)
      scene.innerHTML=over('Vittoria  /  '+ending!.win)+title('Ancora una corsa?')+lines('Ogni mano torna bianca. Ogni nome torna in fondo al tunnel.')
      action('Rigioca','Esci')
      break
  }
}
function leave(){
  sequence=undefined
  active=false;tracker.stop();hands=[];gate.reset();history=[];data=ledger(history)
  ending=null;resume=null;stage=0;stitches=0;sound.skipCut();sound.play(0);sound.entry(false)
  enter.disabled=false;enter.firstElementChild!.textContent='ENTRA'
  change('entry')
}
function failed(reason:string){
  if(!active)return
  if(!['entry','calibration','menu'].includes(phase)){
    resume=phase;resumeAge=age;resumeRaw=rawAge
  }
  if(resume)sound.pause(true)
  active=false;hands=[];tracker.stop(reason.startsWith('Webcam bloccata'));change('entry')
  enter.disabled=false;enter.firstElementChild!.textContent='RIPROVA'
  error.textContent=reason
}
function conflict(){
  leave()
  error.textContent='Partita aggiornata in un’altra scheda. Rientra per riprendere.'
}
function choose(v:Answer,side?:Hand['side']){
  if(phase==='menu'||phase==='replay'){
    if(v==='no')return leave()
    sequence=undefined;history=[];stage=0;data=ledger(history);ending=null
    if(phase==='replay'){sound.skipCut();sound.play(0)}
    director.begin()
    history=director.history.slice()
    stage=history.length
    data=ledger(history)
    if(stage){
      stitches=people.length
      gate.reset(true)
      change('play')
    }else change('intro')
    sound.effect('confirm',0)
  }else if(phase==='play'){
    const verdict=resolve(stage,v)
    if(!director.record(verdict,side))return conflict()
    history.push(verdict);data=ledger(history)
    cue=reactionFor(stage,verdict.dead,people[stage].pair,history,Number(BigInt(director.take.number)%4294967291n))
    sequence=new Sequence(plan(history,director.take.number,calm.checked))
    if(history.length===people.length&&!director.finish(history))return conflict()
    needsVoice=true
    change('result')
  }
}
function frame(found:Hand[],now:number){
  if(paused||!active||now<inputSince)return
  hands=found
  for(const [side,id] of [['left','handL'],['right','handR']] as const){
    const hand=hands.find(h=>h.side===side)
    const text=!hand?'—':hand.fist?'PUGNO':hand.gesture==='open'&&hand.face==='back'?'DORSO':
      hand.gesture==='open'&&hand.face==='palm'?'PALMO':handsLabel[hand.gesture]
    if(el(id).textContent!==text)el(id).textContent=text
  }
  if(phase==='calibration'){
    startup=undefined
    const r=gate.calibrate(hands,now)
    display.sample(now,performance.now(),!r.ready&&hands.length===2&&hands.every(h=>h.gesture==='open'))
    meter(r.progress,r.hint)
    if(r.ready){
      gate.reset(!!resume)
      if(resume){const next=resume;resume=null;change(next,true);sound.pause(false)}
      else change('menu')
    }
  }else if((phase==='intro'&&director.take.seen)||phase==='ending'){
    const amount=skip.feed(hands,now)
    skipLabel.style.setProperty('--held',String(amount))
    if(amount===1){
      sound.skipCut()
      gate.resetAfterSkip()
      if(phase==='intro'){stitches=15;change('play')}
      else change('replay')
    }
  }else if(phase==='replay'&&age<4){
    gate.reset(true)
  }else if(phase==='play'||phase==='menu'||phase==='replay'){
    const r=gate.update(hands,now,phase==='play'&&people[stage].pair)
    const intent=hands.some(h=>h.gesture==='yes'||h.gesture==='no')
    display.sample(now,performance.now(),!r.choice&&(intent||r.progress>0))
    meter(r.progress,r.hint)
    if(r.choice){
      const choice=r.choice,at=phase,atSlot=stage
      const voters=hands.filter(h=>h.gesture===choice)
      const side=voters.length===1?voters[0].side:undefined
      director.exclusive(()=>{
        if(active&&!paused&&at===phase&&atSlot===stage&&now>=inputSince)choose(choice,side)
      },conflict)
    }
  }
}
function sync(){
  if(unavailable)return
  const vertical=mobile&&bounds.matches
  el('rotate').hidden=!vertical
  el('graphics').hidden=!graphicsLost
  const stop=vertical||document.hidden||graphicsLost
  if(stop!==paused){
    paused=stop;hands=[];last=frames=measured=stableWindows=0
    pacer.reset()
    display.reset()
    stopAlarm()
    inputSince=performance.now()
    skip.reset()
    skipLabel.style.setProperty('--held','0')
    el('handL').textContent=el('handR').textContent='—'
    gate.reset(phase!=='calibration')
    tracker.pause(paused);sound.pause(paused||resume!==null)
    meter(0,phase==='calibration'&&startup?waiting[startup]:'Riapri i palmi')
  }
  if(!graphicsLost)world?.resize()
}
const echoes=[
  ['La morte lo fa sorridere','Usa entrambe le mani'],
  ['Ti ha contato le dita','Da allora non batte ciglio'],
  ['Ti aspettava a bocca aperta','Adesso tocca a te'],
  ['La porta non si è mai chiusa','Qualcuno è rimasto qui'],
  ['Ogni segno ha un nome','Prova a coprirlo'],
  ['Nessuno si muove','Quasi nessuno'],
  ['Un lato vuole ridere','L’altro trattiene il fiato'],
  ['Manca qualcosa fra i denti','Non avvicinare le dita'],
  ['Li senti ancora?','Adesso conoscono il tuo nome'],
  ['Puoi tenere le mani ferme','Fa tutto lui'],
  ['Ha visto il tuo pollice','Ora guarda te'],
  ['Respira quando respiri tu','Prova a fermarti'],
  ['','Manca un solo punto'],
  ['Un giro per ciascuno','Il prossimo è tuo'],
  ['Manca un punto','È lui a porgere il labbro']
] as const
function introCard(){
  const [chapter,line]=reels[director.take.id]
  const {id,echo,number,lastWin,previousMask}=director.take
  const returning=number!=='1'
  const fates=people.filter((_,i)=>previousMask&(1<<i))
  const prior=lastWin==='Pacifist'?'Sono usciti tutti':lastWin==='Genocide'?'Non è uscito nessuno':
    fates.length===1?'Manca una persona':'Mancano '+fates.length+' persone'
  const memory=echo||((id===3||id===4||id===8||id===13)&&lastWin?prior:chapter)
  const [middle,end]=echoes[id]
  scene.innerHTML=stitches>=10?over(returning?chapter:'Quando vedi due sagome')+title(end)
    :stitches>=5?middle?over(returning?memory:'Una vita per punto')+title(middle):''
    :over('Corsa '+number.padStart(2,'0')+' / '+chapter)+title(line)
}
const offered=needle.seconds.map((t,i)=>i===14?13.75:t*.94)
function runIntro(){
  const times=director.take.id===14?offered:needle.seconds
  while(stitches<15&&age>=times[stitches]){
    sound.effect('stitch',stitches++)
    heading()
    if(stitches===5||stitches===10)introCard()
  }
  if(age>=14){director.watched();gate.reset(true);change('play');return 0}
  const i=stitches
  const start=times[i-1]??0,end=times[i]??14
  const a=i?i-.30:0,b=i===15?15:i+.70
  return (a+(b-a)*Math.min(1,(age-start)/(end-start)))/15
}
function stopAlarm(){
  if(alarm!==undefined)clearTimeout(alarm)
  alarm=undefined
  nextAlarm=-1
}
// A delayed rAF need not strand the caption until the next GPU submission.
// Recheck the audio clock at wake-up. Timers never advance game state or sound.
function armMemory(index:number){
  if(index===nextAlarm)return
  stopAlarm()
  if(index>=15||paused||phase!=='ending')return
  const t=sound.recallPosition()
  if(t===undefined)return
  nextAlarm=index
  const due=recallTime(finalTrack,index)
  alarm=window.setTimeout(()=>{
    alarm=undefined
    nextAlarm=-1
    if(paused||phase!=='ending')return
    const stamp=sound.recallPosition()
    if(stamp!==undefined)memory(stamp,display.lead)
  },Math.max(4,(due-t-display.lead)*1000))
}
function memory(at:number,lead:number){
  if(!ending)return
  const {card,from,to,next}=recallFrame(finalTrack,at,lead,lastCard,recall)
  if(card!==lastCard){
    lastCard=card
    recall=-1
    const rows=ending.memories.slice(from,to)
    scene.innerHTML=over('Vittoria · '+ending.win+' / '+(card+1)+' di 4')+title(ending.book[0])+lines(ending.book[card+1])+
      '<ol>'+rows.map(v=>'<li class="'+(v.dead?'lost':'')+'"><b>'+v.word+' · '+escape(v.name)+'</b> '+escape(v.memory)+'</li>').join('')+'</ol>'
  }
  if(next!==recall){
    recall=next
    scene.querySelector('li[aria-current]')?.removeAttribute('aria-current')
    if(next>=0)scene.querySelectorAll('li')[next-from].setAttribute('aria-current','step')
  }
  armMemory(Math.max(from,next+1))
}
function advance(){
  const next=sequence?.advance()
  if(!next)throw Error('Transizione fuori sequenza')
  if(next.phase==='play')stage++
  change(next.phase)
}
let nextDraw=0
// On a congested renderer race a single scheduled frame against the
// compositor. The usual tick still samples Web Audio and owns the cut.
function wakeImpact(){
  if(paused||resume||unavailable||phase!=='scare'||!sequence?.event?.final)return
  cancelAnimationFrame(nextDraw)
  pacer.reset()
  tick(Math.max(last,performance.now()))
}
function tick(now:number){
  if(unavailable)return
  nextDraw=requestAnimationFrame(tick)
  if(paused||!pacer.admit(now,quality<=.51))return
  const raw=last?(now-last)*.001:0
  last=now
  const dt=Math.min(.20,raw)
  const delta=dt
  rawAge+=delta
  if(!resume)time+=delta
  // Ignore menu idle time, tab suspension and a single compilation hitch.
  const assessing=phase!=='entry'&&phase!=='calibration'&&phase!=='menu'
  if(assessing&&raw<.24)measured+=raw
  if(phase==='result'&&needsVoice&&cue){
    needsVoice=false
    rawAge=0
    sound.react(cue)
  }
  age=phase==='intro'||phase==='ending'?sound.cinematic(rawAge,data.torn)
    :phase==='result'?sound.resultTime(rawAge)
    :phase==='scare'&&sequence?.event?sound.eventTime(sequence.event.kind,rawAge):rawAge
  if(eraseUntil&&performance.now()>eraseUntil)resetButton()
  if(measured>2&&phase!=='scare'&&!(phase==='ending'&&age<1.6)){
    const fps=frames/measured
    const cinema=preset.value==='cinema'
    // Do not resize a pair of HDR buffers every two seconds at refresh rate.
    // Downshift under sustained load; require headroom before probing upwards.
    if(fps<(cinema?51:45)&&quality>.5){
      quality=Math.max(.5,quality-(fps<31?.25:.125))
      stableWindows=0
    }else if(quality<maxQuality && fps>=(quality===.5?29:58)){
      if(++stableWindows>=6){quality=Math.min(maxQuality,quality+.125);stableWindows=0}
    }else stableWindows=0
    measured=0;frames=0
  }
  let progress=0,contact=false
  if(phase==='intro') progress=runIntro()
  else if(phase==='result'){
    if(age>=sequence!.now.duration)advance()
    else progress=age/sequence!.now.duration
  }else if(phase==='scare'){
    // The sample is scheduled on the audio clock. Present the nearest
    // display frame, compensating half a refresh plus CPU submission time.
    // Never extrapolate across an interrupted frame, pause or re-entry.
    const lead=dt>.005&&dt<.05?Math.min(.019,.5*dt+.0025):0
    const event=sequence!.sample(age+lead)!
    eventState(event)
    sound.event(current!,data.torn)
    if(event.age>=event.duration){
      contact=event.final
      advance()
    }else {
      progress=event.age/event.duration
      if(event.final&&display.yieldToImpact(performance.now(),event.impact-age,wakeImpact))return
    }
  }else if(phase==='ending'){
    if(age>=24)advance()
    else {
      progress=age/24
      eventState(sequence?.tail(age))
      if(age>=.76&&document.body.dataset.arrival!=='memory')document.body.dataset.arrival='memory'
      memory(age,display.lead)
    }
  }else if(phase==='calibration'&&startup==='permission'&&age>8)meter(0,'Verifica i permessi di sistema e browser')
  const start=performance.now()
  if(active&&!resume&&(phase==='calibration'||phase==='menu'||phase==='play'||phase==='replay')&&
    display.yieldToCamera(start))return
  // Protect scheduled caption changes from a blocking draw. A silent
  // ending has no audio alarm, and the final impact always has priority.
  if(!resume&&phase==='ending'&&!contact&&nextAlarm>=0){
    const t=sound.recallPosition()
    if(t!==undefined&&display.yieldToCaption(start,nextAlarm,recallTime(finalTrack,nextAlarm)-t-display.lead))return
  }
  const lvl=sound.levels()
  const accent=music.markers.some(b=>Math.abs(lvl.beat%64-b)<.12)
  const reaction=phase==='result'&&cue?reactionPose(cue,age,calm.checked):undefined
  lastDraw={...data,...lvl,kick:Math.min(1,lvl.kick*(accent?1.12:1)),stage,phase,progress,recall,hands,time,dt:resume?0:delta,quality,reduced:calm.checked,
    reaction,event:current,shotAge:age,introId:director.take.id,lastSide:director.take.lastSide,variation:director.take.variation,lastWin:director.take.lastWin,previousSize:director.take.previousSize,previousMask:director.take.previousMask}
  const drawn=world.render(lastDraw)
  if(drawn)display.measure(start,performance.now())
  else display.reset()
  diagnostic?.draw(world,start,drawn,hands.length>0&&['calibration','menu','play'].includes(phase))
  // A blocking draw may have crossed a name while its timer was queued.
  // Check again before the browser paints the HTML alongside this frame.
  if(phase==='ending'&&nextAlarm>=0){
    const t=sound.recallPosition()
    if(t!==undefined&&t+display.lead>=recallTime(finalTrack,nextAlarm))memory(t,display.lead)
  }
  if(assessing&&raw<.24)frames++
  if(!resume){
    world.motion.seed=(Number(BigInt(director.take.number)%4294967296n)+1)*16777619
    sound.rail(world.motion)
  }
}
enter.onclick=()=>{
  if(active||paused)return
  active=true;error.textContent='';enter.disabled=true
  if(!resume)sound.skipCut()
  void sound.unlock().catch(()=>{})
  wantsFull=full.checked||!!document.fullscreenElement
  change('calibration')
  void tracker.start()
}
document.addEventListener('visibilitychange',sync)
window.addEventListener('resize',sync)
bounds.addEventListener('change',sync)
window.addEventListener('pagehide',event=>{
  if(active)failed('Videocamera spenta. Rientra per riprendere.')
  else if(!event.persisted)tracker.stop()
  sound.pause(true)
})
window.addEventListener('pageshow',()=>{sync();if(!paused&&!resume)sound.pause(false)})
canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault()
  restoreId++
  graphicsLost=true
  sync()
})
canvas.addEventListener('webglcontextrestored',()=>{
  // Three has to recreate shaders and buffers. Keep sound, input and
  // simulation frozen until the GPU has actually drawn the interrupted pose.
  const ticket=restoreId
  requestAnimationFrame(()=>{
    const gl=canvas.getContext('webgl2')
    if(!gl||gl.isContextLost()||ticket!==restoreId||unavailable)return
    quality=.5
    world.resize()
    if(lastDraw)world.render({...lastDraw,hands:[],quality,dt:0})
    const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
    gl.flush()
    const done=()=>{
      if(gl.isContextLost()||ticket!==restoreId||unavailable)return
      if(fence&&gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED){
        requestAnimationFrame(done)
        return
      }
      if(fence)gl.deleteSync(fence)
      graphicsLost=false
      sync()
    }
    requestAnimationFrame(done)
  })
})
const paint=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
async function withDeadline<T>(job:Promise<T>,limit:number):Promise<T>{
  let timer:number|undefined
  try{
    return await Promise.race([job,new Promise<never>((_,reject)=>{
      timer=window.setTimeout(()=>reject(new Error('Preparazione interrotta. Verifica la connessione e riprova.')),limit)
    })])
  }finally{clearTimeout(timer)}
}
async function boot(){
  heading()
  resetButton()
  try{
    complete('engine')
    await paint()
    await paint()
    const fonts=Promise.all([document.fonts.load('36px Anton'),document.fonts.load('16px "IBM Plex Mono"')])
      .then(sets=>{
        if(sets.some(set=>!set.length))throw Error('Caratteri mancanti')
        return document.fonts.ready
      }).then(()=>complete('type'))
    let loaded=0
    world=new World(canvas,()=>complete('world',++loaded/5))
    const automatic=world.supportsCinema&&!mobile
    world.film(automatic,true,automatic)
    sync()
    const shaders=world.ready.then(async()=>{
      await paint()
      await withDeadline(world.preparePrograms(v=>complete('draw',v*.6)),60000)
    })
    await Promise.all([withDeadline(fonts,60000),shaders,tracker.prepare(v=>complete('vision',v)).then(()=>complete('vision')),
      preloadAudio((n,total)=>complete('audio',n/total)).then(()=>sound.prepare(v=>complete('decode',v))).then(()=>complete('decode'))])
    // No camera permission or unpainted menu between the final asset
    // and the warm-up. Prepare the real programs, including submerged actors.
    await paint()
    const first:WorldState={...data,...sound.levels(),stage,phase:'entry',progress:0,hands:[],time:0,dt:0,quality,reduced:true,shotAge:7}
    await withDeadline(world.render(first,true),30000)
    lastDraw=first
    complete('draw')
    await withDeadline(world.finishFrame(),30000)
    if(!paused)void sound.unlock().catch(()=>{})
    enter.firstElementChild!.textContent='ENTRA'
    enter.disabled=false
    complete('ready')
    finishAdmission()
    diagnostic?.loaded()
    rawAge=age=entryStart
    if(!paused)sound.entry(false)
    requestAnimationFrame(tick)
  }catch(e){
    console.error(e)
    unavailable=true
    active=false
    tracker.stop()
    sound.dispose()
    world?.dispose()
    enter.disabled=true
    interrupted(e instanceof Error&&/^(Audio non disponibile|Lettura delle mani|Preparazione interrotta)/.test(e.message)?e.message:
      'Controlla la connessione e il supporto WebGL 2, poi riprova.')
  }
}
void boot()
