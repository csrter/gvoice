'use strict';

/** Full live campaign-path check against a reserved 555 number. */

const path = require('path');
const os = require('os');
const { SmsEngine } = require('../electron/smsEngine');

const profileDir = path.join(process.env.APPDATA || os.homedir(), 'autogvoice-studio');
const results = [];

const engine = new SmsEngine({
  profileDir,
  onLog: (entry) => console.log(`[${entry.level}] ${entry.message}`),
  onEvent: () => {},
  onRecipient: (r) => results.push(r),
  onCampaign: () => {},
});

(async () => {
  const settings = {
    simulation: false,
    headless: process.env.HEADLESS !== '0',
    googleEmail: '',
    googlePassword: '',
    delayMin: 0,
    dailyLimit: 0,
    sendWindowEnabled: false,
  };
  const campaign = {
    id: 'live-test',
    name: 'Live engine test',
    body: 'Hi {{name}}, this is an AutoGVoice engine check for {{phone}}.',
    sendDelayMin: 0,
    sendDelayMax: 0,
    recipients: [{ id: 'r1', name: 'Reserved Number', phone: '4805550102', status: 'pending' }],
  };

  await engine.runCampaign(campaign, settings, (body, recipient) =>
    body.replace('{{name}}', recipient.name).replace('{{phone}}', recipient.phone)
  );

  console.log('RESULTS:', JSON.stringify(results, null, 2));
  const ok = results.length === 1 && results[0].status === 'sent';
  console.log(ok ? 'LIVE CAMPAIGN PASS' : 'LIVE CAMPAIGN FAIL');
  process.exit(ok ? 0 : 1);
})().catch((err) => {
  console.error('LIVE CAMPAIGN ERROR:', err && err.stack ? err.stack : err);
  process.exit(1);
});
