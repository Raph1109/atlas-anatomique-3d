import json,struct,numpy as np
def write_glb(path,items):
    bins=bytearray(); bv=[]; acc=[]; meshes=[]; nodes=[]
    def add(data,target):
        nonlocal bins
        while len(bins)%4: bins+=b'\0'
        bv.append(dict(buffer=0,byteOffset=len(bins),byteLength=len(data),target=target)); bins+=data; return len(bv)-1
    for id_,v,t in items:
        b=add(v.astype(np.float32).tobytes(),34962)
        acc.append(dict(bufferView=b,componentType=5126,count=len(v),type='VEC3',min=v.min(0).tolist(),max=v.max(0).tolist()))
        big=len(v)>65535; idx=t.astype(np.uint32 if big else np.uint16).ravel()
        b2=add(idx.tobytes(),34963); acc.append(dict(bufferView=b2,componentType=5125 if big else 5123,count=len(idx),type='SCALAR'))
        meshes.append(dict(primitives=[dict(attributes=dict(POSITION=len(acc)-2),indices=len(acc)-1)]))
        nodes.append(dict(name=f's{id_}',mesh=len(meshes)-1))
    while len(bins)%4: bins+=b'\0'
    g=dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=list(range(len(nodes))))],nodes=nodes,meshes=meshes,accessors=acc,bufferViews=bv,buffers=[dict(byteLength=len(bins))])
    j=json.dumps(g,separators=(',',':')).encode(); j+=b' '*((4-len(j)%4)%4)
    with open(path,'wb') as f:
        f.write(struct.pack('<III',0x46546C67,2,12+8+len(j)+8+len(bins))); f.write(struct.pack('<II',len(j),0x4E4F534A)); f.write(j)
        f.write(struct.pack('<II',len(bins),0x004E4942)); f.write(bins)
