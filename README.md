# ChatVerdict

Importe une conversation, vois qui a envenimé la discussion.

- **WhatsApp** : « Exporter la discussion », puis choisir ChatVerdict dans la liste. L'application s'ouvre sur le verdict.
- **Instagram** : export officiel au format JSON (le fichier ZIP est lu directement).
- **SMS** : fichier XML de SMS Backup & Restore sur Android, texte collé sur iPhone.

Tout est calculé sur le téléphone, y compris par un petit modèle d'IA livré avec l'application (4,7 Mo, `src/model/`). Détails et limites : [docs/IA.md](docs/IA.md).

`src/parser.js` lit les formats, `src/analyzer.js` rend le verdict, `src/tone.js` et `src/brain.js` font tourner le modèle local, `mobile/` branche le partage iPhone et Android.
Lancer : `node server.js`, puis http://localhost:8097. Tests : `npm test`.
