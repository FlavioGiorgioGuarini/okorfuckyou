import {
  CubicBezierCurve3,TubeGeometry,PlaneGeometry,BoxGeometry,BufferAttribute,BufferGeometry,CylinderGeometry,Group,InstancedMesh,
  Mesh,MeshBasicMaterial,MeshStandardMaterial,Quaternion,SphereGeometry,Vector3,
  Color,Matrix4,DynamicDrawUsage,type PerspectiveCamera
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {ramp,span,type Player,type Pose} from './castMotion'

const {min,max,sin,cos,PI}=Math
const center=-2.815,start=-5.97,wall=-6.7155
const rise=.222,run=.545
const outlet=new Vector3(-3.402,2.284,-4.112)
const direction=new Vector3(.208,-.014,-.978).normalize()
const footZ=start+.373
const up=new Vector3(0,1,0)
const aim=new Vector3()
const drive=(t:number)=>ramp(t,.095,.799)+ramp(t,.81,1.52)
const lift=(t:number)=>ramp(t,.389,.685)+ramp(t,.966,1.255)

// The leading shoe clears the steel nosing before the hips load that rung.
// The trailing shoe then passes it and the leader settles on the upper step.
// The offsets go into the leg solver, so the shoe, knee and hip stay linked.
export function samiraStep(t:number,d:number,foot:Vector3,height:number){
  const first=d<0
  const forward=first?ramp(t,.227,.526)+ramp(t,1.168,1.531):2*ramp(t,.645,1.113)
  const elevation=first?ramp(t,.103,.257)+ramp(t,1.14,1.254):ramp(t,.554,.662)+ramp(t,.698,.876)
  const spring=first?span(t,.117,.26,.379,.542)+span(t,1.14,1.26,1.295,1.536):
    span(t,.554,.742,.944,1.134)
  foot.x=d*.105
  foot.z=run*(forward-drive(t))/height
  foot.y=.093+(rise*(elevation-lift(t))+.095*spring)/height
}

export function samiraPose(p:Pose,u:number,dead:boolean,result:boolean,deck:number){
  const escape=result&&!dead,t=escape?u:-2
  const calm=p.quiet??1
  const call=.033*sin(p.t*3.1)
  const push=dead?ramp(u,-.217,-.001):0
  const catchBreath=dead?span(u,-.32,-.185,-.133,.06):0
  const recoil=dead?span(u,-.002,.172,.181,.49):0
  const sink=dead?ramp(u,.097,.933):0
  const stagger=span(t,.11,.44,.536,.804)-span(t,.598,.894,1.06,1.26)
  const turn=span(t,.13,.4,.928,1.435)
  const stop=dead?ramp(u,.285,.793):0
  p.x=center
  p.z=start+run*drive(t)-.195*push+.096*recoil+.198*sink
  p.yaw=0
  p.floor=deck+rise*lift(t)
  p.shaft=t
  p.shift=-.211+.53*stagger+.37*recoil-.18*sink
  p.lean=.086+.112*turn+.144*catchBreath-.466*push+.336*recoil+.937*sink
  p.look=.28+.176*catchBreath-.243*push+.312*recoil-.19*turn+.23*stagger+.272*sink
  p.tilt=.076-.103*stagger-.246*recoil+.243*sink
  p.roll=.061*stagger-.144*recoil-.078*sink
  p.dip=.012+call*(1-push)+.177*turn-.123*push-.17*recoil+.789*sink-.152*ramp(t,1.13,1.593)
  p.torsion=.158*turn-.085*recoil+.117*sink
  p.collapse=.052+.041*turn+.296*sink
  p.lateral=-1
  p.gesture=.886-.37*catchBreath-.4*push+.203*recoil-.354*sink-.506*turn
  p.spare=.386+.219*catchBreath+.114*recoil-.41*sink+.441*turn
  p.extend=.164+.27*turn+.177*recoil
  p.flinch=.27*recoil*calm
  p.breath=(1-stop)*(1+.36*turn)*(1-push)
  p.exhausted=stop
  p.brace=.157
  p.hold=0
  p.quiet=calm*(1-push)
}

export function samiraLens(camera:PerspectiveCamera,actor:Player,u:number,dead:boolean){
  const opening=dead?ramp(u,-.09,.335):ramp(u,.715,1.286)
  actor.joints.head.bone.localToWorld(aim.set(0,.068,.071))
  camera.position.copy(aim)
  camera.position.x+=dead?1.034-.507*opening:1.55-.76*opening
  camera.position.y+=dead?.229+.096*opening:1.05-.775*opening
  camera.position.z+=dead?1.894+.034*opening:2.328-.22*opening
  camera.lookAt(aim)
  camera.rotateZ(dead?.051*opening:-.025)
  camera.updateProjectionMatrix()
  const a=camera.projectionMatrix.elements
  const focal=dead?1.462+.389*opening:.774+.977*opening
  a[0]*=focal;a[5]*=focal
  a[8]=dead?.103-.142*opening:-.151
  a[9]=dead?-.273+.102*opening:-.494+.251*opening
}

// Separate steel risers and serrated treads. The top of each tread is the
// very height used in the leg solver above. The discharge pipe does not
// extend into the outer rail's swept volume even on its widest coupling.
function installation(){
  const parts:BufferGeometry[]=[]
  function part(g:BufferGeometry,l:number){
    const p=g.attributes.position
    const a=new BufferAttribute(new Float32Array(p.count*3),3)
    for(let i=0;i<p.count;i++){
      const c=l*(.94+.107*sin(43*p.getY(i)+1.4*cos(78*p.getX(i))))
      a.setXYZ(i,c,c,c)
    }
    g.setAttribute('color',a)
    parts.push(g)
  }
  function beam(x:number,y:number,z:number,w:number,h:number,b:number,l:number){
    part(new BoxGeometry(w,h,b).translate(x,y,z),l)
  }
  const cap=footZ+2*run
  for(let i=0;i<2;i++){
    const front=footZ+i*run,y=(i+1)*rise
    for(let j=0;j<12;j++){
      beam(center,y-.018,front+(j+.5)*run/12,1.001,.036,.035,j===0?.34:.145)
    }
    for(const d of [-1,1]){
      const x=center+d*.542
      beam(x,y-.07,front+run*.5,.083,.14,run,.18)
      beam(x,(y-.14)*.5,front+.029,.076,y-.14,.058,.092)
      part(new CylinderGeometry(.019,.019,.016,8).rotateX(PI/2).translate(x,y-.066,front-.008),.41)
    }
  }
  // The handrails are short so the actor's arms can open over them.
  for(const d of [-1,1]){
    const x=center+d*.542
    for(let i=0;i<2;i++){
      const y=rise*(1+i),z=footZ+.068+i*(2*run-.136)
      part(new CylinderGeometry(.032,.032,.822,12).translate(x,y+.411,z),.183)
      part(new CylinderGeometry(.041,.041,.046,12).translate(x,y+.023,z),.341)
    }
    const a=Math.atan2(rise,2*run-.136)
    part(new CylinderGeometry(.038,.038,Math.hypot(rise,2*run-.136)+.1,14)
      .rotateX(PI/2-a).translate(x,.822+1.5*rise,cap-run),.295)
  }
  const end=outlet.clone().addScaledVector(direction,-.34)
  const base=end.clone().setY(0).addScaledVector(direction,-.314)
  base.y=0
  const toe=base.clone().setY(1.947)
  part(new CylinderGeometry(.124,.124,toe.y,18).translate(base.x,toe.y*.5,base.z),.14)
  part(new TubeGeometry(new CubicBezierCurve3(toe,toe.clone().addScaledVector(up,.19),
    end.clone().addScaledVector(direction,-.194),end),9,.124,18),.144)
  for(const y of [.05,.737,.8,1.795]){
    part(new CylinderGeometry(.139,.139,.058,20).translate(base.x,y,base.z),.334)
  }
  const turn=new Quaternion().setFromUnitVectors(up,direction)
  const band=new Vector3()
  for(const [distance,width,r,l] of [[-.17,.34,.124,.173],[-.261,.047,.177,.217],
      [-.201,.044,.177,.224],[-.108,.039,.132,.376],[-.021,.038,.143,.395],
      [.001,.002,.112,.008]]){
    band.copy(outlet).addScaledVector(direction,distance)
    part(new CylinderGeometry(r,r,width,24).applyQuaternion(turn).translate(...band.toArray()),l)
  }
  for(let i=0;i<10;i++){
    const angle=i*PI/5
    band.set(.151*cos(angle),-.18,.151*sin(angle)).applyQuaternion(turn).add(outlet)
    part(new CylinderGeometry(.015,.015,.029,6).applyQuaternion(turn).translate(...band.toArray()),.453)
  }
  beam(center,1.807,wall-.0755,1.663,3.614,.15,.089)
  // Cast bosses run along the two faces outside the impact area.
  for(const d of [-1,1]){
    const x=center+d*.787
    beam(x,1.807,wall+.017,.07,3.614,.034,.137)
    for(let j=0;j<8;j++){
      const y=.161+j*.464
      part(new CylinderGeometry(.021,.021,.015,8).rotateX(PI/2).translate(x,y,wall+.0415),.355)
    }
  }
  const stock=mergeGeometries(parts)
  for(const g of parts)g.dispose()
  return stock
}

// Runoff under the bolt holes, broken casting seams, dried wash and small
// aggregate. The random field is local to this pour of concrete.
function concrete(){
  let seed=414
  function noise(){return (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296}
  const g=new PlaneGeometry(1.663,3.614,52,112)
  const v=g.attributes.position
  const a=new BufferAttribute(new Float32Array(v.count*3),3)
  for(let i=0;i<v.count;i++){
    const x=v.getX(i),y=v.getY(i)
    const streak=.049*cos(51*x+.48*sin(6*y))+.018*cos(18*x+1.3*y)
    const seam=i%53===1||i%53===51||i%53===26||Math.floor(i/53)%28===0
    const wet=1-.46*ramp(y,.04,-1.47)
    const c=max(.029,wet*(.172+streak+.173*noise()**3)*(.36+.64*Number(!seam)))
    a.setXYZ(i,c,c,c)
  }
  g.setAttribute('color',a)
  g.translate(center,1.807,wall)
  return g
}

const unit=(n:number)=>{const a=sin(71.37*n+11.03)*8132;return a-Math.floor(a)}
const drops=Array.from({length:104},(_,n)=>[unit(n),unit(n+104),unit(n+208),unit(n+312)])

const mist=Array.from({length:132},(_,i)=>[unit(i+495),unit(i+627),unit(i+759),unit(i+891)])
const right=new Vector3().crossVectors(direction,up).normalize()
const bank=new Vector3().crossVectors(right,direction).normalize()
const sides=18,rings=36
function plume(){
  const g=new CylinderGeometry(1,1,1,sides,rings,true)
  const p=g.attributes.position
  if(p instanceof BufferAttribute)p.setUsage(DynamicDrawUsage)
  g.setAttribute('color',new BufferAttribute(new Float32Array(4*p.count),4).setUsage(DynamicDrawUsage))
  return g
}

// A contact print on the porous wall. The upper, glancing side of the
// impact atomises. On the lower side the wet patch follows her descent.
function transfer(){
  const g=new BufferGeometry()
  const positions=[],colors=[],indices=[]
  const n=78
  for(let i=0;i<=n;i++){
    const t=i/n,s=2*t-1
    const width=Math.sqrt(1-s*s)
    const x=.051*sin(7*t)+.096*t*t-.052*s
    const y=.17-.492*t
    const r=width*(.122+.045*sin(t*4.44)+.023*sin(13*t))
    for(let j=0;j<7;j++){
      const side=j/3-1,k=i*7+j
      const edge=side**4
      const radius=r*(.91+edge*(.23*sin(39*t+side)+.44*unit(k)))
      const c=(.083+.066*unit(k+7)+.035*sin(26*t+j))*(1+.75*edge)
      positions.push(x+radius*side,y+.007*unit(k+28),.000075*(unit(k+34)+1))
      colors.push(c,.001,.003)
      if(i<n&&j<6)indices.push(k,k+7,k+1,k+7,k+8,k+1)
    }
  }
  g.setIndex(indices)
  g.setAttribute('position',new BufferAttribute(new Float32Array(positions),3))
  g.setAttribute('color',new BufferAttribute(new Float32Array(colors),3))
  g.computeVertexNormals()
  return g
}

export class SamiraShaft extends Group{
  readonly step=new Mesh(installation(),new MeshStandardMaterial({
    vertexColors:true,metalness:.48,roughness:.43,transparent:true
  }))
  readonly concrete=new Mesh(concrete(),new MeshStandardMaterial({
    vertexColors:true,roughness:.89,transparent:true
  }))
  private readonly bead=new SphereGeometry(1,9,6)
  readonly jet=new Mesh(plume(),new MeshBasicMaterial({
    vertexColors:true,transparent:true,depthWrite:false
  }))
  readonly smear=new Mesh(transfer(),new MeshStandardMaterial({
    vertexColors:true,transparent:true,roughness:.43
  }))
  readonly water=new InstancedMesh(this.bead,new MeshBasicMaterial({
    transparent:true,depthWrite:false
  }),mist.length+drops.length)
  readonly print=new InstancedMesh(this.bead,new MeshStandardMaterial({
    transparent:true,roughness:.42
  }),153)
  private readonly tint=new Color()
  private readonly transform=new Matrix4()
  private readonly q=new Quaternion()
  private readonly size=new Vector3()
  private readonly point=new Vector3()
  private readonly velocity=new Vector3()
  constructor(){
    super()
    this.name='Samira · vano di servizio'
    this.concrete.name='Parete di cemento'
    this.step.name='Scaletta · due gradini'
    this.jet.name='Sfiato · getto'
    this.water.name='Sfiato · schiuma'
    this.smear.name='Impronta della spalla'
    this.smear.position.set(-2.647,2.218,wall+.00012)
    this.jet.frustumCulled=false
    this.jet.renderOrder=1
    this.water.renderOrder=2
    this.print.name='Sangue sul cemento'
    for(const group of [this.water,this.print]){
      group.instanceMatrix.setUsage(DynamicDrawUsage)
      group.frustumCulled=false
      group.setColorAt(0,this.tint)
      group.count=0
    }
    this.add(this.concrete,this.step,this.jet,this.water,this.smear,this.print)
  }
  private beadAt(target:InstancedMesh,x:number,y:number,z:number){
    const i=target.count++
    this.size.set(x,y,z)
    target.setMatrixAt(i,this.transform.compose(this.point,this.q,this.size))
    target.setColorAt(i,this.tint)
  }
  // A single corrugated, translucent sheet. The bright fronts of the
  // ripples move down the bore with the foam and break apart at impact.
  private spray(u:number,depth:number,quiet:boolean){
    const exit=ramp(u,.167,.361),reach=ramp(u,-.362,-.206)
    const pressure=quiet?.52:1
    const path=(outlet.z-depth)/(-direction.z)
    if(reach>exit){
      const drive=pressure*span(u,-.362,-.206,.167,.361)
      this.jet.visible=true
      const {position,color}=this.jet.geometry.attributes
      for(let i=0;i<=rings;i++){
        const t=reach-(reach-exit)*i/rings
        const wave=17*(path*t-10.4*u)
        const sag=.079*t*t+.052*t*exit
        const r=(.092+.101*t+.019*t*sin(wave))*drive
        for(let j=0;j<=sides;j++){
          const a=2*PI*j/sides,k=i*(sides+1)+j
          const roll=sin(4*a+.267*wave+1.5*sin(2*a+.19*wave))
          const froth=cos(7*a+.411*wave+roll+1.2*sin(3*a+.834*wave))
          const radius=r*(1+t*(.26*roll+.235*froth))
          const light=.375+.13*roll+.24*froth+.147*cos(a)
          const opacity=.32+.16*froth+.094*roll+.076*sin(wave)
          this.point.copy(outlet).addScaledVector(direction,path*t)
            .addScaledVector(right,sin(a)*radius)
            .addScaledVector(bank,cos(a)*radius-sag)
          position.setXYZ(k,this.point.x,this.point.y,this.point.z)
          color.setXYZW(k,light,light,light,Math.max(.06,opacity))
        }
      }
      position.needsUpdate=color.needsUpdate=true
      // The moving sheath detaches into droplets at different speeds.
      for(let i=0;i<(quiet?88:mist.length);i++){
        const [a,b,c,k]=mist[i]
        const flight=a+u*(8.7+4.4*b)/path
        const t=exit+(reach-exit)*(flight-Math.floor(flight))
        const phi=2*PI*c+.291*t
        const r=(.072+.019*b+t*(.033+.218*k*k))*drive
        this.point.copy(outlet).addScaledVector(direction,t*path)
          .addScaledVector(right,r*sin(phi))
          .addScaledVector(bank,r*cos(phi)-.107*t*t)
        this.velocity.copy(direction).addScaledVector(right,.15*sin(phi)*k)
          .addScaledVector(bank,.15*cos(phi)*k-.086*t)
        this.q.setFromUnitVectors(up,this.velocity.normalize())
        const size=(.004+.014*a*a+.008*t)*drive
        this.tint.setScalar(.32+.68*b)
        this.beadAt(this.water,size,size*(1.17+2.35*k),size*.87)
      }
    }
    if(quiet)return
    for(const [a,b,c,k] of drops){
      const t=u+.201-a*.519
      if(t<=0||t>=.608)continue
      const x=-2.966+(b-.5)*t*2.9,y=2.174+(c-.31)*t*2.69-4.905*t*t
      if(y<.03||x< -3.72)continue
      const born=u-t
      const z=-5.52-.565*ramp(born,-.202,0)+.33*ramp(born,.008,.174)+t*(.4+1.6*k)
      this.point.set(x,y,z)
      this.velocity.set((b-.5)*2.9,(c-.31)*2.69-9.81*t,.4+1.6*k)
      this.q.setFromUnitVectors(up,this.velocity.normalize())
      const r=(.003+.014*b*b)*span(t,0,.043,.322,.608)
      this.tint.setScalar(.385+.593*k)
      this.beadAt(this.water,r,r*(1.32+4.1*t),r)
    }
  }
  private stain(u:number){
    const touch=ramp(u,.007,.111)
    const slide=ramp(u,.082,.57)
    this.smear.visible=true
    this.smear.scale.set(touch,touch*(.48+.52*slide),1)
    for(let i=0;i<drops.length;i++){
      const [a,b,c,k]=drops[i]
      // The spray is concentrated along an oblique fan above her shoulder.
      // Remaining drops scatter along the ragged contact print.
      const fan=i%5!==0
      const x=-2.647+(fan?.059+.424*a*a+.093*(b-.58):.338*(b-.38))
      const y=2.218+(fan?.413*a+.593*(b-.53)*(.29+.85*a):.551*(a-.6))
      const blood=ramp(u,.007+.059*a,.058+.089*a)
      if(!blood)continue
      const r=blood*(.003+.013*c**3+.021*(1-a)**3)
      this.point.set(x,y,wall+.00042+.000061*k)
      const angle=fan?-.73+.41*(c-.6):.028*sin(14*a)
      this.q.set(0,0,sin(angle*.5),cos(angle*.5))
      this.tint.setRGB(.113+.194*k,.001,.005)
      this.beadAt(this.print,r*.79,r*(1+.69*b*b),.00013)
    }
    // A few heavier beads pick up fluid from the contact patch. Their
    // tracks wander around the aggregate and end in a swollen drop.
    this.q.identity()
    for(let i=0;i<9;i++){
      const [a,b,c,k]=drops[5*i]
      const x=-2.719+.039*i+.023*(a-.5)
      const y=2.061+.091*b+.168*(i/8)**5
      const length=(.269+.894*k*k)*ramp(u,.16+.244*b,1.51-.502*a)
      if(length<.001)continue
      this.tint.setRGB(.098+.104*c,.001,.004)
      const w=.002+.007*k
      for(let j=0;j<4;j++){
        this.point.set(x+.17*w*sin(j+b*9),y-length*(.125+.25*j),wall+.00073)
        this.beadAt(this.print,w*(1+.223*sin(17*c+j)),.168*length,.00021)
      }
      this.point.y=y-length
      this.beadAt(this.print,1.49*w,1.94*w,.00027)
    }
  }
  draw(actor:Player,p:Pose,deck:number,u:number,dead:boolean,item:Mesh,reduced=false){
    this.visible=p.opacity>.01
    item.scale.setScalar(.76)
    const b=actor.joints.ribcage,f=actor.frame
    item.position.set(-.018,.268,.144).applyQuaternion(b.q).add(b.p)
      .multiply(f.scale).applyQuaternion(f.quaternion).add(f.position)
    item.quaternion.copy(f.quaternion).multiply(b.q)
    item.rotateZ(.038*sin(p.t*4.44))
    this.position.y=deck
    this.step.material.opacity=this.concrete.material.opacity=p.opacity
    this.jet.visible=this.smear.visible=false
    this.jet.material.opacity=this.smear.material.opacity=p.opacity
    this.water.material.opacity=.53*p.opacity
    this.print.material.opacity=p.opacity
    this.water.count=this.print.count=0
    if(dead){
      if(u>-.362&&u<.937)this.spray(u,item.position.z+.048,reduced)
      if(!reduced&&u>.007)this.stain(u)
    }
    for(const spray of [this.water,this.print]){
      spray.visible=spray.count>0
      if(spray.visible){
        spray.instanceColor!.needsUpdate=true
        spray.instanceMatrix.needsUpdate=true
      }
    }
  }
  dispose(){
    this.bead.dispose()
    this.jet.geometry.dispose()
    this.smear.geometry.dispose()
    this.step.geometry.dispose()
    this.concrete.geometry.dispose()
    this.water.dispose()
    this.print.dispose()
    for(const mesh of [this.step,this.concrete,this.jet,this.water,this.smear,this.print])mesh.material.dispose()
  }
}
