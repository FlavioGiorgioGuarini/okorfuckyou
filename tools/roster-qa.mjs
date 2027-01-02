import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

// The browser's frozen cast, never a guess based on a UI index or a gesture.
// This module is used only by QA, outside the distribution.
const all=JSON.parse(await readFile(new URL('../src/lives.json',import.meta.url),'utf8'))
const legacy=JSON.parse(await readFile(new URL('../src/people.json',import.meta.url),'utf8'))
const byId=new Map(all.map(p=>[p.id,p]))
export const memory=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('okorfuckyou.corse.v2')||'null'))
export function roster(ids){
  assert.ok(Array.isArray(ids),'Manca la formazione')
  assert.equal(ids.length,15)
  assert.equal(new Set(ids).size,15)
  const people=ids.map((id,slot)=>{
    const p=byId.get(id)
    assert.ok(p,'Identità assente dal catalogo '+id)
    const wardId=p.place==='Tunnel'?14:legacy.findIndex(w=>w.place===p.place)
    assert.ok(wardId>=0,p.place)
    return {...p,slot,wardId,cruelty:legacy[wardId]?.cruelty??(p.yesSaves?1:3),
      echo:p.motif[0].toLocaleLowerCase('it')+p.motif.slice(1)}
  })
  const contact=people.findIndex(p=>p.wardId===14)
  assert.ok(contact>=3&&contact<=11)
  assert.deepEqual(people.filter(p=>p.wardId!==14).map(p=>p.place),legacy.map(p=>p.place))
  assert.equal(ids.at(-1),'V100')
  return people
}
export async function activeRoster(page){
  const book=await memory(page)
  assert.equal(book?.version,2)
  const people=roster(book.draft?.ids)
  if(book.runs==='0')assert.deepEqual(people.map(p=>p.name),
    ['Lea','Dario','Nora','Ivo','Ada','Rami','Elia','Matilde','Mina','Vera','Teo','Lia','Bruno','Siro','Alma'])
  return people
}

export function asFifteen(mask,matildeDead=false){
  // Decode the old mask by identity before inserting Matilde after Archivio.
  const old=legacy.map((p,i)=>[p.name,Boolean(mask&(1<<i))])
  old.splice(7,0,['Matilde',matildeDead])
  return old.reduce((n,[,dead],i)=>n+(dead?1<<i:0),0)
}
export async function checkPrompt(page,p){
  const ui=await page.evaluate(()=>({
    name:document.querySelector('#scene h2')?.textContent,
    role:document.querySelector('#scene small.ruolo')?.textContent,
    lead:document.querySelector('#scene p')?.textContent,
    ask:document.querySelector('#scene strong')?.textContent,
    options:document.querySelector('#action')?.textContent,
    count:document.querySelectorAll('#action svg').length,
    chapter:document.querySelector('#chapter')?.textContent
  }))
  assert.equal(ui.name,p.name+' '+p.surname)
  assert.equal(ui.role,p.role)
  assert.equal(ui.lead,p.lead)
  assert.equal(ui.ask,p.ask)
  assert.doesNotMatch(ui.options,/vive|muore|salva|uccid/i)
  assert.equal(ui.count,p.pair?4:2)
  assert.equal(ui.chapter.replace(/\s+/g,' '),String(p.slot+1).padStart(2,'0')+' / 15 · '+p.place)
}
