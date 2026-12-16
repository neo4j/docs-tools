'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { DEFAULT_GROUPS, finalizeDocsets } = require('../docsets')

const entry = (name, group = '') => ({ name, title: name, group, versions: [{ version: '1', latest: true, url: `/${name}/1/` }] })
const by = (docsets, name) => docsets.find((d) => d.name === name)

test('a docset that is listed in a default group gets that group and its place', () => {
  const docsets = finalizeDocsets([entry('cypher-manual'), entry('operations-manual')])
  assert.equal(by(docsets, 'operations-manual').group, 'Neo4j DBMS')
  assert.equal(by(docsets, 'operations-manual').groupOrder, 0)
  assert.equal(by(docsets, 'cypher-manual').group, 'Cypher Query Language')
  assert.equal(by(docsets, 'cypher-manual').groupOrder, 3)
})

test('a docset that is in no default group has an empty group and no place, so the UI shows it under Other', () => {
  const [docset] = finalizeDocsets([entry('a-new-docset')])
  assert.equal(docset.group, '')
  assert.equal('groupOrder' in docset, false)
})

test('the group a docset sets itself wins over its default group', () => {
  const [docset] = finalizeDocsets([entry('cypher-manual', 'Neo4j Tools')])
  assert.equal(docset.group, 'Neo4j Tools')
  assert.equal(docset.groupOrder, 1)
})

test('a group that a docset sets is matched to a default group without regard to case, and takes its spelling', () => {
  const [docset] = finalizeDocsets([entry('a-new-docset', 'neo4j TOOLS')])
  assert.equal(docset.group, 'Neo4j Tools')
  assert.equal(docset.groupOrder, 1)
})

test('a group of its own goes after the default groups', () => {
  const [docset] = finalizeDocsets([entry('a-new-docset', 'Labs')])
  assert.equal(docset.group, 'Labs')
  assert.equal(docset.groupOrder, DEFAULT_GROUPS.groups.length)
})

test('an excluded docset is left out', () => {
  const docsets = finalizeDocsets([entry('docs'), entry('cypher-manual')])
  assert.deepEqual(docsets.map((d) => d.name), ['cypher-manual'])
})

test('the groups and the excluded docsets can be given', () => {
  const config = { excluded: ['b'], groups: [{ name: 'First', docsets: ['a'] }] }
  const docsets = finalizeDocsets([entry('a'), entry('b'), entry('c')], () => false, config)
  assert.deepEqual(docsets.map((d) => [d.name, d.group]), [['a', 'First'], ['c', '']])
})

test('every docset in the default groups is listed once, and in no excluded docset', () => {
  const all = DEFAULT_GROUPS.groups.flatMap((g) => g.docsets)
  assert.equal(new Set(all).size, all.length, 'a docset is in two groups')
  assert.deepEqual(all.filter((n) => DEFAULT_GROUPS.excluded.includes(n)), [])
})
