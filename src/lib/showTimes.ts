import type { Show } from "@/data/shows";

const FIREBASE_PROJECT = "standupapp2025";
const FIREBASE_API_KEY = "AIzaSyDHtXPw2fi0s1Rlga69VlgPWA44Jl3i9TM";

type FsValue = {
  stringValue?: string;
  booleanValue?: boolean;
};

export type PublicGigTime = {
  date: string;
  city: string;
  venue: string;
  festivalName: string;
  ticketUrl: string;
  startTime: string;
  hidePublicDetails: boolean;
};

function text(value: FsValue | undefined): string {
  return value?.stringValue?.trim() || "";
}

function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

export function dateKey(value: string): string {
  const iso = value.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const fi = value.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (!fi) return "";
  return `${fi[3]}-${fi[2].padStart(2, "0")}-${fi[1].padStart(2, "0")}`;
}

function cityKey(value: string): string {
  return fold(value.split(",")[0] || "");
}

function placesMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

const GENERIC_FESTIVAL_WORDS = new Set([
  "vuoden",
  "tulokas",
  "tulokkaat",
  "kiertue",
  "festivaali",
  "festivaalit",
  "stand",
  "comedy",
]);

/** Festival name is specific enough to pick one gig when the ticket link names it. */
function festivalNamedInTicket(festival: string, ticketUrl: string): boolean {
  const url = fold(ticketUrl);
  if (!url || !festival.trim()) return false;
  return festival
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .some((token) => token.length >= 5 && !GENERIC_FESTIVAL_WORDS.has(token) && url.includes(token));
}

function onlyTime(gigs: PublicGigTime[]): string | null {
  const times = new Set(gigs.map((gig) => gig.startTime));
  return times.size === 1 ? gigs[0].startTime : null;
}

/** Clock time for a show that already has a published ticket link. */
export function startTimeForShow(show: Show, gigs: PublicGigTime[]): string | null {
  if (!show.ticketUrl) return null;
  const date = dateKey(show.dateIso || show.date);
  if (!date) return null;

  const sameDay = gigs.filter(
    (gig) => !gig.hidePublicDetails && gig.startTime && dateKey(gig.date) === date,
  );
  if (!sameDay.length) return null;

  const city = cityKey(show.city);
  const venue = fold(show.venue);
  const cityMatches = sameDay.filter((gig) => placesMatch(city, cityKey(gig.city)));
  const venueMatches = cityMatches.filter((gig) => placesMatch(venue, fold(gig.venue)));
  const pool = venueMatches.length ? venueMatches : cityMatches;
  if (!pool.length) return null;

  const ticket = fold(show.ticketUrl);
  const byTicket = pool.filter((gig) => gig.ticketUrl && fold(gig.ticketUrl) === ticket);
  if (byTicket.length) return onlyTime(byTicket);

  const byFestival = pool.filter((gig) => festivalNamedInTicket(gig.festivalName, show.ticketUrl));
  if (byFestival.length) return onlyTime(byFestival);

  return onlyTime(pool);
}

export function applyShowStartTimes(shows: Show[], gigs: PublicGigTime[]): Show[] {
  return shows.map((show) => {
    const startTime = startTimeForShow(show, gigs);
    return startTime ? { ...show, startTime } : { ...show, startTime: null };
  });
}

function parseGig(fields: Record<string, FsValue> | undefined): PublicGigTime | null {
  if (!fields) return null;
  const startTime = text(fields.startTime);
  if (!/^\d{1,2}:\d{2}$/.test(startTime)) return null;
  const [hours, minutes] = startTime.split(":");
  const normalized = `${hours.padStart(2, "0")}:${minutes}`;
  return {
    date: text(fields.date),
    city: text(fields.city),
    venue: text(fields.venue),
    festivalName: text(fields.festivalName),
    ticketUrl: text(fields.ticketUrl),
    startTime: normalized,
    hidePublicDetails: fields.hidePublicDetails?.booleanValue === true,
  };
}

export async function fetchPublicGigTimes(): Promise<PublicGigTime[]> {
  const gigs: PublicGigTime[] = [];
  let pageToken = "";

  for (let page = 0; page < 8; page += 1) {
    const params = new URLSearchParams({
      pageSize: "300",
      key: FIREBASE_API_KEY,
    });
    if (pageToken) params.set("pageToken", pageToken);
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT}/databases/(default)/documents/publicCalendarGigs?${params}`;
    const response = await fetch(url, { next: { revalidate: 60 } });
    if (!response.ok) break;
    const body = (await response.json()) as {
      documents?: Array<{ fields?: Record<string, FsValue> }>;
      nextPageToken?: string;
    };
    for (const doc of body.documents || []) {
      const gig = parseGig(doc.fields);
      if (gig) gigs.push(gig);
    }
    pageToken = body.nextPageToken || "";
    if (!pageToken) break;
  }

  return gigs;
}
