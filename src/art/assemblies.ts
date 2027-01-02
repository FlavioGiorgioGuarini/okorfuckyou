import {people} from '../story'
import {sceneAsset} from '../asset'
import {decodeMap} from '../textureWarmup'
import { Group, Mesh, MeshStandardMaterial, Texture, TextureLoader, Vector3 } from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import type {WorldState} from '../world'
import {independentSet,servicePose} from './places'

// Y up, face towards the player (+Z). Both pivots are in their hosts' local
// spaces. No nested stage transforms on the moving bearing or on the neck.
export class Assemblies {
  readonly bearing=new Group()
  readonly throat=new Group()
  readonly ready:Promise<void>
  private pulse={value:new Vector3()}
  private closed=false
  private maps=new Set<Texture>()
  constructor(){
    this.bearing.visible=false
    this.bearing.name='Flangia della condotta'
    this.throat.scale.set(1.24,1.08,1.14)
    this.throat.position.set(0,.028,-.161)
    this.throat.name='Fasce cervicali'
    this.ready=Promise.all([this.load('carter',this.bearing),this.load('fasce',this.throat)]).then(()=>{})
  }

  private async load(file:string,parent:Group){
    const skin=parent===this.throat
    // Both sealed GLBs embed one PNG per sampler. Decode their verified
    // buffer views directly, without ImageBitmapLoader fetching blob: URLs.
    // The existing img-src fallback still works under the same CSP.
    const loader=new GLTFLoader().register(parser=>{
      parser.textureLoader=new TextureLoader(loader.manager)
      const original=parser.loadImageSource.bind(parser)
      parser.loadImageSource=async(index,via)=>{
        const source=parser.json.images[index]
        if(source.bufferView!==undefined&&source.mimeType==='image/png'){
          const bytes=await parser.getDependency('bufferView',source.bufferView)
          const map=await decodeMap(new Blob([bytes],{type:source.mimeType}))
          if(map){
            map.userData.mimeType=source.mimeType
            return map
          }
        }
        return original(index,via)
      }
      return {name:'OKOFY_embedded_maps'}
    })
    const {scene}=await sceneAsset(loader,import.meta.env.BASE_URL+'art/v6/'+file+'.glb')
    scene.traverse(o=>{
      if(!(o instanceof Mesh))return
      const m=o.material as MeshStandardMaterial
      if(!m.map||!m.normalMap||!m.roughnessMap||!o.geometry.attributes.uv)throw Error('Superficie incompleta '+file)
      for(const map of [m.map,m.normalMap,m.roughnessMap,m.metalnessMap])if(map){
        if(this.closed)map.dispose()
        else this.maps.add(map)
      }
      if(this.closed){m.dispose();o.geometry.dispose();return}
      m.normalScale.setScalar(skin?.69:.92)
      m.metalness=skin?0:.84
      m.roughness=skin?.82:.87
      m.customProgramCacheKey=()=>file+'-v6'
      m.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          float pigment=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
          diffuseColor.rgb=vec3(${skin?'pigment*.41':'pigment*1.12'}+.005);
        `)
        if(!skin)return
        shader.uniforms.neck=this.pulse
        shader.vertexShader='uniform vec3 neck;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          float fibre=smoothstep(.48,.81,-position.y);
          float keel=1.-smoothstep(.04,.31,abs(position.x));
          float knot=keel*exp(-190.*pow(abs(position.y+.58+neck.x*.25),2.));
          float slope=smoothstep(.22,.56,abs(position.x));
          transformed.x*=1.-.094*slope;
          transformed.z+=.125*slope+.064*(1.-fibre);
          transformed.y+=.186*slope+.19*(1.-fibre);
          transformed.z+=.09*(1.-fibre);
          transformed.x*=1.+fibre*(neck.y*.038+neck.z*.042);
          transformed.z+=.049*knot*neck.x+.023*fibre*neck.y;
          transformed.y+=.035*knot*neck.x+.018*fibre*neck.z;
          // The lower fascia folds backwards under load above the wet floor.
          vec4 wp=modelMatrix*vec4(transformed,1.);
          float d=max(0.,-3.23-wp.y);
          // Translate in world up, including the inclined skull and its nonuniform scale.
          vec3 rise=vec3(modelMatrix[0].y,modelMatrix[1].y,modelMatrix[2].y);
          transformed+=rise*(d*d/(d+.055))/max(dot(rise,rise),.001);
        `)
      }
      o.receiveShadow=true
    })
    if(!this.closed)parent.add(scene)
  }

  draw(s:WorldState){
    const v=servicePose(s)
    this.bearing.visible=v.visible&&!independentSet(s,v.index)&&people[v.index].wardId===1
    if(this.bearing.visible){
      this.bearing.position.set(v.x,v.y,v.z)
      this.bearing.scale.set(v.sx,1,1)
    }
    const head=this.throat.parent
    if(head){
      const blend=1-Math.exp(-Math.max(0,s.dt)*9.2)
      const yaw=-.48*head.rotation.y,roll=-.44*head.rotation.z
      this.throat.rotation.y+=blend*(yaw-this.throat.rotation.y)
      this.throat.rotation.z+=blend*(roll-this.throat.rotation.z)
    }
    const age=s.shotAge??s.time
    const swallow=s.phase==='ending'&&s.deaths===15?Math.max(0,1-Math.abs(age-13.35)*.91):0
    const pull=s.reaction?.amount??0
    this.pulse.value.set(swallow,s.reduced?0:Math.sin(s.time*2.39)*.62+s.bass*.4,pull)
  }
  release(){
    this.closed=true
    for(const t of this.maps)t.dispose()
    this.maps.clear()
  }
}
