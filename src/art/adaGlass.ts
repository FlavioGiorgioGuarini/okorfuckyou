import {
  BoxGeometry,BufferAttribute,BufferGeometry,CircleGeometry,CylinderGeometry,Euler,Group,Mesh,
  MeshBasicMaterial,MeshStandardMaterial,PlaneGeometry,Quaternion,ShaderMaterial,TorusGeometry,Vector3
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {reactionTiming} from '../reactions'
import type {WorldState} from '../world'
import {ramp,span,type Player,type Pose} from './castMotion'
import {joint} from './kinematics'

const {PI,sin,cos}=Math
const depth=.84,sill=1.695,width=1.42,height=1.49
const release=.143,impact=.731
const palm=new Quaternion().setFromEuler(new Euler(.4,0,0))
  .multiply(new Quaternion().setFromEuler(new Euler(PI,-.5*PI,0,'YXZ')))
const forward=new Vector3(0,0,1)
const valveX=-.392,valveY=2.035,valveZ=.631,radius=.139
const wipeX=-.156,wipeY=2.532,wipeRadius=.143
const valveGrip=new Vector3(.034,-.082,.002)
const hingeGrip=new Vector3(-.01825,-.083,.002)

// Intersect the ballistic path analytically. Each drop keeps its original
// point of contact even after the free trajectory would have left the pane.
// Flatten onto the inside face, spread briefly, then trickle to the gasket.
export function hitAdaGlass(actor:Player,deck:number,p:Vector3,vx:number,vy:number,vz:number,
  gravity:number,age:number,land:number,r:number,pos:Vector3,q:Quaternion,size:Vector3){
  const orientation=actor.frame.quaternion,base=actor.frame.position
  const sx=2*orientation.y*orientation.w,cz=1-2*orientation.y*orientation.y
  const approach=sx*vx+cz*vz
  if(approach<=0)return false
  const dx=p.x-base.x,dz=p.z-base.z
  const t=(depth-sx*dx-cz*dz)/approach
  const gap=(t-age)*approach
  // Include the tip of the elongated bead just before its centre arrives.
  // Leave the actual position and time of impact independent of the fade.
  if(t>land||t<0||gap>r*(1.21+3.5*Math.max(0,1-1.9*age)))return false
  const x=cz*(dx+t*vx)-sx*(dz+t*vz)
  const y=p.y-deck+t*(vy-.5*gravity*t)
  if(Math.abs(x)>width/2+.05||y<sill-.07||y>sill+height+.07)return false
  const dt=Math.max(0,age-t)
  const run=ramp(dt,.041,.44),slide=Math.max(0,dt-.045)
  const spread=1.65+.54*span(dt,0,.026,.032,.104)
  const film=Math.max(Math.min(.002,r*.49),gap/1.23)
  size.set(r*(spread-.61*run),r*(spread+2.61*run),film)
  const rim=Math.abs(x)>width/2||y<sill||y>sill+height
  const wet=depth-1.23*film-(rim?.0385:0)
  const drop=run*.018+slide*(.046+8*r)
  pos.set(base.x+cz*x+sx*wet,deck+Math.max((rim?sill-.07:sill)+size.y,y-drop),base.z+cz*wet-sx*x)
  q.copy(orientation)
  return true
}

// One batch for the gasket, riveted steel surround and spindle. The wheel
// is a separate rigid batch so the hand and peg travel on the same circle.
function hardware(wheel:boolean){
  const parts:BufferGeometry[]=[]
  function part(g:BufferGeometry,x:number,y:number,z:number,shade:number){
    const c=new Float32Array(g.attributes.position.count*3).fill(shade)
    g.setAttribute('color',new BufferAttribute(c,3))
    parts.push(g.translate(x,y,z))
  }
  const pin=(x:number,y:number,z:number,r:number,h:number,tone:number)=>
    part(new CylinderGeometry(r,r,h,12).rotateX(PI/2),x,y,z,tone)
  if(wheel){
    part(new TorusGeometry(radius,.015,8,36),0,0,0,.135)
    for(let i=0;i<3;i++)part(new BoxGeometry(.25,.017,.016).rotateZ(i*PI/3),0,0,0,.092)
    pin(0,0,.001,.04,.05,.083)
    pin(0,0,.03,.021,.011,.293)
    pin(radius,0,-.106,.0135,.207,.26)
    pin(radius,0,-.156,.0208,.098,.066)
    pin(radius,0,-.208,.022,.009,.29)
  }else{
    for(const d of [-1,1]){
      const x=d*(width/2+.025)
      part(new BoxGeometry(.05,height+.14,.077),x,sill+height/2,depth,.157)
      part(new BoxGeometry(.014,height,.021),x-.029*d,sill+height/2,depth+.003,.019)
      for(let i=0;i<6;i++)pin(x,sill+.04+i*.28,depth+.045,.013,.013,.32)
      part(new BoxGeometry(width,.048,.077),0,sill+(d>0?height+.024:-.046),depth,.104)
    }
    part(new BoxGeometry(width,.022,.186),0,sill-.011,depth-.052,.012)
    part(new BoxGeometry(width,.005,.006),0,sill-.018,depth+.043,.283)
    pin(valveX,valveY,valveZ+.101,.037,.17,.093)
    // Leave the internal flange two millimetres clear of the pane. Its
    // previous front cap was exactly coplanar with the condensation.
    pin(valveX,valveY,depth-.028,.078,.052,.082)
    for(let i=0;i<5;i++){
      const a=i*PI*.4
      pin(valveX+.062*cos(a),valveY+.062*sin(a),depth-.0045,.009,.007,.27)
    }
  }
  const geometry=mergeGeometries(parts)
  for(const g of parts)g.dispose()
  return new Mesh(geometry,new MeshStandardMaterial({
    roughness:.39,metalness:.34,vertexColors:true,transparent:true
  }))
}

function windowpane(){
  return new Mesh(new PlaneGeometry(width,height),new ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{time:{value:0},mist:{value:0},alpha:{value:0},wipe:{value:0},trail:{value:0}},
    vertexShader:`
      varying vec2 at;
      void main(){
        at=position.xy+vec2(0.,2.44);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 at;
      uniform float time,mist,alpha,wipe,trail;
      float hash(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
        q+=dot(q,q.yzx+19.19);
        return fract((q.x+q.y)*q.z);
      }
      float vapor(vec2 p){
        vec2 i=floor(p),u=fract(p);
        u=u*u*(3.-2.*u);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),
                   mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);
      }
      void main(){
        vec2 p=at-vec2(-.156,2.532);
        float angle=mod(atan(p.y,p.x)+1.5707963,6.2831853);
        float dist=length(p);
        float arc=1.-smoothstep(wipe*6.28318,wipe*6.28318+.21,angle);
        float vein=sin(dist*356.+sin(angle*4.)*.83);
        float clean=smoothstep(.0,.08,wipe)*arc*(1.-smoothstep(.19,.233,dist+.006*vein));
        float y=clamp((2.38-at.y)/.64,0.,1.);
        float track=abs(abs(at.x-(.237-.069*y))-.055);
        float scratch=(1.-smoothstep(.008,.045,track))*
          smoothstep(0.,.11,trail)*(1.-smoothstep(trail,trail+.025,y))*
          (1.-smoothstep(.0,.048,at.y-2.38));
        float haze=vapor(at*4.-vec2(.07*time,.24*time));
        haze=.66*haze+.34*vapor(at*12.+haze-.45*time);
        vec2 st=at*vec2(51.,29.);
        st.y+=.043*time;
        float seed=hash(floor(st));
        vec2 a=fract(st)-vec2(.26+.48*seed,.19+.62*hash(floor(st)+17.));
        float bead=length(a*vec2(1.,1.6));
        float drop=(1.-smoothstep(.09*seed,.137*seed+.009,bead))*step(.59,seed);
        float rim=smoothstep(.56,.71,abs(at.x));
        float clear=1.-.84*(1.-smoothstep(.0,.155,at.x))*smoothstep(1.95,2.31,at.y)*smoothstep(.35,.8,mist);
        float film=clear*(.045+.058*haze+.18*rim+mist*(.08+.235*haze))*
          (1.-.91*clean)*(1.-.83*scratch);
        float water=clear*drop*(1.-clean)*(1.-scratch);
        float light=.34+.38*haze+.12*rim+.54*water*step(.0,a.y);
        gl_FragColor=vec4(vec3(light),alpha*(film+.36*water+.052*abs(vein)*clean));
      }
    `
  }))
}

// A second IK pass for two moving targets outside the generic witness rig.
// Rebuild parent-relative rotations on the existing bones. No pose history
// survives a cut, seek, replay or a pending decision.
export class AdaGlass extends Group{
  private readonly surround=hardware(false)
  readonly wheel=hardware(true)
  readonly glass=windowpane()
  private readonly lenses=new Mesh(mergeGeometries([-1,1].map(d=>
    new CircleGeometry(.038,32).translate(.055*d,0,.019)
  )),new MeshBasicMaterial({color:0xcacaca,transparent:true,opacity:.26,depthWrite:false}))
  private readonly goal=new Vector3()
  private readonly target=new Vector3()
  private readonly axis=new Vector3()
  private readonly a=new Vector3()
  private readonly b=new Vector3()
  private readonly orientation=new Quaternion()
  private readonly roll=new Quaternion()
  private readonly spring=new Quaternion()
  constructor(){
    super()
    this.name='Ada · vetro della caldaia'
    this.visible=false
    this.glass.position.set(0,sill+height/2,depth)
    this.glass.renderOrder=12
    this.wheel.position.set(valveX,valveY,valveZ)
    this.add(this.surround,this.wheel,this.glass,this.lenses)
  }
  private arm(actor:Player,d:number,curl:number,weight:number){
    if(weight<=0)return
    const n=d>0?'L':'R',i=d>0?1:0
    const upper=actor.joints['upper'+n],elbow=actor.joints['elbow'+n],wrist=actor.joints['wrist'+n]
    const end=this.goal.divide(actor.frame.scale).lerp(wrist.p,1-weight)
    const u=elbow.bone.position,l=wrist.bone.position
    const pole=this.a.subVectors(elbow.p,upper.p).normalize().lerp(this.b.set(d*.73,-.741,.02),weight)
    const solved=joint(upper.p.toArray(),end.toArray(),pole.toArray(),u.length(),l.length())
    const a=this.a.fromArray(solved.hinge).sub(upper.p).normalize()
    const b=this.b.fromArray(solved.end).sub(this.axis.fromArray(solved.hinge)).normalize()
    const ax=this.axis
    upper.q.setFromUnitVectors(ax.copy(u).normalize(),a)
    elbow.q.setFromUnitVectors(ax.copy(l).normalize(),b)
    wrist.q.slerp(this.orientation,weight)
    elbow.p.fromArray(solved.hinge)
    wrist.p.fromArray(solved.end)
    upper.bone.quaternion.copy(upper.parent!.q).invert().multiply(upper.q)
    elbow.bone.quaternion.copy(upper.q).invert().multiply(elbow.q)
    wrist.bone.quaternion.copy(elbow.q).invert().multiply(wrist.q)
    const morph=actor.body.morphTargetInfluences!
    morph[i]+=(curl-morph[i])*weight
    morph[i+2]=Math.min(1,Math.max(0,(1-a.dot(b))*.85))
  }

  draw(s:WorldState,actor:Player,p:Pose,deck:number,item:Mesh){
    const result=s.phase==='result',dead=result&&s.torn.includes(s.stage)
    const u=result?(s.shotAge??s.progress*3.5)-reactionTiming(s.stage,dead):-1
    const quiet=s.reduced?.32:1
    const idle=(1-ramp(u,-.34,-.03))*quiet
    const polish=sin(5.36*s.time)*idle
    const pressure=dead?ramp(u,-.07,.116):0
    const lower=dead?0:ramp(u,.12,.87)
    const slip=dead?Math.max(0,Math.min(1,(u-release)/(impact-release))):0
    const travel=slip*(.32+.68*slip)
    const tap=dead?quiet*span(u,impact,impact+.029,impact+.031,impact+.087):0
    const close=dead?0:ramp(u,.235,.568)
    const wipe=dead?0:ramp(u,.844,1.574)
    this.visible=true
    this.position.set(p.x,deck,p.z)
    this.quaternion.copy(actor.frame.quaternion)
    const uniforms=this.glass.material.uniforms
    uniforms.time.value=s.time*quiet
    uniforms.alpha.value=this.surround.material.opacity=this.wheel.material.opacity=p.opacity
    uniforms.mist.value=dead?span(u,-.13,.377,.5,1.35):.42-.26*close
    uniforms.wipe.value=wipe
    uniforms.trail.value=travel
    this.lenses.material.opacity=.29*p.opacity

    // The lenses meet the inner face of the glass, then slide along it.
    // The lower outer rim lands on the protruding rubber lip and rocks once.
    const roll=.064*polish+.075*pressure-.094*travel+.096*quiet*sin(PI*travel)-.36*lower
    const x=.237-.069*travel+.049*lower+.016*polish
    const y=2.38+.011*polish-.468*lower
    const z=depth-item.geometry.boundingBox!.max.z-.146*(1-pressure)-.096*lower
    const angle=this.roll.setFromAxisAngle(forward,roll)
    const stop=sill+.047+.055*Math.abs(sin(roll))
    const cy=y+(stop-y)*travel+.006*tap
    item.position.set(x,cy,z).applyQuaternion(this.quaternion).add(this.position)
    item.quaternion.copy(this.quaternion).multiply(angle)
    this.lenses.position.set(x,cy,z)
    this.lenses.quaternion.copy(angle)

    // Grip the right temple across the four fingers. When the muscles fail
    // the frame leaves the grasp and the palm recoils outwards.
    const open=dead?ramp(u,.065,.201):0
    const retreat=dead?ramp(u,.093,.342):0
    const settle=dead?ramp(u,.413,.973):0
    this.orientation.setFromAxisAngle(forward,PI+roll-.46*retreat)
    this.goal.copy(hingeGrip).applyQuaternion(this.orientation).multiply(actor.frame.scale).negate()
    this.goal.add(this.target.set(.098,0,-.094).applyQuaternion(angle))
    this.goal.add(this.target.set(x+.248*retreat,y+.093*retreat,z-.415*(dead?ramp(u,.077,.197):0)))
    this.arm(actor,1,.97-.92*open,1-settle)

    // The other hand leaves the lens, closes the spindle and reaches up to
    // wipe the pane. Its longest fingertip is also the centre of the trail.
    const theta=1.36-2.03*close
    this.wheel.rotation.z=theta
    const reach=dead?0:ramp(u,-.077,.235)
    const retract=dead?0:ramp(u,.614,.697)
    const raise=dead?0:ramp(u,.674,.841)
    const out=dead?0:ramp(u,1.567,1.945)
    const sweep=2*PI*wipe-PI/2
    const handoff=dead?ramp(u,-.03,.256):0
    this.spring.setFromAxisAngle(forward,PI+.28*close)
    this.orientation.copy(palm).slerp(this.spring,reach*(1-retract))
    this.goal.set(.071-.021+.021*polish,2.38-.23+.033*polish,z+.019-.162)
    this.target.copy(valveGrip).applyQuaternion(this.spring).multiply(actor.frame.scale).negate()
    this.target.add(this.axis.set(valveX+radius*cos(theta),valveY+radius*sin(theta),valveZ-.156))
    this.goal.lerp(this.target,reach)
    this.goal.z-=.079*sin(PI*reach)+.221*span(u,.556,.651,.752,.855)
    this.goal.lerp(this.target.set(wipeX+wipeRadius*cos(sweep)-.021,
      wipeY+wipeRadius*sin(sweep)-.23,depth-.1546),raise)
    this.goal.y+=.078*out
    this.goal.z-=.168*out
    this.arm(actor,-1,.91*reach*(1-retract),1-handoff)
  }
  dispose(){
    for(const mesh of [this.surround,this.wheel,this.glass,this.lenses]){
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
}
