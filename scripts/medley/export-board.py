import bpy
import bmesh
import sys
from mathutils import Matrix
from pathlib import Path

scene = bpy.context.scene
turntable = bpy.data.objects["Medley turntable"]
frame = scene.frame_current
scene.frame_set(frame)
bpy.context.view_layer.update()
depsgraph = bpy.context.evaluated_depsgraph_get()
to_web = Matrix.Scale(20.0,4) @ turntable.matrix_world.inverted()
source_names = ["KiCad substrate, copper and silkscreen","Medley package geometry","Manufacturer drawing packages"]
source = [obj for name in source_names for obj in bpy.data.collections[name].objects if not obj.hide_render and obj.type in ("MESH","FONT")]
by_material = {}
counts = {}
for obj in source:
    evaluated = obj.evaluated_get(depsgraph)
    mesh = evaluated.to_mesh()
    transform = to_web @ evaluated.matrix_world
    points = [tuple(transform @ vert.co) for vert in mesh.vertices]
    slots = evaluated.material_slots
    parts = {}
    for face in mesh.polygons:
        parts.setdefault(face.material_index, []).append(tuple(face.vertices))
    for index, faces in parts.items():
        mat = slots[index].material if index < len(slots) else None
        if mat is None:
            continue
        vertex_list, face_list = by_material.setdefault(mat, ([],[]))
        used = {v for face in faces for v in face}
        ids = {}
        for v in sorted(used):
            ids[v] = len(vertex_list)
            vertex_list.append(points[v])
        face_list.extend(tuple(ids[i] for i in f) for f in faces)
    evaluated.to_mesh_clear()

bpy.ops.object.select_all(action="DESELECT")
web = bpy.data.collections.new("Medley web geometry")
scene.collection.children.link(web)
for src, (vertices,faces) in sorted(by_material.items(),key=lambda item:item[0].name):
    label = src.name
    mesh = bpy.data.meshes.new(label)
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    geom = bmesh.new()
    geom.from_mesh(mesh)
    bmesh.ops.remove_doubles(geom, verts=list(geom.verts), dist=.000013)
    geom.normal_update()
    bmesh.ops.dissolve_limit(geom, angle_limit=.035, use_dissolve_boundaries=False, verts=list(geom.verts), edges=list(geom.edges))
    geom.to_mesh(mesh)
    geom.free()
    mesh.update()
    mesh.materials.append(src)
    obj = bpy.data.objects.new(label,mesh)
    web.objects.link(obj)
    obj.select_set(True)
    counts[label] = (len(faces),len(mesh.polygons))
out = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
print("Visible sources",len(source),"materials",len(by_material),flush=True)
print("Major reductions",[(k,v) for k,v in counts.items() if v[0]>1000],flush=True)
bpy.ops.export_scene.gltf(filepath=str(out),use_selection=True,export_format="GLB",export_yup=False,export_materials="EXPORT",export_extras=False,export_normals=True,export_animations=False)
print("CAD export",out.stat().st_size,flush=True)
