export const pageHead = (title: string, description: string) => ({
  meta: [
    { title: `${title} · Digital Business X` },
    { name: "description", content: description },
    { property: "og:title", content: `${title} · Digital Business X` },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ],
});
