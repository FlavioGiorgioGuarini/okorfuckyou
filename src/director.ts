import {resolve,type Verdict,type Win} from './story'
import {activate,cast,catalogue,CHOICES,draw,legacyIds,LIVES,ordinal,validCast,WARDS} from './campaign'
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

 ['Il quindicesimo punto','Manca ancora un lembo', -.17,.31,.009,.16,-.25,.78],
] as const
export const memoryKey='okorfuckyou.corse.v2'
export const legacyKey='okorfuckyou.corse.v1'
const names:Win[]=['Pacifist','Neutral','Genocide']
const all=(1<<CHOICES)-1
const counts=(n:number)=>Array<string>(n).fill('0')
type Side=Hand['side']|null
type Store=Pick<Storage,'getItem'|'setItem'|'removeItem'>
type Draft={ids:string[],answers:string,side:Side}
function empty(seed:number){
  return {
    version:2,seed,runs:'0',legacyRuns:'0',lost:0,lastShot:-1,seen:0,ends:counts(3),
    deaths:counts(LIVES),saves:counts(LIVES),last:'-'.repeat(LIVES),series:counts(LIVES),
    transitions:counts(9),recent:'',streak:'0',previous:[] as string[],lastSide:null as Side,
    draft:null as Draft|null,
  }
}
type Book=ReturnType<typeof empty>
const digits=(v:unknown)=>typeof v==='string'&&/^(0|[1-9][0-9]{0,39})$/.test(v)
const mask=(v:number,n:number)=>Number.isInteger(v)&&v>=0&&v<1<<n
const total=(v:string[])=>v.reduce((n,x)=>n+BigInt(x),0n)
const increment=(x:string)=>String(BigInt(x)+1n)
const side=(v:unknown)=>v==='left'||v==='right'||v===null
const validCounts=(arr:string[],n:number)=>Array.isArray(arr)&&arr.length===n&&arr.every(digits)
const freshSeed=()=>Math.floor(Math.random()*4294967296)
function load(raw:string,legacy:boolean,seed:number){
  const v:Book=JSON.parse(raw)
  const length=legacy?WARDS:CHOICES,persons=legacy?WARDS:LIVES
  if(!v||v.version!==(legacy?1:2)||!digits(v.runs)||!digits(v.streak)||!mask(v.lost,length)||!mask(v.seen,length)||
    !Number.isInteger(v.lastShot)||v.lastShot< -1||v.lastShot>=length||typeof v.recent!=='string'||
    !/^[PNG]{0,32}$/.test(v.recent)||!validCounts(v.deaths,persons)||!validCounts(v.saves,persons)||
    !validCounts(v.ends,3)||!validCounts(v.transitions,9))return null
  const n=BigInt(v.runs)
  if(total(v.ends)!==n||total(v.transitions)!==(n>0n?n-1n:0n)||BigInt(v.streak)>n||
    v.recent.length!==Math.min(Number(n),32))return null
  const {runs,lost,lastShot,seen,ends,transitions,recent,streak}=v
  const b={...empty(seed),runs,lost,lastShot,seen,ends,transitions,recent,streak}
  if(legacy){
    // Leave the original bytes at v1 for recovery. No 15th bit, inferred
    // mobile death, or invented streak where the order is unknown.
    if(v.deaths.some((x,i)=>BigInt(x)+BigInt(v.saves[i])!==n))return null
    if(n===0n)return b
    b.legacyRuns=runs
    b.previous=[...legacyIds]
    for(const [slot,id] of legacyIds.entries()){
      const i=ordinal(id),dead=!!(lost&(1<<slot))
      b.deaths[i]=v.deaths[slot]
      b.saves[i]=v.saves[slot]
      if((dead?b.deaths:b.saves)[i]==='0')return null
      b.series[i]=b.deaths[i]==='0'||b.saves[i]==='0'?runs:'1'
      b.last=b.last.slice(0,i)+(dead?'D':'S')+b.last.slice(i+1)
    }
    return b
  }
  if(!digits(v.legacyRuns)||BigInt(v.legacyRuns)>n||v.seed!==(v.seed>>>0)||
    typeof v.last!=='string'||!/^[DS-]{100}$/.test(v.last)||!validCounts(v.series,LIVES)||
    !Array.isArray(v.previous)||!side(v.lastSide))return null
  if(n===0n?v.previous.length>0:n===BigInt(v.legacyRuns)?
    v.previous.length!==WARDS||legacyIds.some((id,i)=>v.previous[i]!==id):!validCast(v.previous))return null
  if(!mask(v.lost,v.previous.length)||v.previous.some((id,i)=>v.last[ordinal(id)]!==(v.lost&(1<<i)?'D':'S')))return null
  if(total(v.deaths)+total(v.saves)!==n*BigInt(CHOICES)-BigInt(v.legacyRuns))return null
  for(let i=0;i<LIVES;i++){
    const count=BigInt(v.deaths[i])+BigInt(v.saves[i]),series=BigInt(v.series[i])
    if(count>n||(count===0n)!==(v.last[i]==='-')||(count===0n)!==(series===0n)||
      series>BigInt(v.last[i]==='D'?v.deaths[i]:v.saves[i]))return null
  }
  if(v.draft!==null){
    const d=v.draft
    if(!d||!validCast(d.ids)||typeof d.answers!=='string'||!/^[YN]{0,14}$/.test(d.answers)||!side(d.side))return null
    b.draft={ids:d.ids,answers:d.answers,side:d.side}
  }
  const {legacyRuns,last,series,deaths,saves,previous,lastSide}=v
  return {...b,seed:v.seed,legacyRuns,last,series,deaths,saves,previous,lastSide}
}

export type Take={id:number,variation:number,number:string,echo:string,lastWin:Win|null,
  previousMask:number,previousSize:number,lastSide:Side,seen:boolean}
const blank=():Take=>({id:0,variation:0,number:'0',echo:'',lastWin:null,previousMask:0,
  previousSize:0,lastSide:null,seen:false})
function direction(b:Book):Take{
  const n=BigInt(b.runs)
  let s=b.seed^Number(n%4294967291n)^Math.imul(b.lost+1,0x569b)^Math.imul(Number(BigInt(b.streak)%65537n),0x6a09e667)
  for(const x of b.recent)s=Math.imul(s^x.charCodeAt(0),0x2c1b3c6d)
  s=Math.imul(s^(s>>>15),0x2c1b3c6d)
  s=Math.imul(s^(s>>>12),0x297a2d39)
  const seed=(s^(s>>>15))>>>0
  const original=n<BigInt(reels.length)
  const id=original?Number(n):(b.lastShot+1+seed%(reels.length-1))%reels.length
  let echo=''
  if(!original||id===8){
    const i=seed%b.previous.length
    const p=catalogue[ordinal(b.previous[i])]
    echo=b.lost&(1<<i)?p.name+' · '+p.motif:p.name+' ti ha visto uscire'
  }
  return {id,variation:original?0:(seed+1)/4294967296,number:increment(b.runs),
    echo,lastWin:b.recent?names['PNG'.indexOf(b.recent.slice(-1))]:null,
    previousMask:b.lost,previousSize:b.previous.length,lastSide:b.lastSide,seen:!!(b.seen&(1<<id))}
}

export class Director{
  private book:Book
  take=blank()
  private writable:boolean
  private open=false
  private damaged=false
  private snapshot:string|null=null
  private formation=cast(draw(0,0n))
  private confirmed:Verdict[]=[]
  constructor(private store?:Store,private readonly seed=freshSeed()){
    this.book=empty(seed)
    this.writable=!!store
    this.read()
    this.prepare()
  }
  get count(){return this.book.runs}
  get persistent(){return this.writable}
  get history(){return this.confirmed.slice()}
  get hasMemory(){return !!(this.damaged||this.book.seen||this.count!=='0'||this.book.draft?.answers)}

  // A stale tab may not replace an already confirmed answer or resurrect
  // an erased profile. Compare the entire bounded snapshot on fallback.
  exclusive(work:()=>void,busy:()=>void){
    if(!this.writable){work();return}
    let locks:LockManager|undefined
    try{locks=globalThis.navigator?.locks}catch{ /* browser storage blocked */ }
    if(!locks){work();return}
    let entered=false
    void locks.request(memoryKey,{ifAvailable:true},lock=>{
      entered=true
      if(lock)work()
      else busy()
    }).catch(error=>{
      if(entered)throw error
      work()
    })
  }
  private read(){
    if(!this.writable)return
    try{
      const current=this.store!.getItem(memoryKey)
      this.snapshot=current
      const raw=current??this.store!.getItem(legacyKey)
      if(raw===null){this.book=empty(this.seed);return}
      // A damaged or newer version stays recoverable until explicit reset.
      const saved=load(raw,current===null,this.seed)
      if(saved){this.book=saved;return}
      this.damaged=true
    }catch{this.damaged=this.snapshot!==null}
    this.book=empty(this.seed)
    this.writable=false
  }
  private fresh(){
    if(!this.writable)return true
    try{return this.store!.getItem(memoryKey)===this.snapshot}
    catch{this.writable=false;return true}
  }
  private keep(){
    if(!this.writable)return
    try{
      const next=JSON.stringify(this.book)
      this.store!.setItem(memoryKey,next)
      this.snapshot=next
    }catch{this.writable=false}
  }
  private prepare(){
    const b=this.book
    const ids=b.draft?.ids??draw(b.seed,BigInt(b.runs)-BigInt(b.legacyRuns),b.legacyRuns!=='0')
    // Keep an isolated roster for validation even in concurrent test contexts.
    this.formation=cast(ids)
    activate(ids,b.deaths.map((d,i)=>Object.freeze({
      saves:Number(b.saves[i]),deaths:Number(d),last:b.last[i]==='-'?null:b.last[i]==='D',streak:Number(b.series[i])
    })))
    this.confirmed=Array.from(b.draft?.answers??'',(a,i)=>Object.freeze(resolve(i,a==='Y'?'yes':'no',this.formation)))
  }
  reset(){
    try{
      this.store?.removeItem(legacyKey)
      this.store?.removeItem(memoryKey)
    }catch{this.writable=false;return false}
    this.writable=!!this.store
    this.damaged=false
    this.snapshot=null
    this.book=empty(this.seed)
    this.take=blank()
    this.open=false
    this.prepare()
    return true
  }
  begin(){
    if(this.open&&this.fresh())return this.take
    this.read()
    this.prepare()
    this.open=true
    const b=this.book
    if(!b.draft){
      b.draft={ids:this.formation.map(p=>p.id),answers:'',side:null}
      this.keep()
    }
    return this.take=Object.freeze(direction(b))
  }
  watched(){
    const showing=this.take
    if(!this.open||showing.seen)return
    const mark=()=>{
      if(!this.open||this.take!==showing||!this.fresh())return
      this.book.seen|=1<<showing.id
      this.keep()
    }
    // A tab finishing the intro must not wipe a vote being persisted
    // simultaneously by a faster tab. Headless logic callers are synchronous.
    if(typeof window==='undefined')mark()
    else this.exclusive(mark,()=>{})
  }
  record(v:Verdict,side?:string){
    const draft=this.book.draft,i=this.confirmed.length
    if(!this.open||!draft||i>=CHOICES||!v||v.index!==i||v.slot!==i||
      (v.answer!=='yes'&&v.answer!=='no')||!this.fresh())return false
    const expected=resolve(i,v.answer,this.formation)
    if(v.dead!==expected.dead||v.personId!==expected.personId||
      v.wardId!==expected.wardId||v.sutureId!==expected.sutureId)return false
    this.confirmed.push(Object.freeze(expected))
    draft.answers+=v.answer==='yes'?'Y':'N'
    if(side==='left'||side==='right')draft.side=side
    // Finish stores the final answer and the completed run in a single write.
    if(this.confirmed.length<CHOICES)this.keep()
    return true
  }
  finish(history:readonly Verdict[]){
    if(!this.open||!this.fresh())return false
    if(this.confirmed.length!==CHOICES||history.length!==CHOICES||
      history.some((v,i)=>v.index!==i||v.personId!==this.confirmed[i].personId||
      v.dead!==this.confirmed[i].dead||v.answer!==this.confirmed[i].answer))
      throw Error('Campagna incompleta o incoerente')
    this.open=false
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
      const index=ordinal(this.formation[v.index].id)
      const row=v.dead?b.deaths:b.saves
      row[index]=increment(row[index])
      const mark=v.dead?'D':'S'
      b.series[index]=b.last[index]===mark?increment(b.series[index]):'1'
      b.last=b.last.slice(0,index)+mark+b.last.slice(index+1)
    }
    b.previous=b.draft!.ids
    b.lastSide=b.draft!.side
    b.draft=null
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
