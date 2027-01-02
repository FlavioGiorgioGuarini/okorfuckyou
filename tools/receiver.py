"""Bake the ward phone in Blender. Pass the JSON destination and optional .blend after --.
The sculpt is independent of the open file. Units are metres, Z up.
"""
import bpy
import bmesh
import json
import sys
from pathlib import Path
from math import sin, cos, pi

def receiver(dest, source):
    vertices, faces, shades = [], [], []

    def section(points, grey):
        first = len(vertices)
        vertices.extend(points)
        shades.extend([grey]*len(points))
        return list(range(first, first+len(points)))

    def loft(rows):
        faces.append(tuple(reversed(rows[0])))
        for a,b in zip(rows,rows[1:]):
            for j in range(len(a)):
                faces.append((a[j-1],a[j],b[j],b[j-1]))
        faces.append(tuple(rows[-1]))

    def sector(n):
        return [i*pi*2/n for i in range(n)]

    # A continuous palm rail with rounded rectangular sections and thickened shoulders.
    def round_square(d):
        return d*(abs(d)+1e-10)**(-.28)
    handle = [(0,0,13.4,12.6),(47,0,13.6,12.7),(61,1,14,13),
              (72,2.1,15,14.4),(84,4.2,17.1,15),(94,7.5,19,15.2),
              (103,11,19,14.1),(113,16.3,15,10.6),(117,18,8,7)]
    data=[(-x,z,b,h) for x,z,b,h in reversed(handle[1:])]+handle
    loft([section([(x,ry*round_square(cos(t)),z+rz*round_square(sin(t)))
            for t in sector(16)], 13 if abs(x)!=61 else 19) for x,z,ry,rz in data])

    # The jaw end splays towards the mouth. Stepped rings carry two different
    # edge polishes. The perforations sit inside the recessed dished caps.
    for sign in (-1,1):
        a=-sign*(.295 if sign==-1 else .166)
        def local(x,y,z):
            return (sign*105+x*cos(a)+z*sin(a),y,10+z*cos(a)-x*sin(a))
        profile=[(-9,9,10),(-7,17,14),(-3,24,16),(2,29,18),
                 (7,32,14),(12,34,11),(12.8,34,71),(14.3,34,36),
                 (14.8,33,5),(16,33,7),(16.7,35,13),(18,36,21),
                 (25,35,9),(28,33,11),(29,31,24),(29,28,18),
                 (28,26,10),(24,21,6),(23,16,19),(23,4,22)]
        loft([section([local(r*cos(t),r*sin(t),z) for t in sector(24)],tone)
              for z,r,tone in profile])
        for rad,n in [(0,1),(8,6),(14,11)]:
            for t in sector(n):
                x,y=rad*cos(t),rad*sin(t)
                loft([section([local(x+r*cos(k),y+r*sin(k),z) for k in sector(6)],g)
                      for r,z,g in [(2.1,22.94,8),(1.72,23.44,1)]])
    mesh=bpy.data.meshes.new("A17 Bakelite")
    actor=bpy.data.objects.new("Ricevitore del centralino",mesh)
    try:
        mesh.from_pydata([tuple(c/1000 for c in point) for point in vertices],[],faces)
        mesh.update()
        assert not mesh.validate()
        color=mesh.color_attributes.new(name="Gray",type="FLOAT_COLOR",domain="POINT")
        for i,k in enumerate(shades):
            color.data[i].color=(k/255,k/255,k/255,1)
        bm=bmesh.new()
        try:
            bm.from_mesh(mesh)
            assert all(e.is_manifold for e in bm.edges)
            bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
            bmesh.ops.triangulate(bm,faces=list(bm.faces),quad_method='FIXED')
            bm.to_mesh(mesh)
        finally:
            bm.free()
        mesh.update()
        for face in mesh.polygons:
            face.use_smooth=True
        packed=[round(c*10000) for v in mesh.vertices for c in v.co]
        triangles=[k for face in mesh.polygons for k in face.vertices]
        assert len(triangles)<12000
        blob=dict(points=packed,gray=shades,cells=triangles)
        Path(dest).write_text(json.dumps(blob,separators=(',',':'))+'\n')
        if source:
            assert not Path(source).exists()
            bpy.data.libraries.write(str(source),{actor},fake_user=True,compress=True)
        return len(shades),len(triangles)//3,Path(dest).stat().st_size
    finally:
        bpy.data.objects.remove(actor,do_unlink=True)
        bpy.data.meshes.remove(mesh)

if __name__=="__main__" and "--" in sys.argv:
    args=sys.argv[sys.argv.index("--")+1:]
    print(receiver(args[0],args[1] if len(args)>1 else None))
