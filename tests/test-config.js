const fs = require('fs')
const os = require('os')
const path = require('path')
const { pathToFileURL } = require('url')
const sinon = require('sinon')
const t = require('tap')

const dotenv = require('../lib/main')

// the message depends on the platform, e.g. Windows reports the resolved path
function readFileErrorMessage (filePath) {
  try {
    fs.readFileSync(filePath)
  } catch (e) {
    return e.message
  }
}

let errorStub

t.beforeEach(() => {
  errorStub = null
  delete process.env.BASIC // reset
})

t.afterEach(() => {
  if (errorStub) errorStub.restore()
  delete process.env.DOTENV_CONFIG_ENCODING
  delete process.env.DOTENV_CONFIG_PATH
  delete process.env.DOTENV_CONFIG_QUIET
  delete process.env.DOTENV_CONFIG_DEBUG
  delete process.env.DOTENV_CONFIG_OVERRIDE
  delete process.env.DOTENV_CONFIG_FAST
})

t.test('uses DOTENV_CONFIG_* values as config defaults', ct => {
  process.env.DOTENV_CONFIG_PATH = 'tests/.env.local'
  process.env.DOTENV_CONFIG_QUIET = 'true'
  process.env.DOTENV_CONFIG_OVERRIDE = 'true'
  const processEnv = { BASIC: 'existing' }
  errorStub = sinon.stub(console, 'error')

  dotenv.config({ processEnv })

  ct.equal(processEnv.BASIC, 'local_basic')
  ct.ok(errorStub.notCalled)
  ct.end()
})

t.test('config options override DOTENV_CONFIG_* defaults', ct => {
  process.env.DOTENV_CONFIG_PATH = 'tests/.env.local'
  process.env.DOTENV_CONFIG_QUIET = 'true'
  process.env.DOTENV_CONFIG_OVERRIDE = 'true'
  const processEnv = { BASIC: 'existing' }
  errorStub = sinon.stub(console, 'error')

  dotenv.config({ path: 'tests/.env', quiet: false, override: false, processEnv })

  ct.equal(processEnv.BASIC, 'existing')
  ct.ok(errorStub.called)
  ct.end()
})

t.test('undefined options do not override DOTENV_CONFIG_* defaults', ct => {
  process.env.DOTENV_CONFIG_PATH = 'tests/.env.local'
  process.env.DOTENV_CONFIG_QUIET = 'true'
  const processEnv = {}
  errorStub = sinon.stub(console, 'error')

  dotenv.config({ path: undefined, quiet: undefined, processEnv })

  ct.equal(processEnv.BASIC, 'local_basic')
  ct.ok(errorStub.notCalled)
  ct.end()
})

t.test('null options use environment defaults', ct => {
  process.env.DOTENV_CONFIG_PATH = 'tests/.env.local'
  process.env.DOTENV_CONFIG_QUIET = 'true'
  errorStub = sinon.stub(console, 'error')

  const result = dotenv.config(null)

  ct.equal(result.error, undefined)
  ct.equal(result.parsed.BASIC, 'local_basic')
  ct.equal(process.env.BASIC, 'local_basic')
  ct.ok(errorStub.notCalled)
  ct.end()
})

t.test('takes string for path option', ct => {
  const testPath = 'tests/.env'
  const env = dotenv.config({ path: testPath })

  ct.equal(env.parsed.BASIC, 'basic')
  ct.equal(process.env.BASIC, 'basic')

  ct.end()
})

t.test('takes array for path option', ct => {
  const testPath = ['tests/.env']
  const env = dotenv.config({ path: testPath })

  ct.equal(env.parsed.BASIC, 'basic')
  ct.equal(process.env.BASIC, 'basic')

  ct.end()
})

t.test('takes two or more files in the array for path option', ct => {
  const testPath = ['tests/.env.local', 'tests/.env']
  const env = dotenv.config({ path: testPath })

  ct.equal(env.parsed.BASIC, 'local_basic')
  ct.equal(process.env.BASIC, 'local_basic')

  ct.end()
})

t.test('sets values from both .env.local and .env. first file key wins.', ct => {
  delete process.env.SINGLE_QUOTES

  const testPath = ['tests/.env.local', 'tests/.env']
  const env = dotenv.config({ path: testPath })

  // in both files - first file wins (.env.local)
  ct.equal(env.parsed.BASIC, 'local_basic')
  ct.equal(process.env.BASIC, 'local_basic')

  // in .env.local only
  ct.equal(env.parsed.LOCAL, 'local')
  ct.equal(process.env.LOCAL, 'local')

  // in .env only
  ct.equal(env.parsed.SINGLE_QUOTES, 'single_quotes')
  ct.equal(process.env.SINGLE_QUOTES, 'single_quotes')

  ct.end()
})

t.test('sets values from both .env.local and .env. but none is used as value existed in process.env.', ct => {
  const testPath = ['tests/.env.local', 'tests/.env']
  process.env.BASIC = 'existing'

  const env = dotenv.config({ path: testPath })

  // does not override process.env
  ct.equal(env.parsed.BASIC, 'local_basic')
  ct.equal(process.env.BASIC, 'existing')

  ct.end()
})

t.test('takes URL for path option', ct => {
  const envPath = path.resolve(__dirname, '.env')
  const fileUrl = pathToFileURL(envPath)
  errorStub = sinon.stub(console, 'error')

  const env = dotenv.config({ path: fileUrl })

  ct.equal(env.parsed.BASIC, 'basic')
  ct.equal(process.env.BASIC, 'basic')
  ct.equal(env.error, undefined)
  ct.ok(errorStub.calledWithMatch(`from ${path.relative(process.cwd(), envPath)}`))

  ct.end()
})

t.test('logs decoded file URL paths in debug mode', ct => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dotenv-url-'))
  ct.teardown(() => fs.rmSync(dir, { recursive: true, force: true }))
  const envPath = path.join(dir, 'with space %.env')
  fs.writeFileSync(envPath, 'URL_VALUE=loaded\n')
  errorStub = sinon.stub(console, 'error')

  const env = dotenv.config({ path: pathToFileURL(envPath), processEnv: {}, debug: true })

  ct.equal(env.parsed.URL_VALUE, 'loaded')
  ct.equal(env.error, undefined)
  ct.ok(errorStub.calledWithMatch(`from ${path.relative(process.cwd(), envPath)}`))
  ct.end()
})

t.test('preserves file read errors for URL paths', ct => {
  errorStub = sinon.stub(console, 'error')
  const envPath = path.resolve(__dirname, 'missing-url.env')
  const fileUrl = pathToFileURL(envPath)

  const env = dotenv.config({ path: fileUrl, processEnv: {} })

  ct.equal(env.error.code, 'ENOENT')
  ct.equal(env.error.message, readFileErrorMessage(fileUrl))
  // The missing file is not listed as a source in the injection message.
  ct.ok(errorStub.calledWithMatch('◇ injected env (0)'))
  ct.notOk(errorStub.calledWithMatch(`from ${path.relative(process.cwd(), envPath)}`))
  ct.end()
})

t.test('takes option for path along with home directory char ~', ct => {
  const readFileSyncStub = sinon.stub(fs, 'readFileSync').returns('test=foo')
  const mockedHomedir = '/Users/dummy'
  const homedirStub = sinon.stub(os, 'homedir').returns(mockedHomedir)
  const testPath = '~/.env'
  dotenv.config({ path: testPath })

  ct.equal(readFileSyncStub.args[0][0], path.join(mockedHomedir, '.env'))
  ct.ok(homedirStub.called)

  homedirStub.restore()
  readFileSyncStub.restore()
  ct.end()
})

t.test('expands home directory paths in the path array', ct => {
  const readFileSyncStub = sinon.stub(fs, 'readFileSync').returns('FROM_HOME=home')
  const mockedHomedir = '/Users/dummy'
  const homedirStub = sinon.stub(os, 'homedir').returns(mockedHomedir)

  const processEnv = {}
  const result = dotenv.config({ path: ['~/.env'], processEnv, quiet: true })

  ct.equal(result.parsed.FROM_HOME, 'home')
  ct.equal(processEnv.FROM_HOME, 'home')
  ct.equal(readFileSyncStub.firstCall.args[0], path.join(mockedHomedir, '.env'))
  ct.ok(homedirStub.calledOnce)

  homedirStub.restore()
  readFileSyncStub.restore()
  ct.end()
})

t.test('takes option for encoding', ct => {
  const readFileSyncStub = sinon.stub(fs, 'readFileSync').returns('test=foo')

  const testEncoding = 'latin1'
  dotenv.config({ encoding: testEncoding })
  ct.equal(readFileSyncStub.args[0][1].encoding, testEncoding)

  readFileSyncStub.restore()
  ct.end()
})

t.test('takes option for debug', ct => {
  errorStub = sinon.stub(console, 'error')

  dotenv.config({ debug: 'true' })
  ct.ok(errorStub.calledWithMatch(/^┆ /))

  ct.end()
})

t.test('reads path with encoding, parsing output to process.env', ct => {
  const readFileSyncStub = sinon.stub(fs, 'readFileSync').returns('BASIC=basic')
  const parseStub = sinon.stub(dotenv, 'parse').returns({ BASIC: 'basic' })

  const res = dotenv.config()

  ct.same(res.parsed, { BASIC: 'basic' })
  ct.equal(readFileSyncStub.callCount, 1)

  readFileSyncStub.restore()
  parseStub.restore()

  ct.end()
})

t.test('does not write over keys already in process.env', ct => {
  const testPath = 'tests/.env'
  const existing = 'bar'
  process.env.BASIC = existing
  const env = dotenv.config({ path: testPath })

  ct.equal(env.parsed.BASIC, 'basic')
  ct.equal(process.env.BASIC, existing)

  ct.end()
})

t.test('does write over keys already in process.env if override turned on', ct => {
  const testPath = 'tests/.env'
  const existing = 'bar'
  process.env.BASIC = existing
  const env = dotenv.config({ path: testPath, override: true })

  ct.equal(env.parsed.BASIC, 'basic')
  ct.equal(process.env.BASIC, 'basic')

  ct.end()
})

t.test('does not write over keys already in process.env if the key has a falsy value', ct => {
  const testPath = 'tests/.env'
  const existing = ''
  process.env.BASIC = existing
  const env = dotenv.config({ path: testPath })

  ct.equal(env.parsed.BASIC, 'basic')
  ct.equal(process.env.BASIC, '')

  ct.end()
})

t.test('does write over keys already in process.env if the key has a falsy value but override is set to true', ct => {
  const testPath = 'tests/.env'
  const existing = ''
  process.env.BASIC = existing
  const env = dotenv.config({ path: testPath, override: true })

  ct.equal(env.parsed.BASIC, 'basic')
  ct.equal(process.env.BASIC, 'basic')
  ct.end()
})

t.test('can write to a different object rather than process.env', ct => {
  const testPath = 'tests/.env'
  process.env.BASIC = 'other' // reset process.env

  const myObject = {}
  const env = dotenv.config({ path: testPath, processEnv: myObject })

  ct.equal(env.parsed.BASIC, 'basic')
  console.log('logging', process.env.BASIC)
  ct.equal(process.env.BASIC, 'other')
  ct.equal(myObject.BASIC, 'basic')

  ct.end()
})

t.test('returns parsed object', ct => {
  const testPath = 'tests/.env'
  const env = dotenv.config({ path: testPath })

  ct.notOk(env.error)
  ct.equal(env.parsed.BASIC, 'basic')

  ct.end()
})

t.test('returns any errors thrown from reading file or parsing', ct => {
  const readFileSyncStub = sinon.stub(fs, 'readFileSync').returns('test=foo')

  readFileSyncStub.throws()
  const env = dotenv.config()

  ct.type(env.error, Error)

  readFileSyncStub.restore()

  ct.end()
})

t.test('logs any errors thrown from reading file or parsing when in debug mode', ct => {
  ct.plan(2)

  errorStub = sinon.stub(console, 'error')
  const readFileSyncStub = sinon.stub(fs, 'readFileSync').returns('test=foo')

  readFileSyncStub.throws()
  const env = dotenv.config({ debug: true })

  ct.ok(errorStub.calledWithMatch(/^┆ /))
  ct.type(env.error, Error)

  readFileSyncStub.restore()
})

t.test('logs any errors parsing when in debug and override mode', ct => {
  ct.plan(1)

  errorStub = sinon.stub(console, 'error')

  dotenv.config({ debug: true, override: true })

  ct.ok(errorStub.calledWithMatch(/^┆ /))
})

t.test('deals with file:// path', ct => {
  errorStub = sinon.stub(console, 'error')

  const testPath = 'file:///tests/.env'
  const env = dotenv.config({ path: testPath })

  ct.equal(env.parsed.BASIC, undefined)
  ct.equal(process.env.BASIC, undefined)
  ct.equal(env.error.message, readFileErrorMessage(testPath))

  ct.ok(errorStub.called)

  ct.end()
})

t.test('deals with file:// path and debug true', ct => {
  errorStub = sinon.stub(console, 'error')

  const testPath = 'file:///tests/.env'
  const env = dotenv.config({ path: testPath, debug: true })

  ct.equal(env.parsed.BASIC, undefined)
  ct.equal(process.env.BASIC, undefined)
  ct.equal(env.error.message, readFileErrorMessage(testPath))

  ct.ok(errorStub.calledWithMatch(/^┆ /))

  ct.end()
})

t.test('path.relative fails somehow', ct => {
  errorStub = sinon.stub(console, 'error')
  const pathRelativeStub = sinon.stub(path, 'relative').throws(new Error('fail'))

  const testPath = 'file:///tests/.env'
  const env = dotenv.config({ path: testPath, debug: true })

  ct.equal(env.parsed.BASIC, undefined)
  ct.equal(process.env.BASIC, undefined)
  ct.equal(env.error.message, 'fail')

  ct.ok(errorStub.calledWithMatch(/^┆ /))

  pathRelativeStub.restore()

  ct.end()
})

t.test('displays the injected env message without tips', ct => {
  ct.plan(1)
  errorStub = sinon.stub(console, 'error')
  const testPath = 'tests/.env'

  dotenv.config({ path: testPath })

  const shortPath = path.join('tests', '.env').replace(/[\\.]/g, '\\$&')
  ct.match(errorStub.firstCall.args[0], new RegExp(`^◇ injected env \\(\\d+\\) from ${shortPath}$`))
  ct.end()
})

t.test('injected env message only lists files that were loaded', ct => {
  ct.plan(3)
  errorStub = sinon.stub(console, 'error')

  const result = dotenv.config({
    path: ['tests/.env.missing', 'tests/.env'],
    processEnv: {},
    quiet: false
  })

  ct.equal(result.error.code, 'ENOENT')
  const shortPath = path.join('tests', '.env').replace(/[\\]/g, '\\\\')
  ct.match(errorStub.firstCall.args[0], new RegExp(`^◇ injected env \\(\\d+\\) from ${shortPath}$`))
  ct.notMatch(errorStub.firstCall.args[0], /\.env\.missing/)
  ct.end()
})

t.test('injected env message omits source list when no file was loaded', ct => {
  ct.plan(2)
  errorStub = sinon.stub(console, 'error')

  const result = dotenv.config({
    path: ['tests/.env.missing'],
    processEnv: {},
    quiet: false
  })

  ct.equal(result.error.code, 'ENOENT')
  ct.equal(errorStub.firstCall.args[0], '◇ injected env (0)')
  ct.end()
})

t.test('logs when no path is set', ct => {
  ct.plan(1)

  errorStub = sinon.stub(console, 'error')

  dotenv.config()
  ct.ok(errorStub.called)
})

t.test('does log by default', ct => {
  ct.plan(1)

  const testPath = 'tests/.env'
  errorStub = sinon.stub(console, 'error')

  dotenv.config({ path: testPath })
  ct.ok(errorStub.called)
})

t.test('does not log if quiet flag passed true', ct => {
  ct.plan(1)

  const testPath = 'tests/.env'
  errorStub = sinon.stub(console, 'error')

  dotenv.config({ path: testPath, quiet: true })
  ct.ok(errorStub.notCalled)
})

t.test('does log if quiet flag false', ct => {
  ct.plan(1)

  const testPath = 'tests/.env'
  errorStub = sinon.stub(console, 'error')

  dotenv.config({ path: testPath, quiet: false })
  ct.ok(errorStub.called)
})

t.test('does log if quiet flag present and undefined/null', ct => {
  ct.plan(1)

  const testPath = 'tests/.env'
  errorStub = sinon.stub(console, 'error')

  dotenv.config({ path: testPath, quiet: undefined })
  ct.ok(errorStub.called)
})

t.test('logs if debug set', ct => {
  ct.plan(1)

  const testPath = 'tests/.env'
  errorStub = sinon.stub(console, 'error')

  dotenv.config({ path: testPath, debug: true })
  ct.ok(errorStub.calledWithMatch(/^┆ /))
})

t.test('config treats encrypted values as ordinary strings', ct => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dotenv-literal-'))
  const envPath = path.join(dir, '.env')
  fs.writeFileSync(envPath, 'HELLO="encrypted:abc123"\n')
  errorStub = sinon.stub(console, 'error')

  const processEnv = {}
  const result = dotenv.config({ path: envPath, processEnv, quiet: true })

  ct.equal(processEnv.HELLO, 'encrypted:abc123')
  ct.equal(result.parsed.HELLO, 'encrypted:abc123')
  ct.ok(errorStub.notCalled)

  fs.rmSync(dir, { recursive: true, force: true })
  ct.end()
})
