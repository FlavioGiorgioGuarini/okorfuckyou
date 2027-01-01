import {BufferAttribute,BufferGeometry,DynamicDrawUsage} from 'three'
import {clamp,cross,lerp,plus,sub,unit,type P} from './ink'

const dot=(a:P,b:P)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const aim=(p:P,fallback:P)=>dot(p,p)>1e-10?unit(p):fallback
function orthogonal(x:P,d:P){
  const u=plus(x,d,-dot(x,d))
  return aim(u,unit(cross(d,Math.abs(d[2])<.9?[0,0,1]:[1,0,0])))
}
const oval=Array.from({length:14},(_,j)=>{
  const t=(j+1)*Math.PI/7
  return [-Math.cos(t),Math.sin(t)]
})
// The thumb branches out through three rows on the index side.
// Distances below are in the same near-field space as the joint solver.
const courses=[
  [-.048,.052,.044,.78],[-.041,.054,.044,.77],[-.038,.059,.048,.88],
  [-.034,.061,.049,.96],[-.031,.057,.044,.86],[-.026,.053,.041,.86],
  [-.016,.055,.042,.97],[-.012,.052,.04,.89],[-.008,.053,.04,.96],
  [.002,.052,.038,.96],[.011,.052,.038,.98],
  [.018,.053,.037,.97],[.043,.057,.036,.99],[.067,.063,.034,.98],[.092,.071,.032,.98]
]
const dim=(x:number)=>Math.exp(-x*x)

// One welded surface per hand. The palm opens into four loops sharing
// three interdigital saddles, and a fifth loop along the thenar eminence.
// Only position and the normals change. All material coordinates are bound
// exactly once, so stains never jump at a bend or a change of gesture.
export class GloveSkin extends BufferGeometry {
  private cursor=0
  private coords=new BufferAttribute(new Float32Array(2*2900*3),3).setUsage(DynamicDrawUsage)
  private triangles:number[]=[]
  private base:number[]=[]
  private regions:number[]=[]
  private sealed=false
  constructor(){
    super()
    this.setAttribute('position',this.coords)
  }
  begin(){this.cursor=0}
  end(){
    if(!this.sealed){
      this.setIndex(this.triangles)
      this.setDrawRange(0,this.triangles.length)
      this.coords=new BufferAttribute(this.coords.array.slice(0,this.cursor*3),3).setUsage(DynamicDrawUsage)
      this.setAttribute('position',this.coords)
      this.setAttribute('paint',new BufferAttribute(new Float32Array(this.base),2))
      this.setAttribute('tailor',new BufferAttribute(new Float32Array(this.regions),3))
      const uv=new BufferAttribute(new Float32Array(this.cursor*2),2)
      const xyz=this.coords
      for(let i=0;i<this.cursor;i++)
        uv.setXY(i,xyz.getX(i)+.29*xyz.getZ(i),xyz.getY(i)+.63*xyz.getZ(i))
      this.setAttribute('restUV',uv)
      this.sealed=true
      this.triangles=[];this.base=[];this.regions=[]
    }
    if(this.cursor!==this.coords.count)throw Error('Topologia alterata nella posa del guanto')
    this.coords.needsUpdate=true
    this.computeVertexNormals()
  }
  private v(pt:P,tone:number,stain:number,x=0,y=0,weight=0){
    if(!this.sealed){
      this.base.push(tone,stain)
      this.regions.push(x,y,weight)
    }
    this.coords.setXYZ(this.cursor,...pt)
    return this.cursor++
  }
  private join(a:number[],b:number[],opening=false){
    if(this.sealed||!a.length)return
    for(let i=0;i<a.length;i++){
      if(opening&&i>=19&&i<23)continue
      const j=(i+1)%a.length
      this.triangles.push(a[i],a[j],b[j],a[i],b[j],b[i])
    }
  }
  private cap(edge:number[],center:number,base=false){
    if(this.sealed)return
    for(let i=0;i<edge.length;i++){
      const a=edge[i],b=edge[(i+1)%edge.length]
      this.triangles.push(base?b:a,base?a:b,center)
    }
  }
  hand(p:P[],side:number){
    const wrist=p[0],up=aim(sub(p[9],wrist),[0,1,0])
    const across=orthogonal(sub(p[5],p[17]),up),front=unit(cross(across,up))
    const elbow:P=[wrist[0]+side*.115,Math.min(-.79,wrist[1]-.34),-.063]
    const arm=aim(sub(wrist,elbow),up)
    const size=clamp(Math.hypot(...sub(p[5],p[17]))/.115,.81,1.24)
    let last:number[]=[]
    const opening:number[][]=[]
    const section=(center:P,axis:P,w:number,d:number,tone:number,h:number,slot=-1)=>{
      const loop:number[]=[],x=orthogonal(across,axis),z=cross(x,axis)
      for(let j=0;j<44;j++){
        if((slot===1||slot===2)&&j>=20&&j<=22){loop.push(-1);continue}
        const u=(j<=21?j-10:32-j)/11
        const flank=j===21||j===43
        const f=flank?0:(j<21?1:-1)*Math.sqrt(1-Math.pow(Math.abs(u),2.65))
        const cuff=dim((h+.031)/.031)
        const roll=cuff*(.005*Math.sin(4*u+32*h)+.0036*Math.sin(8*u-86*h))
        const seam=flank?.00078:0
        const relief=.009*dim((u-.56)/.42)*dim((h-.056)/.042)+.005*dim((u+.61)/.36)*dim((h-.078)/.045)
        const dip=.0035*dim((u+.09)/.34)*dim((h-.089)/.05)
        const pt=plus(plus(plus(center,x,u*(w+seam)),z,f*(d+relief-dip)),axis,roll)
        loop.push(this.v(pt,tone-(flank?.09:0),clamp(.05+.22*h/.1,.038,.27),u,h*10,Math.abs(f)))
      }
      this.join(last,loop,slot>0)
      if(!last.length)this.cap(loop,this.v(center,tone,.038),true)
      last=loop
      if(slot>=0)opening.push(loop)
    }
    const turn=aim(plus(up,arm),up),arc=plus(wrist,turn,-.065*size)
    section(elbow,arm,.088,.074,.62,-.52)
    section(lerp(elbow,arc,.47),arm,.074,.062,.66,-.27)
    section(lerp(elbow,arc,.81),arm,.062,.051,.77,-.126)
    section(arc,turn,.054,.043,.8,-.065)
    for(const [j,[h,w,d,tone]] of courses.entries()){
      const tilt=clamp(-h/.064)
      const dir=aim(lerp(up,turn,tilt),up)
      const bias=-.006*clamp(h/.092)
      section(plus(plus(wrist,dir,h*size),across,bias),dir,w*size,d*size,tone,h,j-courses.length+4)
    }
    const [a,b,c,d]=opening
    const base=[d[20],d[19],c[19],b[19],a[19],a[20],a[21],a[22],a[23],b[23],c[23],d[23],d[22],d[21]]
    const thumb=aim(sub(p[2],p[1]),across)
    this.digit(base,p,1,.0225*size,unit(cross(thumb,front)),up,front,true)

    // The saddle curves down between each pair of proximal phalanges.
    const bones=[p[17],p[13],p[9],p[5]]
    const edges=[plus(p[17],across,-.016*size),lerp(p[17],p[13],.5),lerp(p[13],p[9],.5),
      lerp(p[9],p[5],.5),plus(p[5],across,.019*size)]
    const webs=edges.map((point,i)=>plus(point,up,(i===0||i===4?-.003:-.009)*size))
    const rim:number[]=[],mid:number[]=[]
    for(let j=0;j<44;j++){
      const k=j<=21?Math.min(j,20):Math.max(0,42-j)
      const digit=Math.min(3,Math.floor(k/5)),u=k/5-digit
      const pad=Math.sin(Math.PI*u),f=j===21||j===43?0:j<21?1:-1
      const center=lerp(lerp(webs[digit],webs[digit+1],u),bones[digit],pad*.65)
      const z=lerp(center,plus(bones[digit],up,-.016),.1)
      const plane=plus(z,front,f*size*(.009+.0095*pad))
      const start:P=[this.coords.getX(last[j]),this.coords.getY(last[j]),this.coords.getZ(last[j])]
      mid.push(this.v(plus(lerp(start,plane,.54),front,f*.003*pad),.973,.286,(k-10)/10,1.12,Math.abs(f)))
      rim.push(this.v(plane,.866+.127*pad,.32,(k-10)/10,1.36,Math.abs(f)))
    }
    this.join(last,mid)
    this.join(mid,rim)
    const bridge=[rim[43],0,0,0,rim[21]]
    for(let k=1;k<=3;k++)bridge[k]=this.v(plus(webs[k],up,.001),.74,.34)
    for(let i=0;i<4;i++){
      const loop=rim.slice(i*5,i*5+6).concat(bridge[i+1],rim.slice(37-i*5,43-i*5),bridge[i])
      this.digit(loop,p,17-i*4,[.0147,.0176,.0188,.0182][i]*size,across,up,front,false)
    }
  }

  private digit(last:number[],p:P[],start:number,width:number,x:P,up:P,front:P,thumb:boolean){
    let axis=aim(sub(p[start+1],p[start]),up)
    const ring=(pt:P,d:P,r:number,h:number,tone:number,stain:number,fold=0)=>{
      // Parallel transport preserves the seam at the two hinge joints.
      const den=1+dot(axis,d)
      const next=den>.01?plus(x,plus(axis,d),-dot(x,d)/den):x
      x=orthogonal(next,d)
      axis=d
      const y=cross(x,d)
      const ids=oval.map(([u,v],j)=>{
        const seam=j===6||j===13
        const pinch=.00042*fold*Math.sin(5*u+.7*v+start)
        const height=v*h*(1-.055*u*u)
        const q=plus(plus(plus(pt,x,u*(r+(seam?r*.022:0))),y,height),d,pinch+.00051*fold*u)
        return this.v(q,tone*(seam?.918:1),stain)
      })
      this.join(last,ids)
      last=ids
    }
    let from=p[start]
    for(let i=0;i<3;i++){
      const a=p[start+i],b=p[start+i+1]
      const dir=aim(sub(b,a),axis)
      const w=width*(1-.106*i)
      const dye=.37+i*.232
      const next=i<2?aim(sub(p[start+i+2],b),dir):dir
      const theta=Math.acos(Math.max(-1,Math.min(1,dot(dir,next))))
      const reach=i<2?Math.min(Math.hypot(...sub(b,a)),Math.hypot(...sub(p[start+i+2],b))):0
      const offset=reach*.43
      const end=plus(b,dir,-offset)
      const radius=theta<.01?w*4:offset/Math.tan(theta*.5)
      const joint=Math.min(1,radius/(w*1.14))
      if(!i&&thumb){
        const outward=unit(cross(up,front))
        ring(plus(lerp(from,end,.63),outward,.001),dir,w*1.005,w*.998,.91,.32)
        ring(lerp(from,end,.845),dir,w*.976,w*.965,.964,.38)
      }else{
        ring(lerp(from,end,i?.16:.34),dir,w*.913,w*.92,.938,i?dye-.068:.345,i)
        ring(lerp(from,end,i?.29:.48),dir,w*.937,w*.928,.972,i?dye-.044:.37,i)
        ring(lerp(from,end,.64),dir,w*.948,w*.91,.984,dye+.044)
        ring(lerp(from,end,.82),dir,w*.955,w*.918,.99,dye+.097)
      }
      if(i<2){
        // A circular fillet leaves a straight section on both sides, even
        // on the shortest middle phalanx. The inside radius stays positive.
        const inward=aim(sub(next,plus([0,0,0],dir,dot(dir,next))),front)
        from=plus(b,next,offset)
        for(let j=0;j<=4;j++){
          const phi=theta*j*.25,cos=Math.cos(phi),sin=Math.sin(phi)
          const tangent=plus(plus([0,0,0],dir,cos),inward,sin)
          const center=theta<.01?lerp(end,from,j*.25):
            plus(plus(end,dir,radius*sin),inward,radius*(1-cos))
          const xw=w*joint
          ring(center,tangent,xw*[.988,.971,1.005,.982,.938][j],
            xw*[.927,.883,.934,.907,.858][j],[.958,.86,.968,.953,.912][j],dye+.112+.011*j,.18)
        }
      }else{
        ring(b,dir,w*.896,w*.81,.984,.956)
        ring(plus(b,dir,w*.423),dir,w*.752,w*.702,.98,.977)
        ring(plus(b,dir,w*.71),dir,w*.526,w*.455,.987,.99)
        ring(plus(b,dir,w*.862),dir,w*.266,w*.245,.95,1)
        this.cap(last,this.v(plus(b,dir,w*.923),.942,1))
      }
    }
  }
}
