"use client";

import { type ReactNode, useEffect, useMemo, useState } from "react";
import BraidBook from "@/components/braid-book/BraidBook";
import { automaticPrice, bookingPath, type BookingPrice, bookingPrices, type BraidBookContent, type BraidBookStyle } from "@/lib/braid-book";
import { readBookingData } from "@/lib/categories-store";

const field = "min-h-11 w-full rounded border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 dark:border-neutral-600 dark:bg-neutral-900 dark:text-white";
const quietButton = "min-h-11 rounded border border-neutral-300 px-4 text-sm disabled:opacity-30 dark:border-neutral-600";

function Field({ label, hint, wide, children }: { label: string; hint?: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={wide ? "md:col-span-2" : ""}>
      <span className="mb-1 block text-sm font-medium text-neutral-700 dark:text-neutral-300">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-neutral-500 dark:text-neutral-400">{hint}</span>}
    </label>
  );
}

type Props = {
  content: BraidBookContent;
  onChange: (content: BraidBookContent) => void;
  onImageFile: (styleId: number, file: File) => void;
};

/** The real book, with a form under it for whichever page is open. */
export function BraidBookEditor({ content, onChange, onImageFile }: Props) {
  const [prices, setPrices] = useState<BookingPrice[]>([]);
  const [page, setPage] = useState(1);
  const [openAt, setOpenAt] = useState({ page: 1 });
  const { cover, styles, endPage } = content;
  const style = styles[page - 2];

  useEffect(() => {
    let active = true;
    void readBookingData().then(categories => { if (active) setPrices(bookingPrices(categories)); });
    return () => { active = false; };
  }, []);

  const bookingPages = useMemo(() => prices.map(entry => {
    const parent = entry.path.includes("/") && prices.find(other => other.path === entry.path.split("/")[0]);
    return { path: entry.path, label: parent ? `${parent.name.trim()} › ${entry.name.trim()}` : `${entry.name.trim()} (all)` };
  }), [prices]);

  const setStyle = (change: Partial<BraidBookStyle>) =>
    onChange({ ...content, styles: styles.map(item => (item === style ? { ...item, ...change } : item)) });
  const setCover = (change: Partial<typeof cover>) => onChange({ ...content, cover: { ...cover, ...change } });
  const setEndPage = (change: Partial<typeof endPage>) => onChange({ ...content, endPage: { ...endPage, ...change } });
  const move = (step: 1 | -1) => {
    const next = [...styles], index = page - 2;
    [next[index], next[index + step]] = [next[index + step], next[index]];
    onChange({ ...content, styles: next });
    setOpenAt({ page: page + step });
  };

  const automatic = style ? automaticPrice(style, prices) : null;
  const linkPath = style ? bookingPath(style) : "";
  const knownLink = bookingPages.some(entry => entry.path === linkPath);

  return (
    <div>
      <div className="overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-700">
        <BraidBook content={content} prices={prices} openAt={openAt} onPage={setPage} />
      </div>

      <div className="mt-5 rounded-lg border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-700 dark:bg-neutral-900 md:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-neutral-900 dark:text-white">
              {style ? style.name : page > 1 ? "Last page" : "Title above the book"}
            </h3>
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              {style || page > 1 ? "The book above changes as you type." : "Pick a photo in the book to edit that style."}
            </p>
          </div>
          {style && (
            <div className="flex gap-2">
              <button type="button" className={quietButton} disabled={page === 2} onClick={() => move(-1)}>Move earlier</button>
              <button type="button" className={quietButton} disabled={page === styles.length + 1} onClick={() => move(1)}>Move later</button>
            </div>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {style ? (
            <>
              <Field label="Style name">
                <input className={field} value={style.name} onChange={event => setStyle({ name: event.target.value, title: event.target.value })} />
              </Field>
              <Field
                label="Starting price"
                hint={automatic === null ? "Leave empty to show no price." : `Leave empty to use the lowest booking price, now $${automatic}.`}
              >
                <input className={field} inputMode="decimal" placeholder={automatic === null ? "" : `${automatic}`} value={style.price ?? ""} onChange={event => setStyle({ price: event.target.value })} />
              </Field>
              <Field label="How long it lasts">
                <input className={field} value={style.wearTime ?? ""} onChange={event => setStyle({ wearTime: event.target.value })} />
              </Field>
              <Field label="The booking button opens">
                <select className={field} value={linkPath} onChange={event => setStyle({ styleLink: `/booking/${event.target.value}` })}>
                  {!knownLink && <option value={linkPath}>{style.styleLink || "Choose a page"}</option>}
                  {bookingPages.map(entry => <option key={entry.path} value={entry.path}>{entry.label}</option>)}
                </select>
              </Field>
              <Field label="Photo" hint="A tall photo works best." wide>
                <input
                  type="file"
                  accept="image/*,.heic,.heif"
                  className={`${field} file:mr-3 file:rounded file:border-0 file:bg-neutral-200 file:px-3 file:py-1.5 file:text-sm dark:file:bg-neutral-700 dark:file:text-white`}
                  onChange={event => {
                    const file = event.target.files?.[0];
                    if (file) onImageFile(style.id, file);
                    event.target.value = "";
                  }}
                />
              </Field>
              <Field label="Best for" hint="One per line. Shown on computers.">
                <textarea rows={5} className={field} value={(style.bestFor ?? []).join("\n")} onChange={event => setStyle({ bestFor: event.target.value.split("\n") })} />
              </Field>
              <Field label="Care tips" hint="One per line, up to five. Short tips look best.">
                <textarea rows={5} className={field} value={(style.preserveTips ?? []).join("\n")} onChange={event => setStyle({ preserveTips: event.target.value.split("\n") })} />
              </Field>
            </>
          ) : page > 1 ? (
            <>
              <Field label="Title" wide>
                <input className={field} value={endPage.title} onChange={event => setEndPage({ title: event.target.value })} />
              </Field>
              {endPage.rituals.map(([verb, detail], index) => (
                <div key={index} className="grid grid-cols-[8rem_minmax(0,1fr)] gap-2 md:col-span-2">
                  {[verb, detail].map((value, part) => (
                    <input
                      key={part}
                      className={field}
                      aria-label={`Care line ${index + 1}, ${part ? "text" : "gold word"}`}
                      value={value ?? ""}
                      onChange={event => setEndPage({
                        rituals: endPage.rituals.map((line, i) => (i === index ? line.map((old, j) => (j === part ? event.target.value : old)) : line)),
                      })}
                    />
                  ))}
                </div>
              ))}
              <Field label="Quote">
                <input className={field} value={endPage.backQuote} onChange={event => setEndPage({ backQuote: event.target.value })} />
              </Field>
              <Field label="Under the quote" hint="Shown on computers.">
                <input className={field} value={endPage.backAttribution} onChange={event => setEndPage({ backAttribution: event.target.value })} />
              </Field>
            </>
          ) : (
            <>
              <Field label="Title" wide>
                <input className={field} value={cover.title} onChange={event => setCover({ title: event.target.value })} />
              </Field>
              <Field label="Text under the title" wide>
                <textarea rows={3} className={field} value={cover.description} onChange={event => setCover({ description: event.target.value })} />
              </Field>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
