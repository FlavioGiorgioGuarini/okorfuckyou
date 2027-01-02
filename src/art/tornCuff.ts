import {
  BufferAttribute,BufferGeometry,DoubleSide,DynamicDrawUsage,Mesh,ShaderMaterial,Vector3
} from 'three'
import {ramp} from './castMotion'

const {cos,sin,abs,exp,max,PI}=Math
const cols=15,rows=21,wrap=11,steps=8,edge=(rows-1)*cols
const ferrule=.049,band=.0105
// A staggered tear along the weft. Longer tongues have more intact warp.
const hem=[-.094,-.046,-.057,.029,.006,-.074,-.105,-.027,-.058,.002,.023,-.026,-.068,-.052,-.106]
const lengths=[.021,.013,.046,.032,.011,.029,.054,.018,.041,.015,.022,.037,.01]
const yarn=(rows+wrap)*cols
const fabricIndices=(rows-1+wrap)*(cols-1)*6
const center=new Vector3(),end=new Vector3(),along=new Vector3(),across=new Vector3(),out=new Vector3()
const a=new Vector3(),b=new Vector3()

function pattern(){
  const g=new BufferGeometry()
  const count=yarn+lengths.length*2*steps
  for(const name of ['position','normal','tint']){
    g.setAttribute(name,new BufferAttribute(new Float32Array(3*count),3).setUsage(DynamicDrawUsage))
  }
  const index:number[]=[]
  const weld=(l:number,r:number)=>{
    index.push(l,l+1,r,r,l+1,r+1)
  }
  for(let i=0;i<rows-1;i++)for(let j=0;j<cols-1;j++){
    weld(i*cols+j,(i+1)*cols+j)
  }
  // Fold over the far side of the rear ferrule. Both surfaces share a
  // single line of contact along the lowermost edge of the steel polygon.
  for(let i=0;i<wrap;i++)for(let j=0;j<cols-1;j++){
    weld((rows+i)*cols+j,i?(rows+i-1)*cols+j:j)
  }
  for(let j=0;j<lengths.length;j++){
    const root=yarn+2*j*steps
    index.push(edge+j+1,root+1,root)
    for(let k=0;k<steps-1;k++)weld(root+2*k,root+2*k+2)
  }
  g.setIndex(index)
  return g
}

function cotton(){
  const mat=new ShaderMaterial({
    side:DoubleSide,
    vertexShader:`
      attribute vec3 tint;
      varying vec3 n,f,eye;
      void main(){
        n=normal;f=tint;eye=cameraPosition-position;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 n,f,eye;
      float thread(float x){
        return sin(x)*(1.-smoothstep(1.2,3.2,fwidth(x)));
      }
      void main(){
        vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.);
        vec3 V=normalize(eye),L=normalize(vec3(-.25,.84,.49));
        float x=f.x,y=f.y;
        float warp=thread(133.*x+1.37*sin(32.*y)),weft=thread(y*636.+.9*sin(41.*x));
        float twill=thread(94.*x-213.*y);
        float hem=smoothstep(.72,.93,abs(x));
        float stitch=(1.-smoothstep(.017,.037,abs(abs(x)-.79)))*smoothstep(-.4,.15,thread(193.*y));
        float fibers=.116+.022*warp+.019*weft+.018*twill+.045*stitch;
        float dry=fibers*(1.-.52*hem)*(1.-.54*smoothstep(.02,.16,-y));
        // Broad soak, narrow wicking channels and wet highlights on folded crests.
        float wick=.078*sin(5.3*x+6.*y)+.045*sin(18.9*x-2.7*y)+.024*sin(41.*x+7.*y);
        float dye=f.z+.12*wick+.05*warp+.033*weft;
        float damp=smoothstep(.015,.22,dye);
        float red=smoothstep(.105,.32,dye);
        float highlight=pow(max(0.,dot(N,normalize(L+V))),19.)*(.018+.107*damp);
        float rim=pow(1.-clamp(dot(N,V),0.,1.),3.);
        vec3 stain=vec3(.183-.063*red,.003,.004)*(.92+.19*twill+wick);
        vec3 colour=mix(vec3(dry*(1.-.42*damp)),stain,red);
        gl_FragColor=vec4(colour*(.43+.75*max(0.,dot(N,L)))+highlight+.025*rim,1.);
      }`
  })
  mat.forceSinglePass=true
  return mat
}

/** World space, driven by impact time rather than frame deltas. A gathered
 * cuff straightens under the pull. After failure the hem swings independently
 * of the arm and a torsion wave runs from the pin to the loose yarn. */
export class TornCuff extends Mesh<BufferGeometry,ShaderMaterial>{
  constructor(){
    super(pattern(),cotton())
    this.name='Lembo_della_manica'
  }

  draw(t:number,calm:boolean,socket:Vector3,cuff:Vector3){
    const g=this.geometry,{position,tint}=g.attributes
    const release=ramp(t,.102,.164),free=max(t-.126,0),weight=calm?.43:1
    const decay=exp(-3.6*free)
    const swing=1.147*exp(-3.42*free)*(cos(6.7*free)+.51*sin(6.7*free))
    const turn=release*(.25+.75*weight)
    const wet=release*(.34+.31*(1-exp(-2.2*free)))
    const x=socket.x,y=socket.y-ferrule,z=socket.z-.136
    end.set(x-.316*sin(swing),y-.316*cos(swing),z-.021*weight*decay*sin(16*free))
    end.lerp(cuff,1-release)
    along.set(end.x-x,end.y-y,end.z-z)
    const length=along.length()
    along.divideScalar(length)
    across.set(-along.y,along.x,0).normalize()
    out.crossVectors(along,across)

    for(let i=0;i<wrap;i++){
      const angle=(i+1)*PI/18
      // An inscribed contact at the root and a small air gap between
      // the curved cotton and each of the 18 flat sides of the metal.
      const r=ferrule+.0016+.002*ramp(i,7,10)
      for(let j=0;j<cols;j++){
        const f=2*j/(cols-1)-1
        const at=(rows+i)*cols+j
        position.setXYZ(at,x+r*sin(angle),socket.y-r*cos(angle),z+band*f)
        tint.setXYZ(at,f,-.025*(i+1),-.34)
      }
    }

    for(let i=0;i<rows;i++){
      const u=i/(rows-1),bow=sin(PI*u),gather=ramp(u,0,.49)
      const wave=16*free-4.1*u,wind=turn*decay
      const fray=ramp(u,.53,.98)
      const twist=PI*.5*(1-gather)+turn*gather*(.23-.67*u)+wind*gather*(.76-.59*fray)*sin(wave)
      const width=band+gather*(.014+.027*release)
      const sweep=bow*turn*(.014*sin(PI*u*2.7+.3)+.038*decay*sin(wave))
      const pull=bow*(.041*(1-release)+.024*wind*sin(wave+1.6))
      const uneven=sin(15*u+.31)+.46*sin(32*u)
      center.set(x,y,z).addScaledVector(along,length*u)
        .addScaledVector(across,sweep).addScaledVector(out,-pull)
      for(let j=0;j<cols;j++){
        const at=i*cols+j,f=2*j/(cols-1)-1
        const edgeFold=release*gather*(1-.69*fray)*(.107*uneven+.06*sin(31*u+2*f))
        const widthAt=width*f*(1+edgeFold*abs(f)-.13*release*u*u)
        const pleat=.006*sin(7*f+u*5)+.0031*sin(17*f-4*u)+.0023*cos(22*f+u*9)
        const fold=gather*(pleat*release*(1+.4*wind*cos(wave))-.03*f*f*(1-release))
        const w=widthAt*cos(twist)-fold*sin(twist)
        const h=widthAt*sin(twist)+fold*cos(twist)
        const torn=length*hem[j]*release*ramp(u,.58,1)
        a.copy(center).addScaledVector(across,w).addScaledVector(out,h).addScaledVector(along,torn)
        position.setXYZ(at,a.x-out.x*h*(1-gather),a.y-out.y*h*(1-gather),a.z+(1-out.z)*h*(1-gather))
        const bleed=.11*sin(7*f-3*u)+.048*sin(19*f+u*4)+.065*f
        tint.setXYZ(at,f,u,wet+u-1+bleed)
      }
    }

    // Each surviving yarn grows from the actual torn edge as it separates.
    // Avoid a detached sprite and let the loose tip trail the turn.
    const unravel=ramp(t,.13,.224)
    g.setDrawRange(0,unravel>0?Infinity:fabricIndices)
    for(let j=0;j<lengths.length;j++){
      a.fromBufferAttribute(position,edge+j+1)
      for(let k=1;k<=steps;k++){
        const u=k/steps,at=yarn+2*(j*steps+k-1)
        const phase=3.12*j+5*u-18*free
        b.copy(a).addScaledVector(along,lengths[j]*unravel*u)
          .addScaledVector(across,.0016*sin(phase)*unravel*u*u)
          .addScaledVector(out,.0042*cos(phase*.75)*unravel*u)
        const width=.00069*(1-.83*u)*unravel*ramp(u,0,.39)
        for(let side=0;side<2;side++){
          const r=side?width:-width
          position.setXYZ(at+side,b.x+across.x*r,b.y+across.y*r,b.z)
          tint.setXYZ(at+side,(j+1)/7-1,1+u*lengths[j]*3,wet-.06*u)
        }
      }
    }
    position.needsUpdate=tint.needsUpdate=true
    g.computeVertexNormals()
  }
}
