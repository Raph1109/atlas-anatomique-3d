# Atlas anatomique 3D

Un atlas 3D interactif du corps humain qui tourne dans le navigateur. Il couvre environ 3 900 structures réparties en 19 couches : squelette, articulations, muscles, fascias, cœur, artères, veines, système lymphatique, système nerveux central, nerfs, organes des sens, appareils digestif, respiratoire, urinaire et génital, glandes endocrines, peau et cavités.

Fonctionnalités :

- Clic sur une structure : nom en français, latin et anglais, avec sa définition.
- Bouton FR / EN pour la langue des définitions.
- Couches à afficher ou masquer, préréglages, isolement et masquage d'une structure.
- Recadrage automatique de la caméra sur ce qui est visible (touche **R** ou bouton « Recadrer »).
- Coupes (plans de section) et recherche par nom.
- **Onglets par système en haute résolution** : Cœur, Encéphale, Œil, Oreille, Respiratoire, Digestif, Urinaire et génital, Main, Pied. Chaque onglet charge un modèle de ce système seul, avec le lissage d'origine de Z-Anatomy (3 à 6 fois plus de triangles que la vue du corps entier). Lien direct possible : `index.html#coeur`. La main est présentée posée sur une table (paume vers le bas).
- Rendu réaliste : éclairage studio, surfaces humides vernies, couleurs propres à chaque organe ; cornée, chambre antérieure et corps vitré transparents pour voir l'iris et la pupille.

## Utiliser l'atlas

| Façon | Comment |
|---|---|
| **En ligne (GitHub Pages)** | Settings → Pages → *Deploy from a branch* → `main` / `/docs`. L'atlas est alors servi à `https://<utilisateur>.github.io/atlas-anatomique-3d/` (le dépôt doit être public sur un compte gratuit). |
| **Hors ligne, Mac / PC** | Télécharger [`telechargement/Atlas-anatomique-3D-Mac.zip`](telechargement/Atlas-anatomique-3D-Mac.zip) (bouton *Download raw file*), décompresser, puis double-cliquer sur le fichier `.html`. |
| **En local** | `cd docs && python3 -m http.server 8000`, puis ouvrir http://localhost:8000 |

## Organisation du dépôt

```
telechargement/  Version hors ligne (zip, un seul fichier HTML)
docs/      Application prête à servir : index.html, app.js (bundle), meta.json, définitions, models/*.glb
src/       Source de la visionneuse (main.js : Three.js, OrbitControls, GLTFLoader + meshopt, three-mesh-bvh)
build/     Pipeline de données (Python)
  dump.py      lit Startup.blend de Z-Anatomy avec le module pip `bpy`, convertit les courbes (vaisseaux, nerfs) en maillages
  build.py     décimation (fast-simplification), répartition en couches, noms latins/français (Terminologia Anatomica 2), écriture des .glb
  fr_defs.py   associe les définitions de Wikipédia en français
  tabs.py      choisit les structures de chaque onglet (couches, noms, boîtes spatiales)
  dump_hd.py   réexporte ces structures depuis Blender avec la subdivision et les courbes à pleine résolution
  build_hd.py  écrit un .glb haute résolution par onglet (docs/models/hd_*.glb)
  offline.py   produit la version hors ligne en un seul fichier HTML (modèles intégrés en base64)
  shot*.py     tests visuels (Playwright)
tr/        Traductions des définitions faites par Claude (lots source in_*/u_* et résultats out_*/v_*)
tools/     package.json pour esbuild, gltfpack, three
```

### Reconstruire

1. Récupérer `Startup.blend` de [Z-Anatomy](https://github.com/LluisV/Z-Anatomy). Il n'est pas inclus dans ce dépôt à cause de sa taille.
2. `pip install bpy fast-simplification numpy`, puis lancer `build/dump.py`, `build/build.py` et `build/fr_defs.py`.
3. Compresser les modèles avec `gltfpack -cc -kn -noq`.
4. `cd tools && npm install`, puis :
   ```
   NODE_PATH=tools/node_modules tools/node_modules/.bin/esbuild src/main.js --bundle --minify --format=iife --outfile=docs/app.js
   ```

## Définitions

- **Wikipédia français** : environ 1 200 structures.
- **Traduites par Claude (IA)** : environ 1 950 structures, à partir de l'introduction de l'article Wikipédia anglais. Ces définitions sont marquées d'un astérisque (\*) dans l'application. À vérifier avec un manuel pour les détails.
- **Wikipédia anglais** : environ 3 100 structures, avec le bouton *English*.

## Limites

- La vue du corps entier est simplifiée (≈3,5 M de triangles) pour rester fluide ; les onglets montrent les modèles complets. L'onglet Encéphale est plafonné à ≈1,9 M de triangles.
- Main, pied, œil et oreille : côté droit seulement.
- Le corps entier est un modèle masculin (Z-Anatomy et BodyParts3D n'ont pas d'anatomie féminine). L'onglet **Femme** ajoute les organes féminins du Human Reference Atlas : utérus, ovaires, trompes, bassin, vessie, reins, seins et silhouette. Il provient d'un autre corps (Visible Human Female) et ne contient ni vagin ni vulve. Les variations anatomiques ne sont pas représentées.
- Outil d'étude, pas une référence clinique.

## Licences et crédits

- **Modèles 3D** : [Z-Anatomy](https://www.z-anatomy.com/) (CC BY-SA 4.0), dérivé de [BodyParts3D](https://lifesciencedb.jp/bp3d/) © The Database Center for Life Science (CC BY-SA 2.1 JP).
- **Noms** : Terminologia Anatomica 2 (FIPAT).
- **Onglet Femme** : [Human Reference Atlas](https://humanatlas.io) (HuBMAP, NIH Common Fund ; modèles 3D de référence dérivés du Visible Human Female), CC BY 4.0. Script : `build/female.py`.
- **Définitions** : Wikipédia (CC BY-SA), et traductions de Claude dérivées de Wikipédia (CC BY-SA).
- **Bibliothèques** : three.js et three-mesh-bvh (MIT), meshoptimizer / gltfpack (MIT).

L'ensemble (code et données dérivées) est distribué sous **CC BY-SA 4.0** : voir [LICENSE](LICENSE).
