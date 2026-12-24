// Customers and the catalog don't always use the same word for a style, so each
// group is searchable by any of its spellings.
const ALIASES = [
    ["cornrows", "conrows"],
    ["bohemian", "boho"],
];

function normalize(text: string): string {
    return text
        .toLowerCase()
        .replace(/['’-]/g, "")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}

export function styleSearchText(parts: Array<string | null | undefined>): string {
    const text = normalize(parts.filter(Boolean).join(" "));
    const aliases = ALIASES
        .filter(group => group.some(word => text.includes(word.replace(/s$/, ""))))
        .flat();
    return [text, ...aliases].join(" ");
}

/** True when every word of the query appears somewhere in the style's search text. */
export function matchesStyleSearch(searchText: string, query: string): boolean {
    return normalize(query).split(" ").every(word => searchText.includes(word));
}
