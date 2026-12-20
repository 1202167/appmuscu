# app muscu

Workout tracker PWA (French UI). Works on phones, tablets and desktops; data stays in the browser (`localStorage`).

## Offline use on iPhone

1. While online, open the app **from its Home Screen icon**. Safari and the installed app can have separate storage.
2. In **Séances → Réglages**, wait for **Séances disponibles hors connexion**. If an older version is open, close it and reopen online to finish the update.
3. To test, close the app, enable airplane mode with Wi-Fi off, and reopen it. Start a **Séance libre**, log a set, close the app, then resume and save the workout. Check **Historique** after reopening.

Workouts and JSON imports are local. PDF import may require Internet for the OCR libraries. Export a backup in **Réglages** before removing the app or clearing site data.

## Development

| Folder    | Contents                                                        | In git |
| --------- | --------------------------------------------------------------- | ------ |
| `src/`    | TypeScript: the app (`src/app`) and the service worker (`src/sw`) | yes    |
| `public/` | Static files copied as is: `index.html`, `style.css`, manifest, icon | yes    |
| `dist/`   | Build output: what the browser runs                              | no     |

```sh
npm install
npm run build      # src/ + public/ → dist/
npm run watch      # rebuild the app on change (re-run build after editing public/ or src/sw)
npm run typecheck
npm run serve      # serves dist/ at http://localhost:8000
```

The build embeds the file list and a content-based cache name in `dist/sw.js`. The app serves the installed version from cache until a complete update is downloaded. During `npm run watch`, enable **Bypass for network** in the browser’s service worker tools to see edits. Run a full build and turn bypass off before testing offline.

## Deployment

Every push to `main` runs `.github/workflows/deploy.yml`: GitHub Actions builds `dist/` and publishes it to GitHub Pages (Settings → Pages → Source: "GitHub Actions"). Nothing built is committed.

## Importing programmes

Programmes → **Importer (JSON ou PDF)**. A JSON file can be an app export (`{ "plans": [...] }`; `history` and `active` are ignored), an array of programmes, or a single programme:

```json
{
  "plans": [
    {
      "id": "optional-stable-id",
      "name": "Séance A · Jambes, pecs, dos",
      "ex": [
        {
          "name": "Squat (ou presse)",
          "rest": 150,
          "sets": [{ "kg": null, "reps": 8, "repMin": 6, "repMax": 8 }]
        }
      ]
    }
  ]
}
```

`rest` is in seconds (0 = no rest timer, for exercises chained together). `kg` may be `null`; it is then filled from the last session. A programme with the same `id` or name as an existing one replaces it.
