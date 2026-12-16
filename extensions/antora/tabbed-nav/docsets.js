'use strict'

// Builds docsets.json, the flat per-docset listing behind the "All Neo4j documentation"
// modal in the UI bundle. Shared by the in-build stage (./index.js) and the post-publish
// S3 aggregator (./aggregate.js) so both produce the same file.
//
// Shape - one entry per Antora component, listing every version of it:
//   [{ name, title, group, versions: [{ version, latest, selectorText?, url, pdf? }] }]
// selectorText is what the page's version selector shows after the version, e.g. "(Current)"
// or "(LTS)"; it is absent for a docset that has not been built since it was added.
//
// Built from the aggregated tabs.json alone: each component's latest entry there carries
// docsetVersions (every version with its first page), and the pdf links are added here.

// Default output path, and the default for the tabbed-nav `docsetsFile` option.
const DOCSETS_FILE = 'nav/docsets.json'

// The default groups of the dialog, in the order of the Docs menu of neo4j.com/docs, and the docsets that
// are left out of it (docset-groups.json). A docset in none of the groups has an empty group, which the UI
// shows under "Other", so a new docset is always listed without anyone adding it anywhere.
const DEFAULT_GROUPS = require('./docset-groups.json')

// The group of a docset: the one it sets itself (page-docset-display-group in its antora.yml), else the
// default group it is listed in, else ''. A group that is set is matched to a default group without regard
// to case, and then takes that group's spelling and place. groupOrder is the place of the group in the
// default groups; a group of its own goes after them, A-Z.
function groupOf (name, own, config) {
  const groups = config.groups || []
  const wanted = String(own || '').trim()
  let index = wanted ? groups.findIndex((g) => g.name.toLowerCase() === wanted.toLowerCase()) : -1
  if (index === -1 && !wanted) index = groups.findIndex((g) => (g.docsets || []).includes(name))
  if (index !== -1) return { group: groups[index].name, groupOrder: index }
  return wanted ? { group: wanted, groupOrder: groups.length } : { group: '' }
}

// The first item with a url, recursing into children when an item has none of its own.
// External links are skipped: this is the docset's own first page.
function findFirstUrl (items) {
  if (!items || !items.length) return null
  for (const item of items) {
    if (item.url && item.urlType !== 'external') return item.url
    const deeper = findFirstUrl(item.items)
    if (deeper) return deeper
  }
  return null
}

// Where the PDF for a docset version is stored, relative to the site root / publish
// prefix: <component>/<version>/_exports/neo4j-<component>-<version>.pdf. The version
// segment is omitted for an unversioned docset.
function pdfStoragePath (component, version, namePrefix = '') {
  return [component, version, '_exports', pdfFilename(component, version, namePrefix)].filter(Boolean).join('/')
}

// The public URL drops _exports (a server proxy rule maps it back to the stored file).
function pdfPublicUrl (component, version, namePrefix = '') {
  return '/' + [component, version, pdfFilename(component, version, namePrefix)].filter(Boolean).join('/')
}

// neo4j-<component>-<version>.pdf. For a docset that is published below a base path, the name of the component has the
// base path in front of it (publish-base.js, pdfNamePrefix): neo4j-genai-plugin-25.pdf for the plugin docset at /genai.
function pdfFilename (component, version, namePrefix = '') {
  return `neo4j-${namePrefix}${component}${version ? '-' + version : ''}.pdf`
}

// The public URL of the PDF of a docset version, from the keys that are in the bucket, or null when there is none.
// base is the publish prefix of the bucket (docs/). A docset is normally at <base><component>/<version>/..., but a
// repository that publishes below something other than /docs, such as docs-genai-plugin below /docs/genai, is at
// <base>genai/<component>/<version>/..., and its PDF is called neo4j-genai-plugin-25.pdf. So the PDF is found by the
// folder it is in, which ends with <component>/<version>, and by a name that is neo4j-, anything that was put in
// front of the component, and the component and version. Its URL is where it is, without _exports.
function findPdfUrl (pdfKeys, base, component, version) {
  const folderEnd = '/' + [component, version].filter(Boolean).join('/')
  const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const name = new RegExp(`^neo4j-(?:[A-Za-z0-9._-]+-)?${escape(component)}${version ? '-' + escape(version) : ''}\\.pdf$`)
  for (const key of pdfKeys) {
    if (!key.startsWith(base)) continue
    const found = ('/' + key.slice(base.length)).match(/^(.*)\/_exports\/([^/]+)$/)
    if (found && found[1].endsWith(folderEnd) && name.test(found[2])) return `${found[1]}/${found[2]}`
  }
  return null
}

// Latest first, then the rest newest-looking first.
function compareVersions (a, b) {
  if (a.latest !== b.latest) return a.latest ? -1 : 1
  return b.version.localeCompare(a.version, undefined, { numeric: true })
}

// Entries ({ name, title, group, versions: [{ version, latest, url }] }) from an
// aggregated tabs.json. A component's latest entry lists all its versions in
// docsetVersions; tabs.json's own version keys (the latest, plus every version of docsets
// that set page-docset-version-group) fill in anything else, which is all there is for a component
// published before docsetVersions existed.
function entriesFromTabs (tabs) {
  const entries = new Map()
  for (const compMap of Object.values(tabs || {})) {
    for (const [name, versions] of Object.entries(compMap)) {
      if (!entries.has(name)) entries.set(name, { name, title: name, group: '', versions: [] })
      const entry = entries.get(name)
      for (const [version, data] of Object.entries(versions)) {
        if (entry.title === name && data.title) entry.title = data.title
        if (!entry.group && data.menuGroup) entry.group = data.menuGroup
        for (const v of data.docsetVersions || []) {
          if (!entry.versions.some((e) => e.version === v.version)) entry.versions.push({ ...v })
        }
        const existing = entry.versions.find((v) => v.version === version)
        if (!existing) {
          entry.versions.push({ version, latest: !!data.latest, url: findFirstUrl(data.items) })
        } else {
          if (data.latest) existing.latest = true
          if (!existing.url) existing.url = findFirstUrl(data.items)
        }
      }
    }
  }
  return Array.from(entries.values())
}

// Merges entries by component name, versions by version, adds the pdf links, leaves out the excluded docsets
// and gives each docset its group (config: the default groups, docset-groups.json).
// Later entries win over earlier ones (a version's url/latest are replaced; a group or
// title is only replaced by a non-empty one), so pass the lower-priority source first.
// pdfExists(component, version) is called once per version; `pdf` is only set when it
// returns true, which gives the usual url (/<component>/<version>/<file>), or the url of
// the pdf as a string, for a docset that is published somewhere else (see findPdfUrl).
function finalizeDocsets (entries, pdfExists = () => false, config = DEFAULT_GROUPS) {
  const pdfLink = (name, version) => {
    const found = pdfExists(name, version)
    return found === true ? pdfPublicUrl(name, version) : typeof found === 'string' && found ? found : null
  }
  const merged = new Map()
  for (const entry of entries) {
    if (!entry || !entry.name) continue
    if (!merged.has(entry.name)) {
      merged.set(entry.name, { title: entry.name, group: '', versions: new Map() })
    }
    const target = merged.get(entry.name)
    if (entry.title) target.title = entry.title
    if (entry.group) target.group = entry.group
    for (const v of entry.versions || []) {
      const version = v.version || ''
      const existing = target.versions.get(version)
      target.versions.set(version, {
        latest: !!v.latest,
        // keep a url the other source had if this one has none
        url: v.url || (existing && existing.url) || null,
        // the version selector's text for it; undefined when the docset predates the field
        selectorText: v.selectorText !== undefined ? v.selectorText : existing && existing.selectorText,
      })
    }
  }

  const excluded = new Set(config.excluded || [])
  return Array.from(merged.entries())
    .filter(([name]) => !excluded.has(name))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, { title, group, versions }]) => ({
      name,
      title,
      // The page-docset-display-group attribute of the docset, else its default group, else empty (see groupOf).
      ...groupOf(name, group, config),
      versions: Array.from(versions.entries())
        .map(([version, { latest, url, selectorText }]) => ({ version, latest, url, selectorText }))
        .sort(compareVersions)
        .map(({ version, latest, url, selectorText }) => {
          const pdf = pdfLink(name, version)
          return {
            version,
            latest,
            ...(selectorText !== undefined && { selectorText }),
            url,
            ...(pdf && { pdf }),
          }
        }),
    }))
}

// Folders directly below the publish prefix that hold no docsets, so the aggregator ignores their
// nav shards and PDFs. Without this, what is published below docs/sandbox/ would be merged into
// tabs.json and linked from docsets.json as if it were a docset of the site.
const EXCLUDED_FOLDERS = ['sandbox/']

// Whether the bucket key is in one of the EXCLUDED_FOLDERS below the publish prefix.
function isExcludedKey (prefix, key) {
  const base = prefix.replace(/\/+$/, '') + '/'
  if (!key.startsWith(base)) return false
  const relative = key.slice(base.length)
  return EXCLUDED_FOLDERS.some((folder) => relative.startsWith(folder))
}

module.exports = {
  DEFAULT_GROUPS,
  DOCSETS_FILE,
  entriesFromTabs,
  finalizeDocsets,
  findFirstUrl,
  findPdfUrl,
  isExcludedKey,
  pdfStoragePath,
  pdfPublicUrl,
}
