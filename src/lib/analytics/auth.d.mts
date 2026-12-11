export const SESSION_COOKIE: string;
export const SESSION_MAX_AGE: number;

export function dashboardPassword(): string;
export function passwordMatches(input: string, expected: string): boolean;
export function sessionToken(password: string): string;
export function tokensMatch(left: string, right: string): boolean;
export function sessionCookieOptions(secure: boolean): {
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: string;
  maxAge: number;
};
