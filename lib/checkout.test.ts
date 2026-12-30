import { describe, expect, it } from "vitest";
import { braiderToSend, toCents } from "./checkout";

describe("toCents", () => {
  it("reads amounts of money", () => {
    expect(["0", "80", "80.", "80.5", "19.99", ".50"].map(toCents)).toEqual([0, 8000, 8000, 8050, 1999, 50]);
  });
  it("refuses anything else", () => {
    expect(["", ".", "1.2.3", "5.999", "-5", "abc", "10000.01"].map(toCents)).toEqual([null, null, null, null, null, null, null]);
  });
});

describe("braiderToSend", () => {
  it("asks for the braider and their pay", () => {
    expect(braiderToSend({ choice: "", name: "", pay: "" }).problems).toEqual({ who: "Choose who braided the hair.", pay: "Enter how much the braider got. Type 0 if nothing." });
    expect(braiderToSend({ choice: "other", name: "  ", pay: "0" }).problems).toEqual({ who: "Enter their name.", pay: undefined });
  });
  it("sends an employee, the owner or a typed name", () => {
    expect(braiderToSend({ choice: "staff-3", name: "left over", pay: "80" }).braider).toEqual({ staffId: 3, adminId: null, name: null, payCents: 8000 });
    expect(braiderToSend({ choice: "admin-5", name: "", pay: "0" }).braider).toEqual({ staffId: null, adminId: 5, name: null, payCents: 0 });
    expect(braiderToSend({ choice: "other", name: " Awa ", pay: "60" }).braider).toEqual({ staffId: null, adminId: null, name: "Awa", payCents: 6000 });
  });
});
