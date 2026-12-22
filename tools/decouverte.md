# Découverte de Guichet 1, deuxième version

Les cinq parties de 60 minutes atteignent la première Réforme entre **29 min 28 s et 30 min 42 s**. La plus longue attente avant de pouvoir acheter une carte dans les dix premières minutes dure **37 secondes**.

## Méthode

Reproduire avec `npx tsx tools/balance.ts decouverte`. Les horaires ci-dessous sont en minutes et secondes depuis le démarrage. Chaque graine pilote les moments d’attention, les choix et les offres du moteur. Le joueur manque en moyenne 30 % des occasions d’agir, les recettes automatiques continuent. Il tente deux tampons par seconde avant l’embauche. Une fois lancé, il regarde les offres toutes les trois secondes pendant la première heure, donne deux coups de tampon une fois sur deux, et attrape la moitié des inspecteurs en moyenne.

Il préfère une nouveauté abordable dans 80 % des choix possibles. Sinon il choisit parmi les trois achats abordables les moins chers. Il déplie toute la liste des services déjà révélés et ne réserve rien pour un service futur. Achats à l’unité avant la première Réforme, parfois par dix ensuite. Il choisit une loi parmi les trois premières, puis dépense ses Cerfa parmi les lois visibles. Il accepte les trois premières Réformes dès que possible. Il ne dessine jamais.

Les horaires identiques entre graines viennent des seuils de jeu actif, à condition d’avoir utilisé le mécanisme précédent. Ce modèle ne reproduit ni la lecture des textes ni la probabilité d’abandon d’un joueur humain. Un joueur qui ne tamponne plus dès la première embauche peut attendre davantage.

## La première heure sur les cinq graines

Une ligne précédée de « Achat » indique la première acquisition, y compris le passage du Guichet au niveau 2. Les autres lignes indiquent les apparitions, les votes et les Réformes. Le tiret indique une absence sur cette partie. Le premier Guichet est ouvert dès le départ.

| Graine | 1 | 2 | 3 | 4 | 5 |
|---|---:|---:|---:|---:|---:|
| Attente maximale des 10 premières minutes | 34 s | 30 s | 37 s | 27 s | 30 s |
| Offre d’embauche | 0:14 | 0:15 | 0:12 | 0:15 | 0:15 |
| Premier agent | 0:16 | 0:17 | 0:17 | 0:21 | 0:20 |
| Amélioration du Guichet | 0:55 | 0:55 | 0:55 | 0:55 | 0:55 |
| Équation du revenu | 0:55 | 0:55 | 0:55 | 0:55 | 0:55 |
| Achat · Guichet | 1:14 | 1:09 | 0:57 | 1:10 | 1:15 |
| Guichet 2 | 2:06 | 2:01 | 2:28 | 1:53 | 1:49 |
| Projets | 4:00 | 4:00 | 4:00 | 4:00 | 4:00 |
| Projet · `double` | 4:00 | 4:00 | 4:00 | 4:00 | 4:00 |
| Achat · `double` | 4:02 | 4:00 | 4:03 | 4:01 | 4:00 |
| Photocopieuse | 5:00 | 5:00 | 5:00 | 5:00 | 5:00 |
| Achat · Photocopieuse | 5:02 | 5:00 | 5:06 | 5:04 | 5:06 |
| Premiers abandons et patience | 7:00 | 7:00 | 7:00 | 7:00 | 7:00 |
| Salle d’attente | 7:01 | 7:01 | 7:01 | 7:01 | 7:01 |
| Achat · Salle d’attente | 7:05 | 7:03 | 7:03 | 7:01 | 7:06 |
| Projet · `chaises` | 7:15 | 7:15 | 7:15 | 7:15 | 7:15 |
| Achat · `chaises` | 7:17 | 7:15 | 7:15 | 7:25 | 7:15 |
| Projet · `bareme` | 9:00 | 9:00 | 9:00 | 9:00 | 9:00 |
| Achat · `bareme` | 9:02 | 9:03 | 9:00 | 9:07 | 9:00 |
| Photos d’identité | 10:00 | 10:00 | 10:00 | 10:00 | 10:00 |
| Achat · Photos d’identité | 10:05 | 10:00 | 10:03 | 10:01 | 10:18 |
| Projet · `couloir` | 11:00 | 11:00 | 11:00 | 11:00 | 11:00 |
| Achat · `couloir` | 11:02 | 11:15 | 11:06 | 11:01 | 11:00 |
| Inspecteur | 12:00 | 12:00 | 12:00 | 12:00 | 12:00 |
| Machine à café | 12:45 | 12:45 | 12:45 | 12:45 | 12:45 |
| Achat · Machine à café | 12:47 | 12:45 | 12:45 | 12:52 | 12:45 |
| Projet · `caisse` | 13:30 | 13:30 | 13:30 | 13:30 | 13:30 |
| Achat · `caisse` | 13:35 | 13:33 | 13:30 | 13:31 | 13:30 |
| Projet · `carbone` | 14:30 | 14:30 | 14:30 | 14:30 | 14:30 |
| Achat · `carbone` | 14:32 | 14:33 | 14:33 | 14:34 | 14:30 |
| Formulaire A38 | 15:00 | 15:00 | 15:00 | 15:00 | 15:00 |
| Achat · Formulaire A38 | 15:02 | 15:00 | 15:00 | 15:01 | 15:00 |
| Projet · `numeros` | 16:30 | 16:30 | 16:30 | 16:30 | 16:30 |
| Achat · `numeros` | 16:35 | 16:30 | 16:30 | 16:31 | 16:36 |
| Plante verte | 17:00 | 17:00 | 17:00 | 17:00 | 17:00 |
| Achat · Plante verte | 17:08 | 17:03 | 17:00 | 17:01 | 17:00 |
| Temps perdu | 18:00 | 18:00 | 18:00 | 18:00 | 18:00 |
| Projet · `fontaine` | 19:00 | 19:00 | 19:00 | 19:00 | 19:00 |
| Achat · `fontaine` | 19:02 | 19:03 | 19:00 | 19:01 | 19:00 |
| Archives | 19:30 | 19:30 | 19:30 | 19:30 | 19:30 |
| Achat · Archives | 19:32 | 19:30 | 19:36 | 19:31 | 19:30 |
| Projet · `paraphe` | 21:00 | 21:00 | 21:00 | 21:00 | 21:00 |
| Achat · `paraphe` | 21:05 | 21:00 | 21:00 | 21:04 | 21:00 |
| Projet · `certifie` | 23:00 | 23:00 | 23:00 | 23:00 | 23:00 |
| Achat · `certifie` | 23:02 | 23:06 | 23:03 | 23:01 | 23:06 |
| Projet · `quintuple` | 25:00 | 25:00 | 25:00 | 25:00 | 25:00 |
| Achat · `quintuple` | 25:02 | 25:00 | 25:00 | 25:01 | 25:00 |
| Projet · `pendule` | 27:00 | 27:00 | 27:00 | 27:00 | 27:00 |
| Achat · `pendule` | 27:02 | 27:00 | 27:03 | 27:01 | 27:00 |
| Annonce de la Réforme | 28:50 | 28:15 | 29:10 | 29:17 | 28:09 |
| Réforme 1 | 30:17 | 30:06 | 30:42 | 29:28 | 29:33 |
| Note du jour | 30:18 | 30:07 | 30:43 | 29:29 | 29:34 |
| Loi · `budget` | 30:17 | 38:30 | 30:42 | 37:13 | 43:03 |
| Loi · `inertie` | 39:26 | 30:06 | 39:42 | 37:13 | 29:33 |
| Réforme 2 | 39:26 | 38:30 | 39:42 | 37:13 | 36:33 |
| Loi · `mobilier` | 39:26 | 38:30 | 46:24 | 29:28 | 36:33 |
| Stylo | 39:27 | 38:31 | 39:43 | 37:14 | 36:34 |
| Loi · `plan` | 44:53 | 38:30 | 39:42 | — | 36:33 |
| Réforme 3 | 44:53 | 45:27 | 46:24 | 45:34 | 43:03 |
| Loi · `fileunique` | — | 45:27 | 39:42 | 45:34 | — |
| Décrets | 44:54 | 45:28 | 46:25 | 45:35 | 43:04 |
| Deuxième tour | 9:09 | 8:24 | 9:00 | 7:45 | 7:00 |

## Les 30 projets

Chaque projet se signe une fois par partie et disparaît à la Réforme. La première partie en propose un à la fois, puis la liste présente au plus trois projets. La mairie requiert quatre minutes de jeu ouvert, deux guichets et 5 000 € encaissés pour ouvrir les projets. Après le premier projet, la salle d’attente doit être révélée. Les prix de base sont multipliés par l’indice des prix dans les univers avancés.

| Identifiant | Échelon | Dès | Prix en € | Effet |
|---|---:|---:|---:|---|
| `double` | 1 | 4:00 | 5 000 | 2 usagers par tampon |
| `chaises` | 1 | 7:15 | 50 000 | Patience +8 |
| `bareme` | 1 | 9:00 | 200 000 | Tous les droits × 1,25 |
| `couloir` | 1 | 11:00 | 400 000 | Droit de base par case parcourue +10 € |
| `caisse` | 1 | 13:30 | 1 000 000 | Part des droits conservée après abandon +20 points |
| `carbone` | 1 | 14:30 | 2 000 000 | Multiplicateur de la Photocopieuse +0,2 |
| `numeros` | 1 | 16:30 | 4 000 000 | Agacement des services × 0,85 |
| `fontaine` | 1 | 19:00 | 7 000 000 | Patience +10 |
| `paraphe` | 1 | 21:00 | 10 000 000 | Tous les droits × 1,5 |
| `certifie` | 1 | 23:00 | 20 000 000 | Tous les droits × 1,5 |
| `quintuple` | 1 | 25:00 | 40 000 000 | 5 usagers par tampon |
| `pendule` | 1 | 27:00 | 60 000 000 | Temps perdu × 2 |
| `annexe` | 2 | arrivée | 10 000 000 | Patience +10 |
| `tarif` | 2 | arrivée | 1 000 000 000 | Tous les droits × 2 |
| `bancs` | 2 | arrivée | 10 000 000 000 | Agacement des services × 0,85 |
| `peage` | 3 | arrivée | 100 000 000 | Droit de base par case parcourue +200 € |
| `duplicata` | 3 | arrivée | 10 000 000 000 | Multiplicateur de la Photocopieuse +0,3 |
| `acompte` | 3 | arrivée | 100 000 000 000 | Part des droits conservée après abandon +20 points |
| `horloge` | 4 | arrivée | 10 000 000 000 | Temps perdu × 2 |
| `majore` | 4 | arrivée | 1 000 000 000 000 | Tous les droits × 2 |
| `moquette` | 4 | arrivée | 10 000 000 000 000 | Patience consommée en marchant × 0,6 |
| `salles` | 5 | arrivée | 100 000 000 000 | Patience +12 |
| `recours` | 5 | arrivée | 10 000 000 000 000 | Tous les droits × 2 |
| `minuit` | 5 | arrivée | 100 000 000 000 000 | Temps perdu × 2 |
| `redevance` | 6 | arrivée | 1 000 000 000 000 | Tous les droits × 2 |
| `sieges` | 6 | arrivée | 100 000 000 000 000 | Patience +15 |
| `retard` | 6 | arrivée | 1 000 000 000 000 000 | Temps perdu × 2 |
| `infini` | 7 | arrivée | 100 000 000 000 000 | Tous les droits × 3 |
| `eternite` | 7 | arrivée | 1 000 000 000 000 000 | Temps perdu × 2 |
| `prescription` | 7 | arrivée | 10 000 000 000 000 000 | Part des droits conservée après abandon +15 points |

La part conservée après abandon est plafonnée à 75 % avec la loi de cautionnement. Le tampon quintuple remplace le double. La loi de tamponnage ajoute un usager par niveau. La première Photocopieuse donne ×1,5, puis ×1,7 avec le carbone et ×2 avec les deux projets, hors décret.

## Campagnes

Reproduire avec `npx tsx tools/balance.ts`. Les trois profils visitent le jeu à intervalles réguliers. Après une heure active, ils regardent les cartes toutes les six secondes. Ils réforment ensuite si le gain atteint 30 % des Cerfa déjà gagnés et que 40 minutes actives se sont écoulées depuis la dernière Réforme. Une promotion passe en priorité. Les décisions de constantes suivent des poids fixes. La simulation crédite les absences à 13 % du rythme des agents, au plus 6 h plus 3 h par niveau de la loi sur les heures supplémentaires.

Résultats de la graine 42, en jours réels écoulés depuis le départ. La part hors ligne porte sur les minutes perdues, pas sur les recettes.

| Profil | Fin 1 | Fin 2 | Fin 3 | Fin 4 | Fin 5 | Fin 6 | Big Bang | Hors ligne |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Actif, 3 × 40 min | 0,67 | 1,67 | 4,00 | 6,67 | 10,33 | 11,69 | 13,00 | 58,8 % |
| Occasionnel, 4 × 6 min | 2,00 | 3,00 | 6,75 | 12,50 | 17,25 | 20,00 | 23,25 | 88,7 % |
| Absent, 2 × 3 min | 6,50 | 13,00 | 17,50 | 30,00 | 46,50 | 53,00 | 56,00 | 97,3 % |

Les 14 services participent aux tracés des trois profils. Pour le profil actif, l’arrivée au deuxième échelon prend 80 minutes de jeu. Les univers 2 à 6 durent 5,33, 3,33, 4,01, 6,33 et 3,35 jours. Sur les graines 7, 42 et 73, le premier univers dure 13 à 15,67 jours pour l’actif et 23,25 à 30 jours pour l’occasionnel. Les profils avec absences peuvent atteindre la Réforme en moins de 25 minutes de présence grâce aux recettes hors ligne.

## Tracé

Avec `AUDIT=1 UNIVERSES=1 npx tsx tools/balance.ts actif`, une copie de la partie essaie 200 retouches du tracé, puis 200 autres avec des tentatives de retour. Elle ne modifie ni le joueur ni son générateur aléatoire. Le gain de revenu obtenu au moment de chaque promotion sur la graine 42 est de 34,8 %, 35,2 %, 20,8 %, 38,6 %, 38,8 %, 39,4 % et 39,9 %. Sur un petit plan après la deuxième Réforme, il peut être nul.

Le tracé de campagne autorise une visite par case, deux dans la Boucle. Le Bureau du temps ne recopie jamais un autre Bureau du temps. Au-delà d’un gain de 25 % par rapport à l’automatique, l’excédent relatif x contribue pour 0,15 × x / (0,15 + x), avec un plafond asymptotique de 40 %. Ce calcul s’applique séparément aux droits et au temps perdu. La note du jour garde sa propre limite de longueur et ses règles de retour.

Sur 500 recalculs d’un bâtiment du dernier échelon avec tous les services au niveau 80, le temps médian de planification sous Node est de 0,19 ms et le 95e centile de 0,90 ms. La cible de 30 ms sur téléphone reste à vérifier sur appareil.
