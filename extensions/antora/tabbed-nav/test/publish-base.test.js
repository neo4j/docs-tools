'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { pdfNamePrefix, prefixInternalUrls, publishSuffix, relativizeInternalUrls } = require('../publish-base')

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

// The page template puts the site path (the path of the --url of the build, which ends with the base path) in
// front of the url of a nav item, and the browser resolves the result. Whatever it is, it has to end up at the
// docs root plus the url of tabs.json.
const resolveLikeTheTemplate = (sitePath, url) => new URL(sitePath + url, 'https://dev.example').pathname

test('relativizeInternalUrls makes the urls of tabs.json resolve to where they are, for the docset itself and for others', () => {
  const sitePath = '/docs/sandbox/restructure/docs/genai'
  const docsRoot = '/docs/sandbox/restructure/docs'
  const tabs = {
    genai: {
      plugin: { 25: { docsetVersions: [{ version: '25', url: '/genai/plugin/25/' }], items: [{ url: '/genai/plugin/25/', urlType: 'internal' }, { url: '/genai/plugin/25/embeddings/', urlType: 'internal' }] } },
      'graph-data-science': { 2026.11: { items: [{ url: '/graph-data-science/2026.11/', urlType: 'internal' }, { url: '/graph-data-science/2026.11/ai/', urlType: 'internal' }] } }
    }
  }
  const out = relativizeInternalUrls(tabs, '/genai')
  const resolved = (component, version) => [...out.genai[component][version].items.map((i) => i.url), ...(out.genai[component][version].docsetVersions || []).map((d) => d.url)]
  assert.deepEqual(resolved('plugin', 25).map((u) => resolveLikeTheTemplate(sitePath, u)), [
    `${docsRoot}/genai/plugin/25/`, `${docsRoot}/genai/plugin/25/embeddings/`, `${docsRoot}/genai/plugin/25/`])
  assert.deepEqual(resolved('graph-data-science', 2026.11).map((u) => resolveLikeTheTemplate(sitePath, u)), [
    `${docsRoot}/graph-data-science/2026.11/`, `${docsRoot}/graph-data-science/2026.11/ai/`])
  assert.equal(out.genai.plugin[25].items[0].url, '/plugin/25/', 'the url of the docset itself is what the page url is, so the current page is found')
})

test('relativizeInternalUrls goes up once for each segment of a longer base path', () => {
  const out = relativizeInternalUrls({ items: [{ url: '/a/b/plugin/25/', urlType: 'internal' }, { url: '/cypher/25/', urlType: 'internal' }] }, '/a/b')
  assert.equal(out.items[0].url, '/plugin/25/')
  assert.equal(out.items[1].url, '/../../cypher/25/')
  assert.equal(resolveLikeTheTemplate('/docs/a/b', out.items[1].url), '/docs/cypher/25/')
})

test('relativizeInternalUrls leaves external urls and urls that are not paths alone, does not change its input, and does nothing without a suffix', () => {
  const input = { items: [{ url: 'https://neo4j.com/x', urlType: 'external' }, { url: '//cdn.example/x', urlType: 'external' }, { content: 'No url' }, { url: '/genai', urlType: 'internal' }] }
  const copy = JSON.parse(JSON.stringify(input))
  const out = relativizeInternalUrls(input, '/genai')
  assert.deepEqual(input, copy)
  assert.equal(out.items[0].url, 'https://neo4j.com/x')
  assert.equal(out.items[1].url, '//cdn.example/x')
  assert.equal('url' in out.items[2], false)
  assert.equal(out.items[3].url, '/')
  assert.equal(relativizeInternalUrls(input, ''), input)
})

test('prefixing for tabs.json and relativizing for the pages undo each other for the urls of the docset itself', () => {
  const own = { items: [{ url: '/plugin/25/embeddings/', urlType: 'internal' }] }
  assert.deepEqual(relativizeInternalUrls(prefixInternalUrls(own, '/genai'), '/genai'), own)
})
