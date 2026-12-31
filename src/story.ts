import people from './people.json'
export {people}
export type Answer='yes'|'no'
export type Win='Pacifist'|'Neutral'|'Genocide'
export type Verdict={index:number,answer:Answer,dead:boolean}
export function resolve(index:number,answer:Answer):Verdict{
  if(!people[index] || !['yes','no'].includes(answer)) throw Error('Scelta non valida')
  return {index,answer,dead:(answer==='yes')!==people[index].yesSaves}
}
export function ledger(history:Verdict[]){
  const lost=history.filter(v=>v.dead)
  const deaths=lost.length
  const win:Win|null=history.length<14?null:deaths===0?'Pacifist':deaths===14?'Genocide':'Neutral'
  return {deaths,saves:history.length-deaths,torn:lost.map(v=>v.index),
    cruelty:lost.reduce((n,v)=>n+people[v.index].cruelty,0),
    blood:deaths/14,win}
}
export function callback(history:Verdict[]){
  const i=history.length
  // Ciascun incontro riprende una persona già incontrata.
  if(!i)return 'Sotto l’ospedale, l’acqua ti arriva alle ginocchia.'
  const p=history[[0,0,1,0,3,2,5,6,3,4,1,10,8,12][i]]
  const who=people[p.index]
  return p.dead?'Di '+who.name+' rimane solo '+who.echo+'.':who.return
}
export function epilogue(history:Verdict[]){
  const {win,saves,deaths}=ledger(history)
  if(!win) throw Error('Manca una scelta')
  const book={
    Pacifist:['LA SUTURA','Quattordici respiri spingono le pareti verso l’esterno.','Lea apre il tornello dall’altra parte. Alma ti prende le mani.','Il filo tiene. Il volto piange senza poter urlare.','Siete usciti tutti. Dietro di voi qualcuno ricomincia a cucire.'],
    Neutral:['LA CONTA',saves+' oltre la soglia. '+deaths+' dentro il muro.','Chi è uscito si volta a ogni rumore. Tu riconosci ogni voce.','Il volto ti restituisce soltanto la parte sporca delle mani.','Da stanotte, ogni volta che chiudi le dita, il tunnel si accorcia.'],
    Genocide:['LA FAME','La bocca è aperta. Non resta nessuno a tenerla lontana.','Ti ficchi le mani in gola. Le dita escono da quei denti.','Il sorriso si chiude intorno ai tuoi polsi. Adesso guardi dai suoi occhi.','In fondo al tunnel corre qualcuno. Lo aspetti.']
  }[win]
  return {win,book,memories:history.map(v=>{
    const p=people[v.index]
    return {name:p.name,word:v.answer==='yes'?'SÌ':'NO',memory:v.dead?p.echo:'oltre la soglia',dead:v.dead}
  })}
}
