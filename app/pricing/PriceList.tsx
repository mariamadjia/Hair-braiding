"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronDown, ChevronRight, Search } from "lucide-react";

import SmartImage from "@/components/SmartImage";
import { darkButton, focus, priceText, serif } from "@/lib/booking-styles";
import type { BookingChoice, PriceTable } from "@/lib/price-table";
import { matchesStyleSearch } from "@/lib/style-search";
import { canOptimizeImage } from "@/lib/utils/image";
import css from "./pricing.module.css";

export type PriceStyle = {
    key: string;
    name: string;
    photo: string | null;
    photoPosition: string;
    price: string;
    table: PriceTable | null;
    href: string;
    searchText: string;
};

export type PriceSection = { slug: string; name: string; styles: PriceStyle[] };

/** Links fill their whole cell, so there is no dead space along a row. */
const cellLink = `${focus} flex min-h-[50px] items-center transition-colors lg:min-h-10 hover:bg-[#8F5E15] hover:text-white active:bg-[#8F5E15] active:text-white focus-visible:-outline-offset-2`;

const calmMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Where the tabs' bottom edge sits once stuck, even if they aren't stuck right now. */
const stickyBottom = (tabs: HTMLElement) => (parseFloat(getComputedStyle(tabs).top) || 0) + tabs.offsetHeight;

/** One photo of the stack. It stays see-through until it has loaded. */
function PhotoLayer({ style, first, onReady }: { style: PriceStyle; first: boolean; onReady: () => void }) {
    const [ready, setReady] = useState(first);
    const show = () => { setReady(true); onReady(); };
    const props = {
        src: style.photo!,
        alt: `${style.name} hairstyle`,
        onLoad: show,
        onError: show,
        className: `absolute inset-0 h-full w-full object-cover ${css.layer} ${ready ? css.ready : ""}`,
        style: { objectPosition: style.photoPosition },
    };
    return canOptimizeImage(props.src)
        ? <Image {...props} alt={props.alt} fill sizes="(max-width: 1023px) 1px, 50vw" preload={first} />
        // eslint-disable-next-line @next/next/no-img-element
        : <img {...props} alt={props.alt} />;
}

function StylePhoto({ style }: { style: PriceStyle }) {
    const [layers, setLayers] = useState([style]);
    const [firstKey] = useState(style.key);
    if (layers[layers.length - 1].key !== style.key) setLayers([...layers.filter(layer => layer.key !== style.key), style].slice(-3));

    return (
        <div className={`${css.photo} z-20 overflow-hidden bg-[#F1EEEB]`} data-testid="style-photo">
            {layers.map(layer => layer.photo && (
                <PhotoLayer key={layer.key} style={layer} first={layer.key === firstKey} onReady={() => {
                    // Older photos go once the fade is over.
                    window.setTimeout(() => setLayers(current => current[current.length - 1].key === layer.key ? [layer] : current), 400);
                }} />
            ))}
        </div>
    );
}

/** The style's booking page with this choice already made. */
function choiceHref(href: string, choice: BookingChoice): string {
    const query = new URLSearchParams(Object.entries(choice).filter((entry): entry is [string, string] => Boolean(entry[1]))).toString();
    return query ? `${href}?${query}` : href;
}

/** Phones: pick a braid size, then see one large price for each length. */
function SizePicker({ style, table }: { style: PriceStyle; table: PriceTable }) {
    const [size, setSize] = useState(Math.max(0, table.columns.indexOf("Medium")));
    return (
        <div className="lg:hidden" data-testid="size-picker">
            <p id={`size-${style.key}`} className="mb-2 mt-3 font-semibold">Braid size</p>
            <div role="group" aria-labelledby={`size-${style.key}`} className={`grid gap-2 ${table.columns.length % 2 === 0 && table.columns.length < 6 ? "grid-cols-2" : "grid-cols-3"}`}>
                {table.columns.map((column, index) => (
                    <button
                        key={column}
                        type="button"
                        aria-pressed={index === size}
                        onClick={() => setSize(index)}
                        className={`${focus} min-h-12 border text-base ${index === size ? "border-[#8F5E15] bg-[#8F5E15] font-semibold text-white" : "border-[#C9A366] bg-white font-medium"}`}
                    >
                        {column}
                    </button>
                ))}
            </div>
            <p className="mb-2 mt-5 font-semibold">{table.heading} <span className="font-normal text-[#5F5854]">(tap to book)</span></p>
            <ul className="border-b border-[#E6E2DF]">
                {table.rows.map(row => {
                    const cell = row.prices[size];
                    return cell && (
                        <li key={row.label} className="border-t border-[#E6E2DF]">
                            <Link
                                href={choiceHref(style.href, cell.choice)}
                                prefetch={false}
                                rel="nofollow"
                                aria-label={`Book ${style.name}, ${table.columns[size]}, ${row.label}, ${cell.price}`}
                                className={`${focus} flex min-h-[50px] items-center gap-2 text-lg tabular-nums active:bg-[#FBF4E8]`}
                            >
                                <span className="flex-1">{row.label}</span>
                                <span className={`${priceText} text-[19px]`}>{cell.price}</span>
                                <ChevronRight className="-mr-1 h-5 w-5 text-[#8F5E15]" aria-hidden="true" />
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

function Prices({ style }: { style: PriceStyle }) {
    const { table } = style;
    const wide = (table?.columns.length ?? 0) > 3;
    // Sizes go across this table. Six columns are too small to read on a phone, so it gets buttons instead.
    const bySize = Boolean(table?.rows[0].choice.length);
    return (
        <>
            {table && bySize && <SizePicker style={style} table={table} />}
            {table && (
                <table className={`w-full tabular-nums ${bySize ? "max-lg:hidden" : ""} ${wide ? "table-fixed" : ""}`}>
                    <caption className="sr-only">{style.name} prices</caption>
                    <thead>
                        <tr className={`text-[#5F5854] ${wide ? "text-xs xl:text-sm" : "text-base lg:text-sm"}`}>
                            <th scope="col" className={`py-2 text-left font-medium ${wide ? "w-[62px] xl:w-[88px]" : ""}`}>{table.heading}</th>
                            {table.columns.map(column => <th scope="col" key={column} className="py-2 pl-1 text-right font-medium">{column}</th>)}
                        </tr>
                    </thead>
                    <tbody>
                        {table.rows.map(row => (
                            <tr key={row.label} className="border-t border-[#E6E2DF] transition-colors hover:bg-[#FBF4E8]">
                                <th scope="row" className={`p-0 text-left font-medium ${wide ? "text-[15px]" : "text-[17px] lg:text-[15px]"}`}>
                                    <Link href={choiceHref(style.href, row.choice)} prefetch={false} rel="nofollow" className={`${cellLink} justify-start`}>{row.label}</Link>
                                </th>
                                {row.prices.map((price, index) => (
                                    <td key={table.columns[index]} className={`p-0 text-right ${wide ? "text-base" : "text-[19px] max-lg:font-semibold lg:text-base"}`}>
                                        {price ? (
                                            <Link
                                                href={choiceHref(style.href, price.choice)}
                                                prefetch={false}
                                                rel="nofollow"
                                                aria-label={`Book ${[style.name, row.label, table.columns.length > 1 && table.columns[index], price.price].filter(Boolean).join(", ")}`}
                                                className={`${cellLink} ml-1 justify-end text-[#6B4433] hover:shadow-[5px_0_0_#8F5E15] active:shadow-[5px_0_0_#8F5E15]`}
                                            >
                                                {price.price}
                                            </Link>
                                        ) : <><span aria-hidden="true" className="text-[#5F5854]">–</span><span className="sr-only">Not offered</span></>}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            <Link href={style.href} className={`${darkButton} ${bySize ? "max-lg:hidden" : ""} mt-4 min-h-12 w-full px-10 text-base sm:w-auto`}>Book now<span className="sr-only">: {style.name}</span></Link>
        </>
    );
}

/** Every service and style with its prices. Opening a style shows its photo and all its sizes and lengths. */
export default function PriceList({ sections }: { sections: PriceSection[] }) {
    const styles = sections.flatMap(section => section.styles);
    // Computers start with the first style open beside its photo. Phones start with the whole list closed.
    const [openKey, setOpenKey] = useState<string | null>(styles[0].key);
    const [untouched, setUntouched] = useState(true);
    const [photoKey, setPhotoKey] = useState(() => (styles.find(style => style.photo) ?? styles[0]).key);
    const [query, setQuery] = useState("");
    const [activeSlug, setActiveSlug] = useState(sections[0].slug);
    const tabsRef = useRef<HTMLElement>(null);
    const pressed = useRef<{ row: HTMLElement; top: number } | null>(null);

    const searching = Boolean(query.trim());
    const shown = searching
        ? sections.map(section => ({ ...section, styles: section.styles.filter(style => matchesStyleSearch(style.searchText, query)) })).filter(section => section.styles.length > 0)
        : sections;
    const shownSlugs = shown.map(section => section.slug).join(" ");

    const toggle = (style: PriceStyle, button: HTMLElement) => {
        const row = button.closest("article")!;
        pressed.current = { row, top: row.getBoundingClientRect().top };
        setUntouched(false);
        setOpenKey(openKey === style.key ? null : style.key);
        if (style.photo) setPhotoKey(style.key);
    };

    useEffect(() => {
        if (window.matchMedia("(max-width: 1023px)").matches) setOpenKey(null);
        setUntouched(false);
    }, []);

    // On phones the chat button would sit on the prices, so it steps aside while a style is open.
    useEffect(() => {
        document.documentElement.toggleAttribute("data-prices-open", openKey !== null);
        return () => document.documentElement.removeAttribute("data-prices-open");
    }, [openKey]);

    // Closing the style above would pull the page up, so hold the tapped row still,
    // then move up just enough to show its prices. On phones the photo goes right under the tabs.
    useLayoutEffect(() => {
        const tap = pressed.current;
        pressed.current = null;
        if (!tap || !tabsRef.current) return;
        window.scrollBy({ top: tap.row.getBoundingClientRect().top - tap.top, behavior: "instant" });
        const row = tap.row.getBoundingClientRect();
        const room = row.top - stickyBottom(tabsRef.current);
        if (!openKey) {
            if (room < 0) window.scrollBy({ top: room, behavior: "instant" });
            return;
        }
        const below = window.innerWidth < 1024 ? Infinity : row.bottom + 12 - window.innerHeight;
        if (room < 0 || below > 0) window.scrollBy({ top: room < 0 ? room : Math.min(below, room), behavior: calmMotion() ? "instant" : "smooth" });
    }, [openKey]);

    // Highlight the last service whose top has reached the tabs.
    useEffect(() => {
        let frame = 0;
        const update = () => {
            frame = 0;
            const found = shownSlugs.split(" ").map(slug => document.getElementById(slug)).filter(section => section !== null);
            if (!found.length || !tabsRef.current) return;
            const line = stickyBottom(tabsRef.current) + 24;
            setActiveSlug((found.filter(section => section.getBoundingClientRect().top <= line).at(-1) ?? found[0]).id);
        };
        const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
        update();
        window.addEventListener("scroll", schedule, { passive: true });
        window.addEventListener("resize", schedule);
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener("scroll", schedule);
            window.removeEventListener("resize", schedule);
        };
    }, [shownSlugs]);

    // Keep the highlighted tab in view when the tab row scrolls sideways.
    useEffect(() => {
        const nav = tabsRef.current;
        const tab = nav?.querySelector<HTMLElement>("[aria-current]");
        if (!nav || !tab) return;
        const navBox = nav.getBoundingClientRect();
        const tabBox = tab.getBoundingClientRect();
        nav.scrollLeft += tabBox.left - navBox.left - (navBox.width - tabBox.width) / 2;
    }, [activeSlug]);

    return (
        <div className={`${css.root} lg:grid lg:grid-cols-2`}>
            <StylePhoto style={styles.find(style => style.key === photoKey)!} />

            <div className="min-w-0">
                <header className="px-4 pt-6 sm:px-8 lg:px-12 lg:pt-11 xl:px-16">
                    <h1 className={`${serif} text-[42px] leading-[1.05] lg:text-[54px]`}>Braiding prices</h1>
                    <p className="mt-1.5 text-base text-[#5F5854] sm:text-lg">Tap a style to see its prices<span className="max-lg:hidden">, then tap a price to book</span>.</p>
                    <label className="relative mt-4 block">
                        <span className="sr-only">Search a style</span>
                        <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#8F5E15]" aria-hidden="true" />
                        <input
                            type="search"
                            value={query}
                            onChange={event => setQuery(event.target.value)}
                            placeholder="Search a style"
                            className={`${focus} min-h-12 w-full rounded-none border border-[#C9A366] bg-white pl-11 pr-3 text-base placeholder:text-[#5F5854]`}
                        />
                    </label>
                </header>

                <nav ref={tabsRef} aria-label="Services" className={`${css.tabs} z-10 mt-4 flex gap-1 overflow-x-auto border-b border-[#C9A366] bg-white px-2 [scrollbar-width:none] sm:px-6 lg:pl-10 lg:pr-2 xl:pl-14 [&::-webkit-scrollbar]:hidden`}>
                    {shown.map(section => (
                        <a
                            key={section.slug}
                            href={`#${section.slug}`}
                            aria-current={section.slug === activeSlug ? "location" : undefined}
                            className={`${focus} flex min-h-11 shrink-0 items-center px-2 text-[15px] lg:text-sm focus-visible:-outline-offset-3 ${section.slug === activeSlug ? "font-semibold shadow-[inset_0_-3px_#8F5E15]" : "text-[#5F5854] hover:text-[#2A2523]"}`}
                        >
                            {section.name}
                        </a>
                    ))}
                </nav>

                <div className="px-4 pb-6 sm:px-8 lg:px-12 xl:px-16">
                    <p role="status" className={shown.length ? "sr-only" : "py-10 text-center text-lg"}>
                        {shown.length ? (searching ? `${shown.reduce((sum, section) => sum + section.styles.length, 0)} styles found` : "") : `No styles match “${query.trim()}”.`}
                    </p>
                    {shown.map(section => (
                        <section key={section.slug} id={section.slug} className={css.section}>
                            <h2 className={`${serif} pb-2 pt-7 text-[36px] leading-[1.05]`}>{section.name}</h2>
                            {section.styles.map(style => {
                                const open = openKey === style.key;
                                return (
                                    <article key={style.key} className={`border-t ${open && !untouched ? "max-lg:border-transparent" : ""} ${open ? "lg:border-[#8F5E15]" : ""} border-[#E6E2DF]`}>
                                        {open && !untouched && style.photo && (
                                            <div className="-mx-4 h-[min(100vw,50svh)] bg-[#F1EEEB] sm:-mx-8 lg:hidden">
                                                <SmartImage src={style.photo} alt={`${style.name} hairstyle`} width={800} height={1000} sizes="100vw" className="h-full w-full object-cover" style={{ objectPosition: style.photoPosition }} />
                                            </div>
                                        )}
                                        <h3>
                                            <button
                                                type="button"
                                                aria-expanded={open}
                                                aria-controls={`prices-${style.key}`}
                                                onClick={event => toggle(style, event.currentTarget)}
                                                className={`${focus} flex min-h-14 w-full items-center gap-3.5 py-2.5 text-left text-lg leading-tight lg:gap-3 lg:py-2`}
                                            >
                                                {(!open || untouched) && style.photo && (
                                                    <span className="h-[92px] w-[76px] shrink-0 bg-[#F1EEEB] lg:hidden">
                                                        <SmartImage src={style.photo} alt="" width={228} height={276} sizes="76px" className="h-full w-full object-cover" style={{ objectPosition: style.photoPosition }} />
                                                    </span>
                                                )}
                                                <span className="flex min-w-0 flex-1 flex-col gap-1 lg:flex-row lg:items-center lg:gap-3">
                                                    <span className={`min-w-0 lg:flex-1 max-lg:font-[family-name:var(--font-cormorant)] max-lg:font-medium max-lg:leading-[1.05] ${open && !untouched ? "max-lg:text-[34px]" : "max-lg:text-[26px]"} ${open ? "lg:font-semibold lg:text-[#8F5E15]" : "font-medium"}`}>{style.name}</span>
                                                    <span className={`${priceText} whitespace-nowrap max-lg:text-[17px]`}>{style.price}</span>
                                                </span>
                                                <ChevronDown className={`h-5 w-5 shrink-0 text-[#8F5E15] transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} aria-hidden="true" />
                                            </button>
                                        </h3>
                                        <div id={`prices-${style.key}`} hidden={!open} className={`pb-6 ${untouched ? "max-lg:hidden" : ""}`}>
                                            <Prices style={style} />
                                        </div>
                                    </article>
                                );
                            })}
                        </section>
                    ))}
                </div>
            </div>
        </div>
    );
}
