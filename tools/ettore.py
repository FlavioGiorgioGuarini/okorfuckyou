"""Blender background. Pass the private source, editable library and game asset after --."""
import bpy
import sys
import math
from pathlib import Path

source, library, output = map(Path, sys.argv[sys.argv.index('--') + 1:])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source))
face, = [o for o in bpy.context.scene.objects if o.type == 'MESH']
bpy.context.view_layer.objects.active = face
face.name = 'Ettore'
face.data.name = 'Centralino'
face.active_material.name = 'Epidermide'
for node in face.active_material.node_tree.nodes:
    if node.type != 'TEX_IMAGE':
        continue
    tex = node.image
    w = 1024 if tex.colorspace_settings.name == 'sRGB' else 512
    tex.scale(w, w)
    tex.pack()

def bell(x):
    return math.exp(-x*x)

def ramp(v, low, high):
    q = min(1.,max(0.,(v-low)/(high-low)))
    return q*q*(3.-2.*q)

# Z up in Blender. Fit the undercut of the jaw and the nape to the
# actor's cervical joint in metres. Leave a channel for the cable.
for v in face.data.vertices:
    x, y, z = v.co
    throat = (1-ramp(z, -.89, -.54))*(1-ramp(-y,.19,.39))
    v.co = (.142*x*(1-.28*throat), .148*y*(1-.48*throat)-.009,
            .104+.146*z-.016*throat)

face.shape_key_add(name='Basis')
for key in ('Chin','Blink','Panic','Slack'):
    shape = face.shape_key_add(name=key,from_mix=False)
    for vertex in shape.data:
        x,y,z = vertex.co
        f = ramp(-y,.048,.083)
        u = abs(x)
        lid = f*bell((u-.031)/.021)*bell((z-.125)/.011)
        jaw = ramp(-y,.012,.08)*(1-ramp(z,.055,.070)) * (1-ramp(u,.043,.071))
        lip = f*bell((z-.062)/.012)*bell(x/.032)
        if key == 'Chin':
            vertex.co.z -= .016*jaw
            vertex.co.y += .005*jaw
            vertex.co.x *= 1-.08*lip
        elif key == 'Blink':
            vertex.co.z -= .915*(z-.122)*lid
            vertex.co.y -= .0016*lid
        elif key == 'Panic':
            brow = bell((u-.021)/.027)*bell((z-.147)/.016)*f
            vertex.co.z += .005*brow+.0015*lid-.003*lip*ramp(u,.009,.025)
            vertex.co.x *= 1-.083*brow+.066*lip
            vertex.co.y -= .002*brow
        else:
            vertex.co.z -= .008*jaw+.0025*lip*ramp(x,-.018,.021)
            vertex.co.x += .0034*jaw
            vertex.co.y += .0027*jaw

for path in [library,output]:
    path.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(library))
bpy.ops.export_scene.gltf(filepath=str(output),export_format='GLB',use_selection=True,
    export_extras=False,export_morph=True,export_morph_normal=False,
    export_image_format='JPEG',export_jpeg_quality=89,export_animations=False)
print(output.name,output.stat().st_size)
