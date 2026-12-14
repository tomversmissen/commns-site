// All text participants see. Dutch, calm, direct. The brand name is always lowercase: commns.
// Rule names stay English (decided by Steffen).

export type DailyRuleKey = "mornings" | "foods" | "hours" | "steps";

export const rules: Record<DailyRuleKey | "people", { name: string; explain: string }> = {
  mornings: { name: "common mornings", explain: "Elke dag voor 6:00 opstaan." },
  foods: {
    name: "common foods",
    explain: "Volledig onbewerkt eten. Geen toegevoegde suikers, alleen zout. Honing mag.",
  },
  hours: { name: "common hours", explain: "De eerste drie uur na het opstaan geen social media." },
  steps: { name: "common steps", explain: "Elke dag 10.000 stappen." },
  people: {
    name: "common people",
    explain:
      "Elke week minstens één nieuw persoon uit de community leren kennen. Die persoon bevestigt het in de app.",
  },
};

export const dailyRuleOrder: DailyRuleKey[] = ["mornings", "foods", "hours", "steps"];

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const t = {
  brand: "commns",
  challenge: "common habits",
  label: "pre-launch member",

  nav: { today: "Vandaag", week: "Week", feed: "Feed", me: "Ik" },

  progress: {
    dayOf: (day: number, total: number) => `Dag ${day} van ${total}`,
    daysLeftBig: (n: number) => `nog ${n} ${plural(n, "dag", "dagen")}`,
    daysLeftSmall: "tot pre-launch member",
    startsIn: (n: number) => `start over ${n} ${plural(n, "dag", "dagen")}`,
    startsOn: "Zaterdag 2 januari gaat common habits van start.",
    lastDayOpenBig: "bijna klaar",
    lastDayOpenSmall: "De laatste dag kun je nog invullen tot 12:00. Daarna volgt pre-launch member.",
    completeCount: (done: number, total: number) => `${done} van ${total} dagen compleet`,
    lostBig: "je doet nog gewoon mee",
    lostSmall:
      "Het label pre-launch member zit er niet meer in. Je check-ins, de feed en de community blijven gewoon van jou.",
    finishedEligibleBig: "je hebt het gehaald",
    finishedEligibleSmall: "Het label pre-launch member volgt.",
    provisionalSmall: "Je laatste dag kan nog tot 1 februari 12:00. Daarna is het definitief en volgt het label.",
    awardedBig: "pre-launch member",
    awardedSmall: "Dank dat je erbij was, vanaf dag één.",
    endedLostBig: "common habits is klaar",
    endedLostSmall: "Dank dat je bent blijven meedoen.",
    sliderLabel: (done: number, total: number) => `Voortgang: ${done} van ${total} dagen compleet`,
  },

  strip: {
    title: (n: number) => `${n} dagen`,
    week: (n: number) => `Week ${n}`,
    lastDays: "30–31",
    legendComplete: "compleet",
    legendPartial: "niet alles gehaald",
    legendMissed: "gemist",
    legendToday: "vandaag",
    legendFuture: "nog niet",
    weekState: {
      none: "geen weekopdracht",
      open: "open",
      pending: "in afwachting",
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
    },
  },

  confirmations: {
    waiting: (n: number) => `${n} ${plural(n, "bevestiging wacht", "bevestigingen wachten")} op je`,
    from: (name: string, week: number) => `${name}, week ${week}`,
    open: "Bekijken",
  },

  yesterday: {
    prompt: "Gisteren kun je nog invullen tot 12:00.",
    button: "Gisteren invullen",
    back: "Terug naar vandaag",
  },

  form: {
    titleToday: "Vandaag",
    titleYesterday: "Gisteren",
    explain: "Uitleg",
    met: "gehaald",
    notMet: "niet gehaald",
    noteLabel: "Eén zin over je dag",
    noteOptional: "optioneel",
    notePlaceholder: "Bijvoorbeeld: om 5:40 op, 12.300 stappen.",
    notAllHint:
      "Zet je niet alle vier aan, dan telt deze dag niet mee voor pre-launch member. Inchecken mag altijd, en je doet gewoon mee.",
    submit: "Inchecken",
    update: "Opslaan",
    submitting: "Bezig…",
    doneTitleAll: "Ingecheckt.",
    doneTitlePartial: "Ingecheckt.",
    doneBodyAll: "Alle vier gehaald. Goed bezig.",
    doneBodyPartial: "Eerlijk ingevuld. Morgen is een nieuwe dag.",
    editUntil: (when: string) => `Aanpassen kan tot ${when}.`,
    edit: "Aanpassen",
    closed: "Deze dag is gesloten.",
    error: "Opslaan lukte niet. Controleer je verbinding en probeer het opnieuw.",
    noteTooLong: (max: number) => `Maximaal ${max} tekens.`,
    photoLabel: "Foto",
    photoAdd: "Foto toevoegen",
    photoPreparing: "Foto verkleinen…",
    photoRemovePending: "Weghalen",
    photoDelete: "Foto verwijderen",
    photoDeleteConfirm: "Echt verwijderen",
    photoPrivacy: "Locatie en andere gegevens worden uit de foto gehaald. Alleen deelnemers zien hem.",
    photoOff: "Foto's staan uit. Je kunt ze aanzetten bij Ik.",
    photoSavedWithoutPhoto: "Je check-in is opgeslagen, maar de foto niet.",
    photoAlt: "Je foto bij deze check-in",
  },

  counter: {
    line: (inRunning: number, total: number) => `${inRunning} van ${total} deelnemers nog in de running`,
    explain: "Nog in de running betekent: nog geen dag en geen week gemist.",
  },

  week: {
    kicker: "common people",
    title: (n: number) => `Week ${n}`,
    titleNone: "common people",
    intro: "Leer elke week minstens één nieuw persoon uit de community kennen. Die persoon bevestigt het hier in de app.",
    range: (from: string, to: string) => `${from} – ${to}`,
    state: { future: "nog niet", open: "open", pending: "in afwachting", met: "gehaald", unmet: "niet gehaald" },
    lastDays: "30 en 31 januari hebben geen weekopdracht. De dagelijkse regels gelden wel.",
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
      `Op ${date} zijn alle check-ins, foto's, notities en common people verzoeken verwijderd. Alleen je eindstand en je label zijn bewaard.`,
    weeks: (met: number, total: number) => `${met} van ${total} weken common people`,
    feedClosed: "De feed is gesloten. Alle check-ins en foto's zijn verwijderd.",
    weekClosed: "De challenge is afgelopen en de verzoeken zijn verwijderd.",
  },

  feed: {
    title: "Feed",
    sub: "Alleen zichtbaar voor deelnemers.",
    today: "Vandaag",
    yesterday: "Gisteren",
    empty: "Nog geen check-ins. De feed vult zich vanaf 2 januari.",
    more: "Ouder laden",
    end: "Dit is het begin van common habits.",
    delete: "Verwijderen",
    deleteAdmin: "Verwijderen (moderatie)",
    deleteConfirm: "Deze check-in verwijderen?",
    deleteYes: "Verwijderen",
    photoOf: (name: string) => `Foto van ${name}`,
    close: "Sluiten",
    you: "jij",
  },

  me: {
    title: "Ik",
    nameLabel: "Je naam in de app",
    nameHint: "Andere deelnemers zien alleen deze naam, nooit je e-mailadres.",
    save: "Opslaan",
    saved: "Opgeslagen.",
    consentTitle: "Toestemming",
    participation: "Meedoen en check-ins delen met deelnemers",
    photos: "Foto's uploaden en delen met deelnemers",
    given: (date: string, version: string) => `Gegeven op ${date} (versie ${version})`,
    withdrawn: (date: string) => `Ingetrokken op ${date}`,
    photosOffHint: "Zonder deze toestemming zien anderen je foto's niet meer en kun je geen foto's toevoegen. De rest van de app werkt gewoon.",
    deletePhotosOffer: "Wil je je bestaande foto's ook verwijderen?",
    deletePhotos: "Al mijn foto's verwijderen",
    photosDeleted: "Je foto's zijn verwijderd.",
    storedTitle: "Wat er van je bewaard wordt",
    email: "E-mailadres",
    joined: "Aangemeld op",
    checkIns: "Check-ins",
    photosCount: "Foto's",
    claims: "Common people-verzoeken",
    retention: "Foto's, notities en check-ins worden na afloop van de challenge verwijderd. De precieze datum staat in de privacyverklaring.",
    privacy: "Privacyverklaring",
    signOut: "Uitloggen",
    admin: "Beheer",
    dangerTitle: "Account verwijderen",
    dangerBody: "Dit verwijdert je account, je check-ins, je foto's en je verzoeken. Dit kan niet ongedaan worden gemaakt. Een bevestigde ontmoeting blijft voor de ander tellen, zonder je naam.",
    deleteAccount: "Account verwijderen",
    deleteAccountYes: "Ja, verwijder alles",
    deleted: "Je account en je gegevens zijn verwijderd. Dank dat je meedeed.",
  },

  login: {
    title: "Inloggen",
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
    intro: "Nog twee dingen, dan doe je mee met common habits.",
    participationTitle: "Meedoen",
    participationBody: "Je naam, je check-ins en je notities zijn zichtbaar voor de andere deelnemers. Je e-mailadres ziet niemand. Na de challenge worden je check-ins, notities en foto's verwijderd.",
    participationCheck: "Ik doe mee en ga akkoord met de privacyverklaring.",
    privacyLink: "Lees de privacyverklaring",
    photosTitle: "Foto's (mag je overslaan)",
    photosBody: "Met een foto laat je zien hoe je dag ging. Alleen deelnemers zien ze. Je kunt dit later bij Ik aan- of uitzetten.",
    photosCheck: "Ik wil foto's kunnen delen met deelnemers.",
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
    labelIntro: "Het label gaat alleen naar wie definitief klaar is (na 1 februari 12:00, alle weken afgerond). De app geeft het nooit vanzelf.",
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
    weeksLine: (met: number, total: number) => `weken ${met} van ${total}`,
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
      bothCount: "Telt voor beide",
      note: "Notitie maximaal",
      photo: "Foto",
    },
    yes: "ja",
    no: "nee",
    hours: (n: number) => `${n} uur`,
    chars: (n: number) => `${n} tekens`,
    photo: (px: number, mb: number, perDay: number) => `${perDay} per dag, ${px} px, ${mb} MB`,
    retention: "Opruimen op",
    cleanupTitle: "Opruimen na de challenge",
    cleanupIntro: (date: string) =>
      `Op ${date} verwijdert de database vanzelf de check-ins, notities, foto-gegevens en verzoeken. De eindstand per deelnemer en de labels blijven. Deze datum is een voorstel en nog niet bevestigd.`,
    cleanupPending: (date: string) => `Nog niet gebeurd. Gepland op ${date}.`,
    cleanupDone: (date: string) => `Gedaan op ${date}.`,
    orphans: (n: number) =>
      n === 0 ? "Er staan geen losse foto-bestanden in de opslag." : `${n} foto-bestanden in de opslag horen nergens meer bij.`,
    orphansWhy: "De database kan bestanden zelf niet weghalen. Dat doe je hier, na het opruimen of nadat je een foto uit de feed hebt verwijderd.",
    orphansButton: (n: number) => `Bestanden weghalen (${n})`,
    orphansConfirm: "Deze bestanden worden definitief verwijderd. Dat kan niet ongedaan worden.",
    orphansYes: "Ja, definitief weghalen",
    orphansDone: (n: number) => `${n} ${n === 1 ? "bestand" : "bestanden"} verwijderd.`,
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
  photo_unreadable: "Deze foto kan niet worden geopend. Probeer een andere foto.",
  photo_too_large: "Deze foto is te groot.",
  photo_not_allowed: "Deze foto kan niet worden toegevoegd. Misschien is de dag al gesloten of staat er al een foto.",
  no_check_in: "Check eerst in, dan kun je een foto toevoegen.",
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
