/** Visible site label (no www), used beside listing CTAs. */
export function nakedSiteLabel(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, '');
    const path = u.pathname && u.pathname !== '/' ? u.pathname.replace(/\/$/, '') : '';
    return `https://${host}${path}`;
  } catch {
    return url;
  }
}

/** Affiliate / tracker href vs clean URL members see. */
export function resolveAinsfwOutbound(tool: { tryNowUrl?: string; sourceUrl?: string }) {
  const href = (tool.tryNowUrl || tool.sourceUrl || '').trim();
  const nakedHref = (tool.sourceUrl || '').trim() || href;
  const label = nakedHref ? nakedSiteLabel(nakedHref) : href ? nakedSiteLabel(href) : '';
  return { href, nakedHref, label };
}
