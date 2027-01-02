import {
  Box3,BoxGeometry,BufferAttribute,BufferGeometry,CylinderGeometry,Group,Mesh,
  MeshStandardMaterial,Quaternion,SphereGeometry,TorusGeometry,Vector3,type Object3D
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {catalogue,people,MOBILE} from '../story'
import type {WorldState} from '../world'
import {reactionTiming} from '../reactions'
import {servicePose} from './places'
import {part,signature,type Token} from './castScore'
import {ramp,span,type Player,type Pose} from './castMotion'
import {wardPose} from './castBay'
import {gripDepth} from './castWrists'
import {SiroMask} from './siroMask'

const {PI,sin,cos,min,max}=Math
const black=.023,tin=.34,white=.75,bone=.53
const xAxis=new Vector3(1,0,0),yAxis=new Vector3(0,1,0),zAxis=new Vector3(0,0,1)
const rigidFace=new Set<Token>(['letter','mail','recipes','book','chart','register','notice','score','map','tile','tag',
  'portrait','card','foil','ticket','badge','tape','camera','film','negative','sheet','cloth','keysIvory','buckle','brace','band'])
const paper=new Set<Token>(['letter','mail','card','notice','tag','portrait','cloth','film','ticket','sheet','negative','map'])
type Shape=Token|'trolley'|'wheelset'

/** One indexed buffer per keepsake. All dimensions in metres. Only the
 * held object draws, and the same buffers travel through the second run. */
function form(key:Shape){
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
    case 'wrench':case 'keys':case 'fork':case 'tongs':case 'needle':case 'brush':case 'match':case 'jack':case 'pencil':{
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
        if(key==='fork'||key==='wrench'){
          for(const d of [-1,1])shaft(r,key==='fork'?.143:.04,tin,d*.027,key==='fork'?.17:.12)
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
        disc(0,-.012,.013,.022,.008,.064)
        loop(0,-.012,.019,.015,.002,tin)
      }else{
        box(0,0,-.014,.246,.227,.029,key==='recipes'?.36:.064)
        if(key==='book'||key==='score'||key==='register'){
          for(const d of [-1,1])leaf(d*.057,0,.005,.109,.212,bone,key==='score'?12:8)
        }else leaf(0,0,.006,.228,.21,bone,key==='map'?0:10)
        if(key==='map')for(let j=-2;j<=2;j++)box(j*.031,0,.009,.003,.177,.002,.047,sin(j)*.29)
      }
      break
    }
    case 'tile':case 'tag':case 'portrait':case 'card':case 'foil':case 'shard':case 'wedge':
    case 'ticket':case 'badge':case 'cloth':case 'sheet':{
      if(key==='cloth'||key==='sheet'||key==='foil'){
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

const neutral=(m:MeshStandardMaterial,pulse:{value:number})=>{
  m.metalness=.07
  m.roughness=.74
  m.transparent=true
  m.onBeforeCompile=shader=>{
    // Keep the original embossed wax and stretch the actual flap with
    // the heartbeat. A second disc would hide the engraving or float.
    shader.uniforms.sealPulse=pulse
    shader.vertexShader='uniform float sealPulse;\n'+shader.vertexShader.replace('#include <morphtarget_vertex>',`
      #include <morphtarget_vertex>
      vec2 wax=position.xy-vec2(0.,-.004);
      float centre=1.-smoothstep(.015,.032,length(wax));
      transformed.xy+=sealPulse*.15*centre*wax;
      transformed.z+=.0031*centre*sealPulse;
    `)
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      diffuseColor.rgb=vec3(dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)));
    `)
  }
}

export class Keepsakes extends Group{
  private readonly models=new Map<Token,BufferGeometry>()
  private readonly steel=new MeshStandardMaterial({vertexColors:true,metalness:.34,roughness:.48,transparent:true})
  private readonly held=new Mesh<BufferGeometry,MeshStandardMaterial>(undefined,this.steel)
  private readonly trolley=new Mesh(form('trolley'),this.steel)
  private readonly wheels:Mesh[]=[]
  private readonly seal=new Mesh(new CylinderGeometry(.027,.027,.014,17).rotateX(PI/2),
    new MeshStandardMaterial({color:0x292929,roughness:.34,metalness:.12,transparent:true}))
  private envelope?:Object3D
  private readonly pulse={value:0}
  private flap?:Mesh
  private readonly letterStock:MeshStandardMaterial[]=[]
  private readonly palm=new Vector3()
  private readonly cotton=new Vector3()
  private readonly handleQ=new Quaternion()
  private dropId=''
  private dropTake?:number
  private dropReduced=false
  private readonly origin=new Vector3()
  private readonly rotationAtRelease=new Quaternion()
  private readonly sizeAtRelease=new Vector3()
  constructor(){
    super()
    this.name='Oggetti dei testimoni'
    this.visible=false
    for(const person of catalogue){
      const key=part(person.id)[3]
      if(!this.models.has(key)){
        const shape=form(key)
        shape.computeBoundingBox()
        this.models.set(key,shape)
      }
    }
    const axle=form('wheelset')
    for(const side of [-1,1])for(const front of [-1,1]){
      const wheel=new Mesh(axle,this.steel)
      wheel.position.set(.281*side,.091,.181*front)
      this.wheels.push(wheel)
      this.trolley.add(wheel)
    }
    this.held.geometry.dispose()
    this.held.geometry=this.models.get('keys')!
    this.add(this.held,this.trolley,this.seal)
    this.trolley.name='Stazione mobile · telaio e quattro ruote'
  }
  fit(source?:Object3D){
    if(!source)return
    const box=new Box3().setFromObject(source)
    const size=box.getSize(new Vector3())
    source.position.sub(box.getCenter(new Vector3()))
    const wrap=new Group()
    wrap.add(source)
    wrap.scale.set(.32/size.x,.198/size.y,.010/size.z)
    this.envelope=wrap
    source.traverse(child=>{
      if(child instanceof Mesh){
        if(child.morphTargetDictionary?.Fold!==undefined)this.flap=child
        neutral(child.material,this.pulse)
        this.letterStock.push(child.material)
      }
    })
    wrap.visible=false
    this.add(wrap)
  }
  private locate(actor:Player,d:number){
    const joint=actor.joints[d>0?'wristL':'wristR'],f=actor.frame
    return this.palm.set(-d*.034,-.107,.023).applyQuaternion(joint.q).add(joint.p)
      .multiply(f.scale).applyQuaternion(f.quaternion).add(f.position)
  }
  private support(actor:Player,d:number,thickness:number){
    const wrist=actor.joints[d>0?'wristL':'wristR'],f=actor.frame,item=this.held
    const axis=this.cotton.copy(zAxis).applyQuaternion(item.quaternion)
      .applyQuaternion(this.handleQ.copy(f.quaternion).invert()).multiply(f.scale)
      .applyQuaternion(this.handleQ.copy(wrist.q).invert())
    const delta=gripDepth(actor.body,d,axis)-axis.dot(this.palm.set(-d*.034,-.107,.023))
    item.translateZ(delta+thickness+.003)
    item.translateX(.032*d)
    item.translateY(.023)
  }
  private show(key:Token,opacity:number){
    this.visible=opacity>.01
    this.held.visible=true
    this.held.name=key
    this.held.geometry=this.models.get(key)!
    this.held.scale.setScalar(1)
    this.steel.opacity=opacity
    this.trolley.visible=this.seal.visible=false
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
    const left=dead?0:span(u,.086,.37,.71,1.39)
    const seed=signature(id,19)
    const rocking=.09*quiet*sin((2.08+seed)*p.t+seed*3.1)
    const pitch=rescue==='fold'?.62:rescue==='polish'?.34:.17
    item.position.copy(this.locate(actor,d))
    item.rotation.set(-.14+rocking-.37*left,actor.frame.rotation.y-.22*d,.11*d+rocking+pitch*left)
    if(key==='watch'||key==='coin'||key==='wheel'||key==='fan'){
      item.rotateZ(s.time*quiet*(key==='coin'?1.66:key==='watch'?-.55:2.33))
    }
    if(key==='sheet'||key==='cloth'||key==='ribbon'){
      item.scale.x=1+.44*left
      item.rotation.y+=.21*quiet*sin(s.time*5.7)
    }
    if(key==='crocus'||key==='flower')item.scale.x=.94+.15*(p.breath??0)
    if(p.letter){
      // A packet with its right edge 57mm beyond the heel of the hand.
      // Both the wrist and the paper share the same two-bone target.
      // After release the paper clears the fingertips in its own plane.
      const f=actor.frame
      item.quaternion.copy(f.quaternion).multiply(actor.letterTurn)
      item.position.copy(actor.letterWrist).multiply(f.scale).applyQuaternion(f.quaternion).add(f.position)
      item.translateX(-.057*actor.height-.16)
      item.translateY(-.014*actor.height)
      item.translateZ(.033*actor.height)
      if(dead){
        item.translateX(-.132*ramp(u,.137,.259))
      }
    }else if(rigidFace.has(key))this.support(actor,d,key==='letter'?.011:-item.geometry.boundingBox!.min.z)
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
    if(this.dropId!==id||this.dropTake!==s.introId||this.dropReduced!==s.reduced){
      const at={...s,time:s.time-t,shotAge:reactionTiming(s.stage,true)+release}
      const pose=wardPose(at,deck)
      try{
        actor.pose(pose)
        this.seat(at,actor,pose,key,d,release,true,deck)
        this.origin.copy(item.position)
        this.origin.y-=deck
        this.rotationAtRelease.copy(item.quaternion)
        this.sizeAtRelease.copy(item.scale)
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
    const d=p.target?-1:(p.lateral??1)
    const light=paper.has(key)
    const release=p.letter?.259:p.recline!==undefined?.074:key==='mask'?.04:light?.19:.075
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
      if(p.letter){
        // Air catches the flap after her fingers release. Preserve the final
        // horizontal bearing and come to rest a folded edge above the floor.
        const flight=Math.sqrt(max(.001,this.origin.y-.019)/2.52)
        const air=min(t,flight),k=air/flight
        const flutter=quiet*sin(PI*k)
        item.position.x-=.113*ramp(air,0,.199)+.081*flutter*sin(7*k)
        item.position.z+=.34*k*(2-k)
        item.rotateZ(.36*flutter*sin(9*k))
        item.rotateX(.49*flutter*sin(11*k))
        this.cotton.copy(zAxis).applyQuaternion(item.quaternion)
        this.handleQ.setFromUnitVectors(this.cotton,yAxis).multiply(item.quaternion)
        item.quaternion.slerp(this.handleQ,ramp(k,.04,.96))
        item.position.y=max(deck+this.clearance()+.006,item.position.y-2.52*air*air)
      }else{
        const depth=max(0,this.origin.y)
        const gravity=light?1.39:4.905
        const flight=Math.sqrt(max(.00001,depth)/gravity)
        const air=min(t,flight)
        const settle=ramp(air,0,flight+.001)
        const drift=light?.21*sin(air*4.28):.084
        item.position.x-=settle*d*(.136+quiet*drift)
        item.position.z+=.27*air
        item.rotateZ(quiet*settle*(light?.45*sin(air*4.3):1.24*d))
        // Settle flat in world space with the original bearing preserved.
        const normal=this.cotton.copy(zAxis).applyQuaternion(item.quaternion)
        this.handleQ.setFromUnitVectors(normal,yAxis).multiply(item.quaternion)
        item.quaternion.slerp(this.handleQ,ramp(air,flight*.44,flight))
        item.position.y=max(deck+this.clearance(),item.position.y-gravity*air*air)
      }
    }else{
      this.dropId=''
      this.seat(s,actor,p,key,d,u,dead,deck)
    }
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
      this.seal.visible=!this.envelope
      this.seal.material.opacity=p.opacity
      this.seal.position.copy(item.position).add(this.cotton.copy(zAxis).applyQuaternion(item.quaternion).multiplyScalar(.012))
      this.seal.quaternion.copy(item.quaternion)
      const pulse=span((s.time+.17)%.85,0,.078,.115,.31)
      const loss=dead?ramp(u,.01,.35):0
      this.pulse.value=pulse*quiet*(1-loss)
      this.seal.scale.setScalar((1+.21*pulse*quiet)*(1-loss))
    }
  }
  dispose(){
    for(const mesh of this.models.values())mesh.dispose()
    this.steel.dispose()
    this.seal.geometry.dispose()
    this.seal.material.dispose()
    this.trolley.geometry.dispose()
    this.wheels[0].geometry.dispose()
  }
}
