import { DM_Mono, Forum } from "next/font/google";

// Lettering for the navigation bar and the hero on larger screens.
const forum = Forum({ subsets: ["latin"], weight: "400", variable: "--font-forum" });
// The menu, city and buttons, in small capitals.
const dmMono = DM_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-dm-mono" });

export const displayFonts = `${forum.variable} ${dmMono.variable}`;
