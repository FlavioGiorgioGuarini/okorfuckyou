export type Point = { x: number, y: number, z: number }
export type Choice = 'yes' | 'no'
export type Hand = {
  points: Point[]
  side: 'left' | 'right'
  gesture: Choice | 'open' | 'none'
}

function distance(a: Point, b: Point, depth = 1) {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z - b.z) * depth)
}

/** The landmarks use image width as depth unit. Correct for a non-square camera. */
export function recognize(points: Point[], aspect = 1): Hand['gesture'] {
  if (points.length !== 21 || !Number.isFinite(aspect) || aspect <= 0 ||
    points.some(p => !Number.isFinite(p.x+p.y+p.z) || p.x < 0 || p.y < 0 || p.x > 1 || p.y > 1)) return 'none'
  const p = points.map(({x,y,z}) => ({x, y: y / aspect, z}))
  const d = (a: number,b: number,depth = 1) => distance(p[a],p[b],depth)
  const scale = (d(0,9) + d(5,17)) / 2
  if (scale < .035 || d(5,17,0) < .38 * scale) return 'none'
  const up = (tip: number) => {
    const base = tip - 3
    const length = d(base,base+1) + d(base+1,base+2) + d(base+2,tip)
    return d(base,tip) > .88 * length && d(0,tip) > d(0,tip-2) + .17 * scale
      && p[base].y - p[tip].y > .21 * scale
  }
  if (!up(12)) return 'none'
  const index = up(8), ring = up(16), little = up(20)
  if (ring && little) {
    // Pinch must leave an aperture between both proximal joints.
    if (d(4,8,0) < .29*scale && d(4,8) < .43*scale &&
        d(3,6,0) > .27*scale && d(6,8) > .17*scale && !index) return 'yes'
    if (index && d(4,8,0) > .48*scale) return 'open'
  }
  const folded = (tip: number) => d(0,tip) < d(0,tip-2) + .045*scale
    && p[tip].y > p[tip-2].y - .12*scale
  if (!index && !ring && !little && folded(8) && folded(16) && folded(20)
      && d(4,9) < .94*scale && p[12].y + .45*scale < Math.min(p[8].y,p[16].y,p[20].y,p[4].y)) return 'no'
  return 'none'
}

type Response = { progress: number, choice?: Choice, hint: string }
const idle = (hint: string): Response => ({ progress: 0, hint })
export const MAX_GAP = 180

/** Advances only from distinct, timestamped video frames. Never drive this with rAF. */
export class Gate {
  private last = -Infinity
  private began = 0
  private key = ''
  private locked = false
  private need = new Set<Hand['side']>()
  private palm = 0

  reset(requireRelease = false) {
    this.key = ''
    this.last = -Infinity
    this.locked = requireRelease
    if (!requireRelease) this.need.clear()
  }

  private hold(key: string, time: number, ms: number) {
    if (!Number.isFinite(time)) { this.key = ''; return 0 }
    if (key !== this.key || time - this.last > MAX_GAP || time <= this.last) {
      this.key = key
      this.began = time
    }
    this.last = time
    return Math.min(1, (time - this.began) / ms)
  }

  calibrate(hands: Hand[], time: number) {
    const ok = hands.length === 2 && hands[0].side !== hands[1].side &&
      hands.every(h => h.gesture === 'open' && h.points.length === 21) &&
      Math.abs(hands[0].points[9].x - hands[1].points[9].x) > .17
    if (!ok) {
      this.key = ''
      this.palm = 0
      return { progress: 0, ready: false, hint: 'Mostra entrambi i palmi aperti e separati' }
    }
    const progress = this.hold('calibration', time, 650)
    const size = hands.reduce((sum,h) => sum + distance(h.points[0],h.points[9],0),0) / 2
    this.palm = this.palm && progress ? .8*this.palm + .2*size : size
    return { progress, ready: progress >= 1, hint: 'Tieni i palmi fermi' }
  }

  update(hands: Hand[], time: number, pair: boolean): Response {
    const invalid = (hint: string) => {
      this.key = ''
      return idle(hint)
    }
    if (!hands.length) return invalid('Mani fuori campo')
    if (hands.length > 2 || (hands.length === 2 && hands[0].side === hands[1].side)) return invalid('Separa le mani')
    if (this.palm && hands.some(h => h.points.length !== 21 ||
      distance(h.points[0],h.points[9],0) < this.palm*.41)) return invalid('Avvicina le mani')
    if (this.locked) {
      const released = hands.every(h => h.gesture === 'open') &&
        [...this.need].every(s => hands.some(h => h.side === s))
      const cue = this.need.size===2 ? 'Riapri entrambi i palmi'
        : this.need.has('left') ? 'Riapri il palmo a sinistra'
        : this.need.has('right') ? 'Riapri il palmo a destra' : 'Riapri il palmo'
      if (!released) return invalid(cue)
      if (this.hold('release',time,130) === 1) this.reset(false)
      return idle(this.locked ? cue : 'Pronto')
    }
    if (hands.some(h => h.gesture === 'none')) return invalid('Gesto incerto')
    const votes = hands.filter(h => h.gesture === 'yes' || h.gesture === 'no')
    if (votes.length === 2 && votes[0].gesture !== votes[1].gesture) return invalid('Gesti discordanti')
    if (pair && votes.length !== 2) return invalid('Fai lo stesso gesto con entrambe le mani')
    if (!votes.length) return invalid('Scegli')
    const choice = votes[0].gesture as Choice
    const signature = hands.map(h => h.side+h.gesture).sort().join()
    const progress = this.hold(String(pair)+signature,time,pair ? 700 : 450)
    if (progress === 1) {
      this.need = new Set(votes.map(h => h.side))
      this.reset(true)
      return { progress, choice, hint: choice === 'yes' ? 'Sì' : 'No' }
    }
    return { progress, hint: choice === 'yes' ? 'Sì · mantieni' : 'No · mantieni' }
  }
}
