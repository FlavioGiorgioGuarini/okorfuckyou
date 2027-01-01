import {Matrix4,Vector3,type DataTexture} from 'three'
import {Ink,pigment,smooth,plus,type P} from './ink'
import type {WorldState} from '../world'
import type {Chains} from './chains'

// A bead of water on the third suspension link. A convex glint inverts
// the iris as the camera travels from the carriage toward the temple.
export class Bead extends Ink{
  private readonly basis=new Matrix4()
  private readonly at=new Vector3()
  constructor(noise:DataTexture){super(pigment(noise,'INK'),2300)}
  draw(s:WorldState,chains:Chains){
    const t=s.shotAge??s.time
    this.visible=s.phase==='entry'&&t>=1.5&&t<4.2&&chains.visible
    if(!this.visible)return
    this.clearInk()
    chains.linkAt(11,this.basis)
    this.at.set(0,-.41,0).applyMatrix4(this.basis)
    const release=Math.max(0,t-3.68)
    const a=this.at.toArray() as P
    const radius=.133*(.5+.5*smooth((t-1.6)/1.14))
    const b=plus(a,[0,-.18-12*release*release,.037])
    const c=plus(b,[0,-radius*.34,.02])
    if(t<3.73)this.tube(a,b,.021,.43,radius*.68,9)
    this.tube(b,c,radius*.68,.55,radius,10)
    this.tube(c,plus(c,[0,-.133,.01]),radius,.25,.018,10)
    const centre=plus(c,[0,-.017,radius+.012])
    this.disc(centre,radius*.849,radius*.60,.034,14)
    const q=plus(centre,[.019*Math.cos(4*t),.013,.003])
    this.disc(q,radius*.39,radius*.39,1.94)
    this.disc(plus(q,[0,0,.002]),radius*.22,radius*.22,.013)
    this.disc(plus(q,[.022,-.021,.003]),.009,.008,1.99,7)
    this.line(plus(c,[-.10,0,.115]),plus(c,[-.064,-.075,.114]),.008,1.92,.002)
    this.finish()
  }
}
