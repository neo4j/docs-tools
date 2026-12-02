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
const { Postprocessor } = require('asciidoctor')

const IFRAME_RX = /<iframe\b([^>]*)>[\s\S]*?<\/iframe>/gi
const SRC_RX = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i

class IframePostprocessor extends Postprocessor {
  process (document, output) {
    return output.replace(IFRAME_RX, (match, attrs) => {
      const src = SRC_RX.exec(attrs)
      const url = src && (src[1] ?? src[2])
      // No usable src (e.g. about:blank): nothing to link to, so drop the frame.
      if (!url || !/^https?:/i.test(url)) return ''
      // The query string (e.g. YouTube's ?rel=0) is player configuration, not part of the
      // address a reader should follow.
      const href = url.replace(/\?rel=0$/, '')
      return `<p class="iframe-link"><a href="${href}">Video: ${href}</a></p>`
    })
  }
}

module.exports.register = function (registry) {
  registry.postprocessor(IframePostprocessor)
}
