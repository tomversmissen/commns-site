// Only rendered in mock mode. Lets you move the fake clock through the challenge.
import type { MockAccount, MockBackend, Scenario } from "../backend/mock";

const presets: [string, string][] = [
  ["2026-12-02T10:00:00Z", "2 dec · voor de start"],
  ["2027-01-02T07:00:00Z", "2 jan 08:00 · dag 1"],
  ["2027-01-12T08:30:00Z", "12 jan 09:30 · gisteren nog open"],
  ["2027-01-12T12:30:00Z", "12 jan 13:30 · gisteren dicht"],
  ["2027-01-31T20:00:00Z", "31 jan 21:00 · laatste dag"],
  ["2027-02-01T09:00:00Z", "1 feb 10:00 · coulance laatste dag"],
  ["2027-02-02T09:00:00Z", "2 feb 10:00 · afgelopen"],
  ["2027-02-14T09:00:00Z", "14 feb 10:00 · na het opruimen"],
];

export function MockBar({ backend }: { backend: MockBackend }) {
  const { clock, scenario, account } = backend.controls;
  const amsterdam = new Intl.DateTimeFormat("nl-NL", {
    timeZone: "Europe/Amsterdam",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(clock);
  const shift = (h: number) => backend.setControls({ clock: new Date(clock.getTime() + h * 3_600_000) });

  return (
    <div class="mockbar" role="region" aria-label="Testbediening, alleen in mock-modus">
      <span class="mock-tag">nepdata</span>
      <span class="mock-time">{amsterdam}</span>
      <button type="button" onClick={() => shift(-24)} aria-label="Een dag terug">−1d</button>
      <button type="button" onClick={() => shift(1)} aria-label="Een uur verder">+1u</button>
      <button type="button" onClick={() => shift(24)} aria-label="Een dag verder">+1d</button>
      <select
        aria-label="Spring naar moment"
        value=""
        onChange={(e) => {
          const v = (e.target as HTMLSelectElement).value;
          if (v) backend.setControls({ clock: new Date(v) });
        }}
      >
        <option value="">moment…</option>
        {presets.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      <select
        aria-label="Scenario"
        value={scenario}
        onChange={(e) => backend.setControls({ scenario: (e.target as HTMLSelectElement).value as Scenario })}
      >
        <option value="on_track">alles gehaald</option>
        <option value="label_lost">5 jan food gemist</option>
        <option value="few_workouts">week 1: 4 trainingen</option>
      </select>
      <select
        aria-label="Account"
        value={account}
        onChange={(e) => backend.setControls({ account: (e.target as HTMLSelectElement).value as MockAccount })}
      >
        <option value="ready">ingelogd</option>
        <option value="signed_out">uitgelogd</option>
        <option value="new">nieuw, nog geen account</option>
      </select>
      <button type="button" onClick={() => backend.reset()}>reset</button>
    </div>
  );
}
