'use strict';

/**
 * Live Google Voice send check.
 *
 * Sends one message to 480-555-0100, a reserved fictional number that is
 * never routed, so this validates the real sending flow without texting a
 * person. Run with: node scripts/test-live-send.cjs
 */

const path = require('path');
const os = require('os');
const { SmsEngine } = require('../electron/smsEngine');

const profileDir = path.join(process.env.APPDATA || os.homedir(), 'autogvoice-studio');

const engine = new SmsEngine({
  profileDir,
  onLog: (entry) => console.log(`[${entry.level}] ${entry.message}`),
  onEvent: () => {},
  onRecipient: () => {},
  onCampaign: () => {},
});

(async () => {
  const settings = { simulation: false, headless: process.env.HEADLESS !== '0', googleEmail: '', googlePassword: '' };
  try {
    await engine._ensureSignedIn(settings);
    console.log('SIGNED IN');
    await engine._sendViaVoice(engine.driver, '4805550100', 'AutoGVoice diagnostic message — please ignore.');
    console.log('FIRST SEND PASS');
    await engine._sendViaVoice(engine.driver, '4805550101', 'AutoGVoice second diagnostic message — please ignore.');
    console.log('LIVE SEND PASS');
  } finally {
    await engine._quitDriver().catch(() => {});
  }
})().catch((err) => {
  console.error('LIVE SEND FAIL:', err && err.stack ? err.stack : err);
  process.exit(1);
});
