# Runs inside bpy: dumps every visible anatomical structure (mesh or beveled curve) as world-space triangles.
import bpy,sys,json,os,numpy as np
src,out=sys.argv[-2],sys.argv[-1]
os.makedirs(out,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=src, load_ui=False)
sc=bpy.context.scene.collection
cols=[c for c in sc.children if c.name[:2] in ('1:','2:','3:','4:','5:','6:','7:','8:','9:')]
SKIP={'j','i','g','t','s'}
def suffix(n): return n.rsplit('.',1)[1] if '.' in n else ''
def base(n): return n.rsplit('.',1)[0] if '.' in n else n
def color(o):
    for m in (o.data.materials if o.data else []):
        if m and m.node_tree:
            for nd in m.node_tree.nodes:
                if nd.type=='BSDF_PRINCIPLED': return list(nd.inputs['Base Color'].default_value)[:3], m.name
        if m: return list(m.diffuse_color)[:3], m.name
    return [0.8,0.8,0.8],''
def path(o):
    p=[]; q=o.parent
    while q:
        if q.name.endswith('.g'): p.append(base(q.name))
        q=q.parent
    return p[::-1]
# simplify modifiers / curves before evaluation
for o in bpy.data.objects:
    for m in getattr(o,'modifiers',[]):
        if m.type in ('SUBSURF','SOLIDIFY'): m.show_viewport=False
    if o.type=='CURVE':
        o.data.bevel_resolution=min(o.data.bevel_resolution,1)
        o.data.resolution_u=min(o.data.resolution_u,4)
dg=bpy.context.evaluated_depsgraph_get()
meta=[]; seen=set()
for c in cols:
    for o in c.all_objects:
        if o.type not in ('MESH','CURVE') or o.name in seen: continue
        seen.add(o.name)
        if c.name[:2]!='2:' and suffix(o.name) in SKIP: continue
        if o.hide_get() or o.hide_viewport: continue
        eo=o.evaluated_get(dg)
        try: me=eo.to_mesh()
        except Exception as e: print('fail',o.name,e); continue
        if me is None or len(me.polygons)==0: eo.to_mesh_clear(); continue
        me.calc_loop_triangles()
        n=len(me.vertices); v=np.empty(n*3,np.float32); me.vertices.foreach_get('co',v); v=v.reshape(-1,3)
        t=np.empty(len(me.loop_triangles)*3,np.int32); me.loop_triangles.foreach_get('vertices',t)
        M=np.array(o.matrix_world); v=(v@M[:3,:3].T)+M[:3,3]
        eo.to_mesh_clear()
        i=len(meta); np.savez(f'{out}/{i}.npz',v=v.astype(np.float32),t=t.reshape(-1,3))
        col,mat=color(o)
        meta.append(dict(i=i,obj=o.name,name=base(o.name),side=suffix(o.name),col=c.name,path=path(o),color=col,mat=mat,tris=len(t)//3,type=o.type))
json.dump(meta,open(f'{out}/meta.json','w'))
defs={tx.name:tx.as_string() for tx in bpy.data.texts}
json.dump(defs,open(f'{out}/defs.json','w'))
print('DONE',len(meta),sum(m['tris'] for m in meta))
