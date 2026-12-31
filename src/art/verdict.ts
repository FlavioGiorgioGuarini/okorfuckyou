import { people } from '../story'

// The stitching order and the order in which the stitches break are different.
// Each stage owns one stitch, even if an earlier person survives.
export const stitch = [6, 9, 4, 12, 1, 7, 11, 3, 10, 5, 0, 8, 2, 13]
const totalCruelty=people.reduce((sum,p)=>sum+p.cruelty,0)

// Inverse of the projected area distribution measured by tools/art-probe.mjs.
// Preserve some white on the wrists even at 13 deaths.
const extent = [0,.32,.388,.437,.475,.506,.535,.564,.593,.621,.65,.681,.718,.773,1]
export const gloveMask=(deaths:number)=>extent[deaths]

export function expression(s:{ deaths:number, saves:number, cruelty:number, torn:number[] }) {
  const grief=s.saves/14
  const evil=.69*s.cruelty/totalCruelty+.31*s.deaths/14
  const width=.492+.193*evil-.069*grief
  const curve=.107+.264*evil-.348*grief
  const cuts=s.torn.reduce((mask,index)=>mask|(1<<stitch[index]),0)
  return {grief,evil,width,curve,cuts}
}
