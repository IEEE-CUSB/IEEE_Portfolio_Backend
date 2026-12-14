/**
 * Split an env value like "https://a.app, https://b.app/" into
 * ["https://a.app", "https://b.app"] (trims spaces and trailing slashes).
 */
export const parseOrigins = (value?: string): string[] =>
  (value ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

/**
 * The main frontend URL, used in links and redirects.
 * FRONTEND_URL may list several sites; the first one is the main one.
 */
export const getFrontendUrl = (): string =>
  parseOrigins(process.env.FRONTEND_URL)[0] ?? 'http://localhost:3000';
