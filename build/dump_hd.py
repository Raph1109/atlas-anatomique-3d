# Runs inside bpy: re-export the focus-tab structures at full quality (Subdivision at its viewport level, curves at original resolution).
import bpy,sys,json,os,numpy as np
src,dump,tabs,out=sys.argv[-4:]
os.makedirs(out,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=src, load_ui=False)
D=json.load(open(f'{dump}/meta.json')); T=json.load(open(tabs))
ids=sorted({i for v in T.values() for i in v}); want={D[i]['obj']:i for i in ids}
for o in bpy.data.objects:
    for m in getattr(o,'modifiers',[]):
        if m.type=='SOLIDIFY': m.show_viewport=False
        if m.type=='SUBSURF': m.show_viewport=o.name in want; m.levels=min(max(m.levels,1),2)
dg=bpy.context.evaluated_depsgraph_get()
n=0; tot=0
for name,i in want.items():
    o=bpy.data.objects.get(name)
    if o is None: print('missing',name); continue
    eo=o.evaluated_get(dg); me=eo.to_mesh()
    me.calc_loop_triangles()
    v=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',v); v=v.reshape(-1,3)
    t=np.empty(len(me.loop_triangles)*3,np.int32); me.loop_triangles.foreach_get('vertices',t)
    M=np.array(o.matrix_world); v=(v@M[:3,:3].T)+M[:3,3]; eo.to_mesh_clear()
    np.savez(f'{out}/{i}.npz',v=v.astype(np.float32),t=t.reshape(-1,3)); n+=1; tot+=len(t)//3
print('DONE',n,tot)
