import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RGBAFormat} from 'three'
import {clamp,rng} from './ink'

const side=256, radius=side/2
let atlas: Uint8Array<ArrayBuffer> | undefined

// paintSurface maps the frontal projection of each globe to one square.
// Work in this chart, independent of gaze and LOD. The iris occupies the
// central .048 / .216 of the radius. Leave a quiet band around its edge.
function paint(){
  const pixels=new Uint8Array(2*side*side*4)
  const density=new Uint8Array(side*side)
  for(let eye=0;eye<2;eye++){
    density.fill(0)
    const rand=rng(391+3011*eye)
    // An absorbing core with a softer, deeper bed. Taking the maximum
    // avoids dark knots where a branch forks or several samples overlap.
    function stroke(x:number,y:number,width:number,ink:number){
      const size=width+1.4
      for(let j=Math.max(0,Math.ceil(y-size));j<=y+size&&j<side;j++){
        const dy=j-y
        for(let i=Math.max(0,Math.ceil(x-size));i<=x+size&&i<side;i++){
          const dx=i-x, d=dx*dx+dy*dy
          const halo=1-d/(size*size)
          if(halo<=0)continue
          const alpha=.24*halo*halo+.76*Math.max(0,1-d/((width+.55)*(width+.55)))
          const p=i+side*j
          density[p]=Math.max(density[p],Math.round(alpha*ink))
        }
      }
    }
    function branch(angle:number,r:number,end:number,width:number,ink:number,turn:number,depth:number){
      let fork=.19+.18*rand(), drift=turn
      for(let d=r;d>end;d-=.66){
        const t=(r-d)/(r-end)
        drift=.86*drift+.14*turn+.35*(rand()-.5)
        angle+=drift*.66/d
        const tip=1-t*t
        stroke(radius-.5+d*Math.cos(angle),radius-.5+d*Math.sin(angle),width*tip,ink*tip)
        if(depth&&t>fork&&d-end>14){
          const sign=rand()>.5?1:-1
          branch(angle,d,end+(.12+.46*rand())*(d-end),width*.59,ink*.82,
            sign*(.37+.53*rand()),depth-1)
          drift-=sign*.41
          turn*=.65
          fork+=.29+.17*rand()
        }
      }
    }
    // Shallow crossing collagen fibres under the main conjunctival vessels.
    for(let i=0;i<330;i++){
      const d=50+rand()*77
      branch(rand()*6.283,d,Math.max(31,d-11-rand()*46),.18,13+rand()*19,rand()*1.7-.85,0)
    }
    // Separate temporal and nasal fans. Short superior and inferior vessels
    // become visible on retraction of the lids, never across the iris.
    for(let pole=0;pole<4;pole++){
      const n=pole%2?4:8
      for(let i=0;i<n;i++){
        const angle=pole*Math.PI/2+((i+rand())/n-.5)*1.46
        branch(angle,124,32+rand()*31,.68+rand()*.78,122+rand()*83,rand()*.56-.28,2)
      }
    }
    for(let y=0;y<side;y++)for(let x=0;x<side;x++){
      const u=(x+.5-radius)/radius,v=(y+.5-radius)/radius
      const r2=u*u+v*v
      const base=274-203*r2+(rand()-.5)*13
      const shade=Math.round(clamp(base,0,255)*(1-density[y*side+x]/255))
      const q=4*(side*(y*2+eye)+x)
      pixels[q]=pixels[q+1]=pixels[q+2]=shade
      pixels[q+3]=255
    }
  }
  return pixels
}

export function sclera(){
  const map=new DataTexture(atlas??=paint(),2*side,side,RGBAFormat)
  map.magFilter=LinearFilter
  map.minFilter=LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}
