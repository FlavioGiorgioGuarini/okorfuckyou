import {
  DepthTexture, HalfFloatType, Mesh, NearestFilter, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Scene,
  ShaderMaterial, Vector2, WebGLRenderer, WebGLRenderTarget,
} from 'three'
import type { Hand } from './tracking'
import printFrame from './print.glsl?raw'
import optics from './optics.glsl?raw'
import { Lighting } from './art/lighting'
import { Prologue, move } from './art/prologue'
import type {Win} from './story'
import { Corridor } from './art/corridor'
import { Gloves } from './art/gloves'
import { clamp, grainTexture, smooth } from './art/ink'
import { Mask } from './art/mask'
import {attackLens} from './art/attackLens'
import { Chains } from './art/chains'
import { attackAt,type Attack } from './art/attack'
import {closureAt,recession,shot,type Closure} from './art/cinema'
import {Bead} from './art/bead'
import {Contacts} from './art/contacts'
import {Alma} from './art/alma'
import { Aftermath } from './art/aftermath'
import type { ReactionPose } from './reactions'

export type WorldState = {
  strike?:Attack
  event?:import('./events').EventFrame
  time:number, dt:number,
  phase:'entry'|'calibration'|'menu'|'intro'|'play'|'result'|'scare'|'ending'|'replay',
  stage:number, progress:number, deaths:number, saves:number, cruelty:number, torn:number[],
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
  private contacts = new Contacts(this.noise)
  private alma = new Alma(this.noise)
  private mask = new Mask(this.noise)
  private double = new Mask(this.noise,true)
  private inward = new PerspectiveCamera(65,1,.055,41)
  private chains = new Chains()
  private gloves = new Gloves(this.noise)
  private tunnel = new Corridor(this.noise)
  private aftermath = new Aftermath(this.noise,this.gloves)
  private prologue = new Prologue(this.noise)
  private lighting:Lighting
  private width = 0
  private height = 0
  private scale = 1
  private closure?:Closure
  private canvas:HTMLCanvasElement
  // Drop the render target's disposal listeners while the old context is still lost.
  // A later resize must never send its framebuffer, depth or texture to the new context.
  private primed=false
  private modelsReady=false
  private invalidateTarget=()=>{
    this.primed=false
    this.target.dispose()
  }
  private uniforms={
    tDepth:{value:this.target.depthTexture},center:{value:new Vector2(.5,.5)},
    detailed:{value:0},iris:{value:0},focus:{value:0},
    tDiffuse:{value:this.target.texture},resolution:{value:new Vector2(1,1)},
    kick:{value:0},bass:{value:0},high:{value:0},time:{value:0},fade:{value:0},
  }

  constructor(canvas:HTMLCanvasElement) {
    this.canvas=canvas
    this.renderer = new WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'})
    canvas.addEventListener('webglcontextlost',this.invalidateTarget)
    this.renderer.autoClear=false
    this.renderer.localClippingEnabled=true
    this.renderer.setClearColor(0x000000,1)
    if(this.renderer.extensions.has('EXT_color_buffer_float'))this.target.texture.type=HalfFloatType
    this.lighting=new Lighting(this.renderer,this.scene)
    this.double.visible=false
    this.scene.add(this.tunnel,this.mask,this.chains,this.double,this.bead)
    this.close.position.z=1
    this.glass.add(this.alma,this.contacts)
    this.foreground.add(this.gloves,this.aftermath,this.prologue)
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
        uniform float time, kick, bass, high, fade;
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
    this.ready=Promise.all([this.mask.ready,this.double.ready]).then(()=>{this.modelsReady=true})
  }

  get motion(){return this.chains.motion}

  resize() {
    this.width=Math.max(2,this.canvas.clientWidth||window.innerWidth)
    this.height=Math.max(2,this.canvas.clientHeight||window.innerHeight)
    const aspect=this.width/this.height
    const ratio=Math.min(1.5,devicePixelRatio||1,900/this.height,1664/this.width)*this.scale
    const w=Math.max(2,Math.round(this.width*ratio)), h=Math.max(2,Math.round(this.height*ratio))
    this.renderer.setSize(w,h,false)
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

  render(s:WorldState) {
    const scale=clamp(s.quality,.5,1)
    if(Math.abs(scale-this.scale)>.009) {
      this.scale=scale
      this.resize()
    }
    const calm=s.reduced?.12:1
    const running=s.phase==='play'||s.phase==='result'
    const step=s.time*(running?10.7:1.55)
    const cam=this.camera
    cam.updateProjectionMatrix()
    cam.position.set(Math.sin(step*.5)*.084*calm,Math.sin(step)*.061*calm,0)
    cam.rotation.set(0,0,0)
    cam.rotation.z=.008*Math.sin(step*.5)*calm
    const zoom=s.phase==='intro'?Math.sin(Math.PI*s.progress):0
    const final=s.phase==='ending'?smooth(s.progress):s.phase==='replay'?1:0
    const poster=s.phase==='entry' && cam.aspect>=1.22
    cam.projectionMatrix.elements[8]=poster ? -.35 : 0
    cam.projectionMatrix.elements[9]=poster ? -.08 : -.334+zoom*.284+final*.114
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
    this.mask.visible=!cut || (!cut.inside && cut.escape<.68)
    if(this.mask.visible)this.mask.draw(s)
    if(cut) {
      cam.projectionMatrix.elements[9]-=.102*cut.arrival
      this.mask.scale.multiplyScalar(1-recession(cut))
      if(cut.reverse) cam.projectionMatrix.elements[9]=-.247
    }
    if (s.phase==='play' && cam.aspect>1 && this.height<=590) {
      // Preserve the forehead margin while lifting the jaw above the question.
      const shrink=.16+.09*clamp((390-this.height)/40)
      cam.projectionMatrix.elements[9]-=.49*shrink
      this.mask.scale.multiplyScalar(1-shrink)
    }
    const strike=s.strike??attackAt(s)
    this.tunnel.draw(s,this.target.height,cut)
    this.chains.update(this.mask,this.mask.anchors,strike,s.reduced?0:s.time,s,this.tunnel.rail)
    this.bead.draw(s,this.chains)
    if(this.mask.visible)this.mask.look(cam.position)
    this.double.visible=s.event?.kind==='double'||!!cut?.echo
    if(this.double.visible){
      this.double.draw({...s,time:s.time+.371})
      this.double.look(cam.position)
    }
    this.alma.draw(s,cam.aspect)
    this.gloves.draw(s,cam.aspect,cut)
    const hands=s.event?.kind==='double'
    const contactLayer=hands?this.foreground:this.glass
    if(this.contacts.parent!==contactLayer)contactLayer.add(this.contacts)
    this.contacts.draw(s,cam.aspect,this.gloves)
    this.aftermath.draw(s,cut,cam.aspect)
    const u=this.uniforms
    u.center.value.set(.5-.5*cam.projectionMatrix.elements[8],.5-.5*cam.projectionMatrix.elements[9])
    u.detailed.value=Number(s.quality>=.74)
    u.iris.value=lens.iris
    u.focus.value=lens.focus
    this.prologue.draw(s,cam.aspect,u.center.value.x)
    this.uniforms.time.value=s.reduced?0:s.time
    this.uniforms.kick.value=s.kick*calm
    this.uniforms.bass.value=s.bass*calm
    this.uniforms.high.value=s.high*calm
    this.uniforms.fade.value=(cut?.32:.48*(1-smooth((s.shotAge??0)/3.2)))*final**4*(s.deaths===0?.73:s.deaths===14?-.61:-.24)
    const renderer=this.renderer
    // The local water plane requires different shader programs on WebKit.
    // Warm their actual lit pass during calibration (and after a lost
    // context), in a single offscreen pixel discarded before presentation.
    if(!this.primed&&this.modelsReady&&(s.phase==='calibration'||s.phase==='menu'||s.phase==='play')){
      this.double.visible=true
      this.double.draw(s)
      this.double.position.set(0,0,-6)
      this.target.scissorTest=true
      this.target.scissor.set(0,0,1,1)
      renderer.setRenderTarget(this.target)
      renderer.clear()
      renderer.render(this.scene,this.camera)
      this.target.scissorTest=false
      this.double.visible=false
      this.primed=true
    }
    renderer.setRenderTarget(this.target)
    renderer.clear()
    // The inside view faces back along the length of the ward. At the
    // instant of the cut the occluding teeth leave only a thread of light.
    if(cut?.lost&&(cut.t<7.85||cut.reverse)){
      const view=this.inward
      this.mask.visible=false
      view.aspect=cam.aspect
      view.position.set(this.mask.position.x+.073*Math.sin(cut.t*1.25),
        this.mask.position.y-(cut.reverse?.12:1.04),this.mask.position.z+2.36)
      view.rotation.set(.036,Math.PI,0)
      view.updateProjectionMatrix()
      renderer.render(this.scene,view)
    }else renderer.render(this.scene,this.camera)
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

  dispose() {
    this.canvas.removeEventListener('webglcontextlost',this.invalidateTarget)
    this.lighting.dispose()
    this.mask.release()
    this.double.release()
    this.chains.release()
    this.tunnel.release()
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
