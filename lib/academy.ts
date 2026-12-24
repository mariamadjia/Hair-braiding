// The ids must match the class keys the backend accepts in ClassWaitlistController.
export const ACADEMY_CLASSES = [
  {
    id: "knotless",
    name: "Beginner Knotless",
    time: "2 days",
    price: "$450",
    photo: "/academy/knotless.jpg",
    position: "50% 18%",
    alt: "Knotless braids held back to show neat square parts",
    about: "Clean parts, the knotless start and steady tension, with two days to practice.",
  },
  {
    id: "boho",
    name: "Boho & Goddess",
    time: "1 day",
    price: "$300",
    photo: "/academy/boho.jpg",
    position: "50% 20%",
    alt: "Long brown boho braids with loose curls",
    about: "Add soft, loose curls to your braids and keep them full and neat.",
  },
  {
    id: "business",
    name: "Business of Braiding",
    time: "1 day",
    price: "$199",
    photo: "/academy/business.jpg",
    position: "50% 12%",
    alt: "Drawing of a woman with a high braided bun and gold hoops",
    about: "Set your prices, take bookings and keep clients coming back.",
  },
  {
    id: "private",
    name: "Private 1-on-1",
    time: "Your style",
    price: "$400",
    photo: "/academy/private.jpg",
    position: "50% 48%",
    alt: "Smiling woman with curved stitch braids",
    about: "Choose the style you want to learn and have your teacher to yourself.",
  },
] as const;

export type AcademyClassId = (typeof ACADEMY_CLASSES)[number]["id"];

export const ACADEMY_BENEFITS = [
  { title: "4–6 students", copy: "A small group, so your teacher sees your work up close." },
  { title: "Your kit is included", copy: "What you need for class is ready when you walk in." },
  { title: "A certificate", copy: "Finish your class and take home a Certificate of Completion." },
];
