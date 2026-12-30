import { describe, expect, it } from "vitest";
import { bookingFit, comingChanges, fitsAppointment, hoursOn, staffDay, type StaffHours } from "./staff-hours";

const today = "2026-12-29"; // a Tuesday
const person = (more: Partial<StaffHours> = {}): StaffHours => ({ active: true, availability: [2, 3].map(dayOfWeek => ({ dayOfWeek, startTime: "09:00:00", endTime: "18:00:00" })), timeOff: [], dateOverrides: [], ...more });
const off = (startsAt: string, endsAt: string) => ({ timeOff: [{ id: 1, startsAt, endsAt }] });
const change = (date: string, available: boolean, startTime?: string, endTime?: string, id = 1) => ({ id, date, available, startTime, endTime });

describe("employee hours", () => {
  it("uses the usual week", () => {
    expect(staffDay(person(), today)).toEqual({ state: "working", hours: [{ start: "09:00", end: "18:00" }] });
    expect(staffDay(person(), "2026-12-31")).toEqual({ state: "off", next: { day: "2027-01-05", start: "09:00" } });
  });
  it("lets a single-day change replace the usual week", () => {
    expect(staffDay(person({ dateOverrides: [change(today, false)] }), today)).toEqual({ state: "off", next: { day: "2026-12-30", start: "09:00" } });
    expect(hoursOn(person({ dateOverrides: [change(today, true, "08:00:00", "10:00:00"), change(today, true, "12:00:00", "16:00:00", 2)] }), today)).toHaveLength(2);
  });
  it("takes time off out of the day", () => {
    expect(hoursOn(person(off("2026-12-29T12:00:00", "2026-12-29T13:00:00")), today)).toEqual([{ start: "09:00", end: "12:00" }, { start: "13:00", end: "18:00" }]);
    expect(staffDay(person(off("2026-12-28T00:00:00", "2027-01-02T23:59:00")), today)).toEqual({ state: "timeOff", until: "2027-01-02" });
    expect(staffDay(person(off("2026-12-28T00:00:00", "2026-12-30T00:00:00")), today)).toEqual({ state: "timeOff", until: today });
    expect(staffDay(person(off("2026-12-28T00:00:00", "2026-12-29T00:00:00")), today).state).toBe("working");
  });
  it("tells apart no hours, an inactive employee and a day off", () => {
    expect(staffDay(person({ availability: [] }), today)).toEqual({ state: "unset" });
    expect(staffDay(person({ active: false }), today)).toEqual({ state: "inactive" });
    expect(staffDay(person({ availability: [], dateOverrides: [change("2027-01-08", true, "10:00:00", "12:00:00")] }), today)).toEqual({ state: "off", next: { day: "2027-01-08", start: "10:00" } });
  });
  it("lists only what is not over yet, soonest first", () => {
    const changes = comingChanges(person({ ...off("2026-12-30T09:00:00", "2026-12-30T12:00:00"), dateOverrides: [change("2026-01-05", false), change("2027-01-02", true, "08:00:00", "12:00:00"), change("2027-01-02", true, "13:00:00", "16:00:00", 2)] }), today);
    expect(changes.map(item => [item.from, item.hours.length])).toEqual([["2026-12-30T09:00", 0], ["2027-01-02", 2]]);
  });
});

describe("whether an employee can take an appointment", () => {
  const visit = { id: 1, start: "2026-12-30T10:00:00", end: "2026-12-30T15:00:00" };
  const aicha = (more: Partial<StaffHours> = {}) => ({ id: 7, ...person(more) });
  const booking = (start: string, end: string, more = {}) => ({ id: 2, start: `2026-12-30T${start}:00`, end: `2026-12-30T${end}:00`, staffId: 7, customer: "Renee Adams", ...more });

  it("fits inside the hours, edges included", () => {
    expect(fitsAppointment(aicha(), visit, [])).toEqual({ fits: true });
    expect(fitsAppointment(aicha(), { ...visit, start: "2026-12-30T09:00:00", end: "2026-12-30T18:00:00" }, [])).toEqual({ fits: true });
    expect(fitsAppointment(aicha(), { ...visit, end: "2026-12-30T18:01:00" }, [])).toEqual({ fits: false, reason: "hours", hours: [{ start: "09:00", end: "18:00" }] });
    expect(fitsAppointment(aicha(), { ...visit, end: "2026-12-31T00:30:00" }, [])).toMatchObject({ reason: "hours" });
  });
  it("needs one stretch of hours, not two with a break", () => {
    const split = aicha({ dateOverrides: [change("2026-12-30", true, "09:00", "12:00"), change("2026-12-30", true, "13:00", "18:00", 2)] });
    expect(fitsAppointment(split, visit, [])).toMatchObject({ fits: false, reason: "hours" });
  });
  it("explains days off, missing hours and time off", () => {
    expect(fitsAppointment(aicha({ dateOverrides: [change("2026-12-30", false)] }), visit, [])).toEqual({ fits: false, reason: "off" });
    expect(fitsAppointment(aicha({ availability: [] }), visit, [])).toEqual({ fits: false, reason: "unset" });
    expect(fitsAppointment(aicha(off("2026-12-30T00:00:00", "2027-01-03T00:00:00")), visit, [])).toEqual({ fits: false, reason: "timeOff", until: "2027-01-02" });
    expect(fitsAppointment(aicha(off("2026-12-30T15:00:00", "2026-12-30T18:00:00")), visit, [])).toEqual({ fits: true });
  });
  it("lets the owner work without hours unless they are booked", () => {
    expect(bookingFit(7, visit, [booking("15:00", "17:00")])).toEqual({ fits: true });
    expect(bookingFit(7, visit, [booking("14:00", "16:00")])).toMatchObject({ reason: "booked" });
    expect(bookingFit(null, visit, [booking("14:00", "16:00", { staffId: null }), booking("14:00", "16:00", { staffId: undefined })])).toEqual({ fits: true });
  });
  it("sees only their own other appointments that overlap", () => {
    expect(fitsAppointment(aicha(), visit, [booking("14:00", "16:00")])).toEqual({ fits: false, reason: "booked", customer: "Renee Adams", start: "2026-12-30T14:00" });
    expect(fitsAppointment(aicha(), visit, [booking("15:00", "17:00"), booking("09:00", "10:00"), booking("11:00", "12:00", { staffId: 8 }), booking("10:00", "15:00", { id: 1 })])).toEqual({ fits: true });
  });
});
