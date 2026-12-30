// A pasted link in the Inbox (spec 8.6): the whole text is one http(s) or www. address.

/** The URL when the text (trimmed) is exactly one http://, https:// or www. address (https:// is added to www.), else null. */
export function asLink(text: string): string | null {
  const s = text.trim().replace(/^www\.(?=[^\s.@]+\.\w)/i, 'https://$&');
  if (!/^https?:\/\/\S+$/i.test(s)) return null;
  try {
    return new URL(s).hostname ? s : null;
  } catch {
    return null;
  }
}

/** "youtube.com" for "https://www.youtube.com/…"; '' when it is not a URL. */
export function linkDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}
