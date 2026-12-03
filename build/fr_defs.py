# Associe les définitions françaises (Wikipédia FR, dossier DefinitionsFR de l'app Unity Z-Anatomy) aux structures.
import os,json,sys
A,WEB=sys.argv[1],sys.argv[2]
fr={}
for f in os.listdir(A):
    if not f.endswith('-FR.txt'): continue
    s=open(os.path.join(A,f),encoding='utf-8',errors='replace').read().strip()
    lines=s.split('\n')
    if lines and lines[0].strip().isupper(): s='\n'.join(lines[1:]).strip()
    fr[f[:-7]]=s
m=json.load(open(WEB+'/meta.json')); used={}
for x in m:
    for k in (x['def_'], x['en'], '('+x['en']+')'):
        if k and k in fr: x['fr_def']=k; used[k]=fr[k]; break
json.dump(m,open(WEB+'/meta.json','w'),ensure_ascii=False,separators=(',',':'))
json.dump(used,open(WEB+'/defs_fr.json','w'),ensure_ascii=False,separators=(',',':'))
