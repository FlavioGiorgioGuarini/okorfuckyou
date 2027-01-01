import type {PerspectiveCamera} from 'three'
import type {WorldState} from '../world'
import {approach} from './attack'
import {smooth} from './ink'

/** In camera space the close plane is fixed. Travel and lens compression
 * are independent, so the grille, the cheek and the wall move in parallax. */
export function attackLens(s:WorldState,c:PerspectiveCamera){
  const e=s.event
  const p=c.projectionMatrix.elements
  if(s.phase==='entry'){
    const t=s.shotAge??s.time
    const reveal=(1-smooth((t-2.84)/2.56))*(s.reduced?.035:1)
    const track=smooth((t-2.55)/1.44),k=1-reveal
    const lift=smooth((t-.97)/1.03)
    c.position.x=k*c.position.x+reveal*(2.43-.68*track)
    c.position.z=k*c.position.z+reveal*(-9.54+.33*track)
    c.position.y=k*c.position.y+reveal*(1.09+1.79*lift-1.11*track)
    c.rotation.y=-reveal*(.89-.235*track)
    c.rotation.x=reveal*(-.007-.109*track)
    const zoom=1+.93*reveal
    p[0]*=zoom;p[5]*=zoom
    p[8]=p[8]*k-(c.aspect>=1.22?.355:0)*reveal
    p[9]=p[9]*k-.027*reveal
  }
  if(!e||e.kind==='calm')return
  const {reach,prep,shake}=approach(e)
  const k=e.reduced?.125:1
  const a=prep*k,b=reach*k
  let zoom=1
  const pressure=a+b
  p[9]=p[9]*(1-pressure)
  switch(e.kind){
    case 'bite':
      c.position.z-=4.12*b+.55*a
      c.position.y-=1.65*b+.36*a
      zoom+=.42*b
      break
    case 'eye':
      c.position.x+=1.38*a+.87*b
      c.position.z-=1.15*a+5.88*b
      c.position.y-=.03*b
      c.rotation.z-=.16*b
      zoom+=1.24*b
      break
    case 'fall':
      c.position.z-=1.16*a+4.96*b
      c.position.y+=1.69*a-1.6*b
      c.rotation.x+=1.11*a-.105*b
      c.rotation.z+=.082*e.direction*pressure
      break
    case 'plate':
      c.position.z-=7.48*a+4.59*b
      c.position.x+=2.73*a+1.47*b
      c.position.y+=2.18*a-.32*b
      c.rotation.z+=.18*e.direction*a-.29*b
      c.rotation.y-=.406*a
      zoom+=1.19*a+.24*b
      break
    case 'palms':
      c.position.z+=.83*pressure
      c.position.y-=.36*pressure
      break
    case 'double':
      c.position.y-=1.14*pressure
      c.rotation.x-=.397*a+.102*b
      c.position.x+=.44*a-.26*b
      break
    case 'reverse':
      c.position.z-=3.93*b
      c.position.y-=1.52*b
      zoom+=.59*b
      break
  }
  p[5]*=zoom;p[0]*=zoom
  c.position.y+=.058*shake
  c.rotation.z+=.013*shake
}
