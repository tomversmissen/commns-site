import { describe, expect, it } from "vitest";
import { csvField } from "./csv";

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
