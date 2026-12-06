# FINGER DANCE

Jeu de rythme en hommage aux tapis de danse des salles d'arcade, joué avec **deux doigts** :
l'**index** et le **majeur** sont les jambes du danseur, posées sur une piste de 9 dalles lumineuses.

## Jouer

Aucun outil de build : ouvrez `index.html` dans un navigateur (ou servez le dossier, par exemple
`python3 -m http.server`, puis ouvrez `http://localhost:8000` sur votre téléphone).

- Posez l'index sur ◀ et le majeur sur ▶ : la musique démarre.
- Quand un **cadre se referme** sur une dalle, glissez ou posez un doigt dessus, pile dans le temps.
  Cyan = index (jambe gauche), magenta = majeur (jambe droite).
- **Double cadre** : appui tenu, gardez le doigt sur la dalle jusqu'à ce que la jauge du bord se vide.
- **Petits carrés aux coins** : saut, deux dalles en même temps.
- **Équilibre** : si vous levez les deux doigts plus d'environ 1 s, le danseur **tombe** (désactivable).
- Clavier : `A Z E / Q S D / W X C` en AZERTY (positions physiques), pavé numérique ou flèches.
- `?demo` dans l'URL : le jeu joue tout seul.

Jugements : PARFAIT (±45 ms), GÉNIAL (±90 ms), BIEN (±135 ms), BOF (±180 ms), RATÉ.
Note finale : AAA / AA / A / B / C / D, ou E en cas d'échec. Les records sont enregistrés localement.

## Direction artistique

- **Dalles en verre dépoli** générées procéduralement (`js/textures.js`), uniques pour chaque dalle :
  grain du dépoli, marbrures, **vignetage** (la lumière part d'une source sous le verre et s'éteint dans les coins),
  biseau et tranches du verre qui captent la lumière, **éraflures** (rayures fines, faisceaux parallèles, éclats
  sur les arêtes, piqûres), traces de doigts, reflet spéculaire. Les éraflures et les flèches sablées
  s'illuminent quand la dalle s'allume.
- Plateau en métal brossé avec vis, ombres portées, projecteurs de salle qui pulsent au tempo.
- Interface pixel (police *Press Start 2P*).

## Musique

Trois morceaux chiptune originaux, synthétisés en temps réel avec WebAudio (`js/audio.js`, `js/songs.js`) :
pulses 12,5 / 25 / 50 %, triangle 4 bits pour la basse, bruit LFSR pour la batterie, arpèges ultra-rapides façon console 8 bits.

| Morceau | BPM | Ambiance |
|---|---|---|
| PIXEL PULSE | 128 | la mineur, électro |
| TURBO DISCO 8000 | 150 | do majeur, disco |
| CŒUR HYPER-ONDES | 172 | ré mineur, breakbeat |

Les chorégraphies sont générées à partir de la partition (`js/chart.js`) :
deux « jambes » qui alternent et suivent le contour de la mélodie.

| Niveau | Piste | Rythme | Particularités |
|---|---|---|---|
| DÉBUTANT | 2×2 | un pas toutes les 2 temps | chaque doigt reste dans sa colonne, tolérance +50 % |
| FACILE | 2×2 | noires | chaque doigt reste dans sa colonne, quelques appuis tenus |
| NORMAL | 3×2 | croches | sans croisement, dalles voisines uniquement, sauts |
| DIFFICILE | 3×3 | doubles-croches | croisements, grands déplacements |

## Structure

```
index.html        écrans et HUD
css/style.css     interface
js/util.js        utilitaires, palette
js/audio.js       synthé chiptune, compilation des morceaux, séquenceur
js/songs.js       partitions
js/chart.js       génération des pas
js/textures.js    textures procédurales verre et métal
js/renderer.js    rendu Canvas
js/input.js       multi-touch, souris, clavier
js/main.js        boucle de jeu, jugement, écrans
```
