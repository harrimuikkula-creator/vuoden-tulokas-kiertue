/** Editor drafts are marked with a leading "LUONNOS" and stay off the public page. */
export function isDraftText(value: string): boolean {
  return /^luonnos\b/i.test(value.trim());
}

export function publicText(value: string): string {
  return isDraftText(value) ? "" : value;
}
