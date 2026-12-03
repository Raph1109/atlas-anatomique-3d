import bpy,json
bpy.ops.wm.open_mainfile(filepath='/home/user/za/Z-Anatomy/Startup.blend', load_ui=False)
D=json.load(open('/home/user/atlas/dump/meta.json'))
out=[]
for m in D:
    o=bpy.data.objects.get(m['obj'])
    neg = o is not None and o.matrix_world.determinant()<0
    mir = o is not None and any(md.type=='MIRROR' and md.show_viewport for md in getattr(o,'modifiers',[]))
    out.append([m['i'],int(neg),int(mir)])
json.dump(out,open('/tmp/det.json','w'))
import collections; print(collections.Counter((a,b) for _,a,b in out))
