import {CHOICES,people,type Person} from './campaign'
export {catalogue,people,memoryOf,CHOICES,LIVES,MOBILE,STITCHES,WARDS,type Person} from './campaign'
export type Answer='yes'|'no'
export type Win='Pacifist'|'Neutral'|'Genocide'
export type Verdict={index:number,answer:Answer,dead:boolean,personId?:string,wardId?:number,slot?:number,sutureId?:number}

export function resolve(index:number,answer:Answer,cast:readonly Person[]=people):Verdict{
  const p=cast[index]
  if(!Number.isInteger(index)||!p||p.slot!==index||(answer!=='yes'&&answer!=='no'))throw Error('Scelta non valida')
  const {slot,personId,wardId,sutureId}=p
  return {index,answer,dead:(answer==='yes')!==p.yesSaves,slot,personId,wardId,sutureId}
}
export function ledger(history:readonly Verdict[]){
  const lost=history.filter(v=>v.dead)
  const deaths=lost.length
  const win:Win|null=history.length!==CHOICES?null:deaths===0?'Pacifist':deaths===CHOICES?'Genocide':'Neutral'
  return {deaths,saves:history.length-deaths,torn:lost.map(v=>v.index),
    cruelty:lost.reduce((n,v)=>n+people[v.index].cruelty,0),
    blood:deaths/CHOICES,win}
}
export function callback(history:readonly Verdict[]){
  if(!history.length)return 'Sotto l’ospedale, l’acqua ti arriva alle ginocchia.'
  // Refer only to a witnessed act. In particular the letter never changes
  // hands if Matilde kept it, and the next ward needs no borrowed key.
  const v=history[history.length-1],who=people[v.index]
  if(who.id==='V092')return v.dead?'Nella grafia di Alma hai letto il tuo nome.':'Hai riconosciuto la grafia di Alma. La busta è ancora chiusa.'
  if(v.dead)return who.name+' · '+who.motif
  return who.return
}
export function epilogue(history:readonly Verdict[]){
  const {win,saves,deaths}=ledger(history)
  if(!win) throw Error('Manca una scelta')
  const opener=people[0].name,almaAlive=!history.at(-1)!.dead
  const book={
    Pacifist:['LA SUTURA','Quindici respiri spingono le pareti verso l’esterno.',opener+' apre il varco dall’altra parte. Alma ti prende le mani.','Il filo tiene. Il volto piange senza poter urlare.','Siete usciti tutti. Dietro di voi qualcuno ricomincia a cucire.'],
    Neutral:['LA CONTA',saves+' oltre la soglia. '+deaths+' dentro il muro.','Chi è uscito si volta a ogni rumore. Tu riconosci ogni voce.',
      almaAlive?'Alma muove le labbra. Dal vetro arriva la tua voce.':'Il posto di Alma è vuoto. La sua voce viene da dentro il guanto.',
      'Da stanotte, ogni volta che chiudi le dita, il tunnel si accorcia.'],
    Genocide:['LA FAME','La bocca è aperta. Non resta nessuno a tenerla lontana.','Ti ficchi le dita in gola. Le dita escono da quei denti.','Il sorriso si chiude intorno ai tuoi polsi. Adesso guardi dai suoi occhi.','In fondo al tunnel corre qualcuno. Lo aspetti.']
  }[win]
  return {win,book,memories:history.map(v=>{
    const p=people[v.index]
    return {name:p.name,word:v.answer==='yes'?'SÌ':'NO',memory:v.dead?p.echo:'oltre la soglia',dead:v.dead}
  })}
}
