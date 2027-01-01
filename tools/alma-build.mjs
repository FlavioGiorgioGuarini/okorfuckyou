// Editable, procedural sculpture. Measurements below are millimetres, origin
// on the intertragic line. The exported scene stores SI units.
import * as T from 'three'
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js'
import {writeFile,mkdir} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
const {sqrt,abs,min,max,sin,cos,exp,PI,pow,sign,atan2}=Math
const TAU=2*PI,V=T.Vector3, sq=x=>x*x, bell=x=>exp(-x*x)
const clamp=x=>max(0,min(1,x)),lerp=(a,b,t)=>a+(b-a)*t
const ease=x=>sq(clamp(x))*(3-2*clamp(x)),rise=(a,b,x)=>ease((x-a)/(b-a))
let seed=910422
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const directory='public/art/alma'
await mkdir(directory,{recursive:true})
const scene=new T.Scene()
const head=new T.Bone(),jaw=new T.Bone(),locks=new T.Bone()
head.name='Alma_head';jaw.name='Alma_jaw';locks.name='Alma_locks'
jaw.position.set(0,-.015,.007)
locks.position.set(0,.026,-.026)
head.add(jaw,locks);scene.add(head)
const skeleton=new T.Skeleton([head,jaw,locks])
scene.updateMatrixWorld(true)
skeleton.calculateInverses()
const morphed=[]
class Sculpture {
  xyz=[]; uv=[]; color=[]; index=[];weights=[];joints=[]
  constructor(name){this.name=name}
  grid(nx,ny,fn,rev=false){
    const base=this.xyz.length/3
    for(let i=0;i<=ny;i++)for(let j=0;j<=nx;j++){
      const u=j/nx,v=i/ny
      const {x,y,z,albedo=.35,tex=[u,v],jaw=0,lock=0}=fn(u,v,j,i)
      if(!Number.isFinite(x+y+z+albedo+jaw+lock))throw Error(this.name+' '+i+' '+j)
      this.xyz.push(.001*x,.001*y,.001*z)
      this.color.push(albedo,albedo,albedo)
      this.uv.push(...tex)
      this.weights.push(1-jaw-lock,jaw,lock,0)
      this.joints.push(0,1,2,0)
      if(i&&j){
        const d=base+i*(nx+1)+j,c=d-1,b=d-nx-1,a=b-1
        if(rev)this.index.push(a,c,b,b,c,d)
        else this.index.push(a,b,c,c,b,d)
      }
    }
  }
  geometry(){
    const g=new T.BufferGeometry()
    const attr=(name,array,n)=>g.setAttribute(name,new T.Float32BufferAttribute(array,n))
    attr('position',this.xyz,3)
    g.setIndex(this.index)
    g.computeVertexNormals()
    const normal=g.attributes.normal
    const colors=new Uint8Array(normal.count*4)
    for(let i=0;i<normal.count;i++){
      const n=new V().fromBufferAttribute(normal,i)
      if(n.lengthSq()<1e-8){
        if(i>0)n.fromBufferAttribute(normal,i-1);else n.set(0,0,1)
      }
      n.normalize()
      normal.setXYZ(i,n.x,n.y,n.z)
      const l=Math.round(255*clamp(this.color[3*i]))
      colors.set([l,l,l,255],4*i)
    }
    const pack=a=>new T.Uint16BufferAttribute(a.map(x=>Math.round(clamp(x)*65535)),2,true)
    g.setAttribute('color',new T.Uint8BufferAttribute(colors,4,true))
    g.setAttribute('uv',pack(this.uv))
    g.setAttribute('skinWeight',new T.Uint16BufferAttribute(this.weights.map(w=>Math.round(65535*w)),4,true))
    g.setAttribute('skinIndex',new T.Uint8BufferAttribute(this.joints,4))
    return g
  }
  mesh(roughness,variations={}){
    const g=this.geometry()
    for(const [name,builder] of Object.entries(variations)){
      const alt=builder.geometry()
      for(const field of ['position','normal']){
        const a=alt.attributes[field],original=g.attributes[field]
        if(a.count!==original.count)throw Error('Topology '+name)
        a.name=name
        ;(g.morphAttributes[field]??=[]).push(a)
      }
    }
    const mat=new T.MeshStandardMaterial({roughness,vertexColors:true,side:T.DoubleSide})
    mat.name=this.name
    const mesh=new T.SkinnedMesh(g,mat)
    mesh.bind(skeleton)
    mesh.name=this.name
    scene.add(mesh)
    if(mesh.morphTargetInfluences)morphed.push(mesh.name)
    return mesh
  }
}
// Interpolated axial sections: y, half width, anterior and posterior depth.
// Rounded mandibular angle at the sides, frontal eminence below the hairline.
const sections=[
  [-96,.3,58,57],[-94,13,70,21],[-89,23,77,2],[-82,34,81,-11],
  [-73,43,80,-29],[-59,56.4,82,-49],[-46,61.2,82.6,-63],[-32,64.7,83,-73],
  [-15,67.7,84,-81],[0,67,84,-85],[16,68.6,84.8,-89],[32,69.5,85,-91],
  [48,70.2,81,-89],[65,67,72,-81],[80,57,58,-67],[94,39,39,-49],
  [102,18,16,-24],[104,.1,-5,-6]]
function profile(y,k){
  let j=0
  while(j<sections.length-2&&sections[j+1][0]<y)j++
  const a=sections[max(0,j-1)],b=sections[j],c=sections[j+1],d=sections[min(j+2,sections.length-1)]
  const h=c[0]-b[0],t=clamp((y-b[0])/h)
  const l=(c[k]-a[k])/(c[0]-a[0]),r=(d[k]-b[k])/(d[0]-b[0])
  return lerp(b[k],c[k],ease(t))+h*t*(1-t)*((1-t)*l-t*r)
}
const n=68,phi=i=>i*PI/(2*n),angleX=i=>67*sin(phi(i))
const ix=10,ox=32,cx=(angleX(ix)+angleX(ox))*.5,rx=(angleX(ox)-angleX(ix))*.5
const cz=64.7,rad=15.82
const aperture=17
function relief(x,y,d,brow){
  const spot=(u,v,a,b)=>bell((x-u)/a)*bell((y-v)/b)
  const ala=x-11.7-.115*(y+34)
  const cheek= x-18+.37*(y+36)
  const arch=14.2+3.1*bell((x-36)/11)-2*bell((x-51)/8)+brow*(.87+.28*d)*bell((x-23)/13)*5
  return 3.13*spot(0,12,10,14)+3.6*spot(29,arch,21,6)
    -7.9*spot(cx,1,19,10.5)-3.2*spot(49,4,11,14)
    +5.29*spot(40,-18,19.5,16)+3.1*spot(17,-23,10,12)
    -.84*spot(27,-9+.23*(x-26),13,2.1)-1.42*spot(47,-43,14,18)
    +10.67*spot(.47*d,-14,8.7,22)+15.32*spot(1.38*d,-30.5+.69*d,10.6,8.9)
    +8.46*spot(11.9+.67*d,-34+.71*d,5.1,5.2)-3.4*spot(16,-34,1.7,6)
    +2.11*spot(0,-37,3.8,4.4)-3.45*spot(8.7+.51*d,-37-.23*ala+.61*d,4.45,1.95)
    -1.65*spot(6,-40,10,1.6)+1.*spot(4.4,-45,2.3,6)-.84*spot(0,-45,2.4,6)
    -1.17*bell(cheek/3.3)*bell((y+45)/11)
    +3.9*spot(0,-54,22,10)-2.3*spot(0,-69,15,3.6)+4.2*spot(0,-81,20,7)
    +d*(1.34*spot(34,-18,14,12)-.53*spot(16,-43,18,13)+.58*spot(42,-67,17,18))
    +2.8*spot(48,-59,13,9)-1.09*spot(35,-67,14,11)
    -.64*spot(29,-9+.12*(x-26),14,1.86)+.77*spot(29,-11,11,2.7)
}
const steps=[[-96,-76,8],[-76,-65,8],[-65,-56,12],[-56,-45,13],[-45,-30,18],[-30,-14,11],[-14,0,15],[0,15,16],[15,34,11],[34,71,13],[71,104,11]]
const rows=steps.flatMap(([a,b,count])=>Array.from({length:count},(_,i)=>a+(b-a)*i/count))
rows.push(104)
for(const v of [-56,0])rows.splice(rows.indexOf(v),0,v)
const eyeRow=rows.indexOf(0),lipRow=rows.indexOf(-56)
function headPoint(j,i,pose={}){
  const y0=rows[i],rear=abs(j)>n,d=j<0?-1:1
  const angle=rear?PI/2+(abs(j)-n)*PI/68:phi(abs(j))
  const f=profile(y0,2),b=profile(y0,3),mid=lerp(b,f,.603)
  let x=profile(y0,1)*sin(angle),y=y0,z=mid+(.5-.103*cos(angle))*(f-b)*cos(angle)
  x-=2.38*bell((y0+49)/13.6)*rise(7,60,x)
  let albedo=(.377+.009*sin(y*.27+x*.06))*(1-.33*rise(47,66,x))
  let weight=rise(-30,-80,y)*rise(-62,0,z)
  const tex=[(j+n+34)/(2*n+68),(y+96)/200]
  if(!rear&&y>-95&&y<102){
    const front=ease(cos(angle)*3)
    const brow=pose.fear??0,soft=pose.relief??0,blink=pose[d<0?'blinkL':'blinkR']??0
    const arch=14.2+3.1*bell((x-36)/11)-2*bell((x-51)/8)+brow*(.87+.28*d)*bell((x-23)/13)*5
    let extra=0
    if(abs(j)>=ix&&abs(j)<=ox&&y0>-30&&y0<30){
      const u=(angleX(abs(j))-cx)/rx
      const w=pow(max(0,1-u*u),.69)
      const upper=i>eyeRow
      const yL=.65*u+.18*d-.42
      const height=upper?4.25+brow*1.41*(1+d*.06)-soft*.59-.71*u:-3.73-brow*.52+soft*.57-.34*u
      const edge=yL+w*lerp(height,-1.62+(upper?.036:-.036),blink)
      y+=edge*sq(1-abs(y0)/30)
      const q=abs(y-edge),d2=sq(x-cx)+sq(y-.44*d)
      const ball=cz+sqrt(max(.01,rad*rad-d2))
      const mount=.98+.32*bell((q-1.6)/1.8)
      const bed=z+relief(x,y,d,brow)
      const contact=rise(9.4,2.7,q)*rise(rad+1,rad-.55,sqrt(d2))
      const fitted=max(bed,ball+mount)
      extra=lerp(bed,lerp(fitted,ball+mount,rise(5.2,1.4,q)),contact)-bed
      extra+=w*(upper?-1.68*bell((q-4.1)/1.14)+1.39*bell((q-6.1)/2.16):.54*bell((q-2)/2.1))
      albedo*=1-w*((upper?.87:.5)*bell(q/1.49)+(upper?.32:.13)*bell((q-4.5)/1.53))
    }
    if(y0>-85&&y0< -36){
      const u=sin(phi(abs(j)))/sin(phi(aperture)),inside=u<=1
      const w=pow(max(0,1-u*u),.61)
      const upper=i>lipRow
      const spread=pose.word??0
      const lip=upper?.035+.73*bell((u-.35)/.31):.08
      const corner=(-1.5*brow+2.55*soft+.53*d)*pow(min(1,u),2)*bell(u/1.38)
      const dy=y0+56
      y+=((upper?1.47*brow:0)+lip+(.025+spread*.86)*(upper?1:-1))*w*sq(1-abs(dy)/(upper?20:29))+corner*bell(dy/8)
      x-=(brow*2.26+spread*3.1-soft*1.9)*min(1,u)*bell(dy/12)*rise(2.16,1,u)
      if(inside){
        const q=abs(dy)
        const thick=(upper?5.8+1.44*bell((u-.32)/.19):8.8)*pow(w,.81)
        const edge=rise(thick+1,thick-.55,q)
        extra+=w*((upper?3.72:4.62)*bell((q-thick*.43)/(thick*.63+.04))-3.55*bell(q/1.08)+spread*2.3*edge)
        albedo*=1-edge*clamp(.42+.51*bell(q/.92)+.12*Number(upper))
        weight=lerp(weight,upper?0:1,clamp(w*1.56)*bell(dy/19))
      }
    }
    const orbit=bell((x-cx)/20)*bell(y/12.3)
    const nostril=bell((x-8.8)/4.3)*bell((y+37+.21*(x-10))/2.1)
    const browLine=bell((y-arch-1)/2.03)*bell((x-30)/17)
    albedo*=clamp(1-front*(.69*orbit+.62*browLine+.92*nostril+.27*bell((y+39)/4)*bell(x/16)
      +.22*bell((x-15)/3)*bell((y+34)/6)+.27*bell((x-24)/4)*bell((y+55)/4)
      +.21*bell((x-22+.26*(y+44))/5)*bell((y+44)/11)+.16*bell((y+68)/5)*bell(x/19)))
    // Vascular shadows follow the socket, not the theatre lighting.
    albedo*=1-.34*bell((x-29)/13)*bell((y+8-.13*(x-31))/4)
    albedo*=1-.22*bell((x-14)/9)*bell((y+4)/9)
    albedo*=1-.56*rise(38,69,y)
    albedo*=1-.42*rise(43,64,x)
    albedo*=1-.29*rise(-61,-86,y)
    albedo*=1-.12*bell((x-19)/9)*bell((y+34.4)/6)
    z+=front*(relief(x,y,d,brow)+extra)
    const orbital=sq(x-cx)+sq(y-.44*d)
    // Keep lid transitions outside the articulated globe. The extra 0.6mm
    // also covers the chord traversed by blink/terror shape interpolation.
    if(orbital<sq(rad+1)){
      const shell=cz+sqrt(max(0,sq(rad+.71)-orbital))
      const q=z-shell
      z=shell+.5*(q+sqrt(q*q+.74))
    }
    z+=front*soft*1.5*bell((x-31)/12)*bell((y+15)/14)
  }
  return {x:x*d,y,z,albedo:max(.009,albedo),tex,jaw:weight}
}
function derma(pose){
  const s=new Sculpture('Alma_skin')
  s.grid(2*n+68,rows.length-1,(_,__,j,i)=>headPoint(j-n-34,i,pose))
  // Retain every vertex of the lids and lip seams. Remove ONLY the
  // triangles spanning the apertures, so rotated views see the palate.
  const indices=s.index,stride=2*n+69
  s.index=[]
  for(let k=0;k<indices.length;k+=6){
    const j=indices[k]%stride-n-34,y=Math.floor(indices[k]/stride)
    if(y===lipRow&&j>=-aperture&&j<aperture)continue
    if(y===eyeRow&&((j>=ix&&j<ox)||(j>=-ox&&j< -ix)))continue
    s.index.push(...indices.slice(k,k+6))
  }
  return s
}
const poses={Terror:{fear:1},Blink_L:{blinkL:1},Blink_R:{blinkR:1},Recognise:{relief:1},Speak:{word:1}}
const morph=fn=>Object.fromEntries(Object.entries(poses).map(([k,p])=>[k,fn(p)]))
const skin=derma({}).mesh(.58,morph(derma))
// Each drop rides a strip of UV addresses on the morphed skin, including
// the moving jaw. The glTF carries the addresses under mesh extras.
skin.userData.channel=rows.flatMap((y,i)=>{
  if(y> -3||y< -73)return []
  const col=n+34+14+3*rise(-5,-33,y)+3*rise(-39,-69,y)+.35*sin(y*.26)
  return [[Math.floor(col)+i*(n*2+69),col%1]]
}).reverse()

// Guided elliptical sweeps with parallel transport, then twist around
// the tangent. The same primitive models individual brow hairs and locks.
function sweep(s,path,width,depth,shade,steps,edges,params={}){
  const curve=new T.CatmullRomCurve3(path.map(q=>new V(...q)))
  let across=new V(1,0,0),side,normal,p
  s.grid(edges,steps,(u,t,j)=>{
    if(!j){
      p=curve.getPoint(t)
      const tan=curve.getTangent(t)
      across.addScaledVector(tan,-tan.dot(across))
      if(across.length()<.001)across.set(0,1,0)
      across.normalize()
      side=across.clone().applyAxisAngle(tan,(params.twist??0)*t)
      normal=tan.clone().cross(side)
    }
    const a=TAU*u
    const v=p.clone().addScaledVector(side,width(t)*cos(a)).addScaledVector(normal,depth(t)*sin(a))
    return {...v,albedo:shade(t,u),tex:[u,t],jaw:params.jaw??0,lock:(params.lock??0)*rise(.19,1,t)}
  })
}
function oval(s,x,y,z,rx,ry,rz,luma,weight=0,nu=20,nv=12){
  s.grid(nu,nv,(u,v)=>{
    const a=TAU*u,b=PI*(v-.5)
    return {x:x+rx*sin(a)*cos(b),y:y+ry*sin(b),z:z+rz*cos(a)*cos(b),albedo:luma,jaw:weight}
  })
}
function rim(pose){
  const s=new Sculpture('Alma_lashes')
  for(const d of [-1,1]){
    for(const upper of [false,true]){
      const row=eyeRow+Number(upper),path=[]
      for(let j=ix;j<=ox;j++){
        const {x,y,z}=headPoint(j*d,row,pose)
        path.push([x,y,z+.04])
      }
      const taper=t=>sqrt(max(.001,sin(PI*t)))
      sweep(s,path,t=>taper(t)*(upper?.53:.23),t=>taper(t)*.49,()=>upper?.019:.29,34,6)
      const blink=pose[d<0?'blinkL':'blinkR']??0
      for(let k=1;k<path.length-1;k++){
        if(!upper&&k%2)continue
        const [x,y,z]=path[k],r=k/path.length
        const l=(upper?3.5:2.2)*taper(r)*(.78+.36*sin(k*1.72))
        const j=(upper?.93-1.6*blink:-.55)
        sweep(s,[[x,y,z],[x+.37*d*l,y+.12*l*j,z+l*.47],[x+d*.94*l,y+.9*l*j,z+l]],
          t=>.18*(1-t),t=>.12*(1-t),()=>upper?.01:.052,3,4)
      }
    }
    for(let i=0;i<87;i++){
      const u=i/86,x=13.7+u*36
      const arch=15.3+3.1*bell((x-36)/11)-2*bell((x-51)/8)+(pose.fear??0)*(.87+.28*d)*bell((x-23)/13)*5
      const y=arch+1.54*sin(3.41*i)*(.97-.61*u)
      const line=[]
      for(let k=0;k<3;k++){
        const a=x+k*(.57+u*2.15),b=y+(k-1)*(.13+1.64*cos(u*3.1))
        const f=profile(b,2),z=(f-profile(b,3))*.397
        line.push([a*d,b,f-z+z*sqrt(max(0,1-sq(a/profile(b,1))))+relief(a,b,d,pose.fear??0)+.23])
      }
      sweep(s,line,t=>.211*(1-.83*t),t=>.16*(1-.83*t),()=>.027+.025*sq(sin(i)),2,4)
    }
  }
  return s
}
rim({}).mesh(.41,morph(rim))
const eyes=new T.SphereGeometry(rad*.001,48,32)
for(let i=0;i<eyes.attributes.uv.count;i++)eyes.attributes.uv.setX(i,clamp(eyes.attributes.uv.getX(i)))
for(const d of [-1,1]){
  const globe=new T.Mesh(eyes,new T.MeshStandardMaterial({roughness:.19}))
  globe.position.set(cx*.001*d,.00044*d,cz*.001)
  globe.name=d<0?'Alma_eye_L':'Alma_eye_R'
  scene.add(globe)
}
const mouth=new Sculpture('Alma_mouth'),teeth=new Sculpture('Alma_enamel')
for(let i=0;i<2;i++){
  const lower=!!i
  for(const d of [-1,1])for(let j=0;j<4;j++){
    const x=(j+.5)*7.42*d,y=(lower?-63.4:-53.9)+(j>1?.63:0)
    const z=76.3-.019*sq(x)
    const w=3.85-.15*j,h=(lower?4.6:5.7)-j*.34
    teeth.grid(16,12,(u,v)=>{
      const a=TAU*u,b=PI*(v-.5),curv=q=>sign(q)*pow(abs(q),.58)
      const dx=w*curv(sin(a))*curv(cos(b))
      return {x:x+dx,y:y+h*curv(sin(b))+.37*dx*sin(j),
        z:z+3.35*curv(cos(a))*curv(cos(b))-.035*x*dx,
        albedo:(lower?.136:.305)*(.64+.36*pow(max(0,cos(b)),.33))*(1-.16*j),jaw:i}
    })
  }
  oval(mouth,0,lower?-68:-46,56,29,9,21,.056,i)
}
oval(mouth,0,-59,45,33,27,20,.003,.55)
oval(mouth,.1,-65,63,18,4.4,11,.043,.94)
for(const d of [-1,1]){
  oval(mouth,d*8.6,-37.25,85,3.8,1.52,2.1,.008)
  // Helix, antihelix, tragus, concha and ear lobe.
  oval(mouth,68*d,-8,2,8.1,26,13,.166)
  oval(mouth,73.43*d,-8,6,4.21,17,9,.087)
  const helix=[[68,-29,5],[74,-25,2],[77,-12,-6],[78,6,-6],[76,15,2],[73,14,11],[71,8,15],[69,4,14]]
  for(const [k,path] of [helix,[[76,-19,8],[77,-8,2],[76,2,3],[76,7,9]]].entries()){
    sweep(mouth,path.map(([x,y,z])=>[x*d,y,z]),t=>2.79-.5*k,t=>3.04-1.09*k,()=>.23,22,9)
  }
  oval(mouth,74*d,-11,11,3.8,5.4,3.1,.24)
  oval(mouth,71*d,-27,4,4.61,8,6.41,.2)
}
mouth.mesh(.35)
teeth.mesh(.3)

// A fitted cap follows the occiput and leaves a curved, off-centre hairline.
// Dense locks near the part, much finer flyaways at the temples and free ends.
const hair=new Sculpture('Alma_hair')
hair.grid(96,24,(u,v)=>{
  const a=TAU*u,h=rise(-.42,.97,cos(a)),root=-65+125*h-.092*sq(6*sin(3*a))+.07*sq(7*sin(6*a))
  const y=lerp(root,107,v),k=rise(107,99,y)
  const f=profile(y-3,2),b=profile(y-3,3),mid=lerp(b,f,.603)
  return {x:sin(a)*(profile(y-3,1)+6*k),y,z:mid+cos(a)*(cos(a)>0?f-mid+8*k:mid-b+8*k),albedo:.022}
})
for(const d of [-1,1]){
  for(let i=0;i<118;i++){
    const u=i/117,a=u*2.58+.04,part=-15+3*sin(i)
    const z0=lerp(75,-88,u),y0=109-.0056*sq(z0)
    const w=.32+random()**1.8*3.86,base=.008+random()**3*.029
    const x1=d*(67+random()*12),x2=x1+random()*9*d
    const z=83-163*u
    const l=124+random()*73
    const swept=d>0?.94:0
    const front=smoothFront(z)
    function smoothFront(x){return rise(-43,64,x)}
    const tuck=swept*front
    const curve=[
      [part,y0,z0],[d*21,y0+1.52*sin(2*a),z0+5],
      [x1*.735,89-abs(z)*.25+3*sin(2.6*a),z*.98],
      [x1*.91,50+9*random(),z*.87-17*tuck],
      [x1*1.004,19+7*random(),z*.75-55*tuck],
      [x1,-8-random()*18,z*.68-79*tuck],
      [x2,-65-random()*13,z*.84+10*sin(7*a)-64*tuck],
      [x2+d*4*sin(i),-l*.79,z+10*sin(i*1.1)-37*tuck],
      [x2+d*(random()-.5)*14,-l,z+7*cos(i*.64)+9-33*tuck]]
    const shape=t=>(.39+rise(0,.27,t)*.61)*pow(max(.0001,1-pow(t,4)),1.12)
    sweep(hair,curve,t=>w*shape(t),t=>w*.56*shape(t),(t,r)=>base*(.55+.45*sin(TAU*r)**2),21,4,{lock:1,twist:random()*3})
  }
  for(let i=0;i<31;i++){
    const w=random()**3*1.29+.10,dx=(random()-.5)*17,front=i<11
    const path=front?
      [[-12+dx,75,73],[d*(19+dx),68,81],[d*(38+dx),44,81],[d*(51+dx),16,76],[d*(54+dx),-16,73],[d*(49+dx),-49-random()*41,76]]:
      [[d*40,76,58],[d*(56+dx),52,68],[d*(57+dx),19,63],[d*(60+dx),-24,67],[d*(59+dx),-59,53],[d*(55+dx),-75-random()*81,49]]
    sweep(hair,path,t=>w*(1-t*t),t=>.75*w*(1-t*t),()=>.029,16,4,{lock:.64,twist:1.75})
  }
}
// The heavy, wet underlayer continues beneath the occiput and over the neck.
hair.grid(72,20,(u,t)=>{
  const a=(u-.5)*(u>.5?2.54:4.41),fold=sin(21*a+3.1*t)
  const w=76+3*fold+5*cos(a*8-t*3)-14*sq(1-t)
  const y=lerp(56,-163+14*sin(16*a),t)
  return {x:w*sin(a),y,z:-88*cos(a)+17*t+5*fold,
    albedo:.014+.006*fold,lock:rise(.34,1,t)*.73}
})
// Wisps crossing the irregular widow's peak. A longer lock frames her
// right cheek. The left ear remains exposed beneath the swept parting.
for(let i=0;i<115;i++){
  const t=i/114,d=i%3===0?1:-1,h=random()*9
  const path=[
    [-14+5*random(),89+h,49],[-12+4*random(),79+h,72],
    [d*14,71+h-15*t,82+3*t],[d*34,63+h-29*t,76+3*t],
    [d*(53-2*t),46-28*t,66+t*9],[d*(64-7*t),24-32*t,49+t*14],
    [d*(66-3*t),8-46*t,29+t*23]]
  const r=.15+.68*random()**3
  const tone=.014+.025*random()
  sweep(hair,path,v=>r*(1-v**4),v=>r*.77*(1-v**4),()=>tone,17,3,{lock:.27})
}
for(const d of [-1,1])for(let i=0;i<45;i++){
  const phi=(i/44-.5)*2.65
  const z=91*sin(phi)-4
  const xs=73*cos(phi),ys=58*cos(phi)
  const path=[]
  for(let j=0;j<=7;j++){
    const f=j/7
    path.push([-13*(1-f)+d*xs*sin(f*PI*.54),53+ys*cos(f*PI*.54)+2*random(),z+sin(7*f)*1.3])
  }
  path.push([d*71,27,z*.73-11])
  const width=1.1+2.44*random(),shade=.015+.027*random()
  sweep(hair,path,t=>width*(1-t*t),t=>.74*width*(1-t*t),()=>shade,14,4)
}
// The crown hugs the measured transverse sections rather than radiating
// from a single parting. A second family arcs behind the ear to the nape.
for(const d of [-1,1])for(let i=0;i<68;i++){
  const phase=i/67,phi=.31+phase*2.35
  const path=[]
  for(let j=0;j<=10;j++){
    const u=j/10,y=106-u**1.62*(76+25*phase)
    const a=phi+.371*u+.036*sin(5*u+.61*i)
    const extent=profile(y-3,1)+7.1*rise(107,99,y)
    const f=profile(y-3,2),b=profile(y-3,3),mid=lerp(b,f,.603)
    const z=mid+(cos(a)>0?f-mid+9:mid-b+9)*cos(a)
    path.push([d*extent*sin(a),y,z])
  }
  const last=path.at(-1)
  path.push([last[0]*1.01,5,last[2]-16],[last[0],-21,last[2]-22])
  const width=1.84+2.3*random(),shade=.008+.019*random()
  sweep(hair,path,t=>width*(1-t*t),t=>width*.45*(1-t*t),()=>shade,14,4)
}
hair.mesh(.82)
globalThis.FileReader=class{
  async readAsArrayBuffer(blob){
    this.result=await blob.arrayBuffer()
    this.onloadend()
  }
}
// Blender and GLTFLoader both accept core glTF sparse targets. Zero morph
// deltas are omitted exactly, with no external decoder or lossy vertex shift.
function sparseShapes(bytes){
  const n=bytes.readUInt32LE(12)
  const g=JSON.parse(bytes.subarray(20,20+n))
  const body=bytes.subarray(28+n)
  const views=g.bufferViews
  g.bufferViews=[]
  let cursor=0
  const parts=[]
  function append(chunk,meta={}){
    const b=Buffer.from(chunk)
    const padded=Buffer.alloc((b.length+3)&~3)
    b.copy(padded)
    const i=g.bufferViews.push({...meta,buffer:0,byteOffset:cursor,byteLength:b.length})-1
    parts.push(padded)
    cursor+=padded.length
    return i
  }
  const sparse=new Set()
  for(const mesh of g.meshes)for(const p of mesh.primitives){
    for(const target of p.targets??[])for(const field of Object.keys(target))sparse.add(target[field])
  }
  for(const [i,accessor] of g.accessors.entries()){
    const src=views[accessor.bufferView]
    const b=body.subarray(src.byteOffset,src.byteOffset+src.byteLength)
    if(sparse.has(i)&&accessor.type==='VEC3'&&accessor.count<65535){
      const ids=[],values=[]
      for(let j=0;j<accessor.count;j++){
        const offset=j*12
        if(!b.readFloatLE(offset)&&!b.readFloatLE(offset+4)&&!b.readFloatLE(offset+8))continue
        ids.push(j)
        values.push(b.subarray(offset,offset+12))
      }
      if(ids.length*14<src.byteLength){
        delete accessor.bufferView
        delete accessor.byteOffset
        if(ids.length){
          accessor.sparse={count:ids.length,
            indices:{bufferView:append(new Uint16Array(ids).buffer),componentType:5123},
            values:{bufferView:append(Buffer.concat(values))}}
        }
        continue
      }
    }
    accessor.bufferView=append(b,src)
  }
  g.buffers[0].byteLength=cursor
  const text=Buffer.from(JSON.stringify(g))
  const json=Buffer.alloc((text.length+3)&~3,0x20)
  text.copy(json)
  const header=Buffer.from(bytes.subarray(0,20))
  const binary=Buffer.from(bytes.subarray(20+n,28+n))
  binary.writeUInt32LE(cursor,0)
  header.writeUInt32LE(28+json.length+cursor,8)
  header.writeUInt32LE(json.length,12)
  return Buffer.concat([header,json,binary,...parts])
}
const bytes=sparseShapes(Buffer.from(await new GLTFExporter().parseAsync(scene,{binary:true,onlyVisible:false})))
await writeFile(directory+'/alma.glb',Buffer.from(bytes))
console.log('Alma',bytes.byteLength,'bytes',morphed,'cranial centre',cx,'rim radius',rx)

// Bake pore slope XY, subtle diffuse/roughness pigment in B, all linear.
// Generated after the geometry so the colour channels remain unambiguous in
// Blender as well. A single shared 2K map avoids a second colour transform.
const w=2048
const field=new Float32Array(w*w)
for(const [size,weight] of [[64,5.3],[15,3.8],[5,4.7],[2,5.3],[1,6.6]]){
  const k=Math.ceil(w/size)+1
  const grid=Float32Array.from({length:k*k},()=>random()-.5)
  for(let y=0;y<w;y++){
    const i=Math.floor(y/size),v=ease(y/size-i)
    for(let x=0;x<w;x++){
      const j=Math.floor(x/size),u=ease(x/size-j),m=i*k+j
      field[y*w+x]+=weight*lerp(lerp(grid[m],grid[m+1],u),lerp(grid[m+k],grid[m+k+1],u),v)
    }
  }
}
for(let j=0;j<62000;j++){
  const x=6+Math.floor(random()*(w-12)),y=6+Math.floor(random()*(w-12)),r=.43+1.4*random()
  for(let i=-3;i<=3;i++)for(let k=-3;k<=3;k++)field[(y+i)*w+x+k]-=17*bell(k/r)*bell(i/(r*1.35))
}
const bytes2=Buffer.alloc(w*w*3)
for(let i=0;i<w*w;i++){
  const tone=field[i]
  bytes2[i*3]=clamp(.5+(tone-field[(i+1)%(w*w)])*.018)*255
  bytes2[i*3+1]=clamp(.5+(tone-field[(i+w)%(w*w)])*.018)*255
  bytes2[i*3+2]=clamp(.64+tone*.014)*255
}
const ppm=Buffer.concat([Buffer.from('P6\n'+w+' '+w+'\n255\n'),bytes2])
const {mkdtemp,unlink,rmdir}=await import('node:fs/promises')
await mkdir('test-results/130/alma',{recursive:true})
const scratch=await mkdtemp('test-results/130/alma/alma-')
const source=scratch+'/alma.ppm'
await writeFile(source,ppm)
const encoded=spawnSync('cwebp',['-quiet','-q','83',source,'-o',directory+'/alma-derma.webp'])
await unlink(source)
await rmdir(scratch)
if(encoded.status)throw Error(encoded.stderr)
