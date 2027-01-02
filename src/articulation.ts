import type { Point } from './gesture'

export type Identity = {categoryName:string,score:number}
export type Anatomy = {
  /** Raw model label on the unmirrored camera. Never used as a vote or screen slot. */
  anatomy?:'Left'|'Right'
  confidence?:number
  face?:'palm'|'back'|'edge'
  fist?:boolean
}

// Camera points have already been mirrored for the player. Use the signed
// normal of the metacarpals so a rotation in the image does not flip the glove.
export function articulation(points:Point[],aspect:number,label?:Identity):Anatomy{
  const p=points.map(({x,y,z})=>({x,y:y/aspect,z}))
  const d=(i:number,j:number)=>Math.hypot(p[i].x-p[j].x,p[i].y-p[j].y,p[i].z-p[j].z)
  const scale=(d(0,9)+d(5,17))*.5
  if(scale<.035)return {}
  const cross=((p[5].x-p[0].x)*(p[17].y-p[0].y)-(p[5].y-p[0].y)*(p[17].x-p[0].x))/(d(0,9)*d(5,17))
  const anatomy=label&&label.score>=.6&&(label.categoryName==='Left'||label.categoryName==='Right')?label.categoryName:undefined
  const face=!Number.isFinite(cross)||Math.abs(cross)<.24?'edge':anatomy?
    (cross>0)===(anatomy==='Right')?'palm':'back':undefined
  const folded=(i:number)=>{
    const chain=d(i,i+1)+d(i+1,i+2)+d(i+2,i+3)
    return chain>.38*scale && d(0,i+3)<d(0,i+1)+.09*scale &&
      (d(i,i+3)<.84*chain || d(0,i+3)<d(0,i+1)-.13*scale)
  }
  // Reject an extended thumb. This observation is visual only, never
  // a substitute for one of the three admissible commands.
  const fist=[5,9,13,17].every(folded)&&d(4,9)<.96*scale&&d(4,0)<1.42*scale
  return {anatomy,confidence:label?.score,face,fist}
}
