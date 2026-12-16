'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { findPdfUrl, isExcludedKey } = require('../docsets')

test('isExcludedKey excludes what is below the sandbox folder of the publish prefix', () => {
  assert.equal(isExcludedKey('docs/', 'docs/sandbox/restructure/docs/aura/nav.json'), true)
  assert.equal(isExcludedKey('docs/', 'docs/sandbox/restructure/docs/aura/_exports/neo4j-aura.pdf'), true)
  assert.equal(isExcludedKey('docs/', 'docs/sandbox/nav.json'), true)
})

test('isExcludedKey keeps docsets, including those below a base path', () => {
  assert.equal(isExcludedKey('docs/', 'docs/aura/nav.json'), false)
  assert.equal(isExcludedKey('docs/', 'docs/genai/plugin/nav.json'), false)
  assert.equal(isExcludedKey('docs/', 'docs/aura/_exports/neo4j-aura.pdf'), false)
})

test('isExcludedKey only matches the folder name itself, and only directly below the prefix', () => {
  assert.equal(isExcludedKey('docs/', 'docs/sandbox-guide/nav.json'), false)
  assert.equal(isExcludedKey('docs/', 'docs/aura/sandbox/nav.json'), false)
})

test('isExcludedKey treats a prefix without a trailing slash like one with it', () => {
  assert.equal(isExcludedKey('docs', 'docs/sandbox/aura/nav.json'), true)
  assert.equal(isExcludedKey('docs', 'docs/aura/nav.json'), false)
})

test('isExcludedKey follows the prefix, so a sandbox prefix keeps its own docsets', () => {
  const prefix = 'docs/sandbox/restructure/docs/'
  assert.equal(isExcludedKey(prefix, `${prefix}aura/nav.json`), false)
  assert.equal(isExcludedKey(prefix, 'docs/aura/nav.json'), false, 'a key outside the prefix is not this check to decide')
})

test('a sandbox pdf listed before the real one is not what findPdfUrl is given once it is excluded', () => {
  const listed = [
    'docs/sandbox/restructure/docs/status-codes/2026.12/_exports/neo4j-status-codes-2026.12.pdf',
    'docs/status-codes/2026.12/_exports/neo4j-status-codes-2026.12.pdf',
  ]
  assert.equal(findPdfUrl(new Set(listed), 'docs/', 'status-codes', '2026.12'), '/sandbox/restructure/docs/status-codes/2026.12/neo4j-status-codes-2026.12.pdf')
  const kept = new Set(listed.filter((key) => !isExcludedKey('docs/', key)))
  assert.equal(findPdfUrl(kept, 'docs/', 'status-codes', '2026.12'), '/status-codes/2026.12/neo4j-status-codes-2026.12.pdf')
})

test('a docset that only has a sandbox pdf gets no pdf link once the sandbox is excluded', () => {
  const kept = new Set(['docs/sandbox/restructure/docs/aura/_exports/neo4j-aura.pdf'].filter((key) => !isExcludedKey('docs/', key)))
  assert.equal(findPdfUrl(kept, 'docs/', 'aura', ''), null)
})
