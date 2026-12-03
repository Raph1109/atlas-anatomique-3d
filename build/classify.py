import csv,os,collections,json,sys
D=sys.argv[1]
rows=list(csv.reader(open(D+'/conventional_part_of.txt'),delimiter='\t'))[1:]
parent=collections.defaultdict(set)
names={}
for r in list(csv.reader(open(D+'/parts_list_e.txt'),delimiter='\t'))[1:]: names[r[0]]=r[1]
for p,pn,c,cn in rows: parent[c].add(p); names[p]=pn; names[c]=cn
def anc(x):
    seen=set(); st=[x]
    while st:
        y=st.pop()
        for p in parent[y]:
            if p not in seen: seen.add(p); st.append(p)
    return seen
SYS={'FMA72979':'peau','FMA7161':'cardio','FMA74594':'lymph','FMA7157':'nerveux','FMA9668':'endocrine','FMA78499':'sens',
     'FMA7159':'urinaire','FMA7160':'genital','FMA7158':'respiratoire','FMA7152':'digestif','FMA23881':'squelette','FMA72954':'muscles'}
order=['peau','lymph','endocrine','sens','urinaire','genital','cardio','nerveux','respiratoire','digestif','squelette','muscles']
out={}
for f in sorted(os.listdir(D+'/stl')):
    i=f[:-4]; a=anc(i)|{i}; n=names.get(i,i).lower()
    s={SYS[x] for x in SYS if x in a}
    sysn=next((o for o in order if o in s),'autre')
    if any(k in n for k in ['cartilage','bone','vertebra','rib','skull','sternum','tooth']) and 'muscle' not in n: 
        if sysn in('respiratoire','digestif','muscles'): sysn='squelette'
    if 'ligament' in n or 'disk' in n or 'meniscus' in n: sysn='squelette'
    if sysn=='cardio':
        sysn='veines' if ('vein' in n or 'vena' in n or 'sinus' in n) else ('arteres' if ('arter' in n or 'aorta' in n or 'trunk' in n or 'arch' in n) else 'coeur')
    out[i]={'name':names.get(i,i),'sys':sysn,'bytes':os.path.getsize(D+'/stl/'+f)}
json.dump(out,open('/home/user/atlas/build/parts.json','w'),indent=0)
c=collections.Counter(v['sys'] for v in out.values())
mb=collections.Counter(); [mb.update({v['sys']:v['bytes']/1e6}) for v in out.values()]
for k in c: print(k,c[k],round(mb[k]),'MB')
