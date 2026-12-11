import type { AnalyticsEvent, AnalyticsSummary } from "./types";

export function isDiscordMuted(): boolean;
export function discordNotificationsEnabled(): boolean;
export function helsinkiDay(value: Date | string | number): string;
export function addDays(day: string, delta: number): string;
export function normalizeRangeKey(value?: string | null): "7" | "30" | "all";
export function formatFinnishDate(day: string): string;
export function formatFinnishTime(iso: string): string;
export function newEventId(): string;
export function visitorHash(
  salt: string,
  parts?: { ip?: string; userAgent?: string; language?: string },
): string;
export function deviceKind(
  userAgent?: string,
  headers?: Record<string, string>,
): AnalyticsEvent["device"];
export function pagePath(pageUrl?: string): string;
export function isIgnoredPath(path?: string): boolean;
export function trafficSource(referrer?: string, pageUrl?: string): string;
export function isAnalyticsEvent(value: unknown): value is AnalyticsEvent;
export function buildPageviewEvent(input?: Record<string, unknown>): AnalyticsEvent | null;
export function buildClickEvent(input?: Record<string, unknown>): AnalyticsEvent | null;
export function filterEvents(
  events: AnalyticsEvent[],
  rangeKey?: string | null,
  now?: Date,
): AnalyticsEvent[];
export function aggregateEvents(
  events: AnalyticsEvent[],
  rangeKey?: string | null,
  now?: Date,
): AnalyticsSummary;
export function typeLabel(event?: Partial<AnalyticsEvent> | null): string;
export function eventsToCsv(events: AnalyticsEvent[]): string;
export function csvFilename(rangeKey?: string | null): string;
export function dedupeEvents(events: AnalyticsEvent[]): AnalyticsEvent[];
