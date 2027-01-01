import type {DataTexture} from 'three'
import {Ink,pigment,type P} from './ink'
import {gallery,places,type RailTravel} from './placePlan'

/** One profile shared with the visible corridor shell. This also covers
 * the high crown in the chapel, where the roof slopes from a centre ridge. */
export function shellPoint(stage:number,i:number,z:number,r=1):P{
  const bay=places[stage]
  const a=(i+.5)*2*Math.PI/bay.sides,x=Math.cos(a),y=Math.sin(a)
  const side=Math.abs(x)<.01?0:Math.sign(x)*Math.max(8.11,Math.abs(x)*bay.radius+gallery)
  return [side*r,y*(y>0?bay.ceiling:5.56)*r+.36,z]
}
const ridges=places.map((bay,index)=>{
  const left=Math.floor((bay.sides-1)/4)
  const one=shellPoint(index,left,0),second=shellPoint(index,left+1,0)
  return {x:one[0],y:one[1],slope:(second[1]-one[1])/(second[0]-one[0])}
})
export function roof(stage:number,rail:RailTravel,x:number){
  const crown=ridges[stage]
  const local=-Math.abs(x)/rail.width
  return (crown.y+(local-crown.x)*crown.slope)*rail.vertical
}
export const deck=-3.584

/** Load path from the outer face of each rigid rail to the moving ceiling or
 * grating. The shoe is rigid, the boxed web is cut to length and only the
 * outer face of the roof plate is raked. Contact planes have independent
 * vertices rather than offsetting one surface into the other. */
export class Trestles extends Ink {
  constructor(grain:DataTexture){
    super(pigment(grain,'ENAMEL'),7800)
    this.name='Portali di scarico'
  }
  private shoe(x:number,z:number,w:number,d:number,a:number,b:number,c:number,end=b){
    const l:P=[x-w,a,z-d],r:P=[x+w,a,z-d],u:P=[x-w,a,z+d],v:P=[x+w,a,z+d]
    const L:P=[x-w,b,z-d],R:P=[x+w,end,z-d],U:P=[x-w,b,z+d],V:P=[x+w,end,z+d]
    this.quad(l,r,R,L,c*.61);this.quad(u,v,V,U,c)
    this.quad(l,u,U,L,c*.69);this.quad(r,v,V,R,c*.69)
    this.quad(l,r,v,u,.15);this.quad(L,R,V,U,.29)
  }
  draw(stage:number,rail:RailTravel){
    this.clearInk()
    for(const lane of rail.lanes){
      const {x,bearing:y,up}=lane
      const far=up===1?roof(stage,rail,x):deck*rail.vertical
      const left=up===1?roof(stage,rail,x-.362):far
      const right=up===1?roof(stage,rail,x+.362):far
      const inner=y+up*.097
      const outer=far-up*.164
      for(let j=0;j<8;j++){
        const z=rail.module-2-j*4
        if(z< -23.65||z>1.63)continue
        this.shoe(x,z,.248,.251,y,inner,.52)
        this.shoe(x,z,.086,.099,inner,outer,.43)
        for(let side=-1;side<=1;side+=2)
          this.shoe(x+side*.112,z,.026,.186,inner,outer,.73)
        this.shoe(x,z,.362,.298,outer,left,.35,right)
      }
    }
    this.finish()
  }
}
