import type { BraidBookPage } from "@/lib/braid-book";

/** Everything printed in the book. Photos are ready-to-use addresses. */
export type BookPrint = {
    pages: (BraidBookPage & { photo: string; thumb: string })[];
    care: { title: string; rituals: string[][] };
    quote: { text: string; by: string };
};

export type PageSize = { single: boolean; W: number; H: number };

/** How tightly the words are set, from roomy to compact, until they fit the page. */
type Setting = { font: number; space: number; name: number; tips: number; photo: number };

export const esc = (text: string) =>
    text.replace(/[&<>"']/g, character => `&#${character.charCodeAt(0)};`);

const cssUrl = (src: string) =>
    `url(${esc(src.replace(/["'()\\\s<>]/g, character => `%${character.charCodeAt(0).toString(16).padStart(2, "0")}`))})`;

/** The small copy sits under the sharp one, so a page is never empty while its photo loads. */
const photo = (page: BookPrint["pages"][number], small = false) =>
    `background-image:${small ? "" : `${cssUrl(page.photo)},`}${cssUrl(page.thumb)}`;

function picks(print: BookPrint, from: number, to: number, height: number) {
    const cards = print.pages.slice(from, to).map((page, i) =>
        `<button type="button" class="pick" data-go="${from + i + 2}"><span style="height:${height}px;${photo(page, true)}"></span><b>${esc(page.name)}</b>${page.price ? `<em>from ${esc(page.price)}</em>` : ""}</button>`);
    return `<div class="grid">${cards.join("")}</div>`;
}

const list = (items: string[], className = "") => `<ul class="${className}">${items.map(item => `<li>${item}</li>`).join("")}</ul>`;
const bookButton = (page: BraidBookPage) =>
    page.href ? `<a class="cta" draggable="false" href="${esc(page.href)}">Book ${esc(page.name)}</a>` : "";

const careList = (print: BookPrint) =>
    `<h3 class="pf" style="font-size:calc(32px*var(--font));line-height:1.15">${esc(print.care.title)}</h3><div class="rule" style="margin:16px 0 8px"></div>${list(print.care.rituals.map(([verb, detail]) => `<b class="gold">${esc(verb ?? "")}</b> ${esc(detail ?? "")}`))}`;

const half = (print: BookPrint) => Math.ceil(print.pages.length / 2);

/** Photo height that lets `count` cards, two to a row, fill the space without spilling over. */
const cardPhoto = (space: number, count: number, max: number) => {
    const rows = Math.max(1, Math.ceil(count / 2));
    return Math.max(36, Math.min(max, Math.floor((space - 14 * (rows - 1)) / rows) - 43));
};

export const lastPage = (print: BookPrint) => print.pages.length + 2;

/** Left page when the book is open at `p`. */
export function leftPage(print: BookPrint, p: number, { single, H }: PageSize, set: Setting) {
    if (single) return "";
    if (p === 1) {
        return `<div class="in" style="padding:34px 40px 0 34px"><h3 class="pf" style="font-size:31px;line-height:40px">Which one is yours?</h3><div class="rule" style="margin:10px 0 18px"></div>${picks(print, 0, half(print), cardPhoto(H - 127, half(print), 158))}</div>`;
    }
    const page = print.pages[p - 2];
    if (page) return `<div class="photo" role="img" aria-label="${esc(page.name)} by AH Braiding" style="${photo(page)}"></div>`;
    return wrap(set, `<div class="body" style="left:38px;right:44px;top:40px" data-limit="${H - 30}">${careList(print)}</div>`);
}

/** Right page when the book is open at `p`. On a phone this is the only page. */
export function rightPage(print: BookPrint, p: number, { single, W, H }: PageSize, set: Setting) {
    if (p === 1) {
        return single
            ? `<div class="in" style="padding:18px 18px 0 26px"><h3 class="pf" style="font-size:${W < 300 ? 23 : 27}px;line-height:32px;white-space:nowrap">Which one is yours?</h3><div class="rule" style="margin:9px 0 12px"></div>${picks(print, 0, print.pages.length, cardPhoto(H - 90, print.pages.length, 120))}</div>`
            : `<div class="in" style="padding:34px 34px 0 40px"><p class="gold" style="line-height:40px;text-align:right">Tap a style to turn to its page</p><div class="rule" style="margin:10px 0 18px"></div>${picks(print, half(print), print.pages.length, cardPhoto(H - 127, half(print), 158))}</div>`;
    }
    const page = print.pages[p - 2];
    if (!page) {
        const quote = `<p class="pf" style="font-style:italic;font-size:${single ? 21 : 31}px;line-height:1.32">${esc(print.quote.text)}</p>`;
        return single
            ? wrap(set, `<div class="body" style="left:28px;right:22px;top:30px" data-limit="${H - 22}">${careList(print)}<div style="margin-top:18px">${quote}</div></div>`)
            : `<div class="quote">${quote}<div class="rule" style="width:80px;margin:26px auto 0"></div>${print.quote.by ? `<p class="soft" style="margin-top:18px">${esc(print.quote.by)}</p>` : ""}</div>`;
    }
    const tips = page.tips.slice(0, set.tips).map(esc);
    const kept = tips.length ? `<p class="kb">Keep it beautiful</p>` : "";
    const name = (room: string) => `<h3 class="pf name" data-name style="${room}">${esc(page.name)}</h3>`;
    if (single) {
        const top = H - set.photo;
        const ribbon = page.price ? `<div class="rb" style="right:20px;top:${top}px;width:74px;height:92px;padding-top:12px"><small>From</small><b style="font-size:26px">${esc(page.price)}</b></div>` : "";
        return wrap(set, `<div class="photo whole" role="img" aria-label="${esc(page.name)} by AH Braiding" style="height:${top - 14}px;${photo(page)}"></div>${ribbon}<div class="body" style="left:26px;right:20px;top:${top + 14}px" data-limit="${H - (page.href ? 82 : 20)}">${name(`font-size:calc(26px*var(--name));line-height:31px;white-space:nowrap;margin-right:${page.price ? 84 : 0}px`)}<p class="soft" style="margin-top:4px">${page.lasts ? `Lasts ${esc(page.lasts)}` : "&nbsp;"}</p><div class="rule" style="margin:23px 0 8px"></div>${kept}${list(tips, "tp")}</div><div class="foot" style="left:26px;right:20px;bottom:20px">${bookButton(page)}</div>`);
    }
    const ribbon = page.price ? `<div class="rb" style="right:38px;top:0;width:92px;height:136px;padding-top:34px"><small>From</small><b>${esc(page.price)}</b></div>` : "";
    const lasts = page.lasts ? `<div class="lasts"><span class="soft">Lasts</span><b>${esc(page.lasts)}</b></div>` : "";
    return wrap(set, `${ribbon}<div class="body" style="left:46px;right:38px;top:40px" data-limit="${H - (page.href ? 102 : 38)}">${name(`font-size:calc(40px*var(--name));line-height:1.1;min-height:88px;margin-right:${page.price ? 141 : 0}px`)}${page.description ? `<p class="soft" style="margin-top:calc(22px*var(--space))">${esc(page.description)}</p>` : ""}${lasts}${kept}${list(tips)}</div><div class="foot" style="left:46px;right:38px;bottom:38px">${bookButton(page)}</div>`);
}

const wrap = (set: Setting, html: string) =>
    `<div class="set" style="--font:${set.font};--space:${set.space};--name:${set.name}">${html}</div>`;

const TIGHTER = [[1, 1], [1, 0.6], [0.94, 0.5], [0.88, 0.35]];

/** Tries roomier settings first and keeps the first one where every word fits the page. */
export function fitPage(probe: HTMLElement, { single }: PageSize, draw: (set: Setting) => string) {
    // A phone page is small. Fewer tips there leave room to show the whole photo at a good size.
    const mostTips = single ? 2 : 5, photos = single ? [252, 272, 292] : [312];
    const set: Setting = { font: 1, space: 1, name: 1, tips: mostTips, photo: photos[0] };
    const fits = () => {
        probe.innerHTML = draw(set);
        const name = probe.querySelector<HTMLElement>("[data-name]");
        while (name && name.scrollWidth > name.clientWidth + 1 && set.name > 0.5) {
            set.name = Math.round((set.name - 0.06) * 100) / 100;
            name.parentElement!.parentElement!.style.setProperty("--name", String(set.name));
        }
        const body = probe.querySelector<HTMLElement>("[data-limit]");
        return !body || body.offsetTop + body.offsetHeight <= Number(body.dataset.limit);
    };
    for (set.tips = mostTips; set.tips > 0; set.tips--) {
        for (const [font, space] of TIGHTER) {
            Object.assign(set, { font, space });
            // On a phone the photo can give up some height before the words get smaller.
            for (set.photo of photos) if (fits()) return draw(set);
        }
    }
    return draw(set);
}
