import { people, CHOICES, MOBILE, type Verdict } from './story'
import {part,serial,signature} from './art/castScore'
import originals from './people.json'

/** One breath group. Times are seconds on the unpitched voice master. */
export type Syllable = readonly [onset:number, duration:number, stress:number, bend:number, vowel:number]
export type Performance = {
  title:string, hz:number, rough:number, lateral:number, lift:number, recoil:number,
  squint:number, curl:number, flutter:number, syllables:readonly Syllable[]
}
function line(title:string, hz:number, rough:number, lateral:number, lift:number, recoil:number,
              squint:number, curl:number, flutter:number, syllables:Syllable[]):Performance {
  return {title,hz,rough,lateral,lift,recoil,squint,curl,flutter,syllables}
}

// Each pair is composed for one physical prop. First the lament, then the laugh.
// Vowel indices are ordered from a closed /u/ to the open and front vowels of the scream.
const scores:readonly Performance[] = [
  // Lea — a cough through the bars, then three rings of the keys.
  line('Tosse al tornello',108,.37,-.31,-.42,.51,.73,.38,5.2,[[.15,.42,.67,3,1],[.66,.35,.84,-3,3],[1.09,1.58,1,6,2]]),
  line('Tre giri di chiave',73,.46,.39,.33,.41,.38,.72,6.1,[[.13,.37,1,1,2],[.59,.41,.87,-2,3],[1.07,.59,.79,1,1],[2.12,.51,.41,-4,0]]),
  // Dario — flooded pipe, a throat clearing in a descending cascade.
  line('Quasi annegato',96,.72,.74,-.31,.32,.6,.81,4.4,[[.09,1.11,.78,5,0],[1.33,1.58,1,-2,2]]),
  line('Risacca',66,.82,-.63,.65,.72,.52,.33,5.1,[[.18,.56,.95,4,0],[.82,.33,1,2,1],[1.2,.28,.84,0,2],[1.52,.23,.7,-3,1],[1.83,.77,.68,-3,0]]),
  // Nora — the pitching lift, recoil of a cut cable.
  line('Corsa a vuoto',123,.49,-.56,.53,.78,.85,.39,6.7,[[.22,1.87,1,7,3],[2.16,.54,.67,-5,1]]),
  line('Strappo del cavo',82,.54,.57,-.27,.91,.63,.66,6.9,[[.08,.24,.8,1,3],[.39,.22,.93,2,2],[.66,.32,1,3,3],[1.45,.65,.86,-4,2],[2.26,.37,.45,-2,0]]),
  // Ivo — interrupted ventilation.
  line('Apnea',105,.59,.18,-.73,.63,.94,.71,4.8,[[.1,.71,.83,-1,0],[.99,.23,.69,3,1],[1.37,1.56,1,7,3]]),
  line('Valvole',61,.71,-.25,.78,.86,.29,.88,7.5,[[.13,.32,1,1,1],[.52,.29,.93,0,2],[1.1,.33,1,2,3],[1.48,.31,.89,0,2],[1.96,.79,.78,-3,1]]),
  // Ada — a whistling, constricted jaw giving way to pressure.
  line('Sfogo',142,.46,-.28,.79,.41,.82,.77,7.9,[[.15,1.45,.74,6,4],[1.69,1.07,1,-3,2]]),
  line('Sfiato',77,.68,.84,.12,.48,.54,.72,4.6,[[.21,.51,.63,2,3],[.78,.44,.84,3,2],[1.3,.46,1,1,1],[1.88,.36,.91,-1,2],[2.34,.4,.6,-3,1]]),
  // Rami — repeated short closures, teeth chattering.
  line('Brivido',111,.58,.42,-.45,.39,.69,.65,9.3,[[.12,.27,.68,2,1],[.45,.29,.76,0,1],[.8,.29,.82,1,2],[1.15,.31,.72,-2,1],[1.57,1.14,1,3,0]]),
  line('Presa di gelo',87,.52,-.43,.55,.37,.81,.39,9.8,[[.14,.24,.9,3,2],[.42,.23,.94,2,3],[.69,.22,.99,1,2],[.95,.27,.93,-1,1],[1.56,.59,.76,1,2],[2.27,.41,.45,-4,0]]),
  // Elia — uneven mechanical downstrokes of the stamp.
  line('Sigillo',91,.91,-.76,-.55,.85,.71,.55,6.3,[[.08,.91,.98,2,2],[1.2,.53,.81,-1,0],[1.91,.92,1,6,1]]),
  line('Inchiostro',56,.88,.67,.67,.94,.46,.98,5.9,[[.09,.45,1,1,2],[.67,.42,1,-1,1],[1.26,.36,1,-1,2],[1.75,.43,.85,-2,2],[2.28,.55,.76,-4,0]]),
  // Mina — an organ tone, its broken upper partial.
  line('Voce vuota',132,.25,.23,.63,.24,.56,.24,5.6,[[.17,2.52,1,5,2]]),
  line('Controcanto',81,.31,-.78,.41,.63,.83,.5,5.7,[[.27,.57,1,3,2],[.92,.34,.7,-4,4],[1.39,.61,.92,2,3],[2.07,.67,.74,-5,1]]),
  // Vera — sharp inhale, prolonged tension of the needle.
  line('Pelle tesa',119,.56,-.63,.08,.72,.76,.98,7.3,[[.09,.31,.74,6,4],[.59,1.77,1,-1,2],[2.45,.4,.58,-4,0]]),
  line('Cruna',69,.66,.28,-.48,.88,.31,.93,7.1,[[.18,.25,.77,3,4],[.58,.53,1,1,3],[1.19,.28,.94,3,2],[1.53,.61,.81,0,1],[2.39,.4,.49,-4,0]]),
  // Teo — a relay skips then arcs.
  line('Circuito aperto',117,.84,.72,-.26,.95,.56,.85,8.6,[[.13,.53,.79,-1,1],[.84,.56,.86,3,3],[1.49,.18,.57,2,0],[1.74,1.15,1,5,2]]),
  line('Corto',64,.91,-.58,.51,.78,.74,.85,8.4,[[.14,.33,1,4,2],[.53,.26,.88,2,2],[1.14,.21,.97,2,3],[1.41,.2,1,3,3],[1.65,.23,.95,1,2],[2.02,.85,.89,-5,1]]),
  // Lia — the first breath after surfacing.
  line('Affioramento',102,.41,-.37,.68,.45,.56,.43,4.2,[[.31,.74,.64,4,0],[1.21,1.68,1,3,3]]),
  line('Bolla',71,.58,.75,-.12,.59,.67,.52,5.3,[[.16,.4,.76,-1,0],[.65,.51,1,5,2],[1.29,.35,.83,2,2],[1.78,.88,.61,-4,1]]),
  // Bruno — a dragging rasp along sheet metal.
  line('Lenzuolo',86,.96,.53,-.68,.22,.88,.79,5.5,[[.11,1.65,1,2,1],[1.97,.78,.83,-5,0]]),
  line('Raschio',59,.98,-.84,.25,.67,.27,.89,4.1,[[.2,.74,.91,2,1],[1.05,.42,1,1,3],[1.61,.39,.8,-2,2],[2.1,.74,.76,-4,1]]),
  // Siro — a clamp releasing in two movements.
  line('Mandibola serrata',94,.85,-.54,-.58,.72,.93,.9,6.4,[[.13,.64,.65,0,0],[.86,1.13,.94,4,1],[2.09,.85,1,6,3]]),
  line('Spaccaferro',54,.87,.49,.79,.98,.69,.86,6.2,[[.08,.55,1,1,2],[.71,.33,.97,-1,3],[1.15,.27,.93,0,2],[1.5,.51,1,-2,2],[2.12,.73,.94,-5,0]]),
  // Alma — a single breath split between two registers.
  line('Ultimo fiato',113,.73,.12,.46,.75,.98,.64,5.8,[[.1,.85,.67,6,2],[1.03,1.89,1,-2,3]]),
  line('La tua voce',58,.94,-.21,.84,.96,.85,.98,7.2,[[.12,.48,.79,-2,0],[.66,.23,.78,2,2],[.92,.22,.89,4,3],[1.19,.27,.98,2,2],[1.54,.35,1,0,3],[1.99,.94,.97,-3,2]]),
]

// The double gestures carry a longer phrase. The single gestures recede into
// the tunnel first. The stamp starts muffled, followed by a full second register.
export const performances:readonly Performance[] = scores.map((p,key)=>{
  const pair=originals[key>>1].pair
  const head=p.syllables[0][0]
  const last=p.syllables[p.syllables.length-1]
  const attack=key===20 ? .63 : key===11 ? .42 : .223+head*.36
  const end=pair ? 2.71+(key%5)*.045 : 2.13+(key%6)*.061
  const factor=(end-attack)/(last[0]+last[1]-head)
  const syllables=p.syllables.map(([start,duration,pressure,bend,vowel],j):Syllable=>[
    attack+(start-head)*factor, duration*factor,
    key===13 ? [.4,.54,.79,.92,1][j] : pressure, bend,
    key===13 && j<2 ? 0 : vowel
  ])
  return {...p,syllables}
})

/** Keep the recorded stems in room order. Mobile voices use a whisper
 * stem with the same single-hand duration. A performance is attached to
 * the stable ID, so a mobile visit never shifts another actor's accent. */
export function voiceKey(slot:number,dead:boolean){
  const ward=people[slot].wardId
  return 2*(ward===MOBILE?8:ward)+Number(dead)
}
function inflection(p:Performance,id:string,dead:boolean,title:string){
  const [,age,build]=part(id)
  if(!age)return p
  const side=signature(id,9)>.5?1:-1
  const timing=signature(id,dead?21:22)-.5
  const syllables=p.syllables.map(([start,duration,pressure,bend,vowel],j):Syllable=>[
    start+.076*timing,duration*(1+.092*timing),
    pressure*(.84+.16*signature(id,23+j)),bend+side*timing*1.6,vowel
  ])
  return {...p,title:title+' · '+(dead?'silenzio':'risposta'),syllables,
    rough:.4*p.rough+.42*age/72,hz:p.hz*(1-.09*build+.09*timing),
    lateral:side*(.21+.53*signature(id)),recoil:.21+.68*signature(id,11),
    flutter:4.7+4.5*signature(id,10),lift:p.lift*(.6+.47*signature(id,12))}
}

export type Reaction = {
  index:number, dead:boolean, pair:boolean, key:number, performance:Performance,
  deaths:number, cruelty:number, streak:number, intensity:number, side:number,
  rate:number, gain:number, seed:number
}

export function reactionFor(index:number,dead:boolean,pair:boolean,history:readonly Verdict[],campaign=1):Reaction {
  if (!Number.isInteger(index)||!people[index]) throw new RangeError('Persona fuori dal tunnel')
  const {id,name}=people[index]
  const key=voiceKey(index,dead)
  let deaths=0, cruelty=0, streak=0, seed=(17+Math.imul(Math.trunc(campaign)-1,2654435761))>>>0
  for (const v of history) {
    if(v.dead) { deaths++; cruelty+=people[v.index].cruelty }
    streak=v.dead===dead ? streak+1 : 0
    seed=(Math.imul(seed,31)+v.index*2+Number(v.dead))>>>0
  }
  seed=(Math.imul(seed,41)+serial(id))>>>0
  const memory=(seed%997)/997
  const p=inflection(performances[key],id,dead,name)
  const weight=dead ? cruelty/32 : (history.length-deaths)/CHOICES
  const intensity=.68+.13*weight+.045*Math.min(1,streak/4)+.04*memory+(pair? .22:0)
  const side=Math.max(-1,Math.min(1,p.lateral+(memory-.5)*.24))
  const rate=Math.max(.967,1.008-.022*weight+.024*(memory-.5)+.028*(signature(id,19)-.5))
  const gain=(pair? .87:.67)*(.94+.05*weight+.01*memory)
  return {index,dead,pair,key,performance:p,deaths,cruelty,streak,intensity,side,rate,gain,seed}
}

export type ReactionPose = Pick<Reaction,'index'|'dead'|'pair'> & {
  seconds:number, amount:number, voice:number, jaw:number, smile:number, grief:number,
  lipCurl:number, purse:number, sneer:number, cheek:number, browInner:number, browDown:number,
  blink:number, squint:number, eyeWide:number, tongue:number, tremor:number, tear:number,
  pupil:number, teeth:number, lookDown:number, approach:number, strain:number, warp:number,
  glitch:number, asymmetry:number, pitch:number, yaw:number, roll:number, breath:number
}
const sat=(x:number)=>Math.min(1,Math.max(0,x))
const ramp=(x:number)=>{const u=sat(x);return u*u*(3-2*u)}
const bump=(x:number,w:number)=>Math.exp(-((x/w)**2))

/** Shared air-pressure curve for the larynx and the mouth. */
export function pressure(s:Syllable, t:number, dead:boolean) {
  const x=(t-s[0])/s[1]
  if (x<=0||x>=1) return 0
  const rise=dead? .21:.32
  const attack=ramp(x/rise)
  const release=ramp((1-x)/(dead? .65:.47))
  return s[2]*attack*release*(dead ? 1-.27*x : .75+.25*Math.sin(Math.PI*x))
}

// Shared by the edit, lip contact and sound. Independent of pitch/rate.
const rescueMarks=[.47,.61,.52,.67,.53,.72,.48,.67,.56,.54,.58,.75,.68,.76]
const cutMarks=[.89,.87,.69,.76,.87,1.08,.74,1.31,.47,.82,.68,1.41,1.02,1.33]
export function reactionTiming(index:number,dead:boolean){
  const {wardId,id}=people[index]
  const at=wardId===MOBILE?(dead?.86:.586):(dead?cutMarks:rescueMarks)[wardId]
  return part(id)[1]?at+.084*(signature(id,dead?23:24)-.5):at
}
/** A single support interval. First draw taut, then hold the displaced
 * tissue for several rendered frames and progressively close the seam. */
export function fracture(index:number,pair:boolean,age:number){
  const u=age-reactionTiming(index,false),pull=.064+(index%4)*.014
  const hold=.093+(index%3)*.016+(pair?.044:0)
  const release=.188+(index%5)*.021+(pair?.064:0)
  return ramp(1+u/pull)*(1-ramp((u-hold)/release))
}

export function reactionPose(r:Reaction,seconds:number,reduced:boolean):ReactionPose {
  const {index,dead,pair,performance:p,intensity,side}=r
  const t=seconds*r.rate
  const hold=ramp(t/.13)*ramp((3.44-seconds)/.64)
  const amount=sat(intensity*hold)
  let voice=0, close=0, press=0, lips=0, inhalation=0
  for(const s of p.syllables) {
    const ph=pressure(s,t,dead)
    voice+=ph
    inhalation+=Math.exp(-Math.abs(t-s[0])*(t<s[0]?18:39))*.41 +
      .44*Math.exp(-Math.abs(t-s[0]-(dead ? .022 : .054))*(dead ? 31 : 14))
    lips+=ph*s[4]/4
    close+=bump(t-s[0]+.012,.052)*s[2]
    press+=bump(t-s[0]-s[1]*.32,s[1]*.36)*s[2]
  }
  press*=hold
  const wave=Math.sin(6.283185*p.flutter*t+(r.seed%7))
  const motion=reduced? .28:1
  const tremor=wave*amount*motion*(.17+.28*voice+.16*p.rough)
  const force=sat(voice*intensity)
  const tension=sat(.28*amount+.62*force+.1*press)
  const smile=dead?sat(.4*amount+.56*force+.07*press):0
  const grief=dead?0:sat(.51*amount+.47*force+.09*press)
  const beat=motion*(press-.55*close)
  const twist=motion*amount*side
  const gasp=bump(t-.15,.16)+.68*bump(t-2.96,.19)
  const glitchAt=reactionTiming(index,dead)
  const glitch=!dead&&!reduced?fracture(index,pair,seconds):0
  const pose:ReactionPose = {
    index,dead,pair,seconds,amount,voice:force,
    jaw:sat(.11*amount+.8*force+.08*lips+.05*tremor),
    smile,grief,lipCurl:sat(p.curl*tension+.12*force),purse:sat((1-lips)*(.22*amount+.44*force)),
    sneer:sat(p.rough*tension),cheek:sat(.83*smile+.36*grief+.09*press),
    browInner:sat(.92*grief+.19*amount+.12*force),browDown:sat(.44*smile+p.rough*.38*tension),
    blink:sat(amount*(.8*close+.39*bump(t-2.88,.12))*motion),squint:sat(p.squint*tension+.12*grief),
    eyeWide:sat(gasp*amount*(dead? .83:.44)),tongue:sat((.14+.52*lips)*force),
    tremor,tear:dead?0:sat(amount*ramp((t-.46)/.72)*(.39+.53*grief)),glitch,
    asymmetry:side*tension,pitch:motion*amount*(p.lift*.46+p.recoil*(dead? .46:-.46)*beat),
    yaw:twist*(.14+.41*Math.sin(2.4*t)+.18*press),roll:twist*(.19+.23*Math.sin(3.2*t+.45)),
    breath:sat(.25*gasp*amount+.39*force+inhalation*hold),
    pupil:0,teeth:0,lookDown:0,approach:0,strain:0,warp:0
  }

  // Distinct contact, anticipation, recoil and release gestures, evaluated in
  // continuous time. Each corrective is layered over the shared jaw performance.
  const ease=(start:number,duration:number)=>hold*ramp((t-start)/duration)
  const hit=(at:number,width:number)=>hold*bump(t-at,width)
  const shiver=motion*Math.sin(t*46)*hold
  switch (r.key) {
    case 0: // Lea pulls the upper lip inward, then the lower lip.
      pose.lipCurl=sat(pose.lipCurl+.79*hit(.32,.18)+.6*hit(.87,.24))
      pose.purse=sat(pose.purse+.67*hit(.54,.18))
      break
    case 1: // First involuntary smile. The corners slip, hesitate and snap back.
      pose.smile=sat(smile*(.47+.5*ease(.62,.44))+.42*hit(.34,.095)+.24*hit(.59,.086))
      pose.asymmetry+=.26*hit(.36,.14)
      break
    case 2: // Dario represses the cry behind lowering eyelids.
      pose.blink=sat(pose.blink+.64*ease(.13,.41)-.34*ease(1.52,.62))
      pose.jaw*=1-.56*hit(.65,.39)
      pose.purse=sat(pose.purse+.58*hit(.69,.48))
      break
    case 3: // One corner arrives nearly half a second before the other.
      pose.asymmetry=-.96*ease(.16,.3)+.77*ease(.69,.49)
      pose.sneer=sat(pose.sneer+.56*hit(.51,.21))
      break
    case 4: // Nora, unstable hanging jaw.
      pose.tremor=shiver*(.27+.54*hit(1.12,.8))
      pose.jaw=sat(pose.jaw+.14*pose.tremor)
      break
    case 5: // Pupil dilation outlasts the laugh.
      pose.pupil=sat(.97*ease(.23,.71)-.31*ease(2.35,.63))
      pose.eyeWide=sat(pose.eyeWide+.58*hit(.69,.41))
      break
    case 6: // Ivo misses a breath between two sharp gasps.
      pose.breath=sat(pose.breath+.74*hit(.29,.09)+.8*hit(.96,.11)+.53*hit(1.35,.16))
      pose.roll+=motion*.21*hit(1.01,.075)
      break
    case 7:
      pose.cheek=sat(pose.cheek+.67*ease(.18,.31)+.17*hit(1.56,.31))
      pose.squint=sat(pose.squint+.36*hit(.55,.35))
      break
    case 8: // Ada knots the brow before pressure builds in the jaw.
      pose.browDown=sat(pose.browDown+.82*hit(.67,.46)+.42*hit(1.92,.47))
      pose.browInner=sat(pose.browInner+.34*ease(.12,.43))
      break
    case 9:
      pose.teeth=ease(.31,1.51)
      pose.lipCurl=sat(pose.lipCurl+.63*pose.teeth)
      break
    case 10: // Rami glances down, briefly returning to the lens before release.
      pose.lookDown=sat(.92*ease(.16,.47)-.89*ease(1.96,.29))
      pose.pitch+=motion*.26*pose.lookDown
      break
    case 11:
      pose.yaw+=motion*(.53*hit(.23,.07)-.36*hit(.35,.069))
      pose.smile*=ramp((t-.29)/.18)
      break
    case 12: // Elia's jaw tries to twist against the seal.
      pose.grief=sat(grief+.42*ease(.24,.28))
      pose.asymmetry=-.81*hit(.58,.42)+.72*hit(1.21,.34)-.48*hit(2.16,.65)
      pose.browInner=sat(pose.browInner+.49*hit(1.55,.65))
      break
    case 13:
      pose.jaw*=.32+.68*ramp((t-.85)/.67)
      pose.purse=sat(pose.purse+.59*hit(.61,.46))
      pose.smile=sat(smile*(.57+.68*ease(.78,.93)))
      break
    case 14: // Mina flutters her lids against a held note.
      pose.blink=sat(pose.blink+motion*(.42+.4*shiver)*hit(1.11,.66))
      break
    case 15:
      pose.smile=sat(smile+.85*ease(.39,.73))
      pose.cheek=sat(pose.cheek+.59*ease(1.68,.7))
      break
    case 16: // Vera's first tear wells before the needle moves.
      pose.tear=sat(.85*ease(.17,.54)+.15*ease(1.31,.55))
      pose.blink=sat(pose.blink+.49*hit(1.11,.11))
      break
    case 17:
      pose.asymmetry=.78*hit(.31,.19)-.94*hit(.67,.16)+.68*hit(1.39,.26)-.55*hit(2.16,.17)
      pose.roll+=motion*.18*pose.asymmetry
      break
    case 18: // Teo, a sealed mouth interrupted by the relay.
      pose.purse=sat(pose.purse+.98*hit(.52,.39)+.63*hit(1.49,.18))
      pose.jaw*=1-.83*hit(.5,.4)
      pose.lipCurl=sat(pose.lipCurl+.26*ease(.8,.19))
      break
    case 19:
      pose.jaw=sat(pose.jaw+.47*ease(.76,.38))
      pose.tongue=sat(pose.tongue+.48*hit(1.93,.48))
      pose.teeth=ease(.5,.6)
      break
    case 20: // Lia cries silently, then exhales at 630 ms.
      pose.tear=sat(.82*ease(.07,.34)+.18*ease(.69,.45))
      pose.grief=sat(grief+.56*hit(.38,.22))
      pose.jaw*=ramp((t-.51)/.2)
      break
    case 21:
      pose.warp=ease(.23,1.98)
      pose.asymmetry+=.18*pose.warp
      pose.sneer=sat(pose.sneer+.41*pose.warp)
      break
    case 22: // Bruno looks down, forehead leading.
      pose.pitch=motion*(.72*ease(.19,.57)-.41*ease(1.83,.56))
      pose.lookDown=.59*ease(.14,.66)
      break
    case 23:
      pose.approach=motion*(.86*ease(.28,1.22)-.51*ease(1.79,.65))
      pose.eyeWide=sat(pose.eyeWide+.41*pose.approach)
      break
    case 24: // Siro forces air through the bars, never quite in rhythm.
      pose.breath=sat(pose.breath+.57*hit(.15,.077)+.62*hit(.58,.23)+.71*hit(1.41,.10)+.47*hit(1.93,.19))
      pose.tremor+=.29*shiver*hit(1.45,.21)
      break
    case 25:
      pose.strain=sat(.68*ease(.15,.24)+.35*force)
      pose.smile=sat(smile+.36*pose.strain)
      pose.eyeWide=sat(pose.eyeWide+.37*pose.strain)
      break
    case 26: // Alma's final contraction and release.
      pose.tear=sat(.7*ease(.31,.57)+.3*ease(1.11,.34))
      pose.grief=sat(grief+.37*ease(.2,.6))
      pose.browInner=sat(pose.browInner+.33*hit(1.83,.65))
      pose.pitch+=motion*.32*ease(1.69,.67)
      break
    case 27:
      pose.warp=ease(.21,1.59)
      pose.teeth=ease(.21,.52)
      pose.strain=sat(.74*ease(.18,.46)+.26*force)
      pose.pupil=ease(.42,.93)
      pose.jaw=sat(pose.jaw+.34*pose.warp)
      pose.tongue=sat(pose.tongue+.39*hit(2.21,.68))
      break
  }
  if(dead){
    const onset=.46-.045*Math.min(6,r.streak)+.19*(index+1-r.deaths)/CHOICES
    const release=ramp((3.45-seconds)/.38)
    const holdGrin=ramp((seconds-onset)/.23)*release
    pose.smile=sat((.82*pose.smile+.32*release)*holdGrin)
    pose.cheek=sat(pose.cheek*ramp((seconds-onset-.14)/.26)+.21*holdGrin)
  }
  if(pair&&!reduced) {
    const snap=motion*(hit(glitchAt,.057)-.58*hit(glitchAt+.12,.079))
    pose.asymmetry+=.18*snap
    pose.tremor+=.24*snap
  }
  pose.asymmetry=Math.max(-1,Math.min(1,pose.asymmetry))
  pose.tremor=Math.max(-1,Math.min(1,pose.tremor))
  return pose
}
