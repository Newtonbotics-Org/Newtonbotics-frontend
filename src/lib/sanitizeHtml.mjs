const BLOCKED_BLOCK_TAGS = /<(script|style|iframe|object|embed|svg|math|form|textarea|select|button)\b[^>]*>[\s\S]*?<\/\1>/gi;
const BLOCKED_VOID_TAGS = /<(script|style|iframe|object|embed|svg|math|form|input|link|meta|base)\b[^>]*\/?>/gi;
const ALLOWED_TAGS = new Set([
  "p", "br", "strong", "b", "em", "i", "u", "s", "blockquote", "code", "pre",
  "ul", "ol", "li", "h1", "h2", "h3", "h4", "h5", "h6", "a", "hr", "span",
  "div", "table", "thead", "tbody", "tr", "th", "td", "img",
]);

/**
 * Validate external URLs, allowing only http(s) protocols.
 */
export function getSafeExternalUrl(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

function getSafeHrefOrSrc(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  return getSafeExternalUrl(trimmed);
}

function sanitizeAttributes(tagName, rawAttrs) {
  if (!rawAttrs) return "";
  if (tagName === "a") {
    const hrefMatch = rawAttrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
    const rawHref = hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? "";
    const safeHref = getSafeHrefOrSrc(rawHref);
    if (!safeHref) return ' rel="noopener noreferrer"';
    const isExternal = safeHref.startsWith("http://") || safeHref.startsWith("https://");
    const escapedHref = safeHref.replace(/"/g, "&quot;");
    return isExternal
      ? ` href="${escapedHref}" target="_blank" rel="noopener noreferrer"`
      : ` href="${escapedHref}"`;
  }
  if (tagName === "img") {
    const srcMatch = rawAttrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
    const altMatch = rawAttrs.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
    const rawSrc = srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3] ?? "";
    const safeSrc = getSafeHrefOrSrc(rawSrc);
    if (!safeSrc) return null;
    const altText = (altMatch?.[1] ?? altMatch?.[2] ?? altMatch?.[3] ?? "").replace(/"/g, "&quot;");
    return ` src="${safeSrc.replace(/"/g, "&quot;")}" alt="${altText}" loading="lazy"`;
  }
  return "";
}

/**
 * Sanitize CMS-supplied news HTML before rendering via dangerouslySetInnerHTML.
 * Removes executable tags, event handlers, and unsafe URL schemes.
 */
export function sanitizeNewsHtml(html) {
  if (typeof html !== "string" || !html) return "";

  let cleaned = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(BLOCKED_BLOCK_TAGS, "")
    .replace(BLOCKED_VOID_TAGS, "");

  cleaned = cleaned.replace(/<\/?([a-zA-Z0-9-]+)([^>]*)>/g, (full, rawTag, rawAttrs) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return "";
    if (full.startsWith("</")) return `</${tag}>`;
    const safeAttrs = sanitizeAttributes(tag, rawAttrs);
    if (safeAttrs === null) return "";
    const selfClosing = tag === "br" || tag === "hr" || tag === "img";
    return `<${tag}${safeAttrs}${selfClosing ? " /" : ""}>`;
  });

  return cleaned;
}
