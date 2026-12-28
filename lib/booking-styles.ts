/** Shared look of the services, styles and sizes pages. Colors: ink #2A2523, text #5F5854, lines #E6E2DF, reddish brown #623D38 on #EFE5DD for prices and Select. */
export const serif = "font-[family-name:var(--font-cormorant)] font-medium";

export const focus = "outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#2C1810] dark:focus-visible:outline-white";

const rowButton = "min-h-11 whitespace-nowrap px-[18px] text-base sm:min-h-12 sm:min-w-[130px] sm:px-6";

export const darkButton = `${focus} inline-flex items-center justify-center bg-[#2C1810] font-semibold text-white transition-colors hover:bg-[#4A2C1D]`;

/** "Book now" on each size. */
export const darkRowButton = `${darkButton} ${rowButton}`;

/** "View photos" on each size. */
export const lineButton = `${focus} ${rowButton} inline-flex items-center justify-center border border-[#CFC9C5] bg-white font-semibold text-[#2A2523] transition-colors hover:border-[#2C1810]`;

/** "Select" on the services and styles pages. */
export const softButton = `${focus} ${rowButton} inline-flex items-center justify-center bg-[#EFE5DD] font-semibold text-[#623D38] transition-colors hover:bg-[#E4D6CA]`;

export const priceText = "font-semibold text-[#623D38]";

export const textLink = `${focus} inline-flex min-h-11 items-center font-semibold text-[#2A2523] underline underline-offset-4 hover:text-[#5F5854]`;
