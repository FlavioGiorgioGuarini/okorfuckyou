import type {DataTexture} from 'three'
import {Ink,clamp,smooth,pigment,type P} from './ink'
import {places,recallItem,type RoomPose} from './placePlan'
import {fanAngle} from './placeMaterial'
import {reactionTiming} from '../reactions'
import {slotOf,roomAt} from './route'
import {people} from '../story'
import type {WorldState} from '../world'

const {sin,cos,PI,exp,abs,max,min}=Math
const TAU=2*PI
const hold=(t:number,a:number,b:number)=>smooth((t-a)/(b-a))
const envelope=(t:number,a:number,b:number,c:number,d:number)=>hold(t,a,b)*(1-hold(t,c,d))
const turn=(t:number,rate:number)=>.5+.5*sin(rate*t)
const strike=(t:number,hz:number,loss:number)=>t>0?sin(t*hz)*exp(-t*loss):0

// These roles supply their own equipment during the encounter.
// Retain the common miniature for any later memory of the ward.
const fitted=new Set(['V004','V005','V006','V009','V010','V011','V012','V013','V014'])
export const independentSet=(s:WorldState,i:number)=>
  (s.phase==='play'||s.phase==='result')&&fitted.has(people[i].id)

/** Pose of the service equipment in metres. The casting, actor, manifold and
 * the moving rods share this transform; the floor rail itself stays in world. */
export function servicePose(s:WorldState) {
  const age=s.shotAge??s.time
  const echo=recallItem(s)
  const memory=echo>=0
  const index=memory?echo:s.stage
  const visible=memory||s.phase==='play'||s.phase==='result'
  const arrive=memory?hold(age,6,6.98):s.phase==='play'?hold(age,0,.82):1
  const leave=memory?hold(age,10.87,12):s.phase==='result'?hold(age,2.91,3.54):0
  const side=people[index].wardId===14?1:places[roomAt(index)].side
  // A floor jack takes the load before the side linkage telescopes out
  // of the next bulkhead's path. No frame of the crossing relies on clipping.
  const reach=memory?1:s.phase==='play'?hold(age,.23,.69):
    s.phase==='result'?1-hold(age,2.184,2.517):0
  const jack=memory?0:s.phase==='play'?1-hold(age,.69,.8):s.phase==='result'?hold(age,2.025,2.184):0
  return {jack,x:3.21*side,y:.079,z:-4.46+(1-arrive)*3.06+leave*3.05,sx:.74*side,index,visible,reach}
}

// Five little rows of punched lettering. Read top to bottom on the toe tag,
// vertically inverted on the surface of the sump in the last Neutral shot.
const letters:Record<string,number[]> = {
 A:[2,5,7,5,5],B:[6,5,6,5,6],D:[6,5,5,5,6],E:[7,4,6,4,7],I:[7,2,2,2,7],
 L:[4,4,4,4,7],M:[5,7,7,5,5],N:[5,7,7,7,5],O:[2,5,5,5,2],R:[6,5,6,5,5],
 S:[3,4,2,1,6],T:[7,2,2,2,2],U:[5,5,5,5,7],V:[5,5,5,5,2],
}
Object.assign(letters,{C:[7,4,4,4,7],F:[7,4,6,4,4],G:[7,4,5,5,7],H:[5,5,7,5,5],J:[1,1,1,5,7],
 K:[5,5,6,5,5],P:[6,5,6,4,4],Q:[7,5,5,7,1],W:[5,5,7,7,5],X:[5,5,2,5,5],Y:[5,5,2,2,2],Z:[7,1,2,4,7]})
const names=new Map<string,number[][]>()
function tagFor(i:number){
  const name=people[i].name
  if(!names.has(name))names.set(name,[...name.normalize('NFD').toUpperCase().replace(/[^A-Z]/g,'')].map(c=>letters[c]))
  return names.get(name)!
}
const WHITE=1.98, METAL=.78, BLACK=.064, WET=-.93

/** Side rail. The moving carriage rides the same guide as the service lamps.
 * All poses follow either the elapsed verdict or the recalled person's index.
 * Resuming a shot cannot leave behind particles from another invocation. */
export class Machinery extends Ink{
  private dead=false
  private age=-1
  private time=0
  private beat=0
  private k=1
  private socket=7
  private level=3.65
  private order=0
  private materialTime=0
  private echo=false
  constructor(noise:DataTexture){
    super(pigment(noise,'ENAMEL'),12500)
    this.visible=false
  }

  private slab(x:number,y:number,z:number,w:number,h:number,l:number,c:number){
    const a:P=[x-w,y-h,z-l],b:P=[x+w,y-h,z-l],d:P=[x-w,y+h,z-l],e:P=[x+w,y+h,z-l]
    const f:P=[x-w,y-h,z+l],g:P=[x+w,y-h,z+l],j:P=[x-w,y+h,z+l],m:P=[x+w,y+h,z+l]
    this.quad(a,b,e,d,c);this.quad(f,g,m,j,c)
    this.quad(a,d,j,f,c);this.quad(b,e,m,g,c)
    this.quad(a,b,g,f,c);this.quad(d,e,m,j,c)
  }
  private ring(x:number,y:number,z:number,r:number,w:number,col:number,n=12,start=0,end=TAU){
    let p:P=[x+r*cos(start),y+r*sin(start),z]
    for(let i=1;i<=n;i++){
      const a=start+(end-start)*(i/n)
      const q:P=[x+r*cos(a),y+r*sin(a),z]
      this.tube(p,q,w,col,w,4);p=q
    }
  }
  private panel(x:number,y:number,z:number,w:number,h:number,c:number){
    this.quad([x-w,y-h,z],[x+w,y-h,z],[x+w,y+h,z],[x-w,y+h,z],c)
  }
  private dial(x:number,y:number,z:number,r:number,a:number){
    this.disc([x,y,z],r,r,.12,12)
    this.disc([x,y,z+.01],r*.85,r*.85,1.76,12)
    this.line([x,y,z+.02],[x+r*.82*cos(a),y+r*.82*sin(a),z+.02],r*.087,BLACK,.011)
    this.disc([x,y,z+.025],r*.11,r*.11,BLACK,6)
  }
  private carrier(jack:number,deck:number,filter:boolean){
    // Offset from the floor. A bifurcated arm meets the lip of the rail.
    const end=this.socket
    if(jack>.002){
      // Stanchion pivot and skid remain inboard of the lower carriage.
      const support=filter?.495:.315
      const stowed=filter?-1.136:-.276
      deck=stowed+(deck-stowed)*jack
      this.tube([support,filter?-.898:.048,-.396],[support,deck+.098,-.396],.068,.392,.052,6)
      this.slab(support,deck+.049,-.396,.146,.049,.153,.178)
      this.slab(support,deck+.137,-.396,.093,.076,.078,.563)
    }
    this.slab(end,.09,-.24,.19,.16,.31,.15)
    this.slab(end,.26,-.24,.19,.032,.31,.84)
    const root=filter?.85:.35
    this.slab((end+root)*.5,.04,-.29,(end-root)*.5,.114,.117,.17)
    this.slab((end+root)*.5,.14,-.143,(end-root)*.5,.023,.019,.59)
    if(filter){
      // D02 feet bottom out at -.85391, just above the lower rail.
      // Keep the reinforcing rib inboard, where it clears the fork.
      this.slab(.08,-.866,-.386,.914,.012,.311,.67)
      this.slab(0,-.895,-.394,.688,.018,.226,.173)
      this.slab(.947,-.452,-.326,.048,.411,.182,.272)
      this.slab(.927,-.836,-.326,.076,.018,.231,METAL)
      this.slab(.879,.046,-.292,.029,.173,.219,.463)
      for(const bolt of [-.072,.174]){
        this.tube([.868,bolt,-.075],[.868,bolt,-.042],.027,.952,.027,6)
        this.disc([.868,bolt,-.041],.013,.013,BLACK,6)
      }
      for(const f of [-.619,.626,.947]){
        this.tube([f,-.863,-.078],[f,-.863,-.039],.017,.931,.017,6)
        this.line([f-.012,-.863,-.037],[f+.012,-.863,-.037],.003,BLACK)
      }
    }else{
      this.tube([1.13,.061,-.21],[.09,-.57,-.27],.058,.41,.058,4)
      this.slab(.08,-.09,-.34,.41,.58,.066,.094)
      this.tube([.09,-.71,-.25],[.09,.86,-.25],.087,.33,.087,5)
    }
    this.disc([end,.08,.083],.067,.067,.83,6)
  }
  private drip(x:number,y:number,z:number,length:number,c:number,w=.013){
    if(length<.015)return
    this.tube([x,y,z],[x,y-length,z],w,c,w*.54,4)
    this.disc([x,y-length,z],w*(1.65+.74*this.order),w*(2.35+.93*this.order),c,6)
  }
  private key(x:number,y:number,z:number,a:number){
    this.ring(x,y,z,.127,.025,WHITE,9)
    const head:P=[x,y,z],shaft:P=[x+.45*sin(a),y-.45*cos(a),z]
    this.tube(head,shaft,.032,.91,.032,5)
    for(const f of [.74,.95]){
      const root:P=[x+.45*f*sin(a),y-.45*f*cos(a),z]
      this.tube(root,[root[0]+.13*cos(a),root[1]+.13*sin(a),z],.033,WHITE,.046,4)
    }
  }
  private turnstile(){
    const t=this.age,u=this.beat
    this.slab(.03,-.12,-.22,.47,.37,.12,.17)
    this.slab(.06,.27,-.245,.34,.08,.08,METAL)
    const lock=[0,.18,.4].map(delay=>hold(u+.51-delay,0,.11))
    const turn=this.dead?(lock[0]+lock[1]+lock[2])*.33:-.53*hold(u,-.28,.045)
    const a=-.42+turn+.069*strike(u,25,5)*this.k
    for(let j=0;j<3;j++){
      const angle=a+j*TAU/3
      this.tube([0,0,.03],[.77*cos(angle),.77*sin(angle),.03],.072,.53,.056,6)
      this.ring(0,0,.03,.75,.028,.76,2,angle-.06,angle+.06)
    }
    this.disc([0,0,.088],.23,.23,.47,10)
    this.disc([0,0,.094],.154,.154,.07,10)
    this.tube([0,0,.108],[.38*cos(a),.38*sin(a),.14],.054,METAL,.05,6)
    this.tube([.38*cos(a),.38*sin(a),.14],[.38*cos(a),.38*sin(a),.31],.052,WHITE,.066,5)
    if(!this.echo&&people[slotOf(0)].id!=='V001')return
    const fall=this.dead?clamp((t-.31)/.58):0
    const arc=this.k*.09*sin(2.6*this.time)
    const x=-.22-.08*fall
    if(fall<1||this.echo)this.key(x,this.echo?.42:.62-(this.level+.62)*fall*fall,.29-.89*fall,arc+.88*fall)
    if(this.dead){
      const drop=clamp((t-.69)/.53)
      // Grow a bead at the end of the run and stretch the neck as it
      // breaks away. Seen edge-on in the reverse angle of the turnstile.
      const wet=hold(t,.5,.69)
      if(wet>0){
        const x=-.24,y=.47-.27*wet,z=.26
        this.tube([x,.47,z],[x,y,z],.007,WET,.004,7)
        if(drop<1){
          const tip=y-(this.level+y)*drop*drop
          const depth=z-.32*drop
          const r=.012*wet
          const length=(2+3.1*drop)*r
          this.tube([x,tip,depth],[x,tip-length,depth],.001,-.68,r,9)
          this.tube([x,tip-length,depth],[x,tip-length-.6*r,depth],r,-.87,.85*r,9)
          this.tube([x,tip-length-.6*r,depth],[x,tip-length-r,depth],.85*r,-.51,.001,9)
        }
      }
    }
  }
  private filter(){
    const u=this.beat,drain=hold(u,-.42,.51),flood=this.dead?hold(u,-.34,.15):0
    const bend=flood*(.3+.059*strike(u,18,4)*this.k)
    this.tube([0,0,-.671],[0,0,-.091],.695,.36,.695,24)
    // The local X scale of the bearing is .74. Step its elliptical bore
    // down to the actual circular flange in world metres, open at both ends.
    for(let i=0;i<24;i++){
      const a=TAU*i/24,b=TAU*(i+1)/24
      this.quad([.695*cos(a),.695*sin(a),-.671],[.695*cos(b),.695*sin(b),-.671],
        [.327/.74*cos(b),.327*sin(b),-.777],[.327/.74*cos(a),.327*sin(a),-.777],.143)
    }
    this.ring(0,0,-.051,.706,.031,METAL,32)
    for(let i=-4;i<=4;i++){
      const x=i*.14,y=Math.sqrt(.48-x*x),b=bend*(1.-x*x*2.22)
      const mid:P=[x+.45*b,.17*b,.03+1.4*b]
      for(const end of [-y,y])this.tube([x,end,-.069],[x,end,.028],.035,.681,.035,6)
      this.tube([x,-y,.018],mid,.033,.79,.033,5)
      this.tube(mid,[x,y,.018],.033,.79,.033,5)
      const h=y*(this.dead?.52+flood*1.44:.52*(1-drain))
      if(h>.02)this.line([x,-y,-.063],[x,h-y,-.063],.069,.44+.32*turn(this.time*3+i,1))
      if(this.dead&&flood>0){
        this.drip(x+.45*b,.16*b,.06+1.4*b,(.78+.71*turn(this.time+1.6*i,2))*flood,i%3?.88:WET,.03)
      }
    }
    this.tube([.54,.66,-.186],[.71,1,-.088],.067,.65,.065,8)
    this.tube([.71,1,-.088],[.71,1,.076],.249,.473,.249,18)
    this.dial(.71,1,.077,.252,2.52-2.17*(this.dead?.73+.27*flood:.73*(1-drain)))
    for(let i=0;i<11;i++){
      const a=.27+i*.258
      this.line([.71+.165*cos(a),1+.165*sin(a),.089],[.71+.201*cos(a),1+.201*sin(a),.089],i%5?.005:.012,BLACK)
    }
  }
  private lift(){
    const u=this.beat
    const coast=this.dead?hold(u,-.25,.78):0
    const brake=this.dead?0:hold(u,-.29,.21)
    const y=.16+.18*sin(this.time*2.5)*(1-brake)-1.34*coast+.14*strike(u,23,4)*this.k
    for(const sign of [-1,1]){
      this.slab(.588*sign,.44,-.17,.071,1.34,.084,.67)
      const loose=sign===1?coast:0
      this.tube([.24*sign,1.71,-.04],[.24*sign-loose*.67,1.04+y+loose,.03],.026,.86,.021,5)
      this.slab(.42*sign,y+.19,.008,.066,.74,.12,.68)
    }
    this.slab(0,y-.48,.02,.56,.11,.21,.56)
    this.slab(0,y+.87,.025,.51,.084,.12,BLACK)
    this.slab(0,y+.79,.037,.387,.025,.11,this.dead&&coast>.8?.24:1.88)
    const turn=fanAngle(this.materialTime,this.age,this.dead,this.k<.5)
    for(let i=0;i<5;i++){
      const a=turn+i*TAU/5
      this.tri([0,.27,-.16],[.451*cos(a),.27+.451*sin(a),-.16],[.39*cos(a+.54),.27+.39*sin(a+.54),-.16],.81)
    }
    const slide=.54*(brake+coast)
    this.slab(-slide,y-.14,.13,.33,.065,.27,.87)
    for(const x of [-.22,.22])this.disc([x-slide,y-.29,.33],.085,.085,.59,7)
    if(this.dead)this.drip(.24,y+.19,.189,.57*coast,WET)
  }
  private respirator(){
    const t=this.age,u=this.beat
    this.slab(0,.21,-.205,.817,.684,.062,.76)
    this.slab(0,.21,-.118,.756,.621,.043,.202)
    for(let i=0;i<20;i++){
      const x=sin(38*i)*.68,y=.2+.52*sin(i*1.77)
      this.drip(x,y,-.066,.062+.087*turn(i,4),.37,.011)
    }
    for(let i=0;i<14;i++){
      const a=i/13
      const x=-.6+(i%7)*.2,y=i<7?.61:.33
      const f=hold(t,.13+.84*a,.27+.94*a)
      if(!f)continue
      const r=f*.072
      this.line([x-r,y-r,-.06],[x+r,y+r,-.06],.018,.92)
      this.line([x-r,y+r,-.059],[x+r,y-r,-.059],.018,.92)
    }
    const blood=this.dead?hold(t,.34,1.63):0
    for(const i of [0,1]){
      const x=i?.26:-.26,y=i?-.23:-.47
      const close=this.dead?hold(u+.34-i*.32,-.13,.05):0
      this.tube([x,-.91,.042],[x,.14,.042],.091,.63,.091,8)
      if(blood)this.tube([x,-.91,.043],[x,-.91+1.05*blood,.043],.094,WET,.094,8)
      for(const sign of [-1,1]){
        const end:P=[x+sign*(.174-.138*close),y-.187,.189]
        this.tube([x-sign*.19,y+.144,.183],end,.032,METAL,.045,5)
        this.slab(end[0],end[1],end[2],.053,.111,.025,.78)
      }
      this.disc([x,y,.241],.064,.064,WHITE,6)
    }
  }
  private steam(){
    const u=this.beat,vent=hold(u,-.28,.39),drain=this.dead?0:vent
    const a=1.44+(.47*turn(this.time,2.1)+.9*vent)*(1-drain)
    this.slab(.09,.06,-.162,.727,.785,.058,.15)
    for(let i=0;i<18;i++){
      const t=i*.61+this.time*1.31
      const r=(.044+.087*turn(this.time+i,2.12))*(1-drain)*(.91+.61*vent)
      if(r>.005)this.disc([.21+.45*sin(t),.13+.47*cos(t*1.4),-.094+i*.001],r,1.43*r,.42+.31*turn(i,1),7)
    }
    this.dial(.17,.61,.006,.326,a)
    const value=this.dead?.86:.79-.55*vent
    const angle=this.dead?.91*vent:2.33*vent
    const x=-.143,y=-.21,r=.496
    this.ring(x,y,.072,r,.064,value)
    for(let i=0;i<4;i++){
      const a=angle+i*PI*.5
      this.tube([x,y,.072],[x+r*cos(a),y+r*sin(a),.072],.041,value,.034,5)
    }
    this.disc([x,y,.138],.117,.117,value,7)
    this.drip(.49,.41,.162,this.dead?1.26*hold(u,.12,1.84):0,.91,.026)
  }
  // In Rami's ward the letter belongs in his hand. Give the refrigeration
  // unit a frosted bank of fins. Ice retreats on rescue or grows on loss,
  // always rooted on the bottom lip and clear of the packet at his feet.
  private coldStore(){
    const chill=this.dead?hold(this.beat,-.17,.54):0
    const thaw=this.dead?0:hold(this.beat,-.41,.84)
    this.slab(0,.15,-.065,.61,.41,.068,.129)
    for(const d of [-1,1]){
      this.slab(0,.15+d*.374,.072,.63,.039,.096,.28)
      this.slab(d*.586,.15,.076,.031,.335,.072,.23)
      for(const h of [-1,1])this.disc([d*.571,.15+h*.376,.174],.024,.024,.41,7)
    }
    for(let i=0;i<13;i++){
      const x=.086*(i-6),phase=sin(i*4.371)
      this.slab(x,.15,.066,.013,.332,.068,.256+.086*phase+.21*chill)
      const length=(.14+.089*phase+.12*chill)*(1-.97*thaw)
      this.tube([x,-.263,.113],[x+.013*phase,-.263-length,.126],.032,.79,.003,6)
    }
  }
  private packet(){
    const u=this.beat
    const bow=hold(u,-.18,.19)
    const y=.18+.06*sin(this.time*1.3)-.19*bow
    this.slab(0,y,-.062,.61,.36,.076,.57)
    this.tri([.61,y+.36,.041],[0,y-.06-.21*bow,.16*bow+.049],[-.61,y+.36,.041],.82)
    for(const d of [-1,1]){
      for(let j=0;j<3;j++){
        const x=d*(.42+.061*j)
        this.tube([x,y-.35,.049],[x,y+.35,.049],.019,.237,.019,4)
      }
    }
    this.line([-.61,y,.071],[.61,y,.071],.023,.21)
    this.disc([0,y,.19],.105,.105,.27,7)
    for(let i=0;i<11;i++){
      const x=.125*(i-5)
      const latch=.084*sin(i*31.12)
      const loss=this.dead?hold(u+latch,-.12,.13):hold(u,-.32,.53)*(1-abs(x))
      const h=.29+.18*sin(8.04*i)+latch
      const drop=this.dead?clamp(u+latch+.035)**2*4.74:0
      const opacity=1.-loss
      if(drop<4.2&&opacity+drop>0){
        const root:P=[x,.86-drop,.182]
        this.tube(root,[x-.052,.86-h*(this.dead?1:opacity)-drop,.24],.056,.89,.006,4)
        this.disc([x,.833-drop,.206],.042,.061,WHITE,5)
      }
    }
    if(this.dead){
      for(let i=0;i<3;i++)this.drip(-.24+.16*i,y-.31,.126,(.47-i*.087)*bow,WET)
    }
  }
  private press(){
    const u=this.beat
    const stamp=hold(u,-.33,0)
    const lift=this.dead?.36*hold(u,.12,.58):.89*hold(u,.04,.48)
    const slide=this.dead?0:hold(u,-.47,-.07)
    this.slab(0,-.521,.01,.64,.065,.37,.22)
    this.slab(0,.93,.01,.67,.074,.29,.45)
    for(const x of [-.61,.61])this.tube([x,-.51,-.08],[x,.93,-.08],.064,.74,.064,6)
    const offset=-.09-.55*slide
    this.slab(offset,-.421,.089,.42,.022,.316,.91)
    const y=.41-.72*stamp+.73*lift
    this.tube([.1,.94,.06],[.1,y,.06],.129,.56,.11,7)
    this.slab(.1,y,.086,.306,.093,.238,.16)
    this.slab(.1,y-.055,.24,.247,.05,.083,.82)
    if(this.dead&&stamp>.97){
      this.slab(.1,-.38,.19,.218,.019,.13,-.54)
      this.drip(.16,y-.073,.365,.112,WET)
    }
    for(let i=0;i<6;i++){
      const x=.63+.064*i
      const b=this.dead?.16*strike(u-.11-.058*i,27,6)*this.k:0
      this.slab(x,-.11+b,.042,.034,.36+.084*cos(9.4*i),.204,i%2?.28:.68)
      this.panel(x,-.22+b,.259,.023,.079,WHITE)
    }
  }
  private organ(){
    const u=this.beat
    for(let i=0;i<8;i++){
      const release=this.dead?hold(u,-.1,.18):hold(u-i*.095,-.31,.04)
      const w=.063*turn(i,3.8)+.026
      const x=.183*(i-3.5)+.043*this.k*sin(14*this.time+3*i)*(1-release)
      const top=.39+.66*abs((i-3.5)/3.5)
      const broken=this.dead&&i===0?release:0
      this.tube([x,-.72,.05],[x,top-broken*.53,.05],w,.72,w,7)
      this.slab(x,-.28,.056+w,w*.67,.073,.02,.14)
      this.slab(x,top-broken*.53,.055,w,.029,w,.89)
      if(broken){
        this.tube([x,top-.48,.05],[x-.4*broken,top-.4*broken,.06],w,.74,w,7)
        this.drip(x,top-.53,.16,.41*broken,WET)
      }
    }
    this.slab(0,-.59,.05,.83,.082,.14,.29)
    const pull=this.dead?hold(u,-.65,.17):0
    this.slab(0,-.46-.31*pull,.17,.69,.038,.12,.88)
    this.line([-.55,.74,.19],[.48-.39*pull,-.446,.19],.012,1.71)
  }
  private theatre(){
    const u=this.beat
    const lamp:P=[.31,.68,.074]
    this.disc(lamp,.402,.402,.42,12)
    for(let i=0;i<7;i++){
      const a=i*TAU/6
      const r=i===6?0:.24
      this.disc([lamp[0]+r*cos(a),lamp[1]+r*sin(a),.082],.094,.088,WHITE,8)
    }
    this.slab(.017,-.498,.061,.738,.061,.327,.61)
    const settled=hold(u,-.33,.16)
    const bend=-.41+.36*settled
    const x=-.31+.087*sin(this.time*3.4)*(1-settled)
    const eye:P=[x+.47,.13+bend*.23,.26]
    const tip:P=[x-.24,-.34+bend*.163,.159]
    const angle=-1.42+.36*settled
    this.ring(x,.117,.19,.438,.023,WHITE,14,angle-.61,.1)
    this.ring(eye[0],eye[1],eye[2],.076,.016,.86,8)
    if(this.dead){
      this.disc(eye,.049,.043,-.79,7)
      this.drip(eye[0],eye[1],eye[2],.21*settled,WET)
    }
    this.line(eye,[.51,.7,.072],.01,.71)
    const shadow=.05+.22*(1-settled)
    this.tri([tip[0]-.21,-.432,.35],[x+.54-shadow,-.43,.22],[x-.16,-.43,.19],BLACK)
    this.tube([-.21,-.413,.134],[.31,-.391,.26],.033,this.dead?-.57:.12,.028,5)
  }
  private relay(){
    const u=this.beat
    const click=hold(u,-.19,.13)
    this.slab(0,.14,-.16,.65,.82,.05,.36)
    this.panel(0,.14,-.091,.59,.77,BLACK)
    const contact=.24+(this.dead?-.24:.34)*click
    for(const x of [-.38,.38]){
      this.slab(x,-.37,.011,.094,.084,.085,.79)
      this.slab(x,.25,.011,.094,.084,.085,.79)
      this.tube([x,-.37,.047],[x+contact,.25,.107],.052,.74,.052,6)
      this.tube([x,.32,.022],[x,.79,.022],.029,this.dead&&click>.8?WHITE:.33,.03,6)
    }
    const match=envelope(u,-.06,.27,1.22,1.95)
    if(!this.dead&&match>0){
      this.line([0,-.52,.194],[.051,-.04,.194],.016,.86)
      this.disc([.052,.053,.195],.072*match,.178*match,WHITE,6)
      for(const d of [-1,1]){
        const x=d*.22
        this.disc([x,.22,.004],.125*match,.145*match,.46,7)
        for(let i=-1;i<=2;i++){
          this.line([x+d*i*.051,.279,.01],[x+d*(i*.072-.02),.23+(.24-.044*abs(i))*match,.01],.026,.62,.019)
        }
        this.line([x,.2,.01],[x-d*.175,.31,.01],.034,.43,.021)
      }
    }
    if(this.dead){
      const on=hold(u,-.06,.31)
      for(const x of [-.38,.38])this.disc([x,.25,.122],.052,.052,1.18+.8*on,8)
      this.drip(-.38,-.37,.109,.42*on,WET)
    }
  }
  private rotor(){
    const u=this.beat
    this.disc([0,0,-.129],.83,.83,.096,14)
    this.ring(0,0,-.019,.83,.079,.62)
    const f=fanAngle(this.materialTime,this.age,!this.dead,this.k<.5)
    for(let i=0;i<6;i++){
      const a=i*TAU/6+f
      this.tri([0,0,-.097],[.737*cos(a),.737*sin(a),-.104],[.63*cos(a+.55),.63*sin(a+.55),-.072],.82)
      this.tube([-.74,.28*(i-2.5),-.048],[.74,.28*(i-2.5),-.048],.028,.45,.028,5)
    }
    this.disc([0,0,.026],.18,.18,.51,8)
    const k=hold(u,-.34,.66)
    if(this.dead){
      for(let i=0;i<5;i++){
        this.drip((i-2)*.24,-.58,.075,k*(.61+.28*turn(i+this.time,2.1)),WET,.042)
      }
      if(people[slotOf(10)].id==='V071')return
      // Once released, the label belongs to the water. Compensate for
      // the carrier retreat and keep its bottom below the moving surface.
      const x=(.04-this.position.x)/this.scale.x*hold(k,.36,.95)
      const water=-3.72*((this.level-.079)/3.531)-this.position.y
      const y=-.35+(water+.378)*k+.023*sin(this.time*2.7)*this.k
      const z=.12+(-6.3-this.position.z-.12)*k
      this.slab(x,y,z,.188,.064,.125,.92)
      this.slab(x+.09,y,z-.01,.012,.07,.131,.28)
      this.line([x+.166,y,z],[x+.34,y+.061,z+.04],.013,.84)
    }else if(people[slotOf(10)].id!=='V071'){
      this.slab(-.18,-.34+.42*k,.138,.26,.151,.02,.93)
      this.disc([-.03,-.33+.42*k,.162],.046,.044,.14,6)
    }
  }
  private tag(index:number,x:number,y:number,z:number){
    const mask=tagFor(index)
    for(let i=0;i<mask.length;i++)for(let row=0;row<5;row++)
      for(let bit=0;bit<3;bit++){
        if(!(mask[i][row]&(4>>bit)))continue
        this.panel(x+Math.sign(this.scale.x)*.027*(4*(i-mask.length/2)+bit+.5),y+.034*(2-row),z,.014,.0174,BLACK)
      }
  }
  private drawer(){
    const u=this.beat
    const rattle=(strike(u,38,7)+strike(u-.25,34,8)+strike(u-.44,28,8))*this.k
    const slide=hold(u,-.45,.065)+.06*strike(u,14,5)*this.k
    const z=.31+(this.dead?-.39:.51)*slide
    for(let i=-1;i<=1;i++){
      const y=i*.59
      const f=i===0?z:0
      this.slab(0,y,-.27,.693,.281,.11,.08)
      this.slab(0,y,f-.23,.636,.249,.227,.54)
      this.slab(0,y,f,.597,.192,.019,.23)
      this.slab(.27,y+.016,f+.026,.203,.079,.071,METAL)
      this.panel(-.211,y,f+.028,.295,.141,.88)
      if(!i)this.tag(slotOf(11),-.206,y,f+.032)
    }
    for(const x of [-.52,.52]){
      this.slab(x,-.26,.19,.085,.027,.41,.81)
      if(this.dead)this.slab(x,-.224,.23,.044,.014,.33*slide,-.39)
    }
    if(this.dead&&this.age>=0){
      for(const x of [.21,.29,.37])this.line([x,-.08,z+.115],[x-.03,.09+abs(rattle)*.07,z+.118],.011,.086)
    }
  }
  private bars(){
    const u=this.beat
    const flex=this.dead?.39*hold(u,-.35,-.19)+.59*hold(u,-.09,.1):0
    const open=this.dead?0:hold(u,-.13,.77)
    for(let i=-2;i<=2;i++){
      const x=.29*i+open*(i<0?-.32:.26)
      const reach=i===0?-1:i===1?1:0
      const y=.16
      const a:P=[x,-.84,.016],b:P=[x,y-.19,.016]
      const c:P=[x+reach*(.16+.026*strike(u,26,6)*this.k)*flex,y,.19*flex]
      const d:P=[x,y+.22,.016],e:P=[x,.93,.016]
      this.tube(a,b,.055,.48);this.tube(b,c,.055,.84)
      this.tube(c,d,.055,.74);this.tube(d,e,.055,.47)
      if(this.dead&&reach)this.drip(c[0],y,c[2]+.057,.41*flex,WET)
    }
    for(const y of [-.68,.78])this.slab(0,y,.04,.864,.067,.078,.41)
    if(open>0){
      const x=-.09*open,z=.083+.27*open
      this.disc([x,.09,z],.168*open,.196*open,.72,8)
      for(let i=0;i<4;i++)this.tube([x+(i-1.5)*.069,.18,z],[x+(i-1.5)*.105,.18+.21*open,z+.069*open],.036,.69,.031,5)
      this.tube([x+.12,.057,z],[x+.262*open,.19,z+.156*open],.054,.72,.034,5)
    }
  }
  private throat(){
    const u=this.beat
    const breathe=this.dead?0:envelope(u,-.17,.54,1.26,2.61)
    for(let i=0;i<6;i++){
      const h=i*.242-.61
      const lag=(5-i)*.063
      const bolus=this.dead ? envelope(u-lag,-.62,-.43,-.34,-.16)+.27*envelope(u-lag,.14,.29,.44,.7) : 0
      const width=.31+.087*turn(i*1.1+this.time,1.52)+.088*breathe
      this.tube([0,h,-.027],[0,h+.23,-.027],width,.265,width+.037,8)
      const r=width+.04+.17*bolus
      this.tube([0,h,.02],[0,h+.092,.02],r,.69,r+.023,8)
      this.line([-.27,h+.034,r+.023],[.27,h+.034,r+.023],.018,.85)
    }
    for(const d of [-1,1]){
      const x=.58*d
      this.tube([x,-.75,.024],[.27*d,.82,.26],.048,.72,.036,6)
      this.tube([x-.135*d,-.82,.11],[.21*d,.54,.27],.056,this.dead?-.48:.31,.035,6)
    }
  }
  private reflection(index:number,t:number,side:number){
    const opening=envelope(t,18.75,19.87,23.93,24.38)
    const tag=tagFor(index)
    const w=2.16/(tag.length*4)
    for(let i=0;i<tag.length;i++)for(let row=0;row<5;row++){
      const offset=.047*this.k*sin(this.time*1.31+row*.87)
      for(let bit=0;bit<3;bit++){
        if(!(tag[i][row]&(4>>bit)))continue
        const x=(4*(i-tag.length/2)+bit+.5)*w+offset+side*2.82
        const z=-5.32+(2-row)*.225
        const v=1.151+.824*opening
        this.quad([x,-3.581,z],[x+w,-3.581,z],[x+w,-3.581,z+.198],[x,-3.581,z+.198],v)
      }
    }
  }
  draw(s:WorldState,c:RoomPose,scale:number,width:number){
    const t=s.shotAge??s.time
    const name=s.phase==='ending'&&s.deaths>0&&s.deaths<15&&c.last>=0&&t>=18.75
    const memory=c.recall>=0
    if(!name&&!memory&&s.phase!=='play'&&s.phase!=='result'){this.visible=false;return}
    const index=memory?c.recall:s.stage
    this.clearInk()
    this.visible=true
    this.k=c.motion
    this.materialTime=s.time
    this.time=s.time*this.k
    this.echo=memory
    if(name){
      this.position.set(0,0,0)
      this.scale.set(width,scale,1)
      this.reflection(c.last,t,places[roomAt(c.last)].side)
      this.finish()
      return
    }
    this.dead=memory||c.lost
    this.age=memory?1.86:c.age
    this.beat=this.age-reactionTiming(index,this.dead)
    this.order=c.deathOrder
    const instrument=servicePose(s)
    const ward=people[index].wardId
    if(!memory&&independentSet(s,index)){
      this.visible=false
      return
    }
    if(ward===14){
      // A detached keepsake is the last thing visible on the empty tray.
      // During the encounter the moving assembly belongs to the actor.
      if(!memory){this.visible=false;return}
      this.position.set(instrument.x,instrument.y,instrument.z)
      this.scale.set(instrument.sx,1,1)
      this.slab(0,-.24,-.11,.57,.031,.331,.62)
      const beat=.5+.5*sin(t*4.74)
      const serial=Number(people[index].id.slice(1))
      switch(serial){
        case 92:
          this.slab(0,.09,-.027,.413,.264,.017,1.52)
          for(const d of [-1,1])this.line([d*.411,.333,.002],[0,.028,.002],.008,.183)
          this.disc([0,.041,.016],.061,.061,.16,10)
          break
        case 93:this.slab(0,-.116,0,.261,.087,.162,.29);this.slab(0,-.189,.23,.313,.013,.126,.5);break
        case 94:for(let i=0;i<17;i++)this.panel((i-8)*.047,-.13+.074*sin(i*.27),.15,.019,.052,.65+i%2*.94);break
        case 95:this.tube([-.21,-.162,0],[.1,.143,0],.053,.67,.06,8);this.disc([.15,.192,.02],.118,.141,.32,10);break
        case 96:for(const d of [-1,1])this.disc([d*.21,.014,0],.193,.193,.47,12);break
        case 97:this.tube([0,.286,0],[.04*beat,-.063,0],.028,.45,.04,8);this.disc([.04*beat,-.133,0],.079,.077,.731,8);break
        case 98:this.slab(0,.031,0,.085,.219,.015,.653);this.slab(.133,.041,.061,.17,.041,.029,1.35);break
        case 99:this.dial(0,.038,0,.24,-t*.83)
      }
      this.finish()
      return
    }
    const stowed=ward===1?.959:.579
    this.socket=(stowed+instrument.reach*(9.09*width-3.21-stowed))/.74
    this.level=3.531*scale+.079
    this.position.set(instrument.x,instrument.y,instrument.z)
    this.scale.set(instrument.sx,1,1)
    this.carrier(instrument.jack,-3.584*scale-instrument.y,ward===1)
    switch(ward){
      case 0:this.turnstile();break
      case 1:this.filter();break
      case 2:this.lift();break
      case 3:this.respirator();break
      case 4:this.steam();break
      case 5:
        if(!memory&&people[index].id==='V036')this.coldStore()
        else this.packet()
        break
      case 6:this.press();break
      case 7:this.organ();break
      case 8:this.theatre();break
      case 9:this.relay();break
      case 10:this.rotor();break
      case 11:this.drawer();break
      case 12:this.bars();break
      case 13:this.throat();break
    }
    this.finish()
  }
}
