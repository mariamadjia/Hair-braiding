import { Italiana, Tenor_Sans } from "next/font/google";

// Lettering for the navigation bar and the hero on larger screens.
const italiana = Italiana({ subsets: ["latin"], weight: "400", variable: "--font-italiana" });
// Italiana is too thin to read at small sizes, so the menu and buttons use this instead.
const tenor = Tenor_Sans({ subsets: ["latin"], weight: "400", variable: "--font-tenor" });

export const displayFonts = `${italiana.variable} ${tenor.variable}`;
