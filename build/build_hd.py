# Writes one GLB per focus tab from the full-quality export (dump_hd/), node names s{id} match meta.json.
import json,sys,os,struct,numpy as np,fast_simplification as fs
HD,TABS,OUT=sys.argv[1],sys.argv[2],sys.argv[3]
BUDGET=int(os.environ.get('BUDGET','1800000'))
T=json.load(open(TABS)); os.makedirs(OUT,exist_ok=True)
CLIP=json.load(open(os.path.join(os.path.dirname(TABS),'tabs_extra.json')))['clip']
sys.path.insert(0,os.path.dirname(__file__)); from holes import HOLES,fill
NAMES=[m['name'] for m in json.load(open(os.path.join(HD,'..','dump','meta.json')))]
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

for k,ids in T.items():
    items=[]
    for i in ids:
        d=np.load(f'{HD}/{i}.npz'); v,t=d['v'],d['t']
        if NAMES[i] in HOLES: v,t,ok=fill(v,t,HOLES[NAMES[i]]); print(' ',NAMES[i],'bouché' if ok else 'PAS TROUVÉ')
        c=CLIP.get(f'{i}:{k}') or CLIP.get(str(i))
        if c:  # structure trop longue : on ne garde que les triangles dont le centre est dans la boîte de l'onglet
            a_,b_=np.array(c[0]),np.array(c[1]); g=v[t].mean(1); keep=np.all((g>=a_)&(g<=b_),1)
            t=t[keep]; u,inv=np.unique(t.ravel(),return_inverse=True); v=v[u]; t=inv.reshape(-1,3)
            if len(t)==0: continue
        items.append([i,v,t])
    tot=sum(len(t) for _,_,t in items)
    if tot>BUDGET:  # on ne réduit que les plus gros maillages
        r=BUDGET/tot
        for it in items:
            n=len(it[2])
            if n>4000:
                v2,t2=fs.simplify(it[1],it[2].astype(np.int32),target_reduction=1-max(r,0.15))
                if len(t2): it[1],it[2]=v2.astype(np.float32),t2
    items=[(i,v,t.astype(np.uint32)) for i,v,t in items]
    write_glb(f'{OUT}/raw_hd_{k}.glb',items); print(k,len(items),sum(len(t) for _,_,t in items))
