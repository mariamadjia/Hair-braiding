/** Works out when an employee is working. Follows the same rules the salon's server uses to accept an assignment:
 *  changes to a single day replace the usual week, and time off always wins. */

export type StaffHours = {
  active: boolean;
  availability: { dayOfWeek: number; startTime: string; endTime: string }[];
  timeOff: { id: number; startsAt: string; endsAt: string; note?: string | null }[];
  dateOverrides: { id: number; date: string; available: boolean; startTime?: string | null; endTime?: string | null; note?: string | null }[];
};
export type Hours = { start: string; end: string };
export type StaffDay =
  | { state: "inactive" | "unset" }
  | { state: "working"; hours: Hours[] }
  | { state: "timeOff"; until: string }
  | { state: "off"; next?: { day: string; start: string } };
export type StaffChange = { key: string; from: string; to: string; timeOff: boolean; hours: Hours[]; note?: string | null };

/** "2026-12-31" plus some days. */
export const addDays = (day: string, days: number) => {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
const minute = (value: string) => value.slice(0, 16);
const windowsOf = (items: { startTime?: string | null; endTime?: string | null }[]): Hours[] =>
  items.flatMap(item => item.startTime && item.endTime ? [{ start: item.startTime.slice(0, 5), end: item.endTime.slice(0, 5) }] : []);

export const usualHours = (person: StaffHours, dayOfWeek: number) => windowsOf(person.availability.filter(item => item.dayOfWeek === dayOfWeek));

const planned = (person: StaffHours, day: string) => {
  const changes = person.dateOverrides.filter(item => item.date === day);
  return changes.length ? windowsOf(changes.filter(item => item.available)) : usualHours(person, new Date(`${day}T12:00:00Z`).getUTCDay() || 7);
};

/** The hours left on one day after single-day changes and time off. */
export const hoursOn = (person: StaffHours, day: string) => person.timeOff.reduce<Hours[]>((hours, off) => hours.flatMap(({ start, end }) => {
  const [from, to] = [minute(off.startsAt), minute(off.endsAt)];
  const [opens, closes] = [`${day}T${start}`, `${day}T${end}`];
  if (from >= closes || to <= opens) return [{ start, end }];
  return [...(from > opens ? [{ start, end: from.slice(11) }] : []), ...(to < closes ? [{ start: to.slice(11), end }] : [])];
}), planned(person, day));

/** The last day of time off. One that ends at midnight ended the day before. */
const lastDay = (endsAt: string) => endsAt.slice(11, 16) === "00:00" ? addDays(endsAt.slice(0, 10), -1) : endsAt.slice(0, 10);

export const staffDay = (person: StaffHours, today: string): StaffDay => {
  if (!person.active) return { state: "inactive" };
  const hours = hoursOn(person, today);
  if (hours.length) return { state: "working", hours };
  const away = person.timeOff.filter(off => off.startsAt.slice(0, 10) <= today && lastDay(off.endsAt) >= today).map(off => lastDay(off.endsAt)).sort().at(-1);
  if (away && (away > today || planned(person, today).length)) return { state: "timeOff", until: away };
  if (!person.availability.length && !person.dateOverrides.some(item => item.available && item.date >= today)) return { state: "unset" };
  for (let away = 1; away <= 60; away++) {
    const day = addDays(today, away);
    const [first] = hoursOn(person, day);
    if (first) return { state: "off", next: { day, start: first.start } };
  }
  return { state: "off" };
};

/** Single-day changes and time off that are not over yet, soonest first. */
export const comingChanges = (person: StaffHours, today: string): StaffChange[] => {
  const days = [...new Set(person.dateOverrides.map(item => item.date))].filter(day => day >= today);
  return [
    ...days.map(day => {
      const items = person.dateOverrides.filter(item => item.date === day);
      return { key: `day-${day}`, from: day, to: day, timeOff: false, hours: windowsOf(items.filter(item => item.available)), note: items.find(item => item.note)?.note };
    }),
    ...person.timeOff.filter(off => lastDay(off.endsAt) >= today).map(off => ({ key: `off-${off.id}`, from: minute(off.startsAt), to: minute(off.endsAt), timeOff: true, hours: [], note: off.note })),
  ].sort((a, b) => a.from.localeCompare(b.from));
};

/** Whether time off covers whole days, so its times say nothing: midnight to midnight, or to 11:59 PM. */
export const wholeDays = (change: StaffChange) => change.from.slice(11) === "00:00" && ["00:00", "23:59"].includes(change.to.slice(11));
export const changeLastDay = (change: StaffChange) => lastDay(change.to);

export type Booking = { id: number; start: string; end: string; staffId?: number | null; customer: string };
export type Fit =
  | { fits: true }
  | { fits: false; reason: "unset" | "off" }
  | { fits: false; reason: "timeOff"; until: string }
  | { fits: false; reason: "booked"; customer: string; start: string }
  | { fits: false; reason: "hours"; hours: Hours[] };

type Visit = { id: number; start: string; end: string };
/** Whether someone is free of other appointments, whatever their hours. */
export const bookingFit = (staffId: number | null, visit: Visit, bookings: Booking[]): Fit => {
  const booked = bookings.find(item => item.staffId && item.staffId === staffId && item.id !== visit.id && minute(item.start) < minute(visit.end) && minute(item.end) > minute(visit.start));
  return booked ? { fits: false, reason: "booked", customer: booked.customer, start: minute(booked.start) } : { fits: true };
};

/** Whether an employee can take an appointment, and if not, why. Bookings are the open appointments of that day. */
export const fitsAppointment = (person: StaffHours & { id: number }, appointment: Visit, bookings: Booking[]): Fit => {
  const [start, end] = [minute(appointment.start), minute(appointment.end)];
  const day = start.slice(0, 10);
  const away = person.timeOff.find(off => minute(off.startsAt) < end && minute(off.endsAt) > start);
  if (away) return { fits: false, reason: "timeOff", until: lastDay(away.endsAt) };
  const booked = bookingFit(person.id, appointment, bookings);
  if (!booked.fits) return booked;
  const hours = planned(person, day);
  // One stretch of hours has to cover the whole visit.
  if (end.slice(0, 10) === day && hours.some(item => item.start <= start.slice(11) && item.end >= end.slice(11))) return { fits: true };
  if (hours.length) return { fits: false, reason: "hours", hours };
  return { fits: false, reason: person.availability.length || person.dateOverrides.length ? "off" : "unset" };
};
