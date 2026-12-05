export const ALLOWED_FORWARDED_HEADERS = new Set<string>([
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-forwarded-for',
  'x-real-ip',
  'x-nextjs-request-id',
  'x-nextjs-html-request-id',
]);

export const scrubRequestHeaders = (incoming: Headers): Headers => {
  const scrubbed = new Headers(incoming);
  const headerNames = Array.from(scrubbed.keys());

  for (const name of headerNames) {
    const normalized = name.toLowerCase();
    if (normalized.startsWith('x-') && !ALLOWED_FORWARDED_HEADERS.has(normalized)) {
      scrubbed.delete(name);
    }
  }

  return scrubbed;
};
