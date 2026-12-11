import type { AnalyticsEvent, AnalyticsRequest } from "./types";

export function getVisitorSalt(): Promise<string>;
export function recordAnalyticsEvent(event: AnalyticsEvent): Promise<void>;
export function readAllEvents(): Promise<AnalyticsEvent[]>;
export function storePageview(input?: AnalyticsRequest): Promise<boolean>;
export function storeClick(input?: AnalyticsRequest): Promise<boolean>;
