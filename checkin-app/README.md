# check-in · commns

De check-in app voor common habits (2 t/m 31 januari 2027). Komt online op www.commns.nl/checkin/, naast de landingspagina in de hoofdmap van deze repo. De landingspagina zelf verandert niet.

De app is alleen voor de check-ins van de challenge (wie krijgt het label pre-launch member) en voor feedback aan commns. Er is geen feed en er zijn geen foto's: praten en foto's delen gebeurt in de community (besluit 18 december 2026). Deelnemers zien elkaars check-ins niet.

**De zes gewoontes** (besluit 15 december 2026): elke dag common mornings, common food, common hours en common steps; per week common workouts (5 trainingen) en common people (één nieuw persoon). De weken lopen van 2–8, 9–15, 16–22 en 23–29 januari; 30 en 31 januari hebben geen weekdoel. Een gemiste dag, een week met minder dan 5 trainingen of een week zonder common people kost het label. Meedoen kan altijd.

Deze README is de handleiding voor Steffen en Tom: bekijken, testen, een Supabase-project inrichten en live gaan. De details van de database staan in [`../supabase/README.md`](../supabase/README.md).

**Inhoud**

1. [Bekijken met nepdata](#1-bekijken-met-nepdata)
2. [Werken met het testproject](#2-werken-met-het-testproject)
3. [Een Supabase-project inrichten](#3-een-supabase-project-inrichten)
4. [E-mail (SMTP)](#4-e-mail-smtp)
5. [Publiceren op www.commns.nl](#5-publiceren-op-wwwcommnsnl)
6. [Checklijst livegang](#6-checklijst-livegang)
7. [Tijdens en na de challenge](#7-tijdens-en-na-de-challenge)
8. [Handmatig testen op telefoons](#8-handmatig-testen-op-telefoons)
9. [Welke persoonsgegevens, en waar](#9-welke-persoonsgegevens-en-waar)
10. [Open besluiten](#10-open-besluiten)
11. [Waar zit wat](#11-waar-zit-wat)

## 1. Bekijken met nepdata

Nodig: Node.js 20 of nieuwer.

```bash
cd checkin-app
npm install
npm run dev:mock
```

Open http://localhost:5173/checkin/. Op je telefoon kijken: gebruik het adres dat Vite toont onder "Network" (telefoon en laptop op hetzelfde wifi).

De gele balk bovenin bestaat alleen in de nepdata-modus. Daarmee zet je de klok op een ander moment (voor de start, een ochtend waarop gisteren nog open is, 1 februari, na het opruimen), kies je een scenario en wissel je tussen ingelogd, uitgelogd en nieuw account. Beheer zit onder Ik. Nepdata gaat nooit naar een server en kan niet in een productiebuild terechtkomen: `npm run build` weigert de mock-modus en controleert achteraf de bestanden.

## 2. Werken met het testproject

1. Kopieer `.env.example` naar `.env.local` en vul de URL en de publishable key van het testproject in (Supabase → Project Settings → API Keys). `.env.local` staat in `.gitignore`.
2. Start de app tegen het testproject:

   ```bash
   npm run dev
   ```

3. Log in met je eigen e-mailadres. Zonder eigen SMTP mailt Supabase alleen naar teamleden van het project (zie stap 4).

**Testklok.** De database kan doen alsof het een ander moment is, zodat je januari kunt testen in december. Alleen in het testproject:

```sql
-- zet de klok (UTC): 2 januari 20:00 in Amsterdam
insert into private.test_clock (fake_now) values ('2027-01-02T19:00:00Z')
on conflict (id) do update set fake_now = excluded.fake_now;

-- en weer terug naar de echte tijd
delete from private.test_clock;
```

Zet de klok niet op of na de opruimdatum (14 februari 2027) tenzij je dat wilt testen: het opruimjob verwijdert dan binnen een uur alle testinhoud.

**Commando's**

| Commando | Wat het doet |
| --- | --- |
| `npm run dev:mock` | App met nepdata |
| `npm run dev` | App tegen het project in `.env.local` |
| `npm test` | Alle tests: voortgangsregels, CSV-hulpjes, en de database (de echte migraties in een lokale Postgres, zonder Docker) |
| `npm run typecheck` | TypeScript-controle |
| `npm run build` | Productiebuild naar `dist/`, met controle op nepdata en externe domeinen |
| `scripts/build-site.sh` | De hele site zoals GitHub hem publiceert: landingspagina plus `/checkin/`, in `_site/` |

## 3. Een Supabase-project inrichten

Geldt voor het testproject en het productieproject. Het testproject `commns-checkin-test` (Frankfurt) is al ingericht, behalve eigen SMTP.

1. **Project aanmaken** in een **Europese regio** (kan later niet meer). Advies uit de bouwopdracht: gratis plan voor testen, **Pro** zodra er echte deelnemers zijn. Een gratis project wordt na een week zonder activiteit gepauzeerd en heeft geen dagelijkse back-ups.
2. **Database:** voer `supabase/migrations/` in volgorde uit in de SQL-editor (01 t/m 10). Supabase waarschuwt voor "destructive operations": dat zijn de regels die standaardrechten weghalen of een policy vervangen. Dat is de bedoeling. Migratie 04 maakt nog een lege privé-bucket `checkin-photos` aan. Die is sinds migratie 09 niet meer nodig en voor niemand bereikbaar: verwijder hem daarna in het dashboard (Storage → `checkin-photos` → Delete bucket).
3. **Controle na de migraties:**

   ```sql
   select * from private.test_clock;                                         -- leeg in productie
   select jobname, schedule, active from cron.job;                           -- commns-retention, 5 * * * *, true
   select id from storage.buckets;                                           -- leeg, na het verwijderen van de bucket
   ```

4. **Authentication → URL Configuration**
   - Site URL: `https://www.commns.nl/checkin/` (test: `http://localhost:5173/checkin/`)
   - Redirect URLs: `https://www.commns.nl/checkin/` en `https://commns.nl/checkin/`. Voor het testproject ook `http://localhost:5173/checkin/`.
   De app stuurt als terugkeeradres altijd het adres waarop hij zelf draait. Staat dat adres niet in de lijst, dan stuurt Supabase mensen naar de Site URL.
5. **Authentication → Sign In / Providers → Email**
   - Email aan, nieuwe gebruikers toestaan aan.
   - Email OTP Expiration: 3600 seconden (1 uur). Email OTP Length: 6.
   - Wachtwoorden worden niet gebruikt.
6. **Sessies:** laat de standaard staan (geen "time-box" en geen "inactivity timeout"). Dan blijven deelnemers ingelogd op hun telefoon en hoeven ze niet elke dag een nieuwe link.
7. **CAPTCHA (Attack Protection):** uit laten. De app stuurt geen CAPTCHA-token mee, dus aanzetten breekt het inloggen. Als het ooit nodig is (veel nep-aanmeldingen), moet de app eerst een CAPTCHA op het inlogscherm krijgen.
8. **Beheerder maken**, nadat diegene één keer is ingelogd:

   ```sql
   update public.profiles set is_admin = true
   where id = (select id from auth.users where email = 'naam@voorbeeld.nl');
   ```

9. **Instellingen** staan in één rij `public.challenge_config` en zijn in de app te zien onder Beheer → Instellingen. Wijzigen gaat met SQL, zie [`../supabase/README.md`](../supabase/README.md#een-instelling-wijzigen).

## 4. E-mail (SMTP)

Zonder eigen mailserver stuurt Supabase maar een paar mails per uur, alleen naar teamleden van het project, en kun je de mailteksten niet aanpassen. Voor echte deelnemers is eigen SMTP dus nodig. **Advies: Brevo** (24 december 2026): gratis tot 300 mails per dag, servers in Frankrijk en Duitsland, host `smtp-relay.brevo.com`, poort 587. Sluit vóór livegang de verwerkersovereenkomst af en controleer de EU-opslag.

1. **Afzender:** bijvoorbeeld `checkin@commns.nl`. Zet bij de DNS van commns.nl de records die de provider opgeeft voor **SPF** en **DKIM**, plus een **DMARC**-record (begin met `p=none` en een rapportadres). Zonder deze drie belandt de inlogmail vaak in spam.
2. **Supabase → Authentication → Emails → SMTP Settings:** host, poort, gebruikersnaam en wachtwoord van de provider, afzendernaam `commns`. Dat wachtwoord vul je alleen in het Supabase-dashboard in, nooit in de repo of in een chat.
3. **Rate limit:** na het koppelen staat Supabase op 30 mails per uur. Er is geen maximum aan deelnemers meer, en elke "opnieuw sturen" telt mee. Reken met ongeveer 1,5 mail per nieuwe deelnemer. Het gratis Brevo-pakket (300 per dag) is dus genoeg voor zo'n 200 nieuwe deelnemers per dag; verwacht je er rond de start meer, neem dan voor januari een betaald pakket zonder daglimiet. Zet vóór de uitnodigingen **Authentication → Rate Limits → emails per hour** op 100 (gratis Brevo, zodat één drukke start niet de hele dag opmaakt) of 500 (betaald).
4. **Templates** (Authentication → Emails → Templates): zet in **Magic link** en in **Confirm sign up** dezelfde tekst. Eenvoudig, geen afbeeldingen, één link:

   Onderwerp: `je inlogcode voor commns`

   ```html
   <p>Je code om in te loggen bij de check-in van commns:</p>
   <p style="font-size:24px;letter-spacing:4px"><strong>{{ .Token }}</strong></p>
   <p>Of open deze link in dezelfde browser waarin je de code aanvroeg:<br><a href="{{ .ConfirmationURL }}">inloggen bij commns</a></p>
   <p>De code en de link werken één keer en verlopen na een uur. Heb je dit niet aangevraagd, dan kun je deze mail negeren.</p>
   <p>commns</p>
   ```

   Waarom ook een code: een link uit een mail-app opent vaak in een andere browser (bijvoorbeeld vanuit de Instagram-app), en dan is de sessie weg. De code werkt altijd. Het inlogscherm laat het codeveld zien na een tik op "Staat er een code in de mail?".
5. **Testen:** log in met een Gmail-, Outlook- en iCloud-adres en kijk of de mail in de inbox komt, niet in spam.

## 5. Publiceren op www.commns.nl

De workflow `.github/workflows/site.yml` doet twee dingen:

- **Bij een pull request:** typecheck, alle tests en een build. Er wordt niets gepubliceerd.
- **Bij een push naar `main`:** bouwt de hele site (de landingspagina precies zoals hij in de repo staat, plus de app onder `/checkin/`) en publiceert die op GitHub Pages. Dat gebeurt alleen als de twee instellingen hieronder gezet zijn. Tot die tijd blijft de site werken zoals nu.

Eenmalig, door Tom (eigenaar van de repo), op het moment van livegang:

1. **Settings → Secrets and variables → Actions → Variables** (niet bij Secrets, deze waarden zijn openbaar):
   - `VITE_SUPABASE_URL`: de URL van het productieproject
   - `VITE_SUPABASE_PUBLISHABLE_KEY`: de publishable key van het productieproject
   Nooit de secret key of service role key. Die hoort nergens buiten het Supabase-dashboard.
2. **Settings → Pages → Build and deployment → Source: GitHub Actions.** Het eigen domein `www.commns.nl` en "Enforce HTTPS" blijven gewoon staan.
3. Start de workflow (Actions → Site → Run workflow) of merge naar `main`.

Lokaal precies dezelfde site bouwen: `checkin-app/scripts/build-site.sh` (uitvoer in `_site/`, staat in `.gitignore`).

## 6. Checklijst livegang

**Supabase-productieproject**

- [ ] Project in een EU-regio, Pro-plan
- [ ] Migraties 01 t/m 10 uitgevoerd, controle-query's uit stap 3 kloppen (testklok leeg, cron-job actief, bucket weg)
- [ ] URL Configuration: Site URL en beide redirect-adressen
- [ ] Email: OTP 1 uur, 6 cijfers; sessies zonder time-box; CAPTCHA uit
- [ ] SMTP gekoppeld, SPF, DKIM en DMARC staan, templates met code en link, getest met Gmail, Outlook en iCloud
- [ ] Rate limit e-mail op 100 per uur (gratis Brevo) of 500 (betaald pakket)
- [ ] Instellingen nagelopen: data, `claim_expiry_hours`, `max_claims_per_week`, `workouts_per_week`, `retention_delete_content_after`, `registration_open`, `max_participants` (zie Open besluiten)

**Privacy**

- [ ] Definitieve privacyverklaring vervangt de tijdelijke tekst (`src/app.tsx`, functie `Privacy`, en `privacyPage` in `src/strings.ts`)
- [ ] Nieuwe versie gezet, zodat toestemmingen bij de juiste tekst horen:
      `update public.challenge_config set participation_policy_version = '2026-12-xx';`
- [ ] Bewaartermijn juridisch bevestigd (of datum aangepast)
- [ ] Verwerkersovereenkomsten met Supabase en de mailprovider

**GitHub**

- [ ] Pull request gereviewd en gemerged door Steffen en Tom
- [ ] Repo-variabelen `VITE_SUPABASE_URL` en `VITE_SUPABASE_PUBLISHABLE_KEY` gezet
- [ ] Pages-bron op GitHub Actions, workflow groen
- [ ] www.commns.nl ziet er hetzelfde uit als ervoor; www.commns.nl/checkin/ laadt; commns.nl/checkin/ stuurt door

**Na de eerste login**

- [ ] Steffen (en Tom) beheerder gemaakt
- [ ] Een check-in gedaan en feedback gestuurd met een tweede account, en allebei gezien in Beheer
- [ ] Een common people-verzoek gedaan en bevestigd met een tweede account
- [ ] De telefoonchecks uit hoofdstuk 8
- [ ] Testaccounts en testinhoud verwijderd (Ik → Account verwijderen)

## 7. Tijdens en na de challenge

- **Dagelijks (een paar minuten):** Beheer → Te beoordelen. Ontmoetingen met mensen die niet meedoen tellen pas als jij ze goedkeurt.
- **Wekelijks:** Beheer → Feedback. Wat vinden mensen moeilijk, wat missen ze, wat willen ze meer of minder? Bruikbaar voor de challenge en voor content. De download bevat geen namen, maar lees de teksten na voor je iets overneemt: mensen kunnen zelf een naam noemen. In de app staat dat we feedback alleen zonder naam in content gebruiken.
- **1 februari na 12:00:** de laatste dag (31 januari) is dicht. Beheer → Label → "Geef het label aan iedereen die klaar is". Je ziet eerst de namen. De app geeft het label nooit vanzelf.
- **14 februari (voorstel):** download vóór deze datum de feedback als je die wilt bewaren. De database verwijdert dan vanzelf de check-ins, verzoeken en feedback (zie [`../supabase/README.md`](../supabase/README.md#bewaartermijn-voorstel-nog-niet-bevestigd)). Beheer → Opruimen na de challenge laat zien of het gebeurd is.
- **Daarna:** Beheer → Accounts zonder activiteit. Er wordt nooit vanzelf een account verwijderd.
- **Export:** Beheer → Download als CSV. Het bestand bevat e-mailadressen: niet delen, weggooien na gebruik.

## 8. Handmatig testen op telefoons

Niet te automatiseren, wel nodig voor livegang. Doe dit met het testproject en de testklok op een dag in januari.

- [ ] iPhone, Safari: inloggen, check-in, common people-verzoek, feedback sturen
- [ ] Android, Chrome: hetzelfde
- [ ] De inloglink openen vanuit de Instagram-app (in-app browser): komt de app goed binnen of is de code nodig?
- [ ] De inloglink openen vanuit de Gmail-app en vanuit Apple Mail
- [ ] Inloggen met de code in plaats van de link
- [ ] Langzame verbinding (in Chrome-ontwikkelaarstools "Slow 4G"): laadschermen, geen dubbele check-in bij twee keer tikken
- [ ] Liggend scherm
- [ ] Grotere tekstgrootte (iOS: Instellingen → Beeldscherm en helderheid → Tekstgrootte; Android: Lettergrootte)
- [ ] Vliegtuigmodus net voor "Opslaan": nette foutmelding, niets kwijt na opnieuw proberen
- [ ] VoiceOver (iPhone) of TalkBack (Android): alle knoppen en vinkjes zijn voorleesbaar

## 9. Welke persoonsgegevens, en waar

Dit is een technische opsomming, geen juridisch advies. Alles staat in het Supabase-project (EU-regio), behalve waar anders vermeld.

| Gegeven | Waar | Wie ziet het |
| --- | --- | --- |
| E-mailadres | Supabase Auth (`auth.users`) | Alleen de persoon zelf en beheerders (Beheer, CSV) |
| Naam in de app | `profiles` | Andere deelnemers |
| Toestemmingen met versie en tijdstip | `consents` | De persoon zelf en beheerders |
| Check-ins: dag, de vier dagelijkse vinkjes en "getraind", tijdstip, "na middernacht" | `check_ins`, `check_in_items` | De persoon zelf en beheerders ("na middernacht": alleen beheerders) |
| Feedback: soort, tekst, tijdstip | `feedback` | De persoon zelf en beheerders |
| Common people: wie wie leerde kennen, week, notitie, status, reden van afwijzen | `meeting_claims` | De twee betrokkenen en beheerders |
| Namen van mensen die niet meedoen (vrije tekst) | `meeting_claims.other_name` | Alleen degene die het invulde en beheerders |
| Blokkades | `blocked_claimants` | Alleen degene die blokkeerde |
| Label en notitie van de beheerder | `labels` | De persoon zelf en beheerders |
| Eindstand na de challenge | `challenge_results` | De persoon zelf en beheerders |
| Inlogsessie | `localStorage` in de browser van de deelnemer | Alleen die browser |

Verder: de mailprovider verwerkt e-mailadressen om de inlogmail te sturen. Supabase en GitHub Pages houden zelf technische logboeken bij (bijvoorbeeld IP-adressen bij inloggen en paginabezoek); hoe lang staat in hun voorwaarden. De app gebruikt geen cookies voor tracking, geen analytics en laadt niets van andere domeinen dan het Supabase-project.

**Verwijderen:** een deelnemer kan onder Ik op elk moment het hele account verwijderen, en onder Feedback elk eigen bericht. Op de opruimdatum gaat de rest van de inhoud weg (hoofdstuk 7).

## 10. Open besluiten

De app werkt met deze standaardwaarden. Alles staat als instelling in `challenge_config`, behalve waar anders vermeld.

| Besluit | Standaard nu |
| --- | --- |
| Hoe lang een verzoek open staat voor bevestiging | 48 uur (`claim_expiry_hours`), voorstel |
| Bewaartermijn | Inhoud weg op 14 februari 2027 (`retention_delete_content_after`), voorstel |
| Accounts na de challenge | Niets wordt vanzelf verwijderd; Beheer toont accounts zonder activiteit |
| Afwijzen door B ("klopt niet" of "kenden we al") | Telt niet; A kan iemand anders opgeven; hetzelfde paar kan niet opnieuw |
| Telt een bevestigde ontmoeting voor allebei | Ja (`claim_counts_for_both`) |
| Mensen die niet meedoen | Vrije naam mag (`allow_free_text_person`), telt pas na goedkeuring door een beheerder. Geen uitnodigingslink in versie 1 |
| Mail naar B bij een nieuw verzoek | Niet in versie 1; B ziet het in de app |
| Maximaal aantal verzoeken per week | 3 (`max_claims_per_week`) |
| Aanmelden | Open (`registration_open`), geen maximum (`max_participants` leeg) |
| Feedback | Met naam zichtbaar voor beheerders, maximaal 10 berichten per dag van 500 tekens, weg op de opruimdatum |
| Mailprovider | Nog te kiezen |
| Branding | Tijdelijk overgenomen van de landingspagina, tot Sams branding er is |

## 11. Waar zit wat

- `src/styles/tokens.css`: alle kleuren, lettertypen, afrondingen en maten. Nu overgenomen van de landingspagina. Als Sams branding komt, pas je alleen dit bestand aan.
- `src/strings.ts`: alle Nederlandse teksten.
- `src/lib/progress.ts`: de regels voor voortgang en het label. De database (`private.progress_live`) rekent precies hetzelfde; een test vergelijkt de twee.
- `src/screens/`: de schermen. `Admin.tsx` (Beheer) wordt alleen geladen door beheerders.
- `src/backend/supabase.ts`: de koppeling met Supabase. `src/backend/mock.ts`: de nepdata.
- `../supabase/`: migraties, tests-stub en de database-README.
- `../.github/workflows/site.yml`: testen en publiceren.

Lettertypen: de tekst gebruikt Helvetica Neue, Helvetica of Arial van het apparaat zelf (Helvetica LT Pro is het merklettertype, maar de weblicentie is nog niet geregeld, dus geen fontbestanden in deze repo). Alleen Source Serif 4 (OFL) voor de zin van de dag wordt zelf gehost. Het woordmerk en het beeldmerk zijn Sams vectoren in `src/assets/`, geen lettertype. Huisstijl: `commons-workspace/work/brand/huisstijl-web.md`, variant A.
