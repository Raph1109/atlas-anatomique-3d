# Construit un seul fichier HTML autonome (données + modèles intégrés) qui s'ouvre par double-clic, sans serveur.
import json,base64,os,sys
WEB,OUT=sys.argv[1],sys.argv[2]
html=open(WEB+'/index.html',encoding='utf-8').read()
app=open(WEB+'/app.js',encoding='utf-8').read()
assert '</script' not in app.lower()
emb={n:json.load(open(f'{WEB}/{n}',encoding='utf-8')) for n in ('meta.json','defs.json','defs_fr.json','defs_fr_claude.json','tabviews.json')}
models={f[:-4]:base64.b64encode(open(f'{WEB}/models/{f}','rb').read()).decode() for f in sorted(os.listdir(WEB+'/models'))}
js=lambda o: json.dumps(o,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
payload=f"<script>window.__EMBED={js(emb)};</script>\n<script>window.__MODELS={js(models)};</script>\n<script>{app}</script>"
html=html.replace('<script src="app.js"></script>',payload)
open(OUT,'w',encoding='utf-8').write(html)
print(os.path.getsize(OUT)/1e6,'MB')
