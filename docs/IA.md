# Faut-il une clé Google AI Studio ?

Aujourd'hui le verdict est calculé sur le téléphone, par reconnaissance de phrases. C'est gratuit et privé, mais l'ironie et le contexte lui échappent. Une IA ferait nettement mieux.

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

## Ce que cela débloque

Les SMS d'iPhone : l'utilisateur envoie des captures d'écran, l'IA lit les bulles. C'est la seule voie simple, car l'iPhone n'exporte pas les SMS.

## Modèle économique possible

Verdict local gratuit, verdict détaillé par IA vendu à l'unité ou en petit abonnement.

Source : [tarifs Gemini](https://ai.google.dev/gemini-api/docs/pricing)
