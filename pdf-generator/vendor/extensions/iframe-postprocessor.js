'use strict'

// A PDF can't play an embedded video, and an <iframe> in the converted HTML actively breaks
// the build: asciidoctor-web-pdf has Chromium load that HTML from a file:// URL, and an
// embed such as YouTube's then triggers
//   DOMException: SecurityError: Failed to read a named property 'navigator' from 'Window':
//   Blocked a frame with origin "file://" from accessing a cross-origin frame.
// Pages guard their embeds with `ifndef::backend-pdf[]`, but that doesn't evaluate correctly
// under this pipeline (see README.adoc), so the guard can't be relied on to keep the iframe
// out. Replace each one with a plain link to its source instead, so the PDF still points the
// reader at the video. This also covers the `video::` macro, which converts to an <iframe>
// for YouTube and Vimeo.
const { parse: parseHTML } = require('node-html-parser')
// Must come from the same package identity the running engine uses
// internally - see roles-labels-postprocessor.js's own comment on this.
const { Postprocessor } = require('asciidoctor')

class IframePostprocessor extends Postprocessor {
  process (document, output) {
    if (!/<iframe\b/i.test(output)) return output
    const root = parseHTML(output)
    root.querySelectorAll('iframe').forEach((iframe) => {
      const url = iframe.getAttribute('src')
      // No usable src (e.g. about:blank): nothing to link to, so drop the frame.
      if (!url || !/^https?:/i.test(url)) return iframe.remove()
      // The query string (e.g. YouTube's ?rel=0) is player configuration, not part of the
      // address a reader should follow.
      const href = url.replace(/\?rel=0$/, '')
      // `url` comes from an attribute, so it is already HTML-escaped as written.
      iframe.replaceWith(`<p class="iframe-link"><a href="${href}">Video: ${href}</a></p>`)
    })
    return root.toString()
  }
}

module.exports.register = function (registry) {
  registry.postprocessor(IframePostprocessor)
}
