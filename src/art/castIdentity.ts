import {
  BufferGeometry,Float32BufferAttribute,SkinnedMesh,Uint16BufferAttribute,Uint8BufferAttribute,
  Vector3,type Material,type Skeleton,type Matrix4
} from 'three'
import {postalCoat} from './postalCoat'

/** One indexed skin per adult, in the bind space of cast.glb. Collars,
 * buckles, hair, straps and tools follow the same joints as the body.
 * The final column is a character's dominant arm, not handedness of the
 * player. Timing and finger contact are determined separately in Player. */
export const role=[
  ['Lea','chiavi e spolverino',-.74,.136,1],
  ['Dario','occhiali da saldatura e cuoio',.68,.083,-1],
  ['Nora','fascia e treccia',-.32,.097,-1],
  ['Ivo','bendaggio e camice annodato',-.76,.203,1],
  ['Ada','fazzoletto e mantellina',.81,.171,1],
  ['Rami','cappello e bisaccia',-.23,.074,-1],
  ['Elia','gilet e manicotti',.28,.162,-1],
  ['Mina','stola e ricci',-.51,.123,1],
  ['Vera','cuffia e camice chirurgico',-.19,.092,-1],
  ['Teo','cuffie e cavo',.39,.097,1],
  ['Lia','cappuccio e bombole',-.41,.126,-1],
  ['Bruno','grembiule e colletto',.87,.184,-1],
  ['Siro','spalla fasciata e casacca',-.36,.167,1],
  ['Alma','fermaglio e cardigan',-.55,.153,1],
  ['Corridore','cappuccio abbassato',.18,.081,-1],
  ['Matilde','berretto di servizio e mantella a doppio petto',-.34,.129,1],
] as const

const {PI,sin,cos,abs,min,max,exp}=Math
const TAU=2*PI
const clip=(x:number)=>max(0,min(1,x))
const bell=(x:number)=>exp(-x*x)
const lerp=(a:number,b:number,w:number)=>a+(b-a)*w
const wool=11, hide=12, glass=13, silver=14, cotton=15, rubber=16
const metal=6, hair=5, head='head',torso='torso',waist='pelvis',rib='ribcage'
type V=[number,number,number]
type R=[number,number,number,number]
type Sample=(u:number,v:number)=>[V,number]
const D=[-1,1]
const shoulder=(side:number)=>side<0?'upperR':'upperL'

export class Pattern{
  readonly positions:number[]=[]
  readonly layer:number[]=[]
  readonly uv:number[]=[]
  readonly digits:number[]=[]
  readonly bounds:number[]=[]
  readonly weights:number[]=[]
  readonly triangles:number[]=[]
  private readonly curved:[number,number,number,number][]=[]
  private readonly joints:Record<string,number>={}
  constructor(private readonly rig:Skeleton){
    rig.bones.forEach((b,i)=>this.joints[b.name]=i)
  }
  grid(n:number,m:number,material:number,bone:string,sample:Sample){
    const base=this.positions.length/3
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const u=i/n,v=j/m
      const [[x,y,z],value]=sample(u,v)
      this.positions.push(x,y,z)
      this.layer.push(material,max(0,min(255,Math.round(value*127))))
      this.uv.push(u,v)
      this.digits.push(material===hair?-2:0,bone==='mail'?2:bone==='knit'?3:0)
      let a=this.joints[bone],b=0,k=0
      if(bone==='knit'){
        a=this.joints.ribcage
        b=this.joints.cervical
        k=v*v*(3-2*v)*.88
      }
      if(bone===torso||bone==='skirt'||bone==='mail'||bone==='gown'){
        a=this.joints.pelvis
        b=this.joints.ribcage
        k=clip((y-1.009)/.226)
        if(bone==='gown'&&y<1){
          // Both white coats split down the front. Lift each flap with
          // its own femur, including its inside edge. Ease the flank into
          // the fixed seat to keep the back seam closed during a stride.
          const wrap=clip((z+.14)/.225)
          b=this.joints[x<0?'thighR':'thighL']
          k=clip((1-y)/.18)*wrap*wrap*(3-2*wrap)
        }else if((bone==='skirt'||bone==='mail')&&y<.943){
          // Spread the hem across both moving thighs. Keep the centre
          // pleat on the pelvis so a stride never swaps the side weights.
          b=this.joints[x<0?'thighR':'thighL']
          k=.95*clip((.943-y)/.254)*clip(abs(x)/.074)
        }
        if(y>1.34){
          const arm=bone==='mail'?clip((y-1.34)/.056):1
          a=this.joints.ribcage
          b=this.joints[x<0?'clavicleR':'clavicleL']
          k=arm*clip((abs(x)-.055)/.124)
        }
      }
      if(a===undefined)throw Error('Giunto mancante '+bone)
      this.bounds.push(a,b,0,0)
      this.weights.push(1-k,k,0,0)
      if(i<n&&j<m){
        const h=base+j*(n+1)+i
        this.triangles.push(h,h+1,h+n+1,h+n+1,h+1,h+n+2)
      }
    }
  }
  // Loft around local Y. The point at zero degrees faces the camera
  // before the body is placed. Arc length serves as seam coordinate.
  oval(at:V,size:V,mat:number,bone:string,value=1,n=10,m=6){
    this.grid(n,m,mat,bone,(u,v)=>{
      const a=(u===1?0:u)*TAU,b=(v-.5)*PI
      if(mat===glass)this.curved.push([this.positions.length/3,sin(a)*cos(b)/size[0],sin(b)/size[1],cos(a)*cos(b)/size[2]])
      return [[at[0]+size[0]*sin(a)*cos(b),at[1]+size[1]*sin(b),at[2]+size[2]*cos(a)*cos(b)],value*(.86+.21*v)]
    })
  }
  path(points:R[],mat:number,bone:string,value=1,n=6){
    // Transport the transverse axis across bends so loops never fold back.
    const tangents=points.map((_,i)=>{
      const a=points[max(i-1,0)],b=points[min(points.length-1,i+1)]
      return new Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize()
    })
    let last=abs(tangents[0].x)<.72?new Vector3(1,0,0):new Vector3(0,0,1)
    const basis=tangents.map(t=>{
      const x=last.clone().addScaledVector(t,-last.dot(t)).normalize()
      last=x
      return [x,t.clone().cross(x)]
    })
    this.grid(n,points.length-1,mat,bone,(u,v)=>{
      const j=Math.round(v*(points.length-1)),p=points[j],[a,b]=basis[j]
      const x=p[3]*cos(u*TAU),z=p[3]*sin(u*TAU)
      return [[p[0]+a.x*x+b.x*z,p[1]+a.y*x+b.y*z,p[2]+a.z*x+b.z*z],value]
    })
  }
  ring(at:V,rx:number,ry:number,width:number,mat:number,bone:string,value=1,n=16){
    // A transported frame can twist or split where a closed loop meets
    // itself. Use the exact ellipse normal at both sides of the UV cut.
    this.grid(5,n,mat,bone,(u,v)=>{
      const a=(v===1?0:v)*TAU,b=(u===1?0:u)*TAU
      const k=cos(b)/Math.hypot(ry*sin(a),rx*cos(a))
      const x=k*ry*sin(a),y=k*rx*cos(a),z=sin(b)
      this.curved.push([this.positions.length/3,x,y,z])
      return [[at[0]+rx*sin(a)+width*x,at[1]+ry*cos(a)+width*y,at[2]+width*z],value]
    })
  }
  fit(material:Material,bind:Matrix4,actor:number){
    const g=new BufferGeometry()
    g.setIndex(this.triangles)
    g.setAttribute('position',new Float32BufferAttribute(this.positions,3))
    g.setAttribute('_cloth',new Uint8BufferAttribute(this.layer,2))
    g.setAttribute('uv',new Float32BufferAttribute(this.uv,2))
    g.setAttribute('finger',new Float32BufferAttribute(this.digits,2))
    g.setAttribute('skinIndex',new Uint16BufferAttribute(this.bounds,4))
    g.setAttribute('skinWeight',new Float32BufferAttribute(this.weights,4))
    g.computeVertexNormals()
    for(const [i,x,y,z] of this.curved){
      const k=1/Math.hypot(x,y,z)
      g.attributes.normal.setXYZ(i,x*k,y*k,z*k)
    }
    const result=new SkinnedMesh(g,material)
    result.name='Abito_'+role[actor][0]
    result.bind(this.rig,bind)
    return result
  }
}

// Radii and eccentricity of the underlying forehead, crown and occiput.
const skull=[
  [1.579,.06,.073,.028],[1.611,.067,.083,.022],[1.649,.075,.088,.018],
  [1.693,.076,.092,.012],[1.718,.077,.099,.009],[1.743,.074,.096,.006],
  [1.763,.067,.086,.005],[1.778,.053,.07,.004],[1.79,.035,.047,.004],[1.795,.001,.005,.004]
]
function skullAt(y:number){
  const n=skull.findIndex(a=>a[0]>y)
  if(n<0)return skull.at(-1)!
  if(n===0)return skull[0]
  const a=skull[n-1],b=skull[n]
  return a.map((v,k)=>lerp(v,b[k],(y-a[0])/(b[0]-a[0])))
}
// A lock has a convex wet side and a narrower return beneath it. Transport
// its section around the bend, rather than turning a flat card to the eye.
// v follows the fibres from root to tip. The head bone, draw and material
// are shared with the actor's existing clothing.
function lock(g:Pattern,path:R[],tone:number,steps=6,fullness=.37,mat=hair,n=4){
  const sections=Array.from({length:steps+1},(_,j)=>{
    const t=j/steps*(path.length-1)
    const i=min(path.length-2,Math.floor(t)),p=t-i
    const a=path[max(i-1,0)],b=path[i],c=path[i+1],d=path[min(path.length-1,i+2)]
    const at=(k:number)=>b[k]+.5*p*(c[k]-a[k]+p*(2*a[k]-5*b[k]+4*c[k]-d[k]+p*(3*(b[k]-c[k])+d[k]-a[k])))
    return {p:new Vector3(at(0),at(1),at(2)),r:lerp(b[3],c[3],p)}
  })
  const seed=sections[1].p
  let last=new Vector3(seed.x,max(0,seed.y-1.719)*1.17,seed.z-.008).normalize()
  const profile=sections.map(({p,r},i)=>{
    const t=sections[min(i+1,steps)].p.clone().sub(sections[max(i-1,0)].p).normalize()
    const axis=t.clone().cross(last)
    if(axis.lengthSq()<.0001)axis.crossVectors(t,abs(t.x)<.8?new Vector3(1,0,0):new Vector3(0,0,1))
    axis.normalize()
    last=axis.clone().cross(t)
    return {p,r,axis,norm:last}
  })
  g.grid(n,steps,mat,head,(u,v)=>{
    const {p,r,axis,norm}=profile[Math.round(steps*v)]
    const a=TAU*(u-.5),f=cos(a)
    const spread=r*sin(a),rise=r*fullness*f
    const x=p.x+axis.x*spread+norm.x*rise
    const y=p.y+axis.y*spread+norm.y*rise
    const z=p.z+axis.z*spread+norm.z*rise
    // At the crown a transported section may turn edge-on as the
    // centreline bends towards the nape. Comb the whole arc around a
    // convex outer envelope, leaving the tips free below the temple.
    const d=Math.hypot(x/.085,(y-1.687)/.117,(z-.009)/.106)
    const blend=clip((y-1.683)/.062)
    const w=d>1?lerp(1,(1+.067*Math.tanh((d-1)/.067))/d,blend*blend*(3-2*blend)):1
    return [[x*w,1.687+(y-1.687)*w,.009+(z-.009)*w],
      tone*(.8+.41*f+.19*sin(4.6*v+tone*8)+.145*v)]
  })
}

// The fringe is cut away over the temples. Offset the part, then direct
// the volume towards the knot, plait or occiput. A separate thinning
// profile exposes the scalp of the older survivors.
function hairline(g:Pattern,id:number){
  const grey=id===3||id===6||id===11
  const long=id===0||id===2||id===7||id===13
  const sweep=id===0?.37:id===2?-.24:id===13?-.29:.25*sin(id*2.9)
  const combed=id===0||id===2||id===13
  const volume=grey?.006:id===7?.019:.008
  g.grid(long?32:29,9,grey?silver:hair,head,(u,v)=>{
    const a=TAU*u+sweep*(.49-v)
    const x=sin(a),z=cos(a),rear=clip(-z*1.25)
    const edge=sin(a*7+id)+.48*cos(12*a-id)
    const ear=bell((z-.031)/.319)
    const thin=grey?1:.27
    const recess=.029*thin*bell((abs(x)-.615)/.276)*max(0,z)
    const nape=id===7?.075:id===13?.097:long?.052:.041
    const notch=combed?(.011+.009*bell((x-sweep)/.21))*max(z,0):0
    const low=1.665+.063*max(z,0)+.022*ear-nape*rear+recess+.004*edge+sweep*x*.032+notch
    const h=lerp(low,1.795,sin(v*PI*.5))
    const [,rx,rz,cz]=skullAt(h)
    const ridge=sin(9*a+3.1*v+id)+.65*cos(14*a-4.1*v)
    const worn=id===3||id===11?clip((.28-z)*4)*(1-clip((h-1.715)*21)):1
    const roll=combed?clip(v*3.15)**.86:clip(v*9)
    const width=(volume+.0027*ridge)*(1+.17*x)*roll*clip((1-v)*5)
    const extra=worn*(width+.0045)-.0039
    const hPart=bell((rx*x-sweep*.071)/.011)*clip((h-1.712)/.045)
    const side=sin(PI*v)*sweep*.012
    const crown=1-.977*clip((v-.93)/.07)
    return [[x*(rx+extra)*crown+side,h+v*(.004+volume)*worn-.004*hPart-.006*(1-worn),
      cz+z*(rz+extra)*crown-.009*rear*(1-v)],.864+.146*ridge+.09*x-.201*hPart]
  })
}

// Short cuts still have a direction at the part, a thin irregular nape
// and separate blades of hair in front of the ear.
function crop(g:Pattern,id:number){
  const silvering=id===6||id===3||id===11,mat=silvering?silver:hair
  const d=id===12||id===3?-1:1
  if(id!==3&&id!==11)for(let i=0;i<6;i++){
    const u=i/5,peak=id===12?.014:id===9?.009:.004
    const drift=.016*sin(i*3.23+id)
    const x=d*(.048-.067*u)
    lock(g,[[d*.022,1.784,.017+.024*u,.005],[x+.013*d,1.77+.009*u+peak,.036+.024*u,.016],
      [x-.024*d,1.767-.031*u,.071+.024*u,.014],
      [x-.039*d,1.74-.024*u+drift,.091-.018*u,.00058]],.82+.126*(i%3),5,.44,mat)
  }
  for(const sign of D)for(let j=0;j<3;j++){
    const w=j/2
    const z=.036-.089*w
    if(id===3&&j===0)continue
    lock(g,[[sign*.054,1.735,z,.004],[sign*(.071-.004*w),1.704,z+.006,.0065],
      [sign*(.075-.008*w),1.676-.021*w,z,.0054],
      [sign*(.078-.011*w),1.655-.029*w+.009*sin(j+id),z-.007,.00027]],.837+.181*w,4,.288,mat)
  }
  for(let i=0;i<5;i++){
    const x=.023*(i-2)
    lock(g,[[x,1.708,-.061,.012],[x*.98,1.667,-.078+.011*abs(i-2),.014],
      [x*.95+d*.007,1.622+.012*sin(17*i+id),-.058+.01*abs(i-2),.0008]],.865+.073*i,3,.38,mat)
  }
}

// Front-facing wisps stay to either side of the eye apertures. One loose
// lock falls in front of the ear, the other is pinned back behind it.
function temples(g:Pattern,id:number){
  const sign=id===0||id===7?-1:1
  for(const d of D){
    for(let i=0;i<3;i++){
      const side=d===sign
      const end=(side?1.586:1.623)+(side?.022:.014)*i+.007*sin(id+d*i)
      const z=side?.066:.044
      const x=d*(.072+.0083*i)
      lock(g,[[d*.053,1.744,.044,.007],[d*(.074+.003*i),1.717,.057-.008*i,.0063-.001*i],
        [d*(.076+.004*i),1.672,z-.01*i,.0041],
        [x,lerp(1.671,end,.6),z+.005-.01*i,.0026],
        [x-d*.008,end,z-.008*i,.00024]],i===0?1.38:.79+.129*i,6,.45)
    }
  }
}

// The damp fringe is combed across the real section of the forehead.
// Each row gives the meridian at root, bend and end, their three heights
// in mm, the half-width of the ribbon and the clearance at the bend.
// Root directions diverge at the part rather than sharing a single point.
const fringe={
  0:[
    [.58,-.38,-1.34,1782,1776,1691,15,14],
    [.49,-.19,-1.16,1777,1752,1658,12,16],
    [.43,-.11,-.89,1767,1731,1686,11,12],
    [.36,-.4,-.79,1762,1719,1669,5,14],
    [.33,.09,-.48,1757,1726,1701,4,11],
    [.49,.93,1.52,1781,1757,1686,13,12],
    [.39,.73,1.27,1768,1749,1668,10,14],
    [.42,.59,.88,1753,1733,1708,4,10],
    [.31,-.23,-.27,1749,1714,1697,2.2,9],
    [-.14,-.94,-1.06,1775,1741,1621,2.8,14],
  ],
  2:[
    [-.26,-.95,-1.43,1776,1777,1688,13,12],
    [-.31,-.83,-1.2,1775,1743,1674,11,13],
    [-.32,-.56,-.92,1762,1742,1683,6,9],
    [-.21,-.57,-.42,1751,1736,1715,3,11],
    [-.26,.56,1.48,1783,1789,1691,16,14],
    [-.23,.81,1.15,1778,1764,1657,11,17],
    [-.18,.45,.97,1771,1748,1638,8,15],
    [-.19,.67,.67,1768,1725,1689,5,13],
    [-.17,.029,.16,1754,1744,1712,4,10],
    [.21,.86,.89,1748,1722,1656,2.3,17],
  ],
  13:[
    [-.5,-1.14,-1.78,1778,1757,1693,14,12],
    [-.34,-.88,-1.48,1767,1731,1691,11,15],
    [-.31,-.61,-1.26,1756,1728,1681,8,11],
    [-.36,-.51,-.75,1746,1728,1708,3,9],
    [-.42,.84,1.45,1782,1791,1664,16,16],
    [-.34,.31,1.08,1775,1748,1648,14,14],
    [-.29,.53,.9,1767,1736,1675,9,16],
    [-.23,.01,.46,1756,1724,1698,6,12],
    [-.19,.23,.17,1744,1715,1706,3,9],
    [.41,1.19,.79,1742,1691,1638,3.8,16],
  ],
} as const
function swept(g:Pattern,id:0|2|13){
  const part=id===0?.026:id===2?-.018:-.021
  for(const [j,flow] of fringe[id].entries()){
    const [a,b,c,h0,h1,h2,width,relief]=flow
    const steps=width<5?6:8
    const path:R[]=[]
    for(let i=0;i<=steps;i++){
      const t=i/steps,s=1-t,wave=sin(PI*t)
      const theta=s*s*a+2*s*t*b+t*t*c+.063*sin(t*TAU+j)*wave
      const y=(s*s*h0+2*s*t*h1+t*t*h2)*.001
      const [,rx,rz,cz]=skullAt(y)
      const lift=.001*(relief*clip(3.2*t)+2.7*sin(t*TAU+j)*wave-2.1*s*s)
      const r=.00019+.001*width*(.23+.82*wave**.68)*(1-t**2.1)
      path.push([(rx+lift)*sin(theta),y,cz+(rz+lift)*cos(theta),r])
    }
    lock(g,path,.94+.17*cos(3.2*j+id),steps,.29+.053*sin(j))
  }
  // Alternate broad masses and narrower flyaways as they turn over the
  // occiput. A swept style gathers towards the same anchor behind the ear.
  for(const sign of D)for(let j=0;j<4;j++){
    const q=j/3
    const x=sign
    const end=id===0?1.673:id===2?1.62:1.604+.017*sin(7*j+x)
    lock(g,[[part*.5,1.785,.032-.051*q,.008],
      [x*(.038-.022*q),1.793+.002*q,.033-.062*q,.014],
      [x*(.08-.037*q),1.747+.022*q,.014-.088*q,.017],
      [x*(.082-.033*q),1.698+.028*q,-.035-.054*q,.013],
      [x*(.019+.019*q),end+.021*q,id===13?-.079:-.096,.0014]],.966+.229*sin(j*4.3+id+sign),7,.36)
  }
  for(const side of D)lock(g,[[side*.049,1.679,-.049,.011],[side*.071,1.65,-.058,.01],
    [side*.055,1.602,-.065,.007],[side*.027,1.584+.01*side,-.052,.0004]],.963,4,.36)
}

// Lea coils the collected lengths into a low wet knot, with the pin
// entering and leaving the volume instead of lying over an oval.
function chignon(g:Pattern){
  for(let turn=0;turn<3;turn++){
    const path:R[]=[]
    for(let j=0;j<=11;j++){
      const t=j/11,a=t*TAU*1.14+turn*TAU/3
      const r=.012+.03*sin(PI*t)+.0027*cos(a*3+turn)
      const y=1.682+.003*turn+r*sin(a)
      const z=-.074-.049*sin(PI*t)-.004*cos(3*a)
      path.push([.008+r*cos(a),y,z,.009+.011*sin(PI*t)])
    }
    lock(g,path,.879+turn*.18,18,.735,hair,5)
  }
  for(const sign of D){
    lock(g,[[.012,1.662,-.1,.005],[sign*.034,1.641,-.106,.004],
      [sign*.047,1.612,-.082,.0026],[sign*.039,1.58+.017*sign,-.063,.0003]],1.186,5,.46)
  }
  g.path([[-.055,1.717,-.118,.002],[.018,1.682,-.117,.0031],[.069,1.659,-.114,.0016]],metal,head,1.57,5)
  g.ring([-.047,1.714,-.117],.012,.006,.0017,metal,head,1.46,8)
}

function plait(g:Pattern){
  // Three alternating passes. Double frequency in depth brings the
  // outgoing strip over the crossing while the other passes beneath it.
  for(let j=0;j<3;j++){
    const path:R[]=[]
    for(let k=0;k<=24;k++){
      const t=k/24,a=TAU*(j/3+1.79*t)
      const w=1-.5*t
      path.push([.014*t+.0185*w*sin(a),1.682-.153*t,
        -.082-.048*t-.0124*w*sin(2*a),.0154*w])
    }
    lock(g,path,.83+.17*j,24,.785)
    lock(g,[[.012,1.546,-.124,.006],[.019,1.523,-.131,.007],
      [.012+(j-1)*.012,1.494+.006*j,-.14,.0003]],.846+.169*j,4,.493)
  }
  g.path([[.011,1.548,-.127,.018],[.012,1.537,-.128,.019]],cotton,head,1.34,9)
}

function waves(g:Pattern){
  // Alternating clumps follow the curve behind the ear, then separate
  // under the occiput. The lighter tips twist in loose S-curves.
  for(let j=-6;j<=6;j++){
    const x=.013*j,f=abs(j)/6,phase=j*1.72
    const end=1.542+.022*sin(j*3.59)+.035*f
    const path:R[]=[]
    for(let i=0;i<=8;i++){
      const t=i/8,arch=sin(PI*t),curl=sin(phase+t*8.9)
      const width=.018+.004*cos(phase)
      const y=lerp(1.751+.008*sin(j),end,t)
      const rise=clip(t*2.9)
      const z=-.061-.043*rise+.036*f*f+.009*cos(phase*.68+t*8)*arch+.009*t*t
      const drift=.011*sin(6.7*t)+.007*curl
      path.push([x*(.53+.47*rise)+drift*rise,y,z,
        .00033+width*(.45+.53*rise)*(1-t**2.5)*(.98+.145*curl)])
    }
    lock(g,path,.932+.192*sin(8*j),8,.445)
  }
  g.path([[-.092,1.705,.028,.002],[-.086,1.715,-.034,.004]],metal,head,1.5)
}

function ringlets(g:Pattern){
  for(let j=0;j<22;j++){
    const a=TAU*j/22+.12,forward=cos(a)
    const front=clip((forward-.38)/.61)
    const y=1.588+.139*front+.029*abs(sin(a))+.017*cos(3.73*j)
    const path:R[]=[]
    for(let k=0;k<=9;k++){
      const t=k/9
      const curl=TAU*(.972+.263*sin(j*5.2))*t+j*.47
      const theta=a+(.109+.055*sin(j*4.117))*sin(curl)
      const arch=sin(PI*t)
      const r=.056+.043*clip(t*2.91)+.009*cos(curl)
      const z=(r+.016)*cos(theta)+.008
      path.push([r*sin(theta),lerp(1.76,y,t)+.008*arch*cos(curl),z,.0005+.01*(1-t)+.011*arch])
    }
    lock(g,path,.867+.314*sin(a*12),9,.642)
  }
}

function coiffure(g:Pattern,id:number){
  // Flatten the hair under the elastic. Allow for the chord between
  // strap samples, and ease back to full height beyond the two hems.
  if(id===1){
    const depth=.005
    g.grid(42,12,hair,head,(u,v)=>{
      const a=u*TAU,x=sin(a),z=cos(a),back=clip(.68-z)
      const recess=bell((abs(x)-.635)/.244)*max(0,z)
      const low=1.683+.047*max(0,z)-.06*back+.026*recess+.008*sin(3*a+id)+.004*cos(13*a)
      const h=lerp(low,1.795,v)
      const [,rx,rz,cz]=skullAt(h)
      const roll=sin(21*a+v*1.76)+.54*cos(15*a-v*4.83)
      const mass=(depth+.0022*roll)*(1+.18*x)*clip(v*14)*clip((1-v)*9)
      const top=.29*x*mass
      const extra=(mass+.005)-.004
      const X=x*(1.027*rx+extra)+top,Y=h+v*(.005+depth),Z=cz+z*(rz+extra)
      const theta=Math.atan2(X/.089,(Z-.004)/.107)
      const offset=abs(Y-beltHeight(theta,.5))
      const compression=clip((.043-offset)/.012)
      const r=Math.hypot(X/.086,(Z-.004)/.104)
      const k=lerp(1,1/max(1,r),compression)
      return [[X*k,Y,.004+(Z-.004)*k],.96+.157*roll+.13*x]
    })
    return
  }
  if(id===4||id===5||id===8||id===10){
    // Wards with covered hair. Keep Vera's surgical cap tucked in.
    if(id!==8&&id!==10)for(const d of D){
      const x=d*.081
      const end=id===5?1.647:id===4?1.584:1.602
      lock(g,[[d*.053,1.735,.044,.008],[x,1.693,.053,.009],
        [x,1.661,.046,.006],[x-.009,end+.01*d,.062,.00041]],1.139,5,.36)
    }
    return
  }
  hairline(g,id)
  if(id===0||id===2||id===13){
    swept(g,id)
    temples(g,id)
    if(id===0)chignon(g)
    if(id===2)plait(g)
    if(id===13)waves(g)
  }else if(id===7){
    ringlets(g)
    temples(g,id)
  }else crop(g,id)
}
// Safety goggles sit above the eyebrows. Curved gasket, brow strap and
// two sleeved hinges keep them readable against a wet temple in profile.
const beltHeight=(a:number,rise:number)=>1.688+.03*rise+.026*cos(a)+.0024*sin(a*3)-.001*sin(a*4)
function goggles(g:Pattern){
  // A continuous woven belt. Both edges roll over the hair, with a
  // narrower return under compression at the rear of the skull.
  const bands=[[0,-.003,.53],[0,0,.68],[.07,.001,.95],[.16,0,.67],
    [.76,0,.78],[.93,.001,1.08],[1,0,.71],[1,-.003,.49],[.5,-.004,.38],[0,-.003,.53]]
  g.grid(26,bands.length-1,hide,head,(u,v)=>{
    const a=(u===1?0:u)*TAU,z=cos(a)
    const [rise,depth,tone]=bands[Math.round(v*(bands.length-1))]
    return [[(.089+depth)*sin(a),beltHeight(a,rise),.004+(.107+depth)*z],tone]
  })
  for(const d of D){
    const x=.044*d
    g.oval([x,1.725,.093],[.042,.03,.023],rubber,head,.84,14,7)
    g.oval([x,1.725,.114],[.03,.021,.004],glass,head,1,16,6)
    g.ring([x,1.725,.116],.033,.024,.004,metal,head,1.17,20)
    g.ring([x,1.725,.109],.038,.028,.005,rubber,head)
    g.path([[d*.071,1.724,.103,.006],[d*.081,1.717,.078,.01],[d*.083,1.704,.032,.009]],hide,head)
    g.oval([d*.086,1.716,.072],[.005,.009,.009],metal,head,1.52,7,5)
  }
  g.path([[-.013,1.726,.116,.005],[0,1.729,.121,.005],[.013,1.726,.116,.005]],metal,head,1.31)
}

function hat(g:Pattern,id:number){
  const hood=id===10,peak=id===5,chief=id===4
  const cloth=hood?rubber:chief?wool:peak?hide:cotton
  if(hood){
    // Lia's hood is cut high over the eyes and hangs past the nape.
    // The radius depends on physical height, never on distance from
    // the hem. A low hem must still clear both ears and the parietal.
    const shell=(u:number,v:number,tuck=0):V=>{
      const a=TAU*u,x=sin(a),z=cos(a)
      const cut=clip((z-.24)/.438)
      const lip=1.526+.188*cut*cut*(3-2*cut)+.0041*sin(6*a)
      const h=lerp(lip,1.819,1-(1-v)**1.43)
      const top=max(0,(h-1.7)/.119)
      const k=Math.sqrt(max(.000017,1-top*top))
      const neck=clip((1.65-h)/.124)
      const ripple=neck*(.005*cos(11*a+neck)+.0023*sin(7*a-4*neck))
      return [x*k*(.097+ripple+.006*neck+tuck),h,
        .006+z*k*(.114+.01*neck+ripple+tuck)-.01*neck]
    }
    g.grid(36,14,cloth,head,(u,v)=>[shell(u,v),.809+.15*v+.094*cos(18*PI*u+3*v)])
    g.grid(36,3,cloth,head,(u,v)=>[shell(u,.045*v,.0007+.0031*sin(v*PI)),.756+.248*sin(v*PI)])
    return
  }
  g.grid(36,12,cloth,head,(u,v)=>{
    const a=u*TAU,x=sin(a),z=cos(a)
    const cap=(chief?.022:peak?.012:.004)*sin(20*a+.52*v)*sin(PI*v)
    const low=1.666+.068*max(z,0)-.038*max(-z,0)+.017*x
    const radius=sin(PI*.5*(1-v**1.95))
    const y=lerp(low,chief?1.843:1.824,v)
    const width=chief?.119:.102
    const brim=.007*bell((v-.12)/.12)
    return [[x*(width+cap+brim)*radius,y,.008+z*(.121+brim+cap)*radius],.83+.18*v+.141*cos(16*a)]
  })
  if(peak){
    g.grid(22,4,hide,head,(u,v)=>{
      const x=u*2-1
      return [[x*.103,1.724-.027*x*x+.016*v,.026+(.079+.079*v)*Math.sqrt(1-x*x)],.73+.33*v]
    })
    g.oval([0,1.821,.008],[.013,.008,.013],metal,head,1.06,9,5)
  }else{
    g.oval([.009,1.636,-.111],[.039,.025,.023],cloth,head)
    for(const d of D){
      g.path([[.009,1.638,-.111,.014],[.031*d,1.561,-.11,.013],[.048*d,1.516+d*.016,-.11,.004]],cloth,head)
      if(!chief)g.path([[d*.066,1.598,.065,.003],[d*.085,1.651,-.009,.004],[d*.086,1.665,-.083,.004]],cotton,head)
    }
  }
}

// Cross-sections of the shoulder seam and its folded facing. Measurements
// follow the shirt under the coat, before the shoulder slope and skinning.
// The outer edge (u = 0 or 1) is rolled over, then turns back towards the
// nape. The lapels share their vertices with the coat all the way up.
const yoke=[
  // height, half-width, depth, opening, cuff shade
  [1.341,.211,.152,.073,.96],
  [1.379,.218,.143,.081,.97],
  [1.411,.222,.132,.088,1],
  [1.435,.204,.123,.087,1.04],
  [1.455,.171,.112,.081,1.07],
  [1.472,.132,.102,.069,.94],
  [1.482,.107,.096,.061,.86],
  [1.490,.097,.093,.058,.97],
  [1.493,.091,.087,.057,1.13],
  [1.488,.087,.082,.057,.69],
] as const
function facing(id:number,u:number,row:number,n:number):[V,number]{
  const [height,span,depth,opening,shade]=yoke[row]
  const apron=id===3||id===13
  const raised=id===0||id===1||id===4||id===5||id===7||id===10||id===11||id===14
  const pitch=clip((row-4)/4)
  const half=opening+(apron?[.068,.056,.032,.025,.02,.014,.008,.004,.002,.002][row]:
    id===0?.025*(1-pitch):0)
  const a=panelArc(u,half/span)
  const edge=n*min(u,1-u),z=cos(a),x=sin(a)
  const facing=bell((edge-1)/.84),inside=bell(edge/.62)
  const ridge=.0035*sin(a*12+height*4)+.0023*sin(a*7-height*7)
  const fold=(.007*facing-.005*inside+ridge)*(1-.81*pitch)
  const rx=span+fold
  const slope=.032*bell((height-1.45)/.079)*bell((abs(rx*x)-.204)/.064)
  const turn=(raised?.008:-.006)*pitch*(1-.45*max(0,z))
  const y=height-slope+turn+.0024*sin(a*5)*pitch
  return [[rx*x,y,(depth+fold)*z],shade+18*ridge+.17*facing-.23*inside]
}
// More samples near the opening for the rolled edge. Using the same
// spacing from hem to neck keeps its highlight continuous in motion.
function panelArc(u:number,x:number){
  const t=min(u,1-u)*2
  const start=Math.asin(x)
  const a=start+(PI-start)*(.32*t+.68*t**1.46)
  return u<.5?a:TAU-a
}
function collar(g:Pattern,id:number){
  if(!longCoat(id)&&id!==4){
    const textile=id===1?hide:id===10?rubber:id===11?cotton:wool
    // On the shorter jackets the facing seats into the shirt at the
    // clavicles instead of hovering over the chest.
    g.grid(30,6,textile,torso,(u,v)=>{
      const row=Math.round(v*6)
      // Bias-cut neckband tucked into the tunic. End the short facing at
      // the neckline, leaving the full curve of the deltoid in one cloth.
      const [p,shade]=facing(id,u,[5,5,6,7,8,9,9][row],30)
      const curve=.006*Math.cos(u*TAU)-.0025*Math.sin(3*u*TAU)
      const roll=[.78,.965,1,1.015,1,.963,.852][row]
      p[0]*=roll;p[2]*=roll
      p[1]+=curve+[.002,-.006,-.003,.002,.006,.007,-.004][row]
      return [p,row===0||row===6?.54:shade]
    })
  }
  if(id===1||id===4||id===11){
    for(const d of D){
      // The crossed straps close the apron above the lumbar buckle.
      g.grid(4,14,id===11?cotton:hide,torso,(u,v)=>{
        const x=d*(.133-.224*v)+(u-.5)*.045
        const y=1.011+.463*v
        const z=-(.125+.022*sin(PI*v)-.031*(x/.14)**2-.059*v**13)
        return [[x,y,z-.006*d],u===.5?.92:1.34]
      })
      g.oval([d*.115,1.034,-.112],[.013,.011,.004],metal,torso,1.25,8,4)
    }
    g.oval([0,1.293,-.157],[.021,.021,.006],metal,rib,.99)
    g.path([[-.009,1.29,-.163,.003],[.009,1.296,-.163,.003]],rubber,rib)
  }
}
export function longCoat(id:number){return [0,3,5,6,7,8,9,13,14,15].includes(id)}
function outer(g:Pattern,id:number){
  const length=[.237,.035,.118,.292,.081,.104,.083,.301,.265,.103,.023,.099,.063,.17,.025][id]
  const cut=id===0||id===6||id===7||id===13
  const draped=id===8||id===13
  const mat=id===10?rubber:id===3||id===8||id===11||id===13?cotton:
    id===1||id===9?hide:wool
  if(longCoat(id)){
    const cone=.192+role[id][2]*.008
    const apron=id===3||id===13
    const open=apron?.121:id===8?.012:cut?.064:.043
    g.grid(32,22,mat,id===3||id===8?'gown':draped?'skirt':torso,(u,v)=>{
      const row=Math.round(v*22)
      if(row>=13)return facing(id,u,row-13,32)
      const y=lerp(.944-length,yoke[0][0],row/13)
      const belt=bell((y-1.071)/.124),hem=1-clip((y-.91)/.18)
      const chest=clip((y-1.14)/.201)
      const front=apron?.141:id===0?.098:.073
      const gap=lerp(open,front,chest**1.4)
      const a=panelArc(u,gap/(cone+.014-.026*belt)),x=sin(a),z=cos(a)
      const edge=32*min(u,1-u),lip=bell((edge-1)/.84),binding=bell(edge/.62)
      const pleat=.005*sin(a*16+3*y)+.005*sin(a*8+y*5)+.004*bell((y-1.054)/.11)*sin(75*y+3*x)
      const ease=(draped?.045:.021)*hem+.013+.008*cos(4*a)
      const rx=cone+ease-.026*belt+pleat
      const rz=.142+ease-.026*belt+pleat+.007*lip-.005*binding
      const gather=draped?.031*hem*max(0,z):0
      const height=y+.009*sin(7*a)*hem
      // The tied coat needs extra room over the edge of the undershirt.
      const flare=id===3?bell((height-.962)/.097):0
      return [[rx*x*(1+.125*flare),height,rz*z*(z>0?1+.105*flare:1)+gather],.93+19*pleat-.09*z+.17*lip-.23*binding]
    })
  }
  if([0,1,2,4,5,6,9,10,11,14].includes(id)){
    const belt=id===11?cotton:id===10?rubber:hide
    const sx=longCoat(id)?.196:id===1||id===4||id===11?.187:.175
    const sz=longCoat(id)?.149:id===2?.145:id===1||id===4||id===11?.14:.127
    g.grid(25,6,belt,torso,(u,v)=>{
      const a=TAU*u,t=sin(a),y=1.022+.044*v+.009*t
      const roll=.012*(1-sin(PI*v)**.47)
      return [[(sx-roll)*t,y,(sz-roll)*cos(a)],.81+.24*cos(v*2*PI)]
    })
    g.oval([0,1.044,-sz],[.036,.018,.006],metal,torso,1.16,9,5)
    if(id===1||id===6||id===9){
      g.oval([-.118,1.026,-.125],[.07,.077,.034],hide,waist,1.31)
      g.path([[-.175,1.045,-.143,.007],[-.117,1.039,-.159,.008],[-.071,1.045,-.15,.009]],wool,waist,.831)
      g.oval([-.113,1.016,-.161],[.007,.007,.003],metal,waist,1.41,7,4)
    }
  }
}
// Practical gear seen from behind. Each object has a visible line of
// attachment, fixed to a bone or fed into a waist loop.
function trade(g:Pattern,id:number){
  switch(id){
    case 0:{
      // Keys on a short cord just below the belt at the right hip.
      g.path([[-.17,1.049,-.092,.009],[-.188,.975,-.123,.008],[-.168,.908,-.135,.006]],hide,waist)
      g.ring([-.169,.887,-.138],.032,.04,.005,metal,waist,1.38)
      for(let j=0;j<4;j++){
        const x=-.19+.016*j,b=.771+.023*sin(j*4)
        g.path([[x,.856,-.14,.005],[x-.014,b,-.151,.005],[x+.004,b,-.151,.007]],metal,waist,1.5)
      }
      break
    }
    case 1:goggles(g);break
    case 2:
      for(const d of D){
        g.grid(12,2,cotton,shoulder(d),(u,v)=>[[d*.207+.069*sin(TAU*u),1.263+.038*v,-.016+.084*cos(TAU*u)],1.26])
      }
      break
    case 3:
      // Separate depths follow the order of the two wraps. Crossing
      // heights no longer place two layers in the very same plane.
      for(let j=0;j<2;j++)g.grid(32,4,cotton,head,(u,v)=>{
        const a=u*TAU,x=sin(a),z=cos(a)
        const roll=j*.0043+.0011*sin(v*PI)
        const lift=.022*x*(j?1:-1)+.0018*sin(6*a+v*1.41)
        return [[(.084+roll)*x,1.696+.037*v+lift,.009+(.106+roll)*z],
          .68+.193*j+.095*sin(v*PI)+.061*cos(9*a)]
      })
      for(const d of D)g.path([[0,1.335,-.148,.008],[d*.039,1.324,-.166,.01],[d*.056,1.268,-.164,.007]],cotton,rib)
      break
    case 4:{
      // Ada's cape has its own neckline. It stops just outside the
      // crossed apron straps, with the longer part over her back.
      const cape=[
        [1.315,.286,.179,.172],[1.319,.293,.183,.172],
        [1.364,.294,.176,.162],[1.411,.257,.16,.149],
        [1.443,.217,.138,.134],[1.463,.175,.119,.121],
        [1.481,.128,.107,.099],[1.492,.098,.094,.069],
        [1.486,.088,.085,.064],
      ]
      g.grid(30,8,hide,torso,(u,v)=>{
        const [h,r,depth,gap]=cape[Math.round(v*8)]
        const a=panelArc(u,gap/r),t=sin(a),z=cos(a)
        const cast=.004*sin(12*a+2*v)+.002*sin(4*a-6*v)
        const fall=.064*max(0,z)**2*(1-v)+.006*cos(6*a)*(1-v)
        return [[(r+cast)*t,h+fall,(depth+cast)*z],.76+.15*v+.1*cos(10*a)+8*cast]
      })
      break
    }
    case 7:
      for(const d of D)g.grid(4,11,wool,torso,(u,v)=>{
        const x=d*(.087+(u-.5)*.064+.019*sin(5*v))
        return [[x,.797+.677*v,.161-.077*v**10+.009*sin(u*PI)],.53+.15*cos(10*u)]
      })
      for(const d of D)g.grid(5,14,cotton,torso,(u,v)=>{
        const x=d*(.097+(u-.5)*.064+.017*sin(6*v))
        return [[x,.872+.602*v,-.158+.061*v**10+.006*sin(12*u)],.82+.14*cos(TAU*u)]
      })
      break
    case 8:
      for(const y of [1.046,1.339]){
        g.ring([.021,y,-.172],.027,.014,.005,cotton,torso)
        g.path([[.011,y,-.17,.007],[-.024,y-.111,-.164,.009],[.015,y-.176,-.165,.006]],cotton,torso)
      }
      break
    case 9:
      g.path([[.156,1.061,.102,.013],[.111,1.184,.159,.016],[.045,1.265,.181,.015],
        [-.058,1.355,.177,.016],[-.103,1.42,.147,.015],[-.128,1.46,.096,.015],
        [-.128,1.481,.02,.018],[-.114,1.445,-.113,.013],[-.073,1.263,-.169,.014]],rubber,torso)
      for(let j=0;j<3;j++)g.oval([.072+.019*j,1.235-.021*j,.189-.008*j],[.021,.013,.012],
        j===1?rubber:metal,torso,1.32,7,4)
      for(const d of D){
        g.oval([d*.092,1.654,.003],[.027,.047,.039],rubber,head)
        g.oval([d*.11,1.655,.003],[.014,.033,.026],metal,head,.82)
      }
      g.path([[-.093,1.68,0,.009],[-.083,1.758,0,.009],[-.041,1.806,.005,.009],[0,1.815,.005,.012],[.056,1.791,.005,.009],[.084,1.748,0,.009],[.092,1.681,0,.009]],rubber,head)
      for(let j=0;j<3;j++)g.ring([-.045,1.104,-.158-j*.017],.119,.143,.011,rubber,torso,.89+j*.06,24)
      g.path([[-.073,1.27,-.127,.012],[-.064,1.241,-.196,.012],[-.055,1.177,-.187,.012]],cotton,torso)
      break
    case 10:
      for(const d of D){
        g.oval([d*.094,1.382,-.147],[.037,.04,.036],metal,rib,.92)
        g.path([[d*.094,1.395,-.161,.013],[d*.162,1.404,-.116,.016],[d*.144,1.445,-.022,.013],[d*.091,1.391,.124,.012]],rubber,rib)
        for(const y of [1.184,1.318])g.grid(12,2,rubber,rib,(u,v)=>[[d*.096+.091*sin(TAU*u),y+.026*v,-.15+.096*cos(TAU*u)],1.1])
      }
      break
    case 12:
      for(let j=0;j<3;j++)g.grid(17,2,cotton,'upperL',(u,v)=>[[.21+.068*sin(TAU*u),1.174+.03*j+.035*v+.012*sin(TAU*u+j),-.017+.08*cos(TAU*u)],.74+.11*j])
      g.path([[-.084,1.463,.086,.015],[-.143,1.393,.129,.016],[-.066,1.258,.151,.015],[.088,1.18,.128,.018]],cotton,torso)
      break
    case 13:
      for(const d of D)g.path([[d*.076,1.483,0,.016],[d*.107,1.432,-.092,.026],[d*.071,1.311,-.145,.021],[0,1.261,-.168,.019]],wool,rib)
      break
    case 14:
      g.oval([0,1.37,-.112],[.132,.101,.092],wool,rib,.76)
      break
  }
}

export function tailored(id:number,rig:Skeleton,mat:Material,bind:Matrix4){
  const pattern=new Pattern(rig)
  if(id===15){
    // A tilted postal kepi. Shape the crown around T07 rather than
    // pushing the narrower standard issue visor through her brow.
    const lip=(a:number)=>1.755-.021*sin(a)-.056*(1-cos(a))
    pattern.grid(52,13,wool,head,(u,v)=>{
      const a=u*TAU
      const taper=Math.sqrt(1-Math.pow(v,4))
      const dent=.009*bell((v-.67)/.33)*cos(3*a-.16)
      const k=taper*(1+dent*7+.052*sin(PI*v)+.012*sin(12*a+2*v))
      return [[k*.107*sin(a)-.014*v,lerp(lip(a),1.832-.012*sin(a)*(1-v),v),.007+.131*k*cos(a)-.024*v],.64+.196*v+.072*cos(11*a+v*3)]
    })
    for(const seam of [0,1,2]){
      pattern.grid(56,5,seam===1?hide:wool,head,(u,v)=>{
        const a=u*TAU,r=1.018+.016*sin(v*PI)
        const y=seam===1?.021*v:(seam===0?-.003:.02)+v*.004
        return [[.109*r*sin(a),lip(a)+y,.007+.134*r*cos(a)],seam===1?.39+.13*v:.73+.32*sin(PI*v)]
      })
    }
    pattern.grid(42,8,hide,head,(u,v)=>{
      const a=(u-.5)*2.65
      const l=.141+.048*sin(v*PI*.52)*bell(a/.84)
      return [[.112*sin(a),lip(a)+.002-.014*v+.005*v*v,.007+cos(a)*l],.5+.22*v+.13*bell((v-.89)/.07)]
    })
    pattern.oval([0,1.617,-.095],[.068,.064,.043],hair,head,.74,22,10)
    pattern.oval([0,1.766,.15],[.016,.011,.003],silver,head,.72,18,8)
    pattern.ring([0,1.766,.154],.015,.01,.0018,metal,head)
    postalCoat(pattern)
    return pattern.fit(mat,bind,id)
  }
  coiffure(pattern,id)
  if([4,5,8,10].includes(id))hat(pattern,id)
  collar(pattern,id)
  outer(pattern,id)
  trade(pattern,id)
  return pattern.fit(mat,bind,id)
}
