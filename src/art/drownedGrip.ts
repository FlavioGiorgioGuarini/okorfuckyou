import {BufferAttribute,BufferGeometry,DynamicDrawUsage,Mesh,type DataTexture,type ShaderMaterial} from 'three'
import {mix,pigment,smooth,type P} from './ink'

const {sin,cos,PI,exp,max,min,abs,sqrt}=Math
const TAU=2*PI
const bell=(n:number)=>exp(-n*n)
const ease=(a:number,b:number,q:number)=>smooth((q-a)/(b-a))
const rings=[.046,.102,.171,.245,.31,.354,.387,.421,.466,.527,.596,.643,.672,.702,.741,.778,.813,.853,.897,.933,.968,.993]
const indexRow=[.034,-.003,-.035,-.067]
const radii=[.0156,.0161,.0147,.0127,.0183]
const endAngle=[1.62,1.891,1.79,1.49,1.194]
const endY=[.019,-.014,-.044,-.068,-.035]
const depth=[.0585,.061,.0678,.0528,.0477]
const sideR=[.08,.095,.089,.084,.085]
const palm=38,heel=10,knuckles=21
const circle=(n:number,offset=0)=>Array.from({length:n},(_,i)=>{
  const a=TAU*(i+offset)/n
  return {u:sin(a),f:cos(a)}
})
const oval=circle(38,-6),digit=circle(14),thumb=circle(18)
const thumbEdge=[13,14,15,15,15,15,15,15,14,13,12,11,11,11,11,11,11,12]
const thumbCol=[37,37,37,36,35,34,33,32,32,32,32,32,33,34,35,36,37,37]
const face=(i:number,j:number)=>{
  // Three common edges in each valley between fingers. Two saddle
  // samples lie between the dorsal and palmar halves of each valley.
  if(j<=2||j>=12)return (38+4*i+(j<=2?j:j-14))%38
  if(j>=5&&j<=9)return 31-4*i+(j-7)
  if(j<5)return i===3?12+j:38+i*2+j-3
  return i===0?j+24:38+(i-1)*2+11-j
}
const vertices=knuckles*palm-12+44+rings.length*(4*14+18)+6

/** The double shares the glove camera and the already compiled lighting
 * program. Only the wet, grey skin is new. Fabric gathering, palm seams and
 * the player's blood mask are disabled. Positions are relative to the pose
 * being shown this very frame, without a second tracking or recovery clock. */
export class DrownedGrip extends Mesh<BufferGeometry,ShaderMaterial>{
  private readonly coords=new BufferAttribute(new Float32Array(2*vertices*3),3).setUsage(DynamicDrawUsage)
  private readonly paint=new BufferAttribute(new Float32Array(2*vertices*2),2)
  private readonly charts=new BufferAttribute(new Float32Array(2*vertices*2),2)
  private readonly map=new Uint16Array(knuckles*palm)
  private readonly border=new Uint16Array(44)
  private cursor=0
  private readonly indices:number[]=[]
  private ready=false
  private readonly sutures:number[]=[]
  private readonly junctions:number[]=[]
  private readonly edges:number[]=[]
  private readonly weights:number[]=[]
  private readonly offsets:number[]=[0]
  private workspace=new Float32Array(0)
  constructor(noise:DataTexture){
    super(new BufferGeometry(),pigment(noise,'GLOVE'))
    this.name='Neutral · presa del doppio'
    this.frustumCulled=false
    const g=this.geometry
    g.setAttribute('position',this.coords)
    g.setAttribute('paint',this.paint)
    g.setAttribute('restUV',this.charts)
    g.setAttribute('tailor',new BufferAttribute(new Float32Array(2*vertices*3),3))
    this.draw(.63,[[0,0,0],[0,0,0]],false)
    if(this.cursor!==2*vertices)throw new Error('Conteggio vertici del doppio')
    this.prepareJoints()
    g.setIndex(this.indices)
    this.indices.length=0
    this.ready=true
    g.computeVertexNormals()
    this.visible=false
  }
  // Bind the near neighbours of each interdigital web just once. The
  // fingertips and the loaded contact patches are outside this stencil.
  private prepareJoints(){
    const links=Array.from({length:vertices},()=>[] as number[])
    for(let i=0;i<this.indices.length/2;i+=3){
      const a=this.indices[i],b=this.indices[i+1],c=this.indices[i+2]
      links[a].push(b);links[b].push(c);links[c].push(a)
    }
    const distance=new Uint8Array(vertices).fill(255)
    for(const id of this.sutures)distance[id]=0
    const weight=[.849,.758,.536,.235,.079]
    for(let d=0;d<weight.length;d++)for(let id=0;id<vertices;id++){
      if(distance[id]!==d)continue
      this.junctions.push(3*id)
      this.weights.push(weight[d])
      for(const to of links[id]){
        if(distance[to]>d+1)distance[to]=d+1
        this.edges.push(3*to)
      }
      this.offsets.push(this.edges.length)
    }
    this.workspace=new Float32Array(this.junctions.length*3)
  }
  private softenHand(base:number){
    const p=this.coords.array,{junctions,edges,weights,offsets,workspace}=this
    for(let pass=0;pass<6;pass++){
      for(let j=0;j<junctions.length;j++){
        const end=offsets[j+1],id=junctions[j]+base
        let x=0,y=0,z=0
        for(let i=offsets[j];i<end;i++){
          const other=edges[i]+base
          x+=p[other];y+=p[other+1];z+=p[other+2]
        }
        const alpha=weights[j],r=alpha/(end-offsets[j])
        workspace[3*j]=p[id]*(1-alpha)+x*r
        workspace[3*j+1]=p[id+1]*(1-alpha)+y*r
        workspace[3*j+2]=p[id+2]*(1-alpha)+z*r
      }
      for(let j=0;j<junctions.length;j++){
        const id=junctions[j]+base
        p[id]=workspace[3*j];p[id+1]=workspace[3*j+1];p[id+2]=workspace[3*j+2]
      }
    }
  }
  private connect(a:number,b:number,c:number,d:number){
    this.indices.push(a,b,c,b,d,c)
  }
  private point(x:number,y:number,z:number){
    this.coords.setXYZ(this.cursor,x,y,z)
    return this.cursor++
  }
  private tone(i:number,l:number,u:number,v:number){
    this.paint.setXY(i,l,1)
    this.charts.setXY(i,u,v)
  }
  draw(t:number,cuffs:readonly P[],reduced:boolean,helping=false){
    this.visible=t>=(reduced?-.61:-.192)&&t<3.76
    if(!this.visible)return
    this.cursor=0
    this.hand(t,cuffs[0],-1,reduced)
    // In the surviving-Alma variant the second arm reaches out on the
    // delayed rebound, then catches up before either cuff can unlock.
    const lag=helping?.325*(1-ease(.52,1.58,t)):0
    this.hand(t-lag,cuffs[1],1,reduced)
    if(this.ready){
      this.softenHand(0)
      this.softenHand(vertices*3)
    }
    this.coords.needsUpdate=true
    if(this.ready)this.geometry.computeVertexNormals()
  }
  private hand(t:number,wrist:P,dir:number,soft:boolean){
    // The wrist is locked on the cue clock. Rise and retreat behind
    // the sleeve. The fingers spread to either side before travelling
    // in depth, then close in staggered order after clearing the cuff.
    const arrival=soft?-.61:-.192
    const raised=ease(arrival,arrival*.51,t)
    const seated=ease(arrival*.55,arrival*.078,t)
    const back=ease(2.84,3.22,t)
    const sink=ease(3.21,3.73,t)
    const travel=1-raised+sink
    const x=wrist[0]+dir*.107*travel
    const y=wrist[1]-.65*travel
    const z=wrist[2]-.284*(1-seated+back)
    const shock=soft?0:sin(t*22+dir*.26)*exp(-9*max(0,t))*seated
    const cap=this.point(x-dir*.213+.028,y-.617,z-.203)
    if(!this.ready)this.tone(cap,.238,0,0)
    const skin=this.map
    for(let i=0;i<knuckles;i++){
      const v=max(0,(i-heel)/(knuckles-heel))
      const q=max(0,1-i/heel)
      const theta=-.5*PI+1.106*v
      const ax=cos(theta),az=sin(theta)
      const cx=.097*ax-.041*(1-v)*(1-v)-.32*q+.148*q*q+dir*.028*q*q
      const cy=-.049+.03*v-.568*q*q
      const cz=.088*az-.017*(1-v)*(1-v)-.115*q*q
      // The radius tapers into the carpus on one side. A heavier
      // flexor belly and two cords stand proud on the wet underside.
      const muscle=bell((q-.675)/.248)
      const w=.041+.022*ease(0,.614,v)+.019*q+.016*muscle
      const depth=.031+.023*q+.01*muscle-.014*v
      const tilt=Math.atan2(1.136*q,.32-(.296+.056*dir)*q)
      const ridge=bell((q-.11)/.081)
      for(let j=0;j<palm;j++){
        if(i>11&&i<15&&j>32&&j<37)continue
        const {u,f}=oval[j]
        const tendon=.5+.5*cos(u*12.4+q*6.7-v*2.9)
        const hollow=bell((u+.62)/.33)*bell((v-.41)/.219)
        const vein=bell((u-.17+.16*sin(9*q+5*v))/.084)
        const dorsal=max(0,f)
        const sinew=bell((u+.32-.59*q)/.158)+.65*bell((u-.24+.138*sin(q*6+dir))/.119)
        const ulna=bell((u-.719+.127*q)/.181)
        const striae=bell((q-.16+.05*sin(u*3.1))/.056)+.76*bell((q-.28+.14*u)/.033)
        const inner=max(0,-f)*ease(.025,.19,q)
        const band=w*u*(1+.059*ridge)+.011*muscle*max(0,u)*u
        const raised=f*(depth+.005*ridge+.0057*hollow)+dorsal*(.003*tendon+.0017*vein)
          -inner*(.0057*sinew+.004*vein+.008*ulna-.0029*striae)
        const id=this.point(x+dir*(cx+band*sin(tilt)+raised*ax),y+cy-band*cos(tilt),z+cz+raised*az)
        skin[i*palm+j]=id
        if(!this.ready){
          const mottled=.039*sin(11.9*u+3.1*dir*q)*sin(21*q+dir)+.014*cos(81*u-6*q)
          const light=.362+.091*v+.134*tendon*dorsal-.089*vein-.045*q+.068*ridge
          this.tone(id,light+inner*(.139*sinew+.083*ulna-.12*striae+.027)+mottled,u*.071,v*.144-q*.39)
        }
      }
      if(!this.ready)for(let j=0;j<palm;j++){
        const a=i*palm+j,b=i*palm+(j+1)%palm
        if(i===0)this.indices.push(cap,skin[b],skin[a])
        else if(i<=11||i>15||j<32||j>=37)this.connect(skin[a-palm],skin[b-palm],skin[a],skin[b])
      }
    }
    const base=this.cursor
    // At the knuckles the palm opens directly into the four loops.
    for(let j=0;j<44;j++){
      const valley=j>=38
      const gap=(j-38)>>1
      const {u,f}=oval[j%38]
      const a=valley?(j%2?-.37:.37):f
      const h=valley?(indexRow[gap]+indexRow[gap+1])*.5:-.018-.063*u
      const id=this.point(x+dir*(.085+.016*a+.005*u),y+h,z-.035-.01*a+.002*Number(valley))
      this.border[j]=id
      if(!this.ready)this.tone(id,.356+.07*a+.04*sin(j*1.638),u*.063,.15)
    }
    if(!this.ready)for(let j=0;j<38;j++){
      const r=(j+1)%38
      this.connect(skin[20*palm+j],skin[20*palm+r],base+j,base+r)
    }
    for(let i=0;i<5;i++){
      const opposed=i===4,sign=opposed?-1:1
      const loop=opposed?thumb:digit
      const n=loop.length
      const wait=(opposed?1:i)*.015+(dir>0?.012:0)
      const fold=ease(arrival*.083+wait,.093+wait,t)
      const unroll=ease(2.247+.02*(4-i),2.72+.028*(4-i),t)
      const open=1-fold*(1-unroll)
      const swing=open
      const jiggle=.00081*shock*(1-.09*i)
      const origin=this.cursor
      const end=origin+rings.length*n
      const root=(j:number)=>opposed?skin[thumbEdge[j]*palm+thumbCol[j]]:this.border[face(i,j)]
      if(!this.ready&&dir<0)for(let j=0;j<n;j++)this.sutures.push(root(j))
      for(let k=0;k<=rings.length;k++){
        const tip=k===rings.length
        const t0=tip?1:rings[k]
        const v=max(opposed?.346:.2,t0)
        const a=opposed?-1.49:-.441
        const theta=mix(a,endAngle[i],v)+.077*sin(TAU*v)-1.11*swing*v
        const cx=cos(theta),cz=sin(theta)
        const lower=opposed?.011:indexRow[i]
        const span=opposed?.014:.021-i*.011
        const px=sign*((sideR[i]+.037*swing*v+(opposed?.024*bell((v-.347)/.177):0))*cx*(1+.115*cz*cz))+.006*Number(i===3)
        const py=(opposed?.026*bell((v-.333)/.21):0)+mix(lower,endY[i],v)+.005*sin(PI*v+i*.5)+.003*dir*sin(7*i+.5)*v+span*swing*v+jiggle*v
        const bed=i===1?.0037:i===2?.0017*(1+dir):0
        // The last eight courses lie tangent to the raised cuff. Their
        // offsets are measured on triangles, including the rolled lip
        // between samples, and preserve clearance during the wrist recoil.
        const seat=opposed?.00829-.00116*dir:i===0?-.00252:i===1?-.0024-.00043*dir:i===2?-.00372+.00049*dir:-.0022
        const pz=cz*(depth[i]*(1+.17*cx*cx)+.031*swing*v)-.013*(1-v)*(1-v)+
          bed*bell((v-.67)/.116)+(opposed?dir*.001*ease(.62,.85,v):0)+seat*ease(.691,.822,v)
        if(tip){
          const id=this.point(x+dir*px,y+py,z+pz)
          if(!this.ready){
            this.tone(id,.463,.074*i,.274)
            for(let j=0;j<n;j++)this.indices.push(end-n+j,end-n+(j+1)%n,id)
          }
          continue
        }
        const pip=bell((v-.39)/.081),dip=bell((v-.684)/.055)
        const pad=bell((v-.838)/.12)
        const taper=sqrt(max(0,1-((max(0,v-.875))/.125)**2))
        const size=radii[i]*taper*(.975-.216*v+.143*pip+.118*dip+.089*pad-.087*bell((v-.55)/.11))
        for(let j=0;j<n;j++){
          const {u,f}=loop[j]
          const nail=ease(.813,.874,v)*ease(.994,.961,v)*ease(.57,.84,f)
          const line=bell((v-.384-.016*u)/.015)+.81*bell((v-.67+.012*u)/.015)
          const wide=u*size*(1+.09*pad-.036*line)
          const h=f*size*(1+.081*pip+.103*dip-.066*line+.13*pad*Number(f<0)-.155*nail)
          let xx=x+dir*(px+sign*cx*h),yy=y+py-sign*wide,zz=z+pz+cz*h
          if(t0<v){
            const pole=root(j)
            const mixin=t0/v
            xx=mix(this.coords.getX(pole),xx,mixin)
            yy=mix(this.coords.getY(pole),yy,mixin)
            zz=mix(this.coords.getZ(pole),zz,mixin)
          }
          const id=this.point(xx,yy,zz)
          if(!this.ready){
            const cuticle=bell((v-.834-.013*u*u)/.019)*max(0,f)
            const fissure=bell((u-.196*dir-.26*sin(19*v+i))/.158)
            const margin=bell((abs(u)-.72)/.115)*ease(.824,.883,v)*max(0,f)
            const stripe=bell((v-.958+.026*u*u)/.018)*nail
            const lunula=bell((v-.861+.009*u*u)/.021)
            const spot=.055*sin(33.7*v+i*13+2.7*u)*cos(7.7*u+v)
            const ashen=.454+.137*pip+.13*dip-.207*line-.127*cuticle-.114*margin-.038*pad+.034*f+spot
            const plate=.34+.236*lunula+.084*u*u-.059*fissure+.041*sin(18*u+i+dir)
            this.tone(id,max(.043,mix(ashen,plate,nail)+.281*stripe),.074*i+.021*u,.15+.124*v)
            const next=(j+1)%n
            const lo=origin+k*n
            this.connect(k?lo-n+j:root(j),k?lo-n+next:root(next),id,lo+next)
          }
        }
      }
    }
  }
}
