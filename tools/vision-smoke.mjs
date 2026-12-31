// node tools/vision-smoke.mjs <fixture-directory> [webkit]
// Local tests only. No private camera. This harness is never bundled by index.html.
import { build } from 'vite'
import { chromium, webkit } from 'playwright'
import { createServer } from 'node:http'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, extname } from 'node:path'
import assert from 'node:assert/strict'

import { photos } from './vision-fixtures.mjs'
const images = await photos(process.argv[2])
const out = await mkdtemp(join(tmpdir(), 'ok-vision-'))
let browser
const base = '/okorfuckyou/'
const server = createServer(async (req,res) => {
  const name = req.url.slice(base.length)
  if (!req.url.startsWith(base) || !/^[\w.\-/]*$/.test(name) || name.includes('..')) return res.writeHead(404).end()
  try {
    if (!name) return res.writeHead(200, {'Content-Type':'text/html'}).end('<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><script type="module" src="test.js"></script>')
    const file = await readFile(join(name.startsWith('vision/v1/') ? 'public' : out,name))
    res.writeHead(200, {'Content-Type':({'.js':'text/javascript','.wasm':'application/wasm'})[extname(name)] || 'application/octet-stream'}).end(file)
  } catch { res.writeHead(404).end() }
})

try {
  await build({
    logLevel: 'error',
    build: {outDir: out, copyPublicDir:false, rollupOptions: {
      input:'tools/vision-entry.js', output:{entryFileNames:'test.js'}
    }}
  })
  await new Promise(resolve => server.listen(0,'127.0.0.1', resolve))
  const origin = 'http://127.0.0.1:' + server.address().port
  const isWebKit = process.argv[3] === 'webkit'
  browser = isWebKit ? await webkit.launch(process.env.VISION_WEBKIT ? {executablePath:process.env.VISION_WEBKIT} : {})
    : await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader']})
  const page = await browser.newPage()
  const external = []
  page.on('console',m=>{ if(m.type()==='error') console.error(m.text().slice(0,200)) })
  page.on('pageerror',err=>console.error(err.message))
  page.context().on('request',req=>{
    if (!req.url().startsWith(origin + base) || req.method() !== 'GET') external.push(req.method()+' '+req.url().slice(0,80))
  })
  await page.goto(origin+base)
  await page.waitForFunction(()=>window.visionTest)
  const results = await page.evaluate(async images=>window.visionTest(images),images)
  console.log(JSON.stringify({version:browser.version(),results,external}))
  assert.deepEqual(external,[])
  // The unmodified two-hand fixture contains one upright hand and one inverted hand.
  assert.ok(results.two.counts['open,none'])
  for (const name of ['victory','pointing_up','thumb','conflict']) assert.ok(!results[name].confirmed)
  assert.equal(results.yes2.confirmed,'yes')
  assert.equal(results.no1.confirmed,'no')
  assert.ok(results.conflict.counts['no,yes'])
  assert.equal(results.calibration.confirmed,true)
  assert.equal(results.okPair.confirmed,'yes')
  assert.equal(results.noPair.confirmed,'no')
} finally {
  await browser?.close()
  server.close()
  await rm(out,{recursive:true})
}
