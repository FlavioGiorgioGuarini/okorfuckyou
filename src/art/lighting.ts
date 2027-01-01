import {DataTexture,DirectionalLight,EquirectangularReflectionMapping,FloatType,HemisphereLight,LinearFilter,PCFShadowMap,RGBAFormat,Scene,WebGLRenderer} from 'three'
import {smooth} from './ink'
import {reels} from '../director'
import type {WorldState} from '../world'

// Linear radiance of the actual set. The white door and two ceiling strips are the
// three largest sources, with a much darker inverted reflection on the wet floor.
function vault(){
  const w=128,h=64,p=new Float32Array(w*h*4)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const a=2*Math.PI*((x+.5)/w-.5), b=Math.PI*((y+.5)/h-.5)
    const X=Math.cos(a)*Math.cos(b),Y=Math.sin(b),Z=Math.sin(a)*Math.cos(b)
    const exit=Z<0 ? Math.exp(-13*(X*X+Y*Y)):0
    const rail=Math.exp(-370*(Math.abs(X)-.65)**2-310*(Y-.54)**2)
    const water=Math.max(0,-Y)*(.034+exit*.33)
    const flux=.013+2.95*exit+4.4*rail+.12*Math.max(Y,0)+water
    p.set([flux,flux,flux,1],(x+y*w)*4)
  }
  const tex=new DataTexture(p,w,h,RGBAFormat,FloatType)
  tex.mapping=EquirectangularReflectionMapping
  tex.magFilter=tex.minFilter=LinearFilter
  tex.needsUpdate=true
  return tex
}

export class Lighting{
  private key=new DirectionalLight(0xffffff,2.2)
  private edge=new DirectionalLight(0xffffff,4.5)
  private fill=new HemisphereLight(0xffffff,0x444444,1.4)
  private env?:DataTexture
  private enabled=false
  constructor(private renderer:WebGLRenderer,private scene:Scene){
    const focus=this.key.target
    focus.position.set(0,0,-13)
    this.key.position.set(-4,6,-6)
    this.edge.position.set(2,1,-19)
    this.edge.target=focus
    this.key.shadow.mapSize.set(512,512)
    this.key.shadow.radius=2
    this.key.shadow.normalBias=.021
    this.key.shadow.bias=-.00035
    Object.assign(this.key.shadow.camera,{left:-5.75,right:5.75,top:6,bottom:-5.5,near:.25,far:29})
    this.key.shadow.camera.updateProjectionMatrix()
    renderer.shadowMap.type=PCFShadowMap
    scene.add(this.fill,this.key,this.edge,focus)
    this.enabled=renderer.extensions.has('EXT_color_buffer_float')&&renderer.extensions.has('OES_texture_float_linear')
    if(this.enabled){
      this.env=vault()
      scene.environment=this.env
      scene.environmentIntensity=.58
    }
    this.key.castShadow=this.enabled
    renderer.shadowMap.enabled=this.enabled
  }
  draw(s:WorldState){
    const low=s.quality<.69
    // At low resolution preserve the baked occlusion, without another shadow pass.
    this.renderer.shadowMap.enabled=this.enabled&&!low
    const intro=s.phase==='intro'
    const t=s.shotAge??s.time
    const k=intro ? Math.sin(Math.PI*Math.min(1,t/14)) : 0
    const handoff=s.phase==='replay'?1-smooth(t/1.8):0
    const key=reels[s.introId??0]
    const lean=k*(key[6]+.15*(s.variation??0))*Math.sin(key[7]*t*.7)
    const wet=s.reaction?.amount??0
    const motion=s.reduced?.12:1
    this.key.position.set(-6.9+5*lean*motion,7.8-1.6*lean*motion,-10.45)
    this.edge.position.set(2+2*k*key[2],1,-19-2*k)
    this.key.intensity=2.13+(.18*s.kick-.31*handoff+.32*wet)*motion
    this.edge.intensity=4.5+(.57*s.high+1.24*k)*motion
    this.fill.intensity=.188-.075*wet*motion
  }
  dispose(){
    this.key.shadow.dispose()
    this.env?.dispose()
  }
}
