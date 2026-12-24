import { describe, expect, it } from "vitest";
import { csvField, feedbackCsv } from "./csv";
import { t } from "../strings";

describe("csvField", () => {
  it("quotes every field and doubles quotes", () => {
    expect(csvField('Kees "de buurman"')).toBe('"Kees ""de buurman"""');
    expect(csvField(12)).toBe('"12"');
  });

  it("turns a formula into plain text", () => {
    expect(csvField("=HYPERLINK(\"x\")")).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvField("+31 6")).toBe("\"'+31 6\"");
    expect(csvField("@sanne")).toBe("\"'@sanne\"");
    expect(csvField("-")).toBe("\"'-\"");
  });

  it("keeps semicolons and line breaks inside the quotes", () => {
    expect(csvField("a;b\nc")).toBe('"a;b\nc"');
  });
});

describe("feedbackCsv", () => {
  it("has the kind, date and text, but no name", () => {
    const csv = feedbackCsv([{ id: "1", displayName: "Anna", kind: "missing", body: "Recepten; liefst snel", createdAt: "2027-01-05T19:00:00Z" }], t.feedback.kinds);
    expect(csv).toBe('"soort";"datum";"tekst"\r\n"Dit mis ik";"2027-01-05";"Recepten; liefst snel"');
    expect(csv).not.toContain("Anna");
  });
});
