'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { entriesFromTabs, finalizeDocsets, findPdfUrl, pdfPublicUrl, pdfStoragePath } = require('../docsets')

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

test('findPdfUrl finds a pdf that has the base path in the name: neo4j-genai-plugin-25.pdf for the plugin docset below /docs/genai', () => {
  const keys = new Set([`${BASE}genai/plugin/25/_exports/neo4j-genai-plugin-25.pdf`, `${BASE}genai/tutorials/25/_exports/neo4j-genai-tutorials-25.pdf`])
  assert.equal(findPdfUrl(keys, BASE, 'plugin', '25'), '/genai/plugin/25/neo4j-genai-plugin-25.pdf')
  assert.equal(findPdfUrl(keys, BASE, 'tutorials', '25'), '/genai/tutorials/25/neo4j-genai-tutorials-25.pdf')
})

test('findPdfUrl finds a versionless pdf with a prefix, and one with a longer base path', () => {
  assert.equal(findPdfUrl(new Set([`${BASE}genai/plugin/_exports/neo4j-genai-plugin.pdf`]), BASE, 'plugin', ''), '/genai/plugin/neo4j-genai-plugin.pdf')
  assert.equal(findPdfUrl(new Set([`${BASE}a/b/plugin/25/_exports/neo4j-a-b-plugin-25.pdf`]), BASE, 'plugin', '25'), '/a/b/plugin/25/neo4j-a-b-plugin-25.pdf')
})

test('findPdfUrl does not take a pdf of another version, another docset or a name that is not the convention', () => {
  const keys = new Set([
    `${BASE}genai/plugin/25/_exports/neo4j-genai-plugin-26.pdf`,
    `${BASE}genai/plugin/25/_exports/genai-plugin-25.pdf`,
    `${BASE}genai/plugin/25/_exports/neo4j-genai-plugin-25.pdf.bak`,
    `${BASE}genai/plugin/25/neo4j-genai-plugin-25.pdf`,
    `${BASE}genai/other/25/_exports/neo4j-genai-other-25.pdf`
  ])
  assert.equal(findPdfUrl(keys, BASE, 'plugin', '25'), null)
  assert.equal(findPdfUrl(keys, BASE, 'plugin', '2'), null, 'a version that is the start of another one')
})

test('findPdfUrl escapes the component and the version in the name', () => {
  const keys = new Set([`${BASE}x/c.m/1.0/_exports/neo4j-x-c.m-1.0.pdf`, `${BASE}x/cXm/1.0/_exports/neo4j-x-cXm-1X0.pdf`])
  assert.equal(findPdfUrl(keys, BASE, 'c.m', '1.0'), '/x/c.m/1.0/neo4j-x-c.m-1.0.pdf')
  assert.equal(findPdfUrl(keys, BASE, 'cXm', '1.0'), null)
})

test('pdfStoragePath and pdfPublicUrl take a name prefix, and are the old ones without it', () => {
  assert.equal(pdfStoragePath('plugin', '25'), 'plugin/25/_exports/neo4j-plugin-25.pdf')
  assert.equal(pdfStoragePath('plugin', '25', 'genai-'), 'plugin/25/_exports/neo4j-genai-plugin-25.pdf')
  assert.equal(pdfPublicUrl('plugin', '25', 'genai-'), '/plugin/25/neo4j-genai-plugin-25.pdf')
  assert.equal(pdfStoragePath('glossary', '', 'genai-'), 'glossary/_exports/neo4j-genai-glossary.pdf')
})
