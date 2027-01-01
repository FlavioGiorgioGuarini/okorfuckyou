// Local only. Use after the 28 shots from face-portraits.mjs board.
import {chromium} from 'playwright'
import {readFile,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const dir=resolve('test-results/130/volto')
const {rows,browser:version}=JSON.parse(await readFile(dir+'/board.json'))
const people=JSON.parse(await readFile('src/people.json'))
const pairs=people.map(({name,place},i)=>`<section><h2><i>${String(i+1).padStart(2,'0')}</i> ${name} <span>${place}</span></h2>
${rows.filter(r=>r.opts.index===i).map(({name,opts})=>`<a href="${name}.jpg"><img src="${name}.jpg" alt=""><b>${opts.dead?'Muore':'Vive'}</b><small>${Math.round(opts.t*1000)} ms</small></a>`).join('')}</section>`).join('')
const html=`<!doctype html><html lang="it"><meta charset="utf-8"><title>28 interpretazioni · OK OR FUCK YOU</title>
<meta name=viewport content="width=device-width, initial-scale=1">
<style>
body{background:#0b0b0b;color:#eee;font:18px/1.3 monospace;margin:2.4vw}a{color:inherit;text-decoration:none}
header{margin-bottom:20px;letter-spacing:1.6px}header a{float:right;border-bottom:1px solid}
h1,h2{font-family:Helvetica,Arial,sans-serif;letter-spacing:-.02em}h1{font-size:52px;margin:.2em 0;letter-spacing:-.04em}
main,section{display:grid;grid-template-columns:1fr 1fr;gap:12px 40px}section{gap:10px 6px}
h2{grid-column:span 2;margin-bottom:0;font-size:30px;border-top:1px solid #444;padding-top:14px}
h2 span,small{float:right;font:16px/1.9 monospace}small{line-height:1.45}h2 i{font:normal 20px monospace;margin-right:8px}
h2 span,small,i,p{color:#aaa}img{display:block;width:100%;margin-bottom:9px}p,b{font-size:16px}
@media(max-width:850px){main{grid-template-columns:auto}body{font-size:13px}h1{font-size:32px}h2{font-size:22px}header a{float:none;display:block;margin-bottom:10px}h2 span,p,b,small{font-size:13px}}
</style>
<header><a href="Interpretazioni.mp4">Guarda le coppie in movimento · 49 s ↗</a>OK OR FUCK YOU &nbsp;/&nbsp; IL TERZO COLPO</header>
<h1>28 interpretazioni</h1>
<p>Stessa storia prima di ogni bivio. Camera di prova centrata sul volto. Tempi dal verdetto in millisecondi.</p>
<main>${pairs}</main><p>WebGL 2 · Chrome ${version} · Luce e filtro del gioco · 640 × 640 px per ritratto</p></html>`
await writeFile(dir+'/Tavola.html',html)
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1440,height:940}})
  await page.goto(pathToFileURL(dir+'/Tavola.html').href)
  if(!await page.evaluate(()=>document.images.length===28&&[...document.images].every(i=>i.complete&&i.naturalWidth===640)))throw Error('Tavola incompleta')
  await page.screenshot({path:dir+'/Tavola.jpg',fullPage:true,quality:93})
}finally{await browser.close()}
