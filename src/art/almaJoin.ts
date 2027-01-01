/**
 * Topological palm-to-digit joins. The hand uses separate UV charts for
 * the palm and each phalanx. A seam names the same physical sample twice.
 * Build one compact, ordered one-ring around those samples at first use,
 * independent of pose or scale, and reuse it for both hands.
 */
export class PalmarJoin{
  private readonly vertex:Uint16Array
  private readonly offset:Uint16Array
  private readonly pairs:Uint16Array
  private readonly copies:Uint16Array
  private readonly amount:Float32Array
  private readonly xyz:Float32Array
  constructor(count:number,source:Uint16Array,begin:number,end:number,base:number,copies:number[]){
    const owner=Uint16Array.from({length:count},(_,i)=>i)
    this.copies=Uint16Array.from(copies)
    const depth=new Uint8Array(count).fill(255)
    for(let i=0;i<copies.length;i+=2){
      const a=copies[i],b=copies[i+1]
      owner[a]=b
      depth[b]=0
    }
    const corner=(k:number)=>owner[source[k]-base]
    const visit=(a:number,b:number,d:number)=>{
      if(depth[a]!==d)return
      if(depth[b]>d+1)depth[b]=d+1
    }
    for(let d=0;d<6;d++)for(let j=begin;j<end;j+=3){
      const a=corner(j),b=corner(j+1),c=corner(j+2)
      visit(a,b,d);visit(b,c,d);visit(c,a,d)
      visit(b,a,d);visit(c,b,d);visit(a,c,d)
    }
    const indices=Uint16Array.from(owner.filter((k,i)=>i===k&&depth[k]<7))
    this.vertex=indices
    const address=new Int32Array(count).fill(-1)
    const fan=Array.from(indices,(k,i)=>{
      address[k]=i
      return [] as number[]
    })
    for(let j=begin;j<end;j+=3){
      const a=corner(j),b=corner(j+1),c=corner(j+2)
      if(address[a]>=0)fan[address[a]].push(b,c)
      if(address[b]>=0)fan[address[b]].push(c,a)
      if(address[c]>=0)fan[address[c]].push(a,b)
    }
    const weights=[.783,.723,.58,.36,.19,.075,0]
    this.amount=Float32Array.from(indices,i=>weights[depth[i]])
    this.offset=new Uint16Array(indices.length+1)
    for(let i=0;i<fan.length;i++)this.offset[i+1]=this.offset[i]+fan[i].length
    this.pairs=Uint16Array.from(fan.flat())
    this.xyz=new Float32Array(indices.length*3)
  }
  fit(base:number,xyz:Float32Array,normals:Float32Array,free:number){
    const {vertex,offset,pairs,copies,amount,xyz:work}=this
    // The wrist, glass prints and distal pads are outside this stencil.
    // Fade back to the calibrated grip during the reach.
    if(free>0)for(let pass=0;pass<5;pass++){
      for(let j=0;j<vertex.length;j++){
        const end=offset[j+1],k=3*(base+vertex[j])
        let x=0,y=0,z=0
        for(let i=offset[j];i<end;i+=2){
          const a=3*(base+pairs[i])
          x+=xyz[a];y+=xyz[a+1];z+=xyz[a+2]
        }
        const blend=free*amount[j],fraction=2*blend/(end-offset[j])
        work[3*j]=xyz[k]*(1-blend)+x*fraction
        work[3*j+1]=xyz[k+1]*(1-blend)+y*fraction
        work[3*j+2]=xyz[k+2]*(1-blend)+z*fraction
      }
      for(let j=0;j<vertex.length;j++){
        const k=3*(base+vertex[j])
        xyz[k]=work[3*j];xyz[k+1]=work[3*j+1];xyz[k+2]=work[3*j+2]
      }
    }
    for(let j=0;j<vertex.length;j++){
      const end=offset[j+1],k=3*(base+vertex[j])
      let nx=0,ny=0,nz=0
      for(let i=offset[j];i<end;i+=2){
        const a=3*(base+pairs[i]),b=3*(base+pairs[i+1])
        const x=xyz[a]-xyz[k],y=xyz[a+1]-xyz[k+1],z=xyz[a+2]-xyz[k+2]
        const u=xyz[b]-xyz[k],v=xyz[b+1]-xyz[k+1],w=xyz[b+2]-xyz[k+2]
        nx+=y*w-z*v;ny+=z*u-x*w;nz+=x*v-y*u
      }
      const len=Math.sqrt(nx*nx+ny*ny+nz*nz)
      if(len<1e-12)continue
      const gain=Math.min(1,.17+2*amount[j])
      const x=normals[k]*(1-gain)+nx*gain/len
      const y=normals[k+1]*(1-gain)+ny*gain/len
      const z=normals[k+2]*(1-gain)+nz*gain/len
      const r=1/Math.max(1e-10,Math.sqrt(x*x+y*y+z*z))
      normals[k]=x*r;normals[k+1]=y*r;normals[k+2]=z*r
    }
    for(let i=0;i<copies.length;i+=2){
      const k=3*(base+copies[i]),other=3*(base+copies[i+1])
      for(let d=0;d<3;d++){
        xyz[k+d]=xyz[other+d]
        normals[k+d]=normals[other+d]
      }
    }
  }
}
