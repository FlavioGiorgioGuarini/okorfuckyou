import {defineConfig} from 'vite'
export default defineConfig({
  base: '/okorfuckyou/',
  worker: {format: 'es'},
  build: {target:'es2022',assetsInlineLimit: 0},
  server: {fs:{deny:['**/.env*','**/.git/**','**/*.local.*','**/test-results/**']}}
})
