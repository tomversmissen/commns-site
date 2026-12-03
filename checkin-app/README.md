# check-in · commns

De check-in app voor common habits (1 t/m 31 januari 2027). Komt online op www.commns.nl/checkin/, naast de landingspagina in de hoofdmap van deze repo. De landingspagina zelf verandert niet.

Stand: de schermen Vandaag, Week, Feed en Ik (met nepdata) en de database met tests staan. De koppeling met Supabase is geschreven maar nog niet tegen een echt project getest. Login, foto's uploaden en Beheer volgen. De volledige handleiding (Supabase, e-mail, livegang) komt in deze README zodra die stappen gebouwd zijn.

## Bekijken met nepdata

Nodig: Node.js 20 of nieuwer.

```bash
cd checkin-app
npm install
npm run dev:mock
```

Open http://localhost:5173/checkin/. Wil je op je telefoon kijken, gebruik dan het adres dat Vite toont onder "Network" (telefoon en laptop op hetzelfde wifi).

De gele balk bovenin bestaat alleen in de nepdata-modus. Daarmee zet je de klok op een ander moment (voor de start, een ochtend waarop gisteren nog open is, 1 februari) en kies je een scenario. Nepdata wordt nooit naar een server gestuurd en kan niet in een productiebuild terechtkomen: `npm run build` weigert de mock-modus en controleert achteraf de bestanden.

## Commando's

| Commando | Wat het doet |
| --- | --- |
| `npm run dev:mock` | App lokaal met nepdata |
| `npm test` | Alle tests: de voortgangsregels én de database (echte migraties in een lokale Postgres, zie `../supabase/README.md`) |
| `npm run typecheck` | TypeScript-controle |
| `npm run build` | Productiebuild naar `dist/`, met controle op nepdata en externe domeinen |

## Waar zit wat

- `src/styles/tokens.css`: alle kleuren, lettertypen, afrondingen en maten. Nu overgenomen van de landingspagina. Als Sams branding komt, pas je alleen dit bestand aan.
- `src/strings.ts`: alle Nederlandse teksten.
- `src/lib/progress.ts`: de regels voor voortgang en het label. De database krijgt dezelfde regels; deze tests zijn de referentie.
- `src/backend/mock.ts`: de nepdata.

Lettertypen (Inter, Inter Tight en het commns-logo) worden zelf gehost. De app laadt niets van andere domeinen behalve straks het Supabase-project.
