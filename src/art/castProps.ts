import {GiadaTape} from './giadaTape'
import {YoussefTile} from './youssefTile'
import {ErnestoPump} from './ernestoPump'
import {ClaudiaCable} from './claudiaCable'
import {NadiaVent} from './nadiaVent'
import {ValerioWell} from './valerioWell'
import {DarioFilter,forge} from './darioFilter'
import {IreneTill} from './ireneTill'
import {GuidoBooth} from './guidoBooth'
import {SamiraShaft} from './samiraShaft'
import {
  Color,InstancedMesh,Box3,BoxGeometry,BufferAttribute,BufferGeometry,CylinderGeometry,Group,Mesh,
  MeshStandardMaterial,Quaternion,SphereGeometry,TorusGeometry,Vector3,type Object3D
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {catalogue,people,MOBILE} from '../story'
import {prepareBatches,yieldTask} from '../textureWarmup'
import type {WorldState} from '../world'
import {reactionTiming} from '../reactions'
import {servicePose} from './places'
import {part,signature,type Token} from './castScore'
import {ramp,span,type Player,type Pose} from './castMotion'
import {wardPose,earlyRelease,paper,pages,releaseDelay} from './castBay'
import {gripDepth} from './castWrists'
import {Linen} from './castLinen'
import {EliaLedger} from './eliaLedger'
import {RamiWax} from './ramiWax'
import {GiulioShutter} from './giulioShutter'
import {MartaPortrait} from './martaPortrait'
import {LetterInsert} from './lastLetter'
import {EttoreLine,handsetRelease} from './ettoreLine'
import {LiaDrain} from './liaDrain'
import {AdaGlass} from './adaGlass'
import {SiroMask} from './siroMask'

const {PI,sin,cos,min,max}=Math
const black=.023,tin=.34,white=.75,bone=.53
const xAxis=new Vector3(1,0,0),yAxis=new Vector3(0,1,0),zAxis=new Vector3(0,0,1)
const rigidFace=new Set<Token>([...pages,'tape','camera','cloth','keysIvory','buckle','brace','band'])
type Shape=Token|'trolley'|'wheelset'

/** One indexed buffer per keepsake. All dimensions in metres. Only the
 * held object draws, and the same buffers travel through the second run. */
function form(key:Shape,fracture=false){
  const sections:BufferGeometry[]=[]
  function add(g:BufferGeometry,albedo:number){
    const c=new BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(albedo),3)
    g.setAttribute('color',c)
    sections.push(g)
  }
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,t:number,a=0)=>
    add(new BoxGeometry(w,h,d).rotateZ(a).translate(x,y,z),t)
  const oval=(x:number,y:number,z:number,w:number,h:number,d:number,t:number,a=0)=>
    add(new SphereGeometry(1,10,7).scale(w,h,d).rotateZ(a).translate(x,y,z),t)
  const disc=(x:number,y:number,z:number,r:number,d:number,t:number)=>
    add(new CylinderGeometry(r,r,d,20).rotateX(PI/2).translate(x,y,z),t)
  const loop=(x:number,y:number,z:number,r:number,w:number,t:number,h=1)=>
    add(new TorusGeometry(r,w,6,20).scale(1,h,1).translate(x,y,z),t)
  function leaf(x:number,y:number,z:number,w:number,h:number,t:number,n:number){
    box(x,y,z,w,h,.004,t)
    for(let i=0;i<n;i++)box(x,y+h*(.37-i*.73/n),z+.00235,w*(.54+.23*cos(i*4)),.002,.0007,.078)
  }
  const shaft=(r:number,h:number,t:number,x=0,y=0,z=0)=>add(new CylinderGeometry(r,r,h,12).translate(x,y,z),t)
  switch(key){
    case 'ring':case 'coin':case 'seal':case 'wheel':case 'gauge':case 'watch':case 'fan':case 'mirror':{
      const r=key==='coin'?.034:key==='seal'?.047:key==='ring'?.027:.084
      loop(0,0,0,r,.009,tin)
      if(key==='ring')break
      if(key==='wheel'||key==='fan'){
        disc(0,0,0,r*.18,.023,tin)
        for(let i=0;i<4;i++)box(0,0,0,r*1.98,key==='wheel'?.008:.032,.007,black,PI*i/4)
        break
      }
      disc(0,0,0,r,.013,key==='seal'?.09:key==='coin'?tin:bone)
      if(key==='mirror'){shaft(.016,.14,tin,0,-.139);break}
      if(key==='watch'||key==='gauge'){
        for(let j=0;j<12;j++)box(.064*sin(j*PI/6),.064*cos(j*PI/6),.007,.004,.014,.002,black,-j*PI/6)
        box(.014,.02,.009,.006,.054,.003,black,-.61)
        box(-.014,.003,.009,.005,.041,.002,black,1.52)
        disc(0,0,.011,.007,.004,tin)
      }else{
        loop(0,0,.007,r*.68,.003,.16)
        box(0,0,.009,.004,r,.002,white,.24)
      }
      break
    }
    case 'flower':case 'crocus':case 'bulb':
      shaft(.005,.21,.17)
      if(key==='crocus')add(new CylinderGeometry(.052,.031,.111,14).translate(0,-.045,0),white)
      for(let j=0;j<7;j++){
        const a=j*2*PI/7
        oval(.024*sin(a),.093+.017*cos(a),.022*cos(a),.018,.032,.011,j%2?.54:.73,-a)
      }
      oval(0,.093,.017,.024,.021,.022,key==='bulb'?.51:.075)
      oval(.017,.016,0,.011,.054,.008,.13,-.51)
      break
    case 'wrench':return forge()
    case 'keys':case 'fork':case 'tongs':case 'needle':case 'brush':case 'match':case 'jack':case 'pencil':{
      const r=key==='needle'?.003:key==='match'?.005:.009
      if(key==='keys'){
        loop(0,.05,0,.037,.005,tin)
        for(const x of [-.04,0,.04]){
          loop(x,.02,.006,.014,.004,bone)
          shaft(.006,.078+Math.abs(x),tin,x,-.043,.005)
          box(x+.008,-.074-.39*Math.abs(x),.008,.02,.013,.012,tin)
        }
      }else if(key==='tongs'){
        for(const d of [-1,1]){
          loop(d*.023,-.082,0,.019,.004,tin)
          box(0,.014,d*.004,.007,.17,.007,bone,d*.21)
          box(-d*.015,.114,0,.008,.043,.007,tin)
        }
      }else{
        shaft(r,.212,key==='match'||key==='brush'?bone:tin)
        if(key==='fork'){
          for(const d of [-1,1])shaft(r,.143,tin,d*.027,.17)
          box(0,.099,0,.056,.018,.016,tin)
          loop(0,-.119,0,.02,.006,tin)
        }else if(key==='needle')loop(0,.125,0,.006,.002,bone,3.8)
        else if(key==='brush')oval(0,.127,0,.018,.048,.016,.081)
        else if(key==='match')oval(0,.112,0,.009,.014,.01,.063)
        else if(key==='jack'){shaft(.021,.088,black,0,-.048);shaft(.008,.015,.022,0,.071)}
        else add(new CylinderGeometry(.001,r,.027,8).translate(0,.12,0),black)
      }
      break
    }
    case 'bell':case 'thimble':case 'torch':case 'vial':case 'hat':case 'helmet':{
      if(key==='torch'||key==='vial'){
        shaft(.032,.16,key==='torch'?black:.59)
        shaft(.037,.036,tin,0,.093)
        shaft(.035,.021,black,0,-.079)
        for(let j=0;j<5;j++)box(0,-.051+j*.019,.032,.015,.003,.002,.22)
      }else if(key==='hat'||key==='helmet'){
        oval(0,.015,0,.115,.076,.114,key==='hat'?.079:tin)
        oval(0,.012,.08,.113,.011,.096,.041)
        shaft(.116,.025,.22)
      }else{
        add(new CylinderGeometry(.033,.077,.102,18),tin)
        shaft(.081,.013,bone,0,-.054)
        if(key==='bell'){loop(0,.075,0,.021,.005,tin);oval(0,-.072,0,.017,.02,.017,.067)}
      }
      break
    }
    case 'glasses':case 'phone':case 'camera':case 'tape':case 'film':case 'negative':
      if(key==='phone'){
        box(0,0,0,.214,.035,.041,black)
        for(const d of [-1,1])disc(d*.092,0,.011,.043,.06,.052)
        for(let k=0;k<8;k++)loop(.11,-.043-k*.017,0,.016,.003,.05)
      }else if(key==='camera'){
        box(0,0,0,.207,.142,.094,.049)
        disc(0,0,.056,.063,.071,tin)
        disc(0,0,.096,.048,.011,.018)
        loop(0,0,.102,.039,.004,bone)
        box(.059,.069,0,.052,.025,.042,.563)
      }else if(key==='film'||key==='negative'){
        box(0,0,0,.232,.082,.006,.041)
        for(let j=-1;j<=1;j++)box(j*.071,0,.004,.065,.061,.001,.21)
        for(let j=-6;j<=6;j++)for(const d of [-1,1])box(j*.017,.036*d,.004,.008,.005,.002,bone)
      }else{
        if(key==='tape')box(0,0,0,.211,.125,.033,.052)
        for(const d of [-1,1]){
          loop(d*.055,0,.019,.042,.005,tin)
          if(key==='tape')disc(d*.055,0,.019,.026,.008,bone)
          else box(d*.098,0,-.052,.005,.006,.148,tin)
        }
        box(0,0,.018,.031,.006,.007,tin)
      }
      break
    case 'string':case 'thread':case 'lace':case 'knot':case 'link':case 'ribbon':
    case 'stethoscope':case 'measure':case 'brace':case 'band':case 'buckle':
      if(key==='buckle'||key==='band'||key==='brace'){
        box(0,0,0,.178,.068,.018,key==='band'?white:.121)
        for(const d of [-1,1]){
          box(.04*d,0,.012,.009,.086,.009,tin)
          box(0,.038*d,.012,.078,.009,.009,tin)
        }
        box(0,0,.018,.053,.008,.008,bone)
      }else if(key==='measure'){
        box(0,0,0,.052,.32,.007,bone)
        for(let i=0;i<28;i++)box(.012,i*.011-.145,.004,i%4?.013:.027,.003,.002,black)
      }else if(key==='link')loop(0,0,0,.046,.009,tin,1.68)
      else if(key==='stethoscope'){
        loop(0,.029,0,.059,.006,black)
        shaft(.007,.112,tin,0,-.081)
        disc(0,-.14,.005,.026,.014,bone)
      }else{
        for(const d of [-1,1]){
          loop(.032*d,.025,0,.034,key==='thread'?.003:.009,key==='knot'?.14:bone,1.34)
          box(.031*d,-.058,0,key==='ribbon'?.032:.009,.149,.01,white,d*.41)
        }
      }
      break
    case 'pins':
      oval(0,0,0,.061,.046,.041,.22)
      for(let j=-3;j<=3;j++){
        box(.018*j,.051,0,.003,.119,.003,tin,-j*.12)
        disc(.025*j,.106,0,.006,.007,bone)
      }
      break
    case 'keysIvory':
      box(0,0,0,.231,.093,.051,black)
      for(let i=-4;i<=4;i++)box(.025*i,-.013,.028,.022,.097,.012,white)
      for(let i=-3;i<=3;i++)if(i%3)box(.025*i-.011,.016,.037,.011,.056,.011,.06)
      break
    case 'letter':case 'mail':case 'recipes':case 'book':case 'chart':case 'register':case 'notice':case 'score':case 'map':{
      if(key==='letter'||key==='mail'){
        box(0,0,0,.264,.155,.014,bone)
        for(const d of [-1,1])box(.065*d,.025,.009,.157,.005,.003,.17,d*.55)
        disc(0,-.012,fracture?.011:.013,fracture?.0155:.022,.008,.064)
        loop(0,-.012,fracture?.016:.019,fracture?.011:.015,.002,tin)
      }else{
        box(0,0,-.014,.246,.227,.029,key==='recipes'?.36:.064)
        if(key==='book'||key==='score'||key==='register'){
          for(const d of [-1,1])leaf(d*.057,0,.005,.109,.212,bone,key==='score'?12:8)
        }else leaf(0,0,.006,.228,.21,bone,key==='map'?0:10)
        if(key==='map')for(let j=-2;j<=2;j++)box(j*.031,0,.009,.003,.177,.002,.047,sin(j)*.29)
      }
      break
    }
    case 'cloth':return new Linen()
    case 'tile':case 'tag':case 'portrait':case 'card':case 'foil':case 'shard':case 'wedge':
    case 'ticket':case 'badge':case 'sheet':{
      if(key==='sheet'||key==='foil'){
        for(let j=-4;j<=4;j++)box(j*.021,0,.012*sin(j*1.4),.024,.18+.09*cos(j*.6),.019,.41+.22*cos(j*1.2),.098)
      }else if(key==='shard'||key==='wedge'){
        add(new CylinderGeometry(.02,.076,.12,4),bone)
      }else{
        leaf(0,0,0,.161,.192,bone,key==='tile'?0:key==='ticket'?7:2)
        if(key==='portrait'||key==='tile'){
          box(0,-.019,.004,.128,.116,.002,.14)
          oval(0,-.015,.009,.031,.042,.004,bone)
          oval(0,-.061,.01,.047,.015,.004,tin)
        }else loop(0,.083,.005,.011,.003,tin)
      }
      break
    }
    case 'wheelset':
      loop(0,0,0,.073,.018,.029)
      disc(0,0,0,.056,.026,tin)
      box(0,0,.015,.089,.009,.005,white)
      box(0,0,-.015,.089,.009,.005,white)
      break
    case 'trolley':
      for(const d of [-1,1])for(const s of [-1,1]){
        shaft(.025,1.04,tin,.24*d,.622,.181*s)
        box(.24*d,.123,.181*s,.047,.133,.032,tin)
      }
      for(const h of [.31,1.14]){
        box(0,h,0,.596,.039,.47,.59)
        for(const d of [-1,1]){
          box(0,h+.053,.226*d,.594,.073,.018,.29)
          box(.29*d,h+.053,0,.017,.073,.461,bone)
        }
      }
      box(0,.983,0,.549,.214,.421,.21)
      box(0,.983,.22,.517,.181,.019,.39)
      box(0,.983,.246,.18,.029,.035,.045)
      break
    case 'mask':return new SiroMask().geometry
    default: {const missing:never=key;throw Error('Oggetto non modellato: '+missing)}
  }
  const g=mergeGeometries(sections)
  sections.forEach(v=>v.dispose())
  return g
}

const neutral=(m:MeshStandardMaterial,pulse:{value:number},bleed:{value:number})=>{
  m.metalness=.07
  m.roughness=.74
  m.transparent=true
  m.onBeforeCompile=shader=>{
    // Keep the original embossed wax and stretch the actual flap with
    // the heartbeat. A second disc would hide the engraving or float.
    shader.uniforms.sealPulse=pulse
    shader.uniforms.sealBleed=bleed
    shader.vertexShader='varying vec2 paperPoint; uniform float sealPulse;\n'+shader.vertexShader.replace('#include <morphtarget_vertex>',`
      #include <morphtarget_vertex>
      vec2 wax=position.xy-vec2(0.,-.004);
      paperPoint=wax;
      float centre=1.-smoothstep(.015,.032,length(wax));
      transformed.xy+=sealPulse*.15*centre*wax;
      transformed.z+=.0031*centre*sealPulse;
    `)
    shader.fragmentShader='varying vec2 paperPoint; uniform float sealBleed;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      diffuseColor.rgb=vec3(dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)));
      // Bind the tear and the absorbed droplets to the paper, before the
      // flap morph. The last pulse splits the seal along its stamped cross.
      if(sealBleed>0.){
        vec2 p=paperPoint;
        float fibre=sin(p.x*913.+4.*sin(221.*p.y))*sin(p.y*617.);
        float fissure=abs(p.x+.26*p.y+.002*sin(647.*p.y)+.001*fibre);
        float tear=(1.-smoothstep(.0003,.0021,fissure))*(1.-smoothstep(.013,.031,abs(p.y)));
        float front=length(p*vec2(1.,.79))+.0021*fibre+.002*sin(200.*p.x-146.*p.y);
        float ink=(1.-smoothstep(.018,.036,front))*(1.-smoothstep(.002,.021,fissure));
        vec2 grid=p*vec2(114.,96.);
        vec2 cell=floor(grid);
        float h=fract(sin(dot(cell,vec2(42.15,78.77)))*4567.);
        vec2 bead=fract(grid)-vec2(.31+.33*fract(h*8.23),.24+.49*fract(h*11.7));
        float drop=(1.-smoothstep(.022,.055+.253*h*h,length(bead)))*step(.66,h);
        drop*=1.-smoothstep(.026,.11,length((p-vec2(.036,.024))*vec2(.72,1.31)));
        float amount=max(tear,max(drop,ink))*smoothstep(.0,.13+.82*front,sealBleed);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.245+.039*fibre,.001,.004)*(.91-.69*tear),amount);
      }
    `)
  }
}

export class Keepsakes extends Group{
  readonly ready:Promise<void>
  private closed=false
  private readonly models=new Map<Token,BufferGeometry>()
  private readonly steel=new MeshStandardMaterial({vertexColors:true,metalness:.34,roughness:.48,transparent:true})
  private readonly held=new Mesh<BufferGeometry,MeshStandardMaterial>(undefined,this.steel)
  private elia!:EliaLedger
  private wax!:RamiWax
  private readonly packet=form('letter',true)
  dario!:DarioFilter
  valerio!:ValerioWell
  nadia!:NadiaVent
  claudia!:ClaudiaCable
  ernesto!:ErnestoPump
  youssef!:YoussefTile
  giada!:GiadaTape
  samira!:SamiraShaft
  guido!:GuidoBooth
  irene!:IreneTill
  private giulio!:GiulioShutter
  private marta!:MartaPortrait
  private line!:EttoreLine
  private lia!:LiaDrain
  private ada!:AdaGlass
  private readonly trolley=new Mesh(form('trolley'),this.steel)
  private readonly wheels:Mesh[]=[]
  private readonly seal=new Mesh(new CylinderGeometry(.027,.027,.014,17).rotateX(PI/2),
    new MeshStandardMaterial({color:0x292929,roughness:.34,metalness:.12,transparent:true}))
  readonly insert=new LetterInsert()
  private envelope?:Object3D
  private readonly pulse={value:0}
  private readonly bleed={value:0}
  private flap?:Mesh
  private readonly letterStock:MeshStandardMaterial[]=[]
  private readonly palm=new Vector3()
  private readonly cotton=new Vector3()
  private readonly handleQ=new Quaternion()
  private readonly secondary=new Vector3()
  private readonly armQ=new Quaternion()
  private readonly throwAxis=new Vector3()
  private dropId=''
  private dropTake?:number
  private dropDead=false
  private dropReduced=false
  private readonly origin=new Vector3()
  private readonly rotationAtRelease=new Quaternion()
  private readonly sizeAtRelease=new Vector3()
  constructor(){
    super()
    this.name='Oggetti dei testimoni'
    this.visible=false
    this.ready=this.assemble()
  }
  // These high-detail instruments each build a distinct mechanical rig.
  // Interleave them with GLB transfers, retaining the original draw order.
  private async assemble(){
    const closed=()=>this.closed
    await yieldTask()
    await prepareBatches<()=>void>([
      ()=>this.elia=new EliaLedger(this.steel),
      ()=>this.wax=new RamiWax(this.steel),
      ()=>this.dario=new DarioFilter(),
      ()=>this.valerio=new ValerioWell(),
      ()=>this.nadia=new NadiaVent(),
      ()=>this.claudia=new ClaudiaCable(),
      ()=>this.ernesto=new ErnestoPump(),
      ()=>this.youssef=new YoussefTile(),
      ()=>this.giada=new GiadaTape(),
      ()=>this.samira=new SamiraShaft(),
      ()=>this.guido=new GuidoBooth(),
      ()=>this.irene=new IreneTill(),
      ()=>this.giulio=new GiulioShutter(this.steel),
      ()=>this.marta=new MartaPortrait(),
      ()=>this.line=new EttoreLine(),
      ()=>this.lia=new LiaDrain(),
      ()=>this.ada=new AdaGlass(),
    ],build=>build(),closed)
    await prepareBatches(catalogue,person=>{
      const key=part(person.id)[3]
      if(!this.models.has(key)){
        const shape=form(key)
        shape.computeBoundingBox()
        this.models.set(key,shape)
      }
    },closed)
    if(this.closed)return
    const axle=form('wheelset')
    for(const side of [-1,1])for(const front of [-1,1]){
      const wheel=new Mesh(axle,this.steel)
      wheel.position.set(.281*side,.091,.181*front)
      this.wheels.push(wheel)
      this.trolley.add(wheel)
    }
    this.held.geometry.dispose()
    this.held.geometry=this.models.get('keys')!
    this.packet.computeBoundingBox()
    this.held.add(this.elia,this.wax)
    this.add(this.dario)
    this.add(this.valerio)
    this.add(this.nadia)
    this.add(this.claudia)
    this.add(this.ernesto)
    this.add(this.youssef)
    this.add(this.giada)
    // Allocate the full colour buffer before the first warm pass, including
    // currently empty spray batches. Keep the variation achromatic.
    const tint=new Color()
    this.traverse(o=>{
      if(o instanceof InstancedMesh&&!o.instanceColor){
        for(let i=0;i<o.instanceMatrix.count;i++)o.setColorAt(i,tint.setScalar(.955+.045*Math.cos(i*21.6)))
      }
    })
    this.add(this.samira)
    this.add(this.guido)
    this.add(this.irene)
    this.add(this.giulio)
    this.add(this.marta)
    this.add(this.ada,this.lia,this.line,this.insert)
    this.add(this.held,this.trolley,this.seal)
    this.trolley.name='Stazione mobile · telaio e quattro ruote'
  }
  fit(source?:Object3D){
    if(!source)return
    source.traverse(child=>{
      if(child instanceof Mesh){
        if(child.morphTargetDictionary?.Fold!==undefined){
          this.flap=child
          child.morphTargetInfluences![child.morphTargetDictionary.Fold]=0
        }
        neutral(child.material,this.pulse,this.bleed)
        this.letterStock.push(child.material)
      }
    })
    // Measure the closed envelope. The default box includes the full Fold
    // morph, shrinking the held sheet away from the contact pads.
    const box=new Box3().setFromObject(source,true)
    const size=box.getSize(new Vector3())
    source.position.sub(box.getCenter(new Vector3()))
    const wrap=new Group()
    wrap.add(source)
    wrap.scale.set(.32/size.x,.198/size.y,.010/size.z)
    this.envelope=wrap
    wrap.visible=false
    this.add(wrap)
  }
  private locate(actor:Player,d:number){
    const joint=actor.joints[d>0?'wristL':'wristR'],f=actor.frame
    return this.palm.set(-d*.034,-.107,.023).applyQuaternion(joint.q).add(joint.p)
      .multiply(f.scale).applyQuaternion(f.quaternion).add(f.position)
  }
  private support(actor:Player,d:number,thickness:number,both:boolean){
    const wrist=actor.joints[d>0?'wristL':'wristR'],f=actor.frame,item=this.held
    const axis=this.cotton.copy(zAxis).applyQuaternion(item.quaternion)
      .applyQuaternion(this.handleQ.copy(f.quaternion).invert()).multiply(f.scale)
      .applyQuaternion(this.handleQ.copy(wrist.q).invert())
    const delta=gripDepth(actor.body,d,axis)-axis.dot(this.palm.set(-d*.034,-.107,.023))
    item.translateZ(delta+thickness+.003)
    item.translateX(.032*d)
    item.translateY(.023)
    if(!both)return
    // Measure the other hand in the same frame as the paper. Its fingers
    // can lead the wrist by several centimetres during the defensive reflex.
    const other=actor.joints[d>0?'wristR':'wristL']
    const centre=this.secondary.copy(other.p).multiply(f.scale).applyQuaternion(f.quaternion)
      .add(f.position).sub(item.position).applyQuaternion(this.handleQ.copy(item.quaternion).invert())
    const {min:lo,max:hi}=item.geometry.boundingBox!
    // Direction of the nearest edge in metres, including the sheet stretch.
    const x=centre.x,y=centre.y
    const edge=this.palm.set(max(lo.x*item.scale.x,min(x,hi.x*item.scale.x))-x,
      max(lo.y*item.scale.y,min(y,hi.y*item.scale.y))-y,0)
    const radius=edge.length()
    if(radius>.235*actor.height)return
    const inv=this.armQ.copy(other.q).invert()
    axis.copy(zAxis).applyQuaternion(item.quaternion).applyQuaternion(this.handleQ.copy(f.quaternion).invert())
      .multiply(f.scale).applyQuaternion(inv)
    const lift=centre.z+gripDepth(actor.body,-d,axis)+thickness+.003
    if(lift<=0)return
    if(!radius){item.translateZ(lift);return}
    // Do not move the page for a hand merely crossing its infinite plane.
    // Ease the edge contact outside the physical extent, never inside it.
    edge.multiplyScalar(1/radius).applyQuaternion(item.quaternion).applyQuaternion(this.handleQ)
      .multiply(f.scale).applyQuaternion(inv)
    const gap=radius-gripDepth(actor.body,-d,edge)
    item.translateZ(lift*(1-ramp(gap,.004,.05)))
  }
  private show(key:Token,opacity:number){
    this.visible=opacity>.01
    this.held.visible=true
    this.held.name=key
    this.held.geometry=this.models.get(key)!
    this.held.scale.setScalar(1)
    this.steel.opacity=opacity
    this.elia.visible=false
    this.dario.visible=false
    this.valerio.visible=false
    this.nadia.visible=false
    this.claudia.visible=false
    this.ernesto.visible=false
    this.youssef.visible=false
    this.giada.visible=false
    this.samira.visible=false
    this.guido.visible=false
    this.irene.visible=false
    this.giulio.visible=false
    this.marta.visible=false
    this.line.visible=this.wax.visible=this.ada.visible=this.lia.visible=false
    this.trolley.visible=this.seal.visible=false
    this.insert.visible=false
    if(this.envelope)this.envelope.visible=false
    return this.held
  }
  private mask(actor:Player,p:Pose,remove:number){
    const item=this.show('mask',p.opacity)
    const head=actor.joints.head,f=actor.frame
    item.scale.copy(f.scale)
    item.position.set(0,.089,.089+.047*span(remove,0,.25,.56,1)).applyQuaternion(head.q).add(head.p)
      .multiply(f.scale).applyQuaternion(f.quaternion).add(f.position)
    item.quaternion.copy(f.quaternion).multiply(head.q)
    this.handleQ.copy(f.quaternion).multiply(actor.joints.wristL.q)
    item.quaternion.slerp(this.handleQ,remove)
    item.position.lerp(this.locate(actor,1),remove)
  }
  unmask(actor:Player,p:Pose){
    this.mask(actor,p,ramp(p.t,6.52,7.56))
  }
  passage(actor:Player,p:Pose){
    const item=this.show(part(people[0].id)[3],p.opacity)
    item.position.copy(this.locate(actor,-1))
    item.rotation.set(.16,.3,-.17)
  }
  private seat(s:WorldState,actor:Player,p:Pose,key:Token,d:number,u:number,dead:boolean,deck:number){
    const id=people[s.stage].id,rescue=part(id)[5],quiet=s.reduced?.32:1
    if(key==='mask'){this.mask(actor,p,dead?0:ramp(u,.12,.77));return}
    const item=this.held
    if(id==='V008'){this.dario.hold(actor,item);return}
    if(id==='V007'){this.line.hold(actor,item);return}
    const left=dead?0:span(u,.086,.37,.71,1.39)
    const seed=signature(id,19)
    const rocking=.09*quiet*sin((2.08+seed)*p.t+seed*3.1)
    const pitch=rescue==='fold'?.62:rescue==='polish'?.34:.17
    if(item.geometry instanceof Linen)item.geometry.flex(0,quiet)
    item.position.copy(this.locate(actor,d))
    item.rotation.set(-.14+rocking-.37*left,actor.frame.rotation.y-.22*d,.11*d+rocking+pitch*left)
    if(id==='V043'&&!dead){
      item.rotation.x+=.34*left
      item.rotation.z-=.18*left
    }
    if(key==='watch'||key==='coin'||key==='wheel'||key==='fan'){
      item.rotateZ(s.time*quiet*(key==='coin'?1.66:key==='watch'?-.55:2.33))
    }
    if(key==='sheet'||key==='cloth'||key==='ribbon'){
      item.scale.x=1+.44*left
      item.rotation.y+=.21*quiet*sin(s.time*5.7)
    }
    if(key==='crocus'||key==='flower')item.scale.x=.94+.15*(p.breath??0)
    if(p.letter){
      // A pivot on the thumb pad, 25 mm inboard of the edge in bind
      // space. The far corner dips before the grip loses its pressure.
      const f=actor.frame
      item.quaternion.copy(f.quaternion).multiply(actor.letterTurn)
      item.position.copy(actor.letterWrist).multiply(f.scale).applyQuaternion(f.quaternion).add(f.position)
      const loosen=p.letter.open
      item.translateX(-.082*actor.height-.039*loosen*loosen)
      item.translateY(-.032*actor.height)
      item.translateZ(.033*actor.height)
      item.rotateZ(.184*loosen)
      item.translateX(.025*actor.height-.16)
      item.translateY(.018*actor.height)
    }else if(rigidFace.has(key))this.support(actor,d,key==='letter'?.011:-item.geometry.boundingBox!.min.z,
      pages.has(key)&&p.recline===undefined)
    if(id==='V018'){
      const flower=actor.joints.head,f=actor.frame
      const saving=dead?0:ramp(u,.11,.73)
      item.position.set(.007,.039,.1).applyQuaternion(flower.q).add(flower.p)
        .lerp(this.cotton.set(.101,.078,.132)
          .applyQuaternion(actor.joints.ribcage.q).add(actor.joints.ribcage.p),saving)
        .multiply(f.scale).applyQuaternion(f.quaternion).add(f.position)
      item.rotation.set(.21,f.rotation.y-.32,-1.31+1.6*saving)
    }
  }

  // The hand is animated after release. Solve its exact pose once on the same
  // skeleton, even if a seek skipped the impact. Keep the anchor in deck space.
  private detach(s:WorldState,actor:Player,p:Pose,key:Token,d:number,release:number,t:number,deck:number){
    const item=this.held,id=people[s.stage].id
    const dead=s.torn.includes(s.stage)
    if(this.dropId!==id||dead!==this.dropDead||this.dropTake!==s.introId||this.dropReduced!==s.reduced){
      const at={...s,time:s.time-t,shotAge:reactionTiming(s.stage,dead)+release}
      const pose=wardPose(at,deck)
      try{
        actor.pose(pose)
        this.seat(at,actor,pose,key,d,release,dead,deck)
        this.origin.copy(item.position)
        this.origin.y-=deck
        this.rotationAtRelease.copy(item.quaternion)
        if(pages.has(key)){
          const loss=part(id)[6]
          const crush=loss==='flatten'||loss==='slam'||loss==='drop'
          this.throwAxis.copy(zAxis).applyQuaternion(item.quaternion)
          this.throwAxis.y=0
          this.throwAxis.setLength(crush?.374:.245)
        }
        this.sizeAtRelease.copy(item.scale)
        if(id==='V043')this.elia.prime(release,s.reduced,time=>{
          item.position.copy(this.origin)
          item.quaternion.copy(this.rotationAtRelease)
          this.airborne(key,time,d,0,s.reduced?.32:1,false,false)
          return item
        })
        this.dropDead=dead
        this.dropId=id
        this.dropTake=s.introId
        this.dropReduced=s.reduced
      }finally{
        actor.pose(p)
      }
    }
    item.position.copy(this.origin)
    item.position.y+=deck
    item.quaternion.copy(this.rotationAtRelease)
    item.scale.copy(this.sizeAtRelease)
    this.steel.opacity=p.opacity
  }

  // Support height in the current orientation. Bound ordinary tools by their
  // box. On the hollow mask use the actual rim and nose during floor contact.
  private clearance(shell=false){
    const item=this.held
    const a=this.cotton.copy(yAxis).applyQuaternion(this.handleQ.copy(item.quaternion).invert()).multiply(item.scale)
    if(shell){
      const p=item.geometry.attributes.position
      let low=Infinity
      for(let j=0;j<p.count;j++)low=min(low,a.x*p.getX(j)+a.y*p.getY(j)+a.z*p.getZ(j))
      return -low
    }
    const {min:l,max:h}=item.geometry.boundingBox!
    return -min(a.x*l.x,a.x*h.x)-min(a.y*l.y,a.y*h.y)-min(a.z*l.z,a.z*h.z)
  }

  // Shared trajectory also sampled at the instant a bead separates, even
  // if replay seeks past the moment of detachment.
  private airborne(key:Token,t:number,d:number,deck:number,quiet:number,light:boolean,sheet:boolean){
    const item=this.held
    const depth=max(0,this.origin.y)
    const gravity=key==='cloth'?2.63:light?1.39:4.905
    const flight=Math.sqrt(max(.00001,depth)/gravity)
    const air=min(t,flight)
    const settle=ramp(air,0,flight+.001)
    const drift=light?.21*sin(air*4.28):.084
    if(item.geometry instanceof Linen){
      item.geometry.flex(.94*air/flight,quiet)
      item.position.x+=d*(.28*air+.038*quiet*sin(10*air))
      item.rotateX(.25*quiet*sin(15*air))
      item.rotateY(.45*quiet*sin(10*air))
    }else if(sheet){
      // The leading edge tips out of the grip. Drift to the outside of
      // the releasing arm instead of crossing the mouth on the way down.
      item.position.x+=d*air*(.32+.14*quiet)
      item.rotateX(.45*quiet*ramp(air,0,.24))
    }else item.position.x-=settle*d*(.136+quiet*drift)
    // The wrench is flung beyond the lip into the lower channel.
    item.position.z+=(key==='wrench'?1.98:.27)*air
    // The wrist knocks the sheet outwards once. Air drag dissipates
    // the impulse. Neither hand can pull it back, even on a seek.
    if(pages.has(key))item.position.addScaledVector(this.throwAxis,1-Math.exp(-6.6*air))
    item.rotateZ(quiet*settle*(light?.45*sin(air*4.3):1.24*d))
    // Settle flat in world space with the original bearing preserved.
    const normal=this.cotton.copy(zAxis).applyQuaternion(item.quaternion)
    this.handleQ.setFromUnitVectors(normal,yAxis).multiply(item.quaternion)
    item.quaternion.slerp(this.handleQ,ramp(air,flight*.44,flight))
    item.position.y=max(deck+this.clearance(item.geometry instanceof Linen),item.position.y-gravity*air*air)
  }
  private tumble(t:number,deck:number,quiet:number){
    const item=this.held
    const yaw=-.45,impact=Math.sqrt(max(.00001,(this.origin.y-.111*item.scale.y)/4.905))
    const after=max(0,t-impact),spin=min(1,after/.69)
    // Porcelain hits crown first, rebounds, then rocks back onto the lip.
    const roll=spin*(2-spin)
    const bounce=quiet*(.064*sin(PI*min(1,after/.216))+.014*sin(PI*ramp(after,.216,.36)))
    const tilt=PI*(min(1,t/impact)+.5*roll)
    const distance=min(t,impact)*.93+roll*.154*item.scale.y
    // The cage knocks the shell up and inwards, clear of the grasping wrist.
    item.position.x+=sin(yaw)*distance-.245*ramp(t,0,.26)
    item.position.z+=cos(yaw)*distance
    item.quaternion.setFromAxisAngle(yAxis,yaw).multiply(this.handleQ.setFromAxisAngle(xAxis,tilt))
    if(t<.19)item.quaternion.slerp(this.rotationAtRelease,1-ramp(t,0,.19))
    const height=this.origin.y-4.905*t*t+.178*sin(PI*min(1,t/impact))
    item.position.y=deck+(height>.32?height:max(height,this.clearance(true)))+bounce
  }
  draw(s:WorldState,actor:Player,p:Pose,deck:number){
    if(!actor.frame.visible)return
    const person=people[s.stage],id=person.id
    const key=part(id)[3]
    const dead=s.torn.includes(s.stage)
    const u=s.phase==='result'?(s.shotAge??3.5*s.progress)-reactionTiming(s.stage,dead):-5
    const quiet=s.reduced?.32:1
    const item=this.show(key,p.opacity)
    actor.focusItem=id==='V002'||id==='V003'||id==='V007'?item.position:undefined
    if(id==='V008')this.dario.draw(s,p,deck)
    if(id==='V010'){this.valerio.draw(s,actor,p,deck,item,u,dead);return}
    if(id==='V009'){this.nadia.draw(s,actor,p,deck,item,u,dead);return}
    if(id==='V011'){this.claudia.draw(s,actor,p,deck,item,u,dead);return}
    if(id==='V012'){this.ernesto.draw(s,actor,p,deck,item,u,dead);return}
    if(id==='V014'){this.youssef.draw(s,actor,p,deck,item,u,dead);return}
    if(id==='V013'){this.giada.draw(s,actor,p,deck,item,u,dead);return}
    if(id==='V004'){this.samira.draw(actor,p,deck,u,dead,item,s.reduced);return}
    if(id==='V005'){this.guido.draw(s,actor,p,deck,item,u,dead);return}
    if(id==='V006'){this.irene.draw(actor,p,deck,u,dead,item);return}
    if(id==='V003'){this.giulio.draw(actor,p,deck,u,dead,item);return}
    if(id==='V002'){this.marta.draw(s,actor,p,deck,item,u,dead,wardPose);return}
    if(id==='V007'){
      // The handset comes to rest inside the raised strip of the switchboard.
      const apron=deck*(3.57/3.584)
      item.geometry=this.line.phone
      if(u>=handsetRelease){
        const air=u-handsetRelease
        this.detach(s,actor,p,key,-1,handsetRelease,air,deck)
        this.line.fall(item,air,apron,quiet)
      }else{
        this.dropId=''
        this.line.hold(actor,item)
      }
      this.line.draw(actor,p,item,u,dead,apron)
      return
    }
    if(id==='V029'){this.ada.draw(s,actor,p,deck,item);return}
    if(id==='V036'){
      item.geometry=this.packet
      item.scale.set(1.37,1.37,1)
    }
    if(id==='V043')item.geometry=this.elia.cover
    const d=p.target?-1:(p.lateral??1)
    const light=paper.has(key)
    const sheet=earlyRelease(id)
    const release=releaseDelay(p,key,sheet,light)
    if(id==='V071')item.geometry=this.lia.tag
    if(dead&&u>=release){
      const t=u-release
      this.detach(s,actor,p,key,d,release,t,deck)
      if(p.recline!==undefined){
        // Cast the token clear of the mattress from the actual point of
        // release. The other hand can no longer drag it through a patient.
        const outward=ramp(t,0,.436),settle=ramp(t,.19,.648)
        const arc=.138*sin(PI*min(1,t/.49))
        item.position.x+=(p.x-.882-item.position.x)*outward
        item.position.z+=(p.z-1.727-item.position.z)*settle+.096*ramp(t,0,.151)
        item.rotation.x+=(-PI*.5-item.rotation.x)*settle
        item.rotation.z+=.68*quiet*settle
        item.position.y+=(deck+this.clearance()-item.position.y)*settle+arc
        return
      }
      if(key==='mask'){
        this.tumble(t,deck,quiet)
        return
      }
      if(id==='V071'){
        this.lia.drift(t,deck,item,d,quiet)
      }else if(id==='V036'){
        this.wax.draw(t,deck,item,d,quiet,actor.height)
      }else if(p.letter){
        // Air catches the flap after her fingers release. Preserve the final
        // horizontal bearing and come to rest a folded edge above the floor.
        // Rest on both edges of the folded GLB, keeping its centre arched.
        const folded=!!this.envelope&&!!this.flap
        const height=folded?.02135:-item.geometry.boundingBox!.min.z
        const speed=.71
        const flight=(Math.sqrt(speed*speed+10.08*max(.001,this.origin.y-height))-speed)/5.04
        const air=min(t,flight),k=air/flight
        const flutter=quiet*sin(PI*k)
        item.position.x-=.012*air+.107*flutter*sin(6.6*k)
        // With less flutter, slide the free edge past the extended index.
        const drift=.025*(1-quiet)
        item.position.z+=drift*ramp(air,0,.15)+(.34-drift)*ramp(air,.168,flight)
        item.rotateZ(.52*k+.38*flutter*cos(7*k))
        item.rotateX(.37*flutter*sin(9*k))
        this.cotton.copy(zAxis).applyQuaternion(item.quaternion)
        this.handleQ.setFromUnitVectors(this.cotton,yAxis).multiply(item.quaternion)
        item.quaternion.slerp(this.handleQ,ramp(k,.04,.96))
        if(folded)item.rotateY(-.10542*ramp(k,.62,.96))
        item.position.y=max(deck+height,item.position.y-speed*air-2.52*air*air)
      }else{
        this.airborne(key,t,d,deck,quiet,light,sheet)
      }
    }else{
      this.dropId=''
      this.seat(s,actor,p,key,d,u,dead,deck)
      if(id==='V036')this.wax.draw(-1,deck,item,d,quiet,actor.height)
    }
    if(id==='V071')this.lia.draw(actor,p,deck,item,u,dead,release,s.reduced)
    if(id==='V043')this.elia.draw(u,dead,s.reduced,deck)
    if(person.wardId===MOBILE){
      const socket=servicePose(s)
      this.trolley.visible=true
      this.trolley.position.set(socket.x+.018,deck,socket.z)
      for(const wheel of this.wheels)wheel.rotation.set(0,PI/2,(socket.z+4.46)/.091,'YXZ')
    }
    if(id==='V092'){
      if(this.envelope){
        item.visible=false
        this.envelope.visible=true
        if(this.flap){
          this.flap.morphTargetInfluences![this.flap.morphTargetDictionary!.Fold]=dead?ramp(u,.392,.872):0
        }
        this.envelope.position.copy(item.position)
        this.envelope.quaternion.copy(item.quaternion)
        for(const m of this.letterStock)m.opacity=p.opacity
      }
      if(dead){
        this.insert.draw(item,u,deck,this.flap?ramp(u,.392,.872):0,quiet,p.opacity)
        if(this.insert.visible)actor.focusItem=this.insert.centre
      }
      this.seal.visible=!this.envelope
      this.seal.material.opacity=p.opacity
      this.seal.position.copy(item.position).add(this.cotton.copy(zAxis).applyQuaternion(item.quaternion).multiplyScalar(.012))
      this.seal.quaternion.copy(item.quaternion)
      const pulse=span((s.time+.17)%.85,0,.078,.115,.31)
      const loss=dead?ramp(u,.01,.35):0
      this.pulse.value=pulse*quiet*(1-loss)
      this.bleed.value=dead?ramp(u,.008,.293)*quiet:0
      this.seal.scale.setScalar((1+.21*pulse*quiet)*(1-loss))
    }
  }
  dispose(){
    this.closed=true
    this.elia?.dispose()
    this.wax?.dispose()
    this.packet.dispose()
    this.insert.dispose()
    this.lia?.dispose()
    this.dario?.dispose()
    this.valerio?.dispose()
    this.nadia?.dispose()
    this.claudia?.dispose()
    this.ernesto?.dispose()
    this.youssef?.dispose()
    this.giada?.dispose()
    this.samira?.dispose()
    this.guido?.dispose()
    this.irene?.dispose()
    this.giulio?.dispose()
    this.marta?.dispose()
    this.line?.dispose()
    this.ada?.dispose()
    for(const mesh of this.models.values())mesh.dispose()
    this.steel.dispose()
    this.seal.geometry.dispose()
    this.seal.material.dispose()
    this.trolley.geometry.dispose()
    this.wheels[0]?.geometry.dispose()
  }
}
