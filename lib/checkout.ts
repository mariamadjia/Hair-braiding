/** "80" or "80.5" as cents, or null when it is not an amount of money up to $10,000. */
export const toCents = (value: string): number | null => {
  if (!/^(\d+\.?\d{0,2}|\.\d{1,2})$/.test(value.trim())) return null;
  const cents = Math.round(Number(value) * 100);
  return cents <= 1_000_000 ? cents : null;
};

/** `choice` is "staff-3", "admin-5" for the owner before their first appointment, "other" for a typed name, or "". */
export type BraiderAnswer = { choice: string; name: string; pay: string };

/** What the server needs about the braider, and what is still missing. */
export const braiderToSend = ({ choice, name, pay }: BraiderAnswer) => {
  const [kind, id] = choice.split("-");
  const payCents = toCents(pay);
  return {
    braider: { staffId: kind === "staff" ? Number(id) : null, adminId: kind === "admin" ? Number(id) : null, name: kind === "other" ? name.trim() : null, payCents },
    problems: {
      who: !choice ? "Choose who braided the hair." : kind === "other" && !name.trim() ? "Enter their name." : undefined,
      pay: payCents !== null ? undefined : pay.trim() ? "Enter a valid amount." : "Enter how much the braider got. Type 0 if nothing."
    } as { who?: string; pay?: string }
  };
};
