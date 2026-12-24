// All text participants see. Dutch, calm, direct. The brand name is always lowercase: commns.
// Habit names stay English (decided by Steffen). Six habits (decision 15 December 2026): four every day,
// common workouts (5 trainings a week) and common people (one new person a week).
// The internal key "foods" stays; the name is "common food".

export type DailyRuleKey = "mornings" | "foods" | "hours" | "steps";

/**
 * short: always visible under the name. explain: the longer text behind "Uitleg".
 * Rules confirmed by Steffen on 24 December 2026: nothing ultra-processed (processed is fine),
 * no social media the first 3 hours after getting up (every day), a training is at least
 * 45 minutes (a brisk walk does not count, the run on 2 January does), getting to know someone
 * online or by chatting counts, mornings also at the weekend.
 */
export const rules: Record<DailyRuleKey | "workouts" | "people", { name: string; short: string; explain: string }> = {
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
  people: {
    name: "common people",
    short: "Elke week iemand nieuw leren kennen.",
    explain:
      "Elke week leer je minstens één nieuw iemand uit de community kennen, en die persoon bevestigt het in de app. Online telt ook: even appen en elkaar echt leren kennen is genoeg. Tip: vraag iemand mee voor koffie of een training, of stuur iemand uit de groep een berichtje.",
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
  "Al iemand nieuw leren kennen deze week? Je hebt nog tot en met morgen",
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
  "Er zitten nog genoeg mensen in de community die je nog niet kent",
  "Nu stoppen de meeste voornemens, goed dat dit geen voornemen is",
  "Twee derde gedaan, en in december twijfelde je nog",
  "Laatste dag van week 3, nog een training nodig? Vanavond dan",
  "De laatste week, gewoon doorgaan nu",
  "Geen zin vandaag? Komt meestal vanzelf als je eenmaal bezig bent",
  "Laatste maandag van de challenge, die wekker ken je inmiddels wel",
  "Train eens met iemand nieuw, workout en common people in één keer",
  "Nog 5 dagen, dit kun je inmiddels met je ogen dicht",
  "Wat nu vanzelf gaat, kostte een maand geleden nog moeite",
  "Laatste weekdoel vandaag, daarna nog 2 dagen",
  "Geen weekdoelen meer, alleen nog je vier vinkjes",
  "Laatste dag, je deed het niet alleen en dat was precies de bedoeling",
];

export const dailyRuleOrder: DailyRuleKey[] = ["mornings", "foods", "hours", "steps"];
/** The six habits in the order they are introduced. */
export const habitOrder = [...dailyRuleOrder, "workouts", "people"] as const;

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
    perWeek: "per week",
    people: "people",
    workouts: "workouts",
    workoutCount: (n: number, target: number) => `${n}/${target}`,
    weekState: {
      none: "geen weekdoel",
      open: "open",
      pending: "wacht",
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

  rulesIntro: { title: "De zes gewoontes" },
  dayLine: (n: number) => `Zin van dag ${n}`,

  confirmations: {
    waiting: (n: number) => `${n} ${plural(n, "bevestiging wacht", "bevestigingen wachten")} op je`,
    from: (name: string, week: number) => `${name}, week ${week}`,
    open: "Bekijken",
  },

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
    explain: "Nog in de running betekent: nog geen dag en geen week gemist.",
  },

  week: {
    kicker: "common people",
    sub: "5 keer trainen en iemand nieuw leren kennen",
    workoutsValue: (n: number, target: number) => `${n} van ${target}`,
    peopleNone: "nog niemand",
    dataWorkouts: "common workouts",
    dataPeople: "common people",
    title: (n: number) => `Week ${n}`,
    titleNone: "common people",
    intro: "Leer elke week minstens één nieuw persoon uit de community kennen. Die persoon bevestigt het hier in de app.",
    range: (from: string, to: string) => `${from} – ${to}`,
    state: { future: "nog niet", open: "open", pending: "in afwachting", met: "gehaald", unmet: "niet gehaald" },
    questionTitle: "Vraag van de week",
    questionHint: "Weet je niet waar je moet beginnen? Vraag bijvoorbeeld:",
    questions: [
      "Wat wil jij deze maand eindelijk eens volhouden?",
      "Hoe laat stond jij vanochtend op, eerlijk?",
      "Wat is jouw favoriete training, en waarom?",
      "Wat neem jij mee uit deze maand?",
    ],
    lastDays: "30 en 31 januari hebben geen weekdoel voor common people en common workouts. De vier dagelijkse gewoontes gelden wel.",
    incomingTitle: (n: number) => (n === 1 ? "Iemand wacht op jouw bevestiging" : `${n} mensen wachten op jouw bevestiging`),
    incomingBody: (name: string, week: number) => `${name} zegt dat jullie elkaar in week ${week} hebben leren kennen.`,
    timeLeft: (h: number) => (h < 1 ? "nog minder dan een uur om te reageren" : `nog ${h} uur om te reageren`),
    hoursLeftShort: (h: number) => (h < 1 ? "nog minder dan een uur" : `nog ${h} uur`),
    confirm: "Bevestigen",
    notTrue: "Klopt niet",
    alreadyKnew: "Kenden we al",
    block: (name: string) => `${name} blokkeren`,
    blockConfirm: (name: string) => `${name} kan je dan geen verzoeken meer sturen. ${name} krijgt daar geen melding van.`,
    blockYes: "Blokkeren",
    cancel: "Annuleren",
    responded: "Dank je, verwerkt.",
    formTitle: "Wie heb je deze week leren kennen?",
    searchLabel: "Zoek een deelnemer",
    searchPlaceholder: "Naam",
    noResults: "Geen deelnemer gevonden met die naam.",
    freeTextToggle: "Iemand die niet meedoet aan de challenge",
    freeTextBack: "Toch een deelnemer zoeken",
    freeTextLabel: "Naam",
    freeTextHint: "Doet deze persoon niet mee, dan beoordeelt commns je verzoek. Alleen jij en de beheerder zien deze naam.",
    noteLabel: "Waar leerden jullie elkaar kennen?",
    send: "Vraag bevestiging",
    sending: "Bezig…",
    chosen: (name: string) => `Gekozen: ${name}`,
    change: "Wijzigen",
    sent: "Verstuurd. Je ziet hieronder wanneer er gereageerd is.",
    claimStatus: {
      pending: (name: string) => `wacht op ${name}`,
      pendingAdmin: "wacht op beoordeling door commns",
      confirmed: "bevestigd",
      admin_approved: "goedgekeurd",
      declined: "niet bevestigd",
      expired: "verlopen, geen reactie",
      admin_rejected: "niet goedgekeurd",
    },
    retryHint: "Telt niet mee. Je kunt deze week nog iemand anders opgeven.",
    limitReached: "Je hebt het maximale aantal verzoeken voor deze week gedaan.",
  },

  archive: {
    title: "Wat bewaard is",
    body: (date: string) =>
      `Op ${date} zijn alle check-ins, feedback en common people-verzoeken verwijderd. Alleen je eindstand en je label zijn bewaard.`,
    weeks: (met: number, total: number) => `${met} van ${total} weken common people`,
    workoutWeeks: (met: number, total: number) => `${met} van ${total} weken common workouts`,
    weekClosed: "De challenge is afgelopen en de verzoeken zijn verwijderd.",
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
    nameLabel: "Je naam in de app",
    nameHint: "Andere deelnemers zien alleen deze naam, nooit je e-mailadres.",
    save: "Opslaan",
    saved: "Opgeslagen.",
    consentTitle: "Toestemming",
    participation: "Meedoen met common habits",
    given: (date: string, version: string) => `Gegeven op ${date} (versie ${version})`,
    storedTitle: "Wat er van je bewaard wordt",
    email: "E-mailadres",
    joined: "Aangemeld op",
    checkIns: "Check-ins",
    claims: "Common people-verzoeken",
    feedback: "Feedback",
    retention: "Check-ins, verzoeken en feedback worden na afloop van de challenge verwijderd. De precieze datum staat in de privacyverklaring.",
    privacy: "Privacyverklaring",
    signOut: "Uitloggen",
    admin: "Beheer",
    dangerTitle: "Account verwijderen",
    dangerBody: "Dit verwijdert je account, je check-ins, je verzoeken en je feedback. Dit kan niet ongedaan worden gemaakt. Een bevestigde ontmoeting blijft voor de ander tellen, zonder je naam.",
    deleteAccount: "Account verwijderen",
    deleteAccountYes: "Ja, verwijder alles",
    deleted: "Je account en je gegevens zijn verwijderd. Dank dat je meedeed.",
  },

  login: {
    title: "Inloggen",
    /** Two lines: break after the comma. */
    statement: ["Nieuw jaar, zelfde jij,", "maar dan samen"],
    intro: "Log in met je e-mailadres. Je krijgt een mail met een inloglink. Een wachtwoord is niet nodig.",
    emailLabel: "E-mailadres",
    send: "Stuur inloglink",
    sending: "Versturen…",
    checkTitle: "Check je mail",
    checkBody: (email: string) => `We stuurden een mail naar ${email}. Tik op de link in die mail om in te loggen.`,
    sameBrowser: "Open de link in dezelfde browser als deze pagina.",
    haveCode: "Staat er een code in de mail?",
    codeLabel: "Code uit de mail",
    verify: "Inloggen",
    verifying: "Even kijken…",
    resend: "Opnieuw sturen",
    resendIn: (s: number) => `Opnieuw sturen kan over ${s} s`,
    resent: "Nieuwe mail verstuurd.",
    otherEmail: "Ander e-mailadres",
    spam: "Geen mail gezien? Kijk ook in je spam.",
    linkFailed: "De inloglink werkte niet. Misschien is hij verlopen of geopend in een andere browser. Vraag hieronder een nieuwe aan en open die in deze browser.",
  },

  welcome: {
    title: "Welkom",
    intro: "Nog één stap, dan doe je mee met common habits.",
    participationTitle: "Meedoen",
    participationBody: "Andere deelnemers zien je naam. Een common people-verzoek ziet alleen degene aan wie je het stuurt, en commns. Je check-ins en je feedback ziet alleen commns, zodat we weten wie pre-launch member wordt en wat er beter kan. Na de challenge wordt dit allemaal verwijderd, behalve je eindstand en je label.",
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
      toReview: "te beoordelen",
    },
    feedbackTitle: "Feedback",
    feedbackEmpty: "Nog geen feedback.",
    feedbackAll: (n: number) => `Alles (${n})`,
    feedbackMore: (n: number) => `Toon alle ${n}`,
    feedbackExport: "Download als CSV, zonder namen",
    feedbackExportHint: "Alle feedback wordt verwijderd op de opruimdatum. Download hem daarvoor als je hem wilt bewaren.",
    reviewTitle: "Te beoordelen",
    reviewEmpty: "Er wacht niets op je.",
    reviewIntro: "Iemand die niet meedoet kan zelf niet bevestigen. Jij beslist of de ontmoeting telt.",
    claimLine: (who: string, other: string, week: number) => `${who} leerde ${other} kennen (week ${week})`,
    notePlaceholder: "Notitie, alleen voor beheerders (optioneel)",
    approve: "Telt",
    reject: "Telt niet",
    decidedTitle: "Eerder beoordeeld",
    approved: "goedgekeurd",
    rejected: "afgekeurd",
    declinedTitle: "Afgewezen door de ander",
    declinedEmpty: "Geen afgewezen verzoeken.",
    declineReason: { not_true: "klopt niet", already_knew: "kenden elkaar al" } as Record<string, string>,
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
    weeksLine: (met: number, workoutsMet: number, total: number) => `people ${met}/${total} · workouts ${workoutsMet}/${total}`,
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
      expiry: "Bevestigen kan binnen",
      maxClaims: "Verzoeken per week",
      workouts: "Trainingen per week",
      bothCount: "Telt voor beide",
    },
    yes: "ja",
    no: "nee",
    hours: (n: number) => `${n} uur`,
    retention: "Opruimen op",
    cleanupTitle: "Opruimen na de challenge",
    cleanupIntro: (date: string) =>
      `Op ${date} verwijdert de database vanzelf de check-ins, verzoeken en feedback. De eindstand per deelnemer en de labels blijven. Deze datum is een voorstel en nog niet bevestigd.`,
    cleanupPending: (date: string) => `Nog niet gebeurd. Gepland op ${date}.`,
    cleanupDone: (date: string) => `Gedaan op ${date}.`,
    inactiveTitle: "Accounts zonder activiteit",
    inactiveIntro: "Er wordt niets vanzelf verwijderd. Wat er met oude accounts gebeurt, is nog een open besluit.",
    inactiveDays: "Geen activiteit in de laatste",
    inactiveDaysUnit: "dagen",
    inactiveNone: "Geen accounts gevonden.",
    lastActive: (date: string) => `laatst actief ${date}`,
  },

  privacyPage: {
    title: "Privacyverklaring",
    version: "versie placeholder-2026-12",
    body: "Deze pagina wordt vervangen door de definitieve privacyverklaring van commns. Tot die tijd is dit een tijdelijke tekst.",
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
  claim_not_possible: "Dit verzoek kan niet. Kies iemand anders.",
  week_not_open: "Deze week is niet open.",
  claim_limit_week: "Je hebt het maximale aantal verzoeken voor deze week gedaan.",
  claim_limit_day: "Je hebt vandaag al veel verzoeken gedaan. Probeer het morgen opnieuw.",
  cannot_claim_self: "Je kunt jezelf niet opgeven.",
  free_text_not_allowed: "Je kunt alleen een deelnemer opgeven.",
  claim_not_open: "Dit verzoek is niet meer open.",
  invalid_name: "Kies een naam van 1 tot 40 tekens.",
  note_too_long: "Je tekst is te lang.",
  invalid_email: "Dit e-mailadres klopt niet.",
  feedback_empty: "Schrijf eerst iets op.",
  feedback_limit: "Je hebt vandaag al veel gestuurd. Probeer het morgen opnieuw.",
  feedback_closed: "Feedback sturen kan niet meer, de challenge is afgelopen.",
  not_allowed: "Dat mag niet.",
  not_eligible: "Deze persoon is nog niet klaar voor het label.",
  note_required: "Schrijf erbij waarom je een uitzondering maakt.",
  not_free_text: "Dit verzoek bevestigt de ander zelf.",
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
