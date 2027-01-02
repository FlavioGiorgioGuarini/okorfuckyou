import {people,resolve,type Verdict,type Win} from './story'
import {MAX_GAP,handPattern,uncertainIdentity,validLandmarks,type Hand} from './gesture'

// Lens, dolly, roll, height, key-light angle and tempo are independent for each shot.
export const reels=[
 ['La sutura', 'Un filo per ogni vita', .66,.20,-.041,.071,-.26,1.05],
 ['Ti riconosco', 'Non ti sei mosso', -.46,.34,.029,-.12,.39,.61],
 ['Sei tornato', 'Ti aspettava', .05,-.28,-.022,.19,.28,1.28],
 ['Il ricordo', 'Hai lasciato qui qualcosa', -.29,.23,.064,.03,-.21,.86],
 ['La cicatrice', 'La pelle ricorda', .70,-.16,.038,-.16,.13,1.45],
 ['L’attesa', 'Prova a respirare', -.74,.095,-.08,.04,.47,.45],
 ['La metà', 'Un occhio piange', .19,.37,.017,.08,-.46,1.61],
 ['La fame', 'Fra i denti, il tuo nome', -.18,-.21,-.019,-.16,.10,.39],
 ['L’eco', 'Qualcuno ti risponde', .48,.16,.031,.18,-.36,1.19],
 ['L’inganno', 'Adesso puoi fidarti', -.63,.35,-.061,.12,.17,1.83],
 ['Il giudizio', 'Ti guarda le mani', .54,-.22,.055,-.09,.38,.76],
 ['L’ossessione', 'Lo senti anche tu?', -.07,.45,-.012,-.11,-.22,.52],
 ['L’ultimo punto', 'Ascolta il silenzio', -.70,-.15,.079,.12,.33,1.25],
 ['L’eterno ritorno', 'Non è la prima volta', .02,.42,-.036,.01,-.33,1.66],
] as const

export const memoryKey='okorfuckyou.corse.v1'
const names:Win[]=['Pacifist','Neutral','Genocide']
const all=(1<<14)-1
const counts=(n:number)=>Array<string>(n).fill('0')
const empty=()=>({version:1,runs:'0',lost:0,lastShot:-1,seen:0,ends:counts(3),deaths:counts(14),
  saves:counts(14),transitions:counts(9),recent:'',streak:'0'})
type RecordBook=ReturnType<typeof empty>
type Store=Pick<Storage,'getItem'|'setItem'|'removeItem'>
const digits=(v:unknown)=>typeof v==='string'&&/^(0|[1-9][0-9]*)$/.test(v)
const mask=(v:number)=>Number.isInteger(v)&&v>=0&&v<=all
const total=(v:string[])=>v.reduce((n,x)=>n+BigInt(x),0n)
function read(store?:Store){
  try{
    const v:RecordBook=JSON.parse(store?.getItem(memoryKey)??'null')
    if(!v||v.version!==1||!digits(v.runs)||!digits(v.streak)||!mask(v.lost)||!mask(v.seen)||
      !Number.isInteger(v.lastShot)||v.lastShot< -1||v.lastShot>13||
      typeof v.recent!=='string'||!/^[PNG]{0,32}$/.test(v.recent))return empty()
    for(const k of ['deaths','saves','ends','transitions'] as const){
      if(!Array.isArray(v[k])||v[k].length!==empty()[k].length||!v[k].every(digits))return empty()
    }
    const n=BigInt(v.runs)
    if(total(v.ends)!==n||total(v.transitions)!==(n>0n?n-1n:0n)||BigInt(v.streak)>n||
      v.deaths.some((x,i)=>BigInt(x)+BigInt(v.saves[i])!==n))return empty()
    // Whitelist on read, including for previously unknown attributes.
    const {runs,lost,lastShot,seen,ends,deaths,saves,transitions,recent,streak}=v
    return {version:1,runs,lost,lastShot,seen,ends,deaths,saves,transitions,recent,streak}
  }catch{return empty()}
}
const last=(b:RecordBook)=>!b.recent?null:names['PNG'.indexOf(b.recent.slice(-1))]
const increment=(x:string)=>String(BigInt(x)+1n)
export type Take={id:number,variation:number,number:string,echo:string,lastWin:Win|null,previousMask:number,seen:boolean}
const blank=():Take=>({id:0,variation:0,number:'0',echo:'',lastWin:null,previousMask:0,seen:false})
export class Director{
  private book:RecordBook
  take=blank()
  private writable:boolean
  private open=false
  constructor(private store?:Store){
    this.book=read(store)
    this.writable=!!store
  }
  get count(){return this.book.runs}
  get persistent(){return this.writable}
  get hasMemory(){return !!(this.book.seen||this.count!=='0')}
  private keep(){
    try{this.store?.setItem(memoryKey,JSON.stringify(this.book))}catch{this.writable=false}
  }
  reset(){
    try{this.store?.removeItem(memoryKey)}catch{this.writable=false;return false}
    this.book=empty()
    this.take=blank()
    this.open=false
    return true
  }
  // An interrupted take is retried at the same ordinal. No writes on boot or start.
  begin(){
    if(this.open)return this.take
    this.open=true
    if(this.writable)this.book=read(this.store)
    const b=this.book, n=BigInt(b.runs), lost=b.lost
    let s=Number(n%4294967291n) ^ Math.imul(lost+1,0x569b)
    for(const x of b.recent)s=Math.imul(s^x.charCodeAt(0),0x2c1b3c6d)
    s=Math.imul(s^(s>>>15),0x2c1b3c6d)
    s=Math.imul(s^(s>>>12),0x297a2d39)
    const seed=(s^(s>>>15))>>>0
    const id=n<14n ? Number(n) : (b.lastShot+1+seed%13)%14
    const i=seed%14,person=people[i]
    const echo=n<14n?'':lost&(1<<i) ? person.name+' · '+person.echo : person.name+' ti ha visto uscire'
    return this.take={id,variation:n<14n?0:(seed+1)/4294967296,number:increment(this.count),
      echo,lastWin:last(b),previousMask:lost,seen:!!(b.seen&(1<<id))}
  }
  watched(){
    if(!this.open||this.take.seen)return
    if(this.writable&&read(this.store).runs!==this.count)return
    this.book.seen|=1<<this.take.id
    this.keep()
  }
  finish(history:readonly Verdict[]){
    if(!this.open)return false
    if(history.length!==14||history.some((v,i)=>v.index!==i||v.dead!==resolve(i,v.answer).dead))
      throw Error('Campagna incompleta o incoerente')
    this.open=false
    if(this.writable&&read(this.store).runs!==this.count)return false
    const b=this.book
    const prev='PNG'.indexOf(b.recent.slice(-1))
    b.lost=history.reduce((n,v)=>v.dead?n|(1<<v.index):n,0)
    const next=b.lost===0?0:b.lost===all?2:1
    if(b.recent){
      const k=3*prev+next
      b.transitions[k]=increment(b.transitions[k])
    }
    b.streak=b.recent&&prev===next?increment(b.streak):'1'
    b.recent=(b.recent+'PNG'[next]).slice(-32)
    b.ends[next]=increment(b.ends[next])
    for(const v of history){
      const row=v.dead?b.deaths:b.saves
      row[v.index]=increment(row[v.index])
    }
    b.lastShot=this.take.id
    b.runs=this.take.number
    this.keep()
    return true
  }
}

// A cut gesture can only fast-forward a movie. It can never enter the choice gate.
export class CutSkip{
  private last=-Infinity
  private started=-Infinity
  private armed=false
  private signing=false
  private identity=''
  reset(){
    this.last=this.started=-Infinity
    this.armed=this.signing=false
    this.identity=''
  }
  feed(hands:Hand[],now:number){
    if(!Number.isFinite(now)||now<=this.last||now-this.last>MAX_GAP)this.reset()
    if(!Number.isFinite(now)||hands.length!==2||uncertainIdentity(hands)||hands.some(h=>!validLandmarks(h.points,h.aspect))||hands[0].side===hands[1].side){
      this.reset()
      return 0
    }
    const identity=handPattern(hands)
    if(this.identity!==identity)this.reset()
    this.identity=identity
    this.last=now
    const open=hands.every(h=>h.gesture==='open')
    if(open){
      if(this.signing || !Number.isFinite(this.started))this.started=now
      this.signing=false
      this.armed=now-this.started>=320
      return 0
    }
    if(!this.armed||!hands.every(h=>h.gesture==='no'&&h.points.length===21&&h.points[9].y<.43)){
      // Allow the two hands to close at slightly different times, never carry progress across ambiguity.
      if(this.signing||!this.armed)this.reset()
      return 0
    }
    if(!this.signing){this.signing=true;this.started=now}
    return Math.min(1,(now-this.started)/1400)
  }
}
