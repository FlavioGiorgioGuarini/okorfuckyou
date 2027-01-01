import {
  BoxGeometry, BufferAttribute, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Quaternion,
  Vector3, type BufferGeometry
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import type {WorldState} from '../world'
import type {Player,Pose} from './castMotion'
import {ramp,wardrobe} from './castMotion'
import {reactionTiming} from '../reactions'

const up=new Vector3(0,1,0)
const v=(x=0,y=0,z=0)=>new Vector3(x,y,z)
const matrix=new Quaternion()
const rod=(a:Vector3,b:Vector3,r:number)=>{
  const length=a.distanceTo(b)
  const center=a.clone().lerp(b,.5)
  matrix.setFromUnitVectors(up,b.clone().sub(a).normalize())
  return new CylinderGeometry(r,r,length,9).applyQuaternion(matrix).translate(center.x,center.y,center.z)
}

/** A carrier is assembled once per role, in the actor's rest coordinates.
 * The travelling tray and static chassis are separate in the mortuary. */
function fixture(id:3|11,base:boolean){
  const drawer=id===11
  const parts:BufferGeometry[]=[]
  function append(g:BufferGeometry,tone:number){
    const c=new BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(tone),3)
    g.setAttribute('color',c)
    parts.push(g)
  }
  function box(x:number,y:number,z:number,w:number,h:number,l:number,c:number){
    append(new BoxGeometry(w,h,l).translate(x,y,z),c)
  }
  if(base){
    const track=drawer?1.116:.741
    for(const d of [-1,1]){
      const x=d*(drawer?.523:.441)
      for(const depth of [-.22,-2.36]){
        const end=track+(drawer?0:-.294*depth)
        append(rod(v(x,.098,depth),v(x,end,depth),.039),.18)
        box(x,.082,depth,.11,.163,.17,.052)
      }
      append(rod(v(x,.53,-.22),v(x,.53,-2.36),.022),.093)
      if(drawer){
        box(x,track+.043,-1.839,.08,.102,3.713,.166)
        box(x,track+.159,-1.932,.067,.154,3.781,.073)
      }else{
        append(rod(v(x,.49,-.22),v(x,track+.64,-2.36),.016),.296)
        append(rod(v(x,.49,-2.36),v(x,track,-.22),.016),.296)
      }
    }
    if(!drawer){
      box(-.369,1.907,-2.43,.235,.355,.281,.187)
      box(-.369,1.967,-2.276,.173,.123,.039,.043)
      for(let j=0;j<3;j++)box(-.43+j*.054,1.834,-2.274,.026,.032,.019,.61)
    }
  }else{
    box(0,.923,-.153,.609,1.96,.053,.155)
    box(0,.919,-.112,.584,1.894,.059,drawer?.084:.337)
    box(0,1.659,-.07,.327,.278,.078,drawer?.133:.454)
    for(const d of [-1,1]){
      const x=d*.307
      if(drawer){
        box(x,.911,.011,.029,1.928,.337,.109)
        box(x,.911,.181,.036,1.928,.012,.346)
        box(0,-.038,.01,.625,.028,.329,.096)
        box(0,-.062,.037,.157,.021,.029,.49)
      }else{
        append(rod(v(x,.124,.062),v(x,1.552,.062),.016),.24)
        for(let j=0;j<4;j++)append(rod(v(x,.124+.47*j,-.125),v(x,.124+.47*j,.062),.011),.136)
      }
    }
  }
  const geo=mergeGeometries(parts)
  for(const p of parts)p.dispose()
  const actor=new Mesh(geo,new MeshStandardMaterial({vertexColors:true,metalness:.18,roughness:.69}))
  actor.name=(drawer?'Cassetto':'Barella')+(base?'_telaio':'_culla')
  return actor
}
function line(){
  return new Mesh(new CylinderGeometry(1,1,1,8),new MeshStandardMaterial({color:0x777777,metalness:.22,roughness:.42}))
}
function span(mesh:Mesh,start:Vector3,end:Vector3,r:number){
  mesh.position.copy(start).lerp(end,.5)
  mesh.scale.set(r,Math.max(.0001,start.distanceTo(end)),r)
  mesh.quaternion.setFromUnitVectors(up,end.clone().sub(start).normalize())
}

export class WardSupports extends Group {
  private readonly cable=line()
  private readonly yoke=line()
  private readonly rack=[fixture(3,true),fixture(3,false),fixture(11,true),fixture(11,false)]
  private readonly hose=Array.from({length:7},line)
  constructor(){
    super()
    this.visible=false
    this.add(this.cable,this.yoke,...this.rack,...this.hose)
  }
  draw(s:WorldState,p:Pose,actor:Player,deck:number){
    const id=s.stage
    this.visible=p.opacity>.01&&(id===2||id===3||id===11)
    if(!this.visible)return
    for(const piece of this.children)piece.visible=false
    if(id===2){
      const offset=s.phase==='result'&&s.torn.includes(id)?
        ramp((s.shotAge??s.time)-reactionTiming(id,true),.052,.74):0
      const eye=p.target!.clone()
      eye.y+=1.46*offset
      const joint=eye.clone().add(v(0,0,-.131))
      this.cable.visible=this.yoke.visible=true
      span(this.cable,joint,v(2.824,8.52,-5.623),.019)
      span(this.yoke,eye.clone().add(v(0,0,-.153)),eye.clone().add(v(0,0,.136)),.02548)
      return
    }
    const idx=id===3?0:2
    const base=this.rack[idx],tray=this.rack[idx+1]
    base.visible=tray.visible=true
    base.position.set(p.x,deck,id===3?-5.11:-5.044)
    tray.position.copy(actor.frame.position)
    tray.quaternion.copy(actor.frame.quaternion)
    tray.scale.set(wardrobe[id][0]*wardrobe[id][1],wardrobe[id][0],wardrobe[id][0])
    if(id===3){
      const head=actor.joints.head
      const end=v(0,.044,.094).applyQuaternion(head.q).add(head.p)
        .multiply(actor.frame.scale).applyQuaternion(actor.frame.quaternion).add(actor.frame.position)
      const start=v(-.369,1.907,-2.27).add(base.position)
      let last=start
      this.hose.forEach((h,i)=>{
        const k=(i+1)/this.hose.length
        const point=start.clone().lerp(end,k)
        point.y+=.157*Math.sin(k*Math.PI)
        point.z+=.194*Math.sin(k*Math.PI)
        h.visible=true
        span(h,last,point,.016)
        last=point
      })
    }
  }
}
