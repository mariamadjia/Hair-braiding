import { describe, expect, it } from "vitest";
import { summarize } from "./staff-appointments";

const at = (appointmentDateTime: string, durationMinutes = 300) => ({ appointmentDateTime, durationMinutes });
const appointments = [at("2026-12-29T09:00:00"), at("2026-12-30T09:00:00"), at("2026-12-30T15:00:00", 180), at("2027-01-05T10:00:00"), at("2027-01-20T10:00:00")];
const see = (now: string) => { const { today, week, next, list } = summarize(appointments, now); return [today, week, next?.appointmentDateTime.slice(5, 16), list.length]; };

describe("an employee's appointments", () => {
  it("keeps today's appointments until they end", () => {
    expect(see("2026-12-30T08:00")).toEqual([2, 3, "12-30T09:00", 4]);
    expect(see("2026-12-30T10:00")).toEqual([2, 3, "12-30T15:00", 4]);
    expect(see("2026-12-30T14:00")).toEqual([2, 2, "12-30T15:00", 3]);
  });
  it("changes day at midnight at the salon", () => {
    expect(see("2026-12-29T23:30")).toEqual([1, 3, "12-30T09:00", 4]);
    expect(see("2026-12-30T00:30")).toEqual([2, 3, "12-30T09:00", 4]);
  });
  it("uses the saved end time first", () => {
    expect(summarize([{ ...at("2026-12-30T09:00:00"), appointmentEndDateTime: "2026-12-30T11:00:00" }], "2026-12-30T12:00").list).toHaveLength(0);
  });
});
