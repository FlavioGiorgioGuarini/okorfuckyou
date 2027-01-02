import type {BufferGeometry,SkinnedMesh,Vector3} from 'three'

const {PI,sin,cos}=Math
const done=new WeakSet<BufferGeometry>()
const hands=new WeakMap<BufferGeometry,number[][]>()
// Separate the wrist from the twist of the sleeve. The palm is carried by
// the hand, the turned-in hem by the forearm. Both enclose the same pivot.
const wrist=[
  [-.046,.023,.043,-.004],[-.024,.024,.036,-.001],[-.004,.025,.032,0],
  [.012,.024,.029,0],[.025,.014,.018,0]
]
const hem=[
  [.878,0,0,13],[.869,.038,.036,45],[.856,.040,.038,89],
  [.851,.035,.034,93],[.854,.028,.028,48],[.864,.017,.018,21],[.87,0,0,12]
]
const lengths=[.064,.079,.086,.079]
const radii=[.0087,.0098,.0103,.01,.013]
const span=[0,.114,.23,.342,.478,.596,.711,.825,.936,1]
const profile=[.78,.923,1,.964,.913,.887,.922,.841,.724,.314]
const loose=.51

// Distances from the carpus towards the camera and along the flap.
// Pinch with a convex thenar pad. Unload the basal joint first, then
// extend the last phalanx rather than translating a rigid bent digit.
function padFrames(path:number[][]){
  return path.map(([x,y],j,points)=>{
    const a=points[Math.max(0,j-1)],b=points[Math.min(9,j+1)]
    const dx=b[0]-a[0],dy=b[1]-a[1],h=Math.hypot(dx,dy)
    return [x,y,dy/h,-dx/h]
  })
}
export const letterThumb=padFrames([
  [.007,.026],[.016,.028],[.025,.031],[.034,.035],[.042,.042],
  [.0475,.055],[.048,.066],[.047,.077],[.045,.086],[.043,.091]
])
export const openThumb=padFrames([
  [.007,.026],[.015,.028],[.024,.031],[.032,.035],[.041,.041],
  [.049,.048],[.057,.055],[.064,.062],[.069,.068],[.073,.072]
])
// Right thenar and index paths in wrist space. Keep the web below the
// lower paper edge, with the index supporting the wax from the reverse.
export const sealThumb=padFrames([
  [.007,.026],[.018,.027],[.032,.026],[.045,.03],[.054,.043],
  [.0565,.057],[.055,.071],[.053,.09],[.04868,.106],[.045,.112]
])
export const sealIndex=padFrames([
  [.004,.073],[.013,.09],[.019,.10],[.02596,.11],[.024,.12],
  [.021,.129],[.019,.137],[.016,.145],[.012,.151],[.01,.155]
])
const thumbTable=(frames:number[][])=>'vec4[10]('+frames.map(v=>
  'vec4('+v.map(n=>n.toFixed(7)).join(',')+')').join(',')+')'

// The open and clenched cross-sections differ by almost half a turn.
// Interpolate the arc of the centreline and parallel-transport the section
// rather than shrinking the pad by blending opposite sides of its ellipse.
// Fade to the exact authored shape before the fingers seat on the rod.
// The paper runs along the index finger and the folded edge passes the
// thumb's basal joint before its pad turns in. 1 = pinched, 2 = unsealed.
// The palm, wrist and all existing handle poses keep their original rig.
export const fingerVolume=`
      if(finger.x<4.5){
        float handed=sign(position.x);
        float arc=mix(${loose},3.1,advance);
        float len=mix(vec4(${lengths.join(',')})[int(finger.x)-1],.0775,advance);
        float phase=arc*uv.y;
        vec2 basis=vec2(cos(phase),-handed*sin(phase));
        vec2 origin=vec2(handed*(.225-.002*advance),.766);
        vec2 center=origin+vec2(handed*(cos(phase)-1.),-sin(phase))*(len/arc);
        center.y+=.009*(1.-smoothstep(.0,.143,uv.y));
        float oldPhase=${loose}*uv.y;
        float oldLength=vec4(${lengths.join(',')})[int(finger.x)-1];
        float baseline=handed*(.225+oldLength*(cos(oldPhase)-1.)/${loose});
        float radiusOffset=(position.x-baseline)/cos(oldPhase);
        transformed.xy=mix(center+basis*radiusOffset,transformed.xy,smoothstep(.71,1.,advance));
        vec2 bend=vec2(cos(phase-oldPhase),-handed*sin(phase-oldPhase));
        vec3 revised=normal;
        revised.xy=mat2(bend.x,bend.y,-bend.y,bend.x)*normal.xy;
        transformedNormal=normalMatrix*mat3(boneMatX)*revised;
      }
      // 1..3 releases the edge. 4..6 keeps the edge pinched and brings
      // the opposite hand to the seal, first shaping, then compressing.
      if(letterGrip>=4.&&position.x<0.){
        float approach=min(1.,letterGrip-4.);
        float loose=clamp(6.-letterGrip,0.,1.);
        float t=uv.y;
        int ring=int(finger.y*9.+.5);
        float theta=.51*t;
        float len=vec4(${lengths.join(',')})[min(3,int(finger.x)-1)];
        float r=(position.x+.225+len*(cos(theta)-1.)/.51)/cos(theta);
        vec3 contact=position;
        vec2 basis=vec2(1.,0.);
        if(finger.x>3.5){
          bool thumb=finger.x>4.5;
          vec4 arc=thumb?${thumbTable(sealThumb)}[ring]:${thumbTable(sealIndex)}[ring];
          if(thumb){
            theta=.78;
            r=(position.x+.225-.044*t)/cos(theta);
            contact.z+=.011*smoothstep(.0,.55,t)-.021*sin(t*2.35)-.010+.010*pow(1.-t,4.);
          }
          float clear=thumb?.007*smoothstep(.04,.57,t):-.006*smoothstep(.0,.24,t);
          basis=vec2(arc.z,-arc.w);
          contact.xy=vec2(-.232,.848)+vec2(arc.x+clear*loose,-arc.y)+basis*r;
        }else contact.x=-.225+.006*t+r;
        vec2 old=vec2(cos(theta),sin(theta));
        vec3 n=vec3(basis*dot(old,normal.xy)+vec2(-basis.y,basis.x)*dot(vec2(-old.y,old.x),normal.xy),normal.z);
        transformed=mix(transformed,contact,approach);
        transformedNormal=mix(transformedNormal,normalMatrix*mat3(boneMatX)*n,approach);
      }
      if(letterGrip>.5&&position.x>0.){
        float phaseGrip=letterGrip>=4.?1.:letterGrip;
        float lose=min(1.,phaseGrip-1.);
        vec3 relaxed=transformed;
        vec3 restingNormal=transformedNormal;
        float t=uv.y;
        if(finger.x>4.5){
          float r=(position.x-.225+.044*t)/cos(.78);
          int ring=int(finger.y*9.+.5);
          float unfurl=smoothstep(.04*t,.90+.1*t,lose);
          vec4 arc=mix(${thumbTable(letterThumb)}[ring],${thumbTable(openThumb)}[ring],unfurl);
          vec2 crossSection=normalize(arc.zw);
          transformed.xy=vec2(.232,.848)-arc.xy+crossSection*r;
          transformed.z=position.z-.021*sin(t*2.35)+.011*sin(t*2.67)+(.015*unfurl-.008)*t*t;
          transformedNormal=normalMatrix*mat3(boneMatX)*vec3(crossSection*normal.x/cos(.78),normal.z);
        }else{
          float len=vec4(${lengths.join(',')})[int(finger.x)-1];
          float oldArc=${loose}*t;
          float r=(position.x-.225-len*(cos(oldArc)-1.)/${loose})/cos(oldArc);
          float pad=smoothstep(.08,.72,t);
          float reach=smoothstep(2.,4.,finger.x);
          float fan=smoothstep(.01+.13*reach,.78+.22*reach,lose);
          transformed.x=.225-(.009+.0046*reach-.012*fan)*pad+r-.010*t*t*t*fan;
          transformed.y=position.y+.005*fan*reach*t;
          transformed.z=position.z+.006*(finger.x-2.5)*fan*t*t;
          transformedNormal=normalMatrix*mat3(boneMatX)*vec3(normal.x/cos(oldArc),0.,normal.z);
        }
        float limp=max(0.,phaseGrip-2.);
        transformed=mix(transformed,relaxed,limp);
        transformedNormal=mix(transformedNormal,restingNormal,limp);
      }
`

/** Call after knuckles(), once for the common body. Keep every authored
 * vertex, UV seam, grip endpoint and index prefix, independent of head LOD. */
export function fitWrists(mesh:SkinnedMesh){
  const g=mesh.geometry
  if(mesh.name!=='Ward'||done.has(g))return
  const {position:p,skinIndex,skinWeight,normal,uv,finger,_cloth}=g.attributes
  const faces=Array.from(g.index!.array)
  const pair:number[][]=[]
  hands.set(g,pair)
  const cap=(ring:number[])=>{
    // First and last columns are the two coincident UV seam vertices.
    for(let i=1;i<ring.length-2;i++)faces.push(ring[0],ring[i],ring[i+1])
  }
  for(const d of [-1,1]){
    const suffix=d<0?'R':'L'
    const hand=mesh.skeleton.bones.findIndex(b=>b.name==='wrist'+suffix)
    const elbow=mesh.skeleton.bones.findIndex(b=>b.name==='elbow'+suffix)
    const palm:number[]=[],cuff:number[]=[],digits:number[]=[]
    for(let k=0;k<p.count;k++){
      const bone=skinIndex.getX(k)
      if(bone===hand)(finger.getX(k)>.5?digits:palm).push(k)
      if(bone===elbow&&_cloth.getX(k)===8)cuff.push(k)
    }
    if(palm.length!==9*15||digits.length!==500||cuff.length!==3*24+7*17)
      throw Error('Sezioni del polso incompatibili con il costume')
    pair.push(digits.concat(palm))
    const morph=g.morphAttributes.position![d<0?0:1]
    // Sink each root below the web. Keep a little more flesh under the
    // index and the thenar pad. The metacarpals taper towards the little
    // finger, avoiding a straight wall across all four proximal joints.
    for(let j=0;j<4;j++)for(let i=0;i<15;i++){
      const k=palm[j*15+i],a=(i%14)*PI/7
      const h=cos(a),u=sin(a)
      const y=[-.101,-.096,-.087,-.07][j]+(.004*h*h-.002*h)*(1-j/3)
      const x=[.006,.013,.018,.02][j]*u-d*(.004+.002*Math.abs(h))
      const z=[.026,.038,.043,.045][j]*h
      const px=d*.232+x,py=.848+y,pz=.015+z
      morph.setXYZ(k,morph.getX(k)+p.getX(k)-px,morph.getY(k)+p.getY(k)-py,morph.getZ(k)+p.getZ(k)-pz)
      p.setXYZ(k,px,py,pz)
      const slope=[-1.6,-.65,-.27,-.071][j],nz=[.52,.46,.39,.45][j]*h
      const mag=Math.hypot(u,slope,nz)
      normal.setXYZ(k,u/mag,slope/mag,nz/mag)
      _cloth.setY(k,Math.round(123-(3-j)*(5+6*Math.cos(8*a))))
    }
    for(let j=0;j<wrist.length;j++){
      const [y,rx,rz,dx]=wrist[j]
      for(let i=0;i<15;i++){
        const k=palm[(j+4)*15+i],a=(i%14)*PI/7
        p.setXYZ(k,d*(.232+dx)+rx*sin(a),.848+y,.015+rz*cos(a))
        skinWeight.setXYZW(k,1,0,0,0)
        const slope=j===4?.94:j===3?.34:j===2?.1:-.13
        const norm=Math.hypot(sin(a),slope,.81*cos(a))
        normal.setXYZ(k,sin(a)/norm,slope/norm,.81*cos(a)/norm)
      }
    }
    cap(palm.slice(-15))
    cap(palm.slice(0,15).reverse())
    // Reuse the cuff backing as a deep roll. The centre is recessed behind
    // the carpus even when the sleeve faces the camera head on.
    for(let j=0;j<hem.length;j++){
      const [y,rx,rz,tone]=hem[j]
      const prev=hem[Math.max(0,j-1)],next=hem[Math.min(j+1,hem.length-1)]
      const radial=prev[0]-next[0],slope=next[1]-prev[1]
      const mag=Math.hypot(radial,slope)
      for(let i=0;i<17;i++){
        const k=cuff[72+j*17+i],a=(i%16)*PI/8
        const roll=j>0&&j<6?.0014*sin(a*3+d):0
        p.setXYZ(k,d*.232-rx*cos(a),y+roll,.014+rz*sin(a))
        normal.setXYZ(k,-radial*cos(a)/mag,slope/mag,radial*sin(a)/mag)
        _cloth.setY(k,tone)
      }
    }
    for(const [index,k] of digits.entries()){
      const f=Math.floor(index/100),j=Math.floor(index%100/10)
      const t=span[j],a=(index%10%9)*2*PI/9,r=radii[f]*profile[j]
      const thumb=f===4
      const proximal=Math.max(0,1-t/.143)
      const web=proximal*proximal*(3-2*proximal)
      const phase=thumb?.78:loose*t
      const x=thumb?-.007-.044*t:-.007+.004*web+lengths[f]*(cos(phase)-1)/loose
      const y=thumb?-.036-.044*t:-.082+.009*web-lengths[f]*sin(phase)/loose
      const z=thumb?.033+.021*sin(t*2.35)-.010*(1-t)**4:.0206*(f-1.5)*(1+.11*t-.14*web)
      const px=d*(.232+x)+r*sin(a)*cos(phase)
      const py=.848+y-d*r*sin(a)*sin(phase)
      const pz=.015+z+r*cos(a)
      // Preserve the five calibrated contacts on each full-strength morph.
      morph.setXYZ(k,morph.getX(k)+p.getX(k)-px,morph.getY(k)+p.getY(k)-py,morph.getZ(k)+p.getZ(k)-pz)
      p.setXYZ(k,px,py,pz)
      uv.setXY(k,d>0?uv.getX(k):1-uv.getX(k),t)
      _cloth.setY(k,Math.round([91,107,125,116,122,127,116,123,128,121][j]-8*Math.abs(cos(a))))
      const pad=j===9?1.88:j===8?.54:j===7?.13:0
      const m=Math.hypot(1,pad)
      normal.setXYZ(k,(sin(a)*cos(phase)-d*pad*sin(phase))/m,
        (-d*sin(a)*sin(phase)-pad*cos(phase))/m,cos(a)/m)
    }
    for(let f=0;f<5;f++){
      cap(digits.slice(f*100+90,f*100+100))
      cap(digits.slice(f*100,f*100+10).reverse())
    }
    morph.needsUpdate=true
  }
  g.setIndex(faces)
  for(const attr of [p,skinWeight,normal,uv,_cloth])attr.needsUpdate=true
  done.add(g)
}

/** Distance to the paper's tangent plane along its local normal. Evaluate
 * the same opposing thumb and four curved arcs as the skin shader. Only
 * the active prop holding a rigid face needs this, once per frame. */
export function gripDepth(mesh:SkinnedMesh,d:number,axis:Vector3){
  const g=mesh.geometry,which=d<0?0:1
  const indices=hands.get(g)![which],m=g.morphAttributes.position![which]
  const p=g.attributes.position
  const f=mesh.morphTargetInfluences![which]
  let depth=-Infinity
  let advance=f,cx=0,cy=0,base=0,dx=0,dy=0,blend=0
  for(let i=0;i<indices.length;i++){
    const k=indices[i]
    if(i===500)advance=f
    if(i<500&&i%10===0){
      const digit=Math.floor(i/100),j=(i%100)/10,t=span[j]
      const offset=digit===4?-.14:.09-.027*(digit+1)
      advance=Math.min(1,Math.max(0,f+4*f*(1-f)*(.023-offset-.056*j/9)))
      if(digit<4){
        const len=lengths[digit]+(.0775-lengths[digit])*advance
        const arc=loose+(3.1-loose)*advance
        const web=Math.max(0,1-t/.143)
        cx=d*(.225-.002*advance+(cos(arc*t)-1)*len/arc)
        cy=.766-sin(arc*t)*len/arc+.009*web*web*(3-2*web)
        base=d*(.225+lengths[digit]*(cos(loose*t)-1)/loose)
        dx=cos(arc*t)/cos(loose*t)
        dy=-d*sin(arc*t)/cos(loose*t)
        const a=Math.max(0,(advance-.71)/.29)
        blend=a*a*(3-2*a)
      }
    }
    let x=p.getX(k)+m.getX(k)*advance,y=p.getY(k)+m.getY(k)*advance
    if(i<400){
      const offset=p.getX(k)-base
      x=blend*x+(1-blend)*(cx+dx*offset)
      y=blend*y+(1-blend)*(cy+dy*offset)
    }
    const z=p.getZ(k)+m.getZ(k)*advance
    depth=Math.max(depth,(x-d*.232)*axis.x+(y-.848)*axis.y+(z-.015)*axis.z)
  }
  return depth
}
