'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { pdfNamePrefix, prefixInternalUrls, publishSuffix } = require('../publish-base')

test('publishSuffix is blank when SITE_URL_SUFFIX is not set or blank', () => {
  assert.equal(publishSuffix({}), '')
  assert.equal(publishSuffix({ SITE_URL_SUFFIX: '' }), '')
  assert.equal(publishSuffix({ SITE_URL_SUFFIX: '  ' }), '')
})

test('publishSuffix returns a valid suffix and rejects the rest', () => {
  assert.equal(publishSuffix({ SITE_URL_SUFFIX: '/genai' }), '/genai')
  assert.equal(publishSuffix({ SITE_URL_SUFFIX: '/a/b' }), '/a/b')
  for (const bad of ['genai', '/genai/', '/../x', '/./x', '//x', '/ge nai', 'https://x.example/genai']) {
    assert.throws(() => publishSuffix({ SITE_URL_SUFFIX: bad }), /SITE_URL_SUFFIX/, `should reject ${bad}`)
  }
})

const shard = () => ({
  genai: {
    plugin: {
      25: {
        title: 'Neo4j GenAI Plugin',
        tabIndex: 20,
        latest: true,
        docsetVersions: [{ version: '25', url: '/plugin/25/' }, { version: '5', url: '/plugin/5/' }],
        items: [
          { content: 'Introduction', url: '/plugin/25/', urlType: 'internal' },
          { content: 'Embeddings', url: '/plugin/25/embeddings/#intro', urlType: 'internal' },
          {
            content: 'Group',
            items: [{ content: 'Nested', url: '/plugin/25/nested/', urlType: 'internal' }]
          },
          { content: 'Neo4j', url: 'https://neo4j.com/', urlType: 'external' },
          { content: 'Protocol relative', url: '//cdn.example.com/x', urlType: 'external' },
          { content: 'Section without a url' }
        ]
      }
    }
  }
})

test('prefixInternalUrls puts the suffix in front of every internal url, at any depth, and of docsetVersions', () => {
  const out = prefixInternalUrls(shard(), '/genai')
  const v = out.genai.plugin[25]
  assert.deepEqual(v.docsetVersions.map((d) => d.url), ['/genai/plugin/25/', '/genai/plugin/5/'])
  assert.equal(v.items[0].url, '/genai/plugin/25/')
  assert.equal(v.items[1].url, '/genai/plugin/25/embeddings/#intro')
  assert.equal(v.items[2].items[0].url, '/genai/plugin/25/nested/')
})

test('prefixInternalUrls leaves external urls, protocol-relative urls and items without a url alone', () => {
  const v = prefixInternalUrls(shard(), '/genai').genai.plugin[25]
  assert.equal(v.items[3].url, 'https://neo4j.com/')
  assert.equal(v.items[4].url, '//cdn.example.com/x')
  assert.equal('url' in v.items[5], false)
  assert.equal(v.title, 'Neo4j GenAI Plugin')
  assert.equal(v.tabIndex, 20)
})

test('prefixInternalUrls does not change its input', () => {
  const input = shard()
  prefixInternalUrls(input, '/genai')
  assert.deepEqual(input, shard())
})

test('prefixInternalUrls with no suffix returns the input as it is', () => {
  const input = shard()
  assert.equal(prefixInternalUrls(input, ''), input)
})

test('pdfNamePrefix is the suffix without its leading slash, slashes as -, and a - after it', () => {
  assert.equal(pdfNamePrefix('/genai'), 'genai-')
  assert.equal(pdfNamePrefix('/a/b'), 'a-b-')
  assert.equal(pdfNamePrefix(''), '')
  assert.equal(pdfNamePrefix(undefined), '')
})
