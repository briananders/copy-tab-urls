/**
 * Optional clean-up applied to links before they are formatted.
 *
 * @module link-filters
 */

/**
 * Options controlling {@link filterLinks}.
 *
 * @typedef {object} LinkFilterOptions
 * @property {boolean} deduplicate - Remove repeated URLs, keeping the first.
 * @property {boolean} webPagesOnly - Keep only `http:` and `https:` URLs.
 */

/**
 * Result of {@link filterLinks}.
 *
 * @typedef {object} FilteredLinks
 * @property {import('./tabs.js').TabLink[]} links - Links that survived filtering.
 * @property {number} duplicatesRemoved - How many repeated URLs were dropped.
 * @property {number} nonWebPagesRemoved - How many non-web URLs were dropped.
 */

/** URL schemes someone else can open from a shared link. */
const WEB_PROTOCOLS = new Set(['http:', 'https:']);

/**
 * Check whether a URL is an ordinary web page that can be shared with someone
 * else, as opposed to a browser page, extension page, local file, or data URL.
 *
 * @param {string} url - URL to check.
 * @returns {boolean} True for well-formed `http:` and `https:` URLs with a host.
 */
export function isWebUrl(url) {
  try {
    return WEB_PROTOCOLS.has(new URL(url).protocol);
  } catch {
    return false;
  }
}

/**
 * Remove links whose URL already appeared earlier in the list. URLs are
 * compared exactly, so `/page`, `/page/`, and `/page#top` stay distinct.
 *
 * @param {import('./tabs.js').TabLink[]} links - Links in order.
 * @returns {import('./tabs.js').TabLink[]} New array with the first occurrence of each URL.
 */
export function removeDuplicateLinks(links) {
  const seenUrls = new Set();
  return links.filter((link) => {
    if (seenUrls.has(link.url)) {
      return false;
    }
    seenUrls.add(link.url);
    return true;
  });
}

/**
 * Apply the user's filters and report how many links each one removed.
 * Non-web pages are removed first, so a duplicated browser page is counted
 * once, as a non-web page.
 *
 * @param {import('./tabs.js').TabLink[]} links - Links in order.
 * @param {LinkFilterOptions} options - Which filters to apply.
 * @returns {FilteredLinks} Remaining links and removal counts.
 */
export function filterLinks(links, { deduplicate, webPagesOnly }) {
  const webLinks = webPagesOnly ? links.filter((link) => isWebUrl(link.url)) : [...links];
  const uniqueLinks = deduplicate ? removeDuplicateLinks(webLinks) : webLinks;
  return {
    links: uniqueLinks,
    duplicatesRemoved: webLinks.length - uniqueLinks.length,
    nonWebPagesRemoved: links.length - webLinks.length,
  };
}
