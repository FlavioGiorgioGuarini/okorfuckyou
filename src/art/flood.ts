import {
  BufferAttribute,BufferGeometry,Color,DynamicDrawUsage,Group,InstancedMesh,
  Matrix4,Mesh,Quaternion,ShaderMaterial,SphereGeometry,Vector3
} from 'three'
import {people} from '../story'
import type {WorldState} from '../world'
import {reactionTiming} from '../reactions'
import {ramp,type Player} from './castMotion'
import {servicePose} from './places'
import {TornCuff} from './tornCuff'
import {filterGrip} from './castBay'

const {sin,cos,PI,max,min,exp}=Math
const seed=(i:number)=>{const a=sin(72.227*i+3.89)*1153.47;return a-Math.floor(a)}
const gravity=9.81,flight=.168
const rings=39,sides=13,particles=180
const directions=Array.from({length:sides},(_,i)=>[cos(2*PI*i/sides),sin(2*PI*i/sides)])
const drops=Array.from({length:particles},(_,i)=>{
  const age=.478*(i/particles)**1.37
  const theta=PI*2*seed(i),speed=(1.61+seed(i+77)*2.09)*(1-age)
  return {age,dx:cos(theta)*speed*.93,dy:sin(theta)*speed*.81,
    dz:.21+seed(i+236)*1.71,r:.003+.009*seed(i+63),life:.309+.47*seed(i+511)}
})
const up=new Vector3(0,1,0)
const front=new Vector3(0,0,1)
function sheet(w:number,h:number,tube:boolean){
  const geometry=new BufferGeometry()
  for(const name of ['position','normal','tint']){
    const data=new BufferAttribute(new Float32Array(w*h*3),3).setUsage(DynamicDrawUsage)
    geometry.setAttribute(name,data)
  }
  const tri:number[]=[]
  for(let i=0;i<h-1;i++)for(let j=0;j<(tube?w:w-1);j++){
    const a=i*w+j,b=i*w+(j+1)%w
    tri.push(a,b,a+w,a+w,b,b+w)
  }
  geometry.setIndex(tri)
  return geometry
}

// Fresnel reflection from the white end of the tunnel. A single moving
// surface and its broken spray share the same achromatic highlight.
function wash(){
  return new ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec3 n,v,parcel;
      varying vec2 foam;
      #ifndef USE_INSTANCING
        attribute vec3 tint;
      #endif
      void main(){
        #ifdef USE_INSTANCING
          mat3 m=mat3(instanceMatrix);
          vec3 size2=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
          // A fast collision draws a thin tail behind the rounded head.
          // Transform the surface normal with the same taper and stretch.
          float k=.32*smoothstep(1.05,9.,size2.y/size2.x);
          float taper=1.+k*position.y;
          vec3 bead=position;
          bead.xz*=taper;
          vec3 curved=normal;
          curved.xz/=taper;
          curved.y-=k*(1.-position.y*position.y)/taper;
          vec4 p=instanceMatrix*vec4(bead,1.);
          n=m*(curved/size2);
          foam=vec2(.38,.93)*instanceColor.r;
          parcel=vec3(0.,0.,-1.);
        #else
          vec4 p=vec4(position,1.);
          n=normal;
          foam=tint.xy;
          parcel=vec3(position.yz,tint.z);
        #endif
        v=cameraPosition-p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 n,v,parcel;
      varying vec2 foam;
      void main(){
        vec3 N=normalize(n),V=normalize(v),L=normalize(vec3(.47,.67,-.39));
        float edge=pow(1.-clamp(dot(N,V),0.,1.),2.);
        float glint=pow(max(0.,dot(N,normalize(V+L))),25.);
        float lit=.43+.57*max(0.,dot(N,L));
        if(parcel.z<-.5){
          float bounce=pow(max(0.,dot(N,normalize(V-L))),10.);
          float shine=.65*edge+.86*glint+.33*bounce;
          gl_FragColor=vec4(vec3(.109+.27*lit+shine),foam.y*min(1.,.34+shine));
          return;
        }
        float s=parcel.x*38.+parcel.y*73.;
        float a=parcel.z*68.;
        float eddy=sin(s+.75*sin(a*2.7))+.8*sin(s*2.37+a)+.48*cos(5.2*s-a*4.4);
        float bubbles=smoothstep(.57,1.42,eddy+.57*foam.x);
        float grey=.128+.37*edge+.72*glint+.38*lit*foam.x+.88*bubbles*lit;
        gl_FragColor=vec4(vec3(grey),foam.y*min(1.,.53+.42*edge+.36*foam.x+glint+.25*bubbles));
      }`
  })
}
/** Dario's bypass opens under the sump. The leading wave reaches the
 * sleeve at the sound cue, then fragments fly independently of the fall. */
export class Flood extends Group{
  readonly surge=new Mesh(sheet(sides,rings,true),wash())
  readonly spray=new InstancedMesh(new SphereGeometry(1,12,8),this.surge.material,particles)
  readonly sleeve=new TornCuff()
  private readonly origin=new Vector3()
  private readonly impact=new Vector3()
  private readonly grip=new Vector3()
  private readonly cuff=new Vector3()
  private readonly last=new Vector3()
  private readonly launches=drops.map(()=>new Vector3())
  private readonly v=new Vector3()
  private readonly p=new Vector3()
  private readonly w=new Vector3()
  private readonly h=new Vector3()
  private readonly q=new Quaternion()
  private readonly transform=new Matrix4()
  private clock=-1
  constructor(){
    super()
    this.name='Piena_condotta'
    this.visible=false
    this.surge.name='Sfogo_del_filtro'
    this.spray.name='Schiuma'
    const light=new Color()
    for(let i=0;i<particles;i++)this.spray.setColorAt(i,light.setScalar(.68+.32*seed(i+793)))
    this.spray.instanceMatrix.setUsage(DynamicDrawUsage)
    this.spray.count=0
    for(const mesh of [this.surge,this.spray,this.sleeve]){
      mesh.frustumCulled=false
      this.add(mesh)
    }
  }
  private wave(t:number,calm:boolean){
    const g=this.surge.geometry,{position,tint}=g.attributes
    const head=min(1,1+t/flight),tail=max(0,(t-.32)/flight)
    this.surge.visible=head>tail
    if(!this.surge.visible)return
    // Sample the parabola between the lip and the moving upper arm.
    // Each ripple travels downstream with the water rather than in place.
    const v=this.v,w=this.w,h=this.h,p=this.p
    const drop=.5*gravity*flight*flight
    for(let i=0;i<rings;i++){
      const u=tail+(head-tail)*i/(rings-1),age=t+(1-u)*flight
      const gate=ramp(age,0,.043)*(1-ramp(age,.253,.32))
      const k=sin(age*43+u*1.6)+.45*sin(age*114)
      const depth=.083+.072*u+.018*k
      v.subVectors(this.impact,this.origin)
      p.copy(this.origin).addScaledVector(v,u)
      p.y+=drop*u*(1-u)
      v.y+=drop*(1-2*u)
      w.crossVectors(v,front).normalize()
      h.crossVectors(v,w).normalize()
      for(let j=0;j<sides;j++){
        const [c,s]=directions[j],at=i*sides+j
        const fold=sin(j*3.383+age*61)+.51*sin(j*6.766-age*143+u)
        const r=depth*(.72+.189*fold)*(.17+.83*gate)*(calm?.61:1)
        const x=c*r,y=s*r*(1.72-.56*u)
        position.setXYZ(at,p.x+x*w.x+y*h.x,p.y+x*w.y+y*h.y,p.z+x*w.z+y*h.z)
        tint.setXYZ(at,.1+.38*u+.51*ramp(fold,.41,1.35),gate*(calm?.62:1),age)
      }
    }
    position.needsUpdate=tint.needsUpdate=true
    g.computeVertexNormals()
  }
  private scatter(t:number,deck:number,calm:boolean){
    const {p,v,w,q,transform}=this
    let active=0
    for(let i=0;i<drops.length;i++){
      const {age,dx,dy,dz,r,life}=drops[i]
      if(t<age)break
      const launch=this.launches[i]
      // Reconstruct subframe origins on a missed frame. Seeking back or
      // entering on a fresh verdict cannot reuse another performance.
      if(this.clock<age){
        const f=this.clock<0?1:(age-this.clock)/(t-this.clock)
        launch.lerpVectors(this.last,this.impact,f)
      }
      const dt=t-age
      if(dt>=life||calm)continue
      p.copy(launch)
      p.x+=dx*dt
      p.y+=(dy-.5*gravity*dt)*dt
      p.z+=dz*dt
      const scale=r*(1-ramp(dt,.54*life,life))
      const length=scale*(1+4.3*exp(-dt*11))
      if(scale<1e-6||p.y<deck+length)continue
      v.set(dx,dy-gravity*dt,dz).normalize()
      q.setFromUnitVectors(up,v)
      w.set(scale,length,scale)
      transform.compose(p,q,w)
      this.spray.setMatrixAt(active++,transform)
    }
    this.spray.count=active
    this.spray.visible=active>0
    if(active)this.spray.instanceMatrix.needsUpdate=true
  }
  draw(actor:Player,s:WorldState,deck:number){
    const dead=people[s.stage].id==='V008'&&s.phase==='result'&&s.torn.includes(s.stage)
    const t=dead?(s.shotAge??s.progress*3.5)-reactionTiming(s.stage,true):-1
    this.visible=t>-flight
    if(!this.visible){this.clock=-1;return}
    if(t<this.clock)this.clock=-1
    const valve=servicePose(s)
    this.origin.set(valve.x+.061,valve.y-.915,valve.z-.577)
    this.grip.copy(filterGrip(s))
    const {upperL,elbowL}=actor.joints
    const {frame}=actor
    this.impact.lerpVectors(upperL.p,elbowL.p,.47).multiply(frame.scale)
      .applyQuaternion(frame.quaternion).add(frame.position)
    this.impact.x+=.078
    this.impact.y+=.055
    this.impact.z+=.014
    // The hem starts on the rear seam of the rolled cuff. Its binding
    // is in forearm space, so pronating the wrist cannot slip the tear.
    this.cuff.set(-.0266,-.2181051,.0761).applyQuaternion(elbowL.q).add(elbowL.p)
      .multiply(frame.scale).applyQuaternion(frame.quaternion).add(frame.position)
    this.wave(t,s.reduced)
    this.scatter(t,deck,s.reduced)
    this.sleeve.draw(t,s.reduced,this.grip,this.cuff)
    this.last.copy(this.impact)
    this.clock=t
  }
  dispose(){
    this.spray.dispose()
    this.spray.geometry.dispose()
    this.surge.geometry.dispose()
    this.surge.material.dispose()
    this.sleeve.geometry.dispose()
    this.sleeve.material.dispose()
  }
}
