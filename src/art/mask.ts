import { AnimationMixer, DataTexture, Group, Mesh } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { expression, stitch as order } from './verdict'
import type { WorldState } from '../world'
import { clamp, Ink, lerp, mix, pigment, plus, rng, smooth, type P } from './ink'

const { abs, sin, cos, sqrt, max, min, PI } = Math
const bell = (v:number) => Math.exp(-v*v)
const relief = (x:number,y:number) => {
  const u = (y-.07)/1.13
  const side = abs(x)
  return .706*sqrt(max(.008,1-u*u-(x/(.886*(1+.133*u)))**2))
    + .087*bell((y+.44)/.16)*bell(x/.6)
    + .12*bell((side-.525)/.185)*bell((y+.065)/.165)
    + .10*bell((y+.837)/.12)*bell(x/.24)
}

export class Mask extends Group {
  readonly ready: Promise<void>
  private mixer?: AnimationMixer
  private pen: Ink
  private skin
  private gone = false
  constructor(noise: DataTexture) {
    super()
    this.pen = new Ink(pigment(noise,'INK'))
    this.add(this.pen)
    this.skin = pigment(noise,'SKIN')
    this.ready = new GLTFLoader()
      .loadAsync(import.meta.env.BASE_URL+'art/maschera.glb')
      .then(({scene,animations}) => {
        scene.traverse(node => {
          if (node instanceof Mesh) {
            node.material.dispose()
            if(this.gone) node.geometry.dispose()
            node.material = this.skin
          }
        })
        if (this.gone) return
        this.add(scene)
        this.mixer = new AnimationMixer(scene)
        this.mixer.clipAction(animations[0]).play()
      })
  }
  release() {
    this.gone = true
    this.mixer?.stopAllAction()
    this.skin.dispose()
  }
  draw(s:WorldState) {
    const t = s.time, d = s.deaths, joy = d/14
    const {grief,evil,width:spanWidth,curve,cuts}=expression(s)
    const thread = s.phase === 'intro' ? 14*clamp(s.progress) : s.phase==='entry'||s.phase==='menu'||s.phase==='calibration' ? 0 : 14
    const finale = s.phase==='ending' ? s.progress : s.phase==='replay' ? 1 : 0
    const violent = smooth((finale-.35)/.48) * +(d===14)
    const release = smooth((finale-.42)/.51) * +(d===0)
    const hit = s.phase==='result' && s.torn.includes(s.stage) ? (1-s.progress)**5 : 0
    const tug = s.phase==='result' && !s.torn.includes(s.stage) ? sin(PI*s.progress*2)*(1-s.progress)**2 : 0
    const calm = s.reduced ? .12 : 1
    const bass = s.bass * calm
    const pen = this.pen
    const random = rng(1417), scar = rng(713)
    const gaze = (s.hands[0]?.points[9]?.x ?? .5) - .5
    this.mixer?.update(s.dt*calm)
    this.skin.uniforms.time.value=t
    this.skin.uniforms.bass.value=bass
    pen.clearInk()
    // Torn temples and the cable stays of the mask.
    for(const dir of [-1,1]) {
      const pin:P = [dir*.823,.25,.24]
      pen.tube([dir*.76,.25,.038],pin,.155,.18,.114,9)
      pen.disc(pin,.088,.128,.86)
      pen.disc(plus(pin,[0,0,.013]),.043,.056,.031)
      for(let j=0;j<5;j++) {
        const y = j*.53-.95
        const elbow:P = [dir*(1.021+j*.024),y*.44+.137,-.01]
        pen.tube(pin,elbow,.02,.036,.016,5)
        pen.tube(elbow,[dir*2.7,y*2.4,-1.45],.016,.057,.024,5)
      }
      // Sockets and angular eyelids. A moving off-white limbus surrounds the pupil.
      const blink = (1-smooth(abs((t+1.11)%7.97-2.1)*12))*.7
      const lid = max(.01,(1-blink)*(1-release)*(1-.24*grief+.15*joy))
      const x = .344*dir
      const at = (u:number,dy:number,z:number=0):P => {
        const X = x+u*.247*dir
        return [X,.214 + dy + .033*u*evil - grief*.07*u, .785 - .46*X*X - .06*u*u + z]
      }
      for(let j=0;j<16;j++) {
        const u=j/8-1,v=u+.125
        const arc=(a:number) => max(0,1-a*a)**.65
        const upper=(a:number) => at(a,.162*arc(a)*lid,.005)
        const lower=(a:number) => at(a,-.117*arc(a)*lid,.005)
        pen.quad(at(u*1.16,.19*arc(u)),at(v*1.16,.19*arc(v)),at(v*1.16,-.16*arc(v)),at(u*1.16,-.16*arc(u)),.026)
        pen.quad(upper(u),upper(v),lower(v),lower(u),1.94)
        pen.line(at(u,.166*arc(u)*lid,.012),at(v,.166*arc(v)*lid,.012),.019,.025)
        pen.line(at(u,-.119*arc(u)*lid,.011),at(v,-.119*arc(v)*lid,.011),.009,.013)
        pen.line(at(u,.19*arc(u)+.045,.066),at(v,.19*arc(v)+.045,.066),.024*arc(u),.075,.024*arc(v))
        if (j>1 && j<15 && j%2===0) {
          const vein=at(u+.1,-arc(u)*lid*.046,.016)
          pen.line(at(u,-arc(u)*lid*.112,.013),vein,.003,d>7?-.71:.22,.001)
        }
      }
      if(lid>.025) {
        const p=at(-.108+dir*(gaze*.26+.017*sin(t*4.8)),.009,.056)
        const iris=.103*(1-.23*evil+.15*grief)
        pen.disc(p,iris,iris*lid,.008,18)
        pen.disc(plus(p,[0,0,.004]),iris*.74,iris*.74*lid,.36,16)
        for(let j=0;j<21;j++) {
          const a=j*PI*2/21, w=.61+.23*scar()
          pen.line(plus(p,[cos(a)*iris*w,sin(a)*iris*w*lid,.006]),
                   plus(p,[cos(a)*iris*.49,sin(a)*iris*.51*lid,.006]),.005,scar()*.69,.002)
        }
        pen.disc(plus(p,[0,0,.009]),iris*.53,iris*.64*lid,.019,12)
        pen.disc(plus(p,[-.021,.031*lid,.018]),.017,.02*lid,2,7)
        pen.disc(plus(p,[.034,-.024*lid,.018]),.008,.009*lid,1.98,5)
      }
      for(const side of [-1,1]) for(let i=0;i<5;i++){
        const root=side*(.83+scar()*.088)
        const height=(scar()-.5)*lid
        const base=at(root,height*.11,.025)
        const fork=at(root*.78,height*.082,.026)
        pen.line(base,fork,.004,joy>.6?-.62:.29,.002)
        pen.line(fork,at(root*.72,height*.12,.028),.002,.097,.001)
        pen.line(fork,at(root*.63,height*.048,.028),.003,joy>.4?-.68:.32,.001)
      }
      // Charcoal trails become blood. Static noise gives each track a different length.
      for(let j=0;j<8;j++) {
        const x0=dir*(.195+.048*j)
        const length=.028+(.18+joy*.19+grief*.2)*random()
        const stroke= j===1 && release>0 ? 1.94 : j<joy*8 ? -.73 : .053
        let p = at((abs(x0)-.344)/.247,-.091,.02)
        for(let i=1;i<=5;i++) {
          const y=.114-length*i/5
          const X=x0+dir*.049*i/5+.012*random()
          const q:P=[X,y,relief(X,y)+.062]
          pen.line(p,q,.017*(6-i)/5,stroke,.013*(5-i)/5)
          p=q
        }
      }
      if(release>0){
        const x=dir*.338
        for(let i=0;i<3;i++) {
          const k=(finale*6+i*.31)%1
          const y=.12-k*.79
          const X=x+dir*.089*Math.sin(k*2)
          const drop:P=[X,y,relief(X,y)+.12]
          pen.line(plus(drop,[0,.134*release,0]),drop,.002,1.97,.012)
          pen.disc(drop,.017,.029,1.97,7)
        }
      }
      pen.line([dir*.055,-.183,.855],[dir*.128,-.16,.845],.018,.011,.029)
      pen.line([dir*.128,-.16,.845],[dir*.174,-.19,.812],.029,.011,.007)
      // Corrosion and surgical marks on the cranium.
      for(let j=0;j<74;j++) {
        const x=dir*(.13+.44*scar()), y=.49+.46*scar()
        if(y>.83 && abs(x)>.48)continue
        pen.disc([x,y,relief(x,y)+.045],.002+scar()*.009,.002+scar()*.015,.24*scar(),4)
      }
      const scarPoint=(x:number,y:number):P=>[dir*x,y,relief(x,y)+.052]
      let crack=scarPoint(dir<0?.225:.51,dir<0?.986:.825)
      for(let j=0;j<14;j++) {
        const x=dir*crack[0]+(scar()-.5)*.084
        const y=crack[1]-.031
        const next=scarPoint(x,y)
        pen.line(crack,next,.007,.063,.003)
        if(j%3===0) {
          const branch=scarPoint(x+scar()*.112,y+scar()*.12)
          pen.line(crack,branch,.005,.028,.001)
          pen.line(branch,scarPoint(abs(branch[0])+.025,branch[1]-.053),.002,.022,.0004)
        }
        if(j%3===1 && dir<0) {
          const a=scarPoint(x-.043,y-.01), b=scarPoint(x+.037,y+.016)
          pen.line(a,b,.012,.029)
          pen.line(plus(a,[0,.004,.007]),plus(b,[0,.004,.007]),.003,1.88)
          pen.disc(a,.016,.014,.017,6)
          pen.disc(b,.013,.012,.014,6)
        }
        crack=next
      }
    }

    const width=spanWidth+.04*violent
    const closing=(u:number) => thread>=14 ? 1 : smooth((thread-(u+1)*7)*1.3+.38)
    const mouth=(u:number,edge:number,z=0):P => {
      const close=closing(u)
      const span=max(0,1-u*u)
      const x=u*width
      const y=-.447 + curve*u*u
        - .043*evil + .113*grief
        - (violent*.021+.024*bass)*span
      const gap=(.104*(1-close)+.011 + .045*joy + .122*evil + .185*violent + bass*.035)*sqrt(span)
      const tension = tug*bell((u-(order[s.stage]+.5)/7+1)*5)*calm
      const Y = y + .044*tension + edge*gap*(edge<0 ? 1.24 : 1)*(1-.91*tension)
      const base = relief(x,Y)+.044
      const lifted = max(base,.791-.52*x*x)
      return [x,Y,mix(base,lifted,smooth(joy))*1.001+z]
    }
    const edge=(u:number,direction:number,w:number,z:number) => {
      const p=mouth(u,direction,z)
      p[1]+=w*direction
      p[2]=max(p[2],relief(p[0],p[1])+.044+z)
      return p
    }
    for(let i=0;i<42;i++) {
      const u=i/21-1,v=u+1/21
      pen.quad(mouth(u,1),mouth(v,1),mouth(v,-1),mouth(u,-1),.012)
      for(const row of [-1,1]) {
        pen.quad(edge(u,row,.003,.009),edge(v,row,.003,.009),edge(v,row,.047,.013),edge(u,row,.047,.013),joy>.01 ? -.42-.24*random() : .114+.093*random())
        pen.line(edge(u,row,.041,.016),edge(v,row,.041,.016),.005+random()*.011,.028)
        if((i%3===0 || random()<.24) && d>0) {
          pen.line(edge(u,row,.045,.02),edge(u+.016,row,.053+.09*random()*joy,.021),.009,-.61,.001)
        }
      }
    }
    for(let i=0;i<18;i++) {
      const u=i/9-1+.008, v=u+.096
      for(const row of [-1,1]) {
        const tooth=(a:number,b:number) => lerp(mouth(a,row,.031),mouth(a,-row,.043),b)
        const h=min(.47,(.18+random()*.28)*(1+joy*.08))
        const b=(u+v)*.5
        const light=.67+.31*random()
        const spike=(i%5===1 ? .20 : .075)
        const enamel=tooth(b,h*(1+spike))
        pen.quad(tooth(u,0),tooth(b,0),enamel,tooth(u+.009,h*.84),light)
        pen.quad(tooth(b,0),tooth(v,.001),tooth(v-.013,h*.86),enamel,light*.87)
        pen.line(tooth(u,0),tooth(u+.006,h),.004,.039,.001)
        pen.line(plus(tooth(u+.017,.01),[0,0,.005]),plus(tooth(u+.023,h*.75),[0,0,.006]),.005,1.9,.001)
        if(joy>0) {
          const gum=(a:number,l:number)=>plus(tooth(a,l),[0,0,.012])
          pen.tri(gum(u,0),gum(v,0),gum(u+.033,h*joy*.48),-.52)
          pen.line(gum(u+.006,.021),gum(u+.014,h*joy*.91),.004,-.82,.001)
        }
      }
    }

    if(joy>.16) for(let j=0;j<7;j++) {
      const x=-.78+j*.26+.04*sin(t+j)
      const a=mouth(x,1,.081), b=mouth(x+.016,-1,.081)
      const center=lerp(a,b,.38+sin(2.1*t+j)*.11)
      center[0]+=(sin(1.7*t+j)*.021)*calm
      pen.line(a,center,.005,-.59,.002)
      pen.line(center,b,.002,-.57,.013)
      pen.disc(center,.005,.015,-.88,6)
    }
    const stitch=(i:number,row:number) => edge((i+.5+row*.118)/7-1,row,.071,.071)
    for(let j=0;j<min(14,Math.ceil(thread));j++) {
      const a=stitch(j,1), b=stitch(j,-1)
      const cut=(cuts&(1<<j))!==0
      const recall=s.phase!=='ending' ? 0 : s.recall===undefined
        ? bell((finale*14-order.indexOf(j)-.5)*2.1) : Number(order[s.recall]===j)
      const snap = cut && order[s.stage]===j ? hit : 0
      for(const p of [a,b]) {
        pen.disc(p,.023+.019*recall,.023+.019*recall,!cut?.021+recall*.93:-.69-recall*.3,7)
        pen.disc(plus(p,[0,0,.003]),.011,.012,.003,6)
      }
      const m=plus(lerp(a,b,.5),[0,0,.076])
      if(!cut) {
        const k=smooth(thread-j)
        const end=lerp(a,b,k)
        const mid=plus(lerp(a,end,.5),[0,0,.094*k+(order[s.stage]===j ? .33*tug*calm:0)])
        pen.tube(a,mid,.012,.041)
        pen.tube(mid,end,.012,.045)
        pen.line(plus(mid,[.005,0,.013]),plus(end,[.005,0,.013]),.0028,.86)
      } else {
        const q=plus(a,[.024+.11*snap,-.061+.214*snap,.023+.22*snap])
        pen.tube(a,q,.011,.028,.007)
        pen.tube(b,plus(b,[-.017-.09*snap,-.065-.12*snap,.039]),.011,.028,.006)
        const length=.065+.24*random()+joy*.085
        for(let i=0;i<3;i++) {
          const drip=plus(b,[(random()-.5)*.084,-length*(.46+.64*random()),0])
          drip[2]=relief(drip[0],drip[1])+.088
          pen.line(b,drip,.014+random()*.022,-.52-random()*.26,.002)
          pen.disc(drip,.009,.017,-.73,6)
        }
        if(snap>0) for(let i=0;i<29;i++) {
          const splash=plus(m,[(random()-.5)*1.96,(random()-.5)*1.5,2.1*random()],1-snap)
          pen.disc(splash,.04*snap,.078*snap,-.86,5)
        }
      }
    }
    if(thread>0 && thread<14) {
      // The needle enters from above, crosses the wound, then pulls the trailing thread tight.
      const j=Math.floor(thread), k=thread-j
      const a=stitch(j,1), b=stitch(j,-1), e=stitch(min(13,j+1),1)
      const p=k<.7 ? lerp(a,b,smooth(k/.7)) : lerp(b,e,smooth((k-.7)/.3))
      p[2]+=.19*abs(sin(k*PI/.7))
      const end=plus(p,[.23*sin(k*PI*2),.34+.084*cos(k*2*PI),.307])
      pen.tube(p,end,.002,1.97,.016,7)
      pen.tube(plus(p,[.012,0,0]),plus(end,[.012,0,0]),.002,.175,.012,5)
      pen.disc(end,.028,.041,1.97,9)
      pen.disc(plus(end,[0,0,.003]),.014,.026,.026,7)
      let last=end
      for(let n=1;n<16;n++) {
        const u=n/15, q=plus(end,[sin(u*6+t*3)*u*.42,u*1.5,-u*.91])
        pen.tube(last,q,.009,.021,.009,4)
        last=q
      }
    }
    pen.finish()
    const pulse=sin(t*1.97)*.014*calm
    const closer = s.phase==='intro' ? .26*sin(s.progress*PI) : 0
    const r=3.68*(1+pulse+.021*bass+.09*hit*calm+closer-.23*release+.58*violent)
    this.scale.set(r*(1+.024*bass),r*(1-.037*bass),r)
    this.rotation.set(.025*cos(.91*t)*calm-.31*release, .038*sin(t*.71)*calm+gaze*.089, .026*sin(t*.97)*calm + (d>0&&d<14 ? .29*smooth(finale) : 0))
    this.position.set(.079*sin(t*.7)*calm, .073*sin(t*1.21)*calm+closer*3.1+release*1.1+violent*1.41, -13+.55*hit*calm+violent*3.4)
  }
}
