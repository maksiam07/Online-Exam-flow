import { describe, expect, it } from "vitest";
import { displayOrder, responseFromKeys, responseToKeys } from "./option-keys";
import { validateResponse } from "./responses";

const order = ["id-c", "id-a", "id-b"];

describe("option keys", () => {
  it("maps ids to keys and back (round trip)", () => {
    const keys = responseToKeys({ kind: "choice", optionIds: ["id-a", "id-b"] }, order);
    expect(keys).toEqual({ kind: "choice", optionIds: ["k1", "k2"] });
    expect(responseFromKeys(keys, order)).toEqual({ kind: "choice", optionIds: ["id-a", "id-b"] });
  });

  it("leaves non-choice responses untouched", () => {
    expect(responseToKeys({ kind: "text", text: "x" }, order)).toEqual({ kind: "text", text: "x" });
    expect(responseFromKeys({ kind: "number", value: "3" }, order)).toEqual({
      kind: "number",
      value: "3",
    });
    expect(responseFromKeys(null, order)).toBeNull();
  });

  it("turns unknown or forged keys into an id that validation rejects", () => {
    for (const forged of ["k9", "id-a", "k-1", 3]) {
      const raw = responseFromKeys({ kind: "choice", optionIds: [forged] }, order);
      expect(validateResponse({ type: "SINGLE_CHOICE", optionIds: order }, raw).ok).toBe(false);
    }
  });

  it("uses the stored order, or the snapshot order when none was stored", () => {
    expect(displayOrder(["b", "a"], ["a", "b"])).toEqual(["b", "a"]);
    expect(displayOrder([], ["a", "b"])).toEqual(["a", "b"]);
  });
});
