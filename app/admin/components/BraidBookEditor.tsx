"use client";

import { useEffect, useMemo, useState } from "react";
import BraidBook from "@/components/braid-book/BraidBook";
import { automaticPrice, bookingPath, type BookingPrice, bookingPrices, type BraidBookContent, type BraidBookStyle } from "@/lib/braid-book";
import { readBookingData } from "@/lib/categories-store";
import { AdminAddPhoto, AdminButton, AdminField } from "@/components/admin/AdminUI";

type Props = {
  content: BraidBookContent;
  onChange: (content: BraidBookContent) => void;
  onImageFile: (styleId: number, file: File) => void;
};

/** The real book, with a form beside it (under it on small screens) for whichever page is open. */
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
    <div className="@container">
    <div className="grid gap-4 @4xl:grid-cols-[minmax(0,1fr)_22.5rem] @4xl:items-start">
      <div className="overflow-hidden rounded-lg border border-line @4xl:sticky @4xl:top-4">
        <BraidBook content={content} prices={prices} openAt={openAt} onPage={setPage} />
      </div>

      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="admin-section-title">
              {style ? style.name : page > 1 ? "Last page" : "Title above the book"}
            </h3>
            <p className="text-sm text-soft">
              {style || page > 1 ? "The book changes as you type." : "Tap a photo in the book to edit that style."}
            </p>
          </div>
          {style && (
            <div className="flex gap-2">
              <AdminButton size="sm" disabled={page === 2} onClick={() => move(-1)}>Move earlier</AdminButton>
              <AdminButton size="sm" disabled={page === styles.length + 1} onClick={() => move(1)}>Move later</AdminButton>
            </div>
          )}
        </div>

        <div className="grid gap-4 @md:grid-cols-2 @4xl:grid-cols-1">
          {style ? (
            <>
              <AdminField label="Style name">
                <input className="admin-input" value={style.name} onChange={event => setStyle({ name: event.target.value, title: event.target.value })} />
              </AdminField>
              <AdminField
                label="Starting price"
                hint={automatic === null ? "Leave empty to show no price." : `Leave empty to use the lowest booking price, now $${automatic}.`}
              >
                <input className="admin-input" inputMode="decimal" placeholder={automatic === null ? "" : `${automatic}`} value={style.price ?? ""} onChange={event => setStyle({ price: event.target.value })} />
              </AdminField>
              <AdminField label="How long it lasts">
                <input className="admin-input" value={style.wearTime ?? ""} onChange={event => setStyle({ wearTime: event.target.value })} />
              </AdminField>
              <AdminField label="The booking button opens">
                <select className="admin-input" value={linkPath} onChange={event => setStyle({ styleLink: `/booking/${event.target.value}` })}>
                  {!knownLink && <option value={linkPath}>{style.styleLink || "Choose a page"}</option>}
                  {bookingPages.map(entry => <option key={entry.path} value={entry.path}>{entry.label}</option>)}
                </select>
              </AdminField>
              <div className="@md:col-span-2 @4xl:col-span-1"><p className="admin-label">Photo</p><AdminAddPhoto label="Replace photo" accept="image/*,.heic,.heif" className="h-12 w-full !flex-row sm:w-56" onFiles={files => onImageFile(style.id, files[0])} /><p className="admin-helper">A tall photo works best.</p></div>
              <AdminField label="Best for" hint="One per line. Shown on computers.">
                <textarea rows={4} className="admin-input" value={(style.bestFor ?? []).join("\n")} onChange={event => setStyle({ bestFor: event.target.value.split("\n") })} />
              </AdminField>
              <AdminField label="Care tips" hint="One per line, up to five. Short tips look best.">
                <textarea rows={4} className="admin-input" value={(style.preserveTips ?? []).join("\n")} onChange={event => setStyle({ preserveTips: event.target.value.split("\n") })} />
              </AdminField>
            </>
          ) : page > 1 ? (
            <>
              <AdminField label="Title" className="@md:col-span-2 @4xl:col-span-1">
                <input className="admin-input" value={endPage.title} onChange={event => setEndPage({ title: event.target.value })} />
              </AdminField>
              {endPage.rituals.map(([verb, detail], index) => (
                <div key={index} className="grid grid-cols-[8rem_minmax(0,1fr)] gap-2 @md:col-span-2 @4xl:col-span-1">
                  {[verb, detail].map((value, part) => (
                    <input
                      key={part}
                      className="admin-input"
                      aria-label={`Care line ${index + 1}, ${part ? "text" : "gold word"}`}
                      value={value ?? ""}
                      onChange={event => setEndPage({
                        rituals: endPage.rituals.map((line, i) => (i === index ? line.map((old, j) => (j === part ? event.target.value : old)) : line)),
                      })}
                    />
                  ))}
                </div>
              ))}
              <AdminField label="Quote">
                <input className="admin-input" value={endPage.backQuote} onChange={event => setEndPage({ backQuote: event.target.value })} />
              </AdminField>
              <AdminField label="Under the quote" hint="Shown on computers.">
                <input className="admin-input" value={endPage.backAttribution} onChange={event => setEndPage({ backAttribution: event.target.value })} />
              </AdminField>
            </>
          ) : (
            <>
              <AdminField label="Title" className="@md:col-span-2 @4xl:col-span-1">
                <input className="admin-input" value={cover.title} onChange={event => setCover({ title: event.target.value })} />
              </AdminField>
              <AdminField label="Text under the title" className="@md:col-span-2 @4xl:col-span-1">
                <textarea rows={3} className="admin-input" value={cover.description} onChange={event => setCover({ description: event.target.value })} />
              </AdminField>
            </>
          )}
        </div>
      </div>
    </div>
    </div>
  );
}
