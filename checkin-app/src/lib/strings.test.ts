import { describe, expect, it } from "vitest";
import { dayLines, rules, t } from "../strings";
import { mockConfig } from "../backend/mock";
import { dateRange } from "./dates";

describe("texts", () => {
  it("one day line for every challenge day", () => {
    expect(dayLines).toHaveLength(dateRange(mockConfig.startDate, mockConfig.endDate).length);
  });

  it("day lines and habit texts are short and follow the tone rules", () => {
    const all = [...dayLines, ...t.form.doneAll, ...t.form.donePartial, ...t.week.questions, ...Object.values(rules).flatMap((r) => [r.short, r.explain])];
    for (const line of all) {
      expect(line).not.toMatch(/eenzaam|COMMNS|Commns/);
      expect(line.trim()).toBe(line);
    }
    for (const line of [...dayLines, ...t.form.doneAll, ...t.form.donePartial]) {
      expect(line.length).toBeLessThanOrEqual(90);
      expect(line).not.toMatch(/\.$/);
    }
    expect(t.week.questions).toHaveLength(4);
    for (const r of Object.values(rules)) expect(r.short.length).toBeLessThanOrEqual(55);
  });
});
