'use strict';
// Run with the chosen Node executable from the extracted Blinkpress directory.
// The server starts separately after these setup processes have exited.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');

const windows = process.platform === 'win32';
const nodeBin = path.dirname(process.execPath);
const npmCli = path.resolve(nodeBin, windows ? '.' : '../lib', 'node_modules/npm/bin/npm-cli.js');
const work = __dirname;
const read = (file) => fs.readFileSync(path.join(work, file), 'utf8');
const modules = path.join(work, 'node_modules');
const stamp = path.join(modules, '.blinkpress-ready');

// In particular, keep API keys, tokens and Node startup overrides out of npm.
function setupEnvironment() {
  const env = { NODE_USE_SYSTEM_CA: '1' };
  const allowed = [
    'APPDATA', 'LOCALAPPDATA', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH', 'HOME',
    'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'TMPDIR', 'LANG', 'LC_ALL',
    'PROCESSOR_ARCHITECTURE', 'NUMBER_OF_PROCESSORS', 'PATHEXT',
    'HTTPS_PROXY', 'HTTP_PROXY', 'https_proxy', 'http_proxy', 'SSL_CERT_FILE', 'SSL_CERT_DIR',
  ];
  for (const name of allowed) if (process.env[name]) env[name] = process.env[name];
  // Keep the user's network route for package downloads. Tests and the
  // browser communicate with the app directly over loopback.
  env.NO_PROXY = ['127.0.0.1', 'localhost', process.env.NO_PROXY || process.env.no_proxy || '']
    .filter(Boolean).join(',');
  if (windows) {
    const sys = path.join(env.SYSTEMROOT, 'System32');
    env.ComSpec = path.join(sys, 'cmd.exe');
    env.PATH = [nodeBin, sys, env.SYSTEMROOT].join(path.delimiter);
  } else {
    env.PATH = [nodeBin, '/usr/bin', '/bin'].join(path.delimiter);
  }
  return env;
}

function run(args) {
  const result = spawnSync(process.execPath, args, {
    cwd: work, env: setupEnvironment(), shell: false, stdio: 'inherit',
  });
  if (result.error) throw result.error;
  return result.status === 0;
}

function npm(args) {
  // Prevent reading account-specific npm tokens from user/global npmrc.
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'blinkpress-'));
  try {
    return run([npmCli, ...args,
      '--userconfig=' + path.join(temp, 'user.npmrc'),
      '--globalconfig=' + path.join(temp, 'global.npmrc'),
      '--ignore-scripts', '--no-audit', '--no-fund', '--no-update-notifier',
      '--registry=https://registry.npmjs.org/', '--strict-ssl=true',
    ]);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

function setup() {
  if (!fs.existsSync(npmCli)) throw Error('This Node.js installation is missing npm.');
  const manifest = read('package.json');
  const lock = read('package-lock.json');
  const packages = JSON.parse(lock).packages;
  if (JSON.parse(manifest).name !== 'blinkpress' || !packages?.['node_modules/@smartspectra/node-sdk']) {
    throw Error('Extract the complete Blinkpress archive before starting.');
  }
  const fingerprint = createHash('sha256')
    .update([process.platform, process.arch, process.version, manifest, lock].join('\n'))
    .digest('hex');
  if (fs.lstatSync(modules, { throwIfNoEntry: false })?.isSymbolicLink()) {
    throw Error('Use an extracted app directory with its own dependency folder.');
  }
  const ready = fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === fingerprint
    && Object.keys(JSON.parse(manifest).dependencies).every((name) =>
      fs.existsSync(path.join(modules, name, 'package.json')));
  if (!ready) {
    console.log('[2/4] Installing the pinned SDK and dependencies. The first download can take a few minutes.');
    if (!npm(['ci', '--omit=dev', '--prefer-offline'])) {
      throw Error('Installation failed. Check access to registry.npmjs.org and retry.');
    }
  } else {
    console.log('[2/4] Dependencies match the last successful setup.');
  }

  console.log('[3/4] Checking the native SmartSpectra runtime...');
  if (!run(['doctor.cjs'])) {
    if (windows) {
      const system = path.join(process.env.SystemRoot, 'System32');
      const needed = ['MSVCP140.dll', 'MSVCP140_ATOMIC_WAIT.dll', 'VCRUNTIME140.dll',
        'VCRUNTIME140_1.dll', 'VCRUNTIME140_THREADS.dll', 'CONCRT140.dll'];
      if (needed.some((dll) => !fs.existsSync(path.join(system, dll)))) {
        console.error('Windows may need the latest Microsoft Visual C++ x64 runtime.');
        console.error('Microsoft download: https://aka.ms/vc14/vc_redist.x64.exe');
      }
    }
    fs.rmSync(stamp, { force: true });
    throw Error('SmartSpectra could not load. Retry setup after checking the error above.');
  }
  console.log('[4/4] Checking Blinkpress with controlled test inputs...');
  if (!npm(['test'])) {
    fs.rmSync(stamp, { force: true });
    throw Error('The software checks failed. The studio was not started.');
  }
  fs.writeFileSync(stamp, fingerprint, 'utf8');
  console.log('Software checks passed. Live input needs a separate camera session.');
}

try {
  setup();
} catch (error) {
  console.error('Blinkpress setup:', error.message);
  process.exitCode = 1;
}
