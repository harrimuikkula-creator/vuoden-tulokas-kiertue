/**
 * Gig rows come from the Shows sheet with separate `city` and `venue` columns
 * (fallback: `src/data/shows.ts`). Editors sometimes type both into one cell,
 * usually "Paikka, Kaupunki". Split that only when the other column is empty.
 */

const COMBINED_PLACE = /\s*(?:,|\u2013|\u2014|\s-\s)\s*/;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function resolveShowPlace(
  venueRaw: string,
  cityRaw: string,
): { venue: string; city: string } {
  let venue = venueRaw.trim();
  const city = cityRaw.trim();

  if (city && venue) {
    const trailingCity = new RegExp(
      `\\s*(?:,|\u2013|\u2014|-)\\s*${escapeRegExp(city)}\\s*$`,
      "i",
    );
    if (trailingCity.test(venue)) {
      const stripped = venue.replace(trailingCity, "").trim();
      if (stripped) venue = stripped;
    }
    return { venue, city };
  }

  const source = venue || city;
  const parts = source
    .split(COMBINED_PLACE)
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length < 2) {
    return city ? { venue: "", city: source } : { venue: source, city: "" };
  }

  // City column alone: "Joensuu, Comedy Mayhem"
  if (!venue) {
    return { city: parts[0], venue: parts.slice(1).join(", ") };
  }

  // Venue column alone: "Comedy Mayhem, Joensuu"
  return {
    venue: parts.slice(0, -1).join(", "),
    city: parts[parts.length - 1],
  };
}
