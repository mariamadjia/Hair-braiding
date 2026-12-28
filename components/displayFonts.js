import { DM_Mono, Forum } from "next/font/google";

// Lettering for the navigation bar, homepage and footer on larger screens. Set on the body in app/layout.tsx.
const forum = Forum({ subsets: ["latin"], weight: "400", variable: "--font-forum" });
// Menus, captions, buttons and short paragraphs.
const dmMono = DM_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-dm-mono" });

export const displayFonts = `${forum.variable} ${dmMono.variable}`;
