import {articulation,type Anatomy,type Identity} from './articulation'

export type Point = { x: number, y: number, z: number }
export type Choice = 'yes' | 'no'
export type Hand = Anatomy & {
  points: Point[]
  /** Width / height of the actual inference frame. Unit-square for synthetic poses. */
  aspect?: number
  side: 'left' | 'right'
  gesture: Choice | 'open' | 'none'
}

function distance(a: Point, b: Point, depth = 1) {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z - b.z) * depth)
}

export function validLandmarks(points: Point[], aspect = 1) {
  if (!Number.isFinite(aspect) || aspect <= 0 || !Array.isArray(points) || points.length !== 21) return false
  for (const p of points) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z) ||
        p.x < 0 || p.y < 0 || p.x > 1 || p.y > 1) return false
  }
  return true
}

function palmSize(hand: Hand) {
  const wrist = hand.points[0], knuckle = hand.points[9]
  return Math.hypot(wrist.x - knuckle.x, (wrist.y - knuckle.y) / (hand.aspect ?? 1))
}

function usable(hand: Hand) {
  return (hand.side === 'left' || hand.side === 'right') &&
    validLandmarks(hand.points, hand.aspect) && palmSize(hand) > 0
}

/** Raw, mirrored landmarks. No filtering, interpolation or cutscene data in this path. */
export function cameraHands(landmarks: Point[][], width: number, height: number, labels?:Identity[][]): Hand[] {
  const aspect = width / height
  // Do not turn a malformed second detection into an apparent single-hand vote.
  if (!Number.isFinite(aspect) || width <= 0 || height <= 0 || landmarks.length > 2 ||
      !landmarks.every(points => validLandmarks(points, aspect))) return []
  const hands = landmarks.map<Hand>((hand,i) => {
    const points = hand.map(({x,y,z}) => ({ x: 1 - x, y, z }))
    const detail=articulation(points,aspect,labels?.[i]?.[0])
    return { ...detail, points, aspect, side: points[9].x < .5 ? 'left' : 'right', gesture: detail.fist?'none':recognize(points, aspect) }
  })
  // Screen side drives the mirrored gloves. Reject coincident or crossing detections.
  if (hands.length === 2) {
    hands.sort((a,b) => a.points[9].x - b.points[9].x)
    hands[0].side = 'left'
    hands[1].side = 'right'
    if (hands[1].points[9].x - hands[0].points[9].x < .1) {
      hands[0].gesture = hands[1].gesture = 'none'
    }
  }
  return hands
}

/** The landmarks use image width as depth unit. Correct for a non-square camera. */
export function recognize(points: Point[], aspect = 1): Hand['gesture'] {
  if (!validLandmarks(points, aspect)) return 'none'
  const p = points.map(({x,y,z}) => ({x, y: y / aspect, z}))
  const d = (a: number,b: number,depth = 1) => distance(p[a],p[b],depth)
  const scale = (d(0,9) + d(5,17)) / 2
  if (!Number.isFinite(scale) || scale < .035 || d(5,17,0) < .38 * scale || d(0,9,0) < .38 * scale) return 'none'
  // Reject collapsed joints before evaluating the pose, including the curled fingers.
  for (let i=1;i<=20;i++) {
    if (d(i, i%4===1 ? 0 : i-1) < .018 * scale) return 'none'
  }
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
    if (index && (d(4,8,0) > .48*scale || d(4,8,0) > .37*scale && d(4,8)>.46*scale &&
      d(5,8)>.91*(d(5,6)+d(6,7)+d(7,8)))) return 'open'
  }
  const folded = (tip: number) => d(0,tip) < d(0,tip-2) + .045*scale
    && p[tip].y > p[tip-2].y - .12*scale
  if (!index && !ring && !little && folded(8) && folded(16) && folded(20)
      && d(4,9) < .94*scale && p[12].y + .45*scale < Math.min(p[8].y,p[16].y,p[20].y,p[4].y)) return 'no'
  return 'none'
}

// A screen slot is not a hand ID. Bind a hold to both fields, sorting by
// slot so changes to the detector's array order cannot interrupt it.
// Synthetic providers without handedness keep the original screen rule.
export function handPattern(hands:Hand[]){
  return hands.map(h=>h.side+':'+(h.anatomy??'?')).sort().join(',')+'@'+(hands[0]?.aspect??1)
}
export function uncertainIdentity(hands:Hand[]){
  return hands.some(h=>h.confidence!==undefined&&!h.anatomy)
    || (hands.length===2&&hands[0].anatomy!==undefined&&hands[0].anatomy===hands[1].anatomy)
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
  private need = new Map<Hand['side'],Hand['anatomy']>()
  private palm = 0
  private lostAt?: number

  reset(requireRelease = false) {
    this.key = ''
    this.last = -Infinity
    this.locked = requireRelease
    this.lostAt = undefined
    if (!requireRelease) this.need.clear()
  }

  resetAfterSkip() {
    // Both hands signed the skip, even if a single hand entered the cutscene.
    this.reset(true)
    this.need.set('left',undefined)
    this.need.set('right',undefined)
  }

  private hold(key: string, time: number, ms: number) {
    if (!Number.isFinite(time) || time <= this.last) { this.key = ''; return 0 }
    if (key !== this.key || time - this.last > MAX_GAP) {
      this.key = key
      this.began = time
    }
    this.last = time
    return Math.min(1, (time - this.began) / ms)
  }

  calibrate(hands: Hand[], time: number) {
    const ok = hands.length === 2 && !uncertainIdentity(hands) && hands[0].side !== hands[1].side &&
      hands.every(h => h.gesture === 'open' && usable(h)) && hands[0].aspect === hands[1].aspect &&
      Math.abs(hands[0].points[9].x - hands[1].points[9].x) > .17
    if (!ok) {
      this.key = ''
      this.palm = 0
      return { progress: 0, ready: false, hint: hands.length
        ? 'Mostra entrambi i palmi aperti e separati' : 'Mostra i palmi in buona luce' }
    }
    const progress = this.hold('calibration'+handPattern(hands), time, 650)
    const size = (palmSize(hands[0]) + palmSize(hands[1])) / 2
    this.palm = this.palm && progress ? .8*this.palm + .2*size : size
    return { progress, ready: progress >= 1, hint: 'Tieni i palmi fermi' }
  }

  update(hands: Hand[], time: number, pair: boolean): Response {
    const invalid = (hint: string) => {
      this.key = ''
      return idle(hint)
    }
    if (!hands.length) {
      this.lostAt ??= time
      return invalid(time-this.lostAt > 1800 ? 'Illumina le mani e torna in campo' : 'Mani fuori campo')
    }
    this.lostAt = undefined
    if (hands.length > 2 || !hands.every(usable)) return invalid('Gesto incerto')
    if (hands.length === 2 && (hands[0].side === hands[1].side || hands[0].aspect !== hands[1].aspect ||
        Math.abs(hands[0].points[9].x - hands[1].points[9].x) < .1)) return invalid('Separa le mani')
    if (this.palm && hands.some(h => palmSize(h) < this.palm*.41)) return invalid('Avvicina le mani')
    if(uncertainIdentity(hands))return invalid('Mostra bene le dita e separa le mani')
    const signature = handPattern(hands)+hands.map(h => h.side+h.gesture).sort().join()
    if (this.locked) {
      const released = hands.every(h => h.gesture === 'open') &&
        // A known signing hand can reopen on either side after crossing.
        [...this.need].every(([side,id]) => hands.some(h => id ? h.anatomy===id : h.side===side))
      const cue = this.need.size===2 ? 'Riapri entrambi i palmi'
        : this.need.get('left') || this.need.get('right') ? 'Riapri la mano che ha scelto'
        : this.need.has('left') ? 'Riapri il palmo a sinistra'
        : this.need.has('right') ? 'Riapri il palmo a destra' : 'Riapri il palmo'
      if (!released) return invalid(cue)
      if (this.hold('release'+signature,time,130) === 1) this.reset(false)
      return idle(this.locked ? cue : 'Pronto')
    }
    if (hands.some(h=>h.fist)) return invalid('Pugno chiuso · riapri la mano')
    if (hands.some(h => h.gesture === 'none')) return invalid('Gesto incerto')
    const votes = hands.filter(h => h.gesture === 'yes' || h.gesture === 'no')
    if (votes.length === 2 && votes[0].gesture !== votes[1].gesture) return invalid('Gesti discordanti')
    if (pair && votes.length !== 2) return invalid('Fai lo stesso gesto con entrambe le mani')
    if (!votes.length) return invalid('Scegli')
    const choice = votes[0].gesture as Choice
    const progress = this.hold(String(pair)+signature,time,pair ? 700 : 450)
    // Even an interrupted hold must be released by the signing hand.
    this.need.clear()
    for(const hand of votes)this.need.set(hand.side,hand.anatomy)
    if (progress === 1) {
      this.reset(true)
      return { progress, choice, hint: choice === 'yes' ? 'Sì' : 'No' }
    }
    return { progress, hint: choice === 'yes' ? 'Sì · mantieni' : 'No · mantieni' }
  }
}
