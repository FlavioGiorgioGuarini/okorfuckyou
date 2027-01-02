import {defineConfig} from 'vite'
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
  worker: {format: 'es'},
  build: {target:'es2022',assetsInlineLimit: 0},
  server: {fs:{deny:['**/.env*','**/.git/**','**/*.local.*','**/test-results/**']}}
})
