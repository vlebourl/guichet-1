# Guichet 1 — document de conception

> Le déroulé et l'interface sont définis par [SIMPLICITE.md](SIMPLICITE.md), qui prime sur ce document. Celui-ci reste valable pour la direction artistique, les échelons et le découpage du code.

> **Trace le pire parcours du monde.** Chaque tampon rapporte, chaque détour aussi. Mais si l'usager craque avant la sortie, il ne paie pas.

Jeu incrémental gratuit, français et anglais, au doigt ou à la souris. Navigateur, application installable (iPhone, Android), applications Mac, Windows et Android. Ni pub, ni achat, ni compte, ni collecte de données, ni serveur.

## La boucle
1. On pose des **services** (guichet, photocopieuse, A38…) sur le plan d'un bâtiment, une grille de 5 colonnes sur 4 à 7 lignes. Entrée en haut à gauche, sortie en bas à droite.
2. On **trace d'un seul trait** le parcours imposé aux usagers, à travers les services. On peut repasser au même endroit (« déjà vu » : ça paie moins et énerve plus).
3. Chaque étape paie, épaissit le **dossier** (multiplicateur des étapes suivantes) et use la **patience**. L'argent n'est encaissé qu'à la sortie : un usager qui craque ne paie rien (ou un acompte).
4. L'ordre compte. Exemples : le A38 exige 4 services différents déjà vus ; les Réclamations paient plus si l'usager est à bout ; le Café annule l'agacement du service suivant ; la Plante verte calme ses voisins.
5. L'argent achète services, niveaux, règlements. Le **temps perdu par l'humanité** mesure l'avancement.
6. **Réforme** (prestige) : on repart de zéro avec des **Cerfa** pour voter des lois permanentes, et un **décret** au choix parmi trois qui modifie la partie suivante.
7. **Promotion** : 7 échelons, d'une mairie annexe au Bureau de la Création. Chacun change la grille et une règle. Au dernier, 13,8 milliards d'années perdues déclenchent le Big Bang. Puis l'univers n° 2 commence.

### Trois couches de remise à zéro
| Couche | Ce qui repart de zéro | Ce qu'on gagne |
|---|---|---|
| **Réforme** (plusieurs par jour) | argent, services, règlements | Cerfa, lois permanentes, un décret |
| **Promotion** (tous les 1 à 4 jours) | idem | échelon suivant : plan, services, règle et ordre de grandeur nouveaux |
| **Big Bang** (après 2 à 4 semaines, puis plus vite) | tout, lois et Cerfa compris | quanta, pour régler les **constantes physiques** de tous les univers suivants |

Les univers sont sans limite : à partir du n° 2, chacun ajoute une **loi physique étrangère** (la règle d'un autre échelon, cumulée à celle en cours) et des objectifs plus élevés. Trois constantes n'ont pas de niveau maximal.

8. **Note de service du jour** : une énigme quotidienne identique pour tous, à partager.

Actif : taper sur les guichets (coup de tampon), remplir la jauge de zèle, attraper l'inspecteur de la simplification. Passif : tout tourne seul, hors ligne compris.

La vérité des règles est `src/core/engine.ts` (`simulateRoute`). Le moteur est pur : ni DOM, ni horloge, ni hasard hors `rand`.

## Direction artistique : papier et encre
Le jeu EST un formulaire administratif.
- Papier crème `#F3EAD3`, encre `#1D1B1A`, rouge tampon `#C8281E`, bleu carbone `#2B4C8C` (sert au tracé du parcours, comme un stylo bille). Pas d'autre teinte ; des aplats plus clairs de ces quatre-là. Variante sombre « papier carbone » : fond `#15181F`, encre crème, mêmes rouge et bleu éclaircis.
- Trait d'encre légèrement irrégulier, épaisseur 1,5 à 2,5 px, hachures pour les ombres. Aucun dégradé, aucun flou, aucune ombre portée douce, aucun effet de verre, pas d'emoji dans l'interface.
- Typographie : `Courier Prime` pour les valeurs tapées à la machine, `Archivo Narrow` pour les libellés d'imprimerie. Toutes deux auto-hébergées (OFL). Cadres de formulaire, numéros de case, lignes pointillées, cases à cocher, « Réservé à l'administration ».
- Le tampon est la signature du mouvement : il tombe vite, s'écrase, le papier tremble d'un ou deux pixels, l'encre reste, un peu de travers, avec des manques. Un achat, un succès, une promotion = un coup de tampon.
- Usagers : petits bonshommes d'encre de 14 à 18 px, une silhouette par type, qui portent une pile de papiers grandissante. Ils s'affaissent quand la patience baisse et explosent en gribouillis quand ils craquent.

## Contraintes
- Portrait 360 × 640 d'abord ; à partir de 900 px de large, plan à gauche et panneaux à droite. Zones sûres iPhone respectées.
- Cibles tactiles de 44 px. Contraste AA. `prefers-reduced-motion` respecté. Clavier utilisable pour les panneaux.
- 60 images/s avec 400 usagers sur un téléphone moyen ; téléchargement initial sous 500 Ko compressé.
- Aucune requête réseau tierce.

## Découpage
| Dossier | Rôle |
|---|---|
| `src/core` | moteur pur, contenu chiffré, sauvegarde |
| `src/render` | plan animé sur canvas 2D, gestes |
| `src/ui`, `src/main.tsx`, `src/app.ts` | interface Preact, boucle, magasin d'état |
| `src/audio` | sons et musique d'attente synthétisés |
| `src/daily` | note de service du jour |
| `src/i18n` | `content.ts` (textes du jeu), `ui.ts` (interface) |
| `tools/balance.ts` | robot joueur qui mesure le rythme |
| `src-tauri`, `.github` | applications et livraison |

Les interfaces entre modules sont dans `src/contracts.ts`.
