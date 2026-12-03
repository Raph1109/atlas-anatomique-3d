# Corrections manuelles de structures mal nommées dans la source (« ???????? », « ?x »).
import json,sys
WEB=sys.argv[1]
W=json.load(open(f'{WEB}/meta.json')); D=json.load(open(f'{WEB}/defs.json')); C=json.load(open(f'{WEB}/defs_fr_claude.json'))
FIX={
 # Sous « Coronary sinus » ; sa boîte englobante épouse la face antérieure du ventricule droit.
 '????????':('Anterior cardiac veins','Venae anteriores cordis','Veines cardiaques antérieures',
   "The anterior cardiac veins (anterior veins of the right ventricle) are small veins that drain the anterior surface of the right ventricle. Unlike most cardiac veins, they do not join the coronary sinus: they cross the right coronary sulcus and open directly into the right atrium.",
   "Les veines cardiaques antérieures (veines antérieures du ventricule droit) sont de petites veines qui drainent la face antérieure du ventricule droit. Contrairement à la plupart des veines du cœur, elles ne rejoignent pas le sinus coronaire : elles croisent le sillon coronaire droit et s'ouvrent directement dans l'atrium droit."),
 # Enfant de « Artery of pterygoid canal » ; la seule branche nommée par la TA est la branche pharyngée.
 '?x':('Pharyngeal branch of artery of pterygoid canal','Ramus pharyngeus arteriae canalis pterygoidei',"Branche pharyngée de l'artère du canal ptérygoïdien",
   "Small branch of the artery of the pterygoid canal that supplies the mucosa of the roof of the nasopharynx and the region of the auditory tube.",
   "Petite branche de l'artère du canal ptérygoïdien qui irrigue la muqueuse du toit du nasopharynx et la région de la trompe auditive."),
}
n=0
for m in W:
    f=FIX.get(m['en'])
    if not f: continue
    m['en'],m['la'],m['fr'],en,fr=f; m['def_']=m['en']; D[m['en']]=en; C[m['en']]=fr; m.pop('fr_def',None); n+=1
json.dump(W,open(f'{WEB}/meta.json','w'),ensure_ascii=False,separators=(',',':'))
json.dump(D,open(f'{WEB}/defs.json','w'),ensure_ascii=False,separators=(',',':'))
json.dump(C,open(f'{WEB}/defs_fr_claude.json','w'),ensure_ascii=False)
print('patched',n)
