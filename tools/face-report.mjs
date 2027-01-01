/** Local visual index. Run after face-board.mjs and all face-portraits modes. */
import {readFile,writeFile,stat} from 'node:fs/promises'
import {resolve} from 'node:path'
import {Script} from 'node:vm'
import assert from 'node:assert/strict'
const dir=resolve('test-results/130/volto')
const load=async file=>JSON.parse(await readFile(dir+'/'+file+'.json','utf8'))
const [angles,uv,glass,board,movie]=await Promise.all(['angles','uv','alma','board','movie'].map(load))
const check=async path=>assert.ok((await stat(dir+'/'+path)).size>500,path)
for(const [book,n,ext] of [[angles,84,'.jpg'],[uv,12,'.png'],[glass,24,'.jpg'],[board,28,'.jpg'],[movie,0,'']]){
  assert.deepEqual(book.errors,[])
  assert.equal(book.rows.length,n)
  for(const entry of book.rows)await check(entry.name+ext)
}
for(const path of ['Tavola.jpg','Tavola.html','Interpretazioni.mp4'])await check(path)
const number=(n,d=1)=>n.toLocaleString('it-IT',{maximumFractionDigits:d,minimumFractionDigits:d})
const metrics=uv.tracker.map(({uv,bytes,ready,first})=>
  `<tr><th>${number(uv,0)}</th><td>${number(bytes,0)}</td><td>${number(uv*uv*16/(3*1048576),2)}</td><td>${number(ready)}</td><td>${number(first)}</td></tr>`).join('')
const shots=glass.rows.map(({name,opts})=>[name,number(Math.round(1000*opts.t)/1000,2)])
const labels={bite:'03 · Morso',eye:'06 · Occhio',fall:'09 · Caduta',plate:'12 · Piastra',palms:'Pacifist',double:'Neutral',reverse:'Genocide'}
const events=Object.keys(labels).map(key=>`<option value="${key}">${labels[key]}</option>`).join('')
const source=`
const id=x=>document.getElementById(x)
const shots=${JSON.stringify(shots)}
const angleNames=${JSON.stringify(angles.rows.map(item=>item.name))}
function update(){
  const raw=id('stage').value
  const p=id('pose').value
  const url=width=>raw+'-'+width+'-'+p+'.png'
  const choices=['left','right']
  choices.forEach(side=>{
    const f=url(id(side).value)
    id(side+'img').src=f
    id(side+'img').alt='Derma '+id(side).value
    id(side+'file').href=f
  })
  id('pair').style.setProperty('--pos',id('split').value+'%')
  const event=id('take').value,level=id('level').value
  const images=angleNames.filter(name=>name.startsWith(event+'_'+level+'_'))
  images.forEach((f,i)=>{
    const a=id('side'+i)
    a.href=f+'.jpg'
    a.firstChild.src=a.href
  })
  const at=Number(id('at').value)
  const [file,time]=shots[at]
  id('glass').src=file+'.jpg'
  id('glassfile').href=file+'.jpg'
  id('glasslabel').textContent=(at===2?'Contatto':time+' s')+'  ·  '+(at+1)+' / '+shots.length
}
document.querySelectorAll('select,#at').forEach(el=>el.addEventListener('input',update))
id('split').addEventListener('input',()=>id('pair').style.setProperty('--pos',id('split').value+'%'))
update()
`
new Script(source)
const images=['Sinistra · −36°','Destra · 39°','Dall’alto · 29°','Dal basso · −31°'].map((alt,i)=>
  `<a id="side${i}"><img width="420" height="420" alt="${alt}">${alt}</a>`).join('')
const sizes=initial=>[512,1024,2048].map(n=>`<option${n===initial?' selected':''}>${n}</option>`).join('')
const html=`<!doctype html>
<html lang="it"><meta charset="utf-8"><title>Volto e vetro · Il terzo colpo</title>
<meta name=viewport content="width=device-width, initial-scale=1">
<style>
*{box-sizing:border-box}body{max-width:1180px;margin:auto;padding:3.5vw;background:#0a0a0a;color:#eee;font:18px/1.53 system-ui,sans-serif}
header,small,label,nav,th,td,#angles{font:15px/1.45 ui-monospace,monospace}
nav,.row{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
a{color:inherit;text-underline-offset:.32em;cursor:pointer}a:hover{color:white}
header{letter-spacing:.085em}h1,h2{line-height:.98;font-weight:720;letter-spacing:-.05em}
h1{font-size:clamp(44px,6.6vw,88px);margin:.42em 0}h2{font-size:clamp(32px,4vw,47px);margin:.55em 0}
p,small,nav{color:#bababa;max-width:78ch}p{margin:1em 0}small{display:block}
section{padding:42px 0 58px;border-bottom:1px solid #444}section+section{padding-top:52px}
video,img{width:100%;height:auto;display:block}video{margin:24px auto 0;max-width:1040px}
select{font:inherit;background:#161616;border-radius:4px;padding:.52em;color:#eee;border:1px solid #888}
input[type=range]{width:100%;accent-color:white;cursor:ew-resize}
#pair{max-width:900px;position:relative;margin:20px auto;background:#131313;aspect-ratio:1}
#pair img{position:absolute;inset:0}#leftimg{clip-path:inset(0 calc(100% - var(--pos)) 0 0)}
#pair::after{content:'';position:absolute;top:0;bottom:0;left:var(--pos);background:#eee;width:1px}
#pair input{position:absolute;top:0;bottom:0;width:100%;height:100%;margin:0;opacity:.001}
#pair:focus-within{outline:2px solid white;outline-offset:3px}
#angles{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:22px}
#angles img{margin-bottom:10px}#glassfile{display:block;margin:20px 0}
table{width:100%;border-collapse:collapse;white-space:nowrap}table th,table td{text-align:right;padding:.55em;border-bottom:1px solid #353535}
table th:first-child{text-align:left}.scroll{overflow-x:auto;margin:22px 0}output{font-variant-numeric:tabular-nums}
@media (max-width:720px){body{font-size:16px}#angles{grid-template-columns:1fr 1fr;gap:15px}header,th,td,label,nav,small{font-size:13px}}
</style>
<header>OK OR FUCK YOU &nbsp;/&nbsp; NIGHTMARE EDITION &nbsp;/&nbsp; 1.2.0</header>
<h1>Volto e vetro</h1>
<nav><a href="#azioni">28 reazioni</a><a href="#vetro">Pacifist</a><a href="#cute">Superficie</a><a href="#angoli">84 angoli</a></nav>
<section id="azioni">
<h2>Lo stesso bivio, due esiti</h2>
<p>Ogni coppia parte dalla stessa storia. A sinistra la vita salvata, a destra il decesso. Ripresa di controllo del motore 3D con camera centrata e luce del gioco.</p>
<div class="row"><a href="Tavola.html">Apri la tavola</a><a href="Tavola.jpg">Immagine intera</a><a href="Interpretazioni.mp4">Video muto · 49 s</a></div>
<video controls playsinline preload="none" src="Interpretazioni.mp4"></video>
</section>
<section id="vetro"><small>01 &nbsp;/&nbsp; LA SUTURA</small><h2>Due mani dall’altra parte</h2>
<p>Muovi il cursore per esaminare la corsa al vetro, il meccanismo di Lea, la presa ai polsi e il passaggio dei superstiti. Seleziona un fotogramma per aprirlo alla dimensione originale.</p>
<label for="at">Tempo dall’urto &nbsp; <output id="glasslabel"></output></label>
<input id="at" type="range" min="0" max="${shots.length-1}" value="2" step="1">
<a id="glassfile"><img id="glass" alt="Alma alla barriera"></a>
<small>24 fotogrammi scelti nel mondo di gioco, senza interfaccia. Il cursore procede per inquadrature.</small>
</section>
<section id="cute"><small>02 &nbsp;/&nbsp; DERMA</small><h2>La superficie da vicino</h2>
<p>Trascina il divisore sul sopracciglio, sulle rughe della fronte e sulla linea delle suture. Usa le frecce della tastiera per spostarlo di un punto per volta.</p>
<div class="row">
<label>Posa <select id="pose"><option value="0">Lea · salva</option><option value="7">Mina · morta</option></select></label>
<label>Immagine <select id="stage"><option value="raw">Grezza</option><option value="derma">Filtro del gioco</option></select></label>
<label><a id="leftfile">Sinistra</a> <select id="left">${sizes(1024)}</select></label>
<label><a id="rightfile">Destra</a> <select id="right">${sizes(2048)}</select></label>
</div>
<div id="pair"><img id="rightimg" alt=""><img id="leftimg" alt="">
<input type="range" id="split" min="0" max="100" step="1" value="50" aria-label="Posizione del divisore"></div>
<div class="scroll"><table><thead><tr><th>Lato</th><th>Byte PNG</th><th>MiB con mipmap</th><th>Mondo pronto (ms)</th><th>Primo disegno (ms)</th></tr></thead>
<tbody>${metrics}</tbody></table></div>
<small>Una lettura locale per risoluzione, in ordine crescente. Memoria stimata per texture. Le cache e la compilazione influenzano i tempi. Il gioco usa 512 o 1.024 pixel per lato. Il campione da 2.048 è destinato solo a questo controllo.</small>
</section>
<section id="angoli"><small>03 &nbsp;/&nbsp; CONTATTI</small><h2>Il volto al limite della catena</h2>
<p>Viste laterali con filtro e viste verticali senza filtro. La camera di prova isola la testa e i suoi vincoli dal corridoio. Apri le immagini per leggere i dettagli.</p>
<div class="row"><label>Contatto <select id="take">${events}</select></label>
<label>Geometria <select id="level"><option value="0">Massima</option><option value="1">Intermedia</option><option value="2">Leggera</option></select></label></div>
<div id="angles">${images}</div>
</section>
<p><small>Chrome ${board.browser} su macOS · WebGL 2 · Pose e tempi riprodotti in locale, senza video della webcam. Per controllare le impostazioni di ciascun fotogramma consulta i dati di <a href="board.json">pose</a>, <a href="angles.json">angoli</a>, <a href="alma.json">vetro</a> e <a href="uv.json">texture</a>.</small></p>
<script>${source}</script></html>`
await writeFile(dir+'/Confronto.html',html)
console.log('Confronto locale verificato',angles.rows.length+uv.rows.length+glass.rows.length+board.rows.length,'immagini')
