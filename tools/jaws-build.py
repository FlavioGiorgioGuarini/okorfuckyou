"""OR 1.3.0 • La fame. Editable parametric sculpture in skull space (+Z labial).
Run python3 tools/jaws-build.py with numpy. No textures, plug-ins or downloads.
One weighted skin, two relative shapes. Units and pivots match volto-*.glb.
"""
import json
from pathlib import Path
import struct
from math import sin, cos, pi, sqrt, copysign, exp, atan2
import numpy as np

out = Path(__file__).resolve().parents[1]/'public/art/v5/jaws.glb'
P, UV, skin, micro, tear, swallow, faces, seams = [], [], [], [], [], [], [], []
zero = (0.,0.,0.)
def sat(x): return min(1.,max(0.,x))
def mix(a,b,x): return a+(b-a)*x
def bell(x): return exp(-x*x)
def shape(x,p): return copysign(abs(x)**p,x)
def add(pos,u,v,material,weight=0.,chip=zero,sw=zero):
    P.append(pos)
    UV.append((u,v))
    micro.append(material)
    n = min(int(weight),2)
    row = [0.]*4
    row[n:n+2] = [1-weight+n,weight-n]
    skin.append(row)
    tear.append(chip)
    swallow.append(sw)

def surface(rows,cols,fn,loop=False,caps=False):
    first=len(P)
    for i in range(rows+1):
        for j in range(cols+1):
            fn(i/rows,j/cols)
            if i*j:
                a=len(P)-cols-3
                faces.extend(((a,a+1,a+cols+1),(a+1,a+cols+2,a+cols+1)))
        if loop: seams.append((len(P)-cols-1,len(P)-1))
    assert len(P)==first+(1+rows)*(1+cols)
    if caps:
        last=first+rows*(cols+1)
        for i in range(1,cols-1):
            faces.extend(((first,first+i+1,first+i),(last,last+i,last+i+1)))

# Sample elliptical arc by distance so posterior teeth turn into the cheek.
# Asymmetry in both incisal plane and inclination. Overjet clears lower row.
def arch(a,d):
    x=(.431 if d==1 else .412)*sin(a)
    z=.136+(.442 if d==1 else .411)*cos(a)
    y=-.455+(.080 if d==1 else .064)*sin(a)**2+.0029*sin(17*a)+.0022*sin(39*a)
    return x,y,z

def offset(c,a,w,v,r):
    x,y,z=c
    return (x+w*cos(a)+r*sin(a),y+v,z-w*sin(a)+r*cos(a))

# profile = axial position, tangent width, axial depth. First loops fold
# around the biting edge. The next loops describe the dentine and neck.
profile=[(-.025,.01,.01),(-.019,.48,.36),(-.009,.75,.49),
 (.016,.912,.543),(.068,.98,.609),(.2,1,.762),(.47,.98,.94),
 (.70,.949,1),(.89,.845,.924),(1.04,.755,.882),
 (1.21,.724,.793),(1.36,.626,.714),(1.61,.39,.45),(1.83,.023,.028)]
angles={}
for d in [1,-1]:
    b=float(d<0)
    widths=[.098,.080,.083,.086,.084,.093,.092,.079] if d==1 else [.072,.074,.079,.087,.089,.092,.095,.086]
    radius=.438 if d==1 else .412
    for side in [-1,1]:
        a=side*.0025
        for k,w in enumerate(widths):
            a+=side*.5*w/radius
            angles[d,k,side]=a
            x,y,z=arch(a,d)
            q=sin(363.11*a+d*.94)
            cuspid=k==2
            molar=k>=3
            marked=k==0 and side==1 and d==1
            base=y+d*(.0028+.0016*q+(.003 if k==1 else 0)+(.004 if k>2 else 0))
            size=(.117 if d==1 else .087)+q*.005-.014*k/7
            center=(x,base,z+.003*q)
            phase=a+.047*sin(12.1*a+d)
            def crown(f,u):
                h,wx,wz=profile[round(f*(len(profile)-1))]
                a1=2*pi*u
                xx=shape(sin(a1),.756 if molar or cuspid else .568)
                zz=shape(cos(a1),.75)
                # shallow labial grooves, lingual fossa and marginal ridges
                ridge=bell((h-.45)/.46)
                w2=.5*w*wx*xx+.0042*q*(.72-h)+.0017*ridge*sin(4*xx+q)
                depth=(.047 if molar else .041 if cuspid else .033)
                r=depth*wz*zz+.0032*ridge*cos(6.4*xx+q)*abs(zz)-.010*h+.0048*sin(3*h+q)
                if zz<0:r+=.0075*ridge*bell(xx*1.7)
                # Evaluate the wear field at the *inset* cap coordinate. The
                # neck loops keep their full shape while the cap closes to
                # one rounded surface, without a vertical seam at each cusp.
                xx*=wx
                zz*=wz
                v=(.0037*xx*q+.00088*cos(7*xx+q)-.00076*sin(11*xx))*ridge
                edge=1-sat(h*1.89)
                if molar:
                    cusp=sin(2.94*xx)**2*sin(4.28*zz)**2
                    v+=edge*(.011-.0095*cusp-.003*wx*cos(4*a1+.31*q))
                    r*=1+.59*edge
                elif cuspid:
                    v+=edge*(.018*xx**2-.012*bell(xx/.63)+.005*zz)
                else:
                    v+=edge*(.0047*xx*xx+.0016*zz*zz+.0021*sin(3*xx+q)+.00092*cos(9*xx))
                fracture=zero
                if marked:
                    # An oblique scoop, deep at one shoulder and shallower inside.
                    dy=.037*edge*sat((xx+.286)*1.478)*(.923+.083*zz+.074*sin(8*xx))
                    fracture=(-.11*dy,dy,-.046*dy)
                add(offset(center,phase,w2,d*(v+h*size),r),u,f,
                    (0.,xx,h,2. if marked else q*.46),b,fracture)
            surface(len(profile)-1,28 if k<3 else 18,crown,True,True)
            if marked:
                def shard(f,u):
                    a1=2*pi*u
                    s=sin(f*pi)**.48
                    delta=.016*s*shape(sin(a1),.51)
                    pos=offset(center,phase,.021+delta,.015*(1-2*f)+.008*delta/.016,.0168*s*cos(a1))
                    add(pos,u,f,(6.,f,u,0.),0.)
                surface(7,12,shard,True)
            a+=side*.5*w/radius
    # Gingival roll with curved recesses over the teeth and papillae in between.
    sites=[(angles[d,k,side],w/radius,k) for k,w in enumerate(widths) for side in [-1,1]]
    def gums(v,u):
        a=(v-.5)*3.36
        aa,width,k=min(sites,key=lambda p:abs(p[0]-a))
        near=abs(a-aa)/width
        lobe=bell(near/.372)
        f=2*pi*u
        base=(.112 if d>0 else .084)-.011*k/7+.004*sin(17*a)
        v2=base+.052*(1-cos(f))+.027*lobe-.024
        r=(.044+.011*lobe)*shape(sin(f),.77)-.019+.013*cos(f)+.006*sin(4*f)
        add(offset(arch(a,d),a,0,d*v2,r),v,u,(1.,lobe,cos(f),d),b)
    surface(184,20,gums,True)
    # Vestibular fold tucks the outer gum into the lower lip and cheek.
    # The lingual insertion continues towards floor and hard palate.
    for sign in [-1,1]:
        def vault(v,u):
            a=(v-.5)*3.29
            c=arch(a,d)
            h=.122 if d==1 else .096
            r=.017*sign+(.077*sign-.016)*u
            y=h+.095*u+.007*cos(23*a+u*5)*sin(u*pi)
            if d<0 and sign>0:r-=.081*u*u
            if sign==-1:y-=.038*u
            add(offset(c,a,0,d*y,r),v,u,(2.,u,-1.,.61),b)
        surface(86,10,vault)

# Vault, buccal pads, anterior and posterior pillars, and the irregular
# pharyngeal recess. Roof corrugations radiate from a central palatine seam.
def throat(v,u):
    a=2*pi*u
    k=1-.58*sat((v-.41)/.36)-.406*sat((v-.77)/.23)
    z=.476-v*.84
    x=.436*k*shape(sin(a),.795)
    y=.174*k*shape(cos(a),.78)
    roof=sat(cos(a)*3)
    cheek=bell(cos(a)*2)
    fold=.016*sin(98*z+12*abs(x)+sin(18*x))*bell((z-.338)/.154)
    fold+=.014*bell(x*81)
    tonsil=bell((z-.057-.15*abs(x))/.078)
    ridge=(.058*tonsil+.009*sin(84*z+4*cos(a)+.72*sin(8*a)))*cheek
    wrinkle=k*(.005*sin(14*a+.56*cos(v*25))+.004*cos(9*a-v*21))
    y-=roof*fold
    y+=wrinkle*cos(a)+.009*sin(9*v)
    x+=(wrinkle-ridge)*sin(a)+.013*sin(9*v)
    y-=.441+.139*sat((v-.5)*2)
    wt=sat(.49-.84*cos(a))*(1-sat(v*1.67))
    add((x,y,z),u,v,(2.,cheek,roof,k),wt,sw=(-.22*x*tonsil,.032*cheek*tonsil,0))
surface(106,86,throat,True)

# Dorsal sulcus, lateral furrows and tip. Skin blends continuously across
# jaw, tongue base and tip. Retraction pulls the tip behind the incisors.
def tongue(v,u):
    a=2*pi*u
    k=(1-sat((v-.64)/.36)**2)**.52
    x=.268*k*shape(sin(a),.84)*(1+.036*sin(37*v)+.031*sin(13*v))
    y=.084*k*shape(cos(a),.73)-.533+.078*bell((v-.32)/.236)+.018*v
    z=-.121+v*.597
    top=sat(3*cos(a))
    y+=top*k*(.004*sin(64*x-3*v)*sin(54*v)-.020*bell((x+.005*sin(12*v))/.022)-.019*v)
    y-=.054*bell((v-.236)/.243)
    wt=1.19+sat(v*2)+.81*sat((v-.611)/.235)
    add((x,y,z),u,v,(3.,top,v,k),wt,sw=(-.089*x,-.036*v*v,-.088*v*v))
surface(58,54,tongue,True)

def uvula(v,u):
    a=u*2*pi
    r=.029*(1+.69*bell(v/.29)-.28*sin(v*5.2))*(1-v**8)**.5
    add((.011+r*sin(a)-.013*v,-.197-.235*v,.103+.93*r*cos(a)-.042*v+.015*sin(v*5.4)),
        u,v,(4.,r,v,0.),0,sw=(.021*v,.044*v,-.039*v))
surface(23,18,uvula,True)
# Curved paired faucial arches.
for d in [1,-1]:
    for row in [0,1]:
        def pillar(v,u):
            a=u*2*pi
            r=.042+.023*sin(v*pi)**2
            x=.028+.252*(1-(1-v)**3)
            y=-.246-.332*v
            z=.061-.072*row+.048*sin(v*3)
            add((d*(x+r*sin(a)),y+.012*sin(a)*cos(v*pi),z+r*cos(a)),u,v,
                (4.,r,v,1.),.216*v,sw=(-.059*d*sin(v*pi),.029*v,-.018*v))
        surface(27,14,pillar,True)

# A few strands remain bonded to both arcade surfaces, thinner ones neck and
# part during the opening stroke. Their end loops are embedded in enamel.
for i,a in enumerate([-.91,-.61,-.357,-.34,.234,.537,.682,.92]):
    def thread(v,u):
        top=offset(arch(a,1),a,0,.056,.024)
        base=offset(arch(a,-1),a,0,-.041,.018)
        x,y,z=[mix(p,q,v) for p,q in zip(top,base)]
        w=sin(pi*v)
        r=(.00046+.00027*cos(i*2.7))*(1+9*(1-w)**5)
        x+=r*sin(u*pi*2)+w*.009*cos(a*13)
        z+=r*cos(u*pi*2)+w*.013
        add((x,y,z),u,v,(5.,w,v,float(i)),v)
    surface(26,6,thread,True)

def normals(x):
    tri=x[indices]
    n=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    rows=np.zeros_like(x)
    for k in range(3): np.add.at(rows,indices[:,k],n)
    for i,j in seams: rows[i]=rows[j]=rows[i]+rows[j]
    length=np.linalg.norm(rows,axis=1)
    rows[length<1e-12]=(0,0,1)
    return rows/np.linalg.norm(rows,axis=1)[:,None]

# glTF node graph and accessors are kept minimal so the scene is also
# editable in Blender. Custom attributes store enamel and mucosal coordinates.
data=bytearray()
views=[]
accessors=[]
def store(a):
    raw=a.tobytes()
    views.append(dict(buffer=0,byteOffset=len(data),byteLength=len(raw)))
    data.extend(raw)
    while len(data)%4:data.append(0)
    return len(views)-1
def put(a,dtype='f',limit=False,shape_key=False):
    a=np.asarray(a,dtype=dtype)
    assert np.isfinite(a).all()
    if a.ndim==1: a=a.reshape(-1,1)
    desc=dict(count=len(a),componentType={'f':5126,'H':5123,'B':5121}[dtype],
              type={1:'SCALAR',2:'VEC2',3:'VEC3',4:'VEC4',16:'MAT4'}[a.shape[1]])
    if shape_key:
        rows=np.where(np.any(a!=0,axis=1))[0].astype('H')
        desc.update(sparse=dict(count=len(rows),indices=dict(bufferView=store(rows),componentType=5123),
                                values=dict(bufferView=store(a[rows]))))
    else:
        desc.update(bufferView=store(a))
    if limit:desc.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
    accessors.append(desc)
    return len(accessors)-1

assert len(P)<65536
indices=np.array(faces)
positions=np.array(P)
normal=normals(positions)
assert np.allclose(np.sum(skin,axis=1),1)
attr=dict(POSITION=put(P,limit=True),NORMAL=put(normal),TEXCOORD_0=put(UV),
          JOINTS_0=put((np.array(skin)>0)*np.arange(4),'B'),WEIGHTS_0=put(skin),_SURFACE=put(micro))
targets=[dict(POSITION=put(delta,limit=True,shape_key=True),
              NORMAL=put(normals(positions+delta)-normal,shape_key=True)) for delta in [tear,swallow]]
primitive=dict(attributes=attr,indices=put(indices.ravel(),'H'),targets=targets)
mesh=dict(name='Fauci',weights=[0.,0.],primitives=[primitive],extras=dict(targetNames=['Fracture','Swallow']))
bind=[zero,(0,-.093,-.055),(0,-.505,.224),(0,-.503,.376)]
bones=[]
ibm=[]
for i,name in enumerate(['Cranium','Jaw','TongueBase','TongueTip']):
    origin=np.array(bind[i])
    bone=dict(name=name,translation=(origin-bind[max(0,i-1)]).tolist())
    if i<3:bone.update(children=[i+1])
    bones.append(bone)
    matrix=np.eye(4)
    matrix[3,:3]=-origin
    ibm.append(matrix.ravel())
skeleton=dict(joints=[0,1,2,3],skeleton=0,inverseBindMatrices=put(ibm))
document=dict(asset=dict(version='2.0',generator='OK OR FUCK YOU / La fame'),scene=0,
 scenes=[dict(nodes=[0,4])],nodes=bones+[dict(name='Fauci',mesh=0,skin=0)],
 meshes=[mesh],skins=[skeleton],accessors=accessors,bufferViews=views,buffers=[dict(byteLength=len(data))])
desc=json.dumps(document,separators=(',',':')).encode()
desc+=b' '*(-len(desc)%4)
out.parent.mkdir(parents=True,exist_ok=True)
with out.open('wb') as f:
    f.write(struct.pack('<4sIII4s',b'glTF',2,28+len(desc)+len(data),len(desc),b'JSON'))
    f.write(desc)
    f.write(struct.pack('<I4s',len(data),b'BIN\0'))
    f.write(data)
print(len(P),'vertices',len(faces),'triangles',out.stat().st_size,'bytes',out.name)
