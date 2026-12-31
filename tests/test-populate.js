const fs = require('fs')

const sinon = require('sinon')
const t = require('tap')

const dotenv = require('../lib/main')

const mockParseResponse = { test: 'foo' }
let readFileSyncStub
let parseStub

t.beforeEach(() => {
  readFileSyncStub = sinon.stub(fs, 'readFileSync').returns('test=foo')
  parseStub = sinon.stub(dotenv, 'parse').returns(mockParseResponse)
})

t.afterEach(() => {
  readFileSyncStub.restore()
  parseStub.restore()
})

t.test('takes processEnv and check if all keys applied to processEnv', ct => {
  ct.plan(1)

  const parsed = { test: 1, home: 2 }
  const processEnv = {}

  dotenv.populate(processEnv, parsed)

  ct.same(parsed, processEnv)
})

t.test('preserves undefined input values in the target and returned object', ct => {
  for (const processEnv of [{}, { OPTIONAL: 'existing' }]) {
    const populated = dotenv.populate(processEnv, { OPTIONAL: undefined }, { override: true })

    ct.same(processEnv, { OPTIONAL: undefined })
    ct.same(populated, { OPTIONAL: undefined })
    ct.ok(Object.prototype.hasOwnProperty.call(processEnv, 'OPTIONAL'))
    ct.ok(Object.prototype.hasOwnProperty.call(populated, 'OPTIONAL'))
  }
  ct.end()
})

t.test('does not write over keys already in processEnv', ct => {
  ct.plan(1)

  const existing = 'bar'
  const parsed = { test: 'test' }
  process.env.test = existing

  // 'test' returned as value in `beforeEach`. should keep this 'bar'
  dotenv.populate(process.env, parsed)

  ct.equal(process.env.test, existing)
})

t.test('does write over keys already in processEnv if override turned on', ct => {
  ct.plan(1)

  const existing = 'bar'
  const parsed = { test: 'test' }
  process.env.test = existing

  // 'test' returned as value in `beforeEach`. should change this 'bar' to 'test'
  dotenv.populate(process.env, parsed, { override: true })

  ct.equal(process.env.test, parsed.test)
})

t.test('does not write over keys already in processEnv if override is the string false', ct => {
  ct.plan(1)

  const processEnv = { test: 'bar' }
  const parsed = { test: 'test' }

  dotenv.populate(processEnv, parsed, { override: 'false' })

  ct.equal(processEnv.test, 'bar')
})

t.test('does not log when debug is the string false', ct => {
  ct.plan(1)

  const errorStub = sinon.stub(console, 'error')

  const processEnv = { test: 'bar' }
  const parsed = { test: 'test' }

  dotenv.populate(processEnv, parsed, { debug: 'false' })

  ct.notOk(errorStub.called)

  errorStub.restore()
})

t.test('logs any errors populating when in debug mode but override turned off', ct => {
  ct.plan(2)

  const errorStub = sinon.stub(console, 'error')

  const parsed = { test: false }
  process.env.test = true

  dotenv.populate(process.env, parsed, { debug: true })

  ct.not(process.env.test, parsed.test)
  ct.ok(errorStub.calledWithMatch(/is already defined/))

  errorStub.restore()
})

t.test('logs populating when debug mode and override turned on', ct => {
  ct.plan(1)

  const errorStub = sinon.stub(console, 'error')

  const parsed = { test: false }
  process.env.test = true

  dotenv.populate(process.env, parsed, { debug: true, override: true })

  ct.ok(errorStub.calledWithMatch(/is already defined/))

  errorStub.restore()
})

t.test('returns any errors thrown on passing not json type', ct => {
  ct.plan(1)

  try {
    dotenv.populate(process.env, '')
  } catch (e) {
    ct.equal(e.message, 'OBJECT_REQUIRED: Please check the processEnv argument being passed to populate')
  }
})

t.test('throws OBJECT_REQUIRED instead of TypeError when parsed is null', ct => {
  ct.plan(1)

  try {
    dotenv.populate(process.env, null)
  } catch (e) {
    ct.equal(e.code, 'OBJECT_REQUIRED')
  }
})

t.test('throws OBJECT_REQUIRED instead of TypeError when processEnv is null', ct => {
  ct.plan(1)

  try {
    dotenv.populate(null, { test: 'foo' })
  } catch (e) {
    ct.equal(e.code, 'OBJECT_REQUIRED')
  }
})

t.test('keeps a __proto__ key in the target and returned object', ct => {
  const processEnv = {}
  const populated = dotenv.populate(processEnv, JSON.parse('{"__proto__":"keep","A":"1"}'))

  ct.same(Object.keys(processEnv), ['__proto__', 'A'])
  ct.equal(processEnv.__proto__, 'keep')
  ct.same(Object.keys(populated), ['__proto__', 'A'])
  ct.equal(populated.__proto__, 'keep')
  ct.equal(Object.getPrototypeOf(processEnv), Object.prototype)
  ct.end()
})
