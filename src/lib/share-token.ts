export const SHARE_TOKEN_MIN_LENGTH = 3;
export const SHARE_TOKEN_MAX_LENGTH = 64;
const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]+$/;

export function isValidCustomShareToken(token: string) {
  return (
    token.length >= SHARE_TOKEN_MIN_LENGTH &&
    token.length <= SHARE_TOKEN_MAX_LENGTH &&
    SHARE_TOKEN_PATTERN.test(token)
  );
}

export function isValidShareToken(token: string) {
  return (
    token.length >= SHARE_TOKEN_MIN_LENGTH &&
    token.length <= 128 &&
    SHARE_TOKEN_PATTERN.test(token)
  );
}
