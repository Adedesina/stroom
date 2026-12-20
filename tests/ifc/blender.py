"""Opens the exported room in Blender with the Bonsai IFC add-on, measures it, saves it back from there, and takes a picture.
  BLENDER_USER_RESOURCES=~/.venvs/stroom-ifc/blender /Applications/Blender.app/Contents/MacOS/Blender -b --python-exit-code 1 -P tests/ifc/blender.py"""
import math, os
import bpy
from mathutils import Vector
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
bpy.ops.bim.load_project(filepath=os.path.join(OUT, 'a.ifc'))
import bonsai.tool as tool
f = tool.Ifc.get(); els = {}
for o in bpy.data.objects:
    e = tool.Ifc.get_entity(o)
    if e and e.is_a('IfcElement'): els.setdefault(e.is_a(), []).append((o, e))
print('RESULT loaded', {k: len(v) for k, v in sorted(els.items())}); n = len(f.by_type('IfcElement')); got = sum(map(len, els.values())); print(f'RESULT {got} of {n} elements became Blender objects')
w = lambda o: [o.matrix_world @ Vector(v.co) for v in o.data.vertices]; box = lambda o: [round((max(c) - min(c)) * 1000, 2) for c in zip(*w(o))]; find = lambda t: next(o for v in els.values() for o, e in v if e.Tag == t)
for t in ('w0hqbzx', 'wnxkx4b', 'du1f237', 'nTESTwin', 'slab'): print('RESULT size in mm', t, box(find(t)))
d, host = find('du1f237'), find('w0hqbzx'); import ifcopenshell.util.element as ue
print('RESULT door host', tool.Ifc.get_entity(d).FillsVoids[0].RelatingOpeningElement.VoidsElements[0].RelatingBuildingElement.Tag, '| level', ue.get_container(tool.Ifc.get_entity(d)).Name)
P = w(find('wmn7kij:glass:0.0.0')); X, Y = [p.x * 1000 for p in P], [p.y * 1000 for p in P]; ctr = (60.603672 * 152.4, -98.005247 * 152.4); r = sorted({round(math.hypot(x - ctr[0], y - ctr[1]), 2) for x, y in zip(X, Y)}); print('RESULT curved glass radii in mm', r[0], 'to', r[-1], 'from', len(P), 'points; expected 1170.76 and 1201.24')
bpy.ops.bim.save_project(filepath=os.path.join(OUT, 'from-blender.ifc'), should_save_as=True); print('RESULT saved back')

# picture: plain materials by type, seen from outside the curved corner
col = {'IfcWall': (.86, .85, .82, 1), 'IfcSlab': (.55, .55, .53, 1), 'IfcPlate': (.45, .68, .8, .35), 'IfcMember': (.08, .08, .08, 1), 'IfcDoor': (.62, .36, .16, 1), 'IfcWindow': (.95, .62, .12, 1)}
for o in bpy.data.objects:
    e = tool.Ifc.get_entity(o); c = col.get(e.is_a()) if e else None; o.hide_render = not c or o.type != 'MESH'
    if not c or o.type != 'MESH': continue
    m = bpy.data.materials.new(e.is_a()); m.diffuse_color = c; o.data.materials.clear(); o.data.materials.append(m); o.color = c
sc = bpy.context.scene; cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; at = Vector((12.3, -16.1, 9.2))
sc.render.engine = 'BLENDER_WORKBENCH'; s = sc.display.shading; s.light = 'STUDIO'; s.color_type = 'OBJECT'; s.show_cavity = True; s.show_object_outline = True; sc.render.resolution_x, sc.render.resolution_y = 1600, 1000; sc.display.render_aa = '16'; sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.color = (1, 1, 1); cam.data.lens = 40; cam.data.clip_end = 500
for n, p in (('ifc-in-blender', (2.2, -6.2, 15.5)), ('ifc-in-blender-door', (24, -23.5, 17.5))):
    cam.location = p; cam.rotation_euler = (at - cam.location).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = os.path.join(OUT, n + '.png'); bpy.ops.render.render(write_still=True)
