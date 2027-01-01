// Private optical bench. It creates a canvas in a disposable profile and
// loads only the game's modules. No camera, microphone, or shipped QA route.
import assert from 'node:assert/strict'
import {execFileSync,spawn} from 'node:child_process'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {once} from 'node:events'
import {resolve} from 'node:path'
import {createServer} from 'vite'
import {chromium} from 'playwright'
const mode=process.argv[2]??'after'
assert.ok(['before','after','lift','plate'].includes(mode))
const old=mode==='before',movie=mode==='lift'||mode==='plate'
const root=old?(await readFile('test-results/120/reference.path','utf8')).trim():process.cwd()
const id=process.argv[3]||mode
assert.match(id,/^[a-z0-9-]+$/)
const out='test-results/120/rail-'+id
await mkdir(out,{recursive:true})
if(old){
  for(const path of ['src/world.ts','src/art/corridor.ts','src/art/chains.ts','src/art/mask.ts','src/art/ink.ts'])
    assert.ok(execFileSync('git',['show','v1.1.1:'+path]).equals(await readFile(resolve(root,path))))
}
const port=4478
const server=await createServer({root,cacheDir:old?'.cache-ok':'node_modules/.bench-rail',
 server:{host:'127.0.0.1',port,strictPort:true},optimizeDeps:{include:['three','three/addons/loaders/GLTFLoader.js']}})
let browser,encoder
try{
  await server.listen()
  browser=await chromium.launch({channel:'chrome'})
  const width=movie?832:1280,height=movie?468:720
  const page=await browser.newPage({viewport:{width,height},permissions:[]})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,600))})
  await page.route('**/screen',r=>r.fulfill({contentType:'text/html',body:'<style>*{margin:0}canvas{width:100%;height:100%}</style><canvas></canvas>'}))
  await page.goto('http://127.0.0.1:'+port+'/okorfuckyou/screen')
  const config=await page.evaluate(async({old,movie,mode})=>{
    const {World}=await import('./src/world.ts')
    const {ledger,people,resolve}=await import('./src/story.ts')
    const {Matrix4,Vector3,Triangle,PerspectiveCamera}=await (async()=>{
      // Resolve Three from the actual module graph with the same Vite mapping.
      const js=await (await fetch('./src/world.ts')).text()
      const path=js.match(/from ["']([^"']+\/three\.js[^"']*)["']/)?.[1]
      if(!path)throw Error('Three non trovato')
      return import(path)
    })()
    const canvas=document.querySelector('canvas'),world=new World(canvas)
    await world.ready
    const lens=new PerspectiveCamera(50,canvas.width/canvas.height,.025,48)
    const plate=mode==='plate',index=plate?1:2
    const history=people.slice(0,plate?12:2).map((p,i)=>resolve(i,p.yesSaves!==plate?'yes':'no'))
    const log=ledger(history)
    const cue=plate?(await import('./src/events.ts')).plan(history,'1',false).queue.find(c=>c.event?.kind==='plate').event:undefined
    const offset=old?0:(await import('./src/art/placePlan.ts')).gallery
    const movement=movie?await import('./src/art/rail.ts'):null
    const clip=plate?cue.duration:1.72
    const p=(x,y,z)=>new Vector3(x,y,z),q=p(-5.1,-2.52,-12)
    const camLook=plate?[4.52,2.51,-11.63]:old?[-4.84,-2.52,-11.86]:[-4.67,-1.56,-11.65]
    const positions=plate?[[6.57,2.1,-10.18],[2.95,4.76,-10.46]]:old?[[-3.61,-2.78,-10.98],[-4.96,-.73,-11.7]]:[[-6.57,-1.11,-10.18],mode==='lift'?[-6.84,5.33,-11.04]:[-4.04,.63,-10.75]]
    // Fixed insert lenses compare the same point in both revisions. The
    // other pair remains centred on the physical mounting in each revision.
    if(!movie)positions.push([-2.84,-1.98,-10],[-4.56,.36,-11.2])
    const M=new Matrix4()
    const assemble=(time,dt=0)=>{
      const s={...log,phase:plate?'scare':'play',stage:plate?11:2,shotAge:plate?time:2.6+time,
        time:time+6,dt,reduced:false,quality:1,hands:[],progress:0,kick:0,bass:.21,high:.35,beat:0,
        event:plate?{...cue,age:time}:undefined}
      world.render(s)
      world.chains.children[1].getMatrixAt(index,M)
      return {angle:time,distance:world.tunnel.rail?.distance??world.tunnel.distance,
        phase:plate?'S12':'Ascensore',plate:M.toArray(),event:s.event}
    }
    const show=i=>{
      const a=positions[i]
      lens.position.set(...a)
      lens.up.set(0,i%2===0?1:0,i%2===0?0:-1)
      lens.lookAt(...(i>=2?[-4.85,-2.015,-11.82]:mode==='lift'&&i===1?[-7.03,-1.62,-11.89]:plate&&i===1?[4.64,2.79,-11.64]:camLook));lens.updateMatrixWorld(true)
      world.renderer.setRenderTarget(world.target)
      world.renderer.clear()
      world.renderer.render(world.scene,lens)
      world.renderer.setRenderTarget(null)
      world.renderer.render(world.post,world.quad)
    }
    const jpeg=c=>c.toDataURL('image/jpeg',.963).split(',')[1]
    window.stopBench=()=>world.dispose()
    window.plateImages=()=>{
      const pose=assemble(0),player=jpeg(canvas)
      const row=world.tunnel.row, module=new Matrix4();row.getMatrixAt(1,module)
      const v=q.clone().applyMatrix4(M.clone().invert())
      const axis=[0,1,2].map(n=>new Vector3().setFromMatrixColumn(M,n).length())
      const local=v.toArray().map((val,i)=>val*axis[i])
      const margin=local.map((x,i)=>axis[i]/2-Math.abs(x))
      const entry=world.camera.matrixWorld.toArray()
      const cameras=[entry],views=[player]
      for(const i of [0,1,2,3]){show(i);views.push(jpeg(canvas));cameras.push(lens.matrixWorld.toArray())}
      const nearest=(mesh,point)=>{
        const triangle=new Triangle(),p=new Vector3()
        const g=mesh.geometry,attr=g.attributes.position
        let min=Infinity,id=-1
        for(let i=0;i<g.drawRange.count;i+=3){
          triangle.a.fromBufferAttribute(attr,i).applyMatrix4(module)
          triangle.b.fromBufferAttribute(attr,i+1).applyMatrix4(module)
          triangle.c.fromBufferAttribute(attr,i+2).applyMatrix4(module)
          const d=triangle.closestPointToPoint(point,p).distanceTo(point)
          if(d<min){min=d;id=i}
        }
        return {distance:min,id}
      }
      let cable
      const g=row.geometry,attr=g.attributes.position
      const center=-5.1-offset
      for(let i=0;i<g.drawRange.count;i+=3){
        const x=attr.getX(i),y=attr.getY(i),z=attr.getZ(i)
        if(Math.abs(x-(center-.063))>.00001||Math.abs(y+3.53)>.00001||Math.abs(z+4.079)>.00001)continue
        const first=p(x,y,z).applyMatrix4(module)
        const high=first.clone().add(p(.126,7.08,.158))
        cable={index:i,corner:first.toArray(),far:high.toArray(),inside:[q.x,q.y,q.z].every((v,k)=>v>=first.getComponent(k)&&v<=high.getComponent(k))}
        break
      }
      return {views,pose,module:module.toArray(),cameras,point:q.toArray(),local,axis,margin,cable,
        inside:margin.every(d=>d>0),nearest:nearest(row,q)}
    }
    window.bench={assemble,show,world,lens,canvas,old,movie,mode,plate,camLook,positions,index,movement,clip,M,jpeg,Vector3,Matrix4}
    return {clip,impact:cue?.impact,camLook,positions}
  },{old,movie,mode})
  if(!movie){
    const {views,...data}=await page.evaluate(()=>window.plateImages())
    for(const [i,name] of ['player','side','top','side-fixed','top-fixed'].entries())await writeFile(out+'/'+name+'.jpg',Buffer.from(views[i],'base64'))
    const sample={version:old?'1.1.1':'1.2.0',stage:2,config,...data}
    await writeFile(out+'/positions.json',JSON.stringify(sample,null,2))
    console.log(JSON.stringify({version:sample.version,local:data.local,margin:data.margin,nearest:data.nearest,inside:data.inside}))
    assert.equal(data.pose.distance,0)
    assert.equal(data.inside,old)
    assert.equal(data.cable?.inside,old)
    assert.equal(data.module[14],-8)
  }
  if(movie){
    const preview=process.argv[4]==='preview'
    const fps=120, count=Math.ceil(config.clip*fps/4)*4
    await page.evaluate(()=>{
      const {assemble,show,world,lens,canvas,plate,camLook,positions,index,movement,clip,M,jpeg,Vector3,Matrix4}=window.bench
      const {trolley,offsets,radius,gauge,jointOrigin,jointSpacing}=movement
      const a=document.createElement('canvas'),w=640,h=360
      a.width=w*2;a.height=h*2+48
      const g=a.getContext('2d',{alpha:false})
      const v=(x,y,z)=>new Vector3(x,y,z)
      const print=(s,x,y,px=17,ink='#dedede')=>{
        g.font=px+'px monospace';g.fillStyle=ink;g.fillText(s,x,y)
      }
      const line=(x,y,r,s,c='#777',size=1.5)=>{
        g.lineWidth=size;g.strokeStyle=c;g.beginPath();g.moveTo(x,y);g.lineTo(r,s);g.stroke()
      }
      const co=(p,cam)=>{
        const t=p.clone().project(cam)
        return [(t.x+1)*w/2,(1-t.y)*h/2]
      }
      const box=(camera,mat)=>{
        const corners=Array.from({length:8},(_,i)=>co(v((i&1)-.5,((i>>1)&1)-.5,((i>>2)&1)-.5).applyMatrix4(mat),camera))
        for(let i=0;i<8;i++)for(let bit=1;bit<=4;bit*=2)if(!(i&bit)){
          const from=corners[i],to=corners[i|bit]
          line(...from,...to,'#0009',2.2)
          g.setLineDash([6,3]);line(...from,...to,'#ddd',1);g.setLineDash([])
        }
      }
      const axle=(camera,points,contacts)=>{
        for(let i=0;i<4;i+=2){
          const p=co(points[i],camera),q=co(points[i+1],camera)
          line(...p,...q,'#000',3.3);line(...p,...q,'#fff',1.45)
        }
        for(const point of contacts){
          const [x,y]=co(point,camera)
          g.beginPath();g.arc(x,y,4.2,0,Math.PI*2);g.fillStyle='#111';g.fill()
          g.lineWidth=1.8;g.strokeStyle='#fff';g.stroke()
        }
      }
      window.drawRail=(t,dt)=>{
        const pose=assemble(t,dt),d=pose.distance,travel=world.tunnel.rail
        const {x,y,z,up,spin}=trolley(index,d),wheel=world.chains.children[4]
        const points=[],contacts=[]
        const rail=world.chains.children[3],guide=[],mat=new Matrix4()
        for(let l=0;l<rail.count;l++){
          rail.getMatrixAt(l,mat)
          const b=mat.elements
          if(Math.abs(b[12]-x)>.26||Math.abs(b[13]-y)>.66||b[10]<30||Math.abs(b[5]-.01)>1e-6)continue
          guide.push({x:b[12],y:b[13]-up*b[5]/2,z:b[14],halfWidth:b[0]/2,halfDepth:b[10]/2})
        }
        if(guide.length!==2)throw Error('Profilo della rotaia non riconosciuto')
        let gap=0
        for(let j=0;j<4;j++){
          const m=new Matrix4()
          wheel.getMatrixAt(index*4+j,m)
          const axis=v().setFromMatrixPosition(m)
          points.push(axis)
          const end=axis.clone();end.y+=radius*up
          contacts.push(end)
          const strip=guide.find(v=>Math.abs(v.x-axis.x)<v.halfWidth&&Math.abs(v.z-axis.z)<v.halfDepth)
          if(!strip)throw Error('Ruota fuori battuta alla posa '+t)
          gap=Math.max(gap,Math.abs(end.y-strip.y))
        }
        const joint=jointOrigin+d+Math.round((z-jointOrigin-d)/jointSpacing)*jointSpacing
        const cable=v(-10.14*travel.width,-2.52*travel.vertical,-12+travel.module-(travel.module>4?8:0))
        const label=plate?'S12  /  PERNO SUPERIORE DESTRO':'ASCENSORE  /  CAVO E CARRELLO SINISTRO'
        const help=plate?'ROTAZIONE DELLA PIASTRA':'DISTANZA CAVO - CENTRO IN X'
        const idx=world.motion.hits.filter(hit=>hit.cart===index)
        const tilt=Math.atan2(M.elements[1],M.elements[0])*180/Math.PI
        const moment=plate?tilt.toFixed(2)+'°':Math.abs(x-cable.x).toFixed(3)+' m'
        const data={...pose,centres:points.map(p=>p.toArray()),contacts:contacts.map(p=>p.toArray()),
          gap,guide,cable:cable.toArray(),spin,tilt,joint,hits:idx,bolt:world.motion.bolt,stop:world.motion.stop}
        const draw=(u,v,camera,text,over)=>{
          g.save();g.translate(u,v);g.beginPath();g.rect(0,0,w,h);g.clip()
          g.drawImage(canvas,0,0,w,h)
          if(over){
            box(camera,M)
            axle(camera,points,contacts)
            if(!plate&&u===0){
              const [cx,y0]=co(cable,camera),cy=Math.max(42,Math.min(h-43,y0))
              g.fillStyle='#000';g.fillRect(cx-27,cy-36,53,22)
              print('CAVO',cx-20,cy-20,16,'#fff')
              line(cx,cy-14,cx,cy+4,'#fff')
            }
          }
          g.fillStyle='#000e';g.fillRect(0,h-28,185,28)
          print(text,12,h-8,16,'#fff')
          g.restore()
        }
        g.fillStyle='#0a0a0a';g.fillRect(0,0,a.width,a.height)
        print(label,18,31,20,'#fff');print('t  '+t.toFixed(3)+' s',766,31,20)
        print('1×',1065,31,20);print('¼×',1204,31,20)
        draw(0,48,world.camera,'01   GIOCATORE',false)
        show(0);draw(w,48,lens,'02   LATERALE',true)
        show(1);draw(0,h+48,lens,'03   DALL’ALTO',true)
        const k=674
        print(help,k,454,16,'#aaa')
        print(moment,k,496,37,'white')
        line(k,518,1243,518,'#444',1)
        const read=(name,n,y)=>{print(name,k,y,16,'#aaa');print(n,1040,y,17,'white')}
        read('Corsa della guida',d.toFixed(4)+' m',552)
        read('Velocità relativa',world.motion.speed.toFixed(3)+' m/s',581)
        read('Angolo della ruota',spin.toFixed(3)+' rad',610)
        read('Scarto ruota / guida',gap.toExponential(2)+' m',639)
        read('Giunto / primo asse in Z',(joint-z-offsets[0]).toFixed(4)+' m',668)
        line(k,689,1243,689,'#444',1)
        print('┄┄  Piastra     ━━  Assi     ○  Contatti',k,731,18,'#fff')
        return {jpg:jpeg(a),data}
      }
    })
    const rows=[]
    const slow=out+'/quarto.mp4',fast=out+'/passaggio.mp4'
    const encode=['-an','-vcodec','libx264','-preset','veryfast','-threads','2','-pix_fmt','yuv420p','-crf','15','-movflags','+faststart']
    if(!preview)encoder=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','30',
      '-vcodec','mjpeg','-i','pipe:0',...encode,slow],{stdio:['pipe','ignore','inherit']})
    const cut=config.impact??(88/fps)
    const event=Math.ceil(cut*fps)
    for(let i=0;i<count;i++){
      const time=i/fps
      if(preview&&![0,event-6,event,count-1].includes(i))continue
      const dt=time-(rows.at(-1)?.angle??0)
      const {jpg,data}=await page.evaluate(([t,dt])=>window.drawRail(t,dt),[time,dt])
      assert.ok(data.gap<2e-6&&Number.isFinite(data.tilt))
      rows.push(data)
      const frame=Buffer.from(jpg,'base64')
      if([0,event-6,event,count-1].includes(i))
        await writeFile(out+'/'+(['inizio','prima','contatto','uscita'][[0,event-6,event,count-1].indexOf(i)])+'.jpg',frame)
      if(!preview&&!encoder.stdin.write(frame))await once(encoder.stdin,'drain')
      if(i%60===0)console.log(mode,i,count)
    }
    await writeFile(out+'/positions.json',JSON.stringify({config,sampled:fps,preview,rows}))
    if(!preview){
      encoder.stdin.end()
      const [code]=await once(encoder,'close')
      assert.equal(code,0)
      encoder=null
      // The exact same rendered frames feed both speeds. The first quarter
      // uses every fourth image. The marked second pass keeps every frame.
      const spot=x=>'drawbox=x='+x+':y=16:w=13:h=13:color=white:t=fill'
      const filter='[0:v]select=not(mod(n\\,4)),setpts=N/30/TB,'+spot(1038)+'[f];[1:v]'+spot(1177)+'[s];[f][s]concat=n=2:v=1:a=0[v]'
      execFileSync('ffmpeg',['-loglevel','error','-y','-filter_complex_threads','1','-threads','1','-i',slow,
        '-threads','1','-i',slow,'-filter_complex',filter,'-map','[v]',...encode,fast])
      const [meta]=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=nb_frames,width,height,duration,r_frame_rate','-of','json',fast])).streams
      assert.equal(Number(meta.nb_frames),count*5/4)
      console.log(JSON.stringify({meta,maxGap:Math.max(...rows.map(p=>p.gap)),
        maxTilt:Math.max(...rows.map(p=>p.tilt)),hits:rows.filter(p=>p.hits.length).map(p=>p.angle)}))
    }
  }
  await page.evaluate(()=>window.stopBench())
  assert.deepEqual(errors,[])
}finally{
  encoder?.stdin?.end()
  await browser?.close()
  await server.close()
}
