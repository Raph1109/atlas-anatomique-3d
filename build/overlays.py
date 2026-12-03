# Surfaces superposées (z-fighting) : une structure « posée » sur une autre (ténia sur côlon, insertion sur os, vaisseau coronaire sur ventricle…)
# reçoit un niveau z ; le moteur l'avance de z × 0,4 mm vers la caméra. Niveaux plafonnés à 3 pour éviter l'effet boule de neige.
import json,sys
M=json.load(open('web/meta.json'))
SKIP={'peau'}  # vaisseaux, nerfs, lymphe contre la peau : ignorés (demande de l'utilisateur)
TABS=['corps','coeur','encephale','oeil','oreille','respiratoire','digestif','urogenital','main','pied']
host={}
for t in TABS:
    f={(a,b):x for a,b,x in json.load(open(f'/tmp/cop_{t}.json'))}
    for (a,b),x in f.items():
        y=f.get((b,a),0)
        if x<0.25 or y>0.6*x: continue          # contact symétrique (bord commun) : pas une superposition
        la,lb=M[a]['layer'],M[b]['layer']
        if lb in SKIP and la in ('arteres','veines','nerfs','lymphatique'): continue
        host.setdefault(a,set()).add(b)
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
