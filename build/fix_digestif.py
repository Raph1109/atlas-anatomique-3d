# Refait la couche « digestif » du corps entier avec l'estomac refermé (mêmes réglages que build.py).
import json,sys,os,struct,numpy as np,fast_simplification as fs
sys.path.insert(0,'build'); from holes import HOLES,fill
src=open('build/build.py').read(); a=src.index('def write_glb'); b=src.index('for L,items in layers.items()'); exec(src[a:b])
W=json.load(open('web/meta.json')); D=json.load(open('dump/meta.json'))
CAP,RATIO,MINT=16000,0.65,1200
items=[]
for m in W:
    if m['layer']!='digestif': continue
    d=np.load(f"dump/{m['id']}.npz"); v,t=d['v'],d['t']; n=len(t)
    target=n if n<=MINT else max(MINT,min(CAP,int(n*RATIO)))
    if target<n:
        v2,t2=fs.simplify(v,t.astype(np.int32),target_reduction=1-target/n)
        if len(t2): v,t=v2.astype(np.float32),t2
    nm=D[m['id']]['name']
    if nm in HOLES: v,t,ok=fill(v,t,HOLES[nm]); print(nm,'bouché' if ok else 'PAS TROUVÉ')
    items.append((m['id'],v,t.astype(np.uint32)))
write_glb('raw/raw_digestif.glb',items); print(len(items))
