import { addDays } from "./staff-hours";

type Appointment = { appointmentDateTime: string; appointmentEndDateTime?: string | null; durationMinutes?: number | null };

/** When it ends, from the saved end time or its length. An hour when neither is known, as on the server. */
const endsAt = (appointment: Appointment) => appointment.appointmentEndDateTime?.slice(0, 16)
  ?? new Date(new Date(`${appointment.appointmentDateTime.slice(0, 16)}:00Z`).getTime() + (appointment.durationMinutes ?? 60) * 60000).toISOString().slice(0, 16);

/** An employee's appointments, compared as salon times. `now` is the salon's time, "2026-12-30T08:00".
 *  An appointment stays on the list until it ends. */
export const summarize = <T extends Appointment>(appointments: T[], now: string) => {
  const today = now.slice(0, 10), nextWeek = `${addDays(today, 7)}${now.slice(10)}`;
  const list = appointments.filter(item => endsAt(item) > now);
  const later = list.filter(item => item.appointmentDateTime.slice(0, 16) >= now);
  return {
    today: appointments.filter(item => item.appointmentDateTime.slice(0, 10) === today).length,
    week: list.filter(item => item.appointmentDateTime.slice(0, 16) <= nextWeek).length,
    next: later[0] as T | undefined,
    list,
  };
};
