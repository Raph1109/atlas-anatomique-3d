# Bouche un trou parasite dans un maillage : la boucle de bord dont le centre est le plus proche de `near`
# (l'estomac de la source a une ouverture sur sa face antérieure, en plus du cardia et du pylore).
import numpy as np,collections
HOLES={'Stomach':(0.060,-0.081,1.152)}  # la muqueuse, à l'intérieur, devient invisible une fois la paroi fermée
def fill(v,t,near,tol=0.015):
    e=collections.Counter()
    for a,b,c in t:
        for x,y in ((a,b),(b,c),(c,a)): e[(x,y)]+=1
    bd=[(x,y) for (x,y) in e if (y,x) not in e]          # arêtes de bord orientées
    nxt={x:y for x,y in bd}; seen=set(); best=None
    for s in nxt:
        if s in seen: continue
        loop=[s]; seen.add(s); q=nxt[s]
        while q!=s and q in nxt and q not in seen: loop.append(q); seen.add(q); q=nxt[q]
        c=v[loop].mean(0); d=np.linalg.norm(c-np.array(near))
        if d<tol and (best is None or d<best[0]): best=(d,loop,c)
    if not best: return v,t,False
    _,loop,c=best; L=v[loop].astype(np.float64); n=len(loop)
    # normale extérieure moyenne des faces qui touchent le trou
    ls=set(loop); fn=np.zeros(3)
    for f in t:
        if ls.intersection(f.tolist()):
            a_,b_,c_=v[f].astype(np.float64); fn+=np.cross(b_-a_,c_-a_)
    fn/=np.linalg.norm(fn)+1e-12
    R=np.linalg.norm(L-c,axis=1).mean(); h=0.2*R   # calotte bombée qui suit la courbure de la paroi
    ring=(L+c)/2+fn*h*0.75; top=c+fn*h
    base=len(v); v=np.vstack([v,ring.astype(v.dtype),top[None].astype(v.dtype)]); ci=base+n
    new=[]
    for i in range(n):
        j=(i+1)%n; a0,a1=loop[i],loop[j]; r0,r1=base+i,base+j
        new+= [[a1,a0,r0],[a1,r0,r1],[r1,r0,ci]]
    return v,np.vstack([t,np.array(new,dtype=t.dtype)]),True
