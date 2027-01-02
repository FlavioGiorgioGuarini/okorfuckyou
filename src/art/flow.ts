import {
  BufferAttribute,BufferGeometry,DynamicDrawUsage,Mesh,ShaderMaterial,Vector3
} from 'three'

import type {Rhythm} from './castPulse'

const {sin,cos,min,max,sqrt,PI}=Math
const stations=21,sides=7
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
          float transmission=.10+.22*max(0.,dot(n,l))+.15*rim;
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
        const alpha=saturate((when-this.clock[prior])/max(.00001,this.clock[index]-this.clock[prior]))
        this.axis.lerpVectors(this.directions[prior],this.directions[index],alpha)
        return this.origin.lerpVectors(this.samples[prior],this.samples[index],alpha)
      }
      index=prior
    }
    this.axis.copy(this.directions[index])
    return this.origin.copy(this.samples[index])
  }
  draw(t:number,site:Vector3,yaw:number,side:number,force:number,fromMouth:boolean,deck:number,pitch=0,fan=1,beat?:Rhythm){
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
        const slope=(vy-9.81*dt)/vx,ny=1/sqrt(1+slope*slope),nx=-slope*ny
        const x=launch.x+dt*vx*s,z=launch.z+dt*vx*c
        const y=max(deck+.004,launch.y+dt*(vy-4.905*dt))
        const cap=saturate(phase*14)*saturate((1-phase)*9)
        const ripple=.84+.16*sin(phase*27+i)+.09*sin(phase*59+i)
        const breakUp=dt/life
        const neck=1-.71*breakUp*breakUp*(.5+.5*sin(37*phase+i*9))
        const r=radius*k*ripple*neck*sqrt(cap)*max(0,1-breakUp)**.61
        const sheet=1+fan*(i===0?.85:i===1?.37:.16)*sin(PI*u)*(.81+.19*sin(15*phase))
        const root=sqrt(sheet),narrow=r/root,wide=r*sheet
        for(const [w,h] of cross){
          // A high-pressure impact opens into a thin ragged fan. As pressure
          // falls, surface tension draws the remaining streams into threads.
          const lateral=narrow*w,vertical=wide*h
          this.xyz.setXYZ(at,x+c*lateral+s*nx*vertical,y+ny*vertical,z-s*lateral+c*nx*vertical)
          this.normals.setXYZ(at++,c*w*sheet+s*nx*h/root,ny*h/root,-s*w*sheet+c*nx*h/root)
        }
      }
    }
    this.geometry.setDrawRange(0,at/(stations*sides)*(stations-1)*sides*6)
    if(at)this.xyz.needsUpdate=this.normals.needsUpdate=true
  }
  dispose(){
    this.geometry.dispose()
    this.material.dispose()
  }
}
