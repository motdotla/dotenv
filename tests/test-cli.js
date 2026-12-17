const cp = require('child_process')
const path = require('path')
const t = require('tap')

function run (args, env = process.env) {
  return cp.spawnSync(process.execPath, ['dist/cli.cjs', 'run', ...args], {
    cwd: path.resolve(__dirname, '..'),
    encoding: 'utf8',
    env
  })
}

for (const separator of [[], ['--']]) {
  t.test(`runs a command ${separator.length ? 'with' : 'without'} -- and forwards its options`, ct => {
    const args = ['--help', '-q', '--quiet', '--debug', '--override', '--fast', '-f', 'child.env', '--file=child1.env,child2.env', '--', 'tail']
    const script = 'console.log(JSON.stringify({ basic: process.env.BASIC, args: process.argv.slice(1) }))'
    const result = run([
      separator.length ? '--quiet' : '-q', '--override', '-f', 'tests/.env', ...separator,
      process.execPath, '-e', script, '--', ...args
    ])
    ct.equal(result.status, 0, result.stderr)
    ct.equal(result.stdout, JSON.stringify({ basic: 'basic', args }) + '\n')
    ct.equal(result.stderr, '')
    ct.end()
  })

  t.test(`preserves child exit code ${separator.length ? 'with' : 'without'} --`, ct => {
    const result = run(['--quiet', ...separator, process.execPath, '-e', 'process.exit(42)'])
    ct.equal(result.status, 42)
    ct.end()
  })
}

t.test('rejects unknown dotenv options before the command', ct => {
  const result = run(['--unknown', process.execPath, '-e', 'process.exit(42)'])
  ct.equal(result.status, 1)
  ct.equal(result.stdout, '')
  ct.match(result.stderr, /unknown option: --unknown/)
  ct.match(result.stderr, /Usage: dotenv run/)
  ct.end()
})

t.test('requires a command and a value for -f', ct => {
  for (const args of [[], ['--'], ['--quiet'], ['-f'], ['-f', '--']]) {
    ct.equal(run(args).status, 1, JSON.stringify(args))
  }
  ct.end()
})

t.test('help before the command still shows dotenv help', ct => {
  const result = run(['--help'])
  ct.equal(result.status, 0)
  ct.match(result.stdout, /Usage: dotenv run/)
  ct.equal(result.stderr, '')
  ct.end()
})

for (const testCase of [
  { name: 'an existing environment variable', files: { '.env': 'BASIC=file\n' }, diagnostic: /"BASIC" is already defined and was NOT overwritten/ },
  { name: 'a missing default file', files: {}, diagnostic: /failed to load \.env/ }
]) {
  t.test(`CLI debug logging for ${testCase.name} goes to stderr`, ct => {
    const cwd = ct.testdir(testCase.files)
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.toUpperCase().startsWith('DOTENV_')))
    const result = cp.spawnSync(process.execPath, [
      path.resolve(__dirname, '../dist/cli.cjs'), 'run', '--debug', '--quiet',
      process.execPath, '-e', 'console.log(JSON.stringify({ basic: process.env.BASIC }))'
    ], { cwd, encoding: 'utf8', env: { ...env, BASIC: 'original' } })

    ct.equal(result.status, 0, result.stderr)
    ct.equal(result.stdout, '{"basic":"original"}\n')
    ct.match(result.stderr, testCase.diagnostic)
    ct.end()
  })
}

const fileSelections = [
  ['-f', 'tests/.env.local,tests/.env'],
  ['--file', 'tests/.env.local,tests/.env'],
  ['-f=tests/.env.local,tests/.env'],
  ['--file=tests/.env.local,tests/.env'],
  ['-f', 'tests/.env.local', '--file', 'tests/.env'],
  ['--file=tests/.env.local', '-f=tests/.env'],
  ['--file', ' , tests/.env.local, , tests/.env, ']
]

for (const flags of fileSelections) {
  t.test(`loads files in order: ${flags.join(' ')}`, ct => {
    const env = { ...process.env, DOTENV_OVERRIDE: 'false', DOTENV_DEBUG: 'false' }
    delete env.BASIC
    for (const override of [false, true]) {
      const result = run([
        '-q', ...flags, ...(override ? ['--override'] : []),
        process.execPath, '-e', 'console.log(process.env.BASIC)'
      ], env)
      ct.equal(result.status, 0, result.stderr)
      ct.equal(result.stdout, (override ? 'basic' : 'local_basic') + '\n')
      ct.equal(result.stderr, '')
    }
    ct.end()
  })
}

t.test('file flags reject missing or empty lists', ct => {
  for (const flags of [['--file'], ['--file', '--'], ['--file='], ['-f='], ['-f', ', ,'], ['--file', '  ']]) {
    const result = run(flags)
    ct.equal(result.status, 1)
    ct.match(result.stderr, /requires a path/)
  }
  ct.end()
})

t.test('empty path environment variables load the default .env like config()', ct => {
  const cwd = ct.testdir({ '.env': 'BASIC=default_basic\n' })
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.toUpperCase().startsWith('DOTENV_')))
  delete env.BASIC
  for (const name of ['DOTENV_PATH', 'DOTENV_CONFIG_PATH']) {
    const result = cp.spawnSync(process.execPath, [
      path.resolve(__dirname, '../dist/cli.cjs'), 'run', '-q',
      process.execPath, '-e', 'console.log(process.env.BASIC)'
    ], { cwd, encoding: 'utf8', env: { ...env, [name]: '' } })

    ct.equal(result.status, 0, `${name}: ${result.stderr}`)
    ct.equal(result.stdout, 'default_basic\n', `${name}: loads .env`)
    ct.equal(result.stderr, '', `${name}: no error`)
  }
  ct.end()
})

t.test('does not expand ~ when it starts a file name', ct => {
  const dir = ct.testdir({
    cwd: { '~x.env': 'BASIC=cwd\n' },
    home: { 'x.env': 'BASIC=home\n' }
  })
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.toUpperCase().startsWith('DOTENV_')))
  delete env.BASIC
  const home = path.join(dir, 'home')
  const result = cp.spawnSync(process.execPath, [
    path.resolve(__dirname, '../dist/cli.cjs'), 'run', '-q', '-f', '~x.env',
    process.execPath, '-e', 'console.log(process.env.BASIC)'
  ], { cwd: path.join(dir, 'cwd'), encoding: 'utf8', env: { ...env, HOME: home, USERPROFILE: home } })

  ct.equal(result.status, 0, result.stderr)
  ct.equal(result.stdout, 'cwd\n')
  ct.end()
})

t.test('preserves spaces, quotes, empty arguments, and shell metacharacters', ct => {
  const args = ['two words', 'a"quote', '', 'trailing\\', 'a&b', 'x|y', '<input>', '%PATH%', '!name!', '(value)', '^caret']
  const result = run([
    '-q', process.execPath, '-e', 'console.log(JSON.stringify(process.argv.slice(1)))', '--', ...args
  ])
  ct.equal(result.status, 0, result.stderr)
  ct.equal(result.stdout, JSON.stringify(args) + '\n')
  ct.equal(result.stderr, '')
  ct.end()
})

t.test('Windows resolves executables and batch shims with spaces in their paths', { skip: process.platform !== 'win32' }, ct => {
  const fs = require('fs')
  const os = require('os')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dotenv windows '))
  ct.teardown(() => fs.rmSync(dir, { recursive: true, force: true }))
  const bin = path.join(dir, 'node_modules', '.bin')
  fs.mkdirSync(bin, { recursive: true })
  const script = path.join(dir, 'print args.cjs')
  fs.writeFileSync(script, 'console.log(JSON.stringify(process.argv.slice(2)))')
  const batch = `@echo off\r\n"${process.execPath}" "${script}" %*\r\n`
  // npm's command shims contain a command chain, requiring a second escape pass.
  const shim = `@echo off\r\nsetlocal\r\nendlocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "${process.execPath}" "${script}" %*\r\n`
  fs.writeFileSync(path.join(bin, 'probe.cmd'), shim)
  fs.writeFileSync(path.join(dir, 'probe.bat'), batch)
  fs.writeFileSync(path.join(dir, 'plain.cmd'), batch)
  const env = { ...process.env }
  for (const key of Object.keys(env)) {
    if (key.toUpperCase() === 'PATH') delete env[key]
  }
  env.Path = bin
  env.PATHEXT = '.COM;.EXE;.BAT;.CMD'
  const args = ['two words', 'a"quote', '', 'trailing\\', 'a&b', 'x|y', '(value)']
  for (const command of ['probe', path.join(bin, 'probe.cmd'), path.join(dir, 'probe.bat'), path.join(dir, 'plain.cmd')]) {
    const result = run(['-q', command, ...args], env)
    ct.equal(result.status, 0, `${command}: ${result.stderr}`)
    ct.equal(result.stdout, JSON.stringify(args) + '\n', `${command}: preserves arguments`)
    ct.equal(result.stderr, '', `${command}: no shell errors`)
  }
  const native = path.join(dir, 'node copy.exe')
  fs.copyFileSync(process.execPath, native)
  const result = run(['-q', native, script, ...args], env)
  ct.equal(result.status, 0, result.stderr)
  ct.equal(result.stdout, JSON.stringify(args) + '\n')
  ct.equal(result.stderr, '')
  ct.end()
})

for (const testCase of [
  { name: 'quiet from .env', file: 'DOTENV_QUIET=true\n', quiet: true },
  { name: 'legacy quiet from .env', file: 'DOTENV_CONFIG_QUIET=1\n', quiet: true },
  { name: 'false from .env', file: 'DOTENV_QUIET=false\n', quiet: false },
  { name: 'no quiet setting', file: '', quiet: false },
  { name: 'shell false before file true', file: 'DOTENV_QUIET=true\n', env: { DOTENV_QUIET: 'false' }, quiet: false },
  { name: 'legacy shell false before file true', file: 'DOTENV_QUIET=true\n', env: { DOTENV_CONFIG_QUIET: 'false' }, quiet: false },
  { name: 'shell false with override', file: 'DOTENV_QUIET=true\n', env: { DOTENV_QUIET: 'false' }, flags: ['--override'], quiet: false },
  { name: 'flag before shell and file false', file: 'DOTENV_QUIET=false\n', env: { DOTENV_QUIET: 'false' }, flags: ['--quiet'], quiet: true }
]) {
  t.test(`CLI startup logging respects ${testCase.name}`, ct => {
    const cwd = ct.testdir({ '.env': testCase.file })
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.toUpperCase().startsWith('DOTENV_')))
    const result = cp.spawnSync(process.execPath, [
      path.resolve(__dirname, '../dist/cli.cjs'), 'run', ...(testCase.flags || []),
      process.execPath, '-e', 'console.log("child ran")'
    ], { cwd, encoding: 'utf8', env: { ...env, ...testCase.env } })

    ct.equal(result.status, 0, result.stderr)
    ct.equal(result.stdout, 'child ran\n', 'runs the child normally')
    if (testCase.quiet) {
      ct.equal(result.stderr, '', 'suppresses the first startup message')
    } else {
      ct.match(result.stderr, /injected env \(\d+\) from \.env/, 'keeps the startup message enabled')
    }
    ct.end()
  })
}
