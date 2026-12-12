'use strict';

/**
 * Diagnostic helper: launch Chrome with the app's persistent profile, open
 * Google Voice, and dump the controls we need for sending. Read-only.
 */

const path = require('path');
const fs = require('fs');
const os = require('os');
const { Builder, By, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');

const userData = path.join(process.env.APPDATA || os.homedir(), 'autogvoice-studio');
const profile = path.join(userData, 'chrome-profile');
const headless = process.env.HEADLESS !== '0';

(async () => {
  const options = new chrome.Options();
  options.addArguments(`--user-data-dir=${profile}`);
  options.addArguments('--no-first-run');
  options.addArguments('--no-default-browser-check');
  options.addArguments('--disable-blink-features=AutomationControlled');
  options.addArguments('--lang=en-US');
  options.addArguments('--window-size=1440,1000');
  if (headless) options.addArguments('--headless=new');
  options.excludeSwitches('enable-automation');

  const driver = await new Builder().forBrowser('chrome').setChromeOptions(options).build();

  try {
    await driver.get('https://voice.google.com/u/0/messages');
    await driver.sleep(8000);

    const url = await driver.getCurrentUrl();
    const title = await driver.getTitle();
    console.log('URL:', url);
    console.log('TITLE:', title);

    const text = await driver.executeScript('return document.body ? document.body.innerText.slice(0, 2500) : ""');
    console.log('--- BODY TEXT ---');
    console.log(text);

    const controls = await driver.executeScript(`
      const out = [];
      const all = document.querySelectorAll('button, [role="button"], a, input, textarea, [aria-label], [title], md-icon, mat-icon');
      for (const el of all) {
        const txt = (el.innerText || el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 90);
        const aria = el.getAttribute('aria-label') || '';
        const title = el.getAttribute('title') || '';
        const ph = el.getAttribute('placeholder') || '';
        const tag = el.tagName.toLowerCase();
        const type = el.getAttribute('type') || '';
        const hay = (txt + ' ' + aria + ' ' + title + ' ' + ph + ' ' + (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className || '')).toLowerCase();
        if (/message|compose|send|phone|name|text|chat|new/.test(hay)) {
          out.push({ tag, type, text: txt, aria, title, ph, cls: String(el.className || '').slice(0, 120), id: el.id || '' });
        }
      }
      return out.slice(0, 120);
    `);
    console.log('--- MATCHING CONTROLS ---');
    console.log(JSON.stringify(controls, null, 2));

    const icons = await driver.executeScript(`
      return [...document.querySelectorAll('md-icon, mat-icon, [class*="icon" i]')].slice(0, 80).map(el => ({
        tag: el.tagName.toLowerCase(),
        text: (el.textContent || '').trim().slice(0, 60),
        aria: el.getAttribute('aria-label') || '',
        cls: String(el.className || '').slice(0, 100)
      }));
    `);
    console.log('--- ICONS ---');
    console.log(JSON.stringify(icons, null, 2));

    const shot = path.join(__dirname, '..', 'screenshots', 'gv-diagnose.png');
    fs.mkdirSync(path.dirname(shot), { recursive: true });
    await driver.takeScreenshot().then((b64) => fs.writeFileSync(shot, Buffer.from(b64, 'base64')));
    console.log('SCREENSHOT:', shot);
  } finally {
    await driver.quit().catch(() => {});
  }
})().catch((err) => {
  console.error('DIAGNOSE FAILED:', err && err.stack ? err.stack : err);
  process.exit(1);
});
