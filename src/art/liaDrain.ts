import {
  BoxGeometry,BufferAttribute,BufferGeometry,SphereGeometry,CylinderGeometry,ExtrudeGeometry,
  Group,Mesh,MeshStandardMaterial,Path,Quaternion,Shape,TorusGeometry,Vector3,
  type PerspectiveCamera
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {ramp,span,type Player,type Pose} from './castMotion'

const {PI,sin,cos,min,max}=Math
const TAU=2*PI
const toeX=2.073,toeZ=-3.80,cap=.177
const poolX=2.17,poolZ=-4.402,water=.048
const entry=-.76,exit=.87
const flat=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),-PI/2)
const look=new Vector3()
const stamp=new Intl.DateTimeFormat('it-IT',{timeZone:'Europe/Rome',day:'2-digit',month:'2-digit',year:'numeric'})
export const mortuaryDate=(today:Date)=>stamp.format(today)

// A single colour buffer per moving part. Do not retain hundreds of little
// objects for the wet lettering, knurling and separate ribs of the rubber.
class Relief{
  private readonly stock:BufferGeometry[]=[]
  put(g:BufferGeometry,c:number,red=false){
    const geometry=g.index?g.toNonIndexed():g
    if(geometry!==g)g.dispose()
    geometry.deleteAttribute('uv')
    const col=new BufferAttribute(new Float32Array(geometry.attributes.position.count*3).fill(c),3)
    if(red)for(let i=0;i<col.count;i++)col.setXYZ(i,c,.002,.003)
    geometry.setAttribute('color',col)
    this.stock.push(geometry)
  }
  bar(x:number,y:number,z:number,a:number,b:number,h:number,c:number,roll=0){
    this.put(new BoxGeometry(a,b,h).rotateZ(roll).translate(x,y,z),c)
  }
  finish(){
    const geo=mergeGeometries(this.stock)
    this.stock.forEach(piece=>piece.dispose())
    geo.computeBoundingBox()
    return geo
  }
}

const type:Record<string,number[]>={
  '0':[7,5,5,5,7],'1':[2,6,2,2,7],'2':[7,1,7,4,7],'3':[7,1,7,1,7],
  '4':[5,5,7,1,1],'5':[7,4,7,1,7],'6':[7,4,7,5,7],'7':[7,1,2,2,2],
  '8':[7,5,7,5,7],'9':[7,5,7,1,7],'/':[1,1,2,4,4],
  O:[7,5,5,5,7],B:[6,5,6,5,6],I:[7,2,2,2,7],T:[7,2,2,2,2],R:[6,5,6,5,5]
}
function ticket(date:string){
  const face=new Relief()
  const outline=new Shape()
  outline.moveTo(-.081,-.096)
  outline.lineTo(.081,-.096);outline.lineTo(.081,.068);outline.lineTo(.053,.096)
  outline.lineTo(-.053,.096);outline.lineTo(-.081,.068);outline.closePath()
  const hole=new Path()
  hole.absarc(0,.071,.009,0,TAU,true)
  outline.holes.push(hole)
  face.put(new ExtrudeGeometry(outline,{depth:.003,bevelEnabled:false,curveSegments:9})
    .translate(0,0,-.0015),.91)
  face.put(new TorusGeometry(.0107,.002,6,18).translate(0,.071,.0019),.145)
  const print=(s:string,y:number,h:number)=>{
    for(let i=0;i<s.length;i++)for(let row=0;row<5;row++){
      const mask=type[s[i]][row]
      for(let j=0;j<3;j++)if(mask&(4>>j)){
        const len=j===0&&mask===7?3:1
        face.bar((4*i+j+.5*len+.5-2*s.length)*h,y+(2-row)*h,.00174,len*h,h,.00048,.0095)
        j+=len-1
      }
    }
  }
  print('OBITORIO',.028,.00415)
  print(date,-.012,.00372)
  face.bar(0,.008,.00174,.147,.002,.00048,.015)
  for(let i=0;i<34;i++){
    const width=i%7===1||i%3===0?.0032:.00151
    face.bar((i-16.5)*.0042,-.058,.00174,width,.026+(i%11===0?.008:0),.00048,.034)
  }
  return face.finish()
}

// Moulded cap, double welt, hobnails and ridges. The vamp has an actual
// planar contact patch. A rigid, wet tag lies fully within that patch.
function boot(){
  const m=new Relief()
  function loft(top:number,bottom:number,inflate:number,c:number){
    const pos:number[]=[],idx:number[]=[]
    const layers=[[-.225,.03,.52],[-.208,.093,.78],[-.181,.134,.93],[-.138,.161,1],
      [.123,.171,1],[.15,.168,1.08],[.211,.152,1.41],[.28,.144,1.63],[.344,.141,1.81],[.392,.103,1.89],[.409,.049,1.88]]
    const profile=[[-1,0],[-1,.35],[-.96,.79],[-.89,.94],[-.76,1],[.76,1],[.89,.94],[.96,.79],[1,.35],[1,0]]
    const n=profile.length
    for(const [z,r,h] of layers)for(const [x,y] of profile){
      pos.push(x*(r+inflate),bottom+y*(top-bottom)*(top===cap?h:1),z)
    }
    for(let i=1;i<layers.length;i++)for(let j=0;j<n;j++){
      const a=i*n+j,b=i*n+(j+1)%n
      idx.push(a-n,a,b,b,b-n,a-n)
    }
    for(let j=1;j<n-1;j++){
      const a=n*(layers.length-1)
      idx.push(0,j,j+1,a,a+j+1,a+j)
    }
    const g=new BufferGeometry()
    g.setAttribute('position',new BufferAttribute(new Float32Array(pos),3))
    g.setIndex(idx);g.computeVertexNormals();m.put(g,c)
  }
  loft(.058,.013,.012,.02)
  loft(.067,.058,.015,.083)
  loft(cap,.067,0,.033)
  for(let i=0;i<11;i++)m.bar(0,.0065,-.156+i*.051,.279,.013,.032,.011)
  // Creased upper follows the bent ankle towards the viewer. Keep the
  // opening outside the foreground crop when the camera drops to the tag.
  const ankle:number[]=[],tri:number[]=[]
  const ribs=[[.145,.323,.119,.086],[.304,.347,.129,.092],[.346,.375,.138,.091],
    [.365,.4,.14,.088],[.386,.425,.145,.093],[.407,.45,.138,.087],[.422,.473,.155,.095],
    [.437,.488,.152,.093],[.449,.502,.161,.097],[.476,.52,.153,.102],[.499,.552,.158,.092],
    [.508,.565,.162,.102],[.559,.612,.173,.108],[.588,.665,.165,.113],[.691,.79,.153,.11]]
  for(let i=0;i<ribs.length;i++){
    const [y,z,w,h]=ribs[i]
    for(let j=0;j<24;j++){
      const a=TAU*j/24,q=1+.025*sin(8*a+.63*i)+.013*sin(5*a)
      ankle.push(w*q*cos(a),y+.008*cos(3*a+.26*i),z+h*q*sin(a))
      if(i){
        const x=i*24+j,b=i*24+(j+1)%24
        tri.push(x-24,x,b,b,b-24,x-24)
      }
    }
  }
  const gaiter=new BufferGeometry()
  gaiter.setAttribute('position',new BufferAttribute(new Float32Array(ankle),3))
  gaiter.setIndex(tri);gaiter.computeVertexNormals();m.put(gaiter,.016)
  // Leather edging, the line of stitches and worn ridges of the toe.
  for(const d of [-1,1]){
    for(let i=0;i<18;i++){
      const z=-.129+.014*i
      const x=d*(.117+.011*(i/18))
      m.put(new CylinderGeometry(.0015,.0015,.009,5).rotateX(PI/2).translate(x,cap+.0007,z),.164)
    }
    for(let i=0;i<6;i++)
      m.bar(d*.113,.0105,.142+.037*i,.112,.021,.022,.021)
    m.put(new CylinderGeometry(.006,.006,.207,8)
      .rotateX(PI/2-.496).translate(d*.087,.244,.234),.042)
  }
  for(const z of [-.132,.119]){
    m.put(new CylinderGeometry(.004,.004,.237,9).rotateZ(PI/2).translate(0,cap,z),.065)
    for(let i=-8;i<=8;i++)
      m.put(new CylinderGeometry(.0014,.0014,.008,5).rotateZ(PI/2).translate(i*.013,cap,z+.005),.195)
  }
  // Beads sit outside the central rectangle touched by the soaked tag.
  for(let i=0;i<29;i++){
    const size=.001+((i*147)%53)*.000091
    m.put(new SphereGeometry(size,7,5).scale(1,.51,1.28)
      .translate(.109*sin(i*7.33),cap,(i%3?-1:1)*(.109+.014*sin(3.38*i))),i%3?.082:.25,i%3===0)
  }
  for(let i=0;i<6;i++)for(const d of [-1,1]){
    const z=.164+i*.033
    m.put(new CylinderGeometry(.009,.009,.196,7).rotateZ(PI/2).rotateY(d*.17)
      .translate(0,.204+.017*i,z),.057)
    m.put(new TorusGeometry(.014,.004,5,12).rotateX(-1.11)
      .translate(d*.099,.203+.017*i,z),.22)
  }
  return m.finish()
}

function intake(){
  const r=new Relief()
  for(let i=-6;i<=6;i++){
    r.bar(i*.117,1.51,-.066,.038,2.85,.126,i%2?.118:.085)
    r.bar(i*.117,1.51,-.0015,.038,2.85,.003,.34)
  }
  for(const y of [.137,1.29,2.25,2.869]){
    r.bar(0,y,-.15,1.644,.119,.042,.118)
    for(const d of [-1,1])
      r.put(new CylinderGeometry(.032,.032,.026,6).rotateX(PI/2).translate(d*.787,y,-.116),.29)
  }
  for(const d of [-1,1]){
    r.bar(d*.774,1.53,-.216,.099,3.06,.09,.19)
    r.bar(d*.774,3.085,-.216,.148,.05,.177,.34)
  }
  return r.finish()
}

// Shallow bowl with a torn, irregular margin. The radial slope is broken
// by braids of bubbles, pulled blood and a slower counter-wave in the trough.
function eddies(){
  const pos:number[]=[],idx:number[]=[],col:number[]=[]
  const n=104
  for(let i=0;i<=29;i++)for(let j=0;j<n;j++){
    const a=TAU*j/n,k=i/29
    const noise=sin(a*25+sin(i*1.73))*cos(a*13-i*1.31)
    const r=.009+k*(.31+.019*sin(6*a)+.014*cos(9*a)+k*k*.024*noise)
    const curl=a+3.45*k+.055*sin(17*a-i*.14)
    const ripple=sin(8*curl)+.56*sin(17*curl+2.06*k)+.43*noise
    const h=-.028*(1-k)**4-.005+.003*ripple-.031*ramp(k,.84,1)
    pos.push(r*cos(a),h,r*sin(a))
    const foam=max(0,ripple-.83)**2
    const light=(.029+.011*ripple+.157*foam)*span(k,0,.35,.74,1)
    const plasma=ramp(sin(3*curl+.136*sin(7*a)),.67,.96)*span(k,.05,.22,.61,.94)
    col.push(light+.124*plasma,light*(1-plasma),light*(1-plasma),.9*span(k,0,.27,.54,1))
    if(i>0){
      const x=i*n+j,y=i*n+(j+1)%n
      idx.push(x-n,y-n,x,x,y-n,y)
    }
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new BufferAttribute(new Float32Array(pos),3))
  geo.setAttribute('color',new BufferAttribute(new Float32Array(col),4))
  geo.setIndex(idx);geo.computeVertexNormals()
  return geo
}

function fitting(geo:BufferGeometry,roughness:number){
  return new Mesh(geo,new MeshStandardMaterial({
    roughness,metalness:.18,vertexColors:true,transparent:true
  }))
}

const air=.51,spin=.375,stop=1.032
export class LiaDrain extends Group{
  readonly plate=fitting(intake(),.42)
  readonly shoe=fitting(boot(),.32)
  readonly current=fitting(eddies(),.28)
  private readonly point=new Vector3()
  private day=mortuaryDate(new Date())
  private checked=0
  tag=ticket(this.day)
  constructor(){
    super()
    this.visible=false
    this.name='Lia · camera di aspirazione'
    this.plate.name='Lia · griglia'
    this.shoe.name='Lia · stivale'
    this.current.name='Lia · vortice'
    this.add(this.plate,this.shoe,this.current)
  }

  // The initial transform comes from the rig at the release frame even on
  // a seek. Once afloat, unwrap the roll so that the ticket never flips.
  drift(t:number,deck:number,item:Mesh,d:number,quiet:number){
    const flight=min(1,t/air)
    const k=ramp(t,air,air+spin)
    const wash=ramp(t,air+spin-.061,stop)
    const a=entry+(exit+TAU-entry)*k
    const radius=.24-.058*k
    const cx=poolX+radius*cos(a),cz=poolZ+radius*sin(a)
    const slide=1-(1-flight)**2
    const h=item.position.y-deck
    const depth=water+.004
    const lift=span(t,air+.241,air+spin-.023,.935,stop)
    const x=item.position.x+(d*cx-item.position.x)*slide
    const z=item.position.z+(cz-item.position.z)*slide
    const y=h-.75*flight-(h-depth-.75)*flight*flight
    item.position.set(x+(d*toeX-x)*wash,deck+y+(cap+.0015-depth)*wash+.182*lift,
      z+(toeZ-cz)*wash)
    item.quaternion.slerp(flat,ramp(flight,.076,.96))
    item.rotateZ(d*(quiet*.35*sin(PI*flight)*sin(TAU*flight)+(TAU+.122)*k))
    item.rotateX(.21*quiet*lift*(1-wash))
  }

  draw(actor:Player,p:Pose,deck:number,item:Mesh,u:number,dead:boolean,release:number,reduced:boolean){
    this.visible=true
    // Re-use the date mesh through replays. Only the day in Rome changes the engraving.
    const now=Date.now()
    if(now>this.checked+1000){
      this.checked=now
      const day=mortuaryDate(new Date(now))
      if(day!==this.day){
        this.day=day
        this.tag.dispose()
        item.geometry=this.tag=ticket(day)
      }
    }
    const frame=actor.frame,rib=actor.joints.ribcage
    const d=p.lateral??1
    let rear=p.z-.27
    // Support of the two rigid tank shells attached to the ribs. This is
    // evaluated under the same rig pose and bind-space scale as the outfit.
    for(const mesh of actor.outfit){
      const pos=mesh.geometry.attributes.position
      for(let i=0;i<pos.count;i++){
        if(pos.getZ(i)>-.166)continue
        const part=mesh.geometry.attributes.skinIndex.getX(i)
        if(mesh.skeleton.bones[part].name!=='ribcage')continue
        const v=this.point.fromBufferAttribute(pos,i)
          .applyMatrix4(mesh.skeleton.boneInverses[part]).applyQuaternion(rib.q).add(rib.p)
          .multiply(frame.scale).applyQuaternion(frame.quaternion).add(frame.position)
        rear=min(rear,v.z)
      }
    }
    const crush=dead?ramp(u,-.28,.031):0
    this.plate.position.set(p.x-.134*d,deck,rear-.004-.312*(1-crush))
    this.plate.material.opacity=p.opacity
    const t=u-release
    this.shoe.visible=dead&&t>.222
    this.current.visible=dead&&t>.306
    if(!dead)return
    this.shoe.material.opacity=p.opacity*ramp(t,.222,.54)
    this.current.material.opacity=p.opacity*span(t,.306,air,.971,1.58)
    this.shoe.position.set(toeX*d,deck,toeZ)
    this.current.position.set(poolX*d,deck+water,poolZ)
    this.current.rotation.y=-(reduced?1.7:8.81)*min(1.34,t)
  }

  dispose(){
    this.tag.dispose()
    for(const mesh of [this.plate,this.current,this.shoe]){
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
}

export function liaLens(camera:PerspectiveCamera,actor:Player,u:number,dead:boolean){
  const proj=camera.projectionMatrix.elements
  if(!dead){
    const pull=ramp(u,.93,1.42)
    proj[0]*=.774-.145*pull;proj[5]*=.774-.145*pull
    proj[8]=.194
    proj[9]=-.475-.219*pull
    return
  }
  const d=Math.sign(actor.frame.position.x)
  const deck=actor.frame.position.y
  const follow=ramp(u,.255,.711)
  const zoom=ramp(u,.724,1.262)
  const sway=span(u,.32,.615,.69,.852)
  const pan=ramp(u,1.038,1.231)
  const endX=poolX+(toeX-poolX)*pan,endZ=poolZ+(toeZ-poolZ)*pan
  look.set(d*(endX-.147),deck+2.224-.579*zoom,endZ+.562-.212*zoom)
  camera.position.lerp(look,follow)
  look.set(0,.086,.061)
  actor.joints.head.bone.localToWorld(look)
  look.x+=((endX+.23*sway)*d-look.x)*follow
  look.z+=(endZ-.177*sway-look.z)*follow
  look.y+=(deck+water+cap*zoom-look.y)*follow
  camera.lookAt(look)
  const factor=.812-.271*sway+.184*zoom
  proj[0]*=factor;proj[5]*=factor
  proj[8]=.061*(1-follow)
  proj[9]=(proj[9]-.093)*(1-follow)-.133*follow
}
