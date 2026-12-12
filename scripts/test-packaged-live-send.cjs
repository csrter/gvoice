'use strict';

/** Validates the engine exactly as packaged in release/win-unpacked. */

const path = require('path');
const os = require('os');
const { SmsEngine } = require('../release/win-unpacked/resources/app/electron/smsEngine.js');

const profileDir = path.join(process.env.APPDATA || os.homedir(), 'autogvoice-studio');

const engine = new SmsEngine({
  profileDir,
  onLog: (entry) => console.log(`[${entry.level}] ${entry.message}`),
});

(async () => {
  const settings = { simulation: false, headless: process.env.HEADLESS !== '0', googleEmail: '', googlePassword: '' };
  try {
    await engine._ensureSignedIn(settings);
    await engine._sendViaVoice(engine.driver, '4805550104', 'Packaged AutoGVoice diagnostic — please ignore.');
    console.log('PACKAGED LIVE SEND PASS');
  } finally {
    await engine._quitDriver().catch(() => {});
  }
})().catch((err) => {
  console.error('PACKAGED LIVE SEND FAIL:', err && err.stack ? err.stack : err);
  process.exit(1);
});
