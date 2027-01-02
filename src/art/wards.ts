import {
  BoxGeometry,Color,CylinderGeometry,DynamicDrawUsage,Group,InstancedMesh,
  Matrix4,Quaternion,Vector3,type DataTexture
} from 'three'
import {roomAt,slotOf,atDoor} from './route'
import {people} from '../story'
import layout from './wards.json'
import type {WorldState} from '../world'
import type {RailTravel,RoomPose} from './placePlan'
import {independentSet,type servicePose} from './places'
import {WardSurface,finish} from './wardSurface'
import {reactionTiming} from '../reactions'
import {clamp,smooth,type P} from './ink'

const {sin,cos,abs,min,max,PI,hypot}=Math
const TAU=2*PI
const rise=(x:number,a:number,b:number)=>smooth((x-a)/(b-a))
type Arm=ReturnType<typeof servicePose>
const rooms=layout.wards,portals=layout.doors
export const hospital=layout

/** Track along the common centreline. The wheels still integrate signed
 * distance in RailTravel. Only the scenery uses this local floating origin. */
const passages=rooms.slice(1).map((w,i)=>w.origin.map((v,j)=>(v+rooms[i].origin[j])*.5))
function station(slot:number){
  const i=roomAt(slot)
  return !people[slot]?undefined:atDoor(slot)?passages[i]:rooms[i].origin
}
export function wardCamera(s:WorldState){
  const k=s.stage,t=s.shotAge??s.time
  const active=station(k)!,next=station(k+1),prev=station(k-1)
  const arrive=prev&&s.phase==='play'?.14*(1-rise(t,0,.82)):0
  const depart=next?(s.phase==='result'?.86*rise(t,2.54,3.5):s.phase==='scare'?.86:0):0
  const y=active[1]+depart*((next?.[1]??0)-active[1])+arrive*((prev?.[1]??0)-active[1])
  const z=active[2]+depart*((next?.[2]??0)-active[2])+arrive*((prev?.[2]??0)-active[2])
  return {y,z}
}

/** The stored door belongs to both neighbours. A previous board retains the
 * verdict even while the next act is being prepared beyond the threshold. */
export function wardAction(s:WorldState,ward:number){
  const id=slotOf(ward)
  const known=id<s.deaths+s.saves
  const dead=known&&s.torn.includes(id)
  const timing=reactionTiming(id,dead)
  const t=known?id===s.stage&&s.phase==='result'?(s.shotAge??s.time)-timing:5:-5
  const hit=rise(t,-.173,.39)
  return {dead,t,hit,alive:!dead&&known,changed:dead?hit:-hit,known}
}
type Action=ReturnType<typeof wardAction>

export class WardArchitecture extends Group{
  private readonly surfaces:WardSurface
  private readonly boxes:InstancedMesh
  private readonly translucent:InstancedMesh
  private readonly rounds:InstancedMesh
  private readonly transform=new Matrix4()
  private readonly size=new Vector3()
  private readonly midpoint=new Vector3()
  private readonly orientation=new Quaternion()
  private readonly axis=new Vector3(0,1,0)
  private readonly xAxis=new Vector3(1,0,0)
  private readonly zAxis=new Vector3(0,0,1)
  private readonly tint=new Color()
  private elevation=0
  private along=0
  private time=0
  private level=0
  private calm=1
  private drops:P=[0,0,0]
  constructor(noise:DataTexture){
    super()
    this.name='Ospedale · reparti e raccordi'
    this.surfaces=new WardSurface(noise)
    const cube=new BoxGeometry(1,1,1)
    this.boxes=new InstancedMesh(cube,this.surfaces.solid,456)
    this.rounds=new InstancedMesh(new CylinderGeometry(1,1,1,10),this.surfaces.solid,376)
    this.translucent=new InstancedMesh(cube,this.surfaces.thin,56)
    this.boxes.name='Spessori e passaggi'
    this.rounds.name='Impianti'
    this.translucent.name='Acqua e vetro'
    for(const mesh of [this.boxes,this.rounds,this.translucent]){
      mesh.setColorAt(0,this.tint)
      mesh.instanceColor!.setUsage(DynamicDrawUsage)
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      mesh.count=0
      mesh.frustumCulled=false
      this.add(mesh)
    }
  }
  private put(mesh:InstancedMesh,kind:string,light:number,age:number){
    const material=finish[kind]
    if(material===undefined||mesh.count>=mesh.instanceMatrix.count)throw Error('Volume del reparto non valido '+kind)
    this.transform.compose(this.midpoint,this.orientation,this.size)
    mesh.setMatrixAt(mesh.count,this.transform)
    mesh.setColorAt(mesh.count++,this.tint.setRGB(material,light,age))
  }
  private block(x:number,y:number,z:number,w:number,h:number,l:number,kind='steel',light=1,age=0,tilt=0,axis=this.zAxis){
    if(w<=0||h<=0||l<=0||z+this.along+l*.5< -22.1||z+this.along-l*.5>9.2)return
    this.midpoint.set(x,y+this.elevation,z+this.along)
    this.size.set(w,h,l)
    this.orientation.setFromAxisAngle(axis,tilt)
    this.put(kind==='glass'||kind==='water'||kind==='brine'||kind==='mist'||kind==='puddle'?this.translucent:this.boxes,kind,light,age)
  }
  private duct(a:readonly number[],b:readonly number[],r:number,kind='steel',light=1,bore=0){
    const z=(a[2]+b[2])*.5
    if(min(a[2],b[2])+this.along>9.2||max(a[2],b[2])+this.along< -22.1)return
    this.midpoint.set((a[0]+b[0])*.5,(a[1]+b[1])*.5+this.elevation,z+this.along)
    this.size.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    const length=this.size.length()
    if(length<.0001)return
    this.orientation.setFromUnitVectors(this.axis,this.size.divideScalar(length))
    this.size.set(r,length,r)
    this.put(this.rounds,kind,light,-bore)
  }
  private elbow(a:readonly number[],b:readonly number[],r:number,kind:string){
    this.duct(a,b,r,kind)
    if(this.level===2||r<.08)return
    const l=hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
    const f=min(.34,.119/l)
    this.duct(a,[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f],r*1.126,
      kind==='tissue'?kind:'paint',1.33)
  }
  private rib(x:number,y:number,z:number,r:number,kind='steel',wide=.065,count=12){
    for(let i=0;i<count;i++){
      const a=i/count*TAU,b=(i+1)/count*TAU
      this.duct([x,y+r*sin(a),z+r*cos(a)],[x,y+r*sin(b),z+r*cos(b)],wide,kind)
    }
  }
  private frame(id:number){
    const {at,width,height}=portals[id]
    const x=width*.5+.15,z=at[2],y=at[1]
    for(const d of [-1,1]){
      this.block(x*d,y+.5*height,z,.3,height,.38,'paint')
      this.block(x*d,y+.119,z,.666,.238,.601,'steel')
      this.block(x*d,y+height-.282,z,.552,.691,.461,'steel')
      this.block((x-.149)*d,y+height-.653,z+.208,.083,.162,.065,'lamp')
      this.block((x+.167)*d,y+1.219,z,.144,1.576,.447,'rubber')
      // Shallow slope between the absolute sill and each adjacent deck.
      for(const entry of [true,false]){
        const neighbour=rooms[id-(entry?0:1)]
        if(!neighbour)continue
        const rise=neighbour.origin[1]+layout.deck-y
        const span=1.79
        this.block(6.488*d,y+rise*.5-.041,z+(entry?-1:1)*span*.5,
          1.03,.082,hypot(span,rise),'paint',.89,0,(entry?1:-1)*Math.atan2(rise,span),this.xAxis)
      }
    }
    // A transom spans the central opening behind the track braces, with
    // left and right cut-outs for the rigid vertical supports at x ±4.67.
    this.block(0,y+height+.128,z,7.99,.256,.43,'concrete')
    for(const d of [-1,1])this.block(d*5.706,y+height+.128,z,.998,.256,.43,'concrete')
  }
  private solids(id:number,a:Action){
    const room=rooms[id],die=a.dead?a.hit:0,live=a.alive?a.hit:0
    for(const part of room.solids){
      const {name,material}=part
      let [x,y,z]=part.at
      const [w,h,l]=part.size
      let light=1,damage=0
      if(name==='Galleggiante')y+=.56*die-1.228*live
      if(name==='Gabbia vuota')y+=4.68*die
      if(name==='Contrappeso')y+=3.42*die-.41*live
      if(name==='Cabina')y-=3.42*die-.41*live
      if(name==='Vetro di scarico')damage=die
      if(name==='Persiana')z+=live*1.514
      if(name.startsWith('Scaffale'))x+=Math.sign(x)*(.521*live-.051*die)
      if(name==='Quadro pompe')light+=.62*die
      if(name.startsWith('Parete viva'))x+=Math.sign(x)*.087*a.changed
      this.block(x,y,z,w,h,l,material,light,damage)
      if(name.startsWith('Letto ')){
        for(const d of [-1,1])for(const e of [-1,1]){
          const xx=x+d*.938,zz=z+e*.49
          this.duct([xx,-3.54,zz],[xx,y-.13,zz],.042,'paint')
          this.block(xx,-3.478,zz,.143,.193,.173,'rubber')
        }
        this.block(x,y+.224,z,2.471,.115,1.234,'linen')
        this.block(x+Math.sign(x)*.804,y+.332,z,.464,.155,.843,'linen')
      }
      if(name.startsWith('Scaffale')){
        for(let i=0;i<6;i++){
          const kick=a.t-.102*i
          const dz=kick<0?0:die*.119*sin(22*kick)*Math.exp(-2.39*kick)*this.calm
          this.block(x,y-2.398+i*.91,z+.397+dz,w+.072,.188,.31,'steel',1.38)
          if(this.level<2)for(let f=0;f<3;f++)this.block(x-.66+f*.64,y-2.022+i*.91,z+.461+dz,
            .597,.523-.093*f,.235,'linen',.528+.138*f)
        }
      }
    }
    for(const pipe of room.pipes){
      const p=pipe.route
      for(let j=1;j<p.length;j++)this.elbow(p[j-1],p[j],pipe.radius,pipe.material)
    }
  }
  private details(id:number,a:Action){
    const t=this.time,u=a.t,d=a.dead?a.hit:0,l=a.alive?a.hit:0,depth=this.level
    const motion=this.calm
    const damp=(x:number)=>x<0?0:Math.exp(-2.87*x)*sin(17*x)
    switch(id){
      case 0:{
        const ratchet=(rise(u,-.51,-.4)+rise(u,-.33,-.22)+rise(u,-.11,0))/3
        for(let i=0;i<8;i++){
          this.block(-6.862,1.099,-6.84-i*.45,.09,1.817,.043,'steel')
          this.block(-6.793,1.113,-6.84-i*.45,.085,1.62,.31,'paint',
            .84,0,l*.842-(a.dead?ratchet*.413:0),this.axis)
        }
        this.block(7.826,-3.791,-9.897,2.911,.035,9.712,'water')
        break
      }
      case 1:{
        // A vented lift on the opposite wall is empty when the pressure peaks.
        const level=-2.681+4.68*d
        for(const x of [-8.767,-6.318]){
          this.block(x,level+1.449,-10.928,.105,2.728,.121,'paint')
          this.block(x,level+1.449,-13.443,.105,2.728,.121,'paint')
          this.block(x,level+2.824,-12.182,.108,.107,2.68,'paint')
          this.duct([x,level+2.846,-12.184],[x,6.928,-12.184],.043)
        }
        this.block(-7.539,level+2.824,-12.18,2.728,.211,2.861,'paint')
        this.block(-7.539,level+2.681,-10.789,1.924,.062,.1,'lamp',.525)
        for(let i=0;i<14;i++){
          const y=-1.873+.267*i
          this.block(5.928,y,-10.111,.048,.054,i%3===0?.675:.391,
            y<.336+d*.53-l*1.231?'lamp':'paint',.581)
        }
        const fluid=-3.417+.42*d-1.383*l
        this.block(7.868,fluid,-10.318,3.257,.05,8.588,'water')
        for(let j=0;j<5;j++)this.block(7.98,fluid+.054+j*.076,-14.549,3.461,.046,.048,'paint',.747)
        break
      }
      case 2:{
        const cab=-1.512-3.42*d+.41*l
        for(const z of [-8.067,-10.811]){
          this.block(-8.471,cab+1.72,z,.153,3.31,.153,'paint')
          this.block(-6.281,cab+1.72,z,.153,3.31,.153,'paint')
          this.block(-7.376,cab+3.377,z,2.38,.095,.189,'steel')
          this.duct([-7.376,cab+3.387,z],[-7.376,8.454,z],.043)
        }
        this.block(-7.376,cab+3.479,-9.44,2.526,.168,3.079,'steel')
        this.block(-7.376,cab+3.316,-8.222,1.582,.093,.149,'lamp',.42+.75*l)
        const drift=l*(.524+.095*damp(u)*motion)
        this.block(-7.364+drift,cab+.669,-9.442,1.175,.152,2.58,'linen')
        for(const e of [-1,1])this.block(-7.364+drift,cab+.366,-9.442+e*.93,.739,.473,.101,'steel')
        this.rib(-6.115,-1.993,-12.204,1.194,'paint',.087,16)
        const phase=t*1.614+motion*(1-d)*sin(t*3.71)
        for(let j=0;j<6;j++){
          const q=phase+j*TAU/6
          this.block(-6.115,-1.993+.589*cos(q),-12.204+.589*sin(q),.143,1.104,.258,'steel',.92,0,q,this.xAxis)
        }
        break
      }
      case 3:{
        for(let i=0;i<14;i++){
          const z=-6.903-i*.557,cast=rise(u-.043*i,-.202,.376)
          const light=.182+(a.alive?1.09*cast:0)
          this.block(6.068,1.069,z,.043,.694,.099,'ceramic',light)
          this.block(6.066,1.138,z,.047,.115,.427,'ceramic',light)
        }
        for(const sign of [-1,1]){
          const pressure=a.dead?rise(u,.057*sign,.211+.071*sign):0
          this.block(-6.163,2.22+sign*(.44-.228*pressure),-9.14,.46,.18,.231,'paint')
        }
        if(d>0)this.duct([-6.18,2.224,-7.214],[-6.18,2.224,-7.214-3.851*d],.184,'blood')
        break
      }
      case 4:{
        for(let j=0;j<11;j++){
          const h=-3.596+.777*j
          this.duct([-7.036,h,-7.178],[-7.036,h,-11.283],.164,'steel',.824+.18*(j%3))
          this.duct([-7.036,h,-7.178],[-6.721,h,-7.021],.162,'ceramic')
        }
        this.duct([-6.723,-3.875,-7.019],[-6.723,4.467,-7.019],.228,'paint')
        this.rib(-6.29,-.491,-10.27,1.722,'paint',.129,18)
        for(let j=0;j<8;j++){
          const r=j*PI*.25+a.changed*.46
          this.duct([-6.29,-.491,-10.27],[-6.29,-.491+1.722*cos(r),-10.27+1.722*sin(r)],.057,'steel',1-.49*l)
        }
        for(let j=0;j<10;j++)this.block(6.241,.132+j*.241,-10.666,.34,.166,3.273,'paint',1,0,d*.984)
        if(depth<2)this.steam(-6.823,-.94,-8.73,1-l+.31*d)
        break
      }
      case 5:{
        for(let j=0;j<4;j++){
          this.block(-6.031,-1.914+1.311*j,-9.685+1.514*l,.179,.235,.622,'paint')
          this.block(6.481,.543,-7.276-j*2.174,.721,5.61,.223,'rubber')
        }
        this.block(-6.011,-.223,-8.621+1.514*l,.137,2.42,.23,'steel')
        this.block(-6.077,-.063,-11.927,.091,4.916,2.316,'glass',.65,d)
        if(d>0)for(let j=0;j<12;j++){
          const v=rise(u-.041*j,-.107,1.417)
          this.block(-5.924,2.11-5.403*v*v,-12.867+.17*j,.093,.201,.136,'ceramic',1.45,0,v*(5+j)*motion)
        }
        if(depth<2)this.steam(-6.335,-3.02,-8.887,.329+.312*l)
        break
      }
      case 6:{
        const y=-3.51
        for(const side of [-1,1]){
          this.block(side*6.129,y,-10.208,.089,.092,9.742,'steel')
          this.block(side*8.227,y,-10.208,.09,.092,9.742,'steel')
        }
        this.block(5.994,-.68+l*.88,-13.324+l*1.14,.054,.691,.48,'linen',1.27,0,.377+l*1.046,this.xAxis)
        break
      }
      case 7:{
        for(let j=0;j<11;j++){
          const z=-7.733-.497*j
          const length=4.068+.48*min(j,10-j)
          const ring=1-(a.alive?rise(u,j*.055,.48+j*.055):0)
          const bend=j===5?d*1.039:0
          const y=length-2.53-bend
          this.duct([-6.302,-2.53,z],[-6.302-bend*.423,y,z+.13*bend],.163,
            j===5&&d>.547?'blood':'steel',.775+.321*ring)
          this.duct([-6.302,-2.445,z],[-6.302,-2.132,z],.19,'ceramic')
          this.block(6.381,-2.811+.523*j,-8.743,.122,.127,.258,'steel')
        }
        for(let i=0;i<16;i++)this.block(6.317,.263,-6.992-i*.458,.081,6.673,.044,'paint')
        break
      }
      case 8:{
        const elbow:P=[6.426,2.057+.367*cos(t)*(1-a.hit),-8.667]
        const hand:P=[6.149,1.373,-10.672+.297*sin(t*1.3)*(1-a.hit)]
        this.duct([6.422,5.183,-7.382],elbow,.128,'paint')
        this.duct(elbow,hand,.127,'ceramic')
        this.rib(...hand,.659,'paint',.094,12)
        for(let j=0;j<6;j++){
          const y=hand[1]+.407*cos(j*PI/3),z=hand[2]+.407*sin(j*PI/3)
          this.duct([6.123,y,z],[6.317,y,z],.151,'lamp',1-.562*d)
        }
        this.block(6.279,-1.656,-9.428,.421,.013,.562,'rubber',.64-.48*d)
        break
      }
      case 9:{
        for(const side of [-1,1])for(let i=0;i<6;i++){
          this.duct([6.384*side,2.398+i*.152,-11.177],[6.384*side,2.443+i*.152,-11.177],.32,'ceramic')
          this.block(6.014*side,-.447+i*.277,-13.701,.11,.08,.374,
            a.dead&&u>.047*i?'lamp':'paint',.67)
        }
        for(let j=0;j<8;j++){
          this.duct([-6.119,-3.113+j*.717,-8.53],[-6.119,-3.113+j*.717,-9.542],.044)
        }
        for(const z of [-8.534,-9.54])this.duct([-6.119,-3.482,z],[-6.119,2.936,z],.062)
        break
      }
      case 10:{
        this.block(7.397,-1.713-.49*l,-10.739,2.828,.027,9.738,'water',1.48)
        this.block(-7.39,-4.21+.484*d,-10.739,2.823,.039,9.738,'water',1.28)
        for(let j=0;j<15;j++)this.block(-7.39,-3.524,-6.473-j*.622,3.144,.109,.081,'steel')
        this.rib(6.1,-.314,-11.253,1.022,'paint',.129)
        for(let j=0;j<6;j++){
          const q=t*2.713+TAU*j/6
          this.block(6.1,-.314+.536*cos(q),-11.253+.536*sin(q),.118,.77,.234,'steel',1,0,q,this.xAxis)
        }
        break
      }
      case 11:{
        for(const side of [-1,1])for(let i=0;i<5;i++)for(let j=0;j<4;j++){
          const y=-2.819+j*1.332,z=-6.819-i*1.854
          const chosen=i===1&&j===2&&side<0
          const shift=chosen?.597*l+.251*(1-d):0
          this.block(side*(7.164-shift),y,z,.757,1.249,1.754,'steel',.9-.077*(i%3))
          this.block(side*(6.742-shift),y+.081,z,.112,.129,.711,'rubber')
          this.block(side*(6.731-shift),y+.336,z-.612,.127,.204,.328,'linen',chosen?.611+1.36*l:.512)
        }
        this.block(-6.489,-.779,-8.662,.449,.037,1.872,d>.48?'blood':'steel')
        break
      }
      case 12:{
        for(let j=0;j<17;j++){
          const z=-6.782-j*.477
          const x=6.131+.131*sin(1.15*j)
          const bend=a.dead&&j===7?.289*rise(u,-.243,.053):a.dead&&j===8?.357*rise(u,.139,.401):0
          this.duct([x,-3.528,z],[x-bend,.183,z],.058,'paint')
          this.duct([x-bend,.183,z],[x,3.281,z],.058,'steel')
        }
        for(const y of [-1.252,1.73])this.duct([6.11,y,-6.583],[6.11,y,-14.653],.083,'steel')
        break
      }
      case 13:{
        for(const side of [-1,1])for(let j=0;j<5;j++){
          const age=u-.039*j
          const swallow=a.dead?.317*Math.exp(-((age/.236)**2))+.162*Math.exp(-(((age-.567)/.19)**2)):0
          const radius=.976+.218*l-swallow+.064*motion*sin(t*2.53-.48*j)
          const z=-6.52-j*1.76
          for(let i=-4;i<5;i++){
            const arc=i*PI/9
            this.block(side*(7.481-radius*cos(arc)),radius*2.81*sin(arc),z,
              .611,.991,.649,'tissue',.84+.21*cos(i),0,side*arc*.44)
          }
        }
      }
    }
  }
  private steam(x:number,y:number,z:number,pressure:number){
    const n=this.level===0?13:7
    for(let i=0;i<n;i++){
      const v=(this.time*.218+i/n)%1
      const w=(.22+.412*v)*pressure
      this.block(x+.218*sin(i*7.713+v*3.512),y+3.705*v,z+.441*sin(i*3.726+v*2.282),
        w*1.827,w*1.713,w*1.803,'mist',1,(1-v*v)*rise(v,0,.12),v*2.23)
    }
  }
  private manifold(a:Action,arm:Arm,wall:number){
    // Bellows fold into the wall before travel. In pressure the flange stays
    // level with the filter even as the deck is compressed on a downbeat.
    const delta=arm.z+4.46,reach=arm.reach
    const points:P[]=[
      [3.21,.079,arm.z-.777],[3.21,.079,arm.z-1.144],[3.56,.126,-5.786+delta*.79],
      [4.402,.179,-5.977+delta*.51],[5.41,.217,-6.105+delta*.193],[6.143,.346,-6.234]]
    for(let i=0;i<points.length;i++){
      const p=points[i],f=i/(points.length-1)
      p[0]=6.143+(p[0]-6.143)*(.063+.937*reach)
      p[1]-=this.elevation*(1-f)*reach
      p[2]+=wall*(1-(1-f)*reach)-.241*(1-reach)*(1-f)
      if(i===1)this.duct(points[0],p,.327,'paint',.41,.328)
      if(i>1)this.elbow(points[i-1],p,.327,'paint')
    }
    const [x,y,z]=points[0]
    this.duct([x,y,z],[x,y,z-.091],.423,'steel',.97,.325)
    const flood=a.dead?a.hit:0,drain=a.alive?a.hit:0
    const pool=-3.535-.03*drain+.019*flood
    this.block(3.21,pool,-4.36+wall,1.58+.21*flood,.012,2.037,'puddle',.67+.27*flood,.84-.63*drain)
    if(flood>0&&reach>.1)for(let i=0;i<12;i++){
      // Stagger the spill and integrate each drop to its own landing.
      const v=(a.t-.021*i)/.838
      if(v<=0||v>=1)continue
      const x=3.224+.397*sin(11.376*i),z=arm.z+.217+.328*v
      const y=.034-this.elevation+(pool-.034+this.elevation)*v*v
      this.duct([x,y+.151,z-.04],[x+.021,y,z],.018*motionDrop(this.calm,v),'ceramic',1.31)
    }
  }
  draw(s:WorldState,c:RoomPose,rail:RailTravel,arm:Arm){
    this.visible=s.phase==='play'||s.phase==='result'||(s.phase==='scare'&&!s.event?.final)
    if(!this.visible)return
    this.time=s.time*c.motion
    this.calm=c.motion
    this.level=s.quality>=.83?0:s.quality>=.61?1:2
    this.boxes.count=this.rounds.count=this.translucent.count=0
    const camera=wardCamera(s),id=roomAt(s.stage)
    const dy=layout.deck*(rail.vertical-1)-camera.y
    for(let k=max(0,id-1);k<=min(id+1,rooms.length-1);k++){
      const {origin}=rooms[k]
      this.elevation=origin[1]+dy
      this.along=origin[2]-camera.z
      if(this.along>26||this.along< -30)continue
      const action=wardAction(s,k)
      this.solids(k,action)
      if(this.along>=-14&&this.along<15)this.details(k,action)
    }
    this.elevation=dy
    this.along=-camera.z
    for(let j=max(0,id-1);j<=min(id+2,portals.length-1);j++)this.frame(j)
    this.along=0
    this.elevation=dy+rooms[id].origin[1]
    const action=wardAction(s,id)
    const offset=rooms[id].origin[2]-camera.z
    const plumbed=id===1&&arm.visible&&!independentSet(s,arm.index)
    if(plumbed)this.manifold(action,arm,offset)
    this.drops=[3.245,-3.53,arm.z+.545]
    const splash=plumbed&&action.dead?action.t-.838:-1
    this.surfaces.update(s,c,layout.deck*rail.vertical,splash,this.drops)
    for(const mesh of [this.boxes,this.rounds,this.translucent]){
      mesh.instanceMatrix.needsUpdate=true
      mesh.instanceColor!.needsUpdate=true
    }
  }
  release(){
    this.boxes.dispose()
    this.rounds.dispose()
    this.translucent.dispose()
  }
}
function motionDrop(motion:number,v:number){return (.31+.69*motion)*(.51+v)}
