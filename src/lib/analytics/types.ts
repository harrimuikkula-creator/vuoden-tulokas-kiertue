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

export type AnalyticsSummary = {
  rangeKey: "7" | "30" | "all";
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
};
