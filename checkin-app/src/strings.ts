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
    startsOn: "Vrijdag 1 januari gaat common habits van start.",
    lastDayOpenBig: "bijna klaar",
    lastDayOpenSmall: "Dag 31 kun je nog invullen tot 12:00. Daarna volgt pre-launch member.",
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
    title: "31 dagen",
    week: (n: number) => `Week ${n}`,
    lastDays: "29–31",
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
  },

  counter: {
    line: (inRunning: number, total: number) => `${inRunning} van ${total} deelnemers nog in de running`,
    explain: "Nog in de running betekent: nog geen dag en geen week gemist.",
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

const weekdayFmt = new Intl.DateTimeFormat("nl-NL", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** "dinsdag 12 januari" for an ISO date (yyyy-mm-dd). */
export function formatDay(isoDate: string): string {
  return weekdayFmt.format(new Date(`${isoDate}T12:00:00Z`));
}
