// Local Vite only. No imports from the production entry, no camera or microphone.
import * as T from 'three'
import {lanes} from '../src/art/placePlan.ts'
    const {plan}=await import('../src/events.ts')
    const low=false
    const {World}=await import('../src/world.ts')
    const {ledger,people,resolve}=await import('../src/story.ts')
    const {reactionFor,reactionPose}=await import('../src/reactions.ts')
    const {recallTime}=await import('../src/sound/recall.ts')
    const {needle}=await import('../src/cues.json')
    function needleAt(t){
      const i=needle.seconds.filter(when=>when<=t).length
      const start=needle.seconds[i-1]??0,end=needle.seconds[i]??14
      const a=i?i-.30:0,b=i===14?14:i+.70
      return (a+(b-a)*Math.min(1,(t-start)/(end-start)))/14
    }
    const canvas=document.querySelector('canvas'),world=new World(canvas)
    await world.ready
    const render=world.renderer
    render.info.autoReset=false
    window.dispose=()=>world.dispose()
    function poseOf(spec){return (({phase,t,kind,parallax=0,grade,unlit=false,id=0,mask=0,variation=0,close=false,reduced=false,delta=1/60})=>{
      if(kind)phase='scare'
      const stage=phase==='ending'||phase==='replay'?13:phase==='intro'?0:id
      const length=['ending','replay'].includes(phase)?14:phase==='result'||phase==='scare'?id+1:phase==='play'?id:0
      const history=people.slice(0,length).map((p,i)=>resolve(i,p.yesSaves!==!!(mask&1<<i)?'yes':'no'))
      const data=ledger(history)
      let event
      if(kind||phase==='ending'&&t<6){
        const shot=plan(history,'1',reduced).queue.find(c=>kind?c.event?.kind===kind:c.event?.final)
        if(!shot)throw Error(kind+' assente in '+JSON.stringify(history))
        const base=shot.event
        event={...base,age:Math.max(0,base.impact+t)}
        if(base.final&&t>=0)phase='ending'
        if(phase==='scare')t=event.age
      }
      const cue=phase==='result'?reactionFor(id,history[id].dead,people[id].pair,history):null
      const time=t+id*17+2.18
      const track=mask===0?16:mask===16383?18:17
      const recall=phase==='ending'?people.findLastIndex((_,i)=>t>=recallTime(track,i)):-1
      const s={...data,phase,recall,stage,event,time:event?event.age+7:time,dt:delta,hands:[],progress:phase==='intro'?needleAt(t):phase==='ending'?t/24:phase==='result'?t/3.5:0,
        kick:.42+.32*Math.sin(t*14),bass:.31+.24*Math.cos(t*9),high:.48,beat:t*2.7,reduced,quality:grade??(low?.5:1),shotAge:t,
        introId:phase==='intro'?id:0,lastWin:mask===0?'Pacifist':mask===16383?'Genocide':'Neutral',previousMask:mask,
        variation,reaction:cue?reactionPose(cue,t,reduced):undefined}
      return s
    })(spec)}
    world.film(true,true)
    const clean=new T.MeshStandardMaterial({color:0x9e9e9e,roughness:.71,side:T.DoubleSide})
    const normals=new T.MeshNormalMaterial({side:T.DoubleSide})
    const wire=new T.MeshBasicMaterial({color:0xe9e9e9,wireframe:true})
    const stage=world.scene
    const light=new T.DirectionalLight(0xffffff,2.4)
    const fill=new T.HemisphereLight(0xffffff,0x444444,.76)
    const take={phase:'play',id:1,mask:1,t:1.55,mode:'normal',yaw:0,subject:'scene',glass:true,frame:1/60}
    let play=false,stamp=0,frame=0,pose
    const stats=()=>({triangles:render.info.render.triangles,calls:render.info.render.calls,
      buffer:[world.target.width,world.target.height],drawing:[render.domElement.width,render.domElement.height],
      memory:render.info.memory,pose:take.t,stage:take.id,lod:world.mask.rigs.indexOf(world.mask.current)})
    function expose(opts={}){
      Object.assign(take,opts)
      const s=poseOf({...take,delta:opts.delta??0})
      pose=s
      const seen=[]
      render.info.reset()
      const draw=render.render
      const actual=take.mode==='normal'
      if(opts.id!=null)world.mask.locked=undefined
      render.render=function(scene,cam){
        if(scene===world.post){
          if(actual)draw.call(this,scene,cam)
          return
        }
        if(!actual&&scene===stage){this.setRenderTarget(null);this.clear()}
        const joint=scene===world.glass
        const overhead=scene===world.foreground
        const turn=take.yaw*Math.PI/180
        if(overhead&&(turn||take.subject!=='scene'))return
        if(joint&&take.subject!=='scene'&&take.subject!=='alma')return
        let eye=cam
        const inspectAlma=joint&&world.alma.visible
        const pane=world.alma.glass.visible
        if(!take.glass&&inspectAlma)world.alma.glass.visible=false
        const hidden=[]
        if(scene===stage&&take.isolate){
          const selected={head:world.mask,neck:world.mask,filter:world.assemblies?.bearing,actor:world.cast,
            crowd:world.cast,carriage:world.chains}[take.subject]
          const retain=(obj,keep)=>{
            for(const child of obj.children)if(child.visible&&child!==keep&&!child.isLight){
              hidden.push(child);child.visible=false
            }
          }
          if(selected)retain(stage,selected)
          if(take.subject==='neck'&&world.assemblies)retain(world.mask,world.assemblies.throat)
        }
        if(!overhead&&(turn||take.subject!=='scene')&&!world.target.scissorTest){
          eye=cam.clone()
          eye.updateProjectionMatrix()
          const target=new T.Vector3(0,0,-10)
          let radius=10
          if(inspectAlma){
            world.alma.rig.getWorldPosition(target)
            if(world.alma.rig.head)world.alma.rig.head.getWorldPosition(target)
            radius=1.63
          }else if(take.subject==='actor'){
            target.set(2.44,-1.76,-5.43);radius=3.33
          }else if(take.subject==='filter'){
            target.set(3.21,.079,-4.73);radius=1.95
          }else if(take.subject==='carriage'){
            target.set(lanes[1].x,lanes[1].y,lanes[1].z);radius=2.46
          }else if(take.subject==='jaw'){
            target.set(0,-.55,.405).applyMatrix4(world.mask.matrixWorld);radius=3.4
          }else if(take.subject==='neck'){
            target.set(0,-.76,-.55).applyMatrix4(world.mask.matrixWorld);radius=4.4
          }else if(take.subject==='head'){world.mask.getWorldPosition(target);radius=6.9}
          else if(take.subject==='crowd'){target.set(0,-1.9,-6.8);radius=6.5}
          eye.position.set(Math.sin(turn),take.lift||0,Math.cos(turn)).multiplyScalar(radius*(take.zoom||1)).add(target)
          eye.lookAt(target)
        }
        const helpers=[]
        const prior=scene.overrideMaterial
        scene.overrideMaterial=({neutral:clean,normals,wire})[take.mode]??null
        if(take.mode==='neutral'||take.mode==='light'){
          light.position.set(6*Math.cos(turn+.52),1.3,6*Math.sin(turn+.52))
          scene.add(light,fill)
        }
        if(take.mode==='bones')scene.traverseVisible(o=>{if(o.isSkinnedMesh&&o.skeleton&&!seen.includes(o.skeleton)){
          const h=new T.SkeletonHelper(o.skeleton.bones[0])
          h.material.depthTest=false;h.renderOrder=900
          helpers.push(h);seen.push(o.skeleton)
        }})
        if(take.mode==='bounds'&&scene===stage)for(const l of lanes){
           const b=new T.Box3(new T.Vector3(l.loX,l.loY,-16),new T.Vector3(l.hiX,l.hiY,-3))
           helpers.push(new T.Box3Helper(b,0xeeeeee))
        }
        if(take.mode==='contact'&&scene===stage){
          for(const obj of [world.mask,world.chains,...world.cast.children]){
            helpers.push(new T.BoxHelper(obj,0xffffff))
          }
        }
        for(const h of helpers)scene.add(h)
        draw.call(this,scene,eye)
        world.alma.glass.visible=pane
        for(const o of hidden)o.visible=true
        scene.overrideMaterial=prior
        scene.remove(light,fill)
        for(const h of helpers){scene.remove(h);h.geometry.dispose();h.material.dispose()}
      }
      try{world.render(s);frame++}finally{render.render=draw}
      return stats()
    }
    const views=['normal','clean','neutral','light','wire','normals','bones','bounds','contact']
    const examples=[
      {phase:'play',id:1,t:1.55,mask:1,subject:'scene'},
      {phase:'ending',t:.125,mask:0,subject:'alma'},
      {phase:'scare',t:.043,id:2,mask:7,kind:'bite',subject:'jaw'},
      {phase:'ending',t:13.33,mask:16383,subject:'scene'},
      {phase:'ending',t:8.3,mask:16382,subject:'crowd'},
      {phase:'ending',t:8.3,mask:5461,subject:'crowd'},
      {phase:'ending',t:8.3,mask:10922,subject:'crowd'}]
    let id=0
    addEventListener('keydown',e=>{
      const key=e.key.toLowerCase()
      if(key===' '){play=!play;stamp=performance.now()}
      if(key==='v')take.mode=views[(views.indexOf(take.mode)+1)%views.length]
      if(key==='i')take.isolate=!take.isolate
      if(key==='g')take.glass=!take.glass
      if(key==='arrowleft'||key==='arrowright')take.yaw+=(key==='arrowleft'?-1:1)*12
      if(key==='n'){id=(id+1)%examples.length;Object.assign(take,{kind:null,yaw:0,isolate:false},examples[id])}
      if(key==='x'){take.phase='result';take.kind=null;take.mask^=1<<take.id;take.t=.87}
      if(key==='.'){take.t+=take.frame;expose({delta:take.frame});return}
      expose()
    })
    function loop(now){
      if(play){const dt=Math.min(.05,(now-stamp)*.001);take.t+=dt;expose({delta:dt})}
      stamp=now
      requestAnimationFrame(loop)
    }
    window.review={expose,stats,examples,get pose(){return pose},world,canvas,close(){play=false;world.dispose()}}
    expose()
    requestAnimationFrame(loop)
