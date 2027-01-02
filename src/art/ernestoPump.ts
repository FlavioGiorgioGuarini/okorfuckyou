import {
  BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, DataTexture,
  DoubleSide, DynamicDrawUsage, Euler, Group, InstancedMesh, LinearFilter,
  Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, RingGeometry,
  ShaderMaterial, SphereGeometry, TorusGeometry, Vector3, type PerspectiveCamera
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {ramp,span,type Player,type Pose} from './castMotion'
import type {WorldState} from '../world'
import type {P} from './ink'

const {PI,min,max,cos,sin,abs}=Math
const cx=2.591,cz=-6.082,water=2.197,rest=.47
const table=2.513,pipe=1.062,boxX=.473,raise=.504
const carriage=(u:number)=>ramp(u,-.261,.36)
const sink=(u:number)=>ramp(u,-.294,.381)
const lift=(u:number,dead:boolean)=>dead?rest-.374*sink(u):rest+raise*carriage(u)
const split=(u:number)=>ramp(u,.572,1.061)
const pull=(u:number)=>ramp(u,-.465,-.021)
const brace=(u:number)=>ramp(u,-.29,.194)
const flatten=(u:number)=>span(u,.365,.593,1.089,1.361)
const leafX=(u:number)=>.162-.688*split(u)
const deadHand=20
const handleY=table+.487
const vec=new Vector3()
const handleGrip=new Quaternion().setFromEuler(new Euler(-1.149,-PI/2,0))

// A horizontal mouth under his feet. The strainer in front receives only
// the last page. The two sides of the diagnostic shot share the same origin.
export function ernestoPose(p:Pose,u:number,result:boolean,dead:boolean){
  if(!result)u=-5
  const soft=p.quiet??1
  const climb=dead?0:carriage(u),drift=dead?pull(u):0
  const caught=dead?sink(u):0,press=dead?0:flatten(u)
  const drag=dead?span(u,-.284,-.085,.019,.293):0
  const liftBox=dead?0:span(u,-.174,.236,.319,.487)
  const heave=dead?0:span(u,-.251,-.054,.1,.414)
  const settle=dead?0:span(u,.146,.299,.404,.577)
  const tug=dead?span(u,-.021,.067,.093,.254):0
  const reach=dead?0:split(u)
  const float=soft*(1-max(drift,climb))
  const intake=dead?ramp(u,.009,.334):0
  p.x=cx-.214*(1-max(drift,climb))-.049*reach+.046*float*sin(2*p.t)
  p.z=cz-.179*(1-max(drift,climb))-.21*(1-climb)
  p.floor+=lift(u,dead)
  p.yaw=0
  p.torsion=.126*drag-.176*heave+.117*press-.269*reach
  p.pace=p.travel=0
  p.pump=dead?deadHand+u:u
  p.aerial=1-climb
  p.look=-.281+.467*drift+.477*climb-.622*reach+.129*float*cos(1.7*p.t)
  p.tilt=.143-.361*drag+.078*settle-.242*reach+.297*tug
  p.lean=.117+.194*heave+.26*press-.292*drag+.617*intake+.143*tug
  p.collapse=.052+.135*heave+.098*settle+.456*intake
  p.roll=.083*span(u,-.397,-.192,.04,.282)-.26*tug-.099*reach
  p.dip=-.183+.074*float*sin(3*p.t)+.207*heave-.296*drag+.71*intake+.315*press+.191*climb
  p.shift=-.058+.18*heave+.082*press-.17*reach+.21*intake
  p.exhausted=intake
  p.breath=(1+.87*drag+.48*heave)*(1-intake)
  p.brace=.286+.589*press+.1*climb
  p.hold=1
  p.touch=0
  p.flinch=soft*(.58*tug+.31*settle)
  p.gesture=.516+.476*drag
  p.lateral=-1
  p.spare=.621
  const setDown=dead?0:ramp(u,.055,.487)
  const a=lift(u,dead)
  p.target=new Vector3(
    p.x+.431+(boxX-.431+.049*reach)*setDown,
    p.floor+2.332+.058*float*sin(2.9*p.t)+.194*liftBox-.323*intake+
      (handleY-2.332-a)*setDown, p.z+.965-.132*drift-.074*climb+.157*setDown)
  p.grasp=handleGrip
}

// He gathers the damp fan with the heel of his hand. As the wrist sweeps,
// the unfolded cards are left behind over the round pipe.
const open=new Euler(),turn=new Quaternion()
export function ernestoHand(p:Pose,actor:Player,goal:Vector3,hand:Quaternion,pole:P){
  const k=p.pump!
  const dead=k>10,u=dead?k-deadHand:k
  const thrust=dead?span(u,-.188,.005,.175,.44):0
  const reach=dead?0:brace(u)
  const out=dead?0:flatten(u)
  const h=lift(u,dead)
  const sweep=dead?0:split(u)
  const x=-.474+.122*reach+out*(leafX(u)+.251)-.197*thrust-.231*sweep*(1-out)
  const y=2.22+h-.076*reach+.444*thrust-.842*(dead?sink(u):0)
  const dy=table+.1013
  vec.set(x,y*(1-out)+dy*out-h,.583+.115*reach+.078*thrust+.102*out)
  goal.copy(vec.divide(actor.frame.scale))
  turn.setFromEuler(open.set(-1.328-.213*out+.482*thrust,.304-.179*out+.543*thrust,-.14-1.433*out,'ZXY'))
  hand.copy(turn)
  pole[0]=-.58
  pole[1]=-.735+.21*out
  pole[2]=-.35
}

const focus=new Vector3()
export function ernestoLens(camera:PerspectiveCamera,actor:Player,u:number,dead:boolean){
  const deck=actor.frame.position.y-lift(u,dead)
  const punch=dead?ramp(u,-.176,.298):ramp(u,-.159,.322)
  const end=dead?ramp(u,.293,.928):ramp(u,.447,1.106)
  const foot=dead?0:split(u)
  const close=dead?1-ramp(u,-.064,.353):0
  const side=dead?-.839+1.141*end+.221*close:.839-.912*end
  camera.position.set(cx+side,deck+4.555-.539*close+(dead?1.363:.214)*punch-(dead?1.788:.387)*end,
    cz+3.839-.614*close-.868*punch+(dead?-.169:.043)*end)
  focus.set(cx-.084-.11*foot,deck+(dead?2.945-.577*punch:2.923+.247*punch-.248*end),cz+.131+.537*punch)
  if(dead&&actor.focusItem)focus.lerp(actor.focusItem,end)
  camera.lookAt(focus)
  camera.rotateZ(-.038+(dead?.124:-.019)*punch-.076*end)
  camera.updateProjectionMatrix()
  const e=camera.projectionMatrix.elements
  const zoom=1.416+.256*close+(dead?.132:.162)*punch+(dead?1.325:.141)*end
  e[0]*=zoom
  e[5]*=zoom
  e[8]=.012
  e[9]=.047-.036*end
}

// One mesh for the cast iron intake, one for the lidded tin. All dimensions
// here are metres, measured from the channel floor.
function hardware(part:'tin'|'pump'|'step'){
  const pieces:BufferGeometry[]=[]
  function partAt(g:BufferGeometry,t:number,x:number,y:number,z:number){
    g.translate(x,y,z)
    const p=g.attributes.position
    const rgb=new BufferAttribute(new Float32Array(p.count*3),3)
    for(let i=0;i<p.count;i++){
      const m=t*(.921+.092*cos(p.getX(i)*178+p.getY(i)*37)+.112*sin(46*p.getZ(i)+22*p.getX(i)))
      rgb.setXYZ(i,m,m,m)
    }
    g.setAttribute('color',rgb)
    pieces.push(g)
  }
  const b=(x:number,y:number,z:number,w:number,h:number,d:number,t:number)=>
    partAt(new BoxGeometry(w,h,d),t,x,y,z)
  const axle=(x:number,y:number,z:number,r:number,l:number,t:number,n=36)=>
    partAt(new CylinderGeometry(r,r,l,n).rotateZ(-PI/2),t,x,y,z)
  const drum=(y:number,r:number,l:number,t:number)=>
    partAt(new CylinderGeometry(r,r,l,72,1,true),t,0,y,0)
  const ring=(y:number,r:number,d:number,t:number)=>
    partAt(new TorusGeometry(r,d,9,72).rotateX(-PI/2),t,0,y,0)
  if(part==='step'){
    for(let i=-6;i<=6;i++)b(i*.119,-.024,-.033,.114,.048,1.215,.096)
    for(const z of [-.50,.371])b(0,-.076,z,1.53,.056,.084,.173)
  }else if(part==='tin'){
    b(0,-.349,0,.427,.276,.327,.256)
    for(const d of [-1,1]){
      b(.211*d,-.35,0,.014,.257,.337,.426)
      for(const x of [-.154,.154])b(x,-.352,.166*d,.039,.249,.008,.156)
      b(0,-.101,.15*d,.037,.199,.014,.133)
      b(0,-.192,.15*d,.099,.009,.038,.341)
      partAt(new CylinderGeometry(.027,.027,.02,12).rotateX(PI/2),.198,0,0,.152*d)
    }
    partAt(new CylinderGeometry(.02,.02,.319,14).rotateX(PI/2),.064,0,0,0)
    b(0,-.207,0,.443,.026,.354,.184)
    b(0,-.323,.172,.181,.074,.009,.73)
    for(let i=0;i<3;i++)b(0,-.305-i*.017,.177,.142-.022*i,.006,.003,.064)
    b(0,-.239,.184,.078,.073,.018,.104)
    b(0,-.242,.195,.063,.022,.006,.517)
    b(.041,-.483,.182,.284,.008,.036,.279)
    b(.216,-.354,0,.011,.197,.229,.142)
    b(.223,-.359,0,.004,.094,.172,.51)
    for(let i=0;i<4;i++)b(.226,-.33-.019*i,.017*i,.003,.006,.144-.033*i,.061)
  }else{
    drum(1.11,1.416,2.184,.161)
    for(const y of [.123,.814,1.89,2.196])ring(y,1.421,.044,.289)
    for(let j=0;j<20;j++){
      const a=j*PI*.1
      partAt(new CylinderGeometry(.033,.033,.071,6),.183,1.421*cos(a),2.223,1.421*sin(a))
      partAt(new BoxGeometry(.065,1.571,.084).rotateY(-a),.082,1.446*cos(a),1.01,1.446*sin(a))
    }
    // Longitudinal pipe over the mouth, with collars and gusseted saddles.
    axle(0,table-.121,pipe,.121,3.546,.228,48)
    for(let j=0;j<16;j++)b(0,table-.01,pipe-.1725+.023*j,2.041,.02,.0224,j%3===0?.178:.133)
    for(const d of [-1,1]){
      const x=d*1.155
      for(const f of [-1,1])axle(x+.087*f,table-.121,pipe,.166,.039,.347)
      for(let j=0;j<8;j++){
        const a=j*PI/4
        axle(x,table-.121+.146*cos(a),pipe+.146*sin(a),.014,.247,.111,6)
      }
      axle(1.705*d,table-.121,pipe,.169,.069,.17)
      b(1.535*d,1.123,pipe,.176,2.246,.221,.106)
      b(1.535*d,2.237,pipe,.239,.068,.313,.248)
    }
    // Wet filter with a real, open slot along its upper edge.
    const x=.618,z=1.547
    b(x,1.926,z,.852,.926,.328,.085)
    b(x,2.144,z-.226,.675,.137,.129,.143)
    for(let k=0;k<8;k++)b(x,1.659+.085*k,z+.169,.691,.029,.015,.24)
    for(const d of [-1,1]){
      b(x+.418*d,1.945,z,.035,.966,.363,.176)
      b(x,2.422,z+d*.095,.865,.068,.144,.143)
      for(let j=0;j<21;j++)b(x-.38+.038*j,2.459,z+d*.087,.032,.006,.116,j%3===0?.228:.213)
      for(const a of [-1,1]){
        partAt(new CylinderGeometry(.019,.019,.012,6),.084,x+.41*a,2.461,z+.098*d)
      }
      for(const a of [-1,1]){
        partAt(new CylinderGeometry(.022,.022,.017,6).rotateX(PI/2),.317,x+.412*d,1.945+.416*a,z+.187)
      }
    }
  }
  const merged=mergeGeometries(pieces)
  for(const g of pieces)g.dispose()
  return merged
}

// The same evolving spiral drives both the pressure dip and the red plume.
// Nobody is clipped at the waterline. The whole performer descends into it.
const waterMat=()=>new ShaderMaterial({
  transparent:true, side:DoubleSide,
  uniforms:{clock:{value:0},pressure:{value:1},flood:{value:0},alpha:{value:1}},
  vertexShader:`
    varying vec2 xz;
    uniform float clock, pressure, flood;
    void main(){
      vec3 p=position;
      xz=p.xz;
      float r=length(xz), a=atan(p.x,p.z+.0001);
      float wash=(.019*sin(21.*r+6.*clock+3.*a)+.022*cos(13.*r+6.*a+7.*clock)) * smoothstep(.08,.51,r);
      p.y+=pressure*(wash-.129*(1.-smoothstep(.1,.66,r)))+.021*sin(15.*p.x-clock+1.7*cos(12.*p.z+clock));
      p.y+=flood*.061*sin(31.*r+13.*clock)*exp(-r*r);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
  fragmentShader:`
    varying vec2 xz;
    uniform float clock, pressure, flood, alpha;
    void main(){
      vec2 p=xz;
      float r=length(p),a=atan(p.y,p.x+.0001);
      float f=clock*(1.+pressure*.66);
      float warp=sin(23.*p.x-3.*f)*sin(21.*p.y+f)+.36*cos(54.*p.x+16.*p.y);
      float s=sin(43.*r+5.*f-5.*a+.9*warp);
      float k=cos(17.*r+3.*f-8.*a+.3*s+.2*warp);
      float wave=sin(19.*p.x+2.6*f+5.*k)+.6*warp+.46*s;
      float rip=.26*cos(71.*p.y+warp*2.+3.1*f)+.19*sin(51.*p.x+wave+4.*f);
      float glint=pow(max(0.,.97-abs(wave+rip)*.78),6.);
      float foam=smoothstep(.72,1.22,.55*k+.4*s+.53*warp);
      float silver=.021+.015*k*k+.006*warp+.098*glint+.18*foam+.013*rip;
      silver*=.61+.28*pressure+.15*sin(p.x*3.+4.*p.y);
      vec3 pool=vec3(silver*(.44+.56*smoothstep(.04,.31,r)));
      float plume=1.-smoothstep(.12,1.27,r-.192*k-.206*warp+.19*rip);
      vec3 blood=vec3(.089+.087*s*s+.026*warp+.017*rip,.001,.002)+glint*.034+foam*.012;
      gl_FragColor=vec4(mix(pool,blood,clamp(flood*plume*1.72,0.,1.)),alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
})

// Continuous pressure trails and two distinct impacts, each with a finite
// ballistic flight to the water. Scrubbing back does not accumulate particles.
const beadCount=114
const splash=()=>new InstancedMesh(new SphereGeometry(1,6,5),
  new MeshStandardMaterial({roughness:.122,transparent:true}),beadCount)

// Ink is drawn from deterministic linked strokes. No image, webcam data,
// handwriting sample or font is needed, including on the very first frame.
function ink(blood:boolean){
  const w=256,h=384,data=new Uint8Array(w*h*4)
  const edge=new Float32Array(w)
  if(blood)for(let x=0;x<w;x++)edge[x]=19+13*sin(.027*x)+77*Math.exp(-.002*(x-49)**2)
  let seed=1234567
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const i=4*(x+y*w),n=seed/4294967296
    const m=191+n*39+12*cos(3*y)+8*sin(12*x+18*y)+11*cos(x*.17+y*.031)
    const stain=blood&&(
      y<edge[x]+5*n||
      (x-211)**2*1.69+(y-295)**2<(24+2*n+2*cos(.6*y))**2||
      (x-196)**2+(y-334)**2<(7+n)**2||
      (x-228)**2+(y-266)**2<(4+n)**2||
      (x>237+9*cos(y*.021)+n*7&&y>178))
    const shade=stain?51+n*48+9*sin(x+y):min(255,m)
    data[i]=shade
    data[i+1]=data[i+2]=stain?1:shade
    data[i+3]=255
  }
  function dot(x:number,y:number,r:number){
    for(let b=~~(y-r);b<=y+r;b++)for(let a=~~(x-r);a<=x+r;a++){
      if(a<0||b<0||a>=w||b>=h)continue
      const d=Math.hypot(x-a,y-b)
      if(d>r)continue
      const i=4*(a+b*w)
      const l=min(data[i],7+22*d/r)
      data[i]=data[i+1]=data[i+2]=l
    }
  }
  for(let j=0;j<10;j++){
    const size=j===0||j===9?1.39:1
    const l=j===9?119:21
    const n=j===9?98:183-39*sin(4*j)
    let stroke=0
    for(let t=0;t<n;t+=.31){
      const k=t*(.521+.071*sin(8*j))/size+.64*sin(.183*t+1.332*j)+.52*cos(.101*t*j)
      const slant=sin(2.526*j+2.068)*.37+.259
      const y=315-31*j+1.9*sin(.102*t)+.06*t
      const x=l+t
      const loop=4+3.1*cos(k*.55+j)+19*(cos(k*.147+2.13*j)**10)
      stroke+=.31
      if(stroke>24+15*cos(j+floorSeed(t)))stroke=-6.1
      if(stroke<0)continue
      const high=loop*cos(k)+1.2*sin(2*k)+1.5*sin(k*.321)
      dot(x-2.67*sin(k)+slant*high,y+size*high,size*(1.09+.447*sin(k)))
    }
  }
  for(let x=19;x<232;x+=.5){
    dot(x,289+5*x/w,1.08)
    if(x>61)dot(x,23+9*x/w+4*sin(x*.047),1.35)
  }
  const map=new DataTexture(data,w,h)
  map.magFilter=LinearFilter
  map.minFilter=LinearFilter
  map.needsUpdate=true
  return map
}
const floorSeed=(t:number)=>Math.floor(t/48)
const paper=(stained:boolean)=>new MeshStandardMaterial({
  transparent:true,side:DoubleSide,map:ink(stained),roughness:.478,emissive:0x090909
})
const cols=16,rows=32
function page(material:MeshStandardMaterial){
  const p=new Mesh(new PlaneGeometry(1,1,cols,rows),material)
  p.frustumCulled=false
  ;(p.geometry.attributes.position as BufferAttribute).setUsage(DynamicDrawUsage)
  return p
}

const steel=()=>new MeshStandardMaterial({
  vertexColors:true,roughness:.451,metalness:.324,transparent:true,side:DoubleSide
})
export class ErnestoPump extends Group{
  private readonly metal=steel()
  readonly drum=new Mesh(hardware('pump'),this.metal)
  readonly tin=new Mesh(hardware('tin'),this.metal)
  readonly step=new Mesh(hardware('step'),this.metal)
  readonly emitted=new Vector3()
  readonly surface=new Mesh(new RingGeometry(.001,1.416,68,24).rotateX(-PI/2),waterMat())
  readonly mist=splash()
  readonly receipt=page(paper(true))
  readonly dry=paper(false)
  readonly cards=[page(this.dry),page(this.dry),page(this.dry)]
  private readonly q=new Quaternion()
  private readonly m=new Matrix4()
  private readonly a=new Vector3()
  private readonly scaleV=new Vector3()
  private runoff(s:WorldState,u:number,dead:boolean){
    const calm=s.reduced?.32:1
    const f=dead?ramp(u,.017,.217):0
    const bottom=dead?0:ramp(u,-.266,.624)
    this.surface.position.y=water-.351*bottom
    const a=this.surface.material.uniforms
    a.clock.value=calm*s.time
    a.flood.value=f
    a.pressure.value=(1-.92*bottom)*calm
    a.alpha.value=this.metal.opacity
    this.mist.count=0
    let j=0
    for(let i=0;i<beadCount;i++){
      const odd=i%2,r=.5+.5*cos(i*13.47),h=.5+.5*cos(i*9.137)
      const t=u-.112*r-(dead?(odd?.037:.241):-.128)
      const angle=i*2.399
      const speed=(dead?4.391:2.592)*(.31+.69*h)*calm
      const reach=t*(1.111+r)+.311
      const y=speed*t-4.905*t*t
      if(t<0||y<0||reach>1.3)continue
      this.a.set(cos(angle)*reach,this.surface.position.y+y,sin(angle)*reach)
      const rad=.004+.021*h*r
      this.scaleV.set(rad,rad*(1.31+1.1*abs(speed-9.81*t)),rad)
      this.q.setFromEuler(open.set(.48*sin(angle),0,-.52*cos(angle)))
      this.mist.setMatrixAt(j++,this.m.compose(this.a,this.q,this.scaleV))
    }
    this.mist.count=j
    this.mist.instanceMatrix.needsUpdate=true
    this.mist.material.color.setHex(dead?0x990004:0xaaaaaa)
    this.mist.material.opacity=this.metal.opacity
  }

  private recipes(u:number,dead:boolean,calm:number){
    const feed=dead?ramp(u,.503,.981):0
    const receipt=this.receipt
    receipt.visible=feed>.001
    this.emitted.set(cx+.618,this.position.y+2.456+.313*feed,cz+1.547+.195*feed)
    if(receipt.visible){
      // Inextensible centreline. Feed the leading edge through the gasket
      // before curling it back down over the filter under its own weight.
      const p=receipt.geometry.attributes.position,uv=receipt.geometry.attributes.uv
      for(let j=0;j<=rows;j++){
        const s=(1-j/rows)*feed
        const d=.739*s
        const roll=max(0,d-.241)/.212
        const bend=calm*.037*sin(17*u+2*roll)*ramp(s,.27,.898)
        const y=2.456+min(d,.241)+.212*sin(roll)
        const z=1.547+.212*(1-cos(roll))
        for(let i=0;i<=cols;i++){
          const k=j*(cols+1)+i,a=i/cols-.5
          const edge=sin(13*i)*.011*s*s
          p.setXYZ(k,.618+.543*a+.087*s*s,
            y+(edge+a*.119*s)*sin(roll),z+bend+(.016*sin(i*.713)+a*.058)*s)
          uv.setY(k,1-feed*j/rows)
        }
      }
      p.needsUpdate=uv.needsUpdate=true
      receipt.geometry.computeVertexNormals()
    }
    // A fan of three separate cards, initially carried in a spring clip on
    // the side of the tin. The hand unpins them in succession.
    const tin=this.tin.position
    for(let n=0;n<3;n++){
      const card=this.cards[n],p=card.geometry.attributes.position
      card.visible=!dead||u<.31
      if(!card.visible)continue
      const pulled=dead?0:ramp(u,.572,.699+.181*n)
      const swing=dead?0:ramp(u,.399,.598)
      const open=swing*PI*.5
      const x=tin.x-.201-.346*n*pulled
      const start=tin.y-.486+.0014*n, z=tin.z
      for(let j=0;j<=rows;j++){
        const v=1-j/rows
        const d=.432*v,arc=max(0,d-.337)/.139
        const y=start+.139*(cos(arc)-1)*swing
        const w=z-.158+min(d,.337)+.139*sin(arc)
        for(let i=0;i<=cols;i++){
          const a=i/cols
          const crinkle=.005*sin(.57*i+3.1*u)*arc*arc*calm*swing
          p.setXYZ(j*(cols+1)+i,x-.302*a*sin(open)-.0014*n*cos(open),
            y+crinkle+.302*a*cos(open),w+.005*a*pulled)
        }
      }
      p.needsUpdate=true
      card.geometry.computeVertexNormals()
    }
  }
  constructor(){
    super()
    this.name='Ernesto · presa e filtro'
    this.add(this.drum,this.tin,this.step,this.surface,this.receipt,...this.cards,this.mist)
    this.mist.frustumCulled=false
    this.mist.instanceMatrix.setUsage(DynamicDrawUsage)
    this.tin.name='Portaricette'
    this.receipt.name='La tua grafia'
    this.visible=false
  }
  draw(s:WorldState,actor:Player,p:Pose,deck:number,item:Mesh,u:number,dead:boolean){
    this.visible=p.opacity>.01
    item.visible=false
    this.position.set(cx,deck,cz)
    this.step.position.y=p.floor-deck-.01*(dead?sink(u):0)
    this.tin.rotation.y=-PI/2
    this.tin.position.copy(actor.handle).sub(this.position)
    this.metal.opacity=this.dry.opacity=this.receipt.material.opacity=p.opacity
    this.runoff(s,u,dead)
    this.recipes(u,dead,s.reduced?.32:1)
    actor.focusItem=this.emitted
  }
  dispose(){
    this.mist.dispose()
    this.mist.geometry.dispose()
    this.mist.material.dispose()
    this.surface.geometry.dispose()
    this.surface.material.dispose()
    for(const card of [this.receipt,...this.cards])card.geometry.dispose()
    for(const m of [this.dry,this.receipt.material]){
      m.map?.dispose()
      m.dispose()
    }
    this.metal.dispose()
    for(const mesh of [this.drum,this.tin,this.step])mesh.geometry.dispose()
  }
}
