# L'IA dans ChatVerdict

## Un petit modèle local (en place)

Un réseau de neurones de 4,7 Mo tourne dans l'application, sans Internet ni clé. Il lit les messages qui s'adressent à l'autre et que les phrases connues n'ont pas reconnus, et note leur agressivité. Au-delà de 0,7, le message compte comme « Ton agressif », avec un poids léger.

Mesuré sur 122 phrases absentes de l'entraînement (60 agressives, 62 ordinaires) :

| | Agressives repérées | Ordinaires accusées à tort |
|---|---|---|
| Phrases connues seules | 6 sur 60 | 4 sur 62 |
| Avec le modèle local | 48 sur 60 | 4 sur 62 |

C'est un petit test, écrit par nous : l'ordre de grandeur compte, pas la décimale. Le modèle rate encore les piques indirectes (« t'es aussi utile qu'une porte »), l'ironie, et ne connaît pas l'histoire du couple.

- Au plus 400 messages lus par période, les plus récents d'abord. Compter quelques secondes, avec une barre d'avancement.
- Si le modèle ne se charge pas, le verdict se calcule comme avant.
- Le refaire : `scripts/phrases.py` (phrases d'entraînement inventées, aucune vraie conversation), puis `scripts/build-model.py`.
- Licence : `src/model/LICENCE.txt`. Elle autorise l'usage commercial mais impose des restrictions d'usage à recopier.

La suite concerne une IA plus puissante, en ligne, qui comprendrait le contexte. Rien n'est branché.

## Faut-il en plus une clé Google AI Studio ?

Le calcul local est gratuit et privé, mais l'ironie et le contexte lui échappent. Une grande IA ferait mieux.

## Réponse courte

Oui, une clé Google AI Studio **avec facturation activée**, placée sur un petit serveur. Pas la clé gratuite, et jamais dans l'application.

- **Offre gratuite : à éviter ici.** Google indique que les contenus envoyés en gratuit servent à améliorer ses produits. Ce n'est pas le cas en payant. Or il s'agit de conversations de couple, dont une personne n'a rien accepté.
- **Clé dans l'application : à exclure.** N'importe qui peut l'extraire du fichier IPA ou APK et consommer à tes frais.

## Coût

Tarif affiché pour Gemini 3.5 Flash-Lite : 0,30 $ par million de jetons en entrée, 2,50 $ en sortie (à revérifier avant lancement).
Hypothèse : 500 messages, soit environ 15 000 jetons envoyés et 800 reçus. Résultat : **environ 0,0065 $ par verdict, soit 6,50 $ pour 1 000 verdicts**.

## Montage

1. L'application remplace les prénoms par A et B, et retire numéros, adresses et liens.
2. Elle envoie seulement la période choisie, au plus 500 messages.
3. Un serveur (Cloudflare Worker ou équivalent) garde la clé, limite chaque appareil à quelques verdicts par jour et ne stocke rien.
4. L'IA répond dans un format imposé : part de chacun, trois citations exactes, un conseil. L'application vérifie que les citations existent vraiment dans la conversation.
5. Sans réseau ou sans accord, le calcul local actuel prend le relais.

Avant l'envoi, un écran doit dire clairement que la conversation quitte le téléphone. La phrase « Ta conversation reste sur ton téléphone » devra alors changer.

## Ce que fait déjà l'algorithme, sans modèle

- Huit familles de phrases blessantes, pondérées : menace, insulte, mépris, faire douter, culpabiliser, contrôler, accuser en bloc, fermer la discussion.
- Le contexte corrige le poids : blague (« mdr »), citation (« tu m'as traité de… »), riposte, premier coup, majuscules.
- Le comportement compte : questions ignorées, réponses sèches, silences, excuses sincères ou « désolé mais ».
- Les captures d'écran sont lues par le téléphone lui-même (Vision sur iPhone, ML Kit sur Android). Aucun coût.

## Où l'IA servirait

`secondOpinion()` dans `src/analyzer.js` prépare déjà l'envoi : 40 phrases au plus, seulement les douteuses et les plus dures avec leur contexte, sans prénom, numéro ni lien. C'est environ dix fois moins que 500 messages, donc environ dix fois moins cher.
Pour limiter la facture : verdict local toujours gratuit, second avis sur demande, une fois par jour et par appareil, plus un plafond mensuel coupé côté serveur.

## Modèle économique possible

Verdict local gratuit, verdict détaillé par IA vendu à l'unité ou en petit abonnement.

Source : [tarifs Gemini](https://ai.google.dev/gemini-api/docs/pricing)
