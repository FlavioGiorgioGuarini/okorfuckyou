// node --import tsx tools/face-maps.ts. The 2K master is local QA only.
import {mkdir,writeFile} from 'node:fs/promises'
import {crc32,deflateSync} from 'node:zlib'
import {clamp,smooth,rng} from '../src/art/ink'
const {sin,cos,hypot,exp,abs,pow,min,max}=Math
const fall=(x:number)=>exp(-x*x)
const patch=(x:number,y:number,a:number,b:number,w:number,h:number)=>fall((abs(x)-a)/w)*fall((y-b)/h)
function paint(W:number){
  const rand=rng(843215)
  const base=new Uint8Array(W*W*4)
  const grain=new Uint8Array(W*W*4)
  const cells=Float32Array.from({length:W*W},rand)
  // Correlated fields in rest coordinates. Both the pores and the deep marks
  // follow the deforming dermis, including when the brow or jaw is pulled.
  function noise(x:number,y:number,scale:number){
    x=x/scale+45.13
    y=y/scale+71.33
    const a=Math.floor(x),b=Math.floor(y),u=smooth(x-a),v=smooth(y-b)
    const n=(a+W*b)%(cells.length-W-1)
    return (cells[n]*(1-u)+cells[n+1]*u)*(1-v)+(cells[n+W]*(1-u)+cells[n+1+W]*u)*v-.5
  }
  const cavities=new Float32Array(W*W),margin=new Float32Array(W*W),bruise=new Float32Array(W*W)
  function deposit(layer:Float32Array,x:number,y:number,r:number,strength:number){
    const p=(.5+.5*x)*W,q=(.5+(y-.07)/2.4)*W,d=max(.84,r*.5*W)
    for(let b=max(0,Math.floor(q-d));b<=min(W-1,q+d);b++){
      for(let a=max(0,Math.floor(p-d));a<=min(W-1,p+d);a++){
        const k=1-((a-p)**2+1.44*(b-q)**2)/(d*d)
        if(k>0)layer[a+b*W]=max(layer[a+b*W],strength*k*k)
      }
    }
  }
  type XY=[number,number]
  // Trace the edges separately. An old incision has one raised, pale edge
  // and a wider zone of collapsed tissue on the opposite side.
  function lesion(path:XY[],width:number,depth:number,raised=0){
    for(let j=1;j<path.length;j++){
      const [x0,y0]=path[j-1],dx=path[j][0]-x0,dy=path[j][1]-y0
      const length=hypot(dx,dy),nx=-dy/length,ny=dx/length,count=Math.ceil(length/.0035)
      for(let a=0;a<count;a++){
        const u=a/count,t=(u+j-1)/(path.length-1)
        const edge=min(1,.06+5*t,6*(1-t))
        const warp=width*(.72*noise(87*t,56*j,7)+.39*(rand()-.5))*4*u*(1-u)
        const x=x0+u*dx+nx*warp,y=y0+u*dy+ny*warp
        const d=width*(.72+.54*rand())*edge
        const v=depth*edge*(.68+.42*rand())
        deposit(bruise,x-d*nx,y-d*ny,d*3.71,v*.56)
        deposit(cavities,x,y,d,v)
        if(raised>0)deposit(margin,x+.96*nx*d,y+.96*ny*d,d*1.35,raised*v)
      }
    }
  }
  // Old damage runs counter to the cleaner surgical closure on the forehead.
  lesion([[-.69,.67],[-.595,.563],[-.539,.52],[-.471,.393],[-.479,.34]],.029,.98,.79)
  lesion([[-.59,.563],[-.533,.611],[-.511,.674]],.013,.61,.54)
  lesion([[-.663,.607],[-.62,.527],[-.572,.486]],.011,.68,.45)
  lesion([[.727,.152],[.637,.047],[.609,.019],[.556,-.097],[.55,-.149],[.488,-.247],[.435,-.375]],.031,.99,.92)
  lesion([[.623,.031],[.646,-.073],[.609,-.146]],.017,.76,.62)
  lesion([[.553,-.102],[.468,-.174],[.41,-.263]],.012,.56,.38)
  lesion([[-.456,-.329],[-.551,-.372],[-.582,-.443],[-.611,-.576]],.027,.85,.61)
  lesion([[-.302,-.655],[-.208,-.727],[-.133,-.75],[-.045,-.841]],.017,.69,.66)
  lesion([[.073,.942],[.06,.877],[.096,.796],[.109,.738],[.179,.665]],.018,.62,.68)
  // Subcutaneous vessels fork, thin out and break up around contusions.
  function vessel(x:number,y:number,angle:number,length:number,width:number,level:number){
    const path:XY[]=[[x,y]]
    for(let j=0;j<7;j++){
      angle+=.97*(rand()-.5)
      x+=cos(angle)*length/7
      y+=sin(angle)*length/7
      path.push([x,y])
      if(level>0&&(j===2||j===4))vessel(x,y,angle+(j===2?.79:-.92),length*.52,width*.66,level-1)
    }
    lesion(path,width,.17+.084*level)
  }
  vessel(.794,.602,3.54,.41,.014,2)
  vessel(-.731,.336,-1.37,.415,.013,2)
  vessel(-.446,.856,-.62,.44,.011,2)
  vessel(.352,-.749,1.28,.222,.013,2)
  vessel(-.309,-.09,-2.36,.237,.01,2)
  vessel(.161,.075,-1.72,.173,.008,1)
  for(let n=0;n<76;n++){
    const x=(rand()-.5)*1.48,y=(rand()-.45)*1.76
    const span=.011+.095*rand()**2
    deposit(bruise,x,y,span,.17+.51*rand())
    for(let k=0;k<8;k++){
      const xx=x+span*(rand()-.5),yy=y+span*(rand()-.5)
      const radius=.004+.018*rand()**3
      deposit(cavities,xx,yy,radius,.12+.59*rand())
      deposit(margin,xx+.77*radius,yy-.32*radius,radius,.18)
    }
  }
  for(let j=0;j<W;j++)for(let i=0;i<W;i++){
    const n=j*W+i,x=(i/W-.5)*2,y=(j/W-.5)*2.4+.07
    const a=abs(x),side=x<0?-1:1,pore=cells[n]
    const px=i*384/W,py=j*384/W
    const broad=noise(px,py,39),mottling=noise(px,py,14),coarse=noise(px,py,5)
    const fine=noise(px,py,2),soot=.42*broad+.36*mottling+.22*coarse
    const warp=.019*mottling+.012*coarse+.007*fine
    const u=a+.027*broad+.013*coarse
    const v=y+warp+.011*side
    // Creases collect under the lower lid and retreat towards the temple.
    const dx=u-.338,dy=v-.193-.065*dx
    const orbit=hypot(dx/.259,dy/(dy>0?.193:.162))
    const socket=1-.918*exp(-((orbit/(1.26+.27*soot))**5))
    const trough=.021+1.56*dx*dx+.15*dx+.012*side
    const bag=fall(dx/.224)*fall((v-trough)/.091)
    const fold=fall(dx/.224)*fall((v-trough+.041)/(.014+.008*coarse))
    const blackEye=patch(x,y,side<0?.423:.317,side<0?-.026:.023,.178,.133)
    const ridge=.441+.111*dx-.74*dx*dx+warp
    const brow=fall(dx/.233)*fall((v-ridge)/(.081+.024*mottling))
    const tearDuct=patch(x,v,.144,.129,.072,.118)
    const orbitShade=socket*(1-.68*brow)*(1-.53*bag)*(1-.63*fold)*(1-.57*tearDuct)
      *(1-(side<0?.66:.43)*blackEye)
    const furrow=fall((u-.061-.15*(v-.39))/.016)*fall((v-.483)/.124)
    const creased=fall((v-.637+.32*x*x-.018*x)/.018)*fall((x+.08)/.491)
      +.64*fall((v-.736+.21*x*x+.063*x)/.011)*fall((x-.19)/.292)
    // The alar rim catches light. Nostrils taper into the crease of the cheek.
    const wing=(u-.113)/.067
    const rim=-.169+.018*wing-.016*wing*wing+.005*side
    const nostril=exp(-(wing**4)-((y-rim+.27*warp)/.021)**2)
    const ala=patch(x,y,.131,-.139,.083,.061)
    const alarFold=fall((u-.186+.98*(v+.116)**2)/.022)*fall((v+.141)/.065)
    const bridge=patch(x,v,.102,.056,.053,.155)
    const philtrum=patch(x,v,.012,-.266,.036,.076)
    const noseShade=(1-.992*nostril)*(1-.68*alarFold)*(1-.57*bridge)*(1-.36*philtrum)
    const hollow=patch(x,v,.558,-.235+.31*(a-.51),.174,.14)
    const cheekFold=fall((u-.208+.81*(v+.16)+.41*(v+.16)**2)/.033)*fall((v+.266)/.139)
    const orbitRim=patch(x,v,.472,-.052+.42*(a-.453),.173,.066)
    const mandible=patch(x,v,.444,-.598,.175,.174)
    const lip=v+.447-.12*u*u
    const mouth=fall(lip/.068)*fall((a/.555)**2)
    const dry=abs(noise(px,py*.23,2))*.75+abs(fine)*.49
    const fissure=clamp(cavities[n]+.38*Number(pore<.034+.026*soot))
    const trauma=clamp(bruise[n]+max(0,-soot-.063)*1.74+.12*abs(coarse))
    const weather=clamp(1-.84*fissure-.59*trauma-.23*creased-.49*furrow)
    const pigment=.53+.21*broad+.205*mottling+.133*coarse+.076*fine+.065*(pore-.5)
    const cheek=(1-.66*hollow)*(1-.54*cheekFold)*(1-.31*mandible)
    const clampScar=patch(u,v,.69,.348,.09,.123)+patch(u,v,.641,-.243,.099,.098)
    const crushed=fall((u-.657-.025*side-.018*coarse)/.042)*fall((v+.3)/.32)
    const l=clamp((pigment+.19*orbitRim+.29*margin[n]+.07*ala)*weather*orbitShade*noseShade
      *cheek*(1-mouth*(.41+.36*dry))*(1-.89*clampScar)*(1-.66*crushed))
    const height=clamp(.492+.109*coarse+.107*fine+.059*(pore-.5)-.38*fissure+.39*margin[n]
      -.16*fold-.097*creased-.22*furrow-.17*nostril-.12*cheekFold-.09*dry*mouth)
    const rough=clamp(.72-.18*soot+.105*fine-.22*bag-.24*ala-.29*mouth+.11*trauma-.16*fissure-.24*margin[n])
    base[n*4]=base[n*4+1]=base[n*4+2]=Math.round(255*l)
    grain[n*4]=Math.round(255*height)
    grain[n*4+1]=Math.round(255*rough)
    grain[n*4+2]=0
    base[n*4+3]=grain[n*4+3]=255
  }
  // One linear texture, R = irradiance-free grey + cavity occlusion, G = roughness.
  // BA are signed tangent-space normals. +v on the mesh follows the forehead.
  const height=(i:number,j:number)=>grain[4*(clamp(i,0,W-1)+clamp(j,0,W-1)*W)]/255
  for(let j=0;j<W;j++)for(let i=0;i<W;i++){
    const n=(j*W+i)*4
    const dx=.79*(height(i-1,j)-height(i+1,j))+.39*(height(i-3,j)-height(i+3,j))
    const dy=(.79*(height(i,j-1)-height(i,j+1))+.39*(height(i,j-3)-height(i,j+3)))/1.2
    const f=1/hypot(dx,dy,1)
    base[n+1]=grain[n+1]
    base[n+2]=Math.round(128+127*dx*f)
    base[n+3]=Math.round(128+127*dy*f)
  }
  return base
}
function half(src:Uint8Array,w:number){
  const dst=new Uint8Array(w*w)
  for(let j=0;j<w/2;j++)for(let i=0;i<w/2;i++)for(let n=0;n<4;n++){
    const a=4*(i*2+j*2*w)+n
    dst[4*(i+j*w/2)+n]=Math.round((src[a]+src[a+4]+src[a+4*w]+src[a+4*w+4])/4)
  }
  return dst
}
function chunk(label:string,data:Buffer){
  const block=Buffer.alloc(data.length+12)
  block.writeUInt32BE(data.length,0)
  block.write(label,4,4,'ascii')
  data.copy(block,8)
  block.writeUInt32BE(crc32(block.subarray(4,-4)),block.length-4)
  return block
}
function png(src:Uint8Array,w:number){
  const ihdr=Buffer.alloc(13)
  ihdr.writeUInt32BE(w,0)
  ihdr.writeUInt32BE(w,4)
  ihdr[8]=8;ihdr[9]=6
  const lines=Buffer.alloc(w*(4*w+1))
  for(let j=0;j<w;j++){
    const row=(4*w+1)*j
    lines[row]=1
    for(let i=0;i<w*4;i++){
      const n=j*w*4+i
      lines[row+i+1]=src[n]-(i>3?src[n-4]:0)
    }
  }
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),
    chunk('IDAT',deflateSync(lines,{level:7})),chunk('IEND',Buffer.alloc(0))])
}
const dir='test-results/120/volto'
await mkdir(dir,{recursive:true})
const t=performance.now()
let image=paint(2048)
console.log('Pittura fuori linea',Math.round(performance.now()-t),'ms')
for(const size of [2048,1024,512]){
  const raw=png(image,size)
  const target=size===2048?dir:'public/art/v4'
  await mkdir(target,{recursive:true})
  const path=target+'/derma-'+size+'.png'
  await writeFile(path,raw)
  console.log(path,raw.length,'bytes, GPU+mip',Math.round(image.length*4/3))
  if(size>512)image=half(image,size)
}
