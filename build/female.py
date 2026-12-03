# Onglet « Femme » : organes féminins du Human Reference Atlas (HuBMAP/NIH, Visible Human Female, CC BY 4.0).
# Tous les fichiers partagent le même repère (mètres, Y vers le haut, Z vers l'avant, +X = gauche) :
# on les convertit dans le repère Z-Anatomy/Blender (Z vers le haut, -Y vers l'avant) : (x, y, z) -> (x, -z, y).
import json,struct,re,os,sys,numpy as np,fast_simplification as fs,collections
sys.path.insert(0,'build')
SRC='hra'; WEB='web'
FILES=['VH_F_Uterus','VH_F_Ovary_L','VH_F_Ovary_R','VH_F_Fallopian_Tube_L','VH_F_Fallopian_Tube_R','VH_F_Pelvis','VH_F_Urinary_Bladder',
       'VH_F_Ureter_L','VH_F_Ureter_R','VH_F_Kidney_L','VH_F_Kidney_R','3d-vh-f-mammary-gland-l','3d-vh-f-mammary-gland-r','3d-vh-f-skin']
G,U,S,P='genital','urinaire','squelette','peau'
# clé HRA -> (nom anglais, couche, organe, clés de définition par ordre de préférence)
MAP={
 'body_of_uterus':('Body of uterus',G,'Uterus',['Uterus']),'fundus_of_uterus':('Fundus of uterus',G,'Uterus',['Uterus']),
 'cornua':('Horn of uterus',G,'Uterus',['Uterus']),'lower_uterine_segment':('Isthmus of uterus',G,'Uterus',['Uterus']),
 'posterior_wall_of_uterus':('Posterior wall of uterus',G,'Uterus',['Uterus']),'anterior_wall_of_uterus':('Anterior wall of uterus',G,'Uterus',['Uterus']),
 'cervix':('Cervix of uterus',G,'Uterus',['Cervix','Uterus']),'internal_cervical_os':('Internal os of uterus',G,'Uterus',['Cervix','Uterus']),
 'external_cervical_os':('External os of uterus',G,'Uterus',['Cervix','Uterus']),
 'abdominal_ostium_of_uterine_tube':('Uterine ostium of uterine tube',G,'Uterine tube',['Fallopian tube']),
 'left_ovary':('Ovary',G,'Ovary',['Ovary']),'right_ovary':('Ovary',G,'Ovary',['Ovary']),
 'ampulla_of_uterine_tube':('Ampulla of uterine tube',G,'Uterine tube',['Ampulla of uterine tube','Fallopian tube']),
 'isthmus_of_fallopian_tube':('Isthmus of uterine tube',G,'Uterine tube',['Fallopian tube']),
 'fibria_of_uterine_tube':('Fimbriae of uterine tube',G,'Uterine tube',['Fallopian tube']),
 'uterine_tube_infundibulum':('Infundibulum of uterine tube',G,'Uterine tube',['Fallopian tube']),
 'sacrum':('Sacrum',S,'Pelvis',['Sacrum']),'coccyx':('Coccyx',S,'Pelvis',['Coccyx']),'pubis_compact_bone':('Pubis',S,'Pelvis',['Pubis']),
 'ilium_compact_bone':('Ilium',S,'Pelvis',['Ilium']),'ischium_compact_bone':('Ischium',S,'Pelvis',['Ischium']),
 'fundus_of_urinary_bladder_dome':('Apex and body of urinary bladder',U,'Urinary bladder',['Urinary bladder']),
 'fundus_of_urinary_bladder_base':('Fundus of urinary bladder',U,'Urinary bladder',['Urinary bladder']),
 'urinary_bladder_neck_smooth_muscle':('Neck of urinary bladder',U,'Urinary bladder',['Neck of bladder','Urinary bladder']),
 'trigone_of_urinary_bladder':('Trigone of urinary bladder',U,'Urinary bladder',['Trigone of bladder','Urinary bladder']),
 'ureteral_orifice':('Ureteric orifice',U,'Urinary bladder',['Urinary bladder']),
 'minor_calyx':('Minor renal calyces',U,'Kidney',['Renal pelvis','Kidney']),'major_calyx':('Major renal calyces',U,'Kidney',['Renal pelvis','Kidney']),
 'renal_papilla':('Renal papillae',U,'Kidney',['Renal medulla','Kidney']),'renal_pelvis':('Renal pelvis',U,'Kidney',['Renal pelvis']),
 'left_ureter':('Ureter',U,'Ureter',['Ureter']),'right_ureter':('Ureter',U,'Ureter',['Ureter']),
 'kidney_capsule':('Fibrous capsule of kidney',U,'Kidney',['Kidney']),'hilum_of_kidney':('Renal sinus',U,'Kidney',['Hilum of kidney','Kidney']),
 'renal_pyramid':('Renal pyramids',U,'Kidney',['Renal medulla','Kidney']),'renal_column':('Renal columns',U,'Kidney',['Renal column','Kidney']),
 'outer_cortex_of_kidney':('Renal cortex',U,'Kidney',['Renal cortex','Kidney']),
 'fat':('Adipose tissue of breast',G,'Breast',['Mammary gland']),'areolar_tubercles':('Areolar glands',G,'Breast',['Areolar gland','Areola']),
 'nipple':('Nipple',G,'Breast',['Nipple']),'areola':('Areola',G,'Breast',['Areola']),'mammary_lobes':('Lobes of mammary gland',G,'Breast',['Mammary gland']),
 'main_lactiferous_ducts':('Lactiferous ducts',G,'Breast',['Lactiferous duct','Mammary gland']),
 'main_lactiferous_sinuses':('Lactiferous sinuses',G,'Breast',['Lactiferous duct','Mammary gland']),
 'suspensory_ligaments':('Suspensory ligaments of breast',G,'Breast',['Mammary gland']),
 'skin':('Skin (female)',P,'Skin',['Skin']),
}
def load(p):
    b=open(p,'rb').read(); jl=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+jl]); return j,b[20+jl+8:]
def acc(j,bn,i):
    a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]; off=bv.get('byteOffset',0)+a.get('byteOffset',0)
    n={'SCALAR':1,'VEC3':3}[a['type']]; dt={5126:np.float32,5125:np.uint32,5123:np.uint16,5121:np.uint8}[a['componentType']]
    st=bv.get('byteStride',0); sz=np.dtype(dt).itemsize
    if st and st!=n*sz:
        raw=np.frombuffer(bn,np.uint8,a['count']*st,off).reshape(a['count'],st)[:,:n*sz].copy(); return raw.view(dt).reshape(a['count'],n)
    return np.frombuffer(bn,dt,a['count']*n,off).reshape(a['count'],n)
groups=collections.defaultdict(lambda:[[],[]])  # (clé, côté) -> sommets, triangles
for f in FILES:
    j,bn=load(f'{SRC}/{f}.glb')
    for nd in j['nodes']:
        if 'mesh' not in nd: continue
        assert not any(k in nd for k in ('matrix','translation','rotation','scale')),nd
        raw=re.sub(r'^VH_F_','',nd['name']); m=re.match(r'(.*?)_(L|R)(_[a-z])?$',raw)
        key,side=(m.group(1),m.group(2).lower()) if m else (raw,'')
        if key in ('left_ovary','left_ureter'): side='l'
        if key in ('right_ovary','right_ureter'): side='r'
        if key not in MAP: continue  # os spongieux : caché à l'intérieur de l'os compact
        for pr in j['meshes'][nd['mesh']]['primitives']:
            v=acc(j,bn,pr['attributes']['POSITION']).astype(np.float32); t=acc(j,bn,pr['indices']).reshape(-1,3).astype(np.int64)
            v=np.stack([v[:,0],-v[:,2],v[:,1]],1)
            g=groups[(key,side)]; base=sum(len(x) for x in g[0]); g[0].append(v); g[1].append(t+base)
# --- noms latins / français (Terminologia Anatomica 2)
ta={}
for line in open('/home/user/z-anatomy/models-of-human-anatomy/TA2.csv',encoding='utf-8-sig'):
    r=line.strip().strip('"').split(';')
    if len(r)>=4 and r[1]: ta.setdefault(r[1].strip().lower(),(r[2].strip(),r[3].strip()))
TA_ALIAS={'renal pyramids':'renal pyramids','minor renal calyces':'minor calices','major renal calyces':'major calices','renal papillae':'renal papilla',
  'lactiferous ducts':'lactiferous duct','lactiferous sinuses':'lactiferous sinus','areolar glands':'areolar glands','renal columns':'renal columns',
  'apex and body of urinary bladder':'body of bladder','fundus of urinary bladder':'fundus of bladder','neck of urinary bladder':'neck of bladder',
  'trigone of urinary bladder':'trigone of bladder','ureteric orifice':'ureteric orifice','horn of uterus':'horn of uterus','skin (female)':'skin',
  'adipose tissue of breast':'fatty tissue of breast','lobes of mammary gland':'lobes of mammary gland','suspensory ligaments of breast':'suspensory ligaments of breast',
  'uterine ostium of uterine tube':'uterine ostium of uterine tube','fibrous capsule of kidney':'fibrous capsule of kidney'}
MANUAL={'anterior wall of uterus':('Paries anterior uteri',"Paroi antérieure de l'utérus"),'posterior wall of uterus':('Paries posterior uteri',"Paroi postérieure de l'utérus"),
  'horn of uterus':('Cornu uteri','Corne utérine'),'adipose tissue of breast':('Corpus adiposum mammae','Tissu adipeux du sein'),'skin (female)':('Cutis','Peau')}
def lookup(n):
    k=n.lower()
    if k in MANUAL: return MANUAL[k]
    for c in (TA_ALIAS.get(k,k),k,re.sub(r's$','',k),k.replace('calyces','calices')):
        if c in ta: return ta[c]
    return ('','')
META=json.load(open(f'{WEB}/meta.json')); META=[m for m in META if not m.get('tab')]  # relance propre
D=json.load(open(f'{WEB}/defs.json')); RAW=json.load(open('dump/defs.json'))
def clean_def(s):
    s=s.strip(); return re.sub(r'^[^\n]*\n+','',s,count=1).strip() if s.split('\n')[0].isupper() else s
from build_glb import write_glb
items=[]; miss=collections.Counter()
for (key,side),(vs,ts) in sorted(groups.items()):
    v=np.vstack(vs); t=np.vstack(ts).astype(np.int32); n=len(t)
    cap=60000 if key=='skin' else 40000
    if n>cap:
        v2,t2=fs.simplify(v,t,target_reduction=1-cap/n)
        if len(t2): v,t=v2.astype(np.float32),t2
    en,layer,organ,dks=MAP[key]; la,fr=lookup(en)
    if not fr: miss[en]+=1
    dk=next((k for k in dks if k in RAW),None)
    if dk: D.setdefault(dk,clean_def(RAW[dk]))
    rec=dict(id=len(META),en=en,la=la,fr=fr,side=side,layer=layer,path=['Female anatomy (Human Reference Atlas)',organ],color=[.8,.8,.8],def_=dk,tris=int(len(t)),tab='femme')
    META.append(rec); items.append((rec['id'],v,t.astype(np.uint32)))
print('sans nom FR :',dict(miss)); print('structures',len(items),'triangles',sum(len(t) for _,_,t in items))
write_glb('raw_hd/raw_hd_femme.glb',items)
json.dump(META,open(f'{WEB}/meta.json','w'),ensure_ascii=False,separators=(',',':'))
json.dump(D,open(f'{WEB}/defs.json','w'),ensure_ascii=False,separators=(',',':'))
