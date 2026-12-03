# Surfaces superposées (z-fighting) : une structure « posée » sur une autre (ténia sur côlon, insertion sur os, vaisseau coronaire sur ventricle…)
# reçoit un niveau z ; le moteur l'avance de z × 0,4 mm vers la caméra. Niveaux plafonnés à 3 pour éviter l'effet boule de neige.
import json,sys
M=json.load(open('web/meta.json'))
SKIP={'peau'}  # vaisseaux, nerfs, lymphe contre la peau : ignorés (demande de l'utilisateur)
TABS=['corps','coeur','encephale','oeil','oreille','respiratoire','digestif','urogenital','main','pied','femme']
host={}
import re
def flip(a,b):
    # La règle « la petite structure posée sur la grande passe devant » est fausse quand la grande est une enveloppe
    # ou qu'elle est anatomiquement plus superficielle. Ces cas sont inversés (vérifiés un par un dans la liste des paires).
    A,B=M[a],M[b]; la,lb=A['layer'],B['layer']; ea,eb=A['en'].lower(),B['en'].lower()
    if re.search(r'pleura|pericard|omentum|^meso|dura|mater\b',eb): return True            # séreuses et méninges par-dessus
    # insertion ↔ muscle : non inversé (même couleur, et ça créerait une cascade muscle → nerf → vaisseau)
    if (la,lb)==('squelette','muscles'): return True                                     # pisiforme dans le tendon, cartilage costal sous le pectoral
    if la=='squelette' and lb in('articulations','digestif'): return True                # capsule, muqueuse pharyngée par-dessus l'os/cartilage
    if la in('muscles','insertions','articulations') and lb=='fascias' and 'subcutaneous' not in ea: return True
    if eb=='hairs of head': return True                                                  # cheveux par-dessus la peau
    if re.search(r'tooth|incisor|canine|premolar|cells of ethmoid',ea): return True       # racines dans l'os alvéolaire
    if re.search(r'meniscus|fat pad',ea) and 'capsule' in eb: return True              # intra-capsulaire
    if 'segment of liver' in ea and eb=='liver': return True                             # le foie entier recouvre ses segments
    if ea=='anterior chamber of eyeball' and eb=='cornea': return True
    if ea=='zonular fibres' and eb=='iris': return True
    if re.search(r'renal sinus|renal columns',ea) and re.search(r'capsule|cortex',eb): return True
    return False
for t in TABS:
    f={(a,b):x for a,b,x in json.load(open(f'/tmp/cop_{t}.json'))}
    for (a,b),x in f.items():
        y=f.get((b,a),0)
        if x<0.25 or y>0.6*x: continue          # contact symétrique (bord commun) : pas une superposition
        la,lb=M[a]['layer'],M[b]['layer']
        if lb in SKIP and la in ('arteres','veines','nerfs','lymphatique'): continue
        if flip(a,b): a,b=b,a   # l'enveloppe ou la structure superficielle passe devant
        host.setdefault(a,set()).add(b)
# Tout recouvre ses parties : le foie entier passe devant tous ses segments (même ceux sous le seuil de détection).
for w in [m['id'] for m in M if m['en']=='Liver']:
    host.setdefault(w,set()).update(m['id'] for m in M if 'segment of liver' in m['en'].lower())
lvl={}
def L(a,stack=()):
    if a in lvl: return lvl[a]
    if a not in host or a in stack: return 0
    v=min(3,1+max((L(b,stack+(a,)) for b in host[a]),default=0)); lvl[a]=v; return v
for a in host: L(a)
for m in M: m.pop('z',None)
for a,v in lvl.items(): M[a]['z']=v
json.dump(M,open('web/meta.json','w'),ensure_ascii=False,separators=(',',':'))
import collections; print('niveaux',collections.Counter(lvl.values()))
