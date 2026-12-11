'use strict'

// A repository that publishes below something other than /docs (publish-base-path in the branch record of
// docs-publish, for example /docs/genai for docs-genai-plugin) is published at /genai/plugin/25/, not at
// /plugin/25/. Antora gives every page a URL that is relative to the site root, so the nav of that repository
// would link to /plugin/25/ and miss the /genai. The publish builds (reusable-docs-build.yml and
// reusable-docs-pdf-build.yml) set SITE_URL_SUFFIX, the part of the base path after /docs, such as /genai: the
// same value that they add to the --url of the build. It is blank for a repository that publishes to /docs, and
// when it is not set at all, as in a local build, so nothing changes there.

const SUFFIX = /^(\/[A-Za-z0-9._-]+)*$/
const DOT_SEGMENT = /\/\.{1,2}(\/|$)/

// The suffix from the environment: '' or a path that starts with / and has no trailing slash. Anything else
// is an error, because the value ends up in the links of the published nav.
function publishSuffix (env = process.env) {
  const value = (env.SITE_URL_SUFFIX || '').trim()
  if (!value) return ''
  if (!SUFFIX.test(value) || DOT_SEGMENT.test(value)) {
    throw new Error(`SITE_URL_SUFFIX must be blank, or start with / and have no trailing slash, . or .. (found ${JSON.stringify(value)})`)
  }
  return value
}

// A copy of a nav shard (or any part of one) in which every internal url has the suffix in front of it. An
// internal url is a string that starts with a single / and does not belong to an external item. The input is
// not changed. With no suffix the input is returned as it is.
function prefixInternalUrls (node, suffix) {
  if (!suffix) return node
  if (Array.isArray(node)) return node.map((child) => prefixInternalUrls(child, suffix))
  if (node === null || typeof node !== 'object') return node
  const copy = {}
  for (const [key, value] of Object.entries(node)) {
    if (key === 'url' && typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && node.urlType !== 'external') {
      copy[key] = suffix + value
    } else {
      copy[key] = prefixInternalUrls(value, suffix)
    }
  }
  return copy
}

// The urls of the nav, for the pages of a build with a base path. The page template puts the site path (the path of
// the --url of the build, which ends with the base path: /docs/genai) in front of the url of every nav item, so
// the url has to be relative to that, not to the docs root that the urls in tabs.json are relative to. An item
// of the docset itself loses the base path (/genai/plugin/25/x becomes /plugin/25/x), and an item of another
// docset, which is not below it, climbs out of it with .. (/graph-data-science/2026.11/ becomes
// /../graph-data-science/2026.11/): the browser resolves both to where they are. A copy; the input is not changed.
function relativizeInternalUrls (node, suffix) {
  if (!suffix) return node
  const up = '/..'.repeat(suffix.split('/').filter(Boolean).length)
  const relative = (url) => {
    if (url === suffix) return '/'
    if (url.startsWith(suffix + '/')) return url.slice(suffix.length)
    return up + url
  }
  const walk = (value) => {
    if (Array.isArray(value)) return value.map(walk)
    if (value === null || typeof value !== 'object') return value
    const copy = {}
    for (const [key, child] of Object.entries(value)) {
      copy[key] = key === 'url' && typeof child === 'string' && child.startsWith('/') && !child.startsWith('//') && value.urlType !== 'external'
        ? relative(child)
        : walk(child)
    }
    return copy
  }
  return walk(node)
}

// The part of the name of a PDF that comes from the publish base path: the suffix without its leading / and with
// the other / as -, and a - after it. neo4j-<prefix><component>-<version>.pdf, so /genai gives genai- and the PDF of
// the plugin docset is neo4j-genai-plugin-25.pdf. Blank for no suffix.
function pdfNamePrefix (suffix) {
  const name = (suffix || '').replace(/^\//, '').replace(/\//g, '-')
  return name ? `${name}-` : ''
}

module.exports = { publishSuffix, prefixInternalUrls, relativizeInternalUrls, pdfNamePrefix }
