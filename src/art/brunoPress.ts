import {
  BoxGeometry, BufferAttribute, CylinderGeometry, DataTexture, DynamicDrawUsage, Mesh,
  RepeatWrapping, Vector3,
  type BufferGeometry, type MeshStandardMaterial
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {ramp,span} from './castMotion'

const shoulder=(d:number)=>Math.exp(-d*d)
// Embedded grain shared with the tray. Traces from the rollers run lengthwise
// across the metal. Keep the texture in rest space as each lip buckles.
function millScale(){
  const n=128
  const pixels=new Uint8Array(n*n*4)
  let state=78
  const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
  for(let y=0;y<n;y++){
    const line=random(),streak=random()>.962
    for(let x=0;x<n;x++){
      const grain=.56+.12*line+.31*random()+.109*Math.sin(y*.34+Math.sin(x*.29)*1.3)
      const stain=.55+.45*ramp(Math.sin(.96*y+.3*x)+Math.sin(.6*x+.2*y)+Math.sin(.22*y),-1.8,.72)
      const scratch=streak?.49*Math.sin(x*.056+line*21):0
      const tone=Math.max(9,Math.min(255,235*(grain*stain+scratch)))
      const j=4*(n*y+x)
      pixels[j]=pixels[j+1]=pixels[j+2]=tone
      pixels[j+3]=255
    }
  }
  const map=new DataTexture(pixels,n,n)
  map.wrapS=map.wrapT=RepeatWrapping
  map.needsUpdate=true
  return map
}

function grain(g:BufferGeometry){
  const {position:p,normal:n,uv}=g.attributes
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    if(Math.abs(n.getX(i))>.62)uv.setXY(i,y*2.7,z*2.7)
    else if(Math.abs(n.getY(i))>.62)uv.setXY(i,x*2.7,z*2.7)
    else uv.setXY(i,y*2.7,x*2.7)
  }
}

// Work in the tray's coordinates. The two rams lock across the apron,
// behind the wrists and just above the point where the blood escapes.
// The return lips of the drawer then fold under the residual pressure.
function hardware(){
  const parts:BufferGeometry[]=[]
  const travel:number[]=[],fold:number[]=[],wet:number[]=[]
  const p=new Vector3()
  function part(g:BufferGeometry,tone:number,dx=0,mode=''){
    const position=g.attributes.position
    const color=new BufferAttribute(new Float32Array(position.count*3),3)
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i)
      const x=Math.abs(p.x)
      const spring=mode==='return'?ramp(p.z,.187,.237):0
      const dent=spring*(.052*shoulder((p.y-1.573)/.044)+.018*shoulder((p.y-1.647)/.029))
        *span(p.y,1.493,1.524,1.68,1.722)
      fold.push(-Math.sign(p.x)*dent)
      travel.push(mode==='shaft'&&x>.255?0:dx)
      // The leading edges are wetted first. The upper face catches the
      // spray, while the polished piston and its seals stay clean.
      wet.push(mode==='die'?ramp(.202-x,0,.048)*(.58+.42*Math.cos(57*p.x+141*p.y)**2):0)
      color.setXYZ(i,tone,tone,tone)
    }
    g.setAttribute('color',color)
    parts.push(g)
  }
  const block=(x:number,y:number,z:number,w:number,h:number,l:number)=>
    new BoxGeometry(w,h,l).translate(x,y,z)
  const stud=(x:number,y:number,z:number,r:number,h:number)=>
    new CylinderGeometry(r,r,h,8).rotateX(Math.PI/2).translate(x,y,z)
  const axis=1.354
  for(const d of [-1,1]){
    const stroke=-d*.148
    // Both shoes sit on the folded rim at z=.187. A captive sleeve
    // terminates at the fixed end of the polished rod.
    part(block(d*.307,axis,.199,.061,.156,.024),.089)
    part(block(d*.307,axis,.24,.046,.107,.058),.178)
    part(block(d*.307,axis,.274,.054,.116,.01),.31)
    for(const dy of [-.04,.04])part(stud(d*.307,axis+dy,.282,.009,.006),.068)
    for(const y of [axis-.012,axis+.012]){
      const rod=(a:number,b:number,r:number)=>new CylinderGeometry(r,r,b-a,12)
        .rotateZ(Math.PI/2).translate(d*(a+b)/2,y,.258)
      part(rod(.264,.284,.012),.10)
      part(rod(.258,.264,.011),.56)
      part(rod(.232,.258,.008),.48,stroke,'shaft')
    }
    // Bevelled, ridged dies. A narrow central seam remains at the stop.
    part(block(d*.223,axis,.258,.018,.052,.035),.126,stroke)
    part(new BoxGeometry(.06,.046,.029,5,3,1).translate(d*.184,axis,.258),.326,stroke,'die')
    part(block(d*.184,axis,.2735,.06,.021,.002),.073,stroke,'die')
    for(const dy of [-.018,.018])part(block(d*.18,axis+dy,.274,.052,.004,.003),.64,stroke,'die')
    for(const x of [.164,.204])part(stud(d*x,axis,.276,.006,.003),.364,stroke,'die')
    // Rolled upper edge in crimped sockets. Hold both ends while the
    // centre folds inwards and the bead comes off the line of the rail.
    part(new BoxGeometry(.035,.212,.028,1,18,2).translate(d*.307,1.608,.201),.087,0,'return')
    part(new CylinderGeometry(.027,.027,.212,16,24).translate(d*.307,1.608,.242),.224,0,'return')
    for(const y of [1.459,1.757]){
      part(block(d*.307,y,.233,.074,.054,.092),.109)
      part(block(d*.307,y,.283,.064,.046,.007),.285)
      for(const x of [-.018,.018]){
        part(stud(d*.307+x,y,.289,.009,.005),.052)
        part(stud(d*.307+x,y,.293,.005,.003),.343)
      }
    }
    for(const y of [1.494,1.722]){
      part(new CylinderGeometry(.032,.032,.016,14).translate(d*.307,y,.242),.332)
    }
  }
  // The headboard carries an unfinished name. Each scored line has a
  // dark groove and a thin exposed metal edge, in the same mesh as the dies.
  part(block(0,1.813,.012,.585,.122,.036),.066)
  part(block(0,1.813,.039,.528,.112,.018),.278)
  for(const x of [-.234,.234]){
    part(stud(x,1.814,.050,.016,.004),.038)
    part(stud(x,1.814,.055,.01,.006),.477)
  }
  function score(path:number[]){
    for(let i=2;i<path.length;i+=2){
      const x=path[i-2],y=path[i-1],dx=path[i]-x,dy=path[i+1]-y
      const line=(w:number,z:number)=>new BoxGeometry(Math.hypot(dx,dy)+.001,w,.0008)
        .rotateZ(Math.atan2(dy,dx)).translate(x+dx/2+.033,1.817+y+dy/2,z)
      part(line(.006+.001*Math.sin(i),.0484),.009)
      part(line(.002+.0008*Math.cos(i),.0492),.88)
    }
  }
  score([-.166,-.044,-.164,-.014,-.161,-.005,-.157,.034,-.155,.044])
  score([-.167,.031,-.133,.038,-.121,.032,-.12,.019,-.133,.005,-.164,-.003])
  score([-.15,-.002,-.124,.002,-.116,-.008,-.119,-.021,-.13,-.028,-.173,-.037])
  score([-.102,-.043,-.092,.014,-.091,.028,-.089,.041])
  score([-.097,.025,-.068,.034,-.054,.031,-.056,.018,-.078,.004,-.096,-.002,-.067,-.02,-.054,-.032])
  score([-.03,.034,-.036,-.016,-.035,-.028,-.025,-.034,-.009,-.032,-.003,-.02])
  score([.007,-.021,.021,-.023,.051,-.039])
  const geometry=mergeGeometries(parts)
  for(const g of parts)g.dispose()
  for(const key of ['position','color','normal']){
    const attribute=geometry.attributes[key] as BufferAttribute
    attribute.setUsage(DynamicDrawUsage)
  }
  geometry.computeBoundingSphere()
  return {geometry,travel,fold,wet}
}

export class BrunoPress extends Mesh {
  private readonly rest:Float32Array
  private readonly tone:Float32Array
  private readonly motion:ReturnType<typeof hardware>
  private lastTravel=0
  private lastFold=0
  private lastStain=0
  constructor(tray:Mesh<BufferGeometry,MeshStandardMaterial>){
    const motion=hardware()
    const map=millScale()
    grain(tray.geometry)
    grain(motion.geometry)
    tray.material.metalness=.34
    tray.material.roughness=.43
    tray.material.map=map
    tray.material.addEventListener('dispose',()=>map.dispose())
    super(motion.geometry,tray.material)
    this.name='Pressa_Bruno'
    this.motion=motion
    this.rest=Float32Array.from(motion.geometry.attributes.position.array)
    this.tone=Float32Array.from(motion.geometry.attributes.color.array)
  }
  draw(age:number,reduced:boolean){
    const drive=ramp(age,-.21,0)
    const recoil=reduced?0:.046*span(age,0,.027,.039,.096)
    const dent=ramp(age,-.053,.168)
    const stain=ramp(age,.006,.136)
    const advance=drive-recoil
    const folding=dent!==this.lastFold
    const moving=folding||advance!==this.lastTravel
    const bleeding=stain!==this.lastStain
    if(!moving&&!bleeding)return
    const {position,color}=this.geometry.attributes
    const {travel,fold,wet}=this.motion
    for(let i=0;i<position.count;i++){
      if(moving&&(travel[i]||fold[i]))position.setX(i,this.rest[i*3]+travel[i]*advance+fold[i]*dent)
      if(bleeding&&wet[i]){
        const w=stain*wet[i],tone=this.tone[i*3]*(1-w)
        color.setXYZ(i,tone+.365*w,tone+.001*w,tone+.004*w)
      }
    }
    if(moving)position.needsUpdate=true
    if(bleeding)color.needsUpdate=true
    if(folding)this.geometry.computeVertexNormals()
    this.lastTravel=advance
    this.lastFold=dent
    this.lastStain=stain
  }
}
