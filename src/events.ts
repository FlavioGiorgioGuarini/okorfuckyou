import {ledger,type Verdict,type Win} from './story'

export type Threshold='bite'|'eye'|'fall'|'plate'|'empty'
export type Last='palms'|'double'|'reverse'
export type Kind=Threshold|Last|'calm'
export type EventFrame=Readonly<{
  key:string, kind:Kind, age:number, duration:number, impact:number, final:boolean,
  reduced:boolean, stage:number, deaths:number, seed:number, rush:number, direction:number, almaAlive?:boolean
}>
export const routes:Record<Win,Last>={Pacifist:'palms',Neutral:'double',Genocide:'reverse'}
export const thresholds:Partial<Record<number,Threshold>>={3:'bite',6:'eye',9:'fall',12:'plate',15:'empty'}
export const recoilDuration=1.38
const timing:Record<Threshold,readonly [number,number,number,number]>={
  bite:[.45,.85,.16,1.06],eye:[.7,1.15,.14,1.26],fall:[.35,.75,.155,1.15],plate:[.9,1.45,.13,1.42],
  empty:[1.28,1.55,.238,recoilDuration],
}
const arrivals:Record<Last,readonly [number,number]>={palms:[2.26,.118],double:[2.42,.145],reverse:[2.28,.138]}
function variation(key:string){
  let x=0x811c9dc5
  for(const c of key)x=Math.imul(x^c.charCodeAt(0),16777619)
  x=Math.imul(x^(x>>>16),0x45d9f3b)
  return ((x^(x>>>16))>>>0)/4294967296
}
export type Cue=Readonly<{key:string,phase:'result'|'scare'|'ending'|'play'|'replay',duration:number,event?:EventFrame}>
export function plan(history:readonly Verdict[],run:string,reduced:boolean){
  if(!history.length||history.length>15||history.some((v,i)=>v.index!==i)) throw Error('Storico non consecutivo')
  const rows=history.map(v=>Object.freeze({...v}))
  const stage=rows.length-1,here=rows[stage],before=ledger(rows.slice(0,stage))
  const {deaths,win,torn}=ledger(rows)
  const key=run+'/decision/'+stage
  const queue:Cue[]=[{key,phase:'result',duration:3.5}]
  const threshold=here.dead&&deaths===before.deaths+1?thresholds[deaths]:undefined
  function add(kind:Kind,key:string,duration:number,impact:number,rush:number,final=false){
    const seed=variation(key+'s'+torn.join(','))
    const event=Object.freeze({key,kind,duration,age:0,impact,rush,stage,deaths,final,reduced,seed,direction:seed<.5?-1:1,
      almaAlive:win?!here.dead:undefined})
    queue.push({key,phase:'scare',event,duration})
  }
  if(threshold){
    const key=run+'/threshold/'+deaths
    const [a,b,rush,out]=timing[threshold]
    const impact=a+(b-a)*variation(key+'@'+stage)+rush
    add(threshold,key,impact+out,impact,rush)
  }
  if(win){
    if(threshold)add('calm',run+'/quiet',1.18+.4*variation(key),Infinity,0)
    const [impact,rush]=arrivals[routes[win]]
    add(routes[win],run+'/route/'+win,impact,impact,rush,true)
    queue.push({phase:'ending',key:run+'/ending/'+win,duration:24},{phase:'replay',key:run+'/return',duration:4})
  }else queue.push({phase:'play',key:run+'/question/'+(stage+1),duration:0})
  return Object.freeze({key,run,history:Object.freeze(rows),win,deaths,
    queue:Object.freeze(queue.map(v=>Object.freeze(v)))})
}

/** Only the game loop advances the queue. An interrupted shot retains the same
 * cursor, contact and sound key. Present a crossed contact even after a stall. */
export class Sequence {
  index=0
  age=0
  contact:EventFrame|undefined
  readonly consumed=new Set<string>()
  private hitAt=-1
  constructor(readonly script:ReturnType<typeof plan>){}
  get now(){return this.script.queue[this.index]}
  get event(){return this.now.event}
  sample(age:number){
    const e=this.event
    if(!e)return undefined
    this.age=Math.max(this.age,Math.min(age,e.duration))
    if(this.age>=e.impact&&!this.consumed.has(e.key)){
      this.consumed.add(e.key)
      this.hitAt=this.age
      return this.contact={...e,age:e.impact}
    }
    const hold=this.hitAt>=0&&this.age-this.hitAt<.082
    return {...e,age:hold?e.impact+this.age-this.hitAt:this.age}
  }
  advance(){
    if(!this.script.queue[this.index+1])return
    this.index++
    this.age=0
    this.hitAt=-1
    return this.now
  }
  tail(t:number){
    if(this.now.phase!=='ending'||!this.contact?.final||t>=6)return undefined
    return {...this.contact,age:this.contact.impact+t}
  }
}
