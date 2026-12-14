'use strict'

// Reuses @neo4j-antora/roles-labels' own shared core (extensions/antora/
// roles-labels/lib/process-labels.js in docs-tools) so PDF labels are
// produced by the exact same logic as the real HTML site - synonym
// resolution, version/product-suffix stripping, dataset attributes, inline
// vs role handling included - rather than a hand-ported subset that can
// silently drift from it (see docs-tools/pdf/README).
//
// roles-labels itself can't be *registered* here - it hooks Antora's own
// `pagesComposed` event and operates on files in an Antora ContentCatalog,
// which never exist in this pipeline: asciidoctor-web-pdf runs a completely
// separate, isolated Asciidoctor conversion on the assembler's merged .adoc
// text, so roles-labels never gets a chance to see - let alone transform -
// this content. This is a Postprocessor instead (Asciidoctor's own extension
// point, run after conversion to HTML, before the PDF renderer sees it) that
// calls the same shared `processLabels` function roles-labels.js calls.

const { parse: parseHTML } = require('node-html-parser')
// Must come from the same package identity the running engine (loaded via
// `asciidoctor`, not `@asciidoctor/core` directly, by asciidoctor-web-pdf/
// the CLI) uses internally - requiring the class from a different copy of
// the module fails Registry's own instanceof-style check with "Invalid type
// for postprocessor extension" even though it's structurally identical.
const { Postprocessor } = require('asciidoctor')
const { processLabels } = require('@neo4j-antora/roles-labels/lib/process-labels')
const rolesData = require('@neo4j-antora/roles-labels/data/roles.json')

// Bare roles that the real site's CSS (not roles-labels) turns into a label, as the ::after of
// the heading that is the direct child of the element with the role (`div.enterprise-edition >
// h3::after`, ...). Written as `[role=enterprise-edition]` on a section, they are the older way
// of getting a label, still in use in many docsets.
//
// That CSS cannot be reused here. The assembler turns every section below the page title into a
// flat `discrete` heading, with the role on the heading itself and no section element around it,
// so the CSS never reaches the heading that has the role. Instead it labels the direct child
// headings of the section element of the page, which are the wrong ones: the label shows up next
// to the parent heading of the section that has the role, and next to every other heading at
// that level. These roles are converted to `label--<name>` on headings and sections, so that
// processLabels makes a real label of them, on the heading that has the role.
const BARE_LABEL_ROLES = ['alpha', 'beta', 'aura-db-dedicated', 'aura-db-enterprise', 'enterprise-edition', 'fabric', 'not-on-aura']
  .filter((name) => rolesData.labels[name])
const BARE_LABEL_SELECTOR = BARE_LABEL_ROLES.map((name) => `.${name}`).join(', ')

function convertBareLabelRoles (root) {
  for (const el of root.querySelectorAll(BARE_LABEL_SELECTOR)) {
    const isHeading = /^H[1-6]$/.test(el.tagName)
    const isSection = el.tagName === 'DIV' && /\bsect[1-6]\b/.test(el.getAttribute('class'))
    if (!isHeading && !isSection) continue
    // classList, not setAttribute: the parser caches the class list, so a changed class attribute is
    // not seen by processLabels. classList.value has each role once, although the assembler can
    // repeat one (`sect2 enterprise-edition enterprise-edition`), which would make two labels.
    for (const name of el.classList.value) {
      if (!BARE_LABEL_ROLES.includes(name)) continue
      el.classList.remove(name)
      el.classList.add(`label--${name}`)
    }
  }
}

// Minimal shim matching the { info(meta, msg, ...args), warn(...), debug(...) }
// shape processLabels expects from Antora's pino-based logger - this pipeline
// has no Antora logger to reuse.
function makeLogger () {
  const log = (level) => (meta, msg, ...args) => {
    const consoleMethod = level === 'debug' ? 'log' : level
    // eslint-disable-next-line no-console
    console[consoleMethod](`[roles-labels] ${msg}`.replace(/%s/g, () => args.shift()), meta)
  }
  return { info: log('info'), warn: log('warn'), error: log('error'), debug: log('debug') }
}

const logger = makeLogger()

class RolesLabelsPostprocessor extends Postprocessor {
  process (document, output) {
    if (!output.includes('label--') && !BARE_LABEL_ROLES.some((name) => output.includes(name))) return output
    const root = parseHTML(output)
    convertBareLabelRoles(root)
    processLabels(root, {
      src: { path: 'pdf-export' },
      attributes: document.getAttributes(),
      logger,
      defaultLogLevel: 'info',
      replaceInlineLabelText: false,
      // Plain Asciidoctor HTML5 output (used here) never has Antora's
      // `article.doc` wrapper - falls back to the parsed root itself, since
      // there's no better place to hang page-wide dataset attributes.
      docRootSelector: 'article.doc',
      // @antora/assembler marks *every* merged page's heading `discrete` to
      // flatten section nesting/IDs across the book - unlike on a real
      // Antora page, that's never a signal the author marked this heading as
      // a non-section (see process-labels.js's own comment on this option),
      // so a role on it must still become a label, exactly as it would in
      // the HTML this page was built from.
      skipDiscrete: false,
    })
    // processLabels appends the labels directly after the title text, with no space between them,
    // and the real site puts the gap in CSS (a margin) that would stay at the start of the line
    // when the labels wrap. A space collapses at a line break instead, and print.css sizes the gap
    // between the labels.
    for (const labels of root.querySelectorAll('div.labels')) {
      // processLabels appends the parsed fragment of the div, so the heading is the grandparent
      const wrapper = labels.parentNode
      if (wrapper?.parentNode?.classList?.contains('header-label-container')) wrapper.insertAdjacentHTML('beforebegin', ' ')
    }
    return root.toString()
  }
}

module.exports.register = function (registry) {
  registry.postprocessor(RolesLabelsPostprocessor)
}
