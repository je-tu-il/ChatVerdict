# ChatVerdict

Importe une conversation, vois qui a envenimé la discussion.

- **WhatsApp** : « Exporter la discussion », puis choisir ChatVerdict dans la liste. L'application s'ouvre sur le verdict.
- **Instagram** : export officiel au format JSON (le fichier ZIP est lu directement).
- **SMS** : fichier XML de SMS Backup & Restore sur Android, texte collé sur iPhone.

Tout est calculé sur le téléphone. Réflexion sur l'ajout d'une IA : [docs/IA.md](docs/IA.md).

`src/parser.js` lit les formats, `src/analyzer.js` rend le verdict, `mobile/` branche le partage iPhone et Android.
Lancer : `node server.js`, puis http://localhost:8097. Tests : `npm test`.
