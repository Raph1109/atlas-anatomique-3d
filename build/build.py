# Decimate each structure, group them into display layers, write one GLB per layer + metadata (names EN/LA/FR, path, color).
import json,sys,os,struct,csv,re,collections,numpy as np,fast_simplification as fs
DUMP,OUT,TA=sys.argv[1],sys.argv[2],sys.argv[3]
os.makedirs(OUT+'/models',exist_ok=True)
meta=json.load(open(DUMP+'/meta.json')); defs=json.load(open(DUMP+'/defs.json'))
CAP=int(os.environ.get('CAP','9000')); RATIO=float(os.environ.get('RATIO','0.5')); MINT=1200
def layer(m):
    c=m['col'][:1]; p=m['path']+['','','']
    if c=='1': return 'squelette'
    if c=='2': return 'insertions'
    if c=='3': return 'articulations'
    if c=='4': return 'fascias' if p[0]=='Fasciae' else 'muscles'
    if c=='5':
        if p[1] in ('Heart',) or 'heart' in p[2].lower(): return 'coeur'
        return 'arteres' if p[0]=='Arterial system' else 'veines'
    if c=='6': return 'lymphatique'
    if c=='7': return {'Central nervous system':'snc','Peripheral nervous system':'nerfs','Sense organs':'sens'}.get(p[1],'snc')
    if c=='8': return {'Digestive system':'digestif','Respiratory system':'respiratoire','Genital systems':'genital','Endocrine glands':'endocrine','Urinary system':'urinaire'}.get(p[1],'cavites')
    if c=='9': return 'peau'
# --- Terminologia Anatomica 2 (EN -> LA, FR)
ta={}
for line in open(TA,encoding='utf-8-sig'):
    r=line.strip().strip('"').split(';')
    if len(r)>=4 and r[1]: ta.setdefault(r[1].strip().lower(),(r[2].strip(),r[3].strip()))
def clean(n):
    n=n.strip().rstrip('.')
    return n[1:-1] if n.startswith('(') and n.endswith(')') else n
def lookup(n):
    k=clean(n).lower()
    for cand in (k, k.replace(' muscles',' muscle'), re.sub(r's$','',k), k.replace('set of ',''), k+' muscle', re.sub(r' of (left|right) ',' of ',k)):
        if cand in ta: return ta[cand]
    return ('','')
layers=collections.defaultdict(list); out=[]; hit=0; tot=0
for m in meta:
    d=np.load(f"{DUMP}/{m['i']}.npz"); v,t=d['v'],d['t']
    n=len(t); target=n if n<=MINT else max(MINT,min(CAP,int(n*RATIO)))
    if target<n:
        try:
            v2,t2=fs.simplify(v,t.astype(np.int32),target_reduction=1-target/n)
            if len(t2)>0: v,t=v2.astype(np.float32),t2
        except Exception as e: print('simplify fail',m['obj'],e)
    L=layer(m); la,fr=lookup(m['name']); hit+=bool(fr); tot+=1
    nm=clean(m['name'])
    dk=m['name'] if m['name'] in defs else (nm if nm in defs else None)
    rec=dict(id=len(out),en=nm,la=la,fr=fr,side=m['side'] if m['side'] in('l','r') else '',layer=L,path=m['path'],
             color=[round(x,3) for x in m['color']],def_=dk,tris=int(len(t)))
    out.append(rec); layers[L].append((rec['id'],v,t.astype(np.uint32)))
print('TA match',hit,tot)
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
for L,items in layers.items():
    write_glb(f'raw/raw_{L}.glb',items); print(L,len(items),sum(len(t) for _,_,t in items))
json.dump(out,open(OUT+'/meta.json','w'),ensure_ascii=False,separators=(',',':'))
# definitions: strip heading, keep only those used
used={r['def_'] for r in out if r['def_']}
D={}
for k in used:
    s=defs[k].strip(); s=re.sub(r'^[^\n]*\n+','',s,count=1).strip() if s.split('\n')[0].isupper() else s
    D[k]=s
json.dump(D,open(OUT+'/defs.json','w'),ensure_ascii=False,separators=(',',':'))
