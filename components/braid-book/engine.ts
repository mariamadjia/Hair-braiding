import { type BookPrint, fitPage, lastPage, leftPage, type PageSize, rightPage } from "./pages";

/*
 * A book made of paper. Every page, resting or turning, is one sheet cut into thin upright
 * strips. Each strip shows its own slice of the page, and tilting the strips bends the sheet.
 */

const COVER = "/braid-book/the-braid-book-cover.webp";
const PERSPECTIVE = 2100; // the same number as .stage in braid-book.css
const BOARD = 7; // cover thickness
const LIP = 4; // how far the cover sticks out past the pages
const LOW = 8; // height of the thinnest pile of pages
const FOLD = 3.5; // height of the paper in the middle fold

type Strip = {
    el: HTMLElement;
    front: HTMLElement | null;
    back: HTMLElement | null;
    width: number;
    middle: number;
    seen?: boolean;
    light?: string;
};
type Sheet = { strips: Strip[]; cuts: number[]; key?: string; from: number[]; to: number[] };
type Turn = { from: number; to: number; low: number; high: number; sheets: Sheet[] };
type Drag = { x: number; y: number; id: number; time: number; forward: boolean; amount: number; cover?: boolean; turn?: Turn };

export type BookState = { page: number; single: boolean };
export type Book = {
    go(page: number): void;
    next(step: 1 | -1): void;
    setPrint(print: BookPrint): void;
    setVisible(visible: boolean): void;
    destroy(): void;
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const px = (value: number) => `${value.toFixed(2)}px`;
// Narrow strips near the fold, where the paper bends most.
const makeCuts = (n: number) => Array.from({ length: n + 1 }, (_, i) => Math.pow(i / n, 1.75));
const falloff = (value: number) => { const t = 1 - clamp(value); return t * t * (3 - 2 * t); };
const light = (angle: number) => 0.35 * Math.sin(angle) + 0.94 * Math.cos(angle);
const shade = (amount: number) => clamp((0.94 - amount) * 0.5, 0, 0.6);

export function createBook(stage: HTMLElement, firstPrint: BookPrint, onChange: (state: BookState) => void): Book {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Safari draws see-through layers unreliably on bent pages, so there the paper itself is darkened.
    const safari = /apple/i.test(navigator.vendor);

    let print = firstPrint;
    let single = false, W = 440, H = 572, T = 44, scale = 1;
    let page = 0, busy = false, stale = false, dead = false, visible = true;
    let opened = 0, coverTurn = 0, room = 0;
    let tiltX = 0, tiltY = 0, aimX = 0, aimY = 0;
    let eye = [0, 0, PERSPECTIVE];
    let drag: Drag | null = null, lastDrop = 0, idleFrame = 0, resizeTimer = 0;
    let printed = new Map<string, string>();

    const make = (className: string, parent: HTMLElement, style = "") => {
        const element = document.createElement("div");
        element.className = className;
        element.style.cssText = style;
        parent.appendChild(element);
        return element;
    };
    const fit = make("fit", stage);
    const book = make("book", fit);
    const probe = make("page probe", stage);

    let el = {} as Record<"shadow" | "spine" | "coverFront" | "coverBack" | "cover" | "sheen" | "paste" | "flying" | "pagesR" | "pagesL" | "sideR" | "sideL" | "bottomR" | "bottomL", HTMLElement>;
    let restR: Sheet | null = null, restL: Sheet | null = null;
    let heightR = 0, heightL = 0, coverHeight = 0;
    let shownL: number | null = null, shownR: number | null = null;

    // ---- What is printed on each page

    const size = (): PageSize => ({ single, W, H });
    const text = (side: "L" | "R", p: number) => {
        const key = side + p;
        let html = printed.get(key);
        if (html === undefined) {
            const draw = side === "L" ? leftPage : rightPage;
            html = fitPage(probe, size(), set => draw(print, p, size(), set));
            probe.innerHTML = "";
            printed.set(key, html);
        }
        return html;
    };

    // ---- Paper

    const stripCount = () => (safari ? (single ? 24 : 32) : single ? 16 : 20);
    const pileR = (p: number) => LOW + T * (1 - (Math.max(1, p) - 1) / (lastPage(print) - 1));
    const pileL = (p: number) => LOW + (T * (Math.max(1, p) - 1)) / (lastPage(print) - 1);

    /** The tilt of each strip when a page lies on a pile of the given height, curving into the fold. */
    function restingAngles(height: number, n: number) {
        const dip = W * 0.021, reach = W * 0.05 + height * 0.3, rise = height - FOLD + dip, cuts = makeCuts(n);
        let x = 0;
        return cuts.slice(1).map((cut, i) => {
            const width = (cut - cuts[i]) * W, mid = x + width * 0.45;
            const angle = Math.atan((rise / reach) * Math.exp(-mid / reach) - ((dip * 1.6) / W) * Math.pow(mid / W, 0.6));
            x += Math.cos(angle) * width;
            return angle;
        });
    }

    function outline(angles: number[]) {
        const cuts = makeCuts(angles.length), points = [[0, FOLD]];
        let x = 0, z = FOLD;
        angles.forEach((angle, i) => {
            const width = (cuts[i + 1] - cuts[i]) * W;
            x += Math.cos(angle) * width;
            z += Math.sin(angle) * width;
            points.push([x, z]);
        });
        return points;
    }

    function makeSheet(front: string | null, back: string | null, n: number, parent: HTMLElement): Sheet {
        const group = make("d3 abs", parent), cuts = makeCuts(n), strips: Strip[] = [];
        const shades = safari ? "" : "<i></i><i></i>";
        for (let i = 0; i < n; i++) {
            const x = cuts[i] * W, width = (cuts[i + 1] - cuts[i]) * W, wide = width + (i < n - 1 ? 1.4 : 0);
            const strip = make("sl d3", group, `width:${wide}px;height:${H}px;top:${-H / 2}px`);
            const face = (html: string | null, className: string, side: string, left: number) => {
                if (html === null) return null;
                const element = make(className, strip);
                element.innerHTML = `<div class="page ${side}" style="width:${W}px;height:${H}px;left:${left}px">${html}</div>${shades}`;
                return element;
            };
            const frontFace = face(front, "fc", "pR", -x), backFace = face(back, "fc b", "pL", -(W - x - wide));
            // Every strip holds a copy of the page. Keyboards and screen readers get only one.
            if (i !== n >> 1) {
                strip.setAttribute("aria-hidden", "true");
                strip.querySelectorAll<HTMLElement>("a,button").forEach(control => { control.tabIndex = -1; });
            }
            strips.push({ el: strip, front: frontFace, back: backFace, width, middle: (cuts[i] + cuts[i + 1]) / 2 });
        }
        return { strips, cuts, from: [], to: [] };
    }

    const facesEye = (angle: number, x: number, z: number) => -Math.sin(angle) * (eye[0] - x) + Math.cos(angle) * (eye[2] - z) > 0;
    const show = (element: HTMLElement | null, on: boolean) => { if (element) element.style.visibility = on ? "visible" : "hidden"; };

    /** Places every strip from its angle. `dark` adds the shadow of a page passing above. */
    function lay(sheet: Sheet, angles: number[], lift: number, dark?: (u: number) => number) {
        const n = sheet.strips.length;
        let x = 0, z = FOLD + lift;
        sheet.strips.forEach((strip, i) => {
            const angle = angles[i];
            const before = i ? (angles[i - 1] + angle) / 2 : angle, after = i < n - 1 ? (angles[i + 1] + angle) / 2 : angle;
            strip.el.style.transform = `translate3d(${px(x)},0,${px(z)}) rotateY(${((-angle * 180) / Math.PI).toFixed(3)}deg)`;
            const front = strip.front && strip.back ? facesEye(angle, x, z) : !!strip.front;
            if (strip.seen !== front) {
                strip.seen = front;
                show(strip.front, front);
                show(strip.back, !front);
            }
            const sign = front ? 1 : -1;
            const start = clamp(shade(sign * light(before)) + (dark ? dark(sheet.cuts[i]) : 0), 0, 0.75);
            const finish = clamp(shade(sign * light(after)) + (dark ? dark(sheet.cuts[i + 1]) : 0), 0, 0.75);
            const face = (front ? strip.front : strip.back)!;
            if (safari) {
                const filter = `brightness(${(1 - (0.8 * (start + finish)) / 2).toFixed(3)})`;
                if (strip.light !== front + filter) { strip.light = front + filter; face.style.filter = filter; }
            } else {
                (face.children[front ? 1 : 2] as HTMLElement).style.opacity = Math.max(0.002, start).toFixed(3);
                (face.children[front ? 2 : 1] as HTMLElement).style.opacity = Math.max(0.002, finish).toFixed(3);
            }
            x += Math.cos(angle) * strip.width;
            z += Math.sin(angle) * strip.width;
        });
    }

    /** Bends a turning sheet between its resting shape on the right pile and on the left pile. */
    function bend(sheet: Sheet, progress: number, right: number, left: number, lift: number) {
        const n = sheet.strips.length, key = `${right}|${left}`;
        if (sheet.key !== key) {
            sheet.key = key;
            sheet.from = restingAngles(right, n);
            sheet.to = restingAngles(left, n);
        }
        const bow = 0.96 * Math.sin(2 * Math.PI * progress);
        lay(sheet, sheet.from.map((start, i) => {
            const finish = Math.PI - sheet.to[i];
            // Never past its resting shape, or it would sink into the pages below.
            return clamp(lerp(start, finish, progress) + bow * (sheet.strips[i].middle - 0.5), start, finish);
        }), lift);
    }

    // ---- The two open pages

    /** Old strips stay two frames, until the new ones are painted. Otherwise the page blinks. */
    const afterPaint = (run: () => void) => requestAnimationFrame(() => requestAnimationFrame(run));
    const swap = (parent: HTMLElement) => {
        const old = [...parent.children];
        afterPaint(() => old.forEach(element => element.remove()));
    };

    function showPages(left: number, right: number) {
        const r = Math.max(1, right);
        if (shownL !== left) {
            swap(el.pagesL);
            restL = left > 1 ? makeSheet(null, text("L", left), stripCount(), el.pagesL) : null;
            shownL = left;
        }
        if (shownR !== r) {
            swap(el.pagesR);
            restR = makeSheet(text("R", r), null, stripCount(), el.pagesR);
            shownR = r;
        }
        show(el.sideL, left > 1);
        show(el.bottomL, left > 1);
    }

    function stackPages(left: number, right: number) {
        heightR = pileR(right);
        heightL = pileL(left);
        const n = stripCount(), anglesR = restingAngles(heightR, n), anglesL = restingAngles(heightL, n);
        coverHeight = Math.max(...outline(anglesR).map(point => point[1])) + 2.5;
        lay(restR!, anglesR, 0);
        if (restL) lay(restL, anglesL.map(angle => Math.PI - angle), 0);
        for (const [isRight, angles] of [[true, anglesR], [false, anglesL]] as const) {
            const points = outline(angles), [endX, endZ] = points[points.length - 1], top = Math.max(...points.map(point => point[1]));
            const side = (isRight ? el.sideR : el.sideL).style, bottom = (isRight ? el.bottomR : el.bottomL).style;
            const at = (x: number) => (isRight ? x : endX - x);
            side.width = px(endZ);
            side.left = px(isRight ? endX : -endX);
            side.transform = isRight ? `translateZ(${px(endZ)}) rotateY(90deg)` : "rotateY(-90deg)";
            bottom.width = px(endX);
            bottom.height = px(top);
            bottom.left = px(isRight ? 0 : -endX);
            bottom.transform = `translateZ(${px(top - 0.3)}) rotateX(-90deg)`;
            bottom.clipPath = `polygon(${points.map(([x, z]) => `${px(at(x))} ${px(top - z)}`).join(",")},${px(at(endX))} ${px(top)},${px(at(0))} ${px(top)})`;
        }
    }

    function settle() {
        showPages(page, page);
        stackPages(page, page);
    }

    /** The shadow a turning page drops on the pages below, which also make room for it. */
    function castShadow(progress: number, right = progress, left = progress) {
        el.pagesR.style.transform = `translateZ(${px(-room * (1 - right))})`;
        el.pagesL.style.transform = `translateZ(${px(-room * left)})`;
        const n = stripCount(), height = Math.sin(Math.PI * progress), lean = Math.cos(Math.PI * progress);
        const moving = progress > 0 && progress < 1;
        const shadow = (strength: number, reach: number) =>
            moving ? (u: number) => height * strength * falloff((u - Math.max(0, reach) * 0.7) / 0.55) : undefined;
        lay(restR!, restingAngles(heightR, n), 0, shadow(0.34, lean));
        if (restL) lay(restL, restingAngles(heightL, n).map(angle => Math.PI - angle), 0, shadow(0.32, -lean));
    }

    // ---- The whole book

    function build() {
        stale = false;
        const width = stage.clientWidth, height = stage.clientHeight;
        single = width < 760;
        if (single) {
            W = Math.min(340, width - 44);
            H = clamp(height - 44, 520, 620);
            T = 30;
        } else {
            W = 440;
            H = 572;
            T = 44;
        }
        scale = Math.min(single ? 1 : 1.12, (height - (single ? 44 : 118)) / H, single ? 1 : (width - 40) / (2 * W + 60));
        fit.style.transform = `scale(${scale})`;
        probe.style.width = `${W}px`;
        probe.style.height = `${H}px`;
        printed = new Map();
        book.innerHTML = "";
        shownL = shownR = null;
        restL = restR = null;
        page = Math.min(page, lastPage(print));

        const tall = H + 2 * LIP, wide = W + LIP, top = -tall / 2;
        const parts = {} as typeof el;
        parts.shadow = make("shadow abs", book);
        make("board abs", book, `width:${wide}px;height:${tall}px;top:${top}px;border-radius:0 5px 5px 0`);
        make("board abs", book, `width:${BOARD}px;height:${tall}px;top:${top}px;left:${wide}px;transform-origin:0 0;transform:rotateY(90deg);filter:brightness(.86)`);
        make("board abs", book, `width:${wide}px;height:${BOARD}px;top:${-top}px;transform-origin:0 0;transform:rotateX(-90deg);filter:brightness(.8)`);
        parts.spine = make("cloth abs", book, `height:${tall}px;top:${top}px;transform-origin:0 0`);
        for (const side of ["R", "L"] as const) {
            parts[`side${side}`] = make("edgeV abs", book, `height:${H}px;top:${-H / 2}px`);
            parts[`bottom${side}`] = make("edgeH abs", book, `width:${W}px;top:${H / 2}px`);
            parts[`pages${side}`] = make("d3 abs", book);
        }
        const cover = (parts.cover = make("d3 abs", book));
        const front = (parts.coverFront = make("fc", cover, `inset:auto;left:0;top:${top}px;width:${wide}px;height:${tall}px;transform:translateZ(${BOARD}px);border-radius:0 5px 5px 0;background:#f7f6f3`));
        front.innerHTML = `<div class="art" style="background:url(${COVER}) center/${single ? "122% auto" : "cover"} no-repeat"></div><div class="back"></div><div class="groove"></div><i></i>`;
        parts.sheen = front.lastElementChild as HTMLElement;
        parts.coverBack = make("fc", cover, `inset:auto;left:0;top:${top}px;width:${wide}px;height:${tall}px;transform:rotateY(180deg);border-radius:5px 0 0 5px;background:#efe6d7`);
        make("board abs", cover, `width:${BOARD}px;height:${tall}px;top:${top}px;left:${wide}px;transform-origin:0 0;transform:translateZ(${BOARD}px) rotateY(90deg);filter:brightness(.9)`);
        make("board abs", cover, `width:${wide}px;height:${BOARD}px;top:${-top}px;transform-origin:0 0;transform:translateZ(${BOARD}px) rotateX(-90deg);filter:brightness(.82)`);
        parts.paste = make("fc page pL", cover, `inset:auto;left:0;top:${-H / 2}px;width:${W}px;height:${H}px;transform:translateZ(-.6px) rotateY(180deg)`);
        make("cloth abs", book, `width:9px;height:46px;left:-5px;top:${H / 2 - 4}px;clip-path:polygon(0 0,100% 0,100% 100%,50% 82%,0 100%)`);
        parts.flying = make("d3 abs", book);
        el = parts;
        el.paste.innerHTML = text("L", 1);
        coverTurn = opened = page ? 1 : 0;
        settle();
        frame();
        tell();
    }

    function tell() {
        // The contents page is inside the cover, so it can only be used while it is open there.
        el.paste.inert = page !== 1;
        el.pagesR.inert = page === 0;
        onChange({ page, single });
    }

    function frame() {
        const x = single ? -W / 2 : lerp(-W / 2, 0, opened), z = -lerp(T / 2, 0, opened);
        const turnY = lerp(-31, single ? -7 : 0, opened) + tiltY, turnX = lerp(13, single ? 15 : 28, opened) + tiltX;
        const a = (turnX * Math.PI) / 180, b = (turnY * Math.PI) / 180, distance = PERSPECTIVE / scale;
        eye = [-Math.sin(b) * Math.cos(a) * distance - x, 0, Math.cos(b) * Math.cos(a) * distance - z];
        book.style.transform = `rotateX(${turnX.toFixed(2)}deg) rotateY(${turnY.toFixed(2)}deg) translate3d(${px(x)},${single ? 0 : lerp(0, -6, opened)}px,${px(z)})`;
        el.pagesR.style.display = coverTurn > 0 ? "" : "none";
        const outside = facesEye(coverTurn * Math.PI, 0, heightR);
        show(el.coverFront, outside);
        show(el.coverBack, !outside);
        show(el.paste, !outside);
        el.cover.style.transform = `translateZ(${px(lerp(coverHeight, FOLD - 1.4, coverTurn))}) rotateY(${(-coverTurn * 180).toFixed(2)}deg)`;
        el.spine.style.width = px(lerp(coverHeight + BOARD, 1, coverTurn));
        el.spine.style.transform = "rotateY(-90deg)";
        const left = lerp(0, -W - LIP, single ? 0 : coverTurn);
        el.shadow.style.cssText = `left:${px(left - 6)};top:${-H / 2 + 16}px;width:${px(W - left + 22)};height:${H + 14}px;transform:translateZ(${-BOARD - 3}px);opacity:${lerp(0.75, 0.62, opened)}`;
        el.sheen.style.background = `linear-gradient(${105 + tiltY * 3}deg,transparent ${20 - tiltY * 4}%,rgba(255,255,255,.5) ${38 - tiltY * 4}%,transparent ${56 - tiltY * 4}%)`;
        if (coverTurn > 0 && coverTurn < 1) castShadow(coverTurn);
    }

    // ---- Moving

    const animate = (ms: number, step: (t: number) => void) => new Promise<void>(resolve => {
        if (calm) { step(1); return resolve(); }
        const start = performance.now();
        const tick = (now: number) => {
            if (dead) return;
            const t = clamp((now - start) / ms);
            step(t);
            if (t < 1) requestAnimationFrame(tick);
            else resolve();
        };
        requestAnimationFrame(tick);
    });

    function finish() {
        busy = false;
        if (stale) build();
    }

    async function moveCover(open: boolean, from = coverTurn) {
        busy = true;
        const to = open ? 1 : 0;
        if (open) showPages(1, 1);
        await animate(1250 * Math.max(0.35, Math.abs(to - from)), t => {
            coverTurn = opened = lerp(from, to, ease(t));
            frame();
        });
        page = to;
        castShadow(0);
        tell();
        finish();
    }

    function startTurn(from: number, to: number, count = 1): Turn {
        const low = Math.min(from, to), high = Math.max(from, to), n = count > 1 ? (safari ? 14 : 11) : stripCount();
        const last = lastPage(print) - 1;
        showPages(low, high);
        stackPages(low, high);
        room = 0.5 * count + 0.5;
        const sheets = Array.from({ length: count }, (_, i) => makeSheet(
            text("R", i === 0 ? low : Math.min(last, low + i)),
            text("L", i === count - 1 ? high : clamp(low + i + 1, 2, last)),
            n, el.flying,
        ));
        return { from, to, low, high, sheets };
    }

    function drawTurn(turn: Turn, progress: number, i = 0) {
        const count = turn.sheets.length, step = (turn.high - turn.low) / count;
        bend(turn.sheets[i], progress, pileR(turn.low + i * step), pileL(turn.low + (i + 1) * step), -0.5 * lerp(i, count - 1 - i, progress));
    }

    function endTurn(turn: Turn, done: boolean) {
        page = done ? turn.to : turn.from;
        settle();
        room = 0;
        castShadow(0);
        tell();
        // Keep the landed sheet a moment, until the page under it is painted.
        const old = [...el.flying.children];
        return new Promise<void>(resolve => afterPaint(() => {
            old.forEach(element => element.remove());
            if (!dead) finish();
            resolve();
        }));
    }

    async function go(to: number): Promise<void> {
        if (dead || busy || to === page || to < 0 || to > lastPage(print)) return;
        if (page === 0) {
            await moveCover(true);
            return to > 1 ? go(to) : undefined;
        }
        if (to === 0) {
            if (page > 1) await go(1);
            return moveCover(false);
        }
        busy = true;
        const forward = to > page, count = Math.min(4, Math.abs(to - page)), turn = startTurn(page, to, count);
        const lag = 0.16, span = 1 + (count - 1) * lag, order = (i: number) => (forward ? i : count - 1 - i);
        turn.sheets.forEach((_, i) => drawTurn(turn, forward ? 0 : 1, i));
        castShadow(forward ? 0 : 1);
        await new Promise<void>(resolve => afterPaint(resolve));
        if (dead) return;
        await animate(count > 1 ? 1500 : 1050, t => {
            const progress = turn.sheets.map((_, i) => {
                const eased = ease(clamp(t * span - order(i) * lag));
                return forward ? eased : 1 - eased;
            });
            progress.forEach((value, i) => drawTurn(turn, value, i));
            castShadow(progress[forward ? 0 : count - 1], progress[count - 1], progress[0]);
        });
        return endTurn(turn, true);
    }

    // ---- Finger and mouse

    let pressed: { x: number; y: number; id: number; time: number } | null = null;
    let lift = { x: 0, y: 0, time: -Infinity };

    const covers = (element: Element, x: number, y: number) => {
        const box = element.getBoundingClientRect();
        return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
    };

    /**
     * The button drawn at a point. Safari looks for taps on the tilted pages in the wrong place, often far below
     * the button, so event.target can't be trusted here. Where it says a button is drawn is right.
     */
    function controlAt(x: number, y: number): HTMLElement | null {
        if (page === 0) return null;
        const sides = page === 1 ? [el.pagesR, el.paste] : [el.pagesR, el.pagesL];
        for (const side of sides) {
            for (const control of side.querySelectorAll<HTMLElement>(".cta,.pick")) {
                // Each strip shows only its own slice of the button.
                if (covers(control, x, y) && covers(control.closest(".fc")!, x, y)) return control;
            }
        }
        return null;
    }

    function onDown(event: PointerEvent) {
        if (busy || event.button) return;
        pressed = { x: event.clientX, y: event.clientY, id: event.pointerId, time: performance.now() };
    }

    function onMove(event: PointerEvent) {
        if (event.pointerType === "mouse" && !pressed && !drag && !calm && visible) {
            const area = stage.getBoundingClientRect();
            aimX = -clamp((event.clientY - area.top) / area.height - 0.5, -0.5, 0.5) * 7;
            aimY = clamp((event.clientX - area.left) / area.width - 0.5, -0.5, 0.5) * 9;
        }
        if (pressed && event.pointerId === pressed.id) {
            const dx = event.clientX - pressed.x, dy = event.clientY - pressed.y;
            if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
            const forward = dx < 0, start = pressed;
            pressed = null;
            if (busy || (forward ? page === lastPage(print) : page === 0)) return;
            busy = true;
            const cover = page === (forward ? 0 : 1);
            drag = { ...start, forward, cover, amount: 0 };
            if (cover) showPages(1, 1);
            else drag.turn = startTurn(page, page + (forward ? 1 : -1));
        }
        if (!drag || event.pointerId !== drag.id) return;
        const dx = event.clientX - drag.x;
        drag.amount = clamp((drag.forward ? -dx : dx) / (W * (single ? 1.05 : 1.7) * scale));
        const progress = drag.forward ? drag.amount : 1 - drag.amount;
        if (drag.turn) {
            drawTurn(drag.turn, progress);
            castShadow(progress);
        } else {
            coverTurn = opened = progress;
            frame();
        }
    }

    async function onUp(event: PointerEvent) {
        lift = { x: event.clientX, y: event.clientY, time: performance.now() };
        if (pressed?.id === event.pointerId) pressed = null;
        if (!drag || event.pointerId !== drag.id) return;
        const { forward, amount, time, turn } = drag;
        drag = null;
        lastDrop = performance.now();
        const done = amount > 0.36 || (performance.now() - time < 350 && amount > 0.06);
        if (!turn) return moveCover(forward ? done : !done);
        await animate(620 * Math.max(0.3, done ? 1 - amount : amount), t => {
            const value = lerp(amount, done ? 1 : 0, 1 - Math.pow(1 - t, 3)), progress = forward ? value : 1 - value;
            drawTurn(turn, progress);
            castShadow(progress);
        });
        return endTurn(turn, done);
    }

    function onClick(event: MouseEvent) {
        // Letting go after a drag is not a tap.
        if (performance.now() - lastDrop < 250 && lastDrop) {
            event.preventDefault();
            event.stopPropagation();
            return;
        }
        const target = event.target as HTMLElement;
        let control = target.closest<HTMLElement>(".cta,.pick");
        // Keyboards and screen readers click without a pointer, and always reach the right button.
        const point = event.detail === 0 ? null : performance.now() - lift.time < 1000 ? lift : { x: event.clientX, y: event.clientY };
        if (point) {
            const drawn = controlAt(point.x, point.y), link = drawn?.getAttribute("href");
            if (control && control.getAttribute("href") !== link) event.preventDefault();
            if (link && control?.getAttribute("href") !== link) {
                event.preventDefault();
                event.stopPropagation();
                return drawn!.click();
            }
            control = drawn;
        }
        if (control?.dataset.go) return void go(Number(control.dataset.go));
        if (control) return;
        if (page === 0) return void ((point ? covers(el.coverFront, point.x, point.y) : target.closest(".book")) && go(1));
        const area = stage.getBoundingClientRect(), x = (event.clientX - area.left) / area.width;
        if (x > (single ? 0.7 : 0.5)) void go(page + 1);
        else if (x < (single ? 0.3 : 0.5)) void go(page - 1);
    }

    /** A button is cut in strips too, so its color must change on all of them together. */
    function mark(className: string, control: HTMLElement | null | undefined) {
        stage.querySelectorAll(`.${className}`).forEach(element => element.classList.remove(className));
        if (!control) return;
        const sheet = control.closest(".sl")?.parentElement ?? control.parentElement!;
        sheet.querySelectorAll(control.dataset.go ? `[data-go="${control.dataset.go}"]` : ".cta").forEach(copy => copy.classList.add(className));
    }
    const onOver = (event: PointerEvent) => mark("hv", event.pointerType === "mouse" ? controlAt(event.clientX, event.clientY) : null);
    const onLeave = () => { mark("hv", null); aimX = aimY = 0; };
    const onFocus = (event: Event) => mark("fv", (event.target as HTMLElement).matches(":focus-visible") ? (event.target as HTMLElement).closest<HTMLElement>(".cta,.pick") : null);
    const onBlur = () => mark("fv", null);

    /** The closed book sways a little, and the open one follows the mouse. */
    function idle(now: number) {
        idleFrame = 0;
        if (dead || !visible || calm) return;
        const sway = page === 0 && !busy ? Math.sin(now / 1500) * 2.6 : 0;
        const dx = aimX - tiltX, dy = aimY + sway - tiltY;
        if (Math.abs(dx) + Math.abs(dy) > 0.01) {
            tiltX += dx * 0.07;
            tiltY += dy * 0.07;
            frame();
        }
        idleFrame = requestAnimationFrame(idle);
    }

    const resize = new ResizeObserver(() => {
        clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(() => {
            if (dead || (stage.clientWidth === builtWidth && stage.clientHeight === builtHeight) || !stage.clientWidth) return;
            builtWidth = stage.clientWidth;
            builtHeight = stage.clientHeight;
            if (busy) stale = true;
            else build();
        }, 150);
    });
    let builtWidth = stage.clientWidth, builtHeight = stage.clientHeight;

    build();
    resize.observe(stage);
    stage.addEventListener("pointerdown", onDown);
    stage.addEventListener("pointerover", onOver);
    stage.addEventListener("pointerleave", onLeave);
    stage.addEventListener("focusin", onFocus);
    stage.addEventListener("focusout", onBlur);
    stage.addEventListener("click", onClick, true);
    addEventListener("pointermove", onMove);
    addEventListener("pointerup", onUp);
    addEventListener("pointercancel", onUp);
    idleFrame = requestAnimationFrame(idle);

    return {
        go: to => void go(to),
        next: step => void go(page + step),
        setPrint(next) {
            const reshaped = next.pages.length !== print.pages.length;
            print = next;
            if (busy) { stale = true; return; }
            if (reshaped) return build();
            printed = new Map();
            shownL = shownR = null;
            el.paste.innerHTML = text("L", 1);
            settle();
        },
        setVisible(next) {
            visible = next;
            if (visible && !idleFrame) idleFrame = requestAnimationFrame(idle);
        },
        destroy() {
            dead = true;
            cancelAnimationFrame(idleFrame);
            clearTimeout(resizeTimer);
            resize.disconnect();
            stage.removeEventListener("pointerdown", onDown);
            stage.removeEventListener("pointerover", onOver);
            stage.removeEventListener("pointerleave", onLeave);
            stage.removeEventListener("focusin", onFocus);
            stage.removeEventListener("focusout", onBlur);
            stage.removeEventListener("click", onClick, true);
            removeEventListener("pointermove", onMove);
            removeEventListener("pointerup", onUp);
            removeEventListener("pointercancel", onUp);
            fit.remove();
            probe.remove();
        },
    };
}
