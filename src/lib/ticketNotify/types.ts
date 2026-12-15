export type WaitlistLogEntry = {
  email: string;
  subscribedAt: string;
  notifiedAt: string | null;
  ticketUrl: string | null;
};

export type WaitlistRecord = {
  showId: string;
  city: string;
  venue: string;
  date: string;
  emails: string[];
  log: WaitlistLogEntry[];
  notifiedTicketUrl: string | null;
  updatedAt: string;
};
