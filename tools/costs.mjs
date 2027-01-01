// Executed inside the private art-probe page. Synchronous readback after each
// batch includes GPU completion and driver overhead. These are not frame times.
export async function costs() {
  const w=window.world, {renderer,mask,tunnel,lighting,post}=w
  const gl=renderer.getContext(),pixel=new Uint8Array(4)
  const neutral=new (w.post.children[0].material.constructor)({
    depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    uniforms:w.uniforms,
    fragmentShader:'varying vec2 v; uniform sampler2D tDiffuse; void main(){gl_FragColor=texture2D(tDiffuse,v);}'
  })
  const flat=new (w.post.children[0].material.constructor)({
    vertexShader:'#include <common>\n#include <morphtarget_pars_vertex>\n#include <skinning_pars_vertex>\nvoid main(){\n#include <skinbase_vertex>\n#include <begin_vertex>\n#include <morphtarget_vertex>\n#include <skinning_vertex>\n#include <project_vertex>\n}',
    fragmentShader:'void main(){gl_FragColor=vec4(.45,.45,.45,1.);}'
  })
  renderer.info.autoReset=false
  const state={time:1,dt:1/60,phase:'play',stage:13,progress:0,deaths:13,saves:0,cruelty:31,
    torn:Array.from({length:13},(_,i)=>i),hands:window.pose('open'),kick:.6,bass:.57,high:.35,beat:6,quality:1,reduced:false}
  const {skin}=mask.rigs[0]
  const geometry=skin.geometry, unshaped=geometry.clone(), material=skin.material
  unshaped.morphAttributes={}
  const lamp=lighting.draw.bind(lighting),pose=mask.draw.bind(mask)
  const screen=post.children[0],print=screen.material
  // Preserve all CPU attachments and anchors when testing only the GPU shape pass.
  const draw=renderer.render.bind(renderer)
  let mode='complete'
  renderer.render=(scene,camera)=>{
    const bare=scene===w.scene&&mode==='noMorphGPU'
    if(bare)skin.geometry=unshaped
    try{draw(scene,camera)}finally{if(bare)skin.geometry=geometry}
  }
  lighting.draw=s=>{lamp(s);if(mode==='noShadow')renderer.shadowMap.enabled=false}
  mask.draw=s=>{if(mode!=='staticPose')pose(s)}
  const finish=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
  function batch(n,start) {
    const t=performance.now()
    for(let i=0;i<n;i++){
      renderer.info.reset()
      state.time=2+(i+start)/60
      state.kick=.5+.4*Math.sin(state.time*12)
      w.render(state)
    }
    const submitted=performance.now()
    finish()
    const done=performance.now()
    const {calls,triangles,points}=renderer.info.render
    if(gl.getError()!==gl.NO_ERROR)throw new Error('Errore WebGL in '+mode)
    return {mode,calls,triangles,points,submit:(submitted-t)/n,total:(done-t)/n}
  }
  const modes=['complete','noShadow','noMorphGPU','staticPose','flatSkin','noAsh','postCopy','low']
  const rows=[]
  for(let turn=0;turn<6;turn++){
    for(const key of turn%2?[...modes].reverse():modes){
      await new Promise(resolve=>requestAnimationFrame(resolve))
      mode=key
      state.quality=key==='low'?.5:1
      screen.material=key==='postCopy'?neutral:print
      skin.material=key==='flatSkin'?flat:material
      tunnel.ash.visible=key!=='noAsh'
      batch(4,0)
      for(let j=0;j<4;j++)rows.push(batch(8,j*8))
    }
  }
  screen.material=print
  skin.material=material
  tunnel.ash.visible=true
  renderer.render=draw
  mask.draw=pose
  lighting.draw=lamp
  neutral.dispose()
  flat.dispose()
  unshaped.dispose()
  const median=xs=>+xs.sort((a,b)=>a-b)[Math.floor(xs.length/2)].toFixed(3)
  const report=modes.map(key=>{
    const a=rows.filter(row=>row.mode===key)
    const {mode,calls,triangles,points}=a[0]
    return {mode,calls,triangles,points,batches:a.length,submit:median(a.map(r=>r.submit)),total:median(a.map(r=>r.total))}
  })
  return {unit:'ms/frame',batch:8,resolution:[innerWidth,innerHeight],report,rows}
}
