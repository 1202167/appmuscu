# app muscu

Workout tracker PWA (French UI). Works on phones, tablets and desktops; data stays in the browser (`localStorage`).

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

When you add a file in `src/app`, add its `js/` name to `ASSETS` in `src/sw/sw.ts` so it is available offline from the first visit.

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
