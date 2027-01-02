import {
  DynamicDrawUsage, InstancedMesh, Matrix4, MeshStandardMaterial, Vector3
} from 'three'
import {forgedLink} from './chains'
import type {P} from './ink'

const count=18, pitch=.145

/** Optical duplicate within the glass. Use the same forged bar as the live
 * chain. Pin the four eyes to the reflected, deforming skull, not to the
 * rigid centre. Keeping each tangent in its own quadrant prevents crossing
 * the eyes or swinging an end through the camera during the half turn. */
export class ReflectedChain extends InstancedMesh {
  private m=new Matrix4()
  private a=new Vector3()
  private b=new Vector3()
  private c=new Vector3()
  private pos=new Vector3()
  constructor(){
    super(forgedLink(),new MeshStandardMaterial({
      color:0x898989,vertexColors:true,metalness:.79,roughness:.265,envMapIntensity:1.21,
    }),4*count)
    this.instanceMatrix.setUsage(DynamicDrawUsage)
    this.frustumCulled=false
    this.visible=false
  }

  draw(anchors:readonly P[],load:number){
    const {a,b,c,pos,m}=this
    this.visible=true
    for(let i=0;i<4;i++){
      const side=i%2?1:-1, up=i<2?1:-1
      pos.fromArray(anchors[i])
      for(let j=0;j<count;j++){
        const angle=1.462-(.87-.13*load)*Math.exp(-.32*j)
        a.set(side*Math.cos(angle),up*Math.sin(angle),0)
        if(j%2)b.set(0,0,1)
        else b.set(-a.y,a.x,0)
        c.crossVectors(a,b)
        m.makeBasis(a,b,c).setPosition(pos).scale(c.setScalar(pitch))
        this.setMatrixAt(i*count+j,m)
        pos.addScaledVector(a,pitch)
      }
    }
    this.instanceMatrix.needsUpdate=true
  }
}
