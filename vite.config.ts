import {defineConfig} from 'vite'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {readdirSync,readFileSync} from 'node:fs'

// Deterministic on both build hosts. Existing sessions keep their own
// content keys. Only files actually requested at run time enter storage.
const digests=Object.fromEntries(readdirSync('public',{recursive:true,encoding:'utf8'})
  .map(name=>name.replaceAll('\\','/')).filter(name=>/^(art|sound|vision)\/.*\.(glb|webp|png|flac|task|wasm|js)$/.test(name))
  .sort().map(path=>[path,createHash('sha256').update(readFileSync('public/'+path)).digest('hex')]))

export default defineConfig({
  // Keep isolated model inspectors independent of the dev HTML entry point.
  define:{'import.meta.env.WARD_DIGESTS':JSON.stringify(digests)},
  base: '/okorfuckyou/',
  // Build the instrument as a second entry in the same graph so both
  // contexts use one immutable copy of Three.js. Dev uses Vite's worker URL.
  plugins:[{
    name:'shared-instrument',
    apply:'build',enforce:'pre',
    resolveId(id){
      if(id==='./vial.worker.ts?worker&url')return '\0instrument-url'
    },
    load(id){
      if(id!=='\0instrument-url')return
      const ref=this.emitFile({type:'chunk',id:resolve('src/vial.worker.ts'),name:'vial.worker'})
      return 'export default import.meta.ROLLUP_FILE_URL_'+ref
    }
  }],
  worker: {format: 'es'},
  build: {target:'es2022',assetsInlineLimit: 0},
  server: {fs:{deny:['**/.env*','**/.git/**','**/*.local.*','**/test-results/**']}}
})
