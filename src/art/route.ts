import { people } from '../story'

// The mobile bay is halfway down the shared threshold, with no extra room.
export function roomAt(slot:number){
  const n=people[slot]?.wardId??0
  return n===14?people[slot-1].wardId:n
}
export function slotOf(ward:number){return people.findIndex(p=>p.wardId===ward)}
export function atDoor(slot:number){return people[slot]?.wardId===14}
