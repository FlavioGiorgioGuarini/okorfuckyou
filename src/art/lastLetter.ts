import {unfold} from '../sound/witness'
import {
  BufferAttribute,CanvasTexture,Color,DoubleSide,DynamicDrawUsage,Mesh,MeshStandardMaterial,
  PlaneGeometry,SRGBColorSpace,Vector3,type Object3D,type PerspectiveCamera
} from 'three'
import {ramp} from './castMotion'

const {sin,cos,max}=Math
const cols=32,rows=22
const writing=new Color(0xeaeae9)
const yAxis=new Vector3(0,1,0)

// Hand-inked ligatures. The first line is already wet when the paper slips
// out. No player's name, camera image, profile or font request is involved.
function ink(){
  if(typeof document==='undefined')return null
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=640
  const c=canvas.getContext('2d')!
  const stock=c.createLinearGradient(0,0,85,640)
  stock.addColorStop(0,'#474747')
  stock.addColorStop(.15,'#cacaca')
  stock.addColorStop(.33,'#f3f3f3')
  stock.addColorStop(.62,'#cacaca')
  stock.addColorStop(.63,'#eee')
  stock.addColorStop(1,'#c4c4c4')
  c.fillStyle=stock
  c.fillRect(0,0,1024,640)
  let seed=92
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  c.lineCap=c.lineJoin='round'
  c.save()
  c.transform(1,-.068,-.19,1,85,36)
  const pen=(d:string,w=5)=>{
    c.strokeStyle='#282828'
    c.lineWidth=w
    c.stroke(new Path2D(d))
  }
  pen('M69 235Q113 146 159 131C222 109 118 278 128 224C148 128 218 40 256 84C277 116 147 244 189 221Q246 178 249 213Q302 149 274 210Q322 176 351 202Q379 171 391 196Q421 174 453 196Q512 149 519 192Q556 152 589 197Q647 170 677 180')
  pen('M687 180q4 14 -14 24',8)
  // “sono io”, written with one pressure break and two trailing strokes.
  pen('M147 421C165 433 253 347 239 327C229 314 200 356 229 390C255 427 181 440 183 407Q203 428 258 391C302 363 307 337 277 355C231 386 279 434 307 370Q286 385 355 356L326 414C389 311 407 337 386 376C351 438 431 388 462 357C492 325 417 351 428 392C434 421 490 370 475 353C469 383 507 374 532 355',6.6)
  pen('M549 377L607 338C523 458 652 359 675 336C645 305 605 410 661 377Q701 351 676 333C663 361 738 337 822 314',6)
  pen('M620 298l5 -9 M716 371l2 -3',11)
  pen('M227 476C511 410 799 420 901 406Q695 437 525 481',2.4)
  pen('M420 372Q456 332 469 344M201 386Q238 411 221 417M575 393Q579 374 589 359',2.5)
  c.restore()
  // Capillary spread along the fibres erases only the name.
  const spot=(x:number,y:number,rx:number,ry:number,turn:number)=>{
    const phase=rand()*6.28,co=cos(turn),si=sin(turn)
    const edge=new Path2D()
    const n=rx>80?260:64
    for(let i=0;i<n;i++){
      const a=i*6.283185/n
      const r=1+.088*sin(phase+a*5)+.047*cos(a*8)+.084*sin(3*a-phase)+.033*sin(17*a+phase)+.087*rand()
      const dx=rx*cos(a)*r,dy=ry*sin(a)*r
      const u=x+dx*co-dy*si,v=y+dy*co+dx*si
      if(i)edge.lineTo(u,v)
      else edge.moveTo(u,v)
      if(i%3===0){
        c.fillStyle='rgba(92,5,4,.34)'
        c.fillRect(u-6*rand(),v,rand()*19,rand()*3)
      }
    }
    edge.closePath()
    c.save()
    c.translate(x,y)
    c.scale(1.038,1.093)
    c.translate(-x,-y)
    c.fillStyle='rgba(138,22,17,.36)'
    c.fill(edge)
    c.restore()
    const wet=c.createRadialGradient(x-.26*rx,y,0,x,y,rx)
    wet.addColorStop(0,'rgba(39,1,1,.97)')
    wet.addColorStop(.63,'rgba(91,3,4,.92)')
    wet.addColorStop(.98,'rgba(124,4,7,.82)')
    wet.addColorStop(1,'rgba(65,1,2,.75)')
    c.fillStyle=wet
    c.fill(edge)
  }
  spot(333,182,155,108,-.14)
  spot(531,151,192,60,-.076)
  spot(194,226,124,39,-.23)
  spot(594,190,43,35,.6)
  spot(270,43,39,89,.35)
  spot(711,126,56,19,-.49)
  for(let i=0;i<128;i++){
    const a=rand()*6.28,r=.61+rand()**3*.62
    const x=388+cos(a)*r*366,y=169+sin(a)*r*158
    const d=rand()**4*9+1
    c.beginPath()
    c.fillStyle=i%4?'#640003':'#390103'
    c.ellipse(x,y,d*(1+1.86*rand()),d,a*.95,0,Math.PI*2)
    c.fill()
  }
  for(let i=0;i<82;i++){
    const x=rand()*966,y=rand()**2*345
    c.fillStyle=i%3?'#5c0305':'#781013'
    c.beginPath()
    c.ellipse(x,y,1+rand()**5*17,1+rand()**4*23,x*.004,0,Math.PI*2)
    c.fill()
  }
  for(let i=0;i<5500;i++){
    c.fillStyle=i%2?'#ffffff1d':'#06060618'
    c.fillRect(rand()*1024,rand()*640,rand()*13,.5+rand())
  }
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  return map
}

/** The lower lip follows the right-hand curl baked into the Fold morph.
 * Only the exposed area is drawn. The hidden half is still in the pocket.
 * Keep the free edge above the same moving support plane as the envelope.
 */
export class LetterInsert extends Mesh<PlaneGeometry,MeshStandardMaterial>{
  readonly centre=new Vector3()
  private point=new Vector3()
  constructor(){
    super(new PlaneGeometry(.243,.147,cols,rows),new MeshStandardMaterial({
      map:ink(),color:writing,transparent:true,side:DoubleSide,roughness:.89
    }))
    this.name='Matilde · foglio manoscritto'
    this.frustumCulled=false
    this.material.forceSinglePass=true
    this.visible=false
    for(const attr of [this.geometry.attributes.position,this.geometry.attributes.normal]){
      if(attr instanceof BufferAttribute)attr.setUsage(DynamicDrawUsage)
    }
  }
  draw(packet:Object3D,u:number,deck:number,fold:number,quiet:number,alpha:number){
    const slip=ramp(u,unfold,.885)
    this.visible=slip>.001
    if(!this.visible)return
    this.material.opacity=alpha
    const pos=this.geometry.attributes.position
    const settle=ramp(u,.86,1.022)
    const curl=.016*quiet*(1-settle)
    const v=this.point
    for(let i=0;i<=cols;i++){
      const a=i/cols,x=-.136+.244*a
      const angle=Math.max(0,x)
      const bent=fold*angle*(.136+.43*angle)
      const lip=-.09965+fold*angle*.041
      const grain=.00036*sin(i*8.15)
      for(let j=0;j<=rows;j++){
        const b=j/rows,t=slip*b
        const flank=sin(Math.PI*t)
        const ripple=curl*flank*sin(16*u+3*a+5*b)
        const crease=.0024*(1-Math.abs(2*a-1))*flank
        v.set(x-.008*t*t,lip-(.148+grain)*t,
          -.0027-bent+ripple+crease-.018*t*t+.004*sin(a*7.1)*t)
          .applyQuaternion(packet.quaternion).add(packet.position)
        const free=settle*ramp(b,0,.61)
        const edge=deck+.00076+.0016*(1-a)*t*t+.0012*flank
        v.y=max(edge,v.y+(edge-v.y)*free)
        pos.setXYZ(j*(cols+1)+i,v.x,v.y,v.z)
        if(j===rows/2&&i===cols/2)this.centre.copy(v)
      }
    }
    pos.needsUpdate=true
    this.geometry.computeVertexNormals()
  }
  dispose(){
    this.geometry.dispose()
    this.material.map?.dispose()
    this.material.dispose()
  }
}

export const letterCut=.605
// Match cut to the handwriting. Stay on the same side of the service rail.
// Keep the optical axis still as the leaf settles instead of chasing its tip.
export function letterLens(camera:PerspectiveCamera,centre:Vector3,u:number){
  const fall=ramp(u,letterCut,1.003)
  camera.position.copy(centre)
  camera.position.x+=.053+.066*(1-fall)
  camera.position.y+=.525+.108*(1-fall)
  camera.position.z+=.286+.15*(1-fall)
  camera.up.copy(yAxis)
  camera.lookAt(centre)
  camera.rotateZ(.106+.06*fall)
  camera.updateProjectionMatrix()
  const p=camera.projectionMatrix.elements
  const focus=(2.28+.30*fall)*Math.min(1.14,camera.aspect/1.75)
  p[0]*=focus;p[5]*=focus
  p[9]=-.206+.04*(1-fall)
}
