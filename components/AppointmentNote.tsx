"use client";

/* The customer's note in the Appointments list, and the ways to answer it. */
import { useEffect, useRef, useState } from "react";
import { MessageSquare } from "lucide-react";
import { smsLink } from "@/lib/admin-format";
import { cn } from "@/lib/utils";
import type { Appointment } from "./AppointmentManagement";

export const textLink = (appointment: Appointment) => smsLink(appointment.customer.phoneNumber);

/** Opens a text to the customer. A note on an appointment the salon created was typed by the salon, so there is no one to reply to. */
export const ReplyLink = ({ appointment, className }: { appointment: Appointment; className?: string }) => appointment.bookingSource !== "OWNER" && appointment.customer.phoneNumber
    ? <a href={textLink(appointment)} aria-label={`Reply to ${appointment.customer.firstName} ${appointment.customer.lastName} by text`} className={cn("admin-text-action shrink-0", className)}>Reply</a> : null;

/** The note in the list: two lines, with "Read more" only when there is more to read. */
export function RowNote({ appointment, note, salon = false }: { appointment: Appointment; note: string; /** Typed by the salon, so there is no one to reply to. */ salon?: boolean }) {
    const text = useRef<HTMLParagraphElement>(null);
    const [long, setLong] = useState(false);
    const [open, setOpen] = useState(false);
    useEffect(() => {
        const element = text.current;
        if (!element || open) return;
        const observer = new ResizeObserver(() => setLong(element.scrollHeight > element.clientHeight + 1));
        observer.observe(element);
        return () => observer.disconnect();
    }, [note, open]);
    const wide = long || open;
    // The long form keeps the space Reply took beside the text, so the text never re-wraps between the two forms.
    return <div className={cn("admin-note mt-[0.4375rem]", wide && "flex-wrap")}>
        <MessageSquare aria-hidden="true" />
        <p ref={text} className={cn("min-w-0 [overflow-wrap:anywhere]", wide && "flex-1 pr-[3.25rem]", open ? "whitespace-pre-wrap" : "line-clamp-2")}><span className={salon ? "font-normal" : "sr-only"}>{salon ? "Salon note" : "Note"}: </span>{note}</p>
        {wide ? <div className="relative -my-1.5 flex basis-full gap-4 pl-[1.375rem] max-sm:-my-2.5">
            <button type="button" aria-expanded={open} aria-label={`${open ? "Show less" : "Read more"} of the note from ${appointment.customer.firstName} ${appointment.customer.lastName}`} onClick={() => setOpen(!open)} className="admin-text-action text-sm font-normal">{open ? "Show less" : "Read more"}</button>
            {!salon && <ReplyLink appointment={appointment} className="text-sm font-normal" />}
        </div> : !salon && <ReplyLink appointment={appointment} className="relative -my-1.5 ml-1.5 text-sm font-normal max-sm:-my-3" />}
    </div>;
}
