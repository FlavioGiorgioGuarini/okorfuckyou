// Editable, procedural sculpture. Measurements below are millimetres, origin
// on the intertragic line. The exported scene stores SI units.
import * as T from 'three'
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js'
import {writeFile,mkdir} from 'node:fs/promises'
const {sqrt,abs,min,max,sin,cos,exp,PI,pow,sign}=Math
const TAU=2*PI,V=T.Vector3, sq=x=>x*x, bell=x=>exp(-x*x)
const clamp=x=>max(0,min(1,x)),lerp=(a,b,t)=>a+(b-a)*t
const ease=x=>sq(clamp(x))*(3-2*clamp(x)),rise=(a,b,x)=>ease((x-a)/(b-a))
const directory='public/art/v7'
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
  [-73,43,80,-29],[-59,53.7,82,-49],[-46,59.8,82.6,-63],[-32,64.7,83,-73],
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
const ix=11,ox=31,cx=(angleX(ix)+angleX(ox))*.5,rx=(angleX(ox)-angleX(ix))*.5
const cz=63.05,rad=14.55
const aperture=17
function browArch(x,d,fear){
  const inner=bell((x-19)/12)
  return 13.6+3.55*bell((x-34)/13)-3.36*bell((x-53)/8)
    +d*(.66-.82*inner)+fear*(.95+.19*d)*inner*4.3
}
function relief(x,y,d,brow){
  const spot=(u,v,a,b)=>bell((x-u)/a)*bell((y-v)/b)
  const arch=browArch(x,d,brow)
  // Brow pads, corrugator, forehead compression and the temporal hollow.
  const pad=spot(29,arch,20,7)
  const browFold=bell((x-4.1-.12*(y-12))/1.61)*bell((y-14)/9)
  const frontalis=bell(x/33)*bell((y-28-.004*x*x-.35*d)/1.39)
  const socket=2.14*spot(0,12,10,14)+3.46*pad
    -(brow*.91+.18)*browFold-brow*.58*frontalis
    -9.32*spot(cx,1,18.3,10.5)-3.81*spot(49,4,11,14)-2.15*spot(58,12,10,16)
  // The fat pad rises above a hollow, leaving an oblique tear trough.
  const trough=-10.89+.016*sq(x-33)+.025*(x-26)+d*.48
  const fold=x-16.4+.49*(y+35)+.007*sq(y+36)-d*.71
  const malar=6.01*spot(43,-16.2,17.1,13.4)+2.45*spot(21,-22,13,12)
    -.99*spot(29,trough,15,1.73)+.77*spot(29,trough+2.35,12.6,2.1)
    -4.58*spot(43,-42,14,19)-1.12*spot(54,-32,8,11)
    -1.02*bell(fold/1.94)*bell((y+45)/12)+1.08*bell((fold-4)/4.2)*bell((y+44)/12)
  // Tip, two distinct alar cartilages, columella and recessed nostril beds.
  const nostril=-36.36-.4*d+.28*(x-8.42)
  const nose=10.92*spot(.46*d,-14,7.3,21)+15.84*spot(.62*d,-29.65+.43*d,8.52,8.36)
    +2.17*spot(4.44-.22*d,-30.5,3.8,4.7)
    +7.53*spot(11.57+.42*d,-32.35+.44*d,4.36,5.63)-1.78*spot(15.97,-33,1.93,6)
    +2.85*spot(.26*d,-36.64,3.41,4.1)-4.21*spot(8.65+.44*d,nostril,4.28,1.84)
    -1.68*spot(6,-39.73,10,1.95)+.91*spot(4.4,-45,2.21,6)-.71*spot(0,-45,2.49,6)
  const chin=3.64*spot(0,-53,22,10)-2.61*spot(0,-69,15,3.9)
    +4.32*spot(1.22*d,-80,18,8)-.57*spot(0,-81,3.8,5.2)
    +1.29*spot(49,-59,13,8)-1.3*spot(33,-67,15,12)
  return socket+malar+nose+chin+d*(.84*spot(34,-18,14,12)-.55*spot(16,-43,18,13)+.58*spot(42,-67,17,18))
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
    const arch=browArch(x,d,brow)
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
      const mount=1.02+.43*bell((q-1.56)/1.2)+.37*bell((u+.58)/.43)
      const bed=z+relief(x,y,d,brow)
      const contact=rise(9.4,2.7,q)*rise(rad+1,rad-.55,sqrt(d2))
      const fitted=max(bed,ball+mount)
      extra=lerp(bed,lerp(fitted,ball+mount,rise(5.2,1.4,q)),contact)-bed
      const crease=4.32-.55*u-.5*blink
      extra+=w*(upper?-1.35*bell((q-crease)/1.21)+1.22*bell((q-crease-2.2)/2.06)
        :.73*bell((q-2)/1.69)-.44*bell((q-3.85)/.91))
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
    const nostril=bell((x-8.65-.44*d)/4.45)*bell((y+36.36+.4*d-.28*(x-8.42))/1.9)
    const browLine=bell((y-arch-1)/2.03)*bell((x-30)/17)
    albedo*=clamp(1-front*(.61*orbit+.62*browLine+.92*nostril+.27*bell((y+39)/4)*bell(x/16)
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
      z=shell+.5*(q+sqrt(q*q+1.79))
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
      sweep(s,path,t=>taper(t)*(upper?.47:.19),t=>taper(t)*.36,()=>upper?.012:.067,34,6)
      // Roll each margin inward to meet the globe instead of drawing a flat line.
      s.grid(ox-ix,3,(u,v,k)=>{
        const [x,y,z]=path[k]
        const w=taper(u)
        const inside=cz+sqrt(max(0,sq(rad+.12)-sq(x-d*cx)-sq(y-.44*d)))
        return {x,y:y+(upper?-.18:.17)*w*sin(v*PI),z:lerp(z,inside,v),
          albedo:(upper?.024:.085)*(1-.81*v)}
      })
      if(!upper){
        const [x,y,z]=path[1]
        oval(s,x+.29*d,y+.12,z+.09,1.31,.55,.47,.088,0,10,6)
      }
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
      const u=i/86,x=12.9+u*35.2+.49*sin(2.42*i)
      const arch=browArch(x,d,pose.fear??0)+.71
      const y=arch+(1.51*sin(3.41*i)+.43*sin(.72*i))*(.97-.61*u)
      const line=[]
      for(let k=0;k<3;k++){
        const a=x+k*(.57+u*2.15),b=y+(k-1)*(.13+1.42*cos(u*3.1)+.33*sin(i*1.6))
        const f=profile(b,2),back=profile(b,3),c=sqrt(max(0,1-sq(a/profile(b,1))))
        const z=lerp(back,f,.603)+(.5-.103*c)*(f-back)*c
        line.push([a*d,b,z+relief(a,b,d,pose.fear??0)+.15+.16*sin(k*PI*.5)])
      }
      sweep(s,line,t=>.165*(1-.83*t),t=>.16*(1-.83*t),()=>.027+.025*sq(sin(i)),2,4)
    }
  }
  return s
}
rim({}).mesh(.65,morph(rim))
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
  const arch=lower?[0,5.35,11.02,17.33,23.79]:[0,8.24,14.73,21.13,27.23]
  const edgeY=lower?[-59.91,-60.17,-59.87,-59.44]:[-59.45,-58.81,-59.4,-58.77]
  for(const d of [-1,1])for(let j=0;j<4;j++){
    const x=(arch[j]+arch[j+1])*.5*d
    const z=(lower?72.84:77.02)-.0162*sq(x)
    const w=(arch[j+1]-arch[j])*.484,h=(lower?8.21:10.1)-j*.36
    const tip=edgeY[j]+d*.14*cos(j*2.7),dir=lower?-1:1
    const skew=.07*sin(3.43*j+d)
    // Sections run from the incisal edge into the gum. Central crowns
    // flatten towards the edge and narrow towards the neck.
    teeth.grid(18,14,(u,v)=>{
      const a=TAU*u,t=(1-cos(v*PI))*.5
      const curv=q=>sign(q)*pow(abs(q),.72)
      const shoulder=sqrt(max(0,1-sq(max(0,1-t/.094))))
      const end=sqrt(max(0,1-sq(max(0,(t-.79)/.21))))
      const side=curv(sin(a))*shoulder*end
      const dx=w*side*(.98-.19*t+.064*sin(PI*t))
      const dy=h*t+((j===2?1.57:.49)*sq(side)+dx*skew)*(1-t)
      const dz=(.73+1.97*sin(PI*t*.84))*curv(cos(a))*shoulder*end
      const shade=(lower?.113:.213)*(1-.14*j)*(.78+.18*sin(PI*t)-.56*t*t)
      return {x:x+dx+skew*t*3,y:tip+dir*dy,z:z+dz-.033*x*dx+.62*sin(t*PI)-.45*t,
        albedo:shade*(1+.05*cos(3*a+j)),jaw:i}
    })
    oval(mouth,x,tip+dir*(h+.97),z-1.6,w*1.29,3.8,4.23,.037,i,14,8)
  }
  oval(mouth,0,lower?-71:-46,56,28.2,8.4,19.5,.034,i)
}
oval(mouth,0,-59,45,33,27,20,.003,.55)
// The mouth needs a closed inner surface, even seen past the corner of
// the lips. Duplicate the precise lip seam with the same skin weights, then
// sweep it back into a vaulted palate. The paired corners converge exactly.
function lining(pose){
  const lining=new Sculpture('Alma_palate')
  for(const upper of [false,true]){
    const rim=lipRow+Number(upper),dir=upper?1:-1
    lining.grid(2*aperture,10,(u,v,k)=>{
      const p=headPoint(k-aperture,rim,pose)
      const w=sin(PI*u),deep=rise(0,.63,v),arc=cos(PI*u)
      const width=28+2*sin(PI*v)
      const x=lerp(p.x,-width*arc,v)
      const z=lerp(p.z,36+3*sq(arc),v)
      const vestibule=rise(0,upper?.16:.23,v)*w*(1-deep)
      const y=lerp(p.y,-56+dir*w*(upper?14:16),deep)+dir*vestibule*(upper?5.36:7.74)
      const jaw=lerp(p.jaw,.5-dir*w*.48,deep)
      const albedo=.004+.008*bell(v/.062)+.004*bell((v-.52)/.13)*w
      return {x,y,z,jaw,albedo}
    },upper)
  }
  // The tongue retracts during the cry and its tip lifts as the jaw closes.
  const forward=(pose.word??0)*2.9-(pose.fear??0)*3.3
  lining.grid(28,16,(u,v)=>{
    const a=TAU*u,b=PI*(v-.5),r=cos(b)
    const x=17.55*sin(a)*r,z=53.38+(14.8+forward)*cos(a)*r
    const apex=rise(53,66,z)
    const y=-65.3+4.46*sin(b)+apex*forward*1.41-.71*bell(x/2.1)*max(0,sin(b))
    return {x,y,z,jaw:.86+apex*.125,albedo:(.033+.01*sq(sin(x*5.7)))*(.51+.49*apex)}
  })
  return lining
}
lining({}).mesh(.81,morph(lining))

for(const d of [-1,1]){
  // The nostril is sculpted directly into the continuous alar surface.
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
mouth.mesh(.60)
teeth.mesh(.47)

// Keep just the scalp and the lock armature. The wet strands are grown
// on this skeleton once by wetLocks, with per-strand tangents and weights.
const hair=new Sculpture('Alma_hair')
hair.grid(24,8,(u,v)=>{
  const a=TAU*u,h=rise(-.42,.97,cos(a)),root=-65+125*h-.092*sq(6*sin(3*a))+.07*sq(7*sin(6*a))
  const y=lerp(root,107,v),k=rise(107,99,y)
  const f=profile(y-3,2),b=profile(y-3,3),mid=lerp(b,f,.603)
  return {x:sin(a)*(profile(y-3,1)+6*k),y,z:mid+cos(a)*(cos(a)>0?f-mid+8*k:mid-b+8*k),albedo:.022}
})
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
