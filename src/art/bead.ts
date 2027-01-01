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
    const load=smooth((t-2.93)/.68)
    const b=plus(a,[.029*load*Math.sin(13*t)*Math.exp(-release*18),-.128-.093*load-12*release*release,.037])
    const c=plus(b,[0,-radius*.34,.02])
    if(t<3.73)this.tube(a,b,.018*(1-.85*load),.43,radius*.57,18)
    let top=b,r0=radius*.57
    for(let i=1;i<=13;i++){
      const angle=(i-2)*.179
      const next=plus(c,[0,-radius*.88*Math.sin(angle),0])
      const r=radius*Math.max(.003,Math.cos(angle))
      this.tube(top,next,r0,.21+.23*Math.abs(Math.cos(i*.38)),r,18)
      top=next;r0=r
    }
    const centre=plus(c,[0,-.017,radius+.004])
    this.disc(centre,radius*.69,radius*.48,.065,32)
    const q=plus(centre,[.019*Math.cos(4*t),.013,.003])
    this.disc(q,radius*.31,radius*.29,1.69,28)
    this.disc(plus(q,[0,0,.002]),radius*.185,radius*.18,.013,24)
    this.disc(plus(q,[.022,-.021,.003]),.009,.008,1.99,7)
    this.line(plus(c,[-.10,0,.115]),plus(c,[-.064,-.075,.114]),.008,1.92,.002)
    this.finish()
  }
}
