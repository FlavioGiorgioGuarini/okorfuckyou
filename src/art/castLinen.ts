import {BufferGeometry,Float32BufferAttribute} from 'three'
import {ramp} from './castMotion'

const {sin,cos,PI}=Math
const width=26, height=16, stride=width+1
const plane=stride*(height+1)

/** Two faces joined by a folded hem, gathered under a fingertip. The free
 * corner follows the wrist late, then unfolds as the cloth loses tension. */
export class Linen extends BufferGeometry {
  private last=-1
  private motion=-1
  constructor(){
    super()
    const pos=new Float32BufferAttribute(plane*6,3)
    const colors=new Float32BufferAttribute(plane*6,3)
    const triangles:number[]=[]
    const quad=(a:number,b:number,c:number,d:number)=>triangles.push(a,b,c,c,d,a)
    for(let j=0;j<=height;j++){
      for(let i=0;i<=width;i++){
        const a=i+stride*j,b=a+plane
        const edge=Math.min(i,j,width-i,height-j)
        const light=edge===0?.31:edge===1?.71:edge===2?.139:.56+.037*sin(i*27+j*7)
        colors.setXYZ(a,light,light,light)
        colors.setXYZ(b,light*.82,light*.82,light*.82)
        if(i<width&&j<height){
          quad(a,a+1,a+stride+1,a+stride)
          quad(b,b+stride,b+stride+1,b+1)
        }
        if(i<width){
          if(!j)quad(a,b,b+1,a+1)
          if(j===height)quad(a,a+1,b+1,b)
        }
        if(j<height){
          if(!i)quad(a,a+stride,b+stride,b)
          if(i===width)quad(a,b,b+stride,a+stride)
        }
      }
    }
    this.setAttribute('position',pos)
    this.setAttribute('color',colors)
    this.setIndex(triangles)
    this.flex(0,1)
  }

  flex(time:number,amplitude:number){
    const t=Math.max(0,Math.min(.94,time))
    if(this.last===t&&(t===0||this.motion===amplitude))return
    this.last=t
    this.motion=amplitude
    const release=ramp(t,0,.26)
    const open=release*amplitude
    const rest=ramp(t,.56,.94)
    const pos=this.getAttribute('position')
    for(let j=0;j<=height;j++){
      const v=j/height,loose=1-v
      const shift=sin(14*t+v*3)*open*(1-rest)
      for(let i=0;i<=width;i++){
        const u=2*i/width-1
        const fold=9*u+1.6*v+shift
        const x=.113*u*(1-.64*v*(1-release))+.035*loose*shift
        const y=.238*(v-.59)+.013*u+.011*cos(PI*u)*v-.013*loose*sin(3*u+shift)
        const z=(.016*sin(fold)*(.4+loose)+.006*sin(2*fold)+.036*shift*loose*loose)*(1-.83*rest)
        const n=j*stride+i
        pos.setXYZ(n,x,y,z+.0017)
        pos.setXYZ(n+plane,x,y,z-.0017)
      }
    }
    pos.needsUpdate=true
    this.computeVertexNormals()
    this.computeBoundingBox()
    this.computeBoundingSphere()
  }
}
