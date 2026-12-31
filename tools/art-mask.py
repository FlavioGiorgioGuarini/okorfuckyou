"""Generate the original mask for OK OR FUCK YOU. Run in Blender, in background."""
from math import sin, cos, pi, sqrt, exp
from pathlib import Path
import bpy

OUT = Path(__file__).resolve().parents[1] / "public" / "art" / "maschera.glb"
OUT.parent.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.fps = 24
sc.frame_start, sc.frame_end = 1, 145

def g(x, width):
    return exp(-((x/width)**2))

def skin(x,y):
    # Deep orbits, double lids, zygomatic arch, nasal wings and a split at the chin
    q=abs(x)
    orbit=sqrt(((q-.344)/.274)**2+((y-.215)/.193)**2)
    return (
        -.198*g(orbit,.93) + .069*g(orbit-1.10,.225)
        +.095*g(y-.468+.07*(q-.3),.084)*g(q-.34,.28)
        +.047*g(y-.608-.08*q,.027)*g(x,.42)
        +.026*g(y-.725+.14*q,.022)*g(x,.48)
        +.12*g(q-.525,.163)*g(y+.063,.135)
        -.096*g(q-.595,.152)*g(y+.275,.152)
        +.142*g(x,.109)*g(y-.099,.247)
        +.293*g(x,.123)*g(y+.093,.113)
        +.138*g(q-.149,.073)*g(y+.135,.064)
        -.082*g(q-.102,.044)*g(y+.174,.036)
        +.046*g(q-.067,.035)*g(y+.267,.058)
        -.041*g(q-.024,.036)*g(y+.267,.061)
        +.056*g(y+.437,.144)*g(x,.522)
        -.027*g(y+.679,.064)*g(x,.31)
        +.096*g(y+.837,.116)*g(x,.22)
        -.032*g(x,.042)*g(y+.86,.098)
        -.048*g(y+.19+(q-.24)*.72,.032)*g(q-.34,.123)
    )

N=80
rings=[-1.052,-1.038,-1.012,-.965,-.9,-.85,-.8,-.74,-.69,-.64,-.585,-.53,
       -.477,-.424,-.37,-.326,-.284,-.251,-.216,-.184,-.152,-.112,-.073,-.032,
       .011,.061,.118,.181,.235,.284,.34,.387,.435,.482,.535,.578,.624,.679,.735,
       .799,.864,.935,1.,1.058,1.116,1.153,1.186,1.198]
vertices, tics, faces = [],[],[]
for j,y in enumerate(rings):
    u=(y-.07)/1.13
    radius=sqrt(max(0,1-u*u))
    for i in range(N):
        a=2*pi*i/N
        x=.886*radius*(1+.133*u)*sin(a)
        z=.706*radius*cos(a)
        z+=skin(x,y)*max(0,min(1,cos(a)*3.25))
        z+=.003*sin(i*234+j*541)
        vertices.append((x,-z,y))
        # Asymmetric temporal spasm. Leave the mouth's anchor surface intact.
        f=max(0,cos(a))*g(y-.29,.279)
        l=g(x+.425,.239)
        r=g(x-.42,.271)
        tics.append((x-.044*f*l,-z-.042*r*f,y+f*(.109*l-.051*r)))
        if j>0:
            s=(j-1)*N+i
            n=(j-1)*N+(i+1)%N
            faces.append((s,n,n+N,s+N))
faces.extend([tuple(reversed(range(N))),tuple(range((len(rings)-1)*N,len(rings)*N))])
mesh=bpy.data.meshes.new("Cranio")
mesh.from_pydata(vertices,[],faces)
mesh.update()
for polygon in mesh.polygons:
    polygon.use_smooth=True
mask=bpy.data.objects.new("Maschera",mesh)
sc.collection.objects.link(mask)
mask.shape_key_add(name="Riposo")
key=mask.shape_key_add(name="Spasmo")
for point,pos in zip(key.data,tics):
    point.co=pos
for frame,value in [(1,0),(20,.08),(39,.02),(42,1),(46,.12),(52,.53),(60,.04),(98,.18),(123,0),(145,0)]:
    key.value=value
    key.keyframe_insert(data_path="value",frame=frame)
sc.frame_set(1)
bpy.ops.export_scene.gltf(
    filepath=str(OUT), export_format='GLB', export_yup=True, export_animations=True,
    export_morph=True, export_morph_animation=True, export_morph_normal=False,
    export_animation_mode="SCENE", export_materials="NONE", export_extras=False)
print(OUT, OUT.stat().st_size)
