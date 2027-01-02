import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DataTexture,Matrix4,type InstancedMesh} from 'three'
import {roomAt,slotOf,atDoor} from '../src/art/route'
import {activate,draw} from '../src/campaign'
import {people,ledger,resolve} from '../src/story'
import type {WorldState} from '../src/world'
import {hospital,WardArchitecture,wardAction,wardCamera} from '../src/art/wards'
import {Machinery,servicePose} from '../src/art/places'
import {lanes,RailTravel,roomPose} from '../src/art/placePlan'
import {finish} from '../src/art/wardSurface'

const {wards,doors,deck}=hospital
const near=(a:number,b:number,epsilon=1e-6)=>assert.ok(Math.abs(a-b)<epsilon,`${a} ≠ ${b}`)
function scene(stage:number,phase:'play'|'result',age:number,dead=false,quality=1):WorldState{
  const history=people.slice(0,stage+Number(phase==='result')).map((person,i)=>
    resolve(i,(person.yesSaves!==(dead&&i===stage))?'yes':'no'))
  return {stage,phase,...ledger(history),quality,shotAge:age,time:stage+age,dt:1/30,
    kick:.6,high:.35,bass:.21,progress:.4,beat:.77,hands:[],reduced:false}
}

test('quattordici reparti, 15 soglie condivise e 12 impianti continui da un lato all’altro',()=>{
  assert.equal(wards.length,14)
  assert.equal(doors.length,15)
  assert.equal(hospital.unit,'m')
  const shapes=new Set<string>()
  let joined=0
  for(const [i,w] of wards.entries()){
    assert.equal(w.id,i)
    assert.equal(w.yaw,0)
    assert.equal(w.person,people[slotOf(i)].name)
    assert.equal(w.name,people[slotOf(i)].place)
    assert.ok(w.connection&&w.live&&w.dead&&w.live!==w.dead)
    assert.equal(w.entry,i)
    assert.equal(w.exit,i+1)
    for(const id of [w.entry,w.exit]){
      const door=doors[id]
      assert.equal(door.id,id)
      near(door.at[0],w.origin[0])
      near(door.at[1],w.origin[1]+deck,.131)
      near(door.at[2]-w.origin[2],id===i?8:-16)
      assert.ok(door.width>10.8&&door.height>7.44)
    }
    for(const part of w.solids){
      assert.ok(part.size.every(s=>s>0)&&part.at.every(Number.isFinite))
      assert.ok(part.material in finish)
    }
    shapes.add(JSON.stringify(w.solids.map(p=>[p.size,p.at])))
    for(const pipe of w.pipes){
      const end=pipe.route.at(-1)!
      assert.ok(pipe.radius>0&&pipe.material in finish&&pipe.route.length>=2)
      if(end[2]!==-16)continue
      const next=wards[i+1],entry=next.pipes.find(p=>p.name===pipe.name)!
      assert.equal(entry.radius,pipe.radius)
      for(let k=0;k<3;k++)near(end[k]+w.origin[k],entry.route[0][k]+next.origin[k])
      joined++
    }
  }
  assert.equal(joined,12)
  assert.equal(shapes.size,14)
  const [a,b]=[11,12].map(i=>wards[i].solids.find(p=>p.name==='Guida nascosta')!)
  for(let k=0;k<3;k++){
    const faceA=wards[11].origin[k]+a.at[k]-(k===2?a.size[2]/2:0)
    const faceB=wards[12].origin[k]+b.at[k]+(k===2?b.size[2]/2:0)
    near(faceA,faceB,.003)
  }
  assert.equal(wards[1].solids.filter(p=>p.name.startsWith('Perno bianco')).length,3)
})

test('camera continua al passaggio, conseguenze conservate oltre le porte, nessun esito anticipato',()=>{
  const positions=new Set<number>()
  try{
    for(let n=0n;n<100n&&positions.size<9;n++){
      activate(draw(541,n))
      positions.add(slotOf(14))
      for(let i=0;i<14;i++)for(const dead of [true,false]){
        const ward=people[i].wardId,next=people[i+1].wardId
        assert.equal(wardAction(scene(i,'play',4),ward).known,false)
        const before=scene(i,'result',3.5,dead)
        const after={...before,stage:i+1,phase:'play' as const,shotAge:0}
        const a=wardCamera(before),b=wardCamera(after)
        near(a.y,b.y)
        near(a.z,b.z)
        assert.equal(wardAction(after,ward).changed,dead?1:-1)
        assert.equal(wardAction(after,next).known,false)
        assert.equal(servicePose(after).index,i+1)
        const k=roomAt(i+1)
        const z=atDoor(i+1)?(wards[k].origin[2]+wards[k+1].origin[2])*.5:wards[k].origin[2]
        near(wardCamera({...after,shotAge:1}).z,z)
      }
    }
    assert.equal(positions.size,9)
  }finally{activate(draw(0,0n))}
})

test('i 28 esiti modificano volumi o materiali 3D del mondo anche senza scritte',()=>{
  const g=new WardArchitecture(new DataTexture()),rail=new RailTravel()
  const shots=new Set<string>()
  for(const w of wards)for(const dead of [true,false]){
    const s=scene(slotOf(w.id),'result',1.9,dead)
    g.draw(s,roomPose(s),rail,servicePose(s))
    const shape=(g.children as InstancedMesh[]).map(mesh=>[
      mesh.instanceMatrix.array.slice(0,mesh.count*16),
      mesh.instanceColor!.array.slice(0,mesh.count*3)])
    shots.add(JSON.stringify(shape))
  }
  g.release()
  assert.equal(shots.size,28)
})
test('volumi istanziati liberi lungo le quattro corsie e la corsa trasversale del braccio, tre livelli',t=>{
  const g=new WardArchitecture(new DataTexture()),rail=new RailTravel(),matrix=new Matrix4()
  const peak=[0,0,0]
  let poses=0,parts=0,track=Infinity,arm=Infinity
  const {abs,min,max,hypot}=Math
  for(const person of people)for(const dead of [false,true])for(const quality of [1,.62,.5]){
    const w=wards[roomAt(person.slot)]
    const s=scene(person.slot,'play',0,false,quality)
    for(let i=-26;i<=105;i++){
      if(i===0)Object.assign(s,scene(person.slot,'result',0,dead,quality))
      s.shotAge=(i<0?i+26:i)/30
      s.time=w.id+s.shotAge
      const pose=roomPose(s),p=servicePose(s)
      // Sweep the shoe and the beam over *every* width between compressed
      // and relaxed states, rather than only testing the end cylinders.
      const stowed=w.id===1?4.169:3.789
      const left=stowed+(9.09*.746-stowed)*p.reach
      const right=stowed+(9.09-stowed)*p.reach
      for(const vertical of [.887,1]){
        rail.vertical=vertical
        g.draw(s,pose,rail,p)
        poses++
        for(const [j,obj] of (g.children as InstancedMesh[]).entries()){
          peak[j]=max(peak[j],obj.count)
          parts+=obj.count
          for(let index=0;index<obj.count;index++){
            obj.getMatrixAt(index,matrix)
            const a=matrix.elements
            // The round profile is bounded by the disk perpendicular to
            // the cylinder axis, including its rotated ends and flanges.
            const half=(k:number)=>abs(a[k+4])*.5+
              (j===1?hypot(a[k],a[k+8]):.5*(abs(a[k])+abs(a[k+8])))
            const x=a[12],y=a[13],z=a[14],dx=half(0),dy=half(1),dz=half(2)
            if(!Number.isFinite(x+y+z+dx+dy+dz))assert.fail(w.name+' misura non valida')
            // Extrude all four reserved sections over the ENTIRE Z axis.
            // No move along a rail can tunnel through an end of this test.
            for(const l of lanes){
              const gap=max(x-dx-l.hiX,l.loX-x-dx,y-dy-l.hiY,l.loY-y-dy)
              if(gap<.012)assert.fail(JSON.stringify({w:w.name,i,j,index,vertical,axle:l.x,gap,x,y,z}))
              track=min(track,gap)
            }
            if(atDoor(person.slot)||Math.sign(x)!==Math.sign(p.x))continue
            const beam=max(abs(z-p.z+.265)-.142-dz,abs(y-.145)-.158-dy,abs(x)-dx-right,3.469-abs(x)-dx)
            const shoe=max(abs(z-p.z+.24)-.31-dz,abs(y-.145)-.23-dy,max(left-abs(x),abs(x)-right)-.1406-dx)
            arm=min(arm,beam,shoe)
            if(arm<.008)assert.fail(JSON.stringify({w:w.name,i,j,index,vertical,beam,shoe,x,y,z}))
          }
        }
      }
    }
  }
  g.release()
  t.diagnostic(JSON.stringify({poses,parts,peak,track,arm}))
  assert.equal(poses,23760)
})
test('D02 poggia sulla piastra. Innesto circolare del filtro e lume libero fino al gomito',()=>{
  const noise=new DataTexture(),g=new WardArchitecture(noise),rail=new RailTravel()
  const s=scene(1,'play',2),p=servicePose(s),m=new Machinery(noise),pose=roomPose(s)
  assert.equal(p.reach,1)
  m.draw(s,pose,1,1)
  g.draw(s,pose,rail,p)
  const coords=m.geometry.attributes.position
  let flange=0,base=0,lateral=0
  for(let i=0;i<m.geometry.drawRange.count;i++){
    const x=coords.getX(i),y=coords.getY(i),z=coords.getZ(i)
    // The two bearing feet seat on the same top face at Y = -.854.
    if(Math.abs(y+.854)<1e-5&&Math.abs(z+.697)<1e-5)base++
    if(Math.abs(z+.777)<1e-5){
      near(Math.hypot(x*p.sx,y),.327,1e-5)
      flange++
    }
    if(Math.abs(x-.85)<1e-5&&Math.abs(z+.407)<1e-5)lateral++
    if(z<-.101&&z>-.599)assert.ok(Math.hypot(x,y)>.68,'stativo nella sezione del filtro')
  }
  assert.ok(base>=4&&lateral>0&&flange>=48)
  const ducts=g.children[1] as InstancedMesh,matrix=new Matrix4()
  let holes=0
  for(let j=0;j<ducts.count;j++){
    const bore=-ducts.instanceColor!.getZ(j)
    if(bore<=0)continue
    ducts.getMatrixAt(j,matrix)
    const v=matrix.elements
    near(v[12],p.x)
    near(v[13],p.y)
    near(v[14]+Math.abs(v[6])*.5,p.z-.777)
    near(bore,.327,.0021)
    holes++
  }
  assert.equal(holes,2)
  g.release()
  m.geometry.dispose()
  m.material.dispose()
})
