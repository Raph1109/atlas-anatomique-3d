# Choisit les structures de chaque onglet « focus » (par couche, chemin, nom et boîte spatiale).
import json,re,sys,numpy as np
DUMP,WEB=sys.argv[1],sys.argv[2]
W=json.load(open(f'{WEB}/meta.json')); D=json.load(open(f'{DUMP}/meta.json'))
BB=[]
for m in D:
    v=np.load(f"{DUMP}/{m['i']}.npz")['v']; BB.append((v.min(0),v.max(0)))
def ctr(i): a,b=BB[i]; return (a+b)/2
def box(ids,pad=0.0):
    a=np.min([BB[i][0] for i in ids],0); b=np.max([BB[i][1] for i in ids],0); p=(b-a)*pad; return a-p,b+p
def inside(i,bx,full=False):
    a,b=bx
    if full: return bool(np.all(BB[i][0]>=a) and np.all(BB[i][1]<=b))
    c=ctr(i); return bool(np.all(c>=a) and np.all(c<=b))
P=lambda m:' / '.join(m['path']); N=lambda m:m['en'].lower()
VASC={'arteres','veines','nerfs'}
def sel(f): return [m['id'] for m in W if not m.get('tab') and f(m)]
T={}
# Cœur : couche cœur + vaisseaux/nerfs dont le centre est dans la boîte du cœur élargie
heart=sel(lambda m:m['layer']=='coeur'); hb=box(heart,0.35)
T['coeur']=heart+sel(lambda m:m['layer'] in VASC and inside(m['id'],hb,True) and not re.search(r'intercostal|hepatic|internal thoracic|azygos|phrenic',N(m)))
# Encéphale : encéphale + méninges (sans moelle) + vaisseaux et nerfs crâniens entièrement dans la boîte
br=sel(lambda m:m['layer']=='snc' and m['path'][2:3]!=['Spinal cord'])
core=[i for i in sel(lambda m:m['layer']=='snc' and m['path'][2:3]==['Brain']) if BB[i][1][2]-BB[i][0][2]<0.2]
bb=box(core,0.08); br=[i for i in br if inside(i,bb,True)]
T['encephale']=br+sel(lambda m:m['layer'] in ('arteres','veines','nerfs') and inside(m['id'],bb,True))
# Œil (droit) : globe, annexes, muscles extra-oculaires, nerfs et vaisseaux de l'orbite (par nom)
R=lambda m:m['side']=='r' or (m['side']=='' and ctr(m['id'])[0]<0)
EYE=r'rectus muscle|superior oblique|inferior oblique|levator palpebrae|optic nerve|ophthalmic|ciliary|lacrimal|oculomotor|trochlear nerve|abducent|central retinal|trochlea of superior|annular tendon|eyelid|conjunctiv'
T['oeil']=sel(lambda m:R(m) and not re.search(r'orbicularis|tarsus',N(m)) and (('Eye' in m['path']) or (re.search(EYE,N(m)) and m['layer'] in ('muscles','nerfs','arteres','veines','sens'))) and not re.search(r'rectus (abdominis|femoris|capitis|thoracis)',N(m)))
# Oreille (droite) : oreille externe (cartilage), moyenne (osselets, muscles), interne, nerf VIII
EAR=r'malleus|incus|stapes|stapedius|tensor tympani|tympan|cochle|vestibul|semicircular|auditory|auricular cartilage|auricle|helix|tragus|lobule of auricle|external acoustic|ossic|facial nerve|concha of auricle|cavity of concha|cymba|antihelix|antitragus|notch of auricle|apex of auricle|eminentia conchae'
T['oreille']=sel(lambda m:R(m) and (('Ear' in m['path']) or 'Auditory ossicles' in m['path'] or re.search(EAR,N(m))) and m['layer'] not in ('snc','arteres','veines','fascias') and not re.search(r'auricular (muscle|nerve|artery|vein)|vestibular fold|vestibule of (mouth|vagina|nose)|auricularis',N(m)))
T['respiratoire']=sel(lambda m:m['layer']=='respiratoire' or ('Laryngeal cartilages' in m['path'] or 'Nasal cartilages' in m['path']) or re.search(r'pulmonary|bronchial|lobar|segmental artery|segmental vein',N(m)) and m['layer'] in ('arteres','veines'))
DIGV=r'coeliac|celiac|mesenteric|portal|splenic|(?<!epi)gastric|gastro-omental|gastroepiploic|pancreaticoduodenal|colic|jejunal|ileal|sigmoid (artery|arteries|vein)|rectal|cystic|appendicular|hepatic (artery|portal|proper)|common hepatic|gastroduodenal|oesophageal|esophageal'
T['digestif']=sel(lambda m:m['layer']=='digestif' or (m['layer'] in ('arteres','veines') and re.search(DIGV,N(m)) and not re.search(r'intercostal|suprarenal',N(m))) or N(m)=='spleen')
UGV=r'renal|testicular|ovarian|penis|penile|pudendal|vesical|prostatic|deferential|cremaster|obturator|iliac'
UGB=r'^hip bone|^sacrum|^coccyx|pubic symphysis|interpubic disc|pubic ligament|sacrotuberous|sacrospinous|obturator membrane'
T['urogenital']=sel(lambda m:m['layer'] in ('urinaire','genital') or (m['layer'] in ('arteres','veines','nerfs','lymphatique') and re.search(UGV,N(m)) and not re.search(r'suprarenal|circumflex iliac|iliac crest|iliacus|external iliac nodes',N(m)))
   or N(m)=='suprarenal gland' or (m['layer'] in ('muscles',) and any(x in m['path'] for x in ('Levator ani','Pelvic diaphragm','Perineal muscles')))
   or (m['layer'] in ('squelette','articulations') and re.search(UGB,N(m))))
# Main et pied (droits) : tout le locomoteur + vaisseaux + nerfs dont le centre est dans la boîte des os
def limb(word):
    bones=sel(lambda m:m['layer']=='squelette' and m['side']=='r' and re.search(word,N(m)))
    lb=box(bones,0.06)
    return sel(lambda m:m['layer'] in ('squelette','articulations','muscles','fascias','arteres','veines','nerfs','peau_') and (m['side'] in ('r','')) and inside(m['id'],lb))
T['main']=limb(r'^(?!.*foot).*(phalanx of .*hand|metacarpal|scaphoid|lunate|triquetr|pisiform|trapezium|trapezoid|capitate|hamate)')
T['pied']=limb(r'(phalanx of .*foot|metatarsal|^talus|calcaneus|navicular bone$|cuboid|cuneiform)')

# ---------- Révision (validée par l'utilisateur) ----------
EN=lambda *names:[m['id'] for m in W if not m.get('tab') and m['en'] in names]
RX=lambda rx,layers=None:[m['id'] for m in W if not m.get('tab') and re.search(rx,m['en'],re.I) and (layers is None or m['layer'] in layers)]
CLIP={}; VIEWS={}; OPT={}
def vin(i,bx):  # fraction des sommets dans la boîte
    v=np.load(f"{DUMP}/{i}.npz")['v']; a,b=bx; return float(np.mean(np.all((v>=a)&(v<=b),1)))
# Cœur : retirer l'artère qui flotte ; ajouter arc aortique, VCI thoracique, artère marginale
T['coeur']=[i for i in T['coeur'] if W[i]['en']!='Medial basal segmental artery of right lung']+EN('Aortic arch','Inferior vena cava (thoracic part)')
# Respiratoire
T['respiratoire']+=EN('Inferior nasal concha bone','Sinus of frontal bone','Sinus of sphenoid bone','Superior tracheobronchial nodes','Inferior tracheobronchial nodes')
T['respiratoire']+=[i for i in EN('Diaphragm') if W[i]['layer']=='muscles']
T['respiratoire']+=RX(r'lingular (artery|vein)|^lingular vein|vein of (left|right) lung',('arteres','veines'))
opt=EN('Pleura','Hyoid bone','Lateral crico-arytenoid muscle','Posterior crico-arytenoid muscle','External part of thyro-arytenoid muscle','Thyro-epiglottic part of thyro-arytenoid muscle',
       'Oblique part of cricothyroid muscle','Straight part of cricothyroid muscle','Transverse arytenoid muscle','Ary-epiglottic part of oblique arytenoid muscle',
       'Lateral thyrohyoid ligament','Median thyrohyoid ligament','Median cricothyroid ligament')
opt=[i for i in opt if W[i]['layer']!='insertions']; T['respiratoire']+=opt; OPT['respiratoire']=EN('Pleura')  # seule la plèvre est optionnelle
# Digestif
T['digestif']+=RX(r'incisor|canine$|premolar|molar tooth',('squelette',))+EN('Superior pharyngeal constrictor','Middle pharyngeal constrictor','Inferior pharyngeal constrictor',
    'Palatine tonsil','Hepatic veins','Greater omentum','Lesser omentum','Mesocolon','Marginal artery')  # artère marginale du côlon (Drummond)+[i for i in EN('External anal sphincter') if W[i]['layer']=='muscles']
# Encéphale : hypothalamus, hypophyse, VII, IX, XII ; X et XI coupés à la limite de l'onglet
T['encephale']+=EN('Hypothalamus','Adenohypophysis','Neurohypophysis','Facial nerve (VII)','Glossopharyngeal nerve (IX)','Hypoglossal nerve (XII)','Vagus nerve (X)','Accessory nerve (XI)')
ebx=box(T['encephale'],0.0)
# Hypothalamus : quelques sommets parasites ~45 cm plus bas dans la source → on le coupe à sa boîte robuste (centiles 1–99)
for i in EN('Hypothalamus'):
    v=np.load(f"{DUMP}/{i}.npz")['v']; lo,hi=np.percentile(v,1,0)-0.01,np.percentile(v,99,0)+0.01
    CLIP[str(i)]=[lo.tolist(),hi.tolist()]; BB[i]=(lo,hi)
snc_bx=box([i for i in T['encephale'] if W[i]['layer']=='snc'],0.03)
for i in EN('Vagus nerve (X)','Accessory nerve (XI)','Glossopharyngeal nerve (IX)','Hypoglossal nerve (XII)'):
    CLIP[str(i)]=[x.tolist() for x in snc_bx]
for i in EN('Facial nerve (VII)'): CLIP[str(i)]=[x.tolist() for x in box(core,0.08)]  # VII : ses branches faciales vont dans la vue « face »   # nerfs crâniens bas : seulement leur trajet dans la boîte de l'encéphale
# Œil (droit) : tarses, nerf abducens
T['oeil']+=[i for i in EN('Superior tarsus','Inferior tarsus','Abducens nerve (VI)') if R(W[i])]
# Urinaire et génital : aorte abdominale, VCI abdominale, artères surrénales
T['urogenital']+=EN('Abdominal aorta','Inferior vena cava (abdominal part)')+[i for i in RX(r'suprarenal artery',('arteres',))]
# Main et pied : structures longues qui entrent dans la région → incluses, coupées à la boîte
for k,word in (('main',r'^(?!.*foot).*(phalanx of .*hand|metacarpal|scaphoid|lunate|triquetr|pisiform|trapezium|trapezoid|capitate|hamate)'),('pied',r'(phalanx of .*foot|metatarsal|^talus|calcaneus|navicular bone$|cuboid|cuneiform)')):
    bones=sel(lambda m,word=word:m['layer']=='squelette' and m['side']=='r' and re.search(word,N(m))); lb=box(bones,0.06)
    have=set(T[k])
    for m in W:
        if m.get('tab') or m['id'] in have or m['side'] not in ('r','') or m['layer'] not in ('muscles','fascias','arteres','veines','nerfs'): continue
        a,b=BB[m['id']]
        if np.any(b<lb[0]) or np.any(a>lb[1]): continue
        f=vin(m['id'],lb)
        if f>=0.03: T[k].append(m['id']); CLIP[str(m['id'])+':'+k]=[x.tolist() for x in lb]
# Vues par onglet
zc=lambda i:ctr(i)[2]
crico=[i for i in EN('Cricoid cartilage')]; zcr=min(BB[i][0][2] for i in crico)
VIEWS['respiratoire']={'sup':[i for i in T['respiratoire'] if zc(i)>zcr],'inf':[i for i in T['respiratoire'] if zc(i)<=zcr or W[i]['en'] in ('Pleura','Diaphragm')]}
VIEWS['digestif']={'oral':[i for i in T['digestif'] if zc(i)>zcr],'tube':[i for i in T['digestif'] if zc(i)<=zcr]}
ca,cb=box([i for i in T['encephale'] if W[i]['layer']=='snc'],0.02)
intra=lambda i:bool(np.all(ctr(i)>=ca) and np.all(ctr(i)<=cb)) and not re.search(r'ophthalmic|ciliary|retinal|lacrimal|ethmoidal|supra-?orbital|supratrochlear|^angular (artery|vein)|labial|facial|buccal|palatine|alveolar|infra-orbital|nasal|septal|temporal (artery|veins)|superficial temporal|deep temporal|maxillary|mandibular|chorda|pterygoid|^occipital (artery|vein)|auricular|retromandibular|lingual',N(W[i]))

FACE_N=r'trigeminal nerve \(v\)|facial nerve \(vii\)'
VIEWS['encephale']={'intra':[i for i in T['encephale'] if (W[i]['layer']=='snc' or intra(i) or str(i) in CLIP) and not re.search(FACE_N,N(W[i]))],'face':[]}
VIEWS['encephale']['face']=[i for i in T['encephale'] if i not in set(VIEWS['encephale']['intra'])]
json.dump(dict(clip=CLIP,views={k:{g:sorted(set(v)) for g,v in d.items()} for k,d in VIEWS.items()},opt=OPT),open(f'{WEB}/../build/tabs_extra.json','w'))
for k,d in VIEWS.items(): print('vues',k,{g:len(set(v)) for g,v in d.items()})
print('clip',len(CLIP))
for k,v in T.items():
    T[k]=sorted(set(v)); print(k,len(T[k]),sum(W[i]['tris'] for i in T[k]))
json.dump(T,open(f'{WEB}/../build/tabs.json','w'))
