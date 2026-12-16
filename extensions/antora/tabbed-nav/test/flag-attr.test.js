'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { isFlagAttrOn } = require('../index')

test('a flag attribute that is not set is off', () => {
  assert.equal(isFlagAttrOn(undefined), false)
})

test('a flag attribute set to false is off, as the boolean or as text', () => {
  assert.equal(isFlagAttrOn(false), false)
  assert.equal(isFlagAttrOn('false'), false)
  assert.equal(isFlagAttrOn('False'), false)
  assert.equal(isFlagAttrOn(' false '), false)
})

test('a flag attribute that is empty, true or any other value is on', () => {
  assert.equal(isFlagAttrOn(''), true)
  assert.equal(isFlagAttrOn(true), true)
  assert.equal(isFlagAttrOn('true'), true)
  assert.equal(isFlagAttrOn(null), true)
  assert.equal(isFlagAttrOn('yes'), true)
})
