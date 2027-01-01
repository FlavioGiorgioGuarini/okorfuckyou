import {
  BufferGeometry,Float32BufferAttribute,SkinnedMesh,Uint16BufferAttribute,Uint8BufferAttribute,
  Vector3,type Material,type Skeleton,type Matrix4
} from 'three'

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
const sleeve=(side:number)=>side<0?'elbowR':'elbowL'

class Pattern{
  readonly positions:number[]=[]
  readonly layer:number[]=[]
  readonly uv:number[]=[]
  readonly digits:number[]=[]
  readonly bounds:number[]=[]
  readonly weights:number[]=[]
  readonly triangles:number[]=[]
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
      this.digits.push(material===hair?-2:0,0)
      let a=this.joints[bone],b=0,k=0
      if(bone===torso||bone==='skirt'){
        a=this.joints.pelvis
        b=this.joints.ribcage
        k=clip((y-1.009)/.226)
        if(bone==='skirt'&&y<.943){
          // Spread the hem across both moving thighs. Keep the centre
          // pleat on the pelvis so a stride never swaps the side weights.
          b=this.joints[x<0?'thighR':'thighL']
          k=.95*clip((.943-y)/.254)*clip(abs(x)/.074)
        }
        if(y>1.34){
          a=this.joints.ribcage
          b=this.joints[x<0?'clavicleR':'clavicleL']
          k=clip((abs(x)-.055)/.124)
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
      const a=u*TAU,b=(v-.5)*PI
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
    this.path(Array.from({length:n+1},(_,i):R=>[at[0]+rx*sin(TAU*i/n),at[1]+ry*cos(TAU*i/n),at[2],width]),mat,bone,value,5)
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
function coiffure(g:Pattern,id:number){
  const sleeping=id===3||id===11
  const capped=id===4||id===5||id===8||id===10
  const long=id===0||id===2||id===7||id===13
  const depth=long?.017:id===1?.005:id===6?.006:.012
  if(!capped){
    g.grid(42,12,id===6||sleeping?silver:hair,head,(u,v)=>{
      const a=u*TAU,x=sin(a),z=cos(a),back=clip(.68-z)
      // Hair thins above Dario's and Elia's temples. The hairline
      // starts under the skin, peels off above the lobes and curls back.
      const recess=(id===1||id===6||sleeping?1:.27)*bell((abs(x)-.635)/.244)*max(0,z)
      const low=1.683+.047*max(0,z)-.06*back+.026*recess+.008*sin(3*a+id)+.004*cos(13*a)
      const h=lerp(low,1.795,v)
      const [,rx,rz,cz]=skullAt(h)
      const roll=sin(21*a+v*1.76)+.54*cos(15*a-v*4.83)
      const mass=(depth+.0022*roll)*(1+.18*x)*clip(v*14)*clip((1-v)*9)
      const worn=sleeping?clip((.28-z)*4)*(1-clip((h-1.715)*21)):1
      const drape=.021*longWeight(id)*back*(1-v)
      const top=.29*x*mass
      const extra=worn*(mass+.005)-.004
      return [[x*(1.027*rx+extra)+top,h+v*(.005+depth)*worn-drape-.006*(1-worn),
        cz+z*(rz+extra)-.011*back*longWeight(id)],.96+.157*roll+.13*x]
    })
  }
  if(id===0||id===2||id===13){
    const d=id===0?-1:1
    // Loose damp tendrils, tucked on one side only.
    for(let j=0;j<5;j++){
      const y=1.593+.015*j
      g.path([[d*.048,1.757,.063,.008],[d*.072,1.703,.059-.006*j,.012],
        [d*.084,1.655,.054-.007*j,.007],[d*(.072+.004*j),y,.065-.003*j,.001]],hair,head,.74+j*.091)
    }
    if(id===0){
      g.oval([.016,1.693,-.112],[.063,.055,.057],hair,head,.84,14,9)
      for(let j=0;j<6;j++){
        const w=.041-.011*j
        g.path([[-.024,1.631,-.09,.008],[w-.01,1.665,-.153,.014],[w,1.708,-.164,.012],[.056,1.747,-.109,.005]],hair,head,.71+j*.094)
      }
      g.path([[-.05,1.726,-.155,.004],[.065,1.681,-.158,.006],[.081,1.675,-.132,.003]],metal,head,1.48)
    }else if(id===2){
      for(let j=0;j<7;j++){
        const x=.014*sin(j*2.7),y=1.668-.023*j
        g.oval([x,y,-.101-.005*j],[.028-j*.0018,.032,.026-j*.0017],hair,head,.76+.24*(j%2),8,5)
      }
      g.oval([-.008,1.544,-.125],[.022,.012,.02],cotton,head,1.3)
    }else{
      for(let j=-5;j<=5;j++){
        const x=.016*j
        g.path([[x*.71,1.759,-.067,.012],[x,1.701,-.093,.017],
          [x,1.606,-.088,.016],[x+.009,1.547+.023*sin(j),-.097,.003]],hair,head,.85+.25*sin(j*5))
      }
      g.path([[-.09,1.705,.028,.004],[-.086,1.715,-.034,.005]],metal,head,1.5)
    }
  }
  if(id===7){
    for(let j=0;j<18;j++){
      const q=1.09+4.1*j/17
      g.oval([.077*sin(q),1.661+.021*sin(3*q),.102*cos(q)],
        [.033,.044+.014*sin(j),.031],hair,head,.73+.079*(j%4),8,5)
    }
  }
}
function longWeight(id:number){return id===7||id===2||id===0||id===13?1:0}
// Safety goggles sit above the eyebrows. Curved gasket, brow strap and
// two sleeved hinges keep them readable against a wet temple in profile.
function goggles(g:Pattern){
  g.grid(26,3,hide,head,(u,v)=>{
    const a=TAU*u,z=cos(a)
    return [[.088*sin(a),1.688+.033*v+.026*z,.004+.109*z],v>.1?.89:.48]
  })
  for(const d of D){
    const x=.044*d
    g.oval([x,1.725,.093],[.042,.03,.023],rubber,head,.84,14,7)
    g.oval([x,1.725,.114],[.03,.021,.004],glass,head,1,16,6)
    g.ring([x,1.725,.116],.033,.024,.004,metal,head,1.17,20)
    g.ring([x,1.725,.109],.038,.028,.005,rubber,head)
    g.path([[d*.071,1.724,.103,.006],[d*.081,1.717,.078,.01],[d*.083,1.704,.032,.009]],hide,head)
    g.oval([d*.086,1.716,.072],[.005,.009,.009],metal,head,1.52,7,5)
    // Moustache and coarse tufts break the lower jaw's smooth silhouette.
    g.path([[d*.001,1.616,.111,.004],[d*.017,1.614,.109,.007],[d*.032,1.602,.098,.002]],hair,head,.86)
    for(let i=0;i<6;i++){
      const u=i*.008
      g.path([[d*(u+.004),1.583,.106-8*u*u,.006],[d*(u+.005),1.56+.51*u,.096-6*u*u,.008],
        [d*(u+.002),1.542+.49*u,.086-8*u*u,.001]],i===2?silver:hair,head,.64+.066*i,5)
    }
  }
  g.path([[-.013,1.726,.116,.005],[0,1.729,.121,.005],[.013,1.726,.116,.005]],metal,head,1.31)
}

function hat(g:Pattern,id:number){
  const hood=id===10,peak=id===5,chief=id===4
  const cloth=hood?rubber:chief?wool:peak?hide:cotton
  g.grid(36,12,cloth,head,(u,v)=>{
    const a=u*TAU,x=sin(a),z=cos(a)
    const cap=(chief?.022:peak?.012:.004)*sin(20*a+.52*v)*sin(PI*v)
    const low=hood?1.531+.178*clip(z*1.72):1.666+.068*max(z,0)-.038*max(-z,0)+.017*x
    const radius=sin(PI*.5*(1-v**1.95))
    const y=lerp(low,hood?1.805:chief?1.843:1.824,v)
    const width=hood?.088:chief?.119:.102
    const brim=hood?0:.007*bell((v-.12)/.12)
    return [[x*(width+cap+brim)*radius,y,.008+z*(.121+brim+cap)*radius],.83+.18*v+.141*cos(16*a)]
  })
  if(peak){
    g.grid(22,4,hide,head,(u,v)=>{
      const x=u*2-1
      return [[x*.103,1.724-.027*x*x+.016*v,.026+(.079+.079*v)*Math.sqrt(1-x*x)],.73+.33*v]
    })
    g.oval([0,1.821,.008],[.013,.008,.013],metal,head,1.06,9,5)
  }else if(!hood){
    g.oval([.009,1.636,-.111],[.039,.025,.023],cloth,head)
    for(const d of D){
      g.path([[.009,1.638,-.111,.014],[.031*d,1.561,-.11,.013],[.048*d,1.516+d*.016,-.11,.004]],cloth,head)
      if(!chief)g.path([[d*.066,1.598,.065,.003],[d*.085,1.651,-.009,.004],[d*.086,1.665,-.083,.004]],cotton,head)
    }
  }
}

function collar(g:Pattern,id:number){
  const rolled=id===0||id===1||id===4||id===5||id===7||id===10||id===11||id===14
  const textile=id===1||id===4?hide:id===10?rubber:id===8||id===11?cotton:wool
  const height=rolled?.072:.031
  // Convex rolled collar with a narrow turned hem, open towards the sternum.
  g.grid(31,6,textile,rib,(u,v)=>{
    const a=.27+u*(TAU-.54),z=cos(a)
    const shoulder=.057*(1-v)+.014*sin(v*PI)
    const fall=clampFront(z)**4*.089
    const lobe=bell((abs(sin(a))-.55)/.27)*clampFront(z)
    const r=.084+shoulder+.016*lobe
    return [[sin(a)*r,1.43+height*v-fall+.006*sin(6*a)-.011*lobe,
      z*(.077+.039*(1-v)+.015*sin(v*PI))+.033*clampFront(z)],.68+.46*v-.14*cos(7*a)]
  })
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
      g.grid(16,6,id===4?hide:id===1?wool:rubber,sleeve(d),(u,v)=>{
        const a=TAU*u,r=.052+.014*v+.005*sin(14*v+3*a)
        return [[d*.233+r*sin(a),.869+.202*v,.012-.024*v+r*cos(a)],.74+.37*v+.16*cos(11*a)]
      })
    }
    g.oval([0,1.293,-.157],[.021,.021,.006],metal,rib,.99)
    g.path([[-.009,1.29,-.163,.003],[.009,1.296,-.163,.003]],rubber,rib)
  }
}
function clampFront(z:number){return max(0,z)}
export function longCoat(id:number){return [0,3,5,6,7,8,9,13,14].includes(id)}
function outer(g:Pattern,id:number){
  const length=[.237,.035,.118,.292,.081,.104,.083,.301,.265,.103,.023,.099,.063,.17,.025][id]
  const cut=id===0||id===6||id===7||id===13
  const draped=id===8||id===13
  const mat=id===10?rubber:id===3||id===8||id===11||id===13?cotton:
    id===1||id===9?hide:wool
  if(longCoat(id)){
    const cone=.192+role[id][2]*.008
    const open=(id===3||id===8)?.058:cut?.32:.216
    // A flared, split outer layer, with fabric bunching over the sacrum.
    g.grid(32,16,mat,draped?'skirt':torso,(u,v)=>{
      const a=open+(TAU-2*open)*u,x=sin(a),z=cos(a)
      const y=lerp(.944-length,1.454,v)
      const belt=bell((y-1.071)/.124),hem=1-clip((y-.91)/.18),high=clip((y-1.329)/.135)
      const pleat=.005*sin(a*16+3*y)+.005*sin(a*8+y*5)+.004*bell((y-1.054)/.11)*sin(75*y+3*x)
      const ease=(draped?.045:.021)*hem+.013+.008*cos(4*a)
      const rx=cone+ease-.026*belt-.051*high**2+pleat
      const rz=.142+ease-.026*belt-.042*high**3+pleat
      const gather=draped?.031*hem*max(0,z):0
      return [[rx*x,y+.009*sin(7*a)*hem-.016*high*x*x,rz*z+gather],.93+19*pleat-.183*high-.09*z]
    })
  }
  if([0,1,2,4,5,6,9,10,11,14].includes(id)){
    const belt=id===11?cotton:id===10?rubber:hide
    const sx=longCoat(id)?.196:id===1||id===4||id===11?.187:.175
    const sz=longCoat(id)?.149:id===1||id===4||id===11?.14:.127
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
      for(let j=0;j<2;j++)g.grid(22,2,cotton,head,(u,v)=>{
        const a=u*TAU
        return [[.084*sin(a),1.695+.037*v+.023*sin(a)*(j?1:-1),.01+.104*cos(a)],.72+.29*j]
      })
      for(const d of D)g.path([[0,1.335,-.148,.008],[d*.039,1.324,-.166,.01],[d*.056,1.268,-.164,.007]],cotton,rib)
      break
    case 4:
      g.grid(30,8,hide,torso,(u,v)=>{
        const a=TAU*u,t=sin(a)
        return [[(.112+.145*v)*t,1.469-.204*v+.015*cos(a),(.094+.077*v)*cos(a)],.68+.21*cos(10*a)]
      })
      break
    case 6:
      for(const d of D)for(const y of [.91,.968])
        g.grid(16,3,hide,sleeve(d),(u,v)=>[[d*.233+.056*sin(TAU*u),y+.041*v,.008+.058*cos(TAU*u)],1.12])
      break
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
      g.path([[.156,1.071,.076,.013],[.111,1.184,.147,.016],[-.058,1.355,.143,.016],
        [-.103,1.42,.107,.015],[-.128,1.452,.02,.018],[-.114,1.421,-.106,.013],[-.073,1.263,-.149,.014]],rubber,torso)
      for(let j=0;j<3;j++)g.oval([.072+.019*j,1.235-.021*j,.152],[.021,.013,.012],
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
    case 11:
      for(const d of D)g.path([[d*.051,1.656,.076,.008],[d*.069,1.623,.044,.009],[d*.057,1.591,.063,.01],[d*.039,1.574,.086,.005]],silver,head,.681)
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
  coiffure(pattern,id)
  if([4,5,8,10].includes(id))hat(pattern,id)
  collar(pattern,id)
  outer(pattern,id)
  trade(pattern,id)
  return pattern.fit(mat,bind,id)
}
