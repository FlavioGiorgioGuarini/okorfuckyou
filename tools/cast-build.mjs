/**
 * Ward · original parametric human, metres, Y up. Export to an editable glTF
 * with an articulated hierarchy, explicit inverse binds, cloth correctives and
 * hand poses. No browser, textures from third parties or external converters.
 * node tools/cast-build.mjs
 */
import {writeFileSync} from 'node:fs'
import {
  Bone, BufferGeometry, DoubleSide, Float32BufferAttribute, Group,
  MeshStandardMaterial, Skeleton, SkinnedMesh, Uint16BufferAttribute,
  Uint8BufferAttribute, Vector3
} from 'three'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
globalThis.FileReader=class {
  async readAsArrayBuffer(blob){
    this.result=await blob.arrayBuffer()
    this.onloadend()
  }
}
const {sin,cos,abs,PI,max,min,exp}=Math
const fall=(x,w)=>exp(-x*x/(w*w))
const lerp=(a,b,u)=>a+(b-a)*u
const lim=x=>max(0,min(x,1))
const vec=(...a)=>new Vector3(...a)
const root=new Group()
root.name='Ospedale'
const bones=[],index={},rest=[]
function bone(name,parent,x,y,z=0){
  const b=new Bone()
  index[name]=bones.length
  b.name=name
  b.position.set(x,y,z)
  rest.push(b.position.clone())
  if(parent)b.position.sub(rest[index[parent]])
  ;(parent?bones[index[parent]]:root).add(b)
  bones.push(b)
}
bone('pelvis',null,0,.922)
bone('ribcage','pelvis',0,1.14)
bone('cervical','ribcage',0,1.466,-.006)
bone('head','cervical',0,1.559,.019)
for(const d of [-1,1]){
  const n=d<0?'R':'L'
  bone('clavicle'+n,'ribcage',d*.055,1.422)
  bone('upper'+n,'clavicle'+n,d*.185,1.392)
  bone('elbow'+n,'upper'+n,d*.232,1.105,-.026)
  bone('wrist'+n,'elbow'+n,d*.232,.848,.015)
  bone('thigh'+n,'pelvis',d*.099,.916)
  bone('knee'+n,'thigh'+n,d*.097,.503,.013)
  bone('ankle'+n,'knee'+n,d*.091,.093)
}
const mat=new MeshStandardMaterial({roughness:.72,side:DoubleSide,vertexColors:true})
mat.name='Tessuti'
const skin=1,shirt=2,legs=3,leather=4,hair=5,metal=6,eye=7,trim=8,linen=9,lips=10
const bind=(a,b=a,t=0)=>[a,b,lim(t)]
// Each sub-surface is sewn at its UV seam by averaging its two normals.
let xyz=[],col=[],tone=[],uv=[],ix=[],weights=[],joints=[],seams=[],shapes=[]
const reset=()=>{
  xyz=[];col=[];tone=[];uv=[];ix=[];weights=[];joints=[];seams=[]
  shapes=Array.from({length:5},()=>[])
}
reset()
function put(p,u,v,id,ao,w,delta){
  xyz.push(...p)
  const albedo=[0,.63,.54,.24,.13,.043,.41,.83,.4,.77,.3][id]*ao
  col.push(albedo,albedo,albedo)
  tone.push(id,Math.round(lim(ao*.5)*255))
  uv.push(u,v)
  const [a,b,t]=typeof w==='string'?bind(w):w
  const wt=Math.round(255*t)
  if(index[a]==null||index[b]==null)throw Error(a+' '+b)
  joints.push(index[a],index[b],0,0)
  weights.push(255-wt,wt,0,0)
  shapes.forEach((s,i)=>s.push(...(delta?.[i]??[0,0,0])))
}
function grid(rows,cols,f,sewn=true){
  for(let j=0;j<rows;j++){
    const l=xyz.length/3
    if(sewn)seams.push([l,l+cols])
    for(let i=0;i<=cols;i++){
      const u=i/cols,v=j/(rows-1)
      const [p,id,ao,w,delta]=f(j,u*2*PI,u,v)
      put(p,u,v,id,ao,w,delta)
      const k=l+i
      if(j&&i)ix.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1)
    }
  }
}
function finish(name){
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(xyz,3))
  geo.setAttribute('normal',new Float32BufferAttribute(xyz.length,3))
  geo.setAttribute('uv',new Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new Float32BufferAttribute(col,3))
  geo.setAttribute('_cloth',new Uint8BufferAttribute(tone,2))
  geo.setAttribute('skinIndex',new Uint16BufferAttribute(joints,4))
  geo.setAttribute('skinWeight',new Uint8BufferAttribute(weights,4,true))
  geo.setIndex(ix)
  geo.computeVertexNormals()
  const normal=geo.attributes.normal
  for(const [a,b] of seams){
    const n=vec().fromBufferAttribute(normal,a).add(vec().fromBufferAttribute(normal,b)).normalize()
    normal.setXYZ(a,...n.toArray());normal.setXYZ(b,...n.toArray())
  }
  if(name==='Ward'){
    geo.morphTargetsRelative=true
    geo.morphAttributes.position=shapes.map((a,i)=>{
      const attr=new Float32BufferAttribute(a,3)
      attr.name=['GripR','GripL','ElbowR','ElbowL','Breath'][i]
      return attr
    })
  }
  const mesh=new SkinnedMesh(geo,mat)
  mesh.name=name
  root.add(mesh)
  root.updateMatrixWorld(true)
  mesh.bind(new Skeleton(bones))
  console.log(name,xyz.length/3,'verts',ix.length/3,'triangles')
  reset()
}
// Rows run bottom to top. Coordinates are explicit anatomical cross sections.
function loft(rows,cols,id,w,alter){
  grid(rows.length,cols,(j,a,u,v)=>{
    const [y,rx,rz,x=0,z=0,ao=1]=rows[j]
    const p=[x+sin(a)*rx,y,z+cos(a)*rz]
    const light=ao*(.955+.045*cos(a))
    return alter?.(p,a,j,light,w,id)??[p,id,light,w]
  })
}
function bead(center,r,id,ao,w,n=10,m=7){
  const [x,y,z]=center
  loft(Array.from({length:m},(_,i)=>{
    const a=PI*(i/(m-1)-.5)
    return [y+sin(a)*r[1],r[0]*cos(a),r[2]*cos(a),x,z,ao]
  }),n,id,w)
}
function stitch(points,id,ao,w,n=6){
  const path=points.map(a=>vec(...a.slice(0,3)))
  let x=vec(1,0,0)
  grid(points.length,n,(j,a)=>{
    const t=path[min(j+1,path.length-1)].clone().sub(path[max(j-1,0)]).normalize()
    if(abs(x.dot(t))>.98)x=vec(0,0,1)
    x.addScaledVector(t,-x.dot(t)).normalize()
    const z=vec().crossVectors(x,t)
    const p=path[j].clone().addScaledVector(x,sin(a)*points[j][3]).addScaledVector(z,cos(a)*points[j][3])
    return [p.toArray(),id,ao,typeof w==='function'?w(j):w]
  })
}
// Skull and mandible. Orbital shelves, alar folds, philtrum and masseters
// displace the same facial surface. Profile is not painted onto the mesh.
const skull=[
  [1.552,.006,.02,.062],[1.56,.027,.046,.048],[1.567,.043,.06,.037],
  [1.578,.057,.073,.028],[1.591,.063,.078,.025],[1.601,.066,.081,.023],
  [1.61,.067,.083,.022],[1.621,.068,.084,.021],[1.632,.07,.085,.02],
  [1.64,.073,.087,.019],[1.648,.075,.088,.018],[1.659,.076,.087,.017],
  [1.671,.077,.089,.015],[1.682,.076,.09,.014],[1.692,.076,.092,.012],
  [1.703,.076,.097,.011],[1.714,.077,.099,.009],[1.73,.076,.098,.007],
  [1.748,.073,.095,.006],[1.763,.067,.086,.005],[1.778,.053,.07,.004],
  [1.79,.035,.047,.004],[1.795,.001,.005,.004]
]
loft(skull.map(([y,rx,rz,z])=>[y,rx,rz,0,z]),60,skin,'head',(p,a,j,oc)=>{
  const [x,y]=p, f=max(0,cos(a)),ax=abs(x)
  const g=(xx,yy,sx,sy)=>fall(ax-xx,sx)*fall(y-yy,sy)*f
  const orbit=g(.031,1.672,.022,.017),ridge=g(.033,1.697,.036,.012)
  const nose=g(0,1.639,.011,.014),wing=g(.013,1.634,.007,.008)
  const crease=g(.018+.38*(1.63-y),1.615,.006,.026)
  p[0]*=1.023
  p[1]-=.004*fall(y-1.566,.03)
  p[2]+=ridge*.007-orbit*.011+.008*g(.042,1.651,.019,.016)
    +.02*g(0,1.657,.011,.034)+.015*nose+.013*wing-.003*crease+.006*g(.015,1.604,.026,.015)
    +.006*g(.009,1.569,.019,.012)-.004*g(0,1.586,.016,.005)
  return [p,skin,oc*(.87+.081*f-.57*orbit-.18*crease+.22*ridge-.21*g(0,1.624,.018,.006)),'head']
})
for(const d of [-1,1]){
  bead([d*.077,1.649,.002],[.011,.033,.019],skin,.7,'head')
  bead([d*.085,1.652,.008],[.005,.018,.008],lips,.67,'head')
  bead([d*.01,1.63,.118],[.004,.002,.003],skin,.13,'head')
  bead([d*.03,1.673,.089],[.015,.009,.008],eye,.43,'head',14)
  bead([d*.028,1.673,.097],[.006,.006,.0016],eye,.042,'head',12)
  bead([d*.026,1.675,.0987],[.0014,.0014,.0005],eye,1.65,'head',6,4)
  stitch([[d*.013,1.673,.096,.001],[d*.023,1.678,.099,.003],[d*.036,1.678,.096,.004],[d*.051,1.673,.085,.001]],skin,.57,'head')
  stitch([[d*.012,1.672,.096,.001],[d*.028,1.667,.097,.002],[d*.04,1.669,.093,.003],[d*.052,1.673,.085,.0004]],skin,.7,'head')
  stitch([[d*.013,1.689,.106,.002],[d*.026,1.693,.103,.004],[d*.041,1.694,.096,.0035],[d*.059,1.686,.078,.0005]],hair,.84,'head')
}
for(const i of [-1,0,1]){
  const y=1.6+i*.003
  stitch([[-.026,1.598,.101,.001],[-.012,y,.108,.003],[0,y+.001,.11,.004],[.012,y,.108,.003],[.026,1.597,.101,.001]],lips,i===0?.12:i===1?.71:1.27,'head',9)
}
loft([[1.386,.085,.064],[1.466,.065,.057,0,-.004],[1.51,.054,.058,0,-.008],[1.56,.052,.059,0,-.008],[1.607,.058,.068,0,-.005]],17,skin,'cervical',(p,a,j)=>[p,skin,.6-.14*cos(3*a),bind('cervical','head',(j-2)/2)])
// Gown, padded yoke, split collar and seams. Cloth folds follow the ribcage.
const torso=[
  [.937,.194,.137,0,.001,.47],[.942,.192,.135],[.951,.192,.134],
  [.961,.183,.129],[.971,.179,.126],[.98,.166,.123],[.99,.163,.117],
  [1.035,.162,.116],[1.061,.158,.114],[1.08,.166,.117],[1.115,.153,.106],
  [1.168,.155,.106],[1.213,.162,.118],[1.248,.174,.128],[1.294,.188,.133],
  [1.328,.188,.132],[1.35,.192,.127],[1.389,.203,.12],[1.417,.205,.103],
  [1.439,.177,.099],[1.459,.137,.089],[1.472,.105,.078],[1.479,.064,.067]
]
const trunk=y=>bind('pelvis','ribcage',(y-1.009)/.226)
loft(torso,36,shirt,'ribcage',(p,a,j,oc)=>{
  const [x,y,z]=p
  const side=sin(a), front=cos(a)
  const under=fall(abs(x)-.161,.043)*fall(y-1.321,.109)
  if(j===0)p[1]+=.007*sin(a*7)
  p[1]-=.033*fall(y-1.453,.079)*fall(abs(x)-.2,.067)
  const weave=sin(23*a+2.7*y)*.0015+sin(11*a-3*y)*.002
  const fold=sin(74*y+2*side+5*x)*.008*fall(y-1.05,.132)+sin(43*y+13*x)*.005*under
  const pleat=weave+fold+.003*sin(14*a)*fall(y-.81,.19)
  p[0]+=side*pleat
  p[1]+=weave*(j<4?3:.51)
  p[2]+=front*pleat+.007*fall(x,.009)*max(0,front)
  const w=y>1.34?bind('ribcage','clavicle'+(x<0?'R':'L'),(abs(x)-.055)/.124):trunk(y)
  return [p,j===1?trim:shirt,oc*(1+21*pleat-.37*under-.26*fall(y-1.19,.13)*(1-front)*.5),w,
    {4:[.004*side*fall(y-1.32,.27),.006*fall(y-1.411,.144),front*.012*fall(y-1.285,.195)]}]
})
stitch(torso.slice(2).map(([y,,z])=>[.001,y,z+.004,.0045]),trim,.44,j=>trunk(torso[j+2][0]))
for(const j of [3,6,9,12,15,17,19]){
  const [y,,z]=torso[j]
  bead([.001,y,z+.006],[.008,.008,.003],metal,1.27,trunk(y),7,4)
}
for(const d of [-1,1]){
  const n=d<0?'R':'L', upper='upper'+n,elbow='elbow'+n,wrist='wrist'+n
  const thigh='thigh'+n,knee='knee'+n,ankle='ankle'+n
  stitch([[d*.013,1.369,.127,.005],[d*.039,1.42,.107,.013],[d*.071,1.457,.085,.014],[d*.071,1.49,.045,.009],[d*.065,1.499,0,.006],[d*.042,1.494,-.056,.008],[0,1.491,-.06,.006]],trim,1.17,'ribcage',9)
  // Sleeve, continuous through the elbow with tension at the cuff.
  const arm=[
    [.873,.041,.039,.247,.014,.3],[.877,.05,.043,.247,.014],[.905,.05,.044,.247,.011],
    [.908,.045,.04,.247,.01,.58],[.92,.053,.048,.247,.008],[.954,.05,.048,.249,.003],
    [1,.056,.055,.249,-.003],[1.067,.06,.061,.247,-.011],[1.085,.059,.059,.248,-.019],
    [1.106,.054,.062,.247,-.024],[1.119,.061,.064,.246,-.027],[1.13,.052,.059,.245,-.027],
    [1.146,.059,.061,.243,-.023],[1.175,.06,.063,.239,-.018],[1.238,.066,.073,.23,-.014],
    [1.3,.07,.078,.223,-.01],[1.364,.073,.081,.217,-.005],[1.415,.076,.085,.212],
    [1.449,.067,.082,.211],[1.464,.05,.071,.202],[1.479,.025,.048,.19],[1.48,.001,.001,.182]
  ]
  loft(arm.map(([y,rx,rz,x,z,ao])=>{
    const f=lim((y-1.14)/.25)
    return [y-.018-.022*f,rx*(.91-.091*f),rz*(.92-.06*f),d*(x-.015-.011*f),z,ao]
  }),23,shirt,elbow,(p,a,j,oc)=>{
    const y=p[1], crease=fall(y-1.084,.092)
    const r=sin(a*7+y*13)*.0028+sin(a*2-94*y)*.006*crease+sin(a*5+12*y)*.0026
    p[0]+=r*sin(a)
    p[1]+=.006*sin(a*3)*crease-.042*fall(y-1.398,.085)*lim(sin(a)*d)
    p[2]+=r*cos(a)
    const w=y>1.28?bind(upper,'clavicle'+n,(y-1.344)/.14):bind(elbow,upper,(y-1.054)/.11)
    const pinch=crease*max(0,cos(a))
    return [p,j<=2?trim:shirt,oc*(.81+42*r+.08*d*sin(a)),w,
      {[d<0?2:3]:[.008*crease*sin(a),.011*pinch*sin(y*82),-.011*crease-.013*pinch]}]
  })
  // Radius/ulna, thenar arch, palms and five separately curled digits.
  const x=d*.232,z=.015,y=.848
  const palm=[
    [-.117,.005,.014,0],[-.103,.016,.034,-.001],[-.088,.018,.041,-.003],
    [-.07,.02,.044,-.005],[-.046,.023,.043,-.004],[-.022,.022,.035,0],
    [0,.02,.033,0],[.019,.025,.035,0],[.05,.025,.034,0]
  ]
  loft(palm.map(([dy,rx,rz,dx])=>[y+dy,rx,rz,x+d*dx,z]),14,skin,wrist,(p,a,j,oc)=>[p,skin,oc,bind(wrist,elbow,(j-4)*.26)])
  for(let f=0;f<=4;f++){
    const thumb=f===4
    const l=thumb?.069:[.061,.076,.084,.077][f],r=thumb?.013:[.0087,.0098,.0103,.01][f]
    grid(10,9,(j,a,u,t)=>{
      const s=[.76,1,1,.91,.89,.86,.81,.76,.62,.08][j]*r
      const dx=thumb?-.007-.044*t:-.007-.026*t*t
      const dy=thumb?-.036-.044*t:-.082-l*t
      const dz=thumb?.033+.021*sin(t*2.35):.0206*(f-1.5)*(1+.11*t)
      const curve=t*3.1
      const cx=thumb?-.012-.043*sin(1.52*t):-.034+.025*cos(curve)
      const cy=thumb?-.037-.04*t*t:-.082-.025*sin(curve)
      const cz=thumb?.036+.023*sin(1.56*t):dz*(1-.064*t)
      const open=[x+d*dx+s*sin(a),y+dy,z+dz+s*cos(a)]
      const grip=[d*(cx-dx)+s*sin(a)*(cos(curve)-1),cy-dy-d*s*sin(a)*sin(curve),cz-dz]
      if(thumb){grip[0]=d*(cx-dx);grip[1]=cy-dy}
      return [open,skin,1-.23*(j===3||j===6)-.12*abs(cos(a)),wrist,{[d<0?0:1]:grip}]
    })
  }
  // Trouser pleats and bent-knee fabric with a partly wet hem.
  const trouser=[
    [.097,.048,.053,.091,0,.3],[.106,.064,.066,.092],[.127,.064,.058,.092],[.147,.058,.057,.091],
    [.168,.065,.062,.091],[.202,.059,.064,.092,-.002],[.285,.065,.069,.094,-.01],
    [.361,.072,.077,.095,-.011],[.426,.073,.076,.096,.003],[.46,.071,.078,.096,.01],
    [.483,.078,.083,.096,.011],[.505,.071,.078,.097,.012],[.542,.075,.084,.097,.009],
    [.589,.079,.086,.099],[.672,.086,.091,.101],[.76,.093,.106,.102],[.84,.097,.104,.091,-.007],
    [.91,.098,.108,.085,-.006],[.96,.082,.093,.081]
  ]
  loft(trouser.map(([y,rx,rz,x,z,ao])=>[y,rx,rz,d*x,z,ao]),17,legs,knee,(p,a,j,oc)=>{
    const y=p[1],q=sin(7*a-5.67*y)*.003+sin(49*y+4*a)*(.004*fall(y-.51,.12)+.003*fall(y-.17,.13))
    p[0]+=sin(a)*q;p[2]+=cos(a)*q
    return [p,j===1?trim:legs,oc*(1+q*33-.36*fall(y-.113,.091)),y>.799?bind(thigh,'pelvis',(y-.799)/.17):bind(knee,thigh,(y-.438)/.136)]
  })
  loft([
    [0,.044,.113,d*.091,.052,.41],[.005,.051,.134,d*.091,.055,.71],
    [.021,.053,.136,d*.091,.055,1.34],[.027,.052,.134,d*.091,.055,.73],
    [.045,.053,.133,d*.091,.055],[.064,.05,.128,d*.091,.052],[.076,.049,.107,d*.091,.03],
    [.103,.047,.079,d*.091,.007],[.123,.042,.055,d*.091,.003],[.14,.037,.044,d*.091],[.144,.016,.027,d*.091]
  ],18,leather,ankle,(p,a,j,oc)=>{
    p[0]+=.009*d*max(0,cos(a))
    if(p[2]>.124)p[1]+=(p[2]-.124)*.18
    return [p,j===2?trim:leather,oc,ankle]
  })
  for(let i=0;i<3;i++)stitch([[d*.091-.029,.084+i*.012,.102-i*.018,.003],[d*.091,.087+i*.012,.116-i*.018,.005],[d*.091+.028,.08+i*.012,.104-i*.018,.003]],trim,.59,ankle)
}
finish('Ward')
// Hairline and wardrobe pieces share the armature. One coiffure and one
// token per part are bound when the actor enters the set.
for(const [k,length] of [0,.16,.265,.017].entries()){
  grid(18,42,(j,a,u,t)=>{
    const hairline=cos(a),back=lim(.62-hairline)
    const low=k===0?1.693+.052*max(0,hairline)-.056*back+.005*cos(7*a+.5):
      1.693+.038*max(0,hairline)-.079*back+.004*cos(7*a+.5)
    const h=lerp(low,1.794,t)
    let i=1
    while(skull[i][0]<h)i++
    const a0=skull[i-1],a1=skull[i],f=(h-a0[0])/(a1[0]-a0[0])
    const w=.0044*cos(11*a+1.41*t)+.0023*cos(18*a-t)
    const radius=lim((1-t)*3)
    const increase=k===0?.007+w*.56:.013+w
    const rx=lerp(a0[1],a1[1],f)+increase*radius
    const rz=lerp(a0[2],a1[2],f)+increase*radius
    const z=lerp(a0[3],a1[3],f)
    const y=h+(k===0?.009:.016)*t*t-length*back*fall(t,.169)
    return [[sin(a)*rx*(1+back*.078),y,z+cos(a)*rz-.025*back*fall(t,.34)],hair,1+74*w,'head']
  })
  bead([0,k===0?1.795:1.8,.001],[.033,.01,.042],hair,1,'head',18,8)
  if(k===0){
    for(let i=0;i<16;i++){
      const a=i/15*2.7-1.35,x=.079*sin(a),z=.096*cos(a)+.008
      const y=1.677+.057*cos(a)+.011*cos(i*17)
      stitch([[x*.75,1.75,z*.86,.011],[x,1.723,z,.008],[x-.013,y,z+.004,.001]],hair,.834+.25*sin(5*i),'head')
    }
    for(const d of [-1,1])stitch([[d*.075,1.707,.039,.013],[d*.081,1.672,.037,.007],[d*.079,1.652,.038,.002]],hair,.81,'head')
  }
  if(k!==0)for(let i=0;i<25;i++){
    const a=PI*.237+PI*1.526*i/24
    const f=lim(.57-cos(a)),l=(.05+length)*(.74+.25*cos(i*24))*(.36+f*.75)
    const x=sin(a)*.081,z=cos(a)*.104
    stitch([[x*.69,1.76,z*.62,.018],[x*1.045,1.702,z,.011],[x*1.085,1.667-l*.25,z-.013,.012],
      [x*1.09,1.65-l*.68,z-.019,.009],[x*1.095,1.643-l,z-.047,.001]],hair,.95+.35*sin(i*8),'head')
  }
  if(k===1){
    bead([0,1.715,-.105],[.058,.061,.048],hair,1.24,'head',14,8)
    stitch([[-.063,1.75,.042,.018],[-.077,1.706,.055,.013],[-.068,1.66,.069,.009],[-.053,1.602,.072,.0005]],hair,.94,'head')
  }
  if(k===3){
    loft([[1.697,.087,.11],[1.705,.091,.113],[1.721,.088,.112],[1.75,.088,.11],[1.795,.071,.089],[1.811,.031,.048],[1.816,.002,.003]],20,linen,'head')
  }
  finish('Hair'+k)
}
// Custodian key ring, welder apron, porter band, patient bib, full satchel
// strap, archivist's spectacles, surgical mask and diver harness.
function ring(x,y,z,r,w){
  stitch(Array.from({length:18},(_,i)=>[x+r*sin(i*PI*2/17),y+r*cos(i*PI*2/17),z,.004]),metal,1.69,w)
}
ring(-.123,1.02,.089,.043,'pelvis')
for(let i=-1;i<=1;i++) {
  const x=-.121+i*.023,y=.896+.014*i
  stitch([[x,y+.091,.094,.008],[x-.01,y,.112,.006],[x+.009,y,.112,.008]],metal,1.52,'pelvis')
  ring(x-.004,y+.087,.105,.013,'pelvis')
}
for(const d of [-1,1])stitch([[d*.071,1.482,.071,.006],[d*.081,1.408,.115,.008],[d*.044,1.27,.148,.01],[d*.032,1.227,.146,.006]],trim,.53,'ribcage')
bead([0,1.212,.141],[.047,.062,.007],linen,1,'ribcage',9,5)
bead([0,1.226,.15],[.026,.018,.002],trim,.63,'ribcage',9,5)
finish('Token0')
for(const k of [1,3]){
  grid(16,18,(j,a,u,v)=>{
    const b=(u-.5)*(v>.73?1.52:3.58)
    const y=.596+v*.767
    return [[(.204-.018*v)*sin(b),y+.008*sin(12*b)*fall(v,.34),(.15+.014*cos(8*v))*cos(b)+.011+.006*cos(7*b)],k===1?leather:linen,1+.12*cos(9*b),trunk(y)]
  },false)
  for(const d of [-1,1])stitch([[d*.082,1.481,-.064,.014],[d*.088,1.48,.06,.014],[d*.083,1.412,.124,.015],[d*.088,1.31,.154,.014]],k===1?leather:linen,1,'ribcage')
  finish('Token'+k)
}
loft([[1.191,.062,.075,-.217,-.014],[1.20,.062,.074,-.217,-.014],[1.27,.064,.079,-.204,-.012]],15,linen,'upperR')
for(const i of [0,1])bead([-.223,1.229,.063],[.008+i*.019,.026-i*.018,.006],trim,.37,'upperR')
finish('Token2')
stitch([[-.11,1.479,-.074,.023],[-.126,1.47,.077,.022],[-.111,1.374,.136,.021],[-.061,1.26,.152,.023],[.079,1.11,.115,.022],[.176,1.045,.051,.023],[.19,.993,-.06,.02],[.13,1.092,-.123,.023],[-.098,1.382,-.109,.021]],leather,1,j=>trunk([1.47,1.47,1.37,1.26,1.11,1.045,.993,1.09,1.38][j]))
bead([.183,.906,-.089],[.075,.127,.106],leather,1.2,'pelvis')
bead([.22,.932,.005],[.015,.026,.008],metal,1.61,'pelvis')
finish('Token4')
for(const d of [-1,1]){
  ring(d*.035,1.675,.107,.026,'head')
  stitch([[d*.056,1.68,.105,.002],[d*.078,1.678,.073,.003],[d*.079,1.665,.001,.002]],metal,1.3,'head')
}
stitch([[-.012,1.679,.109,.002],[0,1.683,.116,.003],[.012,1.679,.109,.002]],metal,1.33,'head')
finish('Token5')
loft([[1.549,.031,.042,0,.03],[1.565,.057,.076,0,.03],[1.598,.072,.087,0,.031],[1.637,.072,.101,0,.026],[1.643,.069,.102,0,.026]],16,linen,'head')
finish('Token6')
for(const d of [-1,1]){
  stitch([[d*.141,.954,.06,.026],[d*.104,1.243,.115,.035],[d*.101,1.411,.093,.028],[d*.113,1.48,.01,.031],[d*.124,1.411,-.107,.023],[d*.112,.976,-.101,.022]],leather,1.3,j=>trunk(j===0||j===5?.96:1.393))
  bead([d*.097,1.281,-.149],[.086,.288,.091],metal,.76,'ribcage',12)
}
finish('Token7')
// A receding beard follows the chin rather than enlarging the whole jaw.
grid(7,25,(j,a,u,t)=>{
  const b=(u-.5)*3.17
  const y=1.551+t*.046+.062*Math.pow(abs(sin(b)),3)
  const rx=.039+.035*sin(t*1.6)+.02*abs(sin(b))*(1-t)
  const x=sin(b)*rx
  const dist=.084+.006*t+.007*cos(18*b)
  const z=.023+cos(b)*dist-.016*(1-t)
  return [[x,y+.002*sin(b*23),z],hair,.79+.33*sin(b*29),'head']
},false)
finish('Token8')
const buf=await new GLTFExporter().parseAsync(root,{binary:true,trs:true,onlyVisible:false})
const uri=new URL('../public/art/cast.glb',import.meta.url)
writeFileSync(uri,new Uint8Array(buf))
console.log(uri.pathname,buf.byteLength)
