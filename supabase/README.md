# Database (Supabase)

Alles wat de check-in moet kunnen vertrouwen zit hier: tabellen, regels voor tijd en voortgang, en wie wat mag zien. De app in `checkin-app/` praat alleen via deze functies en regels met de database.

## Bestanden

| Bestand | Wat erin staat |
| --- | --- |
| `migrations/…01_schema.sql` | Tabellen en de instellingenrij (`challenge_config`) |
| `migrations/…02_functions.sql` | Check-in, voortgang, common people (sinds 12 uit), teller. De servertijd bepaalt alles |
| `migrations/…03_security.sql` | Rechten: row level security op elke tabel, alleen de nodige functies open |
| `migrations/…04_storage.sql` | De privé-bucket `checkin-photos` en wie welke foto mag uploaden, zien en verwijderen |
| `migrations/…05_photo_rules.sql` | Foto's alleen bij een eigen, nog open dag, binnen de grootte- en aantal-grenzen |
| `migrations/…06_admin.sql` | Beheer: deelnemers, verzoeken beoordelen (sinds 12 uit), label geven of intrekken. Elke functie controleert zelf of je beheerder bent |
| `migrations/…07_retention.sql` | Bewaartermijn: eindstand bewaren, inhoud verwijderen, feed dicht, het uurlijkse opruimjob en de lijst met inactieve accounts |
| `migrations/…08_start_2_januari.sql` | Start op zaterdag 2 januari: 30 dagen, weken 2–8, 9–15, 16–22 en 23–29 januari |
| `migrations/…09_feedback_zonder_feed.sql` | Geen feed en geen foto's meer: check-ins zijn alleen voor de deelnemer zelf en beheerders. Nieuw: feedback aan commns. Vervangt wat 04 en 05 over foto's regelden |
| `migrations/…10_common_workouts.sql` | Zes gewoontes: common workouts erbij. Per dag een vinkje "getraind", 5 per week (`workouts_per_week`) in de weken van 2–8, 9–15, 16–22 en 23–29 januari. Een week is definitief na de dag na de laatste dag; minder dan 5 kost het label. Een dag zonder training blijft compleet. Bestaande check-ins krijgen "niet getraind" |
| `migrations/…11_invullen_tot_middernacht.sql` | Een dag kun je invullen tot 23:59 de dag erna, in plaats van tot 12:00 (besluit Steffen, 24 december 2026). Intern staat de grens op `24:00`; de app toont 23:59. Daardoor is een workout-week pas definitief na de dag na de laatste dag, en kan de laatste dag (31 januari) tot 1 februari 23:59 |
| `migrations/…12_zonder_common_people.sql` | common people eruit (besluit Steffen, 28 december 2026). Het label hangt alleen nog af van de vier dagelijkse gewoontes en common workouts. Veilig: 01–11 blijven zoals ze zijn, de tabellen `meeting_claims` en `blocked_claimants` blijven bestaan maar worden leeggemaakt en zijn voor niemand meer bereikbaar. De verzoek-functies zijn dicht, ook voor beheerders. `progress_live`, `progress_for`, `run_retention` en `my_data` krijgen een versie zonder common people. Deelnemers zien elkaars naam niet meer, alleen beheerders zien namen. De kolom `common_people_weeks` blijft en betekent nu: het aantal weken met een doel voor common workouts |
| `tests/supabase-stub.sql` | Alleen voor de tests. Nooit op een Supabase-project draaien |

## Testen zonder Supabase-project

De tests draaien de echte migraties in een lokale Postgres (PGlite), zonder Docker:

```bash
cd checkin-app
npm test
```

Ze controleren onder andere: gisteren invullen tot 23:59 Amsterdamse tijd, de laatste dag (31 januari) tot 1 februari 23:59, dat niemand de tijd of `is_admin` kan vervalsen, dat deelnemers elkaars check-ins en feedback niet zien, dat common people uit staat (geen verzoeken, geen blokkades, ook niet bij een database die al verzoeken had), common workouts (5 per week, pas definitief na de dag na de laatste dag van de week, niet op 30 en 31 januari) en dat de database en de app precies dezelfde voortgang berekenen.

## Toepassen op een Supabase-project

Maak het project aan in een **Europese regio** (kan later niet meer gewijzigd worden). Daarna:

1. **Database:** voer alle migraties in volgorde uit in de SQL-editor van het dashboard (of plak ze samen tussen `begin;` en `commit;`), of gebruik `supabase db push`. Supabase waarschuwt voor "destructive operations": dat zijn de `revoke`-regels die standaardrechten weghalen. Dat is de bedoeling.
2. **Authentication → URL Configuration:** zet de Site URL op het adres van de app en voeg hetzelfde adres toe bij Redirect URLs. Lokaal: `http://localhost:5173/checkin/`. Live: `https://www.commns.nl/checkin/`.
3. **Authentication → Emails:** de mail-templates kun je pas aanpassen met een eigen mailserver (SMTP). Zonder eigen SMTP bevat de inlogmail alleen een link en geen code, en verstuurt Supabase maar een paar mails per uur, alleen naar teamleden van het project. Voor livegang is eigen SMTP dus nodig. Zet dan in de templates "Magic link or OTP" en "Confirm sign up" zowel `{{ .ConfirmationURL }}` als de code `{{ .Token }}`.

Testproject (dec 2026): `commns-checkin-test`, regio West EU (Ierland). Migraties 01 t/m 07 staan erop (inclusief het opruimjob); 08 (start 2 januari), 09 (feedback, zonder feed en foto's), 10 (common workouts), 11 (invullen tot 23:59) en 12 (zonder common people) moeten er nog op, in die volgorde. Migratie 09 verwijdert de testfoto's en notities uit de database; verwijder daarna de bucket `checkin-photos` in het dashboard. Stap 2 is gedaan, stap 3 wacht op de keuze voor een mailserver.

## Een instelling wijzigen

In de SQL-editor, bijvoorbeeld:

```sql
update public.challenge_config set workouts_per_week = 4;
```

## Iemand beheerder maken

```sql
update public.profiles set is_admin = true where id = (select id from auth.users where email = 'naam@voorbeeld.nl');
```

## Bewaartermijn (voorstel, nog niet bevestigd)

De datum staat in `challenge_config.retention_delete_content_after` (standaard 14 februari 2027, 14 dagen na het einde). Dit is een voorstel van de bouwopdracht en geen juridisch advies; laat het nakijken.

- Vanaf die datum kan niemand meer feedback sturen. Download de feedback vóór die datum in Beheer als je die wilt bewaren (zonder namen).
- Elk uur (om :05) draait `private.run_retention()` via pg_cron. Vóór de datum doet het niets. Op of na de datum bewaart het per deelnemer de eindstand (dagen compleet, weken gehaald, status) in `challenge_results` en verwijdert het alle check-ins, alle feedback, en (voor de zekerheid) alles wat nog in de oude common people-tabellen staat. Nog een keer draaien verandert niets.
- Wat blijft: account (naam, e-mail), toestemmingen, eindstand en labels. Deelnemers zien daarna alleen hun eindstand.
- Accounts worden nooit vanzelf verwijderd. Beheer → "Accounts zonder activiteit" laat zien wie al lang niets deed. Wat daarmee gebeurt is een open besluit.

Controleren of het job er staat, en het met de hand draaien (doet niets vóór de datum):

```sql
select jobname, schedule, active from cron.job where jobname = 'commns-retention';
select private.run_retention();
select * from cron.job_run_details order by start_time desc limit 5;
```

Let op in het testproject: zet je de testklok op of na de opruimdatum, dan verwijdert het job binnen een uur alle testinhoud.

## Testklok

`private.test_clock` laat de database denken dat het een ander moment is. Alleen voor het testproject. In productie moet die tabel leeg zijn:

```sql
select * from private.test_clock;   -- moet niets teruggeven in productie
```
