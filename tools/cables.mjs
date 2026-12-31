// Compila la stampa del gioco con il runtime CGL di cables standalone.
// Argomento: cartella privata contenente i due runtime dell'app.
import {chromium} from 'playwright'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
const browser=await chromium.launch({channel:'chrome',headless:true})
try {
 const page=await browser.newPage()
 page.on('pageerror',err=>console.error(err.message))
 page.on('console',msg=>{if(msg.type()==='error')console.error(msg.text().slice(-300))})
 await page.setContent('<canvas id="glcanvas" width="128" height="128"></canvas>')
 for(const file of ['cables.js','cgl.js']) await page.addScriptTag({path:path.resolve(process.argv[2],file)})
 const proof=await page.evaluate(glsl=>{
   const patch=new CABLES.Patch({glCanvasId:'glcanvas',doRequestAnimation:false})
   const cgl=patch.cgl||new CGL.Context(patch,{glCanvasId:'glcanvas'})
   const shader=new CGL.Shader(cgl,'Sutura')
   const frag='uniform vec2 resolution;\n'+glsl+'\nvoid main(){ vec2 p=gl_FragCoord.xy/resolution; gl_FragColor=vec4(printFrame(vec3(p.x,p.y*.4,p.y*.4),p,1.0),1.0); }'
   shader.setSource(CGL.Shader.getDefaultVertexShader(),frag)
   shader.compile()
   if(!shader.isValid()) throw Error('Shader non valido')
   const gl=cgl.gl
   return {engine:CABLES.build?.git?.commit,name:shader.getName?.(),valid:shader.isValid(),linked:gl.getProgramParameter(shader.getProgram(),gl.LINK_STATUS)}
 },await readFile('src/print.glsl','utf8'))
 if(!proof.linked) throw Error('Link GLSL fallito')
 console.log(proof)
} finally { await browser.close() }
