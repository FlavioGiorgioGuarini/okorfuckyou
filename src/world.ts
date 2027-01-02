import {
  DepthTexture, HalfFloatType, Mesh, NearestFilter, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Scene,
  ShaderMaterial, Vector2, WebGLRenderer, WebGLRenderTarget,
} from 'three'
import {raster, type Limits} from './format'
import {prepareBatches,staticMaps,yieldTask} from './textureWarmup'
import type { Hand } from './tracking'
import printFrame from './print.glsl?raw'
import optics from './optics.glsl?raw'
import { Lighting } from './art/lighting'
import { Prologue, move } from './art/prologue'
import type {Win} from './story'
import { Corridor } from './art/corridor'
import { Gloves } from './art/gloves'
import { clamp, grainTexture, smooth } from './art/ink'
import {LobbyFraming} from './art/framing'
import { Mask } from './art/mask'
import {attackLens} from './art/attackLens'
import { Chains } from './art/chains'
import { attackAt,type Attack } from './art/attack'
import {closureAt,recession,shot,type Closure} from './art/cinema'
import {Bead} from './art/bead'
import {Contacts} from './art/contacts'
import {Assemblies} from './art/assemblies'
import {witnessLens} from './art/witnessLens'
import {Cast} from './art/cast'
import {Alma} from './art/alma'
import { Aftermath } from './art/aftermath'
import type { ReactionPose } from './reactions'

import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {sceneAsset} from './asset'
import {reflects} from './art/attack'
export type WorldState = {
  strike?:Attack
  event?:import('./events').EventFrame
  time:number, dt:number,
  phase:'entry'|'calibration'|'menu'|'intro'|'play'|'result'|'scare'|'ending'|'replay',
  previousSize?:number,lastSide?:'left'|'right'|null,stage:number, progress:number, deaths:number, saves:number, cruelty:number, torn:number[],
  hands:Hand[], recall?:number, kick:number, bass:number, high:number, beat:number, quality:number, reduced:boolean
  lastWin?:Win|null,previousMask?:number,eye?:[number,number,number],reaction?:ReactionPose, shotAge?:number,introId?:number,variation?:number
}

export class World {
  readonly ready:Promise<void>
  private renderer:WebGLRenderer
  private target = new WebGLRenderTarget(1,1,{ depthTexture:new DepthTexture(1,1), minFilter:NearestFilter,magFilter:NearestFilter })
  private scene = new Scene()
  private foreground = new Scene()
  private glass = new Scene()
  private close = new PerspectiveCamera(53.130102,1,.02,16)
  private post = new Scene()
  private camera = new PerspectiveCamera(65,1,.055,41)
  private near = new OrthographicCamera(-1,1,.5,-.5,.1,100)
  private quad = new OrthographicCamera(-1,1,1,-1,.1,10)
  private noise = grainTexture()
  private bead = new Bead(this.noise)
  private contacts!:Contacts
  private alma = new Alma(this.noise)
  private mask = new Mask(this.noise)
  private double = new Mask(this.noise,true)
  private cast!:Cast
  private assemblies=new Assemblies()
  private chains!:Chains
  private gloves!:Gloves
  private tunnel!:Corridor
  private aftermath!:Aftermath
  private prologue!:Prologue
  private lighting:Lighting
  private limits:Limits
  private cinema=false
  private automatic=false
  private idleKey=''
  private readonly framing=new LobbyFraming()
  readonly supportsCinema:boolean
  private width = 0
  private height = 0
  private scale = 1
  private closure?:Closure
  private canvas:HTMLCanvasElement
  // Drop the render target's disposal listeners while the old context is still lost.
  // A later resize must never send its framebuffer, depth or texture to the new context.
  private primed=false
  private modelsReady=false
  private disposed=false
  private invalidateTarget=()=>{
    this.primed=false
    this.idleKey=''
    this.target.dispose()
  }
  private uniforms={
    tDepth:{value:this.target.depthTexture},center:{value:new Vector2(.5,.5)},
    cinema:{value:0},grain:{value:1},detailed:{value:0},iris:{value:0},focus:{value:0},
    tDiffuse:{value:this.target.texture},resolution:{value:new Vector2(1,1)},
    kick:{value:0},bass:{value:0},high:{value:0},time:{value:0},fade:{value:0},
  }

  constructor(canvas:HTMLCanvasElement,loaded?:()=>void) {
    this.canvas=canvas
    this.renderer = new WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'})
    const gl=this.renderer.getContext()
    const side=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),...gl.getParameter(gl.MAX_VIEWPORT_DIMS))
    const ram=(navigator as Navigator & {deviceMemory?:number}).deviceMemory
    const info=gl.getExtension('WEBGL_debug_renderer_info')
    const software=!!info&&/swiftshader|llvmpipe|softpipe|software rasterizer/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
    const compact=software||matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>1||(ram!==undefined&&ram<6)
    this.supportsCinema=!compact&&navigator.hardwareConcurrency>=4&&side>=4096
    // Conservative 32 bytes per pixel including the HDR pass and compositor.
    this.limits={side,pixels:software?640*360:(compact?88:256)*1024*1024/32}
    canvas.addEventListener('webglcontextlost',this.invalidateTarget)
    this.renderer.autoClear=false
    this.renderer.info.autoReset=false
    this.renderer.localClippingEnabled=true
    this.renderer.setClearColor(0x000000,1)
    if(this.renderer.extensions.has('EXT_color_buffer_float'))this.target.texture.type=HalfFloatType
    this.lighting=new Lighting(this.renderer,this.scene)
    this.double.visible=false
    this.mask.add(this.assemblies.throat)
    this.close.position.z=1
    this.glass.add(this.alma)
    this.near.position.z=this.quad.position.z=2
    const material=new ShaderMaterial({
      uniforms:this.uniforms,
      depthTest:false,depthWrite:false,
      vertexShader:`
        varying vec2 v;
        void main(){
          v=uv;
          gl_Position=vec4(position.xy,0.,1.);
        }
      `,
      fragmentShader:`
        varying vec2 v;
        uniform sampler2D tDiffuse;
        uniform vec2 resolution;
        uniform float time, kick, bass, high, fade, cinema, grain;
        ${optics}
        ${printFrame}
        void main(){
          vec3 rgb=printFrame(glass(v),v,time);
          gl_FragColor=vec4(mix(rgb,vec3(step(0.,fade)),abs(fade)),1.);
        }
      `,
    })
    this.post.add(new Mesh(new PlaneGeometry(2,2),material))
    this.resize()
    const model=(name:string)=>sceneAsset(new GLTFLoader(),import.meta.env.BASE_URL+'art/'+name+'.glb')
    const castReady=Promise.all([this.buildStage(),model('v10/lettera'),model('v11/matilde'),model('v10/lea'),model('v12/ettore')])
      .then(([,letter,head,lea,ettore])=>{
        if(!this.disposed)this.cast.fitMatilde(letter.scene,head.scene,lea.scene,ettore.scene)
      })
    const models=[this.mask.ready,this.double.ready,this.alma.ready,castReady,this.assemblies.ready]
    this.ready=Promise.all(models.map(task=>task.then(()=>loaded?.()))).then(()=>{
      if(this.disposed)return
      this.cast.derma(this.alma.dermis)
      this.modelsReady=true
    })
  }

  // Build procedural geometry between browser tasks while the GLBs load.
  private async buildStage(){
    await yieldTask()
    if(this.disposed)return
    this.cast=new Cast()
    this.tunnel=new Corridor(this.noise)
    this.chains=new Chains()
    this.scene.add(this.assemblies.bearing,this.tunnel,this.mask,this.chains,this.double,this.bead,this.cast)
    await Promise.all([this.cast.ready,this.buildForeground()])
  }

  private async buildForeground(){
    await yieldTask()
    if(this.disposed)return
    this.contacts=new Contacts(this.noise)
    this.glass.add(this.contacts)
    this.gloves=new Gloves(this.noise)
    this.aftermath=new Aftermath(this.noise,this.gloves)
    this.prologue=new Prologue(this.noise)
    this.foreground.add(this.gloves,this.alma.grip,this.aftermath,this.prologue)
  }

  get motion(){return this.chains.motion}

  film(enabled:boolean,grain=true,automatic=false){
    this.automatic=automatic
    this.cinema=enabled
    this.canvas.ownerDocument.body.classList.toggle('cinema',enabled)
    this.uniforms.cinema.value=+enabled
    this.uniforms.grain.value=+grain
    this.resize()
  }

  resize() {
    this.width=Math.max(2,this.canvas.clientWidth||window.innerWidth)
    this.height=Math.max(2,this.canvas.clientHeight||window.innerHeight)
    const aspect=this.width/this.height
    // Retina is a display density, not a GPU benchmark. Keep the high-quality
    // filter in Auto but reserve full native 4K rendering for explicit Cinema.
    const cap=this.automatic?{side:Math.min(1920,this.limits.side),pixels:Math.min(1920*1080,this.limits.pixels)}:this.limits
    const [w,h]=raster(this.width,this.height,devicePixelRatio||1,this.scale,this.cinema,cap)
    if(this.canvas.width!==w||this.canvas.height!==h)this.renderer.setSize(w,h,false)
    this.idleKey=''
    this.target.setSize(w,h)
    this.uniforms.resolution.value.set(w,h)
    this.close.aspect=aspect
    this.close.updateProjectionMatrix()
    this.camera.aspect=aspect
    this.camera.updateProjectionMatrix()
    this.near.right=aspect/2
    this.near.left=-aspect/2
    this.near.updateProjectionMatrix()
  }

  render(s:WorldState,warm?:false):boolean
  render(s:WorldState,warm:true):Promise<boolean>
  render(s:WorldState,warm=false) {
    // Keep the lens on its settled mark. Breathing, eyelids and jaw use
    // the continuous game clock, independent of detections and tempo.
    const lobby=s.phase==='entry'||s.phase==='calibration'||s.phase==='menu'
    const fixed=lobby&&s.reduced
    if(lobby)s={...s,time:fixed?0:s.time,shotAge:7,kick:0,bass:0,high:0,beat:0}
    const scale=clamp(s.quality,.5,1)
    if(Math.abs(scale-this.scale)>.009) {
      this.scale=scale
      this.resize()
    }
    const key=lobby?s.phase+'/'+s.quality+'/'+s.deaths+'/'+fixed:''
    const held=lobby&&this.idleKey===key&&!warm
    if(held&&fixed){
      if(!s.hands.length&&!this.gloves.visible)return false
      this.gloves.draw(s,this.camera.aspect)
      this.present(false)
      return true
    }
    this.idleKey=key
    const opening=s.phase==='intro'?smooth((s.shotAge??s.progress*14)/.72):1
    const calm=lobby?0:opening*(s.reduced?.12:1)
    const running=s.phase==='play'||s.phase==='result'
    const step=s.time*(running?10.7:1.55)
    const cam=this.camera
    cam.updateProjectionMatrix()
    cam.position.set(Math.sin(step*.5)*.084*calm,Math.sin(step)*.061*calm,0)
    if(running)cam.position.multiplyScalar(.18)
    cam.rotation.set(0,0,0)
    cam.rotation.z=running?0:.008*Math.sin(step*.5)*calm
    const zoom=s.phase==='intro'?Math.sin(Math.PI*s.progress):0
    const final=s.phase==='ending'?smooth(s.progress):s.phase==='replay'?1:0
    const poster=this.framing.advance(s,cam.aspect>=1.22)
    cam.projectionMatrix.elements[8]=-.35*poster
    cam.projectionMatrix.elements[9]=-.334+.254*poster+zoom*.284+final*.114
    if(zoom>0){cam.projectionMatrix.elements[0]*=1+.253*zoom;cam.projectionMatrix.elements[5]*=1+.253*zoom}
    const lens=move(s)
    cam.projectionMatrix.elements[0]*=1+lens.focal
    cam.projectionMatrix.elements[5]*=1+lens.focal
    cam.projectionMatrix.elements[9]-=2*lens.aim
    cam.position.x+=lens.pan
    cam.position.y+=lens.lift
    cam.position.z+=lens.dolly
    cam.rotation.z+=lens.roll
    cam.projectionMatrix.elements[8]-=lens.pan*.10/cam.aspect
    cam.projectionMatrix.elements[9]-=lens.lift*.125
    this.closure=closureAt(this.closure,s)
    const cut=shot(s,this.closure)
    attackLens(s,cam)
    s.eye=cam.position.toArray()
    this.lighting.draw(s)
    this.mask.visible=!cut || cut.escape<.68
    if(this.mask.visible)this.mask.draw(s)
    if(cut) {
      cam.projectionMatrix.elements[9]-=.102*cut.arrival
      this.mask.scale.multiplyScalar(1-recession(cut))
      if(cut.live){
        const pan=smooth((cut.t-4.9)/2.54)*(1-smooth((cut.t-10.95)/2.86))
        cam.projectionMatrix.elements[8]+=.58*pan/cam.aspect
      }
      if(cut.reverse) cam.projectionMatrix.elements[9]=-.247
    }
    if (s.phase==='play' && cam.aspect>1 && this.height<=590) {
      // Preserve the forehead margin while lifting the jaw above the question.
      const shrink=.16+.09*clamp((390-this.height)/40)
      cam.projectionMatrix.elements[9]-=.49*shrink
      this.mask.scale.multiplyScalar(1-shrink)
    }
    const strike=s.strike??attackAt(s)
    // No travel or fake wheel motion in the lobby. Reuse only the static
    // corridor and still solve all four chain endpoints against the skull.
    if(!held)this.tunnel.draw(lobby?{...s,dt:0}:s,this.target.height,cut)
    if(lobby)this.tunnel.breathe(s.time)
    this.assemblies.draw(s)
    this.chains.update(this.mask,this.mask.anchors,strike,lobby||s.reduced?0:s.time,s,this.tunnel.rail)
    this.bead.draw(s,this.chains)
    this.mask.mouthView(s,cam)
    if(cut?.reverse)this.mask.visible=false
    s.eye=cam.position.toArray()
    this.cast.draw(s,cut,cam,this.tunnel.rail)
    const reverse=witnessLens(s,cam,this.cast.people[s.stage])
    if(reverse){
      s.eye=cam.position.toArray()
      lens.focus=0
    }
    if(this.mask.visible)this.mask.look(cam.position)
    this.double.visible=reflects(s,cut)
    if(this.double.visible){
      this.double.draw({...s,time:s.time+.371})
      this.double.look(cam.position)
    }
    // The close reverse angle is on the far side of the player's arms.
    // Keep tracking and skinning continuous for the return cut.
    this.gloves.draw(s,cam.aspect,cut)
    if(reverse)this.gloves.visible=false
    this.alma.draw(s,cam.aspect,this.gloves.cuffs)
    const hands=s.event?.kind==='double'
    const contactLayer=hands?this.foreground:this.glass
    if(this.contacts.parent!==contactLayer)contactLayer.add(this.contacts)
    this.contacts.draw(s,cam.aspect,this.gloves)
    this.aftermath.draw(s,cut,cam.aspect)
    const u=this.uniforms
    u.center.value.set(.5-.5*cam.projectionMatrix.elements[8],.5-.5*cam.projectionMatrix.elements[9])
    u.detailed.value=Number(s.quality>=(this.cinema?.94:.74))
    u.iris.value=lens.iris
    u.focus.value=lens.focus
    this.prologue.draw(s,cam.aspect,u.center.value.x)
    this.uniforms.time.value=lobby||s.reduced?0:s.time
    this.uniforms.kick.value=s.kick*calm
    this.uniforms.bass.value=s.bass*calm
    this.uniforms.high.value=s.high*calm
    this.uniforms.fade.value=(cut?.32:.48*(1-smooth((s.shotAge??0)/3.2)))*final**4*(s.deaths===0?.41:s.deaths===15?-.61:-.24)
    // The local water plane requires different shader programs on WebKit.
    // Warm their actual lit pass during calibration (and after a lost
    // context), in a single offscreen pixel discarded before presentation.
    if(warm)return this.firstFrame(s,cut,hands)
    if(!this.primed&&this.modelsReady&&(s.phase==='calibration'||s.phase==='menu'||s.phase==='play')){
      this.primeStage(s,cut,false)
      this.primeGlass(s)
      this.primed=true
    }
    this.present(hands)
    return true
  }

  // The actual depth variants, skinned geometry and lighting combinations
  // first materialize during rendering. Keep these transfers off the same
  // browser task and present only after all three passes have finished.
  private async firstFrame(s:WorldState,cut:ReturnType<typeof shot>,hands:boolean){
    for(const pass of [()=>this.primeStage(s,cut,true),()=>this.primeGlass(s),()=>this.primeGloves(s)]){
      await yieldTask()
      if(this.disposed)return false
      pass()
    }
    await yieldTask()
    if(this.disposed)return false
    this.primed=true
    this.present(hands)
    return true
  }

  private primeStage(s:WorldState,cut:ReturnType<typeof shot>,warm:boolean){
    const cam=this.camera,renderer=this.renderer
    this.target.scissorTest=true
    this.target.scissor.set(0,0,1,1)
    try{
      this.double.visible=true
      this.double.draw(s)
      this.double.position.set(0,0,-6)
      this.cast.draw(s,shot({...s,phase:'ending',deaths:0,progress:.28}),cam,this.tunnel.rail)
      // Upload the service manifold and its three embedded maps in the same
      // lit pass. Its first visible appearance is otherwise in ward two.
      if(warm)this.assemblies.draw({...s,phase:'play',stage:1,dt:0})
      this.cast.warm(true)
      renderer.setRenderTarget(this.target)
      renderer.clear()
      renderer.render(this.scene,this.camera)
    }finally{
      this.target.scissorTest=false
      this.cast.warm(false)
      if(warm)this.assemblies.draw(s)
      this.cast.draw(s,cut,cam,this.tunnel.rail)
      this.double.visible=reflects(s,cut)
      if(this.double.visible){
        this.double.draw({...s,time:s.time+.371})
        this.double.look(cam.position)
      }
    }
  }

  private primeGlass(s:WorldState){
    this.target.scissorTest=true
    this.target.scissor.set(0,0,1,1)
    try{
      this.alma.draw({...s,phase:'ending',deaths:0,progress:.075},this.camera.aspect,this.gloves.cuffs)
      this.renderer.setRenderTarget(this.target)
      this.renderer.render(this.glass,this.close)
    }finally{
      this.target.scissorTest=false
      this.alma.draw(s,this.camera.aspect,this.gloves.cuffs)
    }
  }

  private primeGloves(s:WorldState){
    this.target.scissorTest=true
    this.target.scissor.set(0,0,1,1)
    try{
      this.gloves.draw({...s,phase:'replay',hands:[],dt:0},this.camera.aspect)
      this.renderer.setRenderTarget(this.target)
      this.renderer.clearDepth()
      this.renderer.render(this.foreground,this.near)
    }finally{
      this.target.scissorTest=false
      this.gloves.draw(s,this.camera.aspect)
    }
  }

  stats(){
    const {render,memory,programs}=this.renderer.info
    const heap=(performance as Performance & {memory?:{usedJSHeapSize:number}}).memory
    return {resolution:this.target.width+'×'+this.target.height,calls:render.calls,triangles:render.triangles,
      heapMB:heap?Math.round(heap.usedJSHeapSize/1048576):null,programs:programs?.length,textures:memory.textures,geometries:memory.geometries}
  }

  private present(hands:boolean){
    const renderer=this.renderer
    renderer.info.reset()
    renderer.setRenderTarget(this.target)
    renderer.clear()
    renderer.render(this.scene,this.camera)
    if(this.alma.visible||this.contacts.visible&&!hands){
      renderer.clearDepth()
      renderer.render(this.glass,this.close)
      renderer.clearDepth()
    }
    if(hands||this.gloves.visible||this.aftermath.visible||this.prologue.visible) {
      renderer.render(this.foreground,this.near)
    }
    renderer.setRenderTarget(null)
    renderer.render(this.post,this.quad)
  }

  async preparePrograms(progress?:(value:number)=>void){
    // Three traverses invisible descendants too. Compile against the same
    // lighting and render target as the subsequent real passes.
    const r=this.renderer
    const closed=()=>this.disposed
    if(closed())return
    const previous=r.getRenderTarget()
    try{
      r.setRenderTarget(this.target)
      const maps=staticMaps([this.scene,this.glass,this.foreground],
        [this.mask.skinTexture,this.double.skinTexture,this.alma.dermis])
      await r.compileAsync(this.scene,this.camera)
      if(closed())return
      progress?.(.2)
      await prepareBatches(maps,tex=>r.initTexture(tex),closed)
      if(closed())return
      progress?.(.55)
      // Three gathers lights only below visible parents. Alma carries the
      // three directionals used in the closeup, hidden on the entry screen.
      const visible=this.alma.visible
      this.alma.visible=true
      try{
        await Promise.all([r.compileAsync(this.glass,this.close),r.compileAsync(this.foreground,this.near)])
      }finally{this.alma.visible=visible}
      if(closed())return
      progress?.(.7)
      r.setRenderTarget(null)
      await r.compileAsync(this.post,this.quad)
      // Three defers driver diagnostics and uniform discovery until first use.
      // Keep those checks enabled, spread across tasks before the warm pass.
      await prepareBatches(r.info.programs??[],program=>program.getUniforms(),closed)
      if(closed())return
      progress?.(1)
    }finally{if(!closed())r.setRenderTarget(previous)}
  }

  async finishFrame(){
    const gl=this.renderer.getContext() as WebGL2RenderingContext
    const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
    if(!fence)throw Error('GPU non disponibile')
    try{
      gl.flush()
      for(;;){
        const status=gl.clientWaitSync(fence,0,0)
        if(gl.isContextLost()||status===gl.WAIT_FAILED)throw Error('GPU interrotta')
        if(status!==gl.TIMEOUT_EXPIRED)break
        await new Promise(resolve=>requestAnimationFrame(resolve))
      }
    }finally{if(!gl.isContextLost())gl.deleteSync(fence)}
  }

  dispose() {
    this.disposed=true
    this.canvas.removeEventListener('webglcontextlost',this.invalidateTarget)
    this.lighting.dispose()
    this.assemblies.release()
    this.cast?.release()
    this.alma.dispose()
    this.mask.release()
    this.double.release()
    this.chains?.release()
    this.tunnel?.release()
    for (const scene of [this.scene,this.glass,this.foreground,this.post]) scene.traverse(node=>{
      if('geometry' in node && 'material' in node) {
        const mesh=node as Mesh
        mesh.geometry.dispose()
        for (const material of Array.isArray(mesh.material)?mesh.material:[mesh.material]) material.dispose()
      }
    })
    this.noise.dispose()
    this.target.dispose()
    this.renderer.dispose()
  }
}
