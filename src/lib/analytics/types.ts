export type DeviceKind = "puhelin" | "tabletti" | "tietokone" | "tuntematon";

export type ClickKind = "ticket" | "social" | "clip" | "comedian" | "button";

export type AnalyticsEvent = {
  id: string;
  ts: string;
  type: "pageview" | "click";
  path: string;
  target: string;
  kind: ClickKind | "";
  comedian: string;
  show: string;
  city: string;
  source: string;
  device: DeviceKind;
  visitor: string;
  visitorCountry?: string;
  visitorCountryCode?: string;
  visitorCity?: string;
};

export type CountRow = {
  name: string;
  count: number;
};

export type TicketRow = {
  name: string;
  city: string;
  count: number;
};

export type DailyPoint = {
  date: string;
  label: string;
  visits: number;
  visitors: number;
};

export type CountryRow = {
  name: string;
  count: number;
  visitors: number;
};

export type CityRow = {
  name: string;
  country: string;
  count: number;
};

export type RecentVisit = {
  ts: string;
  time: string;
  path: string;
  country: string;
  city: string;
  source: string;
  device: string;
};

export type AnalyticsSummary = {
  rangeKey: "7" | "30" | "all";
  place: "kaikki" | "suomi" | "ulkomaat";
  device: "kaikki" | "puhelin" | "tabletti" | "tietokone";
  placeCounts: {
    suomi: number;
    ulkomaat: number;
    tuntematon: number;
  };
  startDay: string | null;
  endDay: string;
  periodLabel: string;
  totals: {
    visits: number;
    visitors: number;
    clicks: number;
  };
  days: DailyPoint[];
  pages: CountRow[];
  clicks: CountRow[];
  comedians: CountRow[];
  tickets: TicketRow[];
  sources: CountRow[];
  countries: CountryRow[];
  cities: CityRow[];
  recent: RecentVisit[];
  devices: CountRow[];
};

export type AnalyticsRequest = {
  pageUrl?: string;
  referrer?: string;
  userAgent?: string;
  headers?: Record<string, string>;
  ip?: string;
  kind?: string;
  label?: string;
  href?: string;
  meta?: Record<string, string>;
  now?: Date;
  geo?: {
    city?: string;
    country?: { code?: string; name?: string } | null;
  } | null;
};
