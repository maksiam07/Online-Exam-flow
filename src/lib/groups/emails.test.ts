import { describe, expect, it } from "vitest";
import { parseEmailList } from "./emails";

describe("parseEmailList", () => {
  it("accepts lines, commas, semicolons and spaces; lowercases and de-duplicates", () => {
    expect(
      parseEmailList("Ana@Uni.edu\nbo@uni.edu, cy@uni.edu; ana@uni.edu  <di@uni.edu>"),
    ).toEqual({
      emails: ["ana@uni.edu", "bo@uni.edu", "cy@uni.edu", "di@uni.edu"],
      invalid: [],
      truncated: false,
    });
  });

  it("reports invalid entries", () => {
    expect(parseEmailList("ok@uni.edu not-an-email @x")).toMatchObject({
      emails: ["ok@uni.edu"],
      invalid: ["not-an-email", "@x"],
    });
  });

  it("caps very long lists", () => {
    const text = Array.from({ length: 5 }, (_, i) => `s${i}@uni.edu`).join("\n");
    expect(parseEmailList(text, 3)).toMatchObject({
      emails: ["s0@uni.edu", "s1@uni.edu", "s2@uni.edu"],
      truncated: true,
    });
  });
});
