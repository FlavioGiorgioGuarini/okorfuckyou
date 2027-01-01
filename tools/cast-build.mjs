/**
 * Ward · original parametric human, metres, Y up. Export to an editable glTF
 * with an articulated hierarchy, explicit inverse binds, cloth correctives and
 * hand poses. No browser, textures from third parties or external converters.
 * node tools/cast-build.mjs
 */
import {mkdirSync,writeFileSync} from 'node:fs'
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
// COLOR_0 also travels to non-game glTF viewers. No shader fallback
// can repair a non-finite value in an accessor on import.
const reflectance=[0,.63,.54,.24,.13,.043,.41,.83,.4,.77,.3,
  .42,.17,.035,.37,.76,.088,.47,.47,.081,.29,.12,.037,.58,.54,.11,.29]
function put(p,u,v,id,ao,w,delta){
  xyz.push(...p)
  const albedo=lim(reflectance[id]*ao)
  if(!Number.isFinite(albedo))throw Error('Colore non valido '+id)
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
  // At a pole the last UV duplicate may not belong to a non-zero face.
  // Borrow the normal at the nearest vertex of the same patch.
  for(let i=0;i<normal.count;i++){
    if(vec().fromBufferAttribute(normal,i).lengthSq()>.5)continue
    for(const k of [i-1,i+1,i-2,i+2])if(k>=0&&k<normal.count&&vec().fromBufferAttribute(normal,k).lengthSq()>.5){
      normal.setXYZ(i,normal.getX(k),normal.getY(k),normal.getZ(k))
      break
    }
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
// Double the number of vertical sections along the continuous mandible,
// nasal bridge and orbital shelves. Concentrate meridians towards the face.
const contour=skull.flatMap((p,j)=>{
  const q=skull[j+1]
  if(!q)return [p]
  const u=skull[max(0,j-1)],w=skull[min(j+2,skull.length-1)]
  return [p,p.map((x,k)=>.5625*(x+q[k])-.0625*(u[k]+w[k]))]
})
// Densify the lip crease while retaining the beard's angular sampling.
const sections=contour.flatMap((p,j)=>{
  if(p[0]<1.59||p[0]>=1.61)return [p]
  const q=contour[j+1]
  return [p,...[.25,.5,.75].map(t=>p.map((x,k)=>lerp(x,q[k],t)))]
})
grid(sections.length,60,(j,angle)=>{
  const a=angle===2*PI?0:angle-.34*sin(angle)
  const [y,rx,rz,z]=sections[j]
  const p=[1.023*rx*sin(a),y,z+rz*cos(a)]
  const f=max(0,cos(a)),ax=abs(p[0])
  const g=(xx,yy,sx,sy)=>fall(ax-xx,sx)*fall(y-yy,sy)*f
  const orbit=g(.031,1.672,.022,.017),ridge=g(.033,1.697,.036,.012)
  const nose=g(0,1.639,.011,.014),wing=g(.013,1.634,.007,.008)
  const crease=g(.018+.38*(1.63-y),1.615,.006,.026)
  p[0]*=1-.044*fall(y-1.583,.023)+.027*fall(y-1.642,.017)
  p[1]-=.0021*fall(y-1.566,.03)
  p[1]+=.0048*fall(y-1.579,.022)*sin(a)**2
  p[2]+=ridge*.007-orbit*.011+.009*g(.042,1.651,.019,.016)
    +.016*g(0,1.657,.012,.034)+.0108*nose+.012*wing-.003*crease+.006*g(.015,1.604,.026,.015)
    +.006*g(.009,1.569,.019,.012)-.004*g(0,1.586,.016,.005)
    -.004*g(.046,1.61,.017,.024)+.003*g(.003,1.627,.004,.007)
    +.002*g(.0045,1.615,.003,.009)-.0018*g(.018,1.631,.003,.008)
    -.0015*g(.001,1.568,.005,.006)
  return [p,skin,(.955+.045*cos(a))*(.87+.081*f-.47*orbit-.18*crease+.22*ridge-.21*g(0,1.624,.018,.006)),'head']
})
// Cast each small surface onto the *actual* front triangles, not a second
// ellipsoid. All relief and tissue depths below are in millimetres.
const shell=ix.length,skullEnd=xyz.length
function surface(x,y){
  let depth=-Infinity
  for(let k=0;k<shell;k+=3){
    const i=3*ix[k],j=3*ix[k+1],h=3*ix[k+2]
    if(y<min(xyz[i+1],xyz[j+1],xyz[h+1])||y>max(xyz[i+1],xyz[j+1],xyz[h+1]))continue
    const a=xyz[j]-xyz[i],b=xyz[j+1]-xyz[i+1],c=xyz[h]-xyz[i],d=xyz[h+1]-xyz[i+1]
    const det=a*d-b*c
    if(abs(det)<1e-12)continue
    const u=((x-xyz[i])*d-(y-xyz[i+1])*c)/det,v=(a*(y-xyz[i+1])-b*(x-xyz[i]))/det
    if(min(u,v,1-u-v)>=-1e-6)depth=max(depth,xyz[i+2]*(1-u-v)+xyz[j+2]*u+xyz[h+2]*v)
  }
  if(!Number.isFinite(depth))throw Error('Profilo fuori dal viso '+[x,y])
  return depth
}
function tissue(x,y,mm,id,ao){
  x*=.001;y*=.001
  return [[x,y,surface(x,y)+.001*mm],id,ao,'head']
}
const upperLid=17,lowerLid=18,eyebrow=19,vermilion=20,nostril=21,oral=22
const upperEnamel=23,lowerEnamel=24,mucosa=25,canthus=26
for(const d of [-1,1]){
  // An auricle with a curled helix, concha and lobe.
  grid(10,18,(j,a,u,t)=>{
    const y=1648-31*cos(a)*t,z=4+sin(a)*t*16-7*t*cos(a)
    const rim=fall(t-.83,.115),fold=fall(t-.48-.11*sin(a),.106)
    const x=75+5*rim+3*fold+4*t+2*sin(a)
    return [[d*x*.001,y*.001,z*.001],skin,.48+.4*rim+.2*fold,'head']
  })
  // A fixed convex window inside each orbit. At a given meridian the
  // dome, lacrimal rim and animated lid use one sagittal profile.
  const orbit=(u,v)=>{
    const s=max(0,sin(PI*u))**.76,x=14+33*u
    const slant=1671.6+1.6*u+.43*sin(2*PI*u)
    const y=slant+s*(v>0?5.5*v:3.98*v)
    const base=surface(d*x*.001,slant*.001)*1000
    const limbus=fall(x-30.5,6.85)
    const z=base+s*(4.88+.96*limbus-(1.26+.54*limbus)*v*v)
    return [x,y,z,s]
  }
  grid(11,28,(j,a,u,t)=>{
    const [x,y,z]=orbit(u,2*t-1)
    return [[d*x*.001,y*.001,z*.001],eye,.98,'head']
  },false)
  for(const sign of [-1,1]){
    grid(10,28,(j,a,u,t)=>{
      const [x,y,z,s]=orbit(u,sign),width=sign===1?10:8
      const h=y+sign*t*s*width
      const depth=[.21,.82,1.08,.67,.23,-.33,-.77,-.32,-.12,-.23][j]
      const blend=lim((t-.21)/.79)
      const outer=surface(d*x*.001,h*.001)*1000
      const q=lerp(z,outer,blend*blend*(3-2*blend))
      const ao=[.72,.87,.94,.97,.85,.61,.68,.96,.99,1][j]
      return [[d*x*.001,h*.001,(q+depth*s)*.001],sign>0?upperLid:lowerLid,ao,'head']
    },false)
  }
  // The medial canthus is anchored to the curving nasal wall.
  grid(5,9,(j,a,u,t)=>{
    const x=14.25+3.46*u,y=1671.9+u*.44+sin(PI*u)**.58*2.86*(t-.5)
    const depth=orbit((x-14)/33,0)[2]+.16+.38*sin(PI*t)*sin(PI*u)
    return [[d*x*.001,y*.001,depth*.001],canthus,.74,'head']
  },false)
  grid(6,23,(j,a,u,t)=>{
    const x=12+48*u,k=.25+.75*sin(PI*u)**.45
    const y=1688+6*sin(PI*(u-.071))-1.85*u+(.5-t)*k*(8.1-4*u)
    return tissue(d*x,y,.043+1.32*sin(PI*t)*k,eyebrow,.98-.16*t)
  },false)
  grid(5,12,(j,a,u,t)=>{
    const s=sin(PI*u),x=5+11*u
    return tissue(d*x,1629-.61*u+s*(1.16+4*(t-.5)),.13+.47*sin(PI*t)*s,nostril,.35+.51*t**3)
  },false)
}
// The central slit lies behind the vermilion. Keep its contours, the
// inner wet surface and the dental arches tied to a single contact line.
function lipsAt(u,t){
  const x=2*u-1,w=max(0,sin(PI*u))**.78
  const edge=1598+1.25*w+.69*fall(abs(x)-.27,.22)-.42*x
  return [x*25,edge+w*t,w]
}
grid(7,32,(j,a,u,t)=>{
  const [x,y,w]=lipsAt(u,2.2*t-1.1)
  return tissue(x,y,-12.1*w,oral,.49-.25*sin(PI*t)*w)
},false)
for(const sign of [-1,1]){
  // Roll the inside lip back to the vestibule instead of leaving a
  // paper-thin edge when the face turns past the camera.
  grid(5,32,(j,a,u,t)=>{
    const [x,y,w]=lipsAt(u,sign*(1.1+1.23*sin(t*PI)))
    return tissue(x,y,w*lerp(-12.1,1.16,t),mucosa,.28+.56*t)
  },false)
  grid(10,32,(j,a,u,t)=>{
    const height=sign===1?4.98+1.48*fall(abs(u-.5)-.14,.073):6.06
    const [x,y,w]=lipsAt(u,sign*(1.1+height*t))
    const roll=sign===1?2.36+1.09*fall(x,6):3.64-.6*fall(x,4.2)
    return tissue(x,y,w*(1.16*(1-t)+roll*sin(PI*t)**.86-.43*t*t),vermilion,
      (sign===1?.73:1.04)*(.82+.21*sin(PI*t)))
  },false)
}
// Enamel sections narrow toward the neck and roll over the incisal
// edge. Do not deform a tooth when the lower lip moves.
for(const sign of [-1,1])for(const d of [-1,1]){
  const teeth=sign>0?[[4.07,3.98,.02],[11.3,3.18,.54],[17.04,2.52,.88]]:
    [[3.09,2.96,-.12],[9.24,2.98,.15],[15.12,2.75,.41]]
  for(const [x,r,step] of teeth)grid(7,10,(j,a,u,t)=>{
    const roll=[.028,.77,.94,1,.96,.76,.023][j]
    const h=[0,.18,.76,2.67,4.62,5.55,5.94][j]
    const profile=k=>Math.sign(k)*abs(k)**.68
    const dx=r*roll*profile(sin(a))
    const px=x+dx
    const py=1599.34+sign*(.39+step+h+.074*d+.068*dx*d+(sign<0?.06:0))
    const pz=103.33-.019*px*px+roll*(1.12+1.05*t)*profile(cos(a))-.35*t+(sign>0?0:-.92)
    return [[d*px*.001,py*.001,pz*.001],sign>0?upperEnamel:lowerEnamel,.69-.48*t,'head']
  })
}
// Retain the old envelope for support projection above. Recess just the
// original front rows behind the joined lining. The neck and beard use
// exactly the same 61-column indexing as in the previous cast.
for(let i=0;i<skullEnd;i+=3){
  const x=abs(xyz[i])*1000,y=xyz[i+1]*1000
  if(xyz[i+2]<.06||x>31||abs(y-1599.4)>13.5)continue
  const [,rim,span]=lipsAt(lim((1+xyz[i]*40)/2),0)
  const depth=lim((24.8-x)/7)*lim((5.64*span+.4-abs(y-rim))/(2.83*span+.45))
  xyz[i+2]-=.016*depth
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
// Raised knit neckline with rolled edges, following the lower cervical
// vertebra. The facing turns inwards and hides the top of the tunic.
loft([[1.457,.093,.083,0,-.001,.64],[1.471,.086,.084,0,-.004,.69],
  [1.476,.081,.078,0,-.005,.94],[1.485,.073,.072,0,-.006,.9],
  [1.491,.072,.071,0,-.006,1.08],[1.494,.069,.069,0,-.006,.92],
  [1.491,.061,.061,0,-.006,.57],[1.478,.052,.054,0,-.006,.4]],
  34,trim,'ribcage',(p,a,j,oc)=>{
    const edge=sin(a*4+.17)+.36*cos(a*7)
    p[1]+=.0027*edge-.005*max(0,cos(a))
    return [p,trim,oc,bind('ribcage','cervical',lim(j/7)*.7)]
  })
// Sample the front of the garment on both sides of the folded placket.
// The snap fasteners share the exact centreline, pose and breath delta.
const snaps=[]
grid(torso.length,42,(j,angle,u)=>{
  const col=Math.round(u*42),k=col<=21?col:col-42
  const [height,rx,rz,,z0=0,ao=1]=torso[j]
  const a=abs(k)<=3?Math.sign(k)*[0,.038,.059,.084][abs(k)]:
    (k-Math.sign(k)*3)*PI/18
  const p=[rx*sin(a),height,z0+rz*cos(a)]
  const oc=ao*(.955+.045*cos(a))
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
  p[2]+=front*pleat+max(0,front)*(.0033*fall(x,.012)+.0016*fall(x-.004,.005)-.002*fall(x+.009,.003))
  const w=y>1.34?bind('ribcage','clavicle'+(x<0?'R':'L'),(abs(x)-.055)/.124):trunk(y)

  const breath={4:[.004*side*fall(y-1.32,.27),.006*fall(y-1.411,.144),front*.012*fall(y-1.285,.195)]}
  if(!col&&[4,7,9,11,12,14,17,19].includes(j))snaps.push([p,w,breath])
  const seam=front>0?.39*fall(x+.009,.0038)+.22*fall(x-.011,.002):0
  return [p,j===1?trim:shirt,oc*(1-seam+21*pleat-.37*under-.26*fall(y-1.19,.13)*(1-front)*.5),w,breath]
})
for(const [[,y,z],w,breath] of snaps){
  grid(5,10,(j,a)=>{
    const r=[.002,.0059,.006,.0044,.00001][j]
    const seat=[-.002,.0002,.0027,.0038,.0032][j]
    return [[sin(a)*r,y+cos(a)*r,z+seat],metal,j<2?.37:.86,w,breath]
  })
}
for(const d of [-1,1]){
  const n=d<0?'R':'L', upper='upper'+n,elbow='elbow'+n,wrist='wrist'+n
  const thigh='thigh'+n,knee='knee'+n,ankle='ankle'+n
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
  // A folded strap with two stitched selvages, curved over the clavicle.
  const path=[[1.457,-.093],[1.477,-.068],[1.487,-.028],[1.491,.022],
    [1.476,.081],[1.445,.114],[1.419,.128],[1.393,.136],[1.354,.144],[1.331,.14]]
  for(const d of [-1,1])grid(path.length,12,(j,a,u,v)=>{
    const [y,z]=path[j],w=sin(a)
    const [y0,z0]=path[max(0,j-1)],[y1,z1]=path[min(j+1,path.length-1)]
    const edge=cos(a)*(.0034+.0013*cos(6*w))/Math.hypot(y1-y0,z1-z0)
    return [[d*(.089+w*.019+.004*sin(v*5)),y+edge*(z1-z0),z-edge*(y1-y0)],
      k===1?leather:linen,.87+.27*abs(w)**5,'ribcage']
  })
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
// Pressed folds and a malleable bridge keep the nurse's mask clear of
// the moving mouth and the tip of the nose in three-quarter views.
grid(17,30,(j,a,u,t)=>{
  const theta=(u-.5)*3.58
  const rim=cos(theta),gather=fall(abs(theta)-1.44,.27)
  const fold=sin(t*6*PI+.17*sin(theta*4))
  const y=1.542+.109*t+.012*(1-t)*gather-.019*t*(1-rim)
  const z=.026+(.114+.013*t-.042*(1-t)**4+.0038*fold)*rim
  const width=.057+.018*t-.022*(1-t)**3+.004*fold
  return [[width*sin(theta),y,z],linen,.83+.14*fold+.12*(j===0||j===16),'head']
},false)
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
mkdirSync(new URL('../public/art/v9/',import.meta.url),{recursive:true})
const uri=new URL('../public/art/v9/cast.glb',import.meta.url)
writeFileSync(uri,new Uint8Array(buf))
console.log(uri.pathname,buf.byteLength)
