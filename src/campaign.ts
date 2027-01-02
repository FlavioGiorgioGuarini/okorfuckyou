import lives from './lives.json'
import originals from './people.json'

export const LIVES = 100
export const CHOICES = 15
export const WARDS = 14
export const MOBILE = WARDS
export const STITCHES = Object.freeze([6,10,4,13,1,8,12,3,11,5,0,9,2,14,7])
export const catalogue = Object.freeze(lives.map(person=>Object.freeze(person)))
export const legacyIds = Object.freeze(originals.map(p=>catalogue.find(q=>q.name===p.name)!.id))
const index = new Map(catalogue.map((person,i)=>[person.id,i]))
export function ordinal(id:string){
  const n=index.get(id)
  if(n===undefined)throw Error('Persona sconosciuta')
  return n
}
export function wardOf(i:number){
  return i===99?13:i>=91?MOBILE:Math.floor(i/7)
}

// One reproducible permutation per ward per cycle. Only the first two
// entries may be swapped at a boundary, so the previous tail can always
// be reconstructed in constant space without replaying older runs.
function random(seed:number){
  return ()=>{
    seed=(seed+0x6d2b79f5)|0
    let x=Math.imul(seed^(seed>>>15),1|seed)
    x^=x+Math.imul(x^(x>>>7),61|x)
    return ((x^(x>>>14))>>>0)/4294967296
  }
}
function bag(ward:number,cycle:bigint,seed:number,migrated:boolean){
  const mobile=ward===MOBILE, size=mobile?8:7
  const head=mobile?91:ward*7
  const shuffle=random(seed^Math.imul(ward+1,0x1f123bb5)^Math.imul(Number(cycle%4294967291n),0x6a09e667))
  const pinned=cycle===0n&&(!mobile||!migrated)
  const order=Array.from({length:size},(_,i)=>head+i)
  const first=pinned?1:0
  for(let i=size-1;i>first;--i){
    const j=first+Math.floor(shuffle()*(i+1-first))
    ;[order[j],order[i]]=[order[i],order[j]]
  }
  if(migrated&&pinned)order.push(order.shift()!)
  return order
}
export function draw(seed:number,completed:bigint,migrated=false){
  if(completed<0n)throw Error('Indice di corsa non valido')
  function pull(ward:number){
    const size=ward===MOBILE?8n:7n, cycle=completed/size
    const order=bag(ward,cycle,seed,migrated)
    if(cycle>0n&&order[0]===bag(ward,cycle-1n,seed,migrated).at(-1)){
      ;[order[1],order[0]]=[order[0],order[1]]
    }
    return catalogue[order[Number(completed%size)]].id
  }
  const ids=Array.from({length:13},(_,i)=>pull(i))
  const mobileSlot=completed===0n&&!migrated?7:3+Math.floor(9*random(seed^Math.imul(Number(completed%4294967291n),0x41c64e6d))())
  ids.splice(mobileSlot,0,pull(MOBILE))
  ids.push('V100')
  return ids
}

export function validCast(ids:unknown):ids is string[]{
  if(!Array.isArray(ids)||ids.length!==CHOICES||ids.some(id=>!index.has(id)))return false
  const wards=ids.map(id=>wardOf(ordinal(id)))
  const slot=wards.indexOf(MOBILE)
  return slot>=3&&slot<=11&&wards.lastIndexOf(MOBILE)===slot&&wards.filter(w=>w!==MOBILE).every((w,i)=>w===i)
}
export function cast(ids:readonly string[]){
  if(!validCast(ids))throw Error('Formazione incompleta')
  return ids.map((personId,slot)=>{
    const i=ordinal(personId),person=catalogue[i],wardId=wardOf(i)
    const legacy=legacyIds[wardId]===personId?originals[wardId]:undefined
    const echo=person.motif[0].toLocaleLowerCase('it')+person.motif.slice(1)
    return Object.freeze({...person,personId,slot,sutureId:STITCHES[slot],wardId,
      cruelty:originals[wardId]?.cruelty??(person.yesSaves?1:3),
      echo,return:legacy?.return??person.name+' è ancora qui. '+person.motif+'.'})
  })
}
export type Person = ReturnType<typeof cast>[number]
export type Recollection = Readonly<{saves:number,deaths:number,last:boolean|null,streak:number}>
const unknown:Recollection=Object.freeze({saves:0,deaths:0,last:null,streak:0})
let memories:readonly Recollection[]=[]
export const memoryOf=(id:string)=>memories[ordinal(id)]??unknown
export const people=cast(draw(0,0n))
export function activate(ids:readonly string[],prior:readonly Recollection[]=[]){
  people.splice(0,CHOICES,...cast(ids))
  memories=prior
}
