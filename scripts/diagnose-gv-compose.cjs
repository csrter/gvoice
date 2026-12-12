'use strict';

/**
 * Diagnostic helper for the Google Voice compose flow. Opens the compose
 * window with the app profile, then dumps the DOM controls at each step.
 * It never clicks Send.
 */

const path = require('path');
const fs = require('fs');
const os = require('os');
const { Builder, By, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');

const userData = path.join(process.env.APPDATA || os.homedir(), 'autogvoice-studio');
const profile = path.join(userData, 'chrome-profile');
const headless = process.env.HEADLESS !== '0';

const dump = async (driver, label) => {
  const data = await driver.executeScript(`
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };
    const info = (el) => ({
      tag: el.tagName.toLowerCase(),
      id: el.id || '',
      type: el.getAttribute('type') || '',
      placeholder: el.getAttribute('placeholder') || '',
      aria: el.getAttribute('aria-label') || '',
      role: el.getAttribute('role') || '',
      name: el.getAttribute('name') || '',
      cls: String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className || '').slice(0, 140),
      text: (el.innerText || el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 70),
      contenteditable: el.getAttribute('contenteditable') || '',
      disabled: el.disabled === true,
      visible: visible(el),
    });
    return {
      inputs: [...document.querySelectorAll('input, textarea, [contenteditable="true"]')].filter(visible).map(info),
      buttons: [...document.querySelectorAll('button, [role="button"], [aria-label]')].filter(visible).map(info).filter((x) => /send|recipient|back|close|message|contact|chip|to/i.test(x.aria + ' ' + x.text + ' ' + x.cls)),
      body: (document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 700),
    };
  `);
  console.log('=== ' + label + ' ===');
  console.log(JSON.stringify(data, null, 2));
};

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
    await driver.sleep(7000);
    await dump(driver, 'MESSAGES');

    const opened = await driver.executeScript(`
      const btn = document.querySelector('[aria-label="Send new message"]') ||
        [...document.querySelectorAll('div,button,a')].find((el) => /send new message/i.test(el.getAttribute('aria-label') || '') || (el.innerText || '').trim() === 'Send new message');
      if (!btn) return false;
      btn.click();
      return true;
    `);
    console.log('OPENED COMPOSE:', opened);
    await driver.sleep(2500);
    await dump(driver, 'COMPOSE');

    // Type a recipient, then inspect the chip and send button (do not click Send).
    const phoneInput = await driver.findElements(By.css('input[placeholder="Enter a name or number"], input[placeholder*="name or number" i], input[placeholder*="phone" i]'));
    console.log('PHONE INPUTS FOUND:', phoneInput.length);
    if (phoneInput.length) {
      await phoneInput[0].click();
      await phoneInput[0].sendKeys(process.env.TEST_PHONE || '4805550100');
      await driver.sleep(2500);
      await dump(driver, 'RECIPIENT TYPED');
    }

    const area = await driver.findElements(By.css('textarea, [contenteditable="true"]'));
    console.log('MESSAGE AREAS:', area.length);
    if (area.length) {
      const target = area[area.length - 1];
      await target.click();
      await target.sendKeys('diagnostic message - not sent');
      await driver.sleep(1200);
      await dump(driver, 'MESSAGE TYPED');
    }

    const shot = path.join(__dirname, '..', 'screenshots', 'gv-compose.png');
    fs.mkdirSync(path.dirname(shot), { recursive: true });
    await driver.takeScreenshot().then((b64) => fs.writeFileSync(shot, Buffer.from(b64, 'base64')));
    console.log('SCREENSHOT:', shot);
  } finally {
    await driver.quit().catch(() => {});
  }
})().catch((err) => {
  console.error('COMPOSE DIAGNOSE FAILED:', err && err.stack ? err.stack : err);
  process.exit(1);
});
