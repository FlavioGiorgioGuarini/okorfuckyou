"""Generate an original skinned, morphable surgical head with Blender in background.

Coordinates in the sculpt are right-handed, Y up. The glTF writer converts Blender Z up.
All three levels have the same skeleton, actions, attachment curves and coordinate space.
"""
from pathlib import Path
from math import sin, cos, pi, sqrt, exp, asin, atan2
import struct
import json
import bpy

OUTPUT = Path(__file__).resolve().parents[1] / 'public' / 'art' / 'v3'
OUTPUT.mkdir(exist_ok=True, parents=True)
EYE = (.338,.203,.468)
RADIUS = .215
PAIRS = [
    'AU01_InnerBrow','AU02_OuterBrow','AU04_BrowLower','AU05_LidRaise',
    'AU06_CheekLift','AU07_Squint','AU09_NoseWrinkle','AU10_UpperLip',
    'AU11_Nasolabial','AU12_Smile','AU13_SharpPull','AU14_Dimple',
    'AU15_Frown','AU16_LowerLip','AU18_Pucker','AU20_Stretch',
    'AU22_Funnel','AU23_Tighten','AU24_Press','AU28_Suck',
    'AU38_Flare','AU39_Compress','AU43_Blink',
    'CorrectLid','CorrectJaw','ScarPull','SplitTemple'
]
SOLO = ['AU17_Chin','AU25_Part','AU26_Drop','AU27_Gape','Masseter','Rictus']
KEYS = [action+'_'+side for action in PAIRS for side in ['L','R']]+SOLO
assert len(KEYS)==60

def bl(p):
    x,y,z=p
    return (x,-z,y)
def clamp(x):
    return min(1.,max(0.,x))
def mix(a,b,t):
    return a+(b-a)*t
def bell(x):
    return 0 if abs(x)>2.86 else exp(-x*x)
def feature(x,y,cx,cy,dx,dy):
    return bell((abs(x)-cx)/dx)*bell((y-cy)/dy)

# The jaws hinge behind the zygomatic arch. The eyeballs pivot at the scleral centre.
def skeleton():
    data=bpy.data.armatures.new('Rig')
    rig=bpy.data.objects.new('Faccia',data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active=rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    def joint(name,xyz,parent=None):
        bone=data.edit_bones.new(name)
        bone.head=bl(xyz)
        bone.tail=bl((xyz[0],xyz[1]+.078,xyz[2]))
        if parent:
            bone.parent=data.edit_bones[parent]
        bone.use_connect=False
        bone.roll=0
    joint('Cranium',(0,0,0))
    joint('Jaw',(0,-.093,-.055),'Cranium')
    for s,tag in [(-1,'L'),(1,'R')]:
        pt=(EYE[0]*s,EYE[1],EYE[2])
        joint('Eye_'+tag,pt,'Cranium')
        joint('Pupil_'+tag,pt,'Eye_'+tag)
    joint('TongueBase',(0,-.505,.224),'Jaw')
    joint('TongueTip',(0,-.503,.376),'TongueBase')
    bpy.ops.object.mode_set(mode='OBJECT')
    rig.select_set(False)
    return rig

class Model:
    def __init__(self,name):
        self.name=name
        self.p=[]
        self.faces=[]
        self.weights=[]
    def vertex(self,xyz,bone='Cranium',weight=1):
        self.p.append(xyz)
        self.weights.append((bone,weight))
        return len(self.p)-1
    def connect(self,a,b,reverse=False,closed=True):
        assert len(a)==len(b)
        for i in range(len(a)-(not closed)):
            j=(i+1)%len(a)
            face=list(dict.fromkeys([a[i],a[j],b[j],b[i]]))
            if len(face)>2:self.faces.append(face[::-1] if reverse else face)
    def create(self,rig,smooth=True):
        mesh=bpy.data.meshes.new(self.name)
        mesh.from_pydata([bl(p) for p in self.p],[],self.faces)
        mesh.update()
        for f in mesh.polygons:f.use_smooth=smooth
        obj=bpy.data.objects.new(self.name,mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.parent=rig
        modifier=obj.modifiers.new('Anatomia','ARMATURE')
        modifier.object=rig
        groups={b.name:obj.vertex_groups.new(name=b.name) for b in rig.data.bones}
        for i,(bone,w) in enumerate(self.weights):
            if w>0:groups[bone].add([i],w,'REPLACE')
            if w<1:groups['Cranium'].add([i],1-w,'REPLACE')
        return obj

# A continuous tessellation traverses brow, lid roll, lower orbit, nostrils, lips and chin.
# Rows coincide outside their openings. The inner lip continues into a recessed pharynx.
def head(rig,M,A,B,K,back,lod):
    shell=Model('Maschera')
    tags=[]
    sites={}
    def q(i):
        if i<=A:return .154*i/A
        if i<=B:return mix(.154,.586,(i-A)/(B-A))
        if i<=K:return mix(.586,.662,(i-B)/(K-B))
        return sin(mix(asin(.662),pi/2,(i-K)/(M-K)))
    def coords(y,u):
        h=(y-.07)/1.13
        r=sqrt(max(.003,1-h*h))
        # A pinched temple, exposed zygoma, then the angular hinge of the jaw.
        skull=1-.086*bell((y-.4)/.27)+.029*bell((y+.015)/.092)
        skull+=.061*bell((y+.619)/.135)-.054*bell((y+.267)/.135)
        x=.883*r*(1+.097*h)*u*(1+(skull-1)*abs(u)**3)
        return x,.711*r*sqrt(max(0,1-u*u))
    def sculpt(x,y):
        a=abs(x)
        dx=a-EYE[0]
        dy=y-EYE[1]
        orbital=sqrt((dx/.258)**2+(dy/.184)**2)
        return (
            -.205*bell(orbital/.99)+.039*bell((orbital-1.13)/.247)
            +.177*feature(x,y,.327,.377+.164*(a-.27)+.018*sin(9*x),.314,.118)
            +.083*feature(x,y,.079,.406,.047,.151)
            +.019*feature(x,y,0,.604-.18*a,.41,.026)
            +.015*feature(x,y,0,.713-.12*a,.453,.024)
            +.173*feature(x,y,.551,-.024+.16*(a-.52),.199,.101)
            -.117*feature(x,y,.651,-.194,.121,.163)
            +.203*feature(x,y,0,.104,.082,.258)
            +.248*feature(x,y,0,-.115,.1,.092)
            +.142*feature(x,y,.143,-.139,.063,.071)
            -.161*feature(x,y,.104,-.172,.051,.041)
            +.039*feature(x,y,.057,-.271,.029,.074)
            -.029*feature(x,y,0,-.27,.042,.083)
            +.063*feature(x,y,0,-.45,.533,.183)
            +.038*feature(x,y,0,-.407+.373*a*a,.49,.038)
            +.054*feature(x,y,0,-.485+.373*a*a,.49,.048)
            -.047*feature(x,y,.358,-.183-(a-.205)*.75,.119,.034)
            +.029*feature(x,y,0,-.608,.385,.077)
            +.09*feature(x,y,0,-.816,.323,.146)
            -.039*feature(x,y,0,-.839,.036,.114)
        )
    def row_positions(i):
        u=q(i)
        arc=sqrt(max(0,1-(u/.662)**2))
        mouth=-.448+.032*min(1,(u/.662)**2)+.004*sin(26*u)
        cusp=.009*bell((u-.086)/.061)-.004*bell(u/.04)
        lid=sqrt(max(0,1-((u-.37)/.216)**2))
        if i<=A or i>=B:lid=0
        eye=.195+.113*(u-.37)
        lower=eye-.092*lid
        upper=eye+.087*lid
        rows=[
            (-1.056,'chin'),(-1.026,''),(-.982,''),(-.925,''),
            (-.867,''),(-.812,''),(-.746,''),(-.68,''),
            (mouth-.183,''),(mouth-.13,''),(mouth-.095,'AnchorBottom'),
            (mouth-.069,''),(mouth-.042,'LipBottom'),(mouth-.022,''),
            (mouth-.012*arc,'Lower'),(mouth+(.011+cusp)*arc,'Upper'),
            (mouth+.024+cusp,''),(mouth+.046+cusp,'LipTop'),
            (mouth+.071,'AnchorTop'),(mouth+.098,''),
            (mix(mouth+.098,-.203,.55),''),(-.203,''),(-.177,'Nostril'),
            (-.153,''),(-.119,''),(-.082,''),(-.038,''),(.013,''),
            (mix(.013,lower,.41),''),(mix(.013,lower,.67),''),
            (lower-.018,''),(lower,'EyeLow'),(upper,'EyeHigh'),
            (upper+.021,''),(upper+.044,''),(upper+.074,''),
            (mix(upper+.074,.449,.5),'Brow'),(.449,''),(.494,''),(.546,''),
            (.601,''),(.658,''),(.714,''),(.772,''),(.83,''),(.888,''),
            (.948,''),(1.009,''),(1.068,''),(1.119,''),(1.158,''),(1.184,''),(1.198,'')]
        if lod>=1:
            skip={1,4,7,9,13,16,20,23,26,29,34,38,41,43,45,47,50}
            if lod==2:skip.update([3,5,11,19,25,28,35,39,42,46,49,51])
            rows=[row for j,row in enumerate(rows) if j not in skip]
        return rows
    rows=[row_positions(abs(i)) for i in range(-M,M+1)]
    grid=[]
    for j in range(len(rows[0])):
        row=[]
        label=rows[0][j][1]
        sites[label]=row
        for n in range(2*M+1):
            i=n-M
            u=q(abs(i))*(1 if i>=0 else -1)
            y=rows[n][j][0]
            x,z=coords(y,u)
            z+=sculpt(x,y)*clamp((1-abs(u))*10)
            dx,dy=abs(x)-EYE[0],y-EYE[1]
            sphere=RADIUS**2-dx**2-dy**2
            if sphere>-.012:z=max(z,EYE[2]+sqrt(max(0,sphere))+.025+.056*bell((abs(x)-.486)/.089)+.016*feature(x,y,.397,.098,.119,.078))
            # Duplicate rows are welded at the junctions.
            if label in ('Upper','EyeHigh') and abs(y-rows[n][j-1][0])<1e-6:
                row.append(grid[-1][n])
                continue
            jaw=clamp((-y-.338)/.34)*clamp(1.09-abs(x)*.89)
            if j<=next(k for k,r in enumerate(rows[n]) if r[1]=='Lower'):
                jaw=max(jaw,.60*clamp(1.1-abs(u)*1.48))
            else:jaw=0
            idx=shell.vertex((x,y,z),'Jaw',jaw)
            tags.append((label,1.0,1.0,0.0,abs(i)>K))
            row.append(idx)
        front=row[:]
        for k in range(1,back):
            u=cos(k*pi/back)
            y=rows[0][j][0]
            x,z=coords(y,u)
            if label in ('Upper','EyeHigh'):
                row.append(grid[-1][2*M+k])
                continue
            idx=shell.vertex((x,y,-z*1.07),'Jaw',.06*clamp(-y-.36))
            tags.append(('Back',0.,0.,0.,True))
            row.append(idx)
        if grid and label not in ('Upper','EyeHigh'):
            shell.connect(grid[-1],row)
        grid.append(row)
    shell.faces.extend([grid[0][::-1],grid[-1]])
    ring=sites['Upper'][M-K:M+K+1]+sites['Lower'][M-K+1:M+K][::-1]
    wall=ring
    for radius,zdrop,motion in [(.989,.057,1),(.981,.127,.81),(.95,.235,.52),(.804,.443,.39),(.448,.561,.08)]:
        next_ring=[]
        for n,idx in enumerate(ring):
            x,y,z=shell.p[idx]
            side=1 if n<=2*K else -1
            arc=sqrt(max(0,1-(x/.53)**2))
            y=mix(-.43,y,radius)+side*min(.202,max(0,zdrop-.046)*(1.12 if side>0 else .51))*arc
            pt=(x*radius,y,z-zdrop-(.053 if side<0 and zdrop>.1 else 0))
            jaw=shell.weights[idx][1]*motion
            next_ring.append(shell.vertex(pt,'Jaw',jaw))
            tags.append(('Upper' if side>0 else 'Lower',1.,motion,zdrop,False))
        shell.connect(wall,next_ring)
        wall=next_ring
    shell.faces.append(wall[::-1])
    # Store only topological attachments. The final GLB indices are resolved after export.
    anchors={}
    for name in ['Lower','Upper','AnchorBottom','AnchorTop','LipTop','LipBottom']:
        anchors[name]=sites[name][M-K:M+K+1]
    for tag,d in [('L',-1),('R',1)]:
        for name in ['EyeLow','EyeHigh','Brow']:
            anchors[name+tag]=[sites[name][M+d*k] for k in range(A,B+1)]
    obj=shell.create(rig)
    basis=obj.shape_key_add(name='Basis',from_mix=False)
    for key in KEYS:
        shape=obj.shape_key_add(name=key,from_mix=False)
        shape.relative_key=basis
        shape.value=0.
        action=key.rsplit('_',1)[0] if key.endswith(('_L','_R')) else key
        direction=-1 if key.endswith('_L') else 1 if key.endswith('_R') else 0
        moved=0
        for idx,(x,y,z) in enumerate(shell.p):
            label,front,damp,depth,outer=tags[idx]
            if not front: continue
            s=-1 if x<0 else 1
            a=abs(x)
            lr=clamp(.5+direction*x*6) if direction else 1
            if lr==0: continue
            h=y+.448-.032*min(1,(a/.51)**2)
            v=min(1,a/.51)
            arc=max(0,1-v*v)**.64
            f=lambda a0,y0,w,d:feature(x,y,a0,y0,w,d)
            oral=bell(h/.213)*bell(a/.672)
            upper=1 if label=='Upper' else 0 if label=='Lower' else clamp(.5+18*h)
            lip=bell(h/.117)*arc
            if depth>0:lip=arc
            orb=sqrt(((a-.338)/.219)**2+((y-.203)/.171)**2)
            eye=bell((a-.338)/.217)
            upperlid=eye*bell((y-.284)/.065)
            lowerlid=eye*bell((y-.104)/.059)
            eyebrow=eye*bell((y-.425)/.127)
            tip=f(.494,-.409,.16,.164)
            X=Y=Z=0.
            if action=='AU01_InnerBrow':
                Y=.105*f(.163,.426,.144,.123);Z=.27*Y
            elif action=='AU02_OuterBrow':
                Y=.092*f(.541,.483,.168,.135);X=.021*eyebrow
            elif action=='AU04_BrowLower':
                Y=-.067*eyebrow;X=-.044*f(.192,.455,.154,.115)
                Z=.040*eyebrow
            elif action=='AU05_LidRaise':
                Y=.043*upperlid-.031*lowerlid;Z=-.006*upperlid
            elif action=='AU06_CheekLift':
                Y=.061*f(.471,.006,.178,.13);Z=.049*f(.48,-.054,.182,.128)
            elif action=='AU07_Squint':
                Y=.052*lowerlid-.016*upperlid;Z=.03*(lowerlid+upperlid)
            elif action=='AU09_NoseWrinkle':
                Y=.056*f(.135,-.061,.11,.143);Z=.041*f(.112,-.013,.071,.11)
            elif action=='AU10_UpperLip':
                Y=.076*lip*upper;Z=.024*lip*upper
            elif action=='AU11_Nasolabial':
                Z=-.061*f(.316,-.202-(a-.217)*.81,.184,.075)
            elif action=='AU12_Smile':
                weight=bell(h/.293)*bell(max(0,a-.51)/.16)
                X=.104*v*weight;Y=.179*v*v*weight
                Z=-.042*v*weight
            elif action=='AU13_SharpPull':
                Y=.063*tip;X=.043*tip
            elif action=='AU14_Dimple':
                Z=-.062*tip;X=.026*tip
            elif action=='AU15_Frown':
                Y=-.167*v*v*bell(h/.284)*bell(max(0,a-.49)/.186)+.055*oral
                X=-.045*tip
            elif action=='AU16_LowerLip':
                Y=-.054*lip*(1-upper);Z=.023*lip*(1-upper)
            elif action=='AU18_Pucker':
                X=-.136*oral*v;Z=.088*oral
            elif action=='AU20_Stretch':
                X=.085*v*bell(h/.247)*bell(max(0,a-.51)/.182)
            elif action=='AU22_Funnel':
                Z=.072*lip;Y=.019*lip*(2*upper-1)
            elif action=='AU23_Tighten':
                X=.047*v*oral;Z=-.018*lip
            elif action=='AU24_Press':
                Y=-.007*lip*(2*upper-1);Z=.024*lip
            elif action=='AU28_Suck':
                Z=-.037*lip
            elif action=='AU38_Flare':
                X=.045*f(.145,-.143,.085,.058)
            elif action=='AU39_Compress':
                X=-.033*f(.139,-.143,.085,.067)
            elif action=='AU43_Blink' or action=='CorrectLid':
                radial=clamp(1-((a-EYE[0])/.202)**2)**.5
                eyelid=1 if y>.205 else -1
                extent=radial*bell(max(0.,abs(y-.205)-.081)/.082)
                if label in ('EyeHigh','EyeLow'):
                    margin=.003 if label=='EyeHigh' else -.003
                    delta=(.195+margin-y) if radial>.071 else 0
                else:delta=(-.075 if eyelid==1 else .056)*extent
                if action=='AU43_Blink':
                    Y=delta
                    r2=RADIUS**2-(a-EYE[0])**2-(y+delta-EYE[1])**2
                    if r2>0:Z=max(0,EYE[2]+sqrt(r2)+.014-z)
                else:Z=.014*extent
            elif action=='CorrectJaw':
                Z=.049*f(.283,-.564,.247,.184);Y=-.034*lip*(1-upper)
            elif action=='ScarPull':
                Y=.052*tip+.022*f(.489,-.071,.102,.164);Z=.018*oral
            elif action=='SplitTemple':
                X=.098*f(.689,.26,.154,.351);Z=-.065*f(.547,.028,.128,.26)
            elif action=='AU17_Chin':
                Y=.082*f(0,-.739,.315,.204);Z=.051*f(0,-.719,.311,.159)
            elif action=='AU25_Part':
                Y=.048*lip*(2*upper-1)
            elif action=='AU26_Drop':
                Y=-.097*(1-upper)*bell(h/.245)*arc; Z=.047*lip*(1-upper)
            elif action=='AU27_Gape':
                Y=.081*lip*(2*upper-1);X=.056*v*oral
            elif action=='Masseter':
                X=.066*f(.581,-.518,.149,.246);Z=.071*f(.593,-.423,.159,.268)
            elif action=='Rictus':
                X=.063*v*oral;Y=.092*tip;Z=-.034*f(.644,-.308,.115,.194)
            else:raise KeyError(action)
            gain=lr*damp
            if abs(X)+abs(Y)+abs(Z)<.00025:continue
            shape.data[idx].co=bl((x+gain*s*X,y+gain*Y,z+gain*Z))
            moved+=1
        assert moved>0,(key,moved)
    for name,val in [('AU01_InnerBrow_L',.23),('AU01_InnerBrow_R',.14),('AU38_Flare_R',.38),('AU38_Flare_L',.33),('Masseter',.21)]:
        key=obj.data.shape_keys.key_blocks[name]
        for frame,strength in [(1,0),(39,val),(63,val*.36),(109,0)]:
            key.value=strength
            key.keyframe_insert(data_path='value',frame=frame)
    return shell,anchors,tags

def eyes(rig,level):
    globes,irises,pupils=Model('Bulbi'),Model('Iridi'),Model('Pupille')
    count=[28,20,14][level]
    lat=[16,12,8][level]
    for sign,side in [(-1,'L'),(1,'R')]:
        x,y,z=EYE
        x*=sign
        eye='Eye_'+side
        pupil='Pupil_'+side
        last=None
        for j in range(lat+1):
            t=mix(-pi/2+.009,pi/2-.009,j/lat)
            ring=[]
            for k in range(count):
                a=k*2*pi/count
                ring.append(globes.vertex((x+RADIUS*sin(a)*cos(t),y+RADIUS*sin(t),z+RADIUS*cos(a)*cos(t)),eye))
            if last:globes.connect(last,ring)
            else:globes.faces.append(ring[::-1])
            last=ring
        globes.faces.append(last)
        for obj,bone,radius,dz in [(irises,eye,.048,.0026),(pupils,pupil,.016,.0055)]:
            last=None
            for scale in [1,.82,.59,.31]:
                r=radius*scale
                ring=[]
                for k in range(count):
                    a=k*2*pi/count
                    ring.append(obj.vertex((x+r*cos(a),y+r*sin(a),z+sqrt(RADIUS**2-r*r)+dz),bone))
                if last:obj.connect(last,ring)
                last=ring
            obj.faces.append(last)
    for model in [globes,irises,pupils]:model.create(rig)

def teeth(rig,level):
    tooth,gum=Model('Denti'),Model('Gengive')
    sides=[9,7,5][level]
    for d,bone in [(1,'Cranium'),(-1,'Jaw')]:
        # Seat posterior lower teeth and gingiva together below the ascending
        # lip. A steep arch left detached-looking points of enamel above it.
        arch=.102 if d>0 else .019
        def depth(x):
            return .651*x*x+(.080*clamp((abs(x)-.25)/.206)**2 if d<0 else 0)
        for j in range(16):
            u=(j-7.5)/8
            x=.506*u
            y=-.455+u*u*arch-(.003 if d<0 else .015)
            irregular=sin((j+3.49*d)*8.284)
            length=(.163 if d==1 else .111)+.018*irregular
            fang=abs(j-7.5) in (2.5,3.5,6.5) or j==9 and d<0
            if fang:length+=.033
            z=.549-depth(x)
            last=None
            for v,w in [(0,.067 if fang else .288),(.196,.44 if fang else .833),(.59,.964),(.814,.997),(1,.764)]:
                ring=[]
                for k in range(sides):
                    a=2*pi*k/sides
                    X=x+.031*w*sin(a)+irregular*.013*(v-.71)
                    notch=.045 if (d,j) in [(1,10),(-1,5),(1,4)] else 0
                    tip=-.018 if d==1 and j in [5,8,11] else .004
                    Y=y+d*(.016+length*v+.014*irregular+.009*w*sin(a)*irregular+(tip+notch)*(1-v))
                    Z=z+.044*w*cos(a)-depth(X)+depth(x)-.011*v+.008*irregular
                    # The lower incisors tip toward the lip. Their roots stay
                    # seated behind the chin, also in the compressed frown.
                    if d<0:Z+=.032*bell(x/.299)*clamp(1.23-1.74*v)
                    ring.append(tooth.vertex((X,Y,Z),bone))
                if last:tooth.connect(last,ring,d<0)
                else:tooth.faces.append(ring[::-1] if d==1 else ring)
                last=ring
            tooth.faces.append(last if d==1 else last[::-1])
        last=None
        for j in range(33):
            u=(j-16)/16
            x=.513*u
            y=-.455+arch*u*u-(.026 if d<0 else .015)
            z=.527-depth(x)+(.023*bell(x/.23) if d<0 else 0)
            base=(.088 if d==1 else .069)+.019*((j%2)-.5)
            ring=[]
            for v,h in [(base,.034),(base+.019,.061),(base+.094,.04),(base+.158,-.022),(base+.108,-.124),(base+.051,-.137)]:
                ring.append(gum.vertex((x,y+d*v,z+h),bone))
            if last:gum.connect(last,ring,d==1)
            else:gum.faces.append(ring if d==1 else ring[::-1])
            last=ring
        gum.faces.append(last[::-1] if d==1 else last)
    tooth.create(rig,level!=2)
    gum.create(rig)
    tongue=Model('Lingua')
    sides=[18,14,10][level]
    last=None
    for j in range(12):
        t=j/11
        radius=sqrt(max(.009,1-((t-.36)/.644)**2))
        ring=[]
        for k in range(sides):
            a=2*pi*k/sides
            X=.248*radius*cos(a)
            Y=-.526+.023*t+.061*radius*sin(a)-.025*bell(X/.036)+.006*sin(55*X+7*t)
            Z=.117+.345*t
            name='TongueBase' if t<.69 else 'TongueTip'
            ring.append(tongue.vertex((X,Y,Z),name))
        if last:tongue.connect(last,ring)
        else:tongue.faces.append(ring[::-1])
        last=ring
    tongue.faces.append(last)
    tongue.create(rig)

def patch(path,skin,anchors,tags,lod):
    # Blender may reorder and split vertices. Resolve anchors against final binary buffers.
    source=path.read_bytes()
    length=struct.unpack_from('<I',source,12)[0]
    doc=json.loads(source[20:20+length])
    body=source[28+length:]
    node=next(n for n in doc['nodes'] if n['name']=='Maschera')
    mesh=doc['meshes'][node['mesh']]
    prim=mesh['primitives'][0]
    pos=doc['accessors'][prim['attributes']['POSITION']]
    view=doc['bufferViews'][pos['bufferView']]
    start=view.get('byteOffset',0)+pos.get('byteOffset',0)
    stride=view.get('byteStride',12)
    exported=[struct.unpack_from('<3f',body,start+stride*i) for i in range(pos['count'])]
    def key(pt):return tuple(round(x*100000) for x in pt)
    lookup={key(p):i for i,p in enumerate(skin.p)}
    final={}
    zones={'cavity':[],'lips':[],'rim':[]}
    for j,pt in enumerate(exported):
        i=lookup.get(key(pt))
        if i is None:
            i=min(range(len(skin.p)),key=lambda a:sum((pt[k]-skin.p[a][k])**2 for k in range(3)))
            assert max(abs(pt[k]-skin.p[i][k]) for k in range(3))<.00003,(pt,skin.p[i])
        final[i]=j
        label,_,_,depth,out=tags[i]
        if depth>.061:zones['cavity'].append(j)
        elif depth>0 or label in ['LipTop','LipBottom','Lower','Upper'] and not out:zones['lips'].append(j)
        elif label in ['EyeHigh','EyeLow'] and .118<abs(pt[0])<.562:zones['rim'].append(j)
    sites={name:[final[i] for i in row] for name,row in anchors.items()}
    node['extras']={'lod':lod,'anchors':sites,'zones':zones}
    assert mesh['extras']['targetNames']==KEYS
    assert len(prim['targets'])==60
    for name,target in zip(KEYS,prim['targets']):
        accessor=doc['accessors'][target['POSITION']]
        delta=max(map(abs,accessor['max']+accessor['min']))
        assert .001<delta<.32, (name,delta)
    assert len(doc['skins'])>0 and len(doc['animations'])>0
    data=json.dumps(doc,separators=(',',':'),ensure_ascii=True).encode()
    data+=b' ' *((-len(data))%4)
    path.write_bytes(struct.pack('<4sIIII',b'glTF',2,len(data)+len(body)+28,len(data),0x4e4f534a)+data+struct.pack('<II',len(body),0x004e4942)+body)
    print(path.name,path.stat().st_size,'bytes',pos['count'],'face vertices',len(prim['targets']),'actions')

for lod,detail in enumerate([(40,5,21,24,28),(27,4,14,16,18),(18,3,10,12,12)]):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc=bpy.context.scene
    sc.render.fps=24
    sc.frame_start=1
    sc.frame_end=109
    rig=skeleton()
    shell,anchors,tags=head(rig,*detail,lod)
    eyes(rig,lod)
    teeth(rig,lod)
    sc.frame_set(1)
    out=OUTPUT / f'volto-{lod}.glb'
    bpy.ops.export_scene.gltf(
        filepath=str(out), export_format='GLB', export_yup=True, export_animations=True,
        export_morph=True, export_morph_animation=True, export_morph_normal=True,
        export_try_sparse_sk=True,export_try_omit_sparse_sk=True,
        export_skins=True,export_animation_mode='SCENE', export_materials='NONE',
        export_extras=False)
    patch(out,shell,anchors,tags,lod)
