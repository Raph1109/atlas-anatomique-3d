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
def sel(f): return [m['id'] for m in W if f(m)]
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
for k,v in T.items():
    T[k]=sorted(set(v)); print(k,len(T[k]),sum(W[i]['tris'] for i in T[k]))
json.dump(T,open(f'{WEB}/../build/tabs.json','w'))
