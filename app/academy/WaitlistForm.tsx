"use client";

import { type FormEvent, useState } from "react";
import { API_BASE_URL } from "@/lib/config/api";
import { ACADEMY_CLASSES, type AcademyClassId } from "@/lib/academy";

const emptyForm = { firstName: "", lastName: "", phone: "", email: "", website: "" };
const field =
  "mt-1.5 h-[52px] w-full rounded-none border-0 border-b border-[#8F5E15] bg-white px-0.5 text-[17px] text-[#2A150D] outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#8F5E15]";
const label = "block text-[15px] font-medium";

export default function WaitlistForm({
  classId,
  onClassChange,
}: {
  classId: AcademyClassId;
  onClassChange: (id: AcademyClassId) => void;
}) {
  const [form, setForm] = useState(emptyForm);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [joined, setJoined] = useState<{ firstName: string; className: string } | null>(null);
  const change = (key: keyof typeof emptyForm) => (event: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setError("");
    const { firstName, lastName, ...contact } = form;
    try {
      const response = await fetch(`${API_BASE_URL}/api/class-waitlist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...contact, name: `${firstName.trim()} ${lastName.trim()}`, classKey: classId }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        // The backend explains what to fix for 4xx answers; anything else is a problem on our side.
        throw new Error(response.status < 500 && typeof body.error === "string" ? body.error : "");
      }
      setJoined({
        firstName: firstName.trim(),
        className: ACADEMY_CLASSES.find((item) => item.id === classId)!.name,
      });
      setForm(emptyForm);
    } catch (reason) {
      const message = reason instanceof Error && !(reason instanceof TypeError) ? reason.message : "";
      setError(message || "We couldn't save your spot. Please try again, or call us at (210) 812-8121.");
    } finally {
      setSending(false);
    }
  };

  if (joined) {
    return (
      <div role="status" className="py-8 text-center">
        <h3 className="font-[family-name:var(--font-cormorant)] text-[46px] font-medium leading-[1.15] wrap-anywhere">
          You&rsquo;re on the list, {joined.firstName}.
        </h3>
        <p className="mx-auto mb-6 mt-3.5 max-w-[340px] text-[#503A30]">
          We&rsquo;ll contact you about {joined.className} as soon as dates are set.
        </p>
        <button type="button" onClick={() => setJoined(null)} className="h-12 cursor-pointer border border-[#8F5E15] px-5 font-semibold text-[#8F5E15]">
          Join another waitlist
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-[18px]">
      {/* The backend stores one name of up to 100 characters. */}
      <div className="grid gap-[18px] sm:grid-cols-2">
        <label className={label}>
          First name
          <input required maxLength={49} pattern=".*\S.*" title="Enter your first name" autoComplete="given-name" value={form.firstName} onChange={change("firstName")} className={field} />
        </label>
        <label className={label}>
          Last name
          <input required maxLength={50} pattern=".*\S.*" title="Enter your last name" autoComplete="family-name" value={form.lastName} onChange={change("lastName")} className={field} />
        </label>
      </div>
      <div className="grid gap-[18px] sm:grid-cols-2">
        <label className={label}>
          Phone
          <input required type="tel" maxLength={30} autoComplete="tel" value={form.phone} onChange={change("phone")} className={field} />
        </label>
        <label className={label}>
          Email
          <input required type="email" maxLength={160} autoComplete="email" value={form.email} onChange={change("email")} className={field} />
        </label>
      </div>
      <label className={label}>
        Class
        <select value={classId} onChange={(event) => onClassChange(event.target.value as AcademyClassId)} className={field}>
          {ACADEMY_CLASSES.map((item) => (
            <option key={item.id} value={item.id} className="bg-white text-[#2A150D]">
              {item.name}, {item.price}
            </option>
          ))}
        </select>
      </label>
      <div aria-hidden="true" className="absolute -left-[9999px]">
        <input name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={change("website")} />
      </div>
      {error && (
        <p role="alert" className="border border-[#8F5E15] px-4 py-3 text-[16px] font-medium text-[#8F5E15]">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={sending}
        className="mt-2 h-[58px] cursor-pointer bg-[#8F5E15] text-[18px] font-semibold text-white outline-none transition-colors enabled:hover:bg-[#744B0E] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#8F5E15] disabled:cursor-wait disabled:opacity-80"
      >
        {sending ? "Saving your spot…" : "Join the waitlist"}
      </button>
      <p className="text-center text-[15px] text-[#503A30]">No payment today.</p>
    </form>
  );
}
