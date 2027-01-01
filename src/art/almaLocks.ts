import {
  BufferAttribute,BufferGeometry,CatmullRomCurve3,DoubleSide,ShaderMaterial,Vector3
} from 'three'
import {mix,rng,smooth,type P} from './ink'

const {sin,cos,PI,abs,max,min}=Math
const TAU=PI*2
const rise=(x:number,l:number,h:number)=>smooth((x-l)/(h-l))

// Guide curves in millimetres. The weight of the fringe falls left, with
// a more open right temple and wet hair gathered behind the ear. Several
// bundles cross the part instead of tracing it to the hairline.
const fringe:[number,...P[]][]=[
  [8.4,[-31,78,40],[-24,81,59],[-21,65,84],[-40,51,80],[-57,35,65],[-65,3,44],[-72,-37,42],[-75,-94,32],[-64,-141,42]],
  [6.8,[-12,87,27],[-23,89,55],[-40,72,65],[-57,56,62],[-70,18,44],[-75,-32,37],[-79,-115,12],[-82,-173,24]],
  [9.5,[-38,73,3],[-51,86,33],[-69,61,50],[-80,34,32],[-77,-8,26],[-83,-72,30],[-82,-147,21]],
  [6.2,[-43,66,34],[-52,83,43],[-63,57,59],[-72,22,55],[-66,-17,62],[-73,-52,65],[-62,-108,52]],
  [5.1,[-19,71,49],[-26,61,83],[-43,44,79],[-51,18,74],[-55,-4,69],[-61,-43,60],[-57,-93,54]],
  [3.7,[-20,61,64],[-23,61,82],[-30,43,86],[-45,21,79],[-52,2,70],[-57,-29,66]],
  [3.5,[-45,62,43],[-55,63,69],[-66,39,61],[-73,3,47],[-77,-38,47],[-80,-101,57],[-76,-161,33]],
  [9.8,[-24,72,52],[-9,79,71],[16,71,80],[40,58,77],[59,42,61],[68,27,42],[74,17,14],[69,10,-16],[76,-83,-43]],
  [7.6,[-19,81,29],[3,94,58],[27,83,65],[45,65,67],[62,50,53],[70,32,31],[75,20,-7],[79,-9,-38],[74,-69,-42],[67,-163,-31]],
  [9.4,[-20,92,7],[12,105,24],[39,92,43],[61,67,48],[71,51,34],[79,21,2],[74,-3,-19],[81,-70,-25],[86,-151,-17]],
  [5.6,[-26,74,26],[-23,88,49],[-6,87,68],[17,76,80],[40,65,69],[62,54,60],[76,37,35],[74,12,16],[78,-15,-24]],
  [7.6,[7,87,21],[32,99,15],[54,87,32],[68,65,28],[78,42,19],[76,18,-6],[72,-19,-25],[77,-80,-23],[70,-167,-3]],
  [5.2,[-19,71,52],[-2,67,83],[13,60,87],[37,52,80],[53,34,72],[61,11,62],[64,-14,46],[72,-81,48]],
  [3.4,[14,70,43],[41,75,63],[55,47,63],[62,15,51],[60,-12,56],[68,-44,50],[67,-106,61],[56,-137,47]],
  [3.7,[5,72,63],[32,69,77],[46,52,77],[56,25,71],[61,3,61],[70,-52,33],[78,-94,21]],
  [2.4,[-24,76,59],[-10,74,78],[3,56,90],[21,47,89],[40,35,82],[47,15,73],[54,3,67]]
]

/** The GLB is never edited on disk. A continuous dark lining is buried
 * inside solid elliptical locks. Tangents follow the curve, roots inherit
 * Alma_head, ends inherit Alma_locks, and the shader adds the damped lag. */
export function wetLocks(){
  const rnd=rng(0x789fd5)
  const jitter=()=>rnd()*2-1
  const cap=56000
  const pos=new Float32Array(3*cap),norm=new Float32Array(3*cap),direction=new Float32Array(3*cap)
  const detail=new Float32Array(4*cap),joint=new Uint8Array(4*cap),weights=new Uint16Array(4*cap)
  const indices=new Uint16Array(6*cap)
  let count=0,written=0
  function vertex(p:Vector3,n:Vector3,t:Vector3,across:number,along:number,id:number,shade:number,loose:number){
    const i=count++
    pos[3*i]=p.x*.001;pos[3*i+1]=p.y*.001;pos[3*i+2]=p.z*.001
    n.toArray(norm,3*i);t.toArray(direction,3*i)
    detail[4*i]=across;detail[4*i+1]=along;detail[4*i+2]=id;detail[4*i+3]=shade
    const l=Math.round(65535*loose)
    joint[4*i+1]=2
    weights[4*i]=65535-l;weights[4*i+1]=l
  }
  function link(cols:number){
    for(let i=0;i<cols;i++){
      const a=count-cols*2+i,b=i===cols-1?a+1-cols:a+1
      indices[written++]=a;indices[written++]=b;indices[written++]=a+cols
      indices[written++]=b;indices[written++]=b+cols;indices[written++]=a+cols
    }
  }
  const p=new Vector3(),normal=new Vector3(),tangent=new Vector3(),u=new Vector3(),v=new Vector3()
  // Cross-sections of Alma_skin. The skull is deeper in back and much
  // fuller over the temples than the projection of an ellipsoid.
  const skull=[
    [-170,52,39,-63],[-45,65,84,-69],[-15,67.7,84,-81],[0,67,84,-85],
    [16,68.6,84.8,-89],[32,69.5,85,-91],[48,70.2,81,-89],[65,67,72,-81],
    [80,57,58,-67],[94,39,39,-49],[102,18,16,-24],[104,.1,-5,-6]
  ]
  const strips=104
  for(let j=0;j<=32;j++){
    const h=j/32
    for(let i=0;i<strips;i++){
      const theta=TAU*i/strips
      const x=sin(theta),z=cos(theta)
      const temple=5.8*Math.exp(-Math.pow((x+.646)/.193,2))
      const fringe=56.2-52*x*x+2.7*x-.9*cos(9*theta)+.73*sin(21*theta)-temple
      const hem=-103+17*sin(theta*18)+9*cos(theta*27)+6*cos(theta*4)
      const bottom=mix(hem,fringe,rise(z,-.49,.22))
      const y=mix(bottom,107.9,Math.sin(h*PI*.5))
      const level=y-3.9
      let r=0
      while(r<skull.length-2&&skull[r+1][0]<level)r++
      const lo=skull[r],hi=skull[r+1],f=(level-lo[0])/(hi[0]-lo[0])
      const w=mix(lo[1],hi[1],f),face=mix(lo[2],hi[2],f),back=mix(lo[3],hi[3],f)
      const fold=sin(theta*19+cos(theta*5.+y*.031)+sin(theta*2.-y*.04))
      // Roll the hairline into the forehead. The first row is *under*
      // the skin, the next rows fill the hollows beneath the loose locks.
      const tuck=rise(y-bottom,0,9)
      const cover=mix(-4.3,4.35+.68*fold,tuck)*(1-rise(level,98,104))
      const depth=mix(back,face,.603)+(.5-.103*z)*(face-back)*z
      p.set(x*(w+cover),y,depth+z*(cover+2.1*tuck))
      normal.set(x,max(0,(y-29)/77),z*.91).normalize()
      tangent.set(0,-1,0).addScaledVector(normal,normal.y).normalize()
      vertex(p,normal,tangent,0,h,-1,.48+.11*fold,.62*rise(y,18,-135))
    }
    if(j)link(strips)
  }

  type Guide=[number,...P[]]
  const guides:Guide[]=fringe.slice()
  // Backcomb the crown at alternating depths. The silhouette stays broken
  // at three quarters, with a tucked short layer and a heavy lower curtain.
  for(const d of [-1,1])for(let i=0;i<11;i++){
    const z=24-10*i+4*jitter(),r=7+rnd()*6
    const x=-20+9*jitter()+i*2.7
    const depth=105-.0052*z*z,reach=108+rnd()*81
    const final=73-11*(i/10)**2+5*jitter()
    guides.push([r,[x,depth-14,z],[x+jitter()*6,depth+6,z+8*jitter()],
      [d*(28+14*rnd()),depth+1,z+jitter()*13],[d*(57+7*jitter()),78+7*jitter(),z-2+10*jitter()],
      [d*(74+5*jitter()),41+9*jitter(),z-12+7*jitter()],
      [d*(75+6*jitter()),-8+8*jitter(),min(z-16,-21)+8*jitter()],
      [d*(74+6*jitter()),-62+9*jitter(),min(z-8,-22)+13*jitter()],
      [d*final,-reach*.8,min(z,-16)+8*jitter()],
      [d*(final-8+jitter()*8),-reach,min(z,-13)+17*jitter()]])
  }
  for(let i=0;i<12;i++){
    const x=-61+11*i+5*jitter(),z=-97+x*x*.0061
    guides.push([6+rnd()*6,[x*.37,89,-28],[x*.65,89,-62],[x*.84,48,z-6],[x,11,z-2],
      [x+6*jitter(),-64,z+5],[x+10*jitter(),-138+25*jitter(),z+19],[x+14*jitter(),-172+18*jitter(),z+20]])
  }
  const previous=new Vector3(),wide=new Vector3(),deep=new Vector3(),root=new Vector3()
  function sweep(guide:Guide,rank:number,hero=false){
    const [girth,...nodes]=guide
    const fine=rank>1
    const cols=fine?4:rank?6:9,rows=fine?18:rank?24:hero?43:30
    const size=rank===0?girth:rank===1?girth*(.24+.27*rnd()):.21+.53*rnd()
    const offset=rank?girth*(rank===1?.68:1.04)*jitter():0
    const id=rnd()*87,shine=.64+.63*rnd(),roll=1.6*jitter()
    const lift=rank===0?0:rank===1?2.7:3.2+rnd()*3
    const controls=nodes.map(([x,y,z],i)=>{
      const f=i/(nodes.length-1)
      const separate=rank?(fine?.94:.43):0
      const flutter=rise(f,.52,1)*separate
      return new Vector3(x+flutter*14*jitter(),y+flutter*23*jitter(),z+flutter*15*jitter())
    })
    const path=controls.map((point,i)=>{
      if(i===0||i===controls.length-1)return point
      const target=controls[i-1].clone().lerp(controls[i+1],.5)
      return point.clone().lerp(target,hero?.125:.188)
    })
    const line=new CatmullRomCurve3(path)
    line.arcLengthDivisions=rows*2
    const points=line.getSpacedPoints(rows)
    for(let j=0;j<=rows;j++){
      const h=j/rows,c=points[j]
      tangent.subVectors(points[min(j+1,rows)],points[max(j-1,0)]).normalize()
      normal.set(c.x*.016,max(c.y-22,0)*.014,c.z*.013).normalize()
      u.crossVectors(normal,tangent)
      if(u.lengthSq()<.001)u.set(1,0,0).addScaledVector(tangent,-tangent.x)
      u.normalize()
      if(j){
        if(u.dot(previous)<0)u.negate()
        previous.addScaledVector(tangent,-previous.dot(tangent)).normalize()
        u.lerp(previous,.51).normalize()
      }
      previous.copy(u)
      v.crossVectors(tangent,u).normalize()
      const outward=v.dot(normal)<0?-1:1
      const a=.46*sin(8*h+id)+.22*cos(14*h+id*.83)+roll*(h-.55)
      wide.copy(u).multiplyScalar(cos(a)).addScaledVector(v,sin(a))
      deep.copy(v).multiplyScalar(cos(a)).addScaledVector(u,-sin(a))
      const rootWeight=rise(h,0,.24)
      root.copy(c).addScaledVector(u,(offset+sin(11*h+id)*size*.31)*rootWeight)
        .addScaledVector(v,outward*(lift+.57*sin(9*h+id))*rootWeight)
      const pinch=.86+.19*sin(14*h+id)+.08*cos(23*h+.38*id)
      const broad=size*(.28+.72*rootWeight)*pinch*max(.007,1-rise(h,.57+.15*sin(id),1))
      const thickness=broad*(fine?.81:.37+.1*sin(6*h+id))
      const trail=rise(c.y,51,-119)*(.78+.18*sin(id))*rise(h,.12,.63)
      for(let k=0;k<cols;k++){
        const b=TAU*k/cols,ca=cos(b),sa=sin(b)
        p.copy(root).addScaledVector(wide,broad*ca).addScaledVector(deep,thickness*sa)
        normal.copy(wide).multiplyScalar(ca*thickness).addScaledVector(deep,sa*broad).normalize()
        vertex(p,normal,tangent,ca*size,h,id,shine,trail)
      }
      if(j)link(cols)
    }
  }
  for(const curve of guides){
    sweep(curve,0,fringe.includes(curve))
    sweep(curve,1)
    if(rnd()>.23)sweep(curve,1)
    for(let i=0;i<3;i++)sweep(curve,2)
  }
  // Wisps near the hairline are short and independently curved. They
  // leave the pupils readable through the whole recognition beat.
  for(let i=0;i<20;i++){
    const d=i%3?1:-1,x=-19+8*jitter(),length=21*rnd()
    sweep([4,[x,70,61],[x+4*d,70+jitter()*7,75],[x+19*d,62+jitter()*5,86],
      [x+31*d,41+jitter()*7,d>0?91:71],[x+40*d,18+length,d>0?86:64]],2)
  }
  const roots:Guide[]=[
    [5.1,[-35,73,34],[-43,74,63],[-52,60,67],[-64,39,63],[-70,10,49],[-72,-37,41]],
    [5.8,[-22,74,48],[-30,67,79],[-40,51,78],[-47,35,74],[-61,13,61]],
    [5.8,[-16,77,39],[-17,71,79],[-30,58,81],[-50,43,73],[-63,23,60]],
    [4.1,[7,77,30],[21,77,68],[42,62,70],[61,49,59],[70,29,39],[72,10,16]]
  ]
  for(const root of roots){
    sweep(root,0,true)
    sweep(root,2)
    sweep(root,2)
  }
  if(count>cap)throw Error('Capelli di Alma oltre il limite di vertici')
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new BufferAttribute(pos.subarray(0,count*3),3))
  geometry.setAttribute('normal',new BufferAttribute(norm.subarray(0,count*3),3))
  geometry.setAttribute('direction',new BufferAttribute(direction.subarray(0,count*3),3))
  geometry.setAttribute('lock',new BufferAttribute(detail.subarray(0,count*4),4))
  geometry.setAttribute('skinWeight',new BufferAttribute(weights.subarray(0,count*4),4,true))
  geometry.setAttribute('skinIndex',new BufferAttribute(joint.subarray(0,count*4),4))
  geometry.setIndex(new BufferAttribute(indices.subarray(0,written),1))
  geometry.computeBoundingSphere()
  return geometry
}

export function hairLight(){
  return new ShaderMaterial({
    side:DoubleSide,
    uniforms:{time:{value:0},calm:{value:1}},
    vertexShader:`
      #include <common>
      #include <skinning_pars_vertex>
      attribute vec3 direction;
      attribute vec4 lock;
      uniform float time,calm;
      varying vec3 normalView,strand,eye;
      varying vec4 lockData;
      void main(){
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        float d=skinWeight.y;
        float age=time-.079*d-.016*sin(lock.z);
        float lag=sin(age*29.)*exp(-max(0.,age)*6.7)*smoothstep(-.072,.048,age);
        float release=smoothstep(1.11,2.4,time)*(1.-smoothstep(3.1,4.52,time));
        transformed.x+=d*calm*(.0072*lag+.0018*sin(4.*age+lock.z)+.004*release);
        transformed.z+=d*calm*(.008*lag+.002*sin(3.3*age+lock.z)*release);
        normalView=normalMatrix*objectNormal;
        strand=normalMatrix*mat3(skinMatrix)*direction;
        vec4 mv=modelViewMatrix*vec4(transformed,1.);
        eye=-mv.xyz;
        gl_Position=projectionMatrix*mv;
        lockData=lock;
      }`,
    fragmentShader:`
      varying vec3 normalView,strand,eye;
      varying vec4 lockData;
      float lobe(vec3 T,vec3 H,float slope,float power){
        float c=dot(T,H)-slope;
        return exp(-power*c*c);
      }
      void main(){
        vec3 N=normalize(normalView),T=normalize(strand),V=normalize(eye);
        if(dot(N,V)<0.)N=-N;
        vec3 L=normalize(vec3(-.87,.71,.46)),R=normalize(vec3(.7,.41,-.54));
        float a=lockData.x,h=lockData.y,id=lockData.z;
        float width=fwidth(a);
        float warp=sin(h*15.+id)+.37*sin(h*31.+.1*id);
        float grain=sin(8.*a+warp+id)*(1.-smoothstep(.2,.8,width));
        grain+=.47*sin(19.*a+.4*warp+id)*(1.-smoothstep(.07,.31,width));
        float shadow=clamp(.19+.86*dot(N,L)+.53*dot(N,R),.16,1.14);
        float lining=step(id,-.5);
        float shade=lockData.w*(.013+.0031*grain+.0032*sin(id*4.6+h*10.2));
        float damp=.49+.33*sin(15.*h+id*11.)+.18*sin(22.*h+a*1.1);
        vec3 H=normalize(V+L);
        float oil=lobe(T,H,.061+.034*warp,78.)*pow(max(0.,dot(H,N)),5.);
        float rim=lobe(T,normalize(V+R),-.021,22.)*max(0.,dot(N,R));
        float sheen=(.039*oil+.051*rim)*(.26+.74*damp)*(.93+.22*grain);
        float level=.003+shade*shadow+sheen*(1.-lining);
        gl_FragColor=vec4(vec3(level),1.);
        #include <colorspace_fragment>
      }`
  })
}
