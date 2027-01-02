import {
  BufferAttribute,BufferGeometry,DynamicDrawUsage,Mesh,ShaderMaterial,Vector3
} from 'three'

import {drift} from './submerged'
import type {Rhythm} from './castPulse'

const {sin,cos,min,max,sqrt,PI}=Math
export const stations=41,sides=10
// Start, emission duration, time before breakup, yaw, elevation, throw, bore.
// At each contraction a broad sheet tears into a strand and two finer jets.
const pulses=[
  [0,.148,.176,0,.32,3.8,.022],
  [.011,.124,.143,-.18,.75,3.43,.011],
  [.029,.11,.162,.13,-.41,3.03,.012],
  [.087,.181,.137,-.09,-.36,2.38,.014],
  [.242,.155,.145,.12,-.07,2.65,.016],
  [.265,.108,.13,.23,.49,2.09,.009],
  [.421,.14,.121,-.07,-.73,1.56,.013],
  [.606,.289,.169,.026,-.66,.91,.01],
  [.824,.26,.159,-.087,-.81,.58,.008]
]
const length=stations*sides*pulses.length
const cross=Array.from({length:sides},(_,i)=>[cos(2*PI*i/sides),sin(2*PI*i/sides)])
const saturate=(t:number)=>min(1,max(0,t))


// Preserve the position at every measured instant. The harmonic mean
// suppresses overshoot at a reversal, even with irregular display frames.
function slope(a:number,b:number){
  return a*b>0?2*a*b/(a+b):0
}
function component(a:number,b:number,c:number,d:number,lo:number,dt:number,hi:number,t:number){
  const sec=c-b
  const p=lo>0?slope((b-a)*dt/lo,sec):sec
  const q=hi>0?slope((d-c)*dt/hi,sec):sec
  return b+t*(p+t*(3*sec-2*p-q+t*(p+q-2*sec)))
}
function interpolate(out:Vector3,samples:Vector3[],ia:number,ib:number,ic:number,id:number,lo:number,dt:number,hi:number,t:number){
  const a=samples[ia],b=samples[ib],c=samples[ic],d=samples[id]
  return out.set(
    component(a.x,b.x,c.x,d.x,lo,dt,hi,t),
    component(a.y,b.y,c.y,d.y,lo,dt,hi,t),
    component(a.z,b.z,c.z,d.z,lo,dt,hi,t))
}

// A short history of emitter positions. The travelling head of each jet
// retains its launch point while the tail still touches the moving body.
export class Flow extends Mesh<BufferGeometry,ShaderMaterial>{
  private readonly xyz=new BufferAttribute(new Float32Array(length*3),3).setUsage(DynamicDrawUsage)
  private readonly normals=new BufferAttribute(new Float32Array(length*3),3).setUsage(DynamicDrawUsage)
  private readonly origin=new Vector3()
  private readonly clock=new Float64Array(48)
  private readonly samples=Array.from(this.clock,()=>new Vector3())
  private readonly axis=new Vector3()
  private readonly directions=Array.from(this.clock,()=>new Vector3())
  private readonly centres=Array.from({length:stations},()=>new Vector3())
  private readonly widths=new Float64Array(stations)
  private readonly heights=new Float64Array(stations)
  private readonly right=new Vector3()
  private readonly tangent=new Vector3()
  private readonly normal=new Vector3()
  private cursor=-1
  constructor(){
    super(new BufferGeometry(),new ShaderMaterial({
      vertexShader:`
        varying vec3 vNormal,view;
        void main(){
          vNormal=normal;
          view=cameraPosition-position;
          gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec3 vNormal,view;
        void main(){
          vec3 n=normalize(vNormal),v=normalize(view);
          vec3 l=normalize(vec3(.48,.72,.44));
          float gloss=pow(max(0.,dot(n,normalize(v+l))),44.);
          float rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
          float transmission=.069+.24*max(0.,dot(n,l))+.19*rim;
          float strip=smoothstep(.954,.999,abs(dot(reflect(-v,n),normalize(vec3(.26,.65,.71)))));
          gloss+=.31*strip;
          gl_FragColor=vec4(transmission+.4*gloss,.0016+.33*gloss,.003+.33*gloss,1.);
        }`
    }))
    this.geometry.setAttribute('position',this.xyz)
    this.geometry.setAttribute('normal',this.normals)
    const indices:number[]=[]
    for(let i=0;i<length;i+=sides){
      if((i/sides+1)%stations===0)continue
      for(let j=0;j<sides;j++){
        const a=i+j,b=i+(j+1)%sides
        indices.push(a,b,a+sides,b,b+sides,a+sides)
      }
    }
    this.geometry.setIndex(indices)
    this.geometry.setDrawRange(0,0)
    this.frustumCulled=false
    this.name='Filamenti'
  }
  clearHistory(){
    this.cursor=-1
    this.geometry.setDrawRange(0,0)
  }
  private locate(when:number){
    const l=this.clock.length
    let index=this.cursor%l
    for(let j=1;j<=min(l-1,this.cursor);j++){
      const prior=(this.cursor-j)%l
      if(this.clock[prior]<=when){
        const dt=this.clock[index]-this.clock[prior]
        const alpha=saturate((when-this.clock[prior])/max(.00001,dt))
        const before=j<min(l-1,this.cursor)?(prior+l-1)%l:prior
        const after=j>1?(index+1)%l:index
        const lo=this.clock[prior]-this.clock[before],hi=this.clock[after]-this.clock[index]
        interpolate(this.axis,this.directions,before,prior,index,after,lo,dt,hi,alpha)
        return interpolate(this.origin,this.samples,before,prior,index,after,lo,dt,hi,alpha)
      }
      index=prior
    }
    this.axis.copy(this.directions[index])
    return this.origin.copy(this.samples[index])
  }
  // Match the section to the curved stream in space. Its tangent differs
  // from the direction at launch whenever the body is moving. Transport a
  // common frame along the stream so the narrow sheet cannot twist abruptly.
  private sweep(at:number,deck:number){
    const {centres,widths,heights,right,normal,tangent}=this
    for(let j=0;j<stations;j++){
      const lo=max(0,j-1),hi=min(stations-1,j+1)
      const point=centres[j],narrow=widths[j],wide=heights[j]
      tangent.subVectors(centres[hi],centres[lo])
      const ds=tangent.length()
      if(ds>1e-8)tangent.multiplyScalar(1/ds)
      else tangent.set(0,0,1)
      normal.crossVectors(tangent,right)
      if(normal.lengthSq()<1e-7){
        right.set(0,Math.abs(tangent.y)>.8?0:1,Math.abs(tangent.y)>.8?1:0)
        normal.crossVectors(tangent,right)
      }
      normal.normalize()
      right.crossVectors(normal,tangent)
      // Rounded lips near the head and the neck of a breaking jet.
      const tilt=(heights[lo]+widths[lo]-heights[hi]-widths[hi])/(2*max(.0001,ds))
      const inv=1/sqrt(1+tilt*tilt)
      const aspect=narrow>.000001?narrow/wide:1
      for(let i=0;i<sides;i++){
        const w=cross[i][0],h=cross[i][1]
        const u=w*narrow,v=h*wide
        this.xyz.setXYZ(at,
          point.x+right.x*u+normal.x*v,
          max(deck+.0006,point.y+right.y*u+normal.y*v),
          point.z+right.z*u+normal.z*v)
        const ny=h*aspect,scale=inv/sqrt(w*w+ny*ny)
        this.normals.setXYZ(at++,
          scale*(right.x*w+normal.x*ny)+tangent.x*tilt*inv,
          scale*(right.y*w+normal.y*ny)+tangent.y*tilt*inv,
          scale*(right.z*w+normal.z*ny)+tangent.z*tilt*inv)
      }
    }
    return at
  }
  draw(t:number,site:Vector3,yaw:number,side:number,force:number,fromMouth:boolean,deck:number,pitch=0,fan=1,beat?:Rhythm,submerged=false){
    const l=this.clock.length
    if(this.cursor<0||this.clock[this.cursor%l]!==t)this.cursor++
    this.samples[this.cursor%l].copy(site)
    // Do not rotate a detached section when the head or chest recoils.
    // Store a heading vector to interpolate continuously across +/- pi.
    this.directions[this.cursor%l].set(sin(yaw),pitch,cos(yaw))
    this.clock[this.cursor%l]=t
    let at=0
    const jets=beat?.jets??pulses
    for(let i=0;i<jets.length;i++){
      const [start,duration,life,swivel,rise,speed,radius]=jets[i]
      const age=t-start
      if(age<=.001||age>=duration+life)continue
      const first=max(0,age-duration),last=min(life,age)
      const k=fromMouth?.55:1
      for(let j=0;j<stations;j++){
        const u=j/(stations-1),dt=first+(last-first)*u
        const elapsed=age-dt,phase=elapsed/duration
        const launch=this.locate(t-dt)
        const turn=beat&&i<3?beat.reach*phase*phase:0
        const a=side*(1+turn+fan*(swivel+.097*sin(5*phase+i)))
        const sa=sin(a),ca=cos(a),length=Math.hypot(this.axis.x,this.axis.z)||1
        const s=(this.axis.x*ca+this.axis.z*sa)/length
        const c=(this.axis.z*ca-this.axis.x*sa)/length
        const vx=speed*force*(1-.41*phase)
        const surge=beat?Math.min(1.48,speed/(i<4?3.5:2.55)):1
        const vy=force*surge*(rise*fan+this.axis.y-.43*phase+.21*sin(7*phase+i))-(fromMouth?.47:0)
        const travel=submerged?drift(dt):dt
        const x=launch.x+travel*vx*s,z=launch.z+travel*vx*c
        const y=max(deck+.004,launch.y+dt*(vy-4.905*dt))
        const cap=saturate(phase*14)*saturate((1-phase)*9)
        const ripple=.84+.16*sin(phase*27+i)+.09*sin(phase*59+i)
        const breakUp=dt/life
        const neck=1-.71*breakUp*breakUp*(.5+.5*sin(37*phase+i*9))
        const r=radius*k*ripple*neck*sqrt(cap)*max(0,1-breakUp)**.61
        const sheet=1+fan*(i===0?.85:i===1?.37:.16)*sin(PI*u)*(.81+.19*sin(15*phase))
        if(j===0)this.right.set(c,0,-s)
        this.centres[j].set(x,y,z)
        this.widths[j]=r/sqrt(sheet)
        this.heights[j]=r*sheet
      }
      at=this.sweep(at,deck)
    }
    this.geometry.setDrawRange(0,at/(stations*sides)*(stations-1)*sides*6)
    if(at)this.xyz.needsUpdate=this.normals.needsUpdate=true
  }
  dispose(){
    this.geometry.dispose()
    this.material.dispose()
  }
}
