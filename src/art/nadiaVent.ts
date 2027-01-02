import {
  BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide,
  DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial,
  Quaternion, ShaderMaterial, SphereGeometry, TorusGeometry, Vector3, type PerspectiveCamera
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import type {WorldState} from '../world'
import {ramp,span,type Player,type Pose} from './castMotion'

const {sin,cos,PI,max,min}=Math
const cx=2.236,cz=-5.813
const tubeX=1.054,tubeZ=.529,tubeR=.32,deckTop=.101
const breakAt=.38,strike=.21
const xAxis=new Vector3(1,0,0),zAxis=new Vector3(0,0,1)
const leftPalm=new Quaternion().setFromAxisAngle(zAxis,PI/2).multiply(new Quaternion().setFromAxisAngle(xAxis,-PI/2))
const rightPalm=leftPalm.clone().premultiply(new Quaternion().setFromAxisAngle(zAxis,PI))
const tieTurn=new Quaternion().setFromAxisAngle(xAxis,-2.74)
const approach=(u:number)=>ramp(u,.07,.718)+ramp(u,.728,1.35)
const heat=(u:number)=>span(u,-.064,.201,.322,.813)
const wet=(u:number)=>span(u,.023,strike,.461,.775)
function motion(p:Pose){
  const u=p.vent!
  return u< -12?-20-u:u
}
// The torso folds first, followed by the head. Pelvis and shoulder
// travel in counterphase, while the near hand always has a purchase.
export function nadiaPose(p:Pose,u:number,result:boolean,dead:boolean){
  if(!result)u=-8
  const k=p.quiet??1
  const hit=dead?heat(u):0
  const sink=dead?ramp(u,.313,.98):0
  const fall=dead?span(u,.887,.981,1.016,1.18):0
  const crawl=dead?0:approach(u)
  const catchUp=dead?0:ramp(u,.048,.654)
  const snap=dead?0:span(u,.301,.438,.52,.751)
  const rise=dead?0:span(u,.731,1.097,1.228,1.59)
  const tuck=dead?0:sin(PI*crawl)
  const frail=(1-sink)*k*sin(3.55*p.t)
  p.vent=dead?-20-u:u
  p.x=cx+.094*hit-.041*tuck
  p.yaw=0
  p.z=cz+.214*crawl+.036*hit+.101*sink
  p.floor+=deckTop
  p.travel=p.pace=0
  p.brace=0
  p.shift=.063+.18*hit-.41*tuck+.04*frail-.18*sink
  p.hold=p.touch=1
  p.target=undefined
  p.gesture=.06
  p.spare=.03
  p.lean=1.354+.193*catchUp+.113*snap-.081*rise-.339*hit+.833*sink+.036*fall+.012*frail
  p.collapse=.398-.009*catchUp-.002*tuck-.006*hit-.007*sink
  p.roll=.042*tuck-.188*hit-.338*sink
  p.torsion=.086*tuck-.076*hit
  p.dip=.117+.271*catchUp+.234*snap-.317*rise-.236*hit+.81*sink+.104*fall+.015*frail
  p.look=-.222+.149*catchUp-.187*rise+.321*hit-.297*sink
  p.tilt=.107*hit-.22*sink+.058*tuck
  p.flinch=hit*k
  p.exhausted=dead?ramp(u,.437,1.069):0
  p.breath=(1+.38*hit+.32*catchUp)*(1-sink)
}
export function nadiaFoot(p:Pose,d:number,foot:Vector3){
  const t=motion(p),dy=p.vent!< -12?0:ramp(t,d<0?.12:.669,d<0?.72:1.32)
  foot.set(d*.147,.09301+.042*sin(dy*PI),-.521+.121*(2*dy-(p.vent!< -12?0:approach(t))))
}
const tmp=new Vector3(),pin=new Vector3()
const tie=.442
// The same function drives the grip, free strands and tension ring.
function tress(v:Vector3,t:number,head:Player['joints'][string],swirl:number){
  return v.set(.062+.083*sin(2.073*t)+.014*swirl*t,.193-.394*t,
    .034+.174*t+.022*sin(PI*t)).applyQuaternion(head.q).add(head.p)
}
export function nadiaArm(p:Pose,d:number,goal:Vector3,hand:Quaternion,pole:number[],shoulder:Vector3,actor:Player){
  const u=motion(p),dead=p.vent!< -12
  const release=dead?ramp(u,-.033,.267):ramp(u,.285,.63)
  const pos=d<0?ramp(u,.727,1.11):ramp(u,1.23,1.57)
  const step=dead?0:pos
  const push=dead?heat(u):0
  const slump=dead?ramp(u,.405,.98):0
  const dz=dead?.109*slump:.264*step-.132*approach(u)
  goal.set(.217*d,.05526+.113*sin(step*PI),.564+dz+d*.04)
  hand.copy(d>0?leftPalm:rightPalm)
  if(d>0){
    tress(pin,tie,actor.joints.head,sin(3.55*p.t)*(p.quiet??1))
    pin.sub(tmp.set(-.031,-.102,.003).applyQuaternion(tieTurn))
    goal.lerp(pin,1-release)
    goal.x+=.056*sin(release*PI)-.044*push+.031*slump
    hand.slerp(tieTurn,1-release)
  }
  pole[0]=d*(d>0?.24:.59)
  pole[1]=-.96-.21*slump
  pole[2]=-.124-.22*push
  // The left arm swings on the shoulder side of her cheek.
  if(d>0)goal.x=max(goal.x,shoulder.x-.081)
}

const view=new Vector3(),framing=new Vector3()
export function nadiaLens(camera:PerspectiveCamera,actor:Player,u:number,dead:boolean){
  const print=dead?ramp(u,.361,1.068):0
  const emergence=dead?0:ramp(u,.23,.927)
  actor.joints.head.bone.localToWorld(view.set(0,.083,.061))
  framing.copy(actor.frame.position)
  framing.y+=.833
  framing.z+=.772
  view.lerp(framing,.154+.162*emergence)
  if(dead){
    framing.set(cx+.845,actor.frame.position.y+1.204,cz+.717)
    view.lerp(framing,.085+.53*print)
  }
  const pull=dead?print:emergence
  camera.position.set(-.658-.352*print,.098+.139*pull,1.864+.32*emergence-.313*print).add(view)
  camera.lookAt(view)
  camera.rotateZ(-.027+.057*print)
  camera.updateProjectionMatrix()
  const e=camera.projectionMatrix.elements
  e[0]*=1.684+.083*print;e[5]*=1.684+.083*print
  e[8]=.047;e[9]=-.179
}

function duct(){
  const pieces:BufferGeometry[]=[]
  const plate=(g:BufferGeometry,tone:number)=>{
    const colour=new BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(tone),3)
    g.setAttribute('color',colour)
    pieces.push(g)
  }
  const bolts=(x:number,y:number,z:number,r:number,n:number,t:number)=>{
    for(let i=0;i<n;i++){
      const angle=i*2*PI/n
      plate(new CylinderGeometry(t,t,.043,6).rotateX(PI/2).translate(x+r*cos(angle),y+r*sin(angle),z),.236)
    }
  }
  const shell=(z:number,r:number,deep:number,tone:number)=>
    plate(new CylinderGeometry(r,r,deep,44,1,true).rotateX(PI/2).translate(0,.962,z),tone)
  shell(-1.32,1.144,2.38,.079)
  // Recessed mesh and louvres keep the drive and the operating chains
  // behind the boiler wall, clear of the performer's silhouette.
  plate(new CylinderGeometry(1.139,1.139,.047,48).rotateX(PI/2).translate(0,.962,-2.477),.026)
  for(let i=-13;i<=13;i++){
    const y=i*.078,r=Math.sqrt(1.127**2-y*y)
    plate(new BoxGeometry(2*r,.038,.045).rotateX(.467).translate(0,.962+y,-2.372),.067+.023*cos(i))
  }
  for(const x of [-.741,-.302,.302,.741]){
    plate(new BoxGeometry(.04,2*Math.sqrt(1.13**2-x*x),.048).translate(x,.962,-2.304),.122)
  }
  for(const z of [-2.4,-1.92,-1.57,-1.08,-.63,-.23,-.131]){
    plate(new TorusGeometry(1.147,z===-.131?.064:.028,8,56).translate(0,.962,z),z===-.131?.215:.141)
    if(z===-.131)bolts(0,.962,z+.067,1.147,24,.024)
  }
  plate(new BoxGeometry(1.479,.064,3.988).translate(0,-.078,-.135),.079)
  for(let i=0;i<44;i++)plate(new BoxGeometry(1.468,.046,.078).translate(0,-.023,-2.047+i*.09),.118+.043*sin(i*8))
  // Pressure feed, check nut, rolled mouth and dark throat.
  const stem=(x:number,r:number,length:number,tone:number,open=false,n=23)=>
    plate(new CylinderGeometry(r,r,length,n,1,open).rotateZ(-PI/2).translate(x,1.297,.857),tone)
  stem(-.956,.096,.337,.173,true)
  stem(-.789,.13,.048,.277,false,8)
  stem(-.736,.082,.084,.173,true)
  stem(-.741,.074,.013,.012)
  plate(new TorusGeometry(.075,.009,7,28).rotateY(PI/2).translate(-.693,1.297,.857),.33)
  plate(new CylinderGeometry(.123,.123,1.202,18).translate(-1.09,.601,.857),.087)
  for(const y of [.034,.12,1.133,1.211]){
    plate(new CylinderGeometry(.146,.146,.039,18).translate(-1.09,y,.857),.194)
  }
  // Standing return pipe. Keep the two bolted collars beyond the trace.
  for(const y of [.176,.302,1.776,1.951]){
    plate(new CylinderGeometry(tubeR+.041,tubeR+.041,.067,39).translate(tubeX,y,tubeZ),.131)
    plate(new TorusGeometry(tubeR+.043,.006,5,39).rotateX(PI/2).translate(tubeX,y+.021,tubeZ),.39)
  }
  for(const y of [.24,1.866])for(let i=0;i<12;i++){
    const a=PI*i/6
    plate(new CylinderGeometry(.013,.013,y<1?.216:.255,6).translate(tubeX+.34*cos(a),y,tubeZ+.34*sin(a)),.221)
  }
  const g=mergeGeometries(pieces)
  for(const piece of pieces)piece.dispose()
  return g
}

// Return pipe in local space. The three lobes press a matching braid into
// the fogged metal, then steam slowly beads across the cooler, dry trace.
function condensate(){
  const material=new MeshStandardMaterial({color:0xbdbdbd,roughness:.36,metalness:.44,transparent:true})
  const fogged={value:0},printed={value:0},age={value:0}
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{fogged,printed,age})
    shader.vertexShader='varying vec3 pipePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n pipePoint = position;')
    shader.fragmentShader='varying vec3 pipePoint; uniform float fogged, printed, age;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float angle = atan(pipePoint.x,pipePoint.z);
        vec2 point = vec2(angle*.32,pipePoint.y+1.04);
        float s = (1.46-point.y)/.35;
        float track = abs(angle+1.52-.71*s);
        float ring = 0.;
        for(int i=0;i<3;i++){
          float a = float(i)*2.0943951+25.13274*s;
          float d = abs(angle+1.52-.71*s-.040*sin(a));
          ring = max(ring,(1.-smoothstep(.005,.021,d))*(.87+.13*sin(2.*a)));
        }
        float grain = fract(sin(dot(floor(point*375.),vec2(13.319,64.12)))*3123.);
        float bed = sin(angle*13.+point.y*4.)*.041+sin(531.*point.y)*.021+grain*.07;
        float edge = smoothstep(-.032,.013,s)*(1.-smoothstep(.95,1.027,s));
        float dry = printed*edge*(ring*.85+.12*(1.-smoothstep(.027,.073,track)));
        vec2 cell = vec2(point.x*89.,point.y*47.);
        float seed = fract(sin(dot(floor(cell),vec2(27.29,78.233)))*2158.);
        vec2 delta = fract(cell)-vec2(.26+seed*.44,.65-.34*seed);
        float beads = (1.-smoothstep(.07,.17,length(delta*vec2(1.,1.4))))*step(.77,seed);
        float drip = (1.-smoothstep(.001,.0035,abs(angle+.824+.012*sin(193.*point.y))))
          *smoothstep(.112,.13,point.y-.97+.33*age)*step(point.y,1.12);
        diffuseColor.rgb*=max(.014,(.39+bed+fogged*(.93+.26*beads))*(1.-dry)-drip*.23*printed);
      `)
  }
  const wall=new Mesh(new CylinderGeometry(tubeR,tubeR,2.08,80),material)
  wall.position.set(tubeX,1.04,tubeZ)
  wall.name='Nadia · traccia nella condensa'
  return {wall,fogged,printed,age}
}

const hash=(n:number)=>{const a=sin(12.492*n+3.038)*834.611;return a-Math.floor(a)}
function vapour(){
  const cloud=new InstancedMesh(new SphereGeometry(1,10,7),new ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{alpha:{value:0},clock:{value:0}},
    vertexShader:`
      varying vec3 xy;
      varying float front;
      void main(){
        vec4 p=instanceMatrix*vec4(position,1.);
        xy=p.xyz;
        front=abs((normalMatrix*normal).z);
        gl_Position=projectionMatrix*modelViewMatrix*p;
      }`,
    fragmentShader:`
      uniform float alpha, clock;
      varying vec3 xy;
      varying float front;
      void main(){
        vec3 p=xy*19.;
        float curl=sin(p.x+1.7*sin(p.z-clock)+p.y*.6-clock*3.)*sin(p.y+sin(p.x*1.8+p.z)-clock*4.);
        float a=smoothstep(.15,.87,front)*alpha*(.079+.059*curl);
        gl_FragColor=vec4(vec3(.84+.055*curl),a);
        #include <colorspace_fragment>
      }`
  }),46)
  cloud.name='Nadia · sfiato'
  cloud.instanceMatrix.setUsage(DynamicDrawUsage)
  cloud.frustumCulled=false
  cloud.renderOrder=6
  return cloud
}

const rows=38,ring=6,locks=12
function hairMesh(){
  const g=new BufferGeometry()
  const n=rows*ring*locks
  const v=new BufferAttribute(new Float32Array(3*n),3)
  const normal=new BufferAttribute(new Float32Array(3*n),3)
  const c=new BufferAttribute(new Float32Array(3*n),3)
  const index:number[]=[]
  for(let l=0;l<locks;l++)for(let row=0;row<rows;row++)for(let j=0;j<ring;j++){
    const a=ring*(rows*l+row)+j
    if(row<rows-1){
      const b=ring*(rows*l+row)+(j+1)%ring
      index.push(a,b,a+ring,b,b+ring,a+ring)
    }
    const shade=(.049+.04*hash(l)+.009*cos(row+j))*(j%3===0?.73:1)
    c.setXYZ(a,shade,shade,shade)
  }
  g.setIndex(index)
  g.setAttribute('position',v.setUsage(DynamicDrawUsage))
  g.setAttribute('normal',normal.setUsage(DynamicDrawUsage))
  g.setAttribute('color',c)
  const braid=new Mesh(g,new MeshStandardMaterial({
    vertexColors:true,transparent:true,side:DoubleSide,roughness:.48,metalness:.08
  }))
  braid.name='Nadia · treccia sulla tempia'
  braid.frustumCulled=false
  return braid
}
const fibre=new Vector3(),relaxed=new Vector3(),roll=new Vector3(),binormal=new Vector3(),normal=new Vector3()
const path=Array.from({length:rows},()=>new Vector3())
const stretch=new Vector3(),ringPosition=new Vector3()
const snagStart=.379
const ringAlignment=new Quaternion().setFromAxisAngle(xAxis,PI/2)
export class NadiaVent extends Group{
  readonly casing=new Mesh(duct(),new MeshStandardMaterial({vertexColors:true,transparent:true,
    metalness:.49,roughness:.504,side:DoubleSide}))
  private readonly openTie=new TorusGeometry(.032,.0047,7,23,1.77*PI)
  private readonly closedTie=new TorusGeometry(.034,.0047,7,26)
  readonly pipe=condensate()
  readonly hair=hairMesh()
  readonly steam=vapour()
  private stamp=new Matrix4()
  constructor(){
    super()
    this.name='Nadia · condotta di ritorno'
    this.casing.name='Nadia · bocca flangiata'
    this.add(this.casing,this.pipe.wall,this.hair,this.steam)
  }
  private steamJet(t:number,quiet:number,alpha:number){
    const cloud=this.steam
    cloud.visible=t>-.07&&t<1.064
    cloud.count=0
    if(!cloud.visible)return
    cloud.material.uniforms.alpha.value=alpha*quiet*span(t,-.07,.025,.357,1.064)
    cloud.material.uniforms.clock.value=t
    for(let i=0;i<46;i++){
      const dt=t+.07-.39*hash(i+3)
      if(dt<=0)continue
      const length=1.13*(1-Math.exp(-dt*12.7)),swell=1-Math.exp(-dt*4.28)
      const x=-.687+length+.091*swell*sin(i*8+4.4*t)
      const y=1.297+.57*dt*dt+.186*swell*cos(42*i+7*t)
      const z=.857+.021*sin(i*3)+.269*swell*cos(i*83-7*dt)
      const r=.052+(.136+.194*hash(i+62))*swell
      cloud.setMatrixAt(cloud.count++,this.stamp.makeScale(r*1.35,r*.98,r).setPosition(x,y,z))
    }
    cloud.instanceMatrix.needsUpdate=true
  }
  draw(s:WorldState,actor:Player,p:Pose,deck:number,item:Mesh,u:number,dead:boolean){
    this.visible=true
    this.position.set(cx,deck+deckTop,cz)
    this.casing.material.opacity=this.hair.material.opacity=this.pipe.wall.material.opacity=p.opacity
    const age=dead?u:-8,free=dead?-8:u
    const quiet=s.reduced?.32:1
    this.steamJet(age,quiet,p.opacity)
    this.pipe.age.value=max(0,age-.55)
    this.pipe.fogged.value=ramp(age,.023,.24)
    this.pipe.printed.value=ramp(age,.463,.701)
    const release=ramp(free,breakAt,.705)
    const strike=wet(age)
    const sway=sin(3.55*p.t)*quiet*(1-ramp(age,.064,.502))
    const {head}=actor.joints,f=actor.frame
    const {position,normal:ns}=this.hair.geometry.attributes
    for(let l=0;l<locks;l++){
      const n=(l%3),w=hash(l+17),loose=ramp(free,breakAt+.065*w,.747+.145*w)
      for(let j=0;j<rows;j++){
        const point=path[j],t=j/(rows-1)
        const a=2*PI*(n/3+2.406*t)
        const volume=.011*(1-.59*t)
        const side=.0041*cos(28*l)
        tress(point,t,head,sway)
        const curl=sin(a)*volume+side
        const rise=.0071*sin(2*a)
        point.x+=curl;point.z+=rise+.004*sin(l*3)
        if(loose){
          // Ends release after the root, with staggered lengths and an
          // underdamped swing across the eye and cheek.
          const swing=span(free,.46,.681,.714,.991)*quiet
          const arc=ramp(t,0,.346)
          relaxed.set(.062+curl-arc*(.022+.14*w+.03*swing)+t*.077*w+.006*cos(21*t+l),
            .193-(.271+.088*hash(41+l))*t,
            .034+arc*(.079+.029*w)+.009*sin(t*9+l)+.132*t*t)
            .applyQuaternion(head.q).add(head.p)
          point.lerp(relaxed,loose)
        }
        point.multiply(f.scale).add(f.position).sub(this.position)
        if(strike>0){
          // Lobe spacing matches the dry line in the shader. Place the
          // trailing strands tangent to the return pipe, outside its wall.
          const h=max(0,(t-snagStart)/(1-snagStart))
          const angle=-1.52+.71*h+.040*sin(PI*2*(n/3+4*h))+.004*sin(35*l)
          // The elastic is thicker than the hair. Leave room for it at
          // the knot while the bare ends flatten onto the metal.
          const r=tubeR+.009+.004*(1+sin(a*2))+.037*(1-ramp(Math.abs(t-tie),.052,.163))
          stretch.set(tubeX+r*sin(angle),1.46-.35*h,tubeZ+r*cos(angle))
          point.lerp(stretch,strike*ramp(t,0,snagStart))
        }
      }
      for(let j=0;j<rows;j++){
        const point=path[j],t=j/(rows-1)
        fibre.subVectors(path[min(j+1,rows-1)],path[max(j-1,0)]).normalize()
        roll.crossVectors(fibre,zAxis).normalize()
        binormal.crossVectors(fibre,roll)
        const radius=(.005+.004*(l<3?1:.1))*(1-.51*release)*(.975-.17*t)*(1-ramp(t,.87,1))
        for(let i=0;i<ring;i++){
          const a=i*PI*2/ring,index=(l*rows+j)*ring+i
          normal.copy(roll).multiplyScalar(cos(a)).addScaledVector(binormal,sin(a))
          ns.setXYZ(index,normal.x,normal.y,normal.z)
          position.setXYZ(index,point.x+radius*normal.x,point.y+radius*normal.y,point.z+radius*normal.z)
        }
      }
    }
    position.needsUpdate=ns.needsUpdate=true
    // Keep the broken elastic on the same trajectory, including a direct
    // seek into the landing. The last bounce dies away against the grate.
    const dt=max(0,free-breakAt)
    item.geometry=dt>0?this.openTie:this.closedTie
    tress(ringPosition,tie,head,sway).multiply(f.scale).add(f.position)
    item.position.copy(ringPosition)
    item.quaternion.copy(head.q).multiply(ringAlignment)
    if(strike){
      item.position.lerp(path[16].add(this.position),strike)
    }
    if(dt>0){
      // A brief uncoiling impulse, then ballistic fall to the metal strip
      // at local z=1.733. Release the parent head transform on first seek.
      const flight=.426,tail=min(1,max(0,(dt-flight)/.247))
      const toss=min(1,dt/flight)
      const bounce=.299*quiet*tail*(1-tail)
      const drop=4.905*(flight*flight-dt*dt)+.146*(flight-dt)
      stretch.set(.096-.573*toss-.054*tail,.0046+max(0,drop)+bounce,1.206+.462*toss+.065*tail)
      item.position.lerp(stretch.add(this.position),ramp(dt,0,.061))
      item.quaternion.slerp(ringAlignment,ramp(dt,.167,.41))
      item.rotateY((1-toss)*dt*13)
    }
    actor.focusItem=item.position
  }
  dispose(){
    this.openTie.dispose();this.closedTie.dispose()
    for(const obj of [this.hair,this.casing,this.pipe.wall,this.steam]){
      obj.geometry.dispose();obj.material.dispose()
    }
    this.steam.dispose()
  }
}
