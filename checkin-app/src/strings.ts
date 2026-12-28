// All text participants see. Dutch, calm, direct. The brand name is always lowercase: commns.
// Habit names stay English (decided by Steffen). Five habits: four every day and common workouts
// (5 trainings a week). common people left the challenge on 28 December 2026 (decision Steffen).
// The internal key "foods" stays; the name is "common food".

export type DailyRuleKey = "mornings" | "foods" | "hours" | "steps";

/**
 * short: always visible under the name. explain: the longer text behind "Uitleg".
 * Rules confirmed by Steffen on 24 December 2026: nothing ultra-processed (processed is fine),
 * no social media the first 3 hours after getting up (every day), a training is at least
 * 45 minutes (a brisk walk does not count, the run on 2 January does), mornings also at the weekend.
 */
export const rules: Record<DailyRuleKey | "workouts", { name: string; short: string; explain: string }> = {
  mornings: {
    name: "common mornings",
    short: "Voor 6:00 uit bed.",
    explain: "Elke dag voor 6:00 uit bed, ook in het weekend. Tip: zet je wekker aan de andere kant van de kamer en leg je kleren de avond ervoor klaar.",
  },
  foods: {
    name: "common food",
    short: "Niets ultrabewerkt.",
    explain: "Bewerkt mag gewoon, zoals brood, kaas of yoghurt. Ultrabewerkt niet: denk aan chips, frisdrank, snoep, kant-en-klaarmaaltijden en vleesvervangers met een lange lijst onbekende ingrediënten. Tip: herken je de helft van de ingrediënten niet, laat het dan liggen.",
  },
  hours: {
    name: "common hours",
    short: "De eerste 3 uur geen social media.",
    explain: "De eerste 3 uur nadat je opstaat open je geen social media, ook op je vrije dagen. Tip: haal de apps van je beginscherm of zet een focusstand aan die vanzelf stopt.",
  },
  steps: {
    name: "common steps",
    short: "10.000 stappen per dag.",
    explain: "Elke dag 10.000 stappen, geteld door je telefoon of horloge. Tip: een wandeling na het eten of een halte eerder uitstappen tikt snel aan.",
  },
  workouts: {
    name: "common workouts",
    short: "5 keer per week trainen.",
    explain:
      "Vijf trainingen per week, van zaterdag tot en met vrijdag. Een training duurt minstens 45 minuten; een stevige wandeling telt niet, de run van 2 januari wel. Vink elke dag aan of je trainde, een dag zonder training telt gewoon als compleet. Tip: zet je trainingen aan het begin van de week in je agenda.",
  },
};

/**
 * One line per challenge day (day 1 = Saturday 2 January, day 30 = Sunday 31 January).
 * Own words, no quotes from famous people, no full stop at the end (Steffen, 24 December 2026).
 */
export const dayLines: string[] = [
  "Dag 1, en je doet het niet alleen",
  "Ook op zondag om 6 uur op, respect",
  "Eerste maandag, gewoon doen",
  "Niemand heeft om 6 uur zin, je staat toch op",
  "Woensdag, de week is al half voorbij",
  "Donderdag, de eerste week is bijna rond",
  "Laatste dag van week 1, staan je 5 trainingen erop?",
  "Week 2, nu begint het pas echt",
  "Geen training vandaag? Die 10.000 stappen moeten nog steeds",
  "Maandag weer, je weet inmiddels hoe het werkt",
  "Op dit moment vinkt iemand anders precies hetzelfde aan als jij",
  "Boodschappen doen zonder ultrabewerkt spul is eigenlijk ook een sport",
  "Je telefoon overleeft die eerste 3 uur echt wel",
  "Week 2 zit erop, bijna de helft",
  "Halverwege, kijk even terug wat je al gedaan hebt",
  "Zondagochtend voor 6 uur op, je bent echt niet de enige",
  "Blue Monday? Wij noemen het gewoon maandag",
  "Deel je ochtend eens in de groep, er leest altijd wel iemand mee",
  "Nu stoppen de meeste voornemens, goed dat dit geen voornemen is",
  "Twee derde gedaan, en in december twijfelde je nog",
  "Laatste dag van week 3, nog een training nodig? Vanavond dan",
  "De laatste week, gewoon doorgaan nu",
  "Geen zin vandaag? Komt meestal vanzelf als je eenmaal bezig bent",
  "Laatste maandag van de challenge, die wekker ken je inmiddels wel",
  "Train eens samen met iemand uit de groep, dan sla je minder snel over",
  "Nog 5 dagen, dit kun je inmiddels met je ogen dicht",
  "Wat nu vanzelf gaat, kostte een maand geleden nog moeite",
  "Laatste dag om je 5 trainingen te halen, daarna nog 2 dagen",
  "Geen trainingsdoel meer, alleen nog je vier vinkjes",
  "Laatste dag, je deed het niet alleen en dat was precies de bedoeling",
];

export const dailyRuleOrder: DailyRuleKey[] = ["mornings", "foods", "hours", "steps"];
/** The five habits in the order they are introduced. */
export const habitOrder = [...dailyRuleOrder, "workouts"] as const;

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const t = {
  brand: "commns",
  challenge: "common habits",
  label: "pre-launch member",

  nav: { today: "Vandaag", week: "Week", feedback: "Feedback", me: "Ik" },

  progress: {
    dayOf: (day: number, total: number) => `Dag ${day} van ${total}`,
    daysLeftBig: (n: number) => `nog ${n} ${plural(n, "dag", "dagen")}`,
    daysLeftSmall: "tot pre-launch member",
    startsIn: (n: number) => `start over ${n} ${plural(n, "dag", "dagen")}`,
    startsOn: "Zaterdag 2 januari gaat common habits van start.",
    lastDayOpenBig: "bijna klaar",
    lastDayOpenSmall: "De laatste dag kun je vandaag nog invullen, tot 23:59. Daarna volgt pre-launch member.",
    completeCount: (done: number, total: number) => `${done} van ${total} dagen compleet`,
    lostBig: "je doet nog gewoon mee",
    lostSmall:
      "Het label pre-launch member zit er niet meer in. Je kunt gewoon blijven inchecken en je hoort nog steeds bij de community.",
    finishedEligibleBig: "je hebt het gehaald",
    finishedEligibleSmall: "Het label pre-launch member volgt.",
    provisionalSmall: "Je laatste dag kan nog tot 1 februari 23:59. Daarna is het definitief en volgt het label.",
    awardedBig: "pre-launch member",
    awardedSmall: "Dank dat je erbij was, vanaf dag één.",
    endedLostBig: "common habits is klaar",
    endedLostSmall: "Dank dat je bent blijven meedoen.",
    sliderLabel: (day: number, total: number) => (day < 1 ? `Nog niet begonnen, ${total} dagen` : `Dag ${Math.min(day, total)} van ${total}`),
    /** The small line under the bar in the black area. */
    dayLeft: (day: number, total: number, left: number) => `dag ${day} van ${total}, nog ${left} ${plural(left, "dag", "dagen")}`,
    dayLost: (day: number, total: number) => `dag ${day} van ${total}, je doet nog gewoon mee`,
    dayOnly: (day: number, total: number) => `dag ${day} van ${total}`,
    /** The big serif line outside the 30 days (inside them it is the line of the day). */
    statementStart: "Zaterdag 2 januari gaan we van start",
    statementLastDay: "Bijna klaar",
    statementDone: "Je hebt het gehaald",
    statementAwarded: "Pre-launch member",
    statementEnded: "common habits is klaar",
    startsInSmall: (n: number) => `nog ${n} ${plural(n, "dag", "dagen")} tot de start`,
  },

  strip: {
    title: (n: number) => `${n} dagen`,
    complete: (done: number, total: number) => `${done} van ${total} compleet`,
    week: (n: number) => `Week ${n}`,
    lastDays: "30–31",
    legendComplete: "compleet",
    legendPartial: "niet alles gehaald",
    legendMissed: "gemist",
    legendToday: "vandaag",
    legendFuture: "nog niet",
    legendWorkout: "getraind",
    workouts: "workouts",
    workoutCount: (n: number, target: number) => `${n}/${target}`,
    weekState: {
      none: "geen weekdoel",
      open: "open",
      met: "gehaald",
      unmet: "niet gehaald",
      future: "",
    },
    cell: {
      complete: "compleet",
      partial: "ingevuld, niet alles gehaald",
      open: "nog in te vullen",
      missedEmpty: "niet ingevuld",
      missedPartial: "niet alles gehaald",
      future: "nog niet",
      today: "vandaag",
      workout: "getraind",
    },
  },

  rulesIntro: { title: "De vijf gewoontes" },
  dayLine: (n: number) => `Zin van dag ${n}`,

  yesterday: {
    prompt: "Gisteren kun je vandaag nog invullen, tot 23:59.",
    button: "Gisteren invullen",
    back: "Terug naar vandaag",
  },

  form: {
    titleToday: "Vandaag",
    titleYesterday: "Gisteren",
    explain: "Uitleg",
    met: "gehaald",
    notMet: "niet gehaald",
    optional: "optioneel",
    daily: "Elke dag",
    notAllHint:
      "Zet je niet alle vier dagelijkse gewoontes aan, dan telt deze dag niet mee voor pre-launch member. Inchecken mag altijd, en je doet gewoon mee.",
    workoutTitle: "Deze week",
    workoutSwitch: "Getraind",
    workoutCount: (n: number, target: number) => `${n} van ${target} deze week`,
    workoutMet: (n: number, target: number) => `${n} van ${target} deze week, weekdoel gehaald`,
    workoutNone: "30 en 31 januari hebben geen weekdoel voor common workouts.",
    submit: "Inchecken",
    update: "Opslaan",
    submitting: "Bezig…",
    doneTitleAll: "Ingecheckt.",
    doneTitlePartial: "Ingecheckt.",
    /** A different reaction each day (picked by date, so it stays the same when you reload). */
    doneAll: [
      "Alle vier gehaald, lekker bezig",
      "Weer een dag binnen",
      "Zo, die staat",
      "Alles aangevinkt, tot morgen",
      "Vier van de vier, netjes",
      "Weer gelukt, en je deed het niet alleen",
      "Dag binnen, die pakt niemand je meer af",
    ],
    donePartial: [
      "Eerlijk ingevuld, morgen weer een kans",
      "Niet alles gelukt, je doet nog steeds gewoon mee",
      "Eerlijk is eerlijk, morgen is een nieuwe dag",
      "Ingevuld is ingevuld, morgen pak je de rest",
    ],
    editUntil: (when: string) => `Aanpassen kan tot ${when}.`,
    edit: "Aanpassen",
    closed: "Deze dag is gesloten.",
    error: "Opslaan lukte niet. Controleer je verbinding en probeer het opnieuw.",
    feedbackAsk: "Liep je ergens tegenaan of mis je iets?",
    feedbackLink: "Laat het ons weten",
  },

  counter: {
    line: (inRunning: number, total: number) => `${inRunning} van ${total} deelnemers nog in de running`,
    explain: "Nog in de running betekent: nog geen dag en geen trainingsweek gemist.",
  },

  week: {
    kicker: "common workouts",
    sub: (n: number) => `${n} keer trainen per week`,
    workoutsValue: (n: number, target: number) => `${n} van ${target}`,
    dataWorkouts: "common workouts",
    title: (n: number) => `Week ${n}`,
    titleNone: "common workouts",
    range: (from: string, to: string) => `${from} – ${to}`,
    state: { future: "nog niet", open: "open", met: "gehaald", unmet: "niet gehaald" },
    lastDays: "30 en 31 januari hebben geen weekdoel voor common workouts. De vier dagelijkse gewoontes gelden wel.",
    cancel: "Annuleren",
  },

  archive: {
    title: "Wat bewaard is",
    body: (date: string) =>
      `Op ${date} zijn alle check-ins en feedback verwijderd. Alleen je eindstand en je label zijn bewaard.`,
    workoutWeeks: (met: number, total: number) => `${met} van ${total} weken common workouts`,
    weekClosed: "De challenge is afgelopen.",
  },

  feedback: {
    title: "Feedback",
    statement: "Waar loop je tegenaan?",
    back: "Terug naar Ik",
    sub: "Wat kunnen we beter doen? Eén zin is genoeg, en je kunt zo vaak iets sturen als je wilt.",
    kindLabel: "Waar gaat het over?",
    kinds: { hard: "Dit vind ik moeilijk", missing: "Dit mis ik", more: "Hier wil ik meer van", less: "Hier wil ik minder van" },
    question: {
      hard: "Wat vind je moeilijk?",
      missing: "Wat mis je nog?",
      more: "Wat wil je vaker zien of doen?",
      less: "Wat mag er minder?",
    },
    privacy: "Alleen commns leest dit, met je naam erbij. Andere deelnemers zien het niet. Gebruiken we het in onze content, dan zonder je naam.",
    send: "Versturen",
    sending: "Bezig…",
    sent: "Dank je. We lezen alles.",
    mineTitle: "Wat je eerder stuurde",
    delete: "Verwijderen",
    deleteYes: "Ja, verwijderen",
    closed: "De challenge is afgelopen en alle feedback is verwijderd.",
    community: "Foto's en verhalen deel je in de community.",
  },

  me: {
    title: "Ik",
    hello: (name: string) => `Hoi ${name}`,
    bandSmall: "Je naam, je gegevens en je feedback",
    feedbackTitle: "Feedback",
    feedbackBody: "Loop je ergens tegenaan, mis je iets of wil je ergens meer van? Laat het weten, alleen commns leest het.",
    feedbackButton: "Feedback geven",
    nameLabel: "Je naam",
    nameHint: "Alleen commns ziet je naam, bij je check-ins en je feedback. Andere deelnemers zien hem niet.",
    save: "Opslaan",
    saved: "Opgeslagen.",
    consentTitle: "Toestemming",
    participation: "Meedoen met common habits",
    given: (date: string, version: string) => `Gegeven op ${date} (versie ${version})`,
    storedTitle: "Wat er van je bewaard wordt",
    email: "E-mailadres",
    joined: "Aangemeld op",
    checkIns: "Check-ins",
    feedback: "Feedback",
    retention: "Check-ins en feedback worden na afloop van de challenge verwijderd. De precieze datum staat in de privacyverklaring.",
    privacy: "Privacyverklaring",
    signOut: "Uitloggen",
    admin: "Beheer",
    dangerTitle: "Account verwijderen",
    dangerBody: "Dit verwijdert je account, je check-ins en je feedback. Dit kan niet ongedaan worden gemaakt.",
    deleteAccount: "Account verwijderen",
    deleteAccountYes: "Ja, verwijder alles",
    deleted: "Je account en je gegevens zijn verwijderd. Dank dat je meedeed.",
  },

  login: {
    title: "Inloggen",
    /** Two lines: break after the comma. */
    statement: ["Nieuw jaar, zelfde jij,", "maar dan samen"],
    intro: "Log in met je e-mailadres. Je krijgt een mail met een code van 6 cijfers. Een wachtwoord is niet nodig.",
    emailLabel: "E-mailadres",
    send: "Stuur inlogcode",
    sending: "Versturen…",
    checkTitle: "Check je mail",
    checkBody: (email: string) => `We stuurden een code naar ${email}. Vul hem hieronder in.`,
    codeLabel: "Code uit de mail",
    verify: "Inloggen",
    verifying: "Even kijken…",
    resend: "Opnieuw sturen",
    resendIn: (s: number) => `Opnieuw sturen kan over ${s} s`,
    resent: "Nieuwe code verstuurd. De vorige werkt niet meer.",
    otherEmail: "Ander e-mailadres",
    spam: "Geen mail gezien? Kijk ook in je spam.",
    linkFailed: "De inloglink werkte niet. Vraag hieronder een inlogcode aan.",
  },

  welcome: {
    title: "Welkom",
    intro: "Nog één stap, dan doe je mee met common habits.",
    participationTitle: "Meedoen",
    participationBody: "Je naam, je check-ins en je feedback ziet alleen commns, niet de andere deelnemers, zodat we weten wie pre-launch member wordt en wat er beter kan. Na de challenge worden je check-ins en je feedback verwijderd. Je eindstand en je label blijven.",
    participationCheck: "Ik doe mee en ga akkoord met de privacyverklaring.",
    privacyLink: "Lees de privacyverklaring",
    join: "Doe mee",
    joining: "Even geduld…",
    needConsent: "Vink aan dat je meedoet om verder te gaan.",
  },

  admin: {
    title: "Beheer",
    sub: "Alleen zichtbaar voor beheerders.",
    noAccess: "Dit scherm is alleen voor beheerders.",
    summary: {
      participants: "deelnemers",
      running: "nog in de running",
      eligible: "klaar voor het label",
      awarded: "label gegeven",
    },
    feedbackTitle: "Feedback",
    feedbackEmpty: "Nog geen feedback.",
    feedbackAll: (n: number) => `Alles (${n})`,
    feedbackMore: (n: number) => `Toon alle ${n}`,
    feedbackExport: "Download als CSV, zonder namen",
    feedbackExportHint: "Alle feedback wordt verwijderd op de opruimdatum. Download hem daarvoor als je hem wilt bewaren.",
    labelTitle: "Label pre-launch member",
    labelIntro: "Het label gaat alleen naar wie definitief klaar is (vanaf 2 februari, alle weken afgerond). De app geeft het nooit vanzelf.",
    bulk: (n: number) => `Geef het label aan iedereen die klaar is (${n})`,
    bulkNone: "Er is nu niemand die klaar is en nog geen label heeft.",
    bulkConfirm: (n: number) => `Deze ${n} krijgen het label:`,
    bulkYes: "Ja, geef het label",
    bulkDone: (n: number) => `${n} ${n === 1 ? "label" : "labels"} gegeven.`,
    participantsTitle: "Deelnemers",
    filter: "Toon",
    sort: "Sorteer op",
    filters: {
      all: "Iedereen",
      on_track: "Op schema",
      label_lost: "Label niet meer haalbaar",
      provisionally_eligible: "Klaar, nog voorlopig",
      finished_eligible: "Klaar voor het label",
      not_started: "Nog niet gestart",
      awarded: "Label gegeven",
      after_midnight: "Na middernacht ingevuld",
    } as Record<string, string>,
    sorts: { name: "Naam", days: "Dagen compleet", status: "Status" } as Record<string, string>,
    status: {
      not_started: "nog niet gestart",
      on_track: "op schema",
      label_lost: "label niet meer haalbaar",
      provisionally_eligible: "klaar, nog voorlopig",
      finished_eligible: "klaar voor het label",
    } as Record<string, string>,
    daysLine: (complete: number, elapsed: number, missed: number) => `${complete} van ${elapsed} dagen compleet · ${missed} gemist`,
    weeksLine: (workoutsMet: number, total: number) => `workouts ${workoutsMet}/${total}`,
    afterMidnight: (days: string) => `Na middernacht ingevuld: ${days}`,
    noParticipation: "geen toestemming om mee te doen",
    adminTag: "beheerder",
    labelGiven: (date: string) => `Label gegeven op ${date}`,
    give: "Label geven",
    giveAnyway: "Toch label geven",
    forceNote: "Waarom? (verplicht bij een uitzondering)",
    forceYes: "Geef het label",
    revoke: "Intrekken",
    revokeYes: "Ja, intrekken",
    none: "Niemand gevonden.",
    exportTitle: "Exporteren",
    exportWarning: "Het bestand bevat e-mailadressen. Bewaar het niet langer dan nodig en deel het niet.",
    exportButton: "Download als CSV",
    configTitle: "Instellingen",
    configIntro: "Alleen te lezen. Wijzigen gaat met SQL, zie supabase/README.md.",
    config: {
      period: "Periode",
      grace: "Gisteren invullen tot",
      workouts: "Trainingen per week",
    },
    retention: "Opruimen op",
    cleanupTitle: "Opruimen na de challenge",
    cleanupIntro: (date: string) =>
      `Op ${date} verwijdert de database vanzelf de check-ins en feedback. De eindstand per deelnemer en de labels blijven. Deze datum is een voorstel en nog niet bevestigd.`,
    cleanupPending: (date: string) => `Nog niet gebeurd. Gepland op ${date}.`,
    cleanupDone: (date: string) => `Gedaan op ${date}.`,
    inactiveTitle: "Accounts zonder activiteit",
    inactiveIntro: "Er wordt niets vanzelf verwijderd. Wat er met oude accounts gebeurt, is nog een open besluit.",
    inactiveDays: "Geen activiteit in de laatste",
    inactiveDaysUnit: "dagen",
    inactiveNone: "Geen accounts gevonden.",
    lastActive: (date: string) => `laatst actief ${date}`,
  },

  /** Changing this text? Also change `version` and challenge_config.participation_policy_version (README ch. 8). */
  privacyPage: {
    title: "Privacy bij common habits",
    version: "versie 2026-12-28",
    intro: "Kort en duidelijk: welke gegevens de check-in app van je heeft, waarom, en hoe je ze weer weghaalt.",
    sections: [
      {
        title: "Wie zijn wij",
        body: ["commns is een merk van Steffen Visser en Tom Versmissen. Het bedrijf Commns B.V. is in oprichting. Zolang de B.V. er nog niet is, zijn Steffen en Tom samen verantwoordelijk voor je gegevens. Vragen? Mail naar tom@commns.nl."],
      },
      {
        title: "Welke gegevens",
        body: ["Als je meedoet met common habits, bewaren we:"],
        list: [
          "je e-mailadres, om in te loggen;",
          "de naam die je in de app kiest;",
          "je toestemming om mee te doen: wanneer je die gaf en bij welke versie van deze tekst;",
          "je check-ins: per dag of je de vier dagelijkse gewoontes haalde, of je trainde, en wanneer je incheckte;",
          "je feedback aan commns;",
          "je eindstand en of je het label pre-launch member kreeg.",
        ],
        after: ["We gebruiken in de app geen advertentie- of trackingcookies en geen analytics. Je browser onthoudt alleen dat je bent ingelogd."],
      },
      {
        title: "Waarom",
        body: [
          "Om de challenge te laten werken: je check-ins bijhouden en bepalen wie het label pre-launch member krijgt. Dat doen we omdat je meedoet en daar toestemming voor gaf.",
          "Om van je feedback te leren, zodat de challenge en commns beter worden. Gebruiken we iets uit je feedback in onze content, dan altijd zonder je naam.",
        ],
      },
      {
        title: "Wie ziet wat",
        body: ["Je naam, je e-mailadres, je check-ins en je feedback ziet alleen commns. Andere deelnemers zien in de app niets van jou. Zij zien alleen hoeveel mensen er meedoen en hoeveel er nog in de running zijn."],
      },
      {
        title: "Wie helpt ons",
        body: ["We verkopen je gegevens nooit. Wel gebruiken we een paar diensten die ze voor ons opslaan of versturen:"],
        list: [
          "Supabase: de database en het inloggen. De database staat in Frankfurt.",
          "Brevo: het versturen van de mail met je inlogcode.",
          "GitHub Pages: de hosting van commns.nl. GitHub bewaart om veiligheidsredenen het IP-adres van bezoekers.",
        ],
        after: ["De database staat in de EU, maar deze diensten kunnen ook gegevens buiten de EU verwerken, zoals in de Verenigde Staten en Singapore. Dat doen ze onder de modelcontracten van de Europese Commissie of het EU-VS-gegevensprivacykader."],
      },
      {
        title: "Hoe lang",
        body: [
          "Op 14 februari 2027 verwijderen we alle check-ins en feedback. We bewaren dan alleen je eindstand en je label.",
          "Je e-mailadres, je naam, je eindstand en je label bewaren we zolang je account bestaat. Je kunt je account altijd zelf verwijderen. Dan zijn al je gegevens direct uit de app weg.",
        ],
      },
      {
        title: "Je rechten",
        body: [
          "Onder Ik zie je wat er van je bewaard wordt en kun je je hele account verwijderen. Onder Feedback kun je elk eigen bericht verwijderen.",
          "Je mag altijd vragen welke gegevens we van je hebben, ze laten aanpassen of laten verwijderen, en bezwaar maken. Je kunt je toestemming ook altijd intrekken. Mail naar tom@commns.nl, we reageren binnen een maand.",
          "Ben je het niet eens met hoe we met je gegevens omgaan, dan kun je een klacht indienen bij de Autoriteit Persoonsgegevens (autoriteitpersoonsgegevens.nl).",
        ],
      },
    ] as { title: string; body: string[]; list?: string[]; after?: string[] }[],
    back: "Terug",
  },

  placeholder: {
    title: "Komt in een volgende stap",
    body: "Dit scherm is nog niet gebouwd.",
  },

  errors: {
    loadFailed: "Laden lukte niet. Probeer het zo opnieuw.",
    retry: "Opnieuw",
    noBackend: "Er is nog geen Supabase-project gekoppeld. Start lokaal met npm run dev:mock om de app met nepdata te bekijken.",
  },
};

const errorCodes: Record<string, string> = {
  day_closed: "Deze dag is gesloten.",
  invalid_name: "Kies een naam van 1 tot 40 tekens.",
  note_too_long: "Je tekst is te lang.",
  invalid_email: "Dit e-mailadres klopt niet.",
  feedback_empty: "Schrijf eerst iets op.",
  feedback_limit: "Je hebt vandaag al veel gestuurd. Probeer het morgen opnieuw.",
  feedback_closed: "Feedback sturen kan niet meer, de challenge is afgelopen.",
  not_allowed: "Dat mag niet.",
  not_eligible: "Deze persoon is nog niet klaar voor het label.",
  note_required: "Schrijf erbij waarom je een uitzondering maakt.",
  invalid_code: "Deze code klopt niet of is verlopen.",
  rate_limited: "Er zijn net te veel mails verstuurd. Probeer het over een paar minuten opnieuw.",
  registration_closed: "Aanmelden is gesloten.",
  registration_full: "De challenge zit vol.",
};

/** Dutch text for an error code from the database (or a generic message). */
export function errorText(err: unknown): string {
  const code = err instanceof Error ? err.message : "";
  return errorCodes[code] ?? "Dat lukte niet. Controleer je verbinding en probeer het opnieuw.";
}

const shortFmt = new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "long", timeZone: "UTC" });
/** "12 januari" */
export function formatShort(isoDate: string): string {
  return shortFmt.format(new Date(`${isoDate}T12:00:00Z`));
}

const dateTimeFmt = new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Amsterdam" });
/** "28 december 2026" for a timestamp */
export function formatDate(ts: string): string {
  return dateTimeFmt.format(new Date(ts));
}

const weekdayFmt =new Intl.DateTimeFormat("nl-NL", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** "dinsdag 12 januari" for an ISO date (yyyy-mm-dd). */
export function formatDay(isoDate: string): string {
  return weekdayFmt.format(new Date(`${isoDate}T12:00:00Z`));
}
