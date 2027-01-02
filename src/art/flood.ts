import {
  BufferAttribute,BufferGeometry,Color,DoubleSide,DynamicDrawUsage,Group,InstancedMesh,
  Matrix4,Mesh,Quaternion,ShaderMaterial,SphereGeometry,Vector3
} from 'three'
import {people} from '../story'
import type {WorldState} from '../world'
import {reactionTiming} from '../reactions'
import {ramp,type Player} from './castMotion'
import {servicePose} from './places'
import {filterGrip,filterGripRadius} from './castBay'

const {sin,cos,PI,max,min,exp}=Math
const seed=(i:number)=>{const a=sin(72.227*i+3.89)*1153.47;return a-Math.floor(a)}
const gravity=9.81,flight=.168
const rings=39,sides=13,folds=15,rows=21,particles=180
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
          vec4 p=instanceMatrix*vec4(position,1.);
          mat3 m=mat3(instanceMatrix);
          n=m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])));
          foam=vec2(.38,.93)*instanceColor.r;
          parcel=vec3(0.);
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
        float s=parcel.x*38.+parcel.y*73.;
        float a=parcel.z*68.;
        float eddy=sin(s+.75*sin(a*2.7))+.8*sin(s*2.37+a)+.48*cos(5.2*s-a*4.4);
        float bubbles=smoothstep(.57,1.42,eddy+.57*foam.x);
        float grey=.128+.37*edge+.72*glint+.38*lit*foam.x+.88*bubbles*lit;
        gl_FragColor=vec4(vec3(grey),foam.y*min(1.,.53+.42*edge+.36*foam.x+glint+.25*bubbles));
      }`
  })
}
function rag(){
  const material=new ShaderMaterial({
    side:DoubleSide,
    vertexShader:`
      attribute vec3 tint;
      varying vec3 n,f;
      void main(){
        n=normal;f=tint;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 n,f;
      void main(){
        vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.);
        float weave=.127+.012*cos(223.*f.x)+.019*sin(309.*f.y);
        float seam=1.-.53*smoothstep(.74,.97,abs(f.x));
        float wet=smoothstep(.52,.81,f.z+.12*sin(48.*f.x+f.y*9.));
        float light=.42+.53*max(0.,dot(N,normalize(vec3(-.25,.84,.49))));
        gl_FragColor=vec4(mix(vec3(weave*seam),vec3(.204,.004,.005),wet)*light,1.);
      }`
  })
  material.forceSinglePass=true
  return material
}

/** Dario's bypass opens under the sump. The leading wave reaches the
 * sleeve at the sound cue, then fragments fly independently of the fall. */
export class Flood extends Group{
  readonly surge=new Mesh(sheet(sides,rings,true),wash())
  readonly spray=new InstancedMesh(new SphereGeometry(1,7,5),this.surge.material,particles)
  readonly sleeve=new Mesh(sheet(folds,rows,false),rag())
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
    this.sleeve.name='Lembo_della_manica'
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
      if(p.y<deck+r)continue
      const scale=r*(1-ramp(dt,.54*life,life))
      v.set(dx,dy-gravity*dt,dz).normalize()
      q.setFromUnitVectors(up,v)
      w.set(scale,scale*(1+4.3*exp(-dt*11)),scale)
      transform.compose(p,q,w)
      this.spray.setMatrixAt(active++,transform)
    }
    this.spray.count=active
    this.spray.visible=active>0
    if(active)this.spray.instanceMatrix.needsUpdate=true
  }
  private tear(t:number,calm:boolean){
    const {position,tint}=this.sleeve.geometry.attributes
    const {p,grip,cuff}=this
    const loose=max(0,t-.11),pull=ramp(t,.102,.164),settle=ramp(t,.107,.416)
    const kick=sin(21*loose)*exp(-6*loose)*(calm?.054:.162)
    const spread=.045+.011*pull
    // The hem hooks under the rear ferrule. The wrist draws the cloth
    // tight, then the torn cotton snaps back and swings under its own weight.
    grip.z-=.137
    grip.y-=filterGripRadius+.013
    cuff.x+=(grip.x-.311-cuff.x)*pull
    cuff.y+=(grip.y-.137-cuff.y)*pull
    cuff.z+=(grip.z+.023-cuff.z)*pull
    cuff.x+=(grip.x+.009+kick-cuff.x)*settle
    cuff.y+=(grip.y-.357+.06*Math.abs(kick)-cuff.y)*settle
    cuff.z+=(grip.z+.036+.43*kick-cuff.z)*settle
    for(let j=0;j<folds;j++){
      const f=2*j/(folds-1)-1
      const fray=(.124*seed(j+113)-.064)*pull
      for(let i=0;i<rows;i++){
        const at=i*folds+j,u=i/(rows-1)
        const pinch=.54+.53*ramp(u,0,.4)
        const crease=sin(10*f+u*3.1)*.008+.004*sin(23*f-6*u)
        p.lerpVectors(grip,cuff,u+fray*ramp(u,.76,1))
        p.x+=f*spread*pinch+kick*u*(1-u)*2
        p.z+=crease+.042*f*(1-settle)+.042*u*(1-u)*sin(9*u+3*t)*pull
        p.y-=.14*(1-pull)*u*(1-u)
        position.setXYZ(at,p.x,p.y,p.z)
        tint.setXYZ(at,f,u,pull*(u+.19*seed(j+2)-.29*seed(at)))
      }
    }
    position.needsUpdate=tint.needsUpdate=true
    this.sleeve.geometry.computeVertexNormals()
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
    this.cuff.set(-.026,-.218,.076).applyQuaternion(elbowL.q).add(elbowL.p)
      .multiply(frame.scale).applyQuaternion(frame.quaternion).add(frame.position)
    this.wave(t,s.reduced)
    this.scatter(t,deck,s.reduced)
    this.tear(t,s.reduced)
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
