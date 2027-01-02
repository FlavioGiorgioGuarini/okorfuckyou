#!/bin/zsh
set -eu
cd -- "${0:A:h}"
for nodeHome in "$HOME"/.nvm/versions/node/v24.*(N); do
  if [[ -x "$nodeHome/bin/node" ]]; then
    export PATH="$nodeHome/bin:$PATH"
    break
  fi
done
if [[ ! -x node_modules/.bin/vite ]] || ! command -v node >/dev/null; then
  print "Servono Node e le dipendenze del progetto."
  exit 1
fi
if [[ ! -f dist/index.html ]]; then
  node node_modules/vite/bin/vite.js build
fi
print "Diagnostica privata. Premi ENTRA nel browser per accendere la webcam."
print "Chiudi la scheda per spegnere la webcam. Con Ctrl+C chiudi il server locale."
exec node --input-type=module -e '
import {preview} from "vite"
import {execFileSync} from "node:child_process"
import {existsSync} from "node:fs"
const app=await preview({preview:{host:"127.0.0.1",port:4186,strictPort:false,open:false}})
const address=app.resolvedUrls.local[0]+"?diagnosi"
console.log(address)
const chrome=existsSync("/Applications/Google Chrome.app")
execFileSync("/usr/bin/open",chrome?["-a","Google Chrome",address]:[address])
'
