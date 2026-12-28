"use client";

import { getImageProps } from "next/image";
import { useRouter } from "next/navigation";
import { type KeyboardEvent, type MouseEvent, useEffect, useMemo, useRef, useState } from "react";
import { type BookingPrice, type BraidBookContent, braidBookPages, DEFAULT_BRAID_BOOK, parseBraidBook } from "@/lib/braid-book";
import { getHomepageSettings } from "@/lib/homepage-settings";
import { canOptimizeImage, toProxyUrl } from "@/lib/utils/image";
import type { Book, BookState } from "./engine";
import type { BookPrint } from "./pages";
import "./braid-book.css";

/** The address of a photo at the size the book needs, or the original when it can't be resized. */
function sized(image: string, width: number) {
    const src = toProxyUrl(image);
    if (!canOptimizeImage(src)) return src;
    return getImageProps({ src, alt: "", width, height: width }).props.src;
}

export function toPrint(content: BraidBookContent, prices: BookingPrice[]): BookPrint {
    return {
        pages: braidBookPages(content.styles, prices).map(page => ({ ...page, photo: sized(page.image, 414), thumb: sized(page.image, 192) })),
        care: { title: content.endPage.title, rituals: content.endPage.rituals },
        quote: { text: content.endPage.backQuote, by: content.endPage.backAttribution },
    };
}

const Arrow = ({ back = false }) => (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d={back ? "M12.5 4 6.5 10l6 6" : "m7.5 4 6 6-6 6"} />
    </svg>
);

type Props = {
    prices: BookingPrice[];
    /** Admin preview: shows this instead of the saved book. */
    content?: BraidBookContent;
    /** Admin preview: the page to turn to. A new object turns there again. */
    openAt?: { page: number };
    onPage?: (page: number) => void;
};

export default function BraidBook({ prices, content, openAt, onPage }: Props) {
    const router = useRouter();
    const section = useRef<HTMLElement>(null);
    const stage = useRef<HTMLDivElement>(null);
    const book = useRef<Book | null>(null);
    const [saved, setSaved] = useState<BraidBookContent | null>(null);
    const [near, setNear] = useState(false);
    const [ready, setReady] = useState(false);
    const [state, setState] = useState<BookState>({ page: 0, single: false });

    const shown = content ?? saved;
    const print = useMemo(() => (shown ? toPrint(shown, prices) : null), [shown, prices]);
    const latest = useRef(print);

    useEffect(() => {
        if (content) return;
        let active = true;
        getHomepageSettings()
            .then(settings => parseBraidBook(settings.braidBookStyles), () => DEFAULT_BRAID_BOOK)
            .then(loaded => { if (active) setSaved(loaded); });
        return () => { active = false; };
    }, [content]);

    // Nothing is built or downloaded for the book until the visitor scrolls close to it.
    useEffect(() => {
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) setNear(true);
            book.current?.setVisible(entry.isIntersecting);
        }, { rootMargin: "600px 0px" });
        observer.observe(section.current!);
        return () => observer.disconnect();
    }, []);

    const hasPrint = print !== null;
    useEffect(() => {
        if (!near || !hasPrint || !stage.current) return;
        let active = true;
        const target = stage.current;
        const fonts = Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 1500))]);
        void Promise.all([import("./engine"), fonts]).then(([{ createBook }]) => {
            if (!active) return;
            book.current = createBook(target, latest.current!, setState);
            setReady(true);
        });
        return () => {
            active = false;
            book.current?.destroy();
            book.current = null;
            setReady(false);
        };
    }, [near, hasPrint]);

    useEffect(() => {
        const changed = latest.current !== print;
        latest.current = print;
        if (!print || !changed || !book.current) return;
        const timer = setTimeout(() => book.current?.setPrint(print), content ? 250 : 0);
        return () => clearTimeout(timer);
    }, [print, content]);

    useEffect(() => {
        if (ready && openAt) book.current?.go(openAt.page);
    }, [ready, openAt]);

    useEffect(() => {
        if (ready) onPage?.(state.page);
    }, [ready, onPage, state.page]);

    // Keep the photos decoded in memory, so a turning page never shows an empty one.
    const isOpen = state.page > 0;
    useEffect(() => {
        if (!ready || !print) return;
        const photos = print.pages.map(page => {
            const image = new Image();
            image.src = isOpen ? page.photo : page.thumb;
            image.decode().catch(() => {});
            return image;
        });
        return () => { photos.length = 0; };
    }, [ready, isOpen, print]);

    const go = (page: number) => book.current?.go(page);
    const onKeyDown = (event: KeyboardEvent) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === "ArrowRight") book.current?.next(1);
        else if (event.key === "ArrowLeft") book.current?.next(-1);
    };
    // Booking buttons inside the book are plain links. Open them the fast way.
    const onClick = (event: MouseEvent) => {
        const href = (event.target as HTMLElement).closest("a")?.getAttribute("href");
        if (!href?.startsWith("/") || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (!content) router.push(href);
    };

    const { page } = state;
    const cover = (shown ?? DEFAULT_BRAID_BOOK).cover;
    const pages = print?.pages ?? [];
    const last = pages.length + 2;
    const label = page === 0 ? "Closed book" : page === 1 ? "All styles" : pages[page - 2]?.name ?? shown?.endPage.title;

    return (
        <section ref={section} className="bb3d bg-[#F6F5F1] py-12 sm:py-16" aria-label={cover.title} onKeyDown={onKeyDown}>
            {!content && (
                <div className="mx-auto max-w-2xl px-5 text-center">
                    <h2 className="font-[family-name:var(--font-playfair)] text-[38px] font-normal leading-[1.1] sm:text-[52px] md:font-[family-name:var(--font-forum)] md:uppercase md:tracking-[0.03em]">{cover.title}</h2>
                    <p className="soft mx-auto mt-3 max-w-xl text-[16px] leading-[1.55] md:font-[family-name:var(--font-dm-mono)] md:text-balance md:text-[15px] md:leading-[1.7]">{cover.description}</p>
                </div>
            )}
            <div ref={stage} className="stage" onClick={onClick} />
            <div className="nav">
                {page === 0 ? (
                    <button type="button" className="cta" disabled={!ready} onClick={() => go(1)}>Open the book</button>
                ) : (
                    <>
                        <button type="button" className="arr" aria-label="Previous page" onClick={() => go(page - 1)}><Arrow back /></button>
                        <button type="button" className="mid gold" onClick={() => go(page === 1 ? 0 : 1)}>{page === 1 ? "Close the book" : "All styles"}</button>
                        <div className="th">
                            {pages.map((style, i) => (
                                <button key={style.id} type="button" aria-label={style.name} aria-current={page === i + 2 ? "page" : undefined} onClick={() => go(i + 2)}>
                                    <span style={{ backgroundImage: `url(${JSON.stringify(style.thumb)})` }} />
                                    {style.shortName}
                                </button>
                            ))}
                        </div>
                        <button type="button" className="arr" aria-label="Next page" disabled={page === last} onClick={() => go(page + 1)}><Arrow /></button>
                    </>
                )}
            </div>
            <p className="sr-only" aria-live="polite">{ready && page > 0 ? label : ""}</p>
        </section>
    );
}
