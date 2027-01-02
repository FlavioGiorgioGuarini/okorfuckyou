import type {Pattern} from './castIdentity'

/** Pattern for Matilde's double-breasted service coat in the rest pose
 * of Ward. Dimensions are millimetres. A single loft carries both lapels,
 * the corners over the shoulder and the collar stand. No glued-on tubes. */
type V=[number,number,number]
const {sin,cos,PI,abs,exp,sqrt,max,min}=Math
const clip=(x:number)=>min(1,max(0,x))
const rise=(x:number)=>clip(x)**2*(3-2*clip(x))
const bell=(x:number)=>exp(-x*x)
const wool=11,leather=12,nickel=6
const rows=[
 // height, width to side seam, depth, width of folded lapel, fold depth
 [766,202,157,0,0],[769,216,169,0,0],[776,219,170,0,0],[790,217,167,0,0],
 [840,212,162,0,0],[893,209,157,0,0],[957,192,149,0,0],[1002,180,136,0,0],
 [1047,175,131,0,0],[1078,175,128,0,0],[1102,177,129,0,0],[1150,177,130,0,0],
 [1192,179,130,0,0],[1233,188,135,0,0],[1274,201,142,8,2],[1301,205,143,23,5],
 [1337,204,141,52,10],[1372,215,135,81,12],[1400,216,131,106,14],
 [1418,208,125,133,14],[1423,205,123,136,9],[1431,194,120,110,4],
 [1438,184,117,129,14],[1448,171,111,125,17],[1463,145,106,109,17],
 [1478,118,101,94,12],[1495,106,96,76,9],[1503,103,92,70,7],
 [1505,98,88,67,4],[1492,91,84,66,2]
] as const
const n=56

// Densely sample the front of the garment, particularly the break line.
function sample(j:number,a:number):[V,number]{
  const [y,rx,rz,width,ridge]=rows[j],front=cos(a),x=rx*sin(a)
  const lower=rise((1000-y)/210),chest=rise((y-1120)/130)
  const edge=abs(x)-width
  const shoulder=bell((y-1450)/71)*bell((abs(x)-202)/66)
  const placket=rise(front*3)*bell((x+44)/11)*(1-rise((y-1270)/90))
  const tuck=bell((y-1086)/80)*sin(.066*y+sin(a*4)+x*.028)
  const pleat=(3+5*lower)*sin(11*a+y*.003)+2*sin(17*a-y*.004)+3*tuck
  const gather=pleat*(1-.79*rise((y-1260)/180))
  const lapel=rise((front-.15)*3)*ridge
  const valley=bell((edge+18)/16),heel=bell((edge-17)/12)
  const fold=lapel*(bell(edge/13)+.34*valley-.21*heel)
  const height=y-26*shoulder+lower*6*sin(a*7)+rise((y-1455)/52)*front*6
  const z=rz*front+gather*front+fold+3*placket
  const shadow=1-.31*shoulder-.47*heel*lapel/17-.23*placket+.13*fold/17
  const shade=(.864+.02*gather+.117*chest)*shadow*(j===0||j===rows.length-1?.51:1)
  return [[(rx+gather)*sin(a)/1000,height/1000,z/1000],shade]
}

// Fit visible fittings to the same radii as the cloth, so they translate
// with its folds. At the top, the shoulder rolls towards the strap.
function frontAt(x:number,y:number){
  const k=rows.findIndex(r=>r[0]>=y)
  const t=(y-rows[k-1][0])/(rows[k][0]-rows[k-1][0])
  const z=(j:number)=>sample(j,Math.asin(max(-.98,min(.98,x/rows[j][1]))))[0][2]
  return z(k-1)*(1-t)+z(k)*t
}
export function postalCoat(g:Pattern){
  g.grid(n,rows.length-1,wool,'mail',(u,v)=>{
    const a=2*min(u,1-u),angle=PI*(.455*a+.545*a**2)
    return sample(Math.round(v*(rows.length-1)),u<=.5?angle:-angle)
  })
  // A ribbed lining bridges the stand to the base of the chin. Only its
  // upper portion turns with the head, keeping the roots with the shoulders.
  g.grid(42,8,wool,'knit',(u,v)=>{
    const a=2*PI*u,k=sin(14*v+3*sin(a)+.32*sin(a*6))
    const r=93-29*v+3*k+6*sin(PI*v)
    return [[sin(a)*r*.001,(1478+72*v-7*cos(a)+2*sin(a*3+9*v))*.001,
      (.003+cos(a)*(r-1+4*sin(PI*v))*.001)],.55+.089*k+.067*v]
  })
  for(const d of [-1,1]){
    for(const y of [985,1070,1156,1241]){
      const x=d*(43+(y-980)*.043)
      const z=frontAt(x,y)
      const gradient=(frontAt(x+10,y)-frontAt(x-10,y))*.05
      const pitch=(frontAt(x,y+10)-frontAt(x,y-10))*.05
      // Tapered, recessed service buttons with a raised metal rolled rim.
      g.grid(12,5,nickel,'mail',(u,v)=>{
        const i=Math.round(v*5),r=[8,11,11,9,7,.01][i],a=2*PI*u
        return [[(x+r*sin(a))*.001,(y+r*cos(a))*.001,
          z+[-6,3,7,9,7,6][i]*.001+r*(gradient*sin(a)+pitch*cos(a))],[.28,.61,1.31,1.42,.51,.73][i]]
      })
    }
  }
  // Flat satchel sling. The two rolled leather edges follow a ruled
  // strip, with a tucked return on the far side of the shoulder.
  const straps=[
    [-116,1447,-62],[-117,1463,-20],[-118,1465,18],[-118,1456,62],
    [-117,1440,99],[-114,1422,127],[-105,1400,145],[-96,1374,159],
    [-78,1342,163],[-53,1312,157],[-29,1280,157],[-4,1249,151],
    [23,1214,151],[51,1176,146],[77,1140,134],[107,1100,118],
    [135,1064,91],[158,1020,75],[177,978,62],[192,931,42],[194,905,25]
  ]
  g.grid(10,straps.length-1,leather,'mail',(u,v)=>{
    const i=Math.round(v*(straps.length-1)),[x,y,z]=straps[i]
    const b=[-19,-18,-16,-13,-10,0,10,13,16,18,19][Math.round(u*10)]
    const w=rise((i-3)/6),twist=rise((i-12)/8)
    const tx=sqrt(1-(.605*w)**2)
    const welt=bell((abs(b)-16)/1.7)
    const depth=3*welt-5*bell((abs(b)-19)/1.5)
    return [[(x+b*tx*(1-.68*twist)+depth*twist)*.001,(y+b*w*.605)*.001,
      (z+depth+b*(.35*(1-w)-.92*twist))*.001],.63+welt*.46+.096*sin(i*.24)]
  })
}
