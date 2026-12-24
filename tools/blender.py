"""Build the optional shaded studio file from the runtime model exports.

    node tools/export-birds.mjs
    blender --background --factory-startup --python-exit-code 1 --python tools/blender.py
    blender --background --factory-startup --python-exit-code 1 --python tools/blender.py -- --render

The last command also renders the two individual cameras to models/*.png.
The static site does not read the generated .blend file.
"""
import argparse
from math import radians
from pathlib import Path
import sys

import bpy
from mathutils import Vector

MODELS = Path(__file__).resolve().parents[1] / "models"


def aim(obj, point, direction="-Z"):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat(direction, "Y").to_euler()


def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def camera(name, target, offset, lens):
    data = bpy.data.cameras.new(name)
    data.lens = lens
    data.clip_start = 0.005
    obj = link(bpy.data.objects.new(name, data))
    obj.location = Vector(target) + Vector(offset)
    aim(obj, target)
    data.dof.use_dof = True
    data.dof.focus_distance = Vector(offset).length
    data.dof.aperture_fstop = 16.0
    return obj


def enable_nodes(block):
    """Blender 5 always uses nodes and drops the switch in 6.0."""
    if bpy.app.version < (5, 0, 0):
        block.use_nodes = True


def light(name, target, offset, size, power, color, receivers):
    data = bpy.data.lights.new(name, "AREA")
    data.shape = "DISK"
    data.size = size
    data.energy = power
    data.color = color
    obj = link(bpy.data.objects.new(name, data))
    obj.location = Vector(target) + Vector(offset)
    aim(obj, target)
    # The eagle's lamps are 27 times stronger. Keep them off the starling.
    obj.light_linking.receiver_collection = receivers


def input_value(shader, name, value):
    if name in shader.inputs:
        shader.inputs[name].default_value = value


def feather_material(material, scale):
    """Comb the barbs away from the quill on both sides of each vane."""
    graph = material.node_tree
    shader = next(n for n in graph.nodes if n.type == "BSDF_PRINCIPLED")
    input_value(shader, "Roughness", 0.51)
    input_value(shader, "Sheen Weight", 0.04)
    input_value(shader, "Sheen Roughness", 0.47)
    input_value(shader, "Anisotropic IOR Level", 0.19)

    def node(kind, x, y):
        result = graph.nodes.new(kind)
        result.location = (x, y)
        return result

    def math(operation, a, b, x, y):
        n = node("ShaderNodeMath", x, y)
        n.operation = operation
        for slot, val in enumerate([a, b]):
            if isinstance(val, (float, int)):
                n.inputs[slot].default_value = val
            elif val is not None:
                graph.links.new(val, n.inputs[slot])
        return n.outputs[0]

    uv = node("ShaderNodeTexCoord", -1630, -580)
    split = node("ShaderNodeSeparateXYZ", -1440, -580)
    graph.links.new(uv.outputs["UV"], split.inputs[0])
    x = math("SUBTRACT", split.outputs["X"], 0.5, -1270, -530)
    x = math("ABSOLUTE", x, None, -1090, -530)
    x = math("MULTIPLY", x, 38.0, -910, -530)
    y = math("MULTIPLY", split.outputs["Y"], 271.0, -910, -735)
    phase = math("SUBTRACT", y, x, -730, -550)
    comb = math("SINE", phase, None, -550, -550)
    bump = node("ShaderNodeBump", -350, -550)
    bump.inputs["Strength"].default_value = 0.115
    bump.inputs["Distance"].default_value = scale * 0.00031
    graph.links.new(comb, bump.inputs["Height"])
    graph.links.new(bump.outputs["Normal"], shader.inputs["Normal"])


def add_shafts(obj, material, scale):
    """Extract the actual middle edge of each feather as a tapering curve.

    Each vane in the GLB has a separate UV island and a welded row at
    U=0.5. Connected components of that row recover individual shafts
    without assuming a particular vertex order chosen by the importer.
    """
    mesh = obj.data
    uv = mesh.uv_layers.active
    if not uv:
        raise RuntimeError("Feather UV map missing on " + obj.name)
    mid = {}
    for loop in mesh.loops:
        u, v = uv.data[loop.index].uv
        if abs(u - 0.5) < 0.0001:
            mid[loop.vertex_index] = v
    adjacency = {i: [] for i in mid}
    for edge in mesh.edges:
        i, j = edge.vertices
        if i in mid and j in mid:
            adjacency[i].append(j)
            adjacency[j].append(i)

    curves = bpy.data.curves.new(obj.name + " • quills", type="CURVE")
    curves.dimensions = "3D"
    curves.resolution_u = 1
    curves.bevel_depth = 0.00032 * scale
    curves.bevel_resolution = 1
    curves.materials.append(material)
    remaining = set(mid)
    while remaining:
        stack = [remaining.pop()]
        line = []
        while stack:
            i = stack.pop()
            line.append(i)
            for j in adjacency[i]:
                if j in remaining:
                    remaining.remove(j)
                    stack.append(j)
        if len(line) < 3:
            continue
        line.sort(key=mid.get)
        spline = curves.splines.new("POLY")
        spline.points.add(len(line) - 1)
        for k, i in enumerate(line):
            point = spline.points[k]
            vertex = mesh.vertices[i]
            offset = vertex.normal * (curves.bevel_depth * 0.32)
            point.co = (*tuple(vertex.co + offset), 1.0)
            point.radius = 1.0 - 0.89 * k / (len(line) - 1)
    if not curves.splines:
        raise RuntimeError("Could not trace shafts on " + obj.name)
    obj_quills = link(bpy.data.objects.new(curves.name, curves))
    obj_quills.parent = obj
    return len(curves.splines)


def specimen(name, origin, scale, tilt):
    source = MODELS / (name + ".glb")
    scene = bpy.context.scene
    prior = set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(source))
    items = set(scene.objects) - prior
    if not items:
        raise RuntimeError("Empty import from " + str(source))

    # One transform per species keeps the original meshes and physical scale
    # intact. The glTF importer maps -Z forward to Blender's +Y direction.
    root = link(bpy.data.objects.new(name.title() + " • display pose", None))
    root.empty_display_size = 0.1 * scale
    shaft = bpy.data.materials.new(name.title() + " • rachis")
    enable_nodes(shaft)
    shader = next(n for n in shaft.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    input_value(shader, "Base Color", (0.074, 0.046, 0.029, 1.0))
    input_value(shader, "Roughness", 0.62)
    count = 0
    for obj in sorted(items, key=lambda x: x.name):
        if obj.parent not in items:
            obj.parent = root
        if obj.type != "MESH":
            continue
        if not obj.data.color_attributes:
            raise RuntimeError("Missing COLOR_0 on " + obj.name)
        if not obj.data.uv_layers:
            continue
        feather_material(obj.active_material, scale)
        count += add_shafts(obj, shaft, scale)

    if count < 200:
        raise RuntimeError("Unexpected feather count on " + name)
    root.location = origin
    root.rotation_euler = tuple(radians(angle) for angle in tilt)
    print(name, "• added", count, "tapered feather shafts")
    receivers = bpy.data.collections.new(name.title() + " • lit by own lamps")
    for obj in root.children_recursive:
        receivers.objects.link(obj)
    # Plumage reflects only about 4% (starling) to 12% (eagle) of the light.
    # A strong rim lamp grazing it from behind would bleach the dark feathers.
    for label, place, size, energy, color in [
        ("window", (0.78, 1.5, 1.8), 1.7, 52, (1.0, 0.78, 0.59)),
        ("sky", (-1.5, 0.2, 1.1), 2.8, 19, (0.52, 0.73, 1.0)),
        ("rim", (-0.25, -1.7, 0.63), 0.8, 9, (1.0, 0.56, 0.28)),
    ]:
        light(name + " • " + label, origin, Vector(place) * scale, size * scale,
              energy * scale * scale, color, receivers)
    return camera(name.title() + " • portrait", origin, Vector((0.93, 2.5, 2.1)) * scale, 52)


def build(render):
    if not bpy.app.background:
        raise RuntimeError("Run as a background job in a clean Blender session.")
    for name in ["starling", "eagle"]:
        if not (MODELS / (name + ".glb")).exists():
            raise FileNotFoundError("Run node tools/export-birds.mjs before Blender.")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = "Murmuration • field study"
    scene.unit_settings.system = "METRIC"
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 64
    scene.cycles.use_denoising = True
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1200
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    # Keep local folder names out of the PNG metadata.
    scene.render.use_stamp_filename = False
    scene.world = bpy.data.worlds.new("Dusk sky")
    enable_nodes(scene.world)
    background = next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND")
    background.inputs["Color"].default_value = (0.115, 0.155, 0.205, 1.0)
    background.inputs["Strength"].default_value = 0.65
    birds = [
        specimen("starling", (-1.63, 0.0, 1.07), 0.206, (5, -16, -24)),
        specimen("eagle", (0.16, 0.0, 0.86), 1.075, (2, 12, 14)),
    ]
    scene.camera = camera("Both species • relative size", (-0.27, 0.0, 0.95),
                          (0.0, 3.68, 3.28), 49)
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(MODELS / "murmuration.blend"))
    if render:
        for name, view in zip(("starling", "eagle"), birds):
            scene.camera = view
            scene.render.filepath = str(MODELS / (name + ".png"))
            bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--render", action="store_true")
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    build(parser.parse_args(args).render)
