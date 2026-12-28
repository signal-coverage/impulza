/** The modes `pg` 8 treats as `verify-full`, and warns about. */
const ALIASES = /([?&]sslmode=)(prefer|require|verify-ca)(?=&|$)/;

/**
 * Spells out the certificate check `pg` already performs, so a future major
 * version cannot weaken it. A URL that asks for libpq semantics is left alone.
 */
export function pinSslMode(url: string): string {
  if (/[?&]uselibpqcompat=true(&|$)/.test(url)) return url;
  return url.replace(ALIASES, "$1verify-full");
}
