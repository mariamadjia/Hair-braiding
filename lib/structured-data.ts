export const salonId = "https://ahbraiding.com/#salon";

export const salonStructuredData = {
  "@context": "https://schema.org",
  "@type": "HairSalon",
  "@id": salonId,
  name: "AH Braiding",
  url: "https://ahbraiding.com/",
  image: "https://ahbraiding.com/social/ah-braiding-cover.jpg",
  logo: "https://ahbraiding.com/logo/logo2.PNG",
  telephone: "+1-210-812-8121",
  priceRange: "$$",
  address: {
    "@type": "PostalAddress",
    streetAddress: "1305 SW Loop 410, Unit 203",
    addressLocality: "San Antonio",
    addressRegion: "TX",
    postalCode: "78227",
    addressCountry: "US",
  },
  openingHoursSpecification: [
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      opens: "09:00",
      closes: "19:00",
    },
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: "Sunday",
      opens: "10:00",
      closes: "17:00",
    },
  ],
  sameAs: [
    "https://www.instagram.com/ah_braiding",
    "https://www.tiktok.com/@sanantoniobraidsadjias",
    "https://www.facebook.com/adjias.braiding",
  ],
};
