export const SHARE_PASSWORD_LENGTH = 6;

const SHARE_PASSWORD_PATTERN = /^[A-Za-z0-9]{6}$/;

/** Share passwords are exactly six ASCII letters or digits. */
export function isValidSharePassword(password: string) {
  return SHARE_PASSWORD_PATTERN.test(password);
}

/** Builds the link that carries the password for the share page's auto-unlock. */
export function sharePasswordUrl(shareUrl: string, password: string) {
  const url = new URL(shareUrl);
  url.searchParams.set("q", password);
  return url.toString();
}
