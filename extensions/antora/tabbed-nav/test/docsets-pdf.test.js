'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { entriesFromTabs, finalizeDocsets, findPdfUrl, pdfPublicUrl } = require('../docsets')

const BASE = 'docs/'

test('findPdfUrl finds the pdf of a docset that is published directly under the docs root', () => {
  const keys = new Set([`${BASE}plugin/25/_exports/neo4j-plugin-25.pdf`])
  assert.equal(findPdfUrl(keys, BASE, 'plugin', '25'), '/plugin/25/neo4j-plugin-25.pdf')
  assert.equal(findPdfUrl(keys, BASE, 'plugin', '25'), pdfPublicUrl('plugin', '25'))
})

test('findPdfUrl finds the pdf of a docset that is published below a base path, and gives its real url', () => {
  const keys = new Set([`${BASE}genai/plugin/25/_exports/neo4j-plugin-25.pdf`, `${BASE}genai/tutorials/25/_exports/neo4j-tutorials-25.pdf`])
  assert.equal(findPdfUrl(keys, BASE, 'plugin', '25'), '/genai/plugin/25/neo4j-plugin-25.pdf')
  assert.equal(findPdfUrl(keys, BASE, 'tutorials', '25'), '/genai/tutorials/25/neo4j-tutorials-25.pdf')
})

test('findPdfUrl finds the pdf of an unversioned docset, and nothing for another version or docset', () => {
  const keys = new Set([`${BASE}genai/plugin/_exports/neo4j-plugin.pdf`, `${BASE}cypher-manual/25/_exports/neo4j-cypher-manual-25.pdf`])
  assert.equal(findPdfUrl(keys, BASE, 'plugin', ''), '/genai/plugin/neo4j-plugin.pdf')
  assert.equal(findPdfUrl(keys, BASE, 'plugin', '25'), null)
  assert.equal(findPdfUrl(keys, BASE, 'cypher-manual', '5'), null)
  assert.equal(findPdfUrl(keys, BASE, 'manual', '25'), null, 'a docset whose name ends the same way is not matched')
})

test('findPdfUrl ignores keys outside the publish prefix', () => {
  const keys = new Set(['other/plugin/25/_exports/neo4j-plugin-25.pdf'])
  assert.equal(findPdfUrl(keys, BASE, 'plugin', '25'), null)
})

test('finalizeDocsets sets pdf from true (the usual url) or from the url that the lookup gives, and not otherwise', () => {
  const tabs = {
    genai: {
      plugin: { 25: { latest: true, items: [{ url: '/genai/plugin/25/' }] } },
      tutorials: { 25: { latest: true, items: [{ url: '/genai/tutorials/25/' }] } },
      other: { 1: { latest: true, items: [{ url: '/genai/other/1/' }] } }
    }
  }
  const lookup = (name) => ({ plugin: '/genai/plugin/25/neo4j-plugin-25.pdf', tutorials: true }[name] || false)
  const byName = Object.fromEntries(finalizeDocsets(entriesFromTabs(tabs), lookup).map((d) => [d.name, d.versions[0]]))
  assert.equal(byName.plugin.pdf, '/genai/plugin/25/neo4j-plugin-25.pdf')
  assert.equal(byName.tutorials.pdf, '/tutorials/25/neo4j-tutorials-25.pdf')
  assert.equal('pdf' in byName.other, false)
})
