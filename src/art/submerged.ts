import {Color,DynamicDrawUsage,InstancedMesh,Matrix4,ShaderMaterial,SphereGeometry} from 'three'

import {smooth} from './ink'

export const floodedLevel=(u:number)=>2.607+.303*smooth((u+.064)/.544)
export const booth={cx:-2.89,front:-5.79,half:.895,depth:1.31}

// Integrated velocity under linear drag. Large clots settle. The finer
// fraction leaves the ballistic path, curling around the exhaled air.
export const drift=(t:number)=>-Math.expm1(-6.3*t)/6.3

export class Diffusion extends InstancedMesh<SphereGeometry,ShaderMaterial>{
  private readonly basis=new Matrix4()
  private readonly dye=new Color()

  constructor(capacity:number){
    super(new SphereGeometry(1,10,8),new ShaderMaterial({
      transparent:true,depthWrite:false,
      vertexShader:`
        varying vec3 facing,local,ray,pigment;
        void main(){
          mat3 m=mat3(instanceMatrix);
          vec3 size=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
          facing=normalize(m*(normal/max(size,vec3(1.e-10))));
          local=position;
          pigment=instanceColor;
          vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
          ray=cameraPosition-p.xyz;
          gl_Position=projectionMatrix*viewMatrix*p;
        }
      `,
      fragmentShader:`
        varying vec3 facing,local,ray,pigment;
        void main(){
          float depth=max(0.,dot(normalize(facing),normalize(ray)));
          float curl=sin(4.5*local.x+pigment.z+2.6*sin(local.y*3.1+pigment.z));
          float density=pigment.y*depth*depth*(.72+.28*curl);
          gl_FragColor=vec4(pigment.x,.002,.003,density);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }),capacity)
    this.name='Guido · sangue in sospensione'
    this.frustumCulled=false
    this.renderOrder=2
    this.count=0
    this.instanceMatrix.setUsage(DynamicDrawUsage)
    this.setColorAt(0,this.dye)
    this.instanceColor!.setUsage(DynamicDrawUsage)
  }
  clearWater(){
    this.visible=false
    this.count=0
  }
  shed(level:number,t:number,x:number,y:number,z:number,deck:number,phase:number,weight:number,fade:number,limits=booth){
    if(t<.009)return
    const age=Math.min(t,1.28)
    const r=(.024+.088*weight)*Math.sqrt(age)
    const angle=phase+4.4*age
    const radius=r*(.66+.6*weight)
    const height=r*1.63
    const px=x+r*1.37*Math.cos(angle)
    // The cloud fans out below the troughs of the moving surface.
    const py=Math.min(level-height,y+age*(.09+.14*weight)+r*Math.sin(angle))
    const pz=z+age*.042
    if(Math.abs(px-limits.cx)+radius>=limits.half||pz+radius>=limits.front||
      pz-radius<=limits.front-limits.depth||py-height<=deck+.03)return
    const n=this.count++
    this.setMatrixAt(n,this.basis.makeScale(radius,height,radius).setPosition(px,py,pz))
    const density=fade*Math.min(1,age*10)*.45/(1+age*2.35)
    this.setColorAt(n,this.dye.setRGB(.116+.072*weight,density,angle))
  }
  flush(){
    this.visible=this.count>0
    if(this.visible)this.instanceMatrix.needsUpdate=this.instanceColor!.needsUpdate=true
  }
  override dispose(){
    this.geometry.dispose()
    this.material.dispose()
    super.dispose()
  }
}
