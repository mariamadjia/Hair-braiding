/** Shared look of the services, styles and sizes pages. Colors: ink #2A2523, text #5F5854, lines #E6E2DF. */
export const serif = "font-[family-name:var(--font-cormorant)] font-medium";

export const focus = "outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#2C1810] dark:focus-visible:outline-white";

/** The one strong button, for the final step. */
export const darkButton = `${focus} inline-flex items-center justify-center bg-[#2C1810] font-semibold text-white transition-colors hover:bg-[#4A2C1D]`;

/** The button repeated on every row, so it stays quiet. */
export const softButton = `${focus} inline-flex min-h-11 items-center justify-center whitespace-nowrap bg-[#EFE8E1] px-[18px] text-base font-semibold text-[#2A2523] transition-colors hover:bg-[#E2D8CE] sm:min-h-12 sm:min-w-[130px] sm:px-6`;

export const textLink = `${focus} inline-flex min-h-11 items-center font-semibold text-[#2A2523] underline underline-offset-4 hover:text-[#5F5854]`;
