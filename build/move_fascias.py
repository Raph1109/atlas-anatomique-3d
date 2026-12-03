# Déplace aponévroses, rétinaculums, tractus iliotibial, ligne blanche et gaines tendineuses de la couche « muscles » vers « fascias ».
import json,struct,re,sys,numpy as np
sys.path.insert(0,'build'); from build_glb import write_glb
M=json.load(open('web/meta.json'))
RX=r'sheath|iliotibial|patellar retinac|aponeuros|linea alba'
mv={m['id'] for m in M if m['layer']=='muscles' and re.search(RX,m['en'],re.I)}
def read(p):
    b=open(p,'rb').read(); jl=struct.unpack('<I',b[12:16])[0]; g=json.loads(b[20:20+jl]); bin_=b[20+jl+8:]
    out=[]
    for n in g['nodes']:
        pr=g['meshes'][n['mesh']]['primitives'][0]; a=g['accessors'][pr['attributes']['POSITION']]; bv=g['bufferViews'][a['bufferView']]
        v=np.frombuffer(bin_,np.float32,a['count']*3,bv['byteOffset']).reshape(-1,3)
        ia=g['accessors'][pr['indices']]; ib=g['bufferViews'][ia['bufferView']]; dt=np.uint32 if ia['componentType']==5125 else np.uint16
        t=np.frombuffer(bin_,dt,ia['count'],ib['byteOffset']).reshape(-1,3).astype(np.uint32)
        out.append((int(n['name'][1:]),v,t))
    return out
mu=read('raw/raw_muscles.glb'); fa=read('raw/raw_fascias.glb')
fa=[x for x in fa]+[x for x in mu if x[0] in mv]; mu=[x for x in mu if x[0] not in mv]
write_glb('raw/raw_muscles.glb',mu); write_glb('raw/raw_fascias.glb',fa)
for m in M:
    if m['id'] in mv: m['layer']='fascias'
json.dump(M,open('web/meta.json','w'),ensure_ascii=False,separators=(',',':'))
print('moved',len(mv),'muscles',len(mu),'fascias',len(fa))
