"""Opens the downloaded files in Blender with the Bonsai IFC add-on, counts what arrived, and takes a picture of each.
  BLENDER_USER_RESOURCES=~/.venvs/stroom-ifc/blender /Applications/Blender.app/Contents/MacOS/Blender -b --python-exit-code 1 -P tests/ifc/blender.py"""
import os
import bpy
from mathutils import Vector
import bonsai.tool as tool
import ifcopenshell.util.element as ue
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
col = {'IfcWall': (.86, .85, .82, 1), 'IfcSlab': (.55, .55, .53, 1), 'IfcPlate': (.45, .68, .8, .35), 'IfcMember': (.08, .08, .08, 1), 'IfcRailing': (.35, .38, .4, 1), 'IfcDoor': (.62, .36, .16, 1), 'IfcWindow': (.95, .62, .12, 1)}

for name in ('suite-edited', 'studio-edited'):
    bpy.ops.bim.load_project(filepath=os.path.join(OUT, name + '.ifc')); f = tool.Ifc.get(); pts = []; got = {}
    for o in bpy.data.objects:
        e = tool.Ifc.get_entity(o); c = col.get(e.is_a()) if e else None; o.hide_render = not c or o.type != 'MESH'
        if e and e.is_a('IfcElement'): got[e.is_a()] = got.get(e.is_a(), 0) + 1
        if o.hide_render: continue
        m = bpy.data.materials.new(e.is_a()); m.diffuse_color = c; o.data.materials.clear(); o.data.materials.append(m); o.color = c; pts += [o.matrix_world @ Vector(v.co) for v in o.data.vertices]
    print('RESULT', name, got, f'{sum(got.values())} of {len(f.by_type("IfcElement"))} elements became Blender objects')
    for d in f.by_type('IfcDoor') + f.by_type('IfcWindow'): print('RESULT  ', d.is_a(), d.Tag, 'host', d.FillsVoids[0].RelatingOpeningElement.VoidsElements[0].RelatingBuildingElement.Tag if d.FillsVoids else ue.get_aggregate(d).Tag)
    lo, hi = Vector(map(min, zip(*pts))), Vector(map(max, zip(*pts))); at = (lo + hi) / 2; size = (hi - lo).length; print('RESULT   size in m', [round(v, 3) for v in hi - lo])
    sc = bpy.context.scene; cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.location = at + Vector((-.62, .62, .85)).normalized() * size * 1.75; cam.rotation_euler = (at - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.engine = 'BLENDER_WORKBENCH'; s = sc.display.shading; s.light = 'STUDIO'; s.color_type = 'OBJECT'; s.show_cavity = True; s.show_object_outline = True; sc.render.resolution_x, sc.render.resolution_y = 1400, 900; sc.render.filepath = os.path.join(OUT, f'blender-{name}.png'); bpy.ops.render.render(write_still=True)
