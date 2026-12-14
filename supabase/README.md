# Database (Supabase)

Alles wat de check-in moet kunnen vertrouwen zit hier: tabellen, regels voor tijd en voortgang, en wie wat mag zien. De app in `checkin-app/` praat alleen via deze functies en regels met de database.

## Bestanden

| Bestand | Wat erin staat |
| --- | --- |
| `migrations/…01_schema.sql` | Tabellen en de instellingenrij (`challenge_config`) |
| `migrations/…02_functions.sql` | Check-in, voortgang, common people, teller. De servertijd bepaalt alles |
| `migrations/…03_security.sql` | Rechten: row level security op elke tabel, alleen de nodige functies open |
| `migrations/…04_storage.sql` | De privé-bucket `checkin-photos` en wie welke foto mag uploaden, zien en verwijderen |
| `migrations/…05_photo_rules.sql` | Foto's alleen bij een eigen, nog open dag, binnen de grootte- en aantal-grenzen |
| `migrations/…06_admin.sql` | Beheer: deelnemers, verzoeken beoordelen, label geven of intrekken. Elke functie controleert zelf of je beheerder bent |
| `migrations/…07_retention.sql` | Bewaartermijn: eindstand bewaren, inhoud verwijderen, feed dicht, het uurlijkse opruimjob en de lijst met inactieve accounts |
| `migrations/…08_start_2_januari.sql` | Start op zaterdag 2 januari: 30 dagen, common people-weken 2–8, 9–15, 16–22 en 23–29 januari |
| `tests/supabase-stub.sql` | Alleen voor de tests. Nooit op een Supabase-project draaien |

## Testen zonder Supabase-project

De tests draaien de echte migraties in een lokale Postgres (PGlite), zonder Docker:

```bash
cd checkin-app
npm test
```

Ze controleren onder andere: gisteren invullen tot 12:00 Amsterdamse tijd, de laatste dag (31 januari) tot 1 februari 12:00, dat niemand de tijd of `is_admin` kan vervalsen, dat deelnemers zonder toestemming niets zien, de common people-regels (alleen B bevestigt, 48 uur, geen dubbele paren, blokkeren), de foto-opslag, en dat de database en de app precies dezelfde voortgang berekenen.

## Toepassen op een Supabase-project

Maak het project aan in een **Europese regio** (kan later niet meer gewijzigd worden). Daarna:

1. **Database:** voer alle migraties in volgorde uit in de SQL-editor van het dashboard (of plak ze samen tussen `begin;` en `commit;`), of gebruik `supabase db push`. Supabase waarschuwt voor "destructive operations": dat zijn de `revoke`-regels die standaardrechten weghalen. Dat is de bedoeling.
2. **Authentication → URL Configuration:** zet de Site URL op het adres van de app en voeg hetzelfde adres toe bij Redirect URLs. Lokaal: `http://localhost:5173/checkin/`. Live: `https://www.commns.nl/checkin/`.
3. **Authentication → Emails:** de mail-templates kun je pas aanpassen met een eigen mailserver (SMTP). Zonder eigen SMTP bevat de inlogmail alleen een link en geen code, en verstuurt Supabase maar een paar mails per uur, alleen naar teamleden van het project. Voor livegang is eigen SMTP dus nodig. Zet dan in de templates "Magic link or OTP" en "Confirm sign up" zowel `{{ .ConfirmationURL }}` als de code `{{ .Token }}`.

Testproject (dec 2026): `commns-checkin-test`, regio Frankfurt. Migraties 01 t/m 07 staan erop (inclusief het opruimjob); 08 (start 2 januari) moet er nog op, stap 2 is gedaan, stap 3 wacht op de keuze voor een mailserver.

## Een instelling wijzigen

In de SQL-editor, bijvoorbeeld:

```sql
update public.challenge_config set claim_expiry_hours = 72;
```

Wijzig je `photo_max_bytes`, pas dan ook de bucket aan:

```sql
update storage.buckets set file_size_limit = (select photo_max_bytes from public.challenge_config) where id = 'checkin-photos';
```

## Iemand beheerder maken

```sql
update public.profiles set is_admin = true where id = (select id from auth.users where email = 'naam@voorbeeld.nl');
```

## Bewaartermijn (voorstel, nog niet bevestigd)

De datum staat in `challenge_config.retention_delete_content_after` (standaard 14 februari 2027, 14 dagen na het einde). Dit is een voorstel van de bouwopdracht en geen juridisch advies; laat het nakijken.

- Vanaf die datum is de feed dicht: niemand ziet nog check-ins of foto's van anderen.
- Elk uur (om :05) draait `private.run_retention()` via pg_cron. Vóór de datum doet het niets. Op of na de datum bewaart het per deelnemer de eindstand (dagen compleet, weken gehaald, status) in `challenge_results` en verwijdert het alle check-ins met notities, de foto-gegevens, alle common people verzoeken (ook namen van mensen die niet meedoen) en blokkades. Nog een keer draaien verandert niets.
- Wat blijft: account (naam, e-mail), toestemmingen, eindstand en labels. Deelnemers zien daarna alleen hun eindstand.
- **De fotobestanden zelf** kan de database niet weghalen. Open daarna Beheer → "Opruimen na de challenge" en druk op "Bestanden weghalen". Zet daarvoor een herinnering op 14 februari.
- Accounts worden nooit vanzelf verwijderd. Beheer → "Accounts zonder activiteit" laat zien wie al lang niets deed. Wat daarmee gebeurt is een open besluit.

Controleren of het job er staat, en het met de hand draaien (doet niets vóór de datum):

```sql
select jobname, schedule, active from cron.job where jobname = 'commns-retention';
select private.run_retention();
select * from cron.job_run_details order by start_time desc limit 5;
```

Let op in het testproject: zet je de testklok op of na de opruimdatum, dan verwijdert het job binnen een uur alle testinhoud.

## Opslag en losse bestanden

Alleen in de SQL-editor (niet bereikbaar vanuit de app):

```sql
select * from private.storage_usage;     -- foto's en MB per deelnemer
select * from private.orphaned_files();  -- bestanden zonder foto-regel, bijvoorbeeld na een afgebroken upload
```

Losse bestanden kun je daarna in Storage → `checkin-photos` weghalen. Dat geldt ook voor foto's die een beheerder uit de feed heeft verwijderd: de regel is weg, het bestand blijft staan tot je het opruimt.

## Testklok

`private.test_clock` laat de database denken dat het een ander moment is. Alleen voor het testproject. In productie moet die tabel leeg zijn:

```sql
select * from private.test_clock;   -- moet niets teruggeven in productie
```
