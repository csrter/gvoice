'use strict';

/**
 * SMS sending engine.
 *
 * Drives Google Voice through Selenium/Chrome. A persistent Chrome profile is
 * kept so the user only has to sign in once. If Google challenges the login,
 * the campaign waits while the user finishes it in the (visible) browser.
 *
 * A "simulation" mode lets users exercise the whole flow — and populate the
 * analytics — without touching a real Google account.
 */

const path = require('path');
const fs = require('fs');

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const isValidPhone = (phone) => {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  return digits.length >= 10 && digits.length <= 15;
};

class SmsEngine {
  constructor({ bundledDriverPath, profileDir, onEvent, onRecipient, onCampaign, onLog } = {}) {
    this.bundledDriverPath = bundledDriverPath;
    this.profileDir = profileDir;
    this.onEvent = onEvent || (() => {});
    this.onRecipient = onRecipient || (() => {});
    this.onCampaign = onCampaign || (() => {});
    this.onLog = onLog || (() => {});

    this.driver = null;
    this._paused = false;
    this._stop = false;
    this._running = false;
    this._campaignId = null;
    this._forceVisible = false;
  }

  get running() {
    return this._running;
  }

  pause() {
    if (!this._running) return false;
    this._paused = true;
    this._emit('log', { level: 'warn', message: 'Campaign paused.' });
    return true;
  }

  resume() {
    if (!this._running) return false;
    this._paused = false;
    this._emit('log', { level: 'info', message: 'Campaign resumed.' });
    return true;
  }

  async stop() {
    if (!this._running && !this.driver) return false;
    this._stop = true;
    this._paused = false;
    this._emit('log', { level: 'warn', message: 'Stopping campaign…' });
    return true;
  }

  _emit(type, payload = {}) {
    this.onEvent({ type, campaignId: this._campaignId, ...payload, ts: Date.now() });
  }

  _msg(message, level = 'info') {
    this.onLog({ level, message, campaignId: this._campaignId, ts: new Date().toISOString() });
  }

  async _sleep(ms) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (this._stop) return false;
      if (this._paused) {
        await delay(300);
        continue;
      }
      await delay(Math.min(250, Math.max(0, end - Date.now())));
    }
    return !this._stop;
  }

  _inSendWindow(settings) {
    if (!settings.sendWindowEnabled) return true;
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    const toMins = (v, fallback) => {
      const [h, m] = String(v || fallback).split(':').map(Number);
      return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
    };
    const start = toMins(settings.sendWindowStart, '09:00');
    const end = toMins(settings.sendWindowEnd, '18:00');
    if (start === end) return true;
    if (start < end) return mins >= start && mins < end;
    return mins >= start || mins < end; // window crosses midnight
  }

  _resolveDriverPath(settings) {
    if (settings.useBundledDriver && this.bundledDriverPath && fs.existsSync(this.bundledDriverPath)) {
      return this.bundledDriverPath;
    }
    if (settings.chromedriverPath && fs.existsSync(settings.chromedriverPath)) {
      return settings.chromedriverPath;
    }
    return null; // let Selenium Manager resolve the right driver automatically
  }

  _headlessEnabled(settings) {
    return !this._forceVisible && settings.headless !== false;
  }

  async _ensureDriver(settings) {
    if (this.driver) return this.driver;

    const chrome = require('selenium-webdriver/chrome');
    const { Builder } = require('selenium-webdriver');

    const userDataDir = path.join(this.profileDir, 'chrome-profile');
    if (!fs.existsSync(userDataDir)) fs.mkdirSync(userDataDir, { recursive: true });

    const headless = this._headlessEnabled(settings);
    const options = new chrome.Options();
    options.addArguments(`--user-data-dir=${userDataDir}`);
    options.addArguments('--no-first-run');
    options.addArguments('--no-default-browser-check');
    options.addArguments('--disable-blink-features=AutomationControlled');
    options.addArguments('--lang=en-US');
    options.addArguments('--mute-audio');
    if (headless) {
      options.addArguments('--headless=new');
      options.addArguments('--window-size=1440,1000');
      options.addArguments('--hide-scrollbars');
    } else {
      options.addArguments('--start-maximized');
    }
    options.excludeSwitches('enable-automation');
    options.excludeSwitches('enable-logging');

    const builder = new Builder().forBrowser('chrome').setChromeOptions(options);

    const driverPath = this._resolveDriverPath(settings);
    if (driverPath) {
      builder.setChromeService(new chrome.ServiceBuilder(driverPath));
    }

    this._msg(headless ? 'Launching headless Chrome…' : 'Launching Chrome…', 'info');
    this.driver = await builder.build();
    return this.driver;
  }

  async _quitDriver() {
    if (this.driver) {
      try {
        await this.driver.quit();
      } catch (_) {}
      this.driver = null;
    }
  }

  async _hasVoiceUi(driver, timeout = 15000) {
    const { By, until } = require('selenium-webdriver');
    try {
      await driver.wait(
        until.elementLocated(By.css('[aria-label="Send new message"], [aria-label="Send a message"]')),
        timeout
      );
      return true;
    } catch (_) {
      return false;
    }
  }

  async _isLoggedIn(driver) {
    try {
      const url = await driver.getCurrentUrl();
      if (url.includes('accounts.google.com')) return false;
      const found = await driver.findElements(
        require('selenium-webdriver').By.css(
          '[aria-label="Send new message"], [aria-label="Send a message"]'
        )
      );
      return found.length > 0;
    } catch (_) {
      return false;
    }
  }

  async _openMessages(driver) {
    const messagesUrl = 'https://voice.google.com/u/0/messages';
    try {
      const url = await driver.getCurrentUrl();
      if (!/^https:\/\/voice\.google\.com\/u\/\d+\/messages/.test(url)) {
        await driver.get(messagesUrl);
      }
    } catch (_) {
      await driver.get(messagesUrl);
    }
    await delay(2600);
  }

  async _attemptLogin(driver, settings) {
    const { By } = require('selenium-webdriver');
    try {
      const identifier = await driver.findElements(By.name('identifier'));
      if (identifier.length) {
        if (!settings.googleEmail) return false;
        await identifier[0].sendKeys(settings.googleEmail + '\n');
        await delay(1800);
        const password = await driver.findElements(By.name('password'));
        if (password.length && settings.googlePassword) {
          await password[0].sendKeys(settings.googlePassword + '\n');
          await delay(3000);
        }
      }
    } catch (_) {}
    return this._isLoggedIn(driver);
  }

  async _waitForLogin(driver, settings, { manual = true } = {}) {
    await this._openMessages(driver);

    if (await this._isLoggedIn(driver)) return true;
    if (await this._hasVoiceUi(driver, 6000)) return true;

    // Try an automated sign-in if credentials exist.
    if (settings.googleEmail && settings.googlePassword) {
      this._msg('Attempting automatic Google sign-in…', 'info');
      if (await this._attemptLogin(driver, settings)) return true;
      if (await this._hasVoiceUi(driver, 8000)) return true;
    }

    if (!manual) return false;

    this._msg(
      'Waiting for Google sign-in. Complete the login in the Chrome window (include any 2FA). The campaign will start automatically once you reach Google Voice.',
      'warn'
    );
    this._emit('login', { state: 'waiting' });

    const deadline = Date.now() + 10 * 60 * 1000;
    while (Date.now() < deadline) {
      if (this._stop) throw new Error('Stopped while waiting for sign-in.');
      await delay(2500);
      if (await this._isLoggedIn(driver)) {
        this._emit('login', { state: 'ready' });
        this._msg('Signed in to Google Voice.', 'success');
        return true;
      }
    }
    throw new Error('Timed out waiting for Google sign-in.');
  }

  async _ensureSignedIn(settings) {
    let driver = await this._ensureDriver(settings);

    if (await this._waitForLogin(driver, settings, { manual: false })) {
      return driver;
    }

    if (!this._headlessEnabled(settings)) {
      await this._waitForLogin(driver, settings);
      return driver;
    }

    // Headless can't be used to complete an interactive sign-in. Open a visible
    // window just for that step, then return to headless once the profile sticks.
    this._msg(
      'Google sign-in is needed. Opening a visible Chrome window once — sign in (include any 2FA) and the campaign will continue.',
      'warn'
    );
    await this._quitDriver();
    await delay(800);
    this._forceVisible = true;
    driver = await this._ensureDriver(settings);
    if (!(await this._waitForLogin(driver, settings, { manual: false }))) {
      await this._waitForLogin(driver, settings);
    }
    this._forceVisible = false;

    if (settings.headless !== false) {
      this._msg('Sign-in confirmed — switching back to headless mode.', 'info');
      await this._quitDriver();
      await delay(1200);
      driver = await this._ensureDriver(settings);
      if (!(await this._waitForLogin(driver, settings, { manual: false }))) {
        this._msg('Could not confirm the sign-in in headless mode; keeping the visible browser for this campaign.', 'warn');
        this._forceVisible = true;
        await this._quitDriver();
        await delay(800);
        driver = await this._ensureDriver(settings);
        await this._waitForLogin(driver, settings);
      }
      this._forceVisible = false;
    }

    return driver;
  }

  async _sendViaVoice(driver, phone, message) {
    const { By, until, Key } = require('selenium-webdriver');
    const messagesUrl = 'https://voice.google.com/u/0/messages';
    const digits = String(phone || '').replace(/[^\d]/g, '');

    // Google Voice's UI is an Angular Material app. Its labels have changed
    // several times, so prefer stable aria-labels and fall back to text matches.
    const waitVisible = async (locator, timeout = 20000) => {
      const el = await driver.wait(until.elementLocated(locator), timeout);
      await driver.wait(until.elementIsVisible(el), 8000);
      return el;
    };
    const jsClick = (el) => driver.executeScript('arguments[0].click()', el);

    const readComposeState = () =>
      driver.executeScript(`
        return (() => {
          const visible = (el) => {
            if (!el) return false;
            const r = el.getBoundingClientRect();
            const s = getComputedStyle(el);
            return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
          };
          const send = document.querySelector('button[aria-label="Send message"], button[aria-label="Send"], button.send-button');
          const compose = document.querySelector('[aria-label="Select recipients"]');
          const snack = document.querySelector('simple-snack-bar, .mat-mdc-snack-bar-label, [role="alert"]');
          return {
            sendVisible: visible(send),
            composeVisible: visible(compose) && visible(document.querySelector('input[placeholder="Type a name or phone number"]')),
            body: (document.body.innerText || '').replace(/\\s+/g, ' '),
            toast: snack ? (snack.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 220) : '',
          };
        })()
      `).catch(() => ({ sendVisible: true, composeVisible: true, body: '', toast: '' }));

    // A failed send can leave a half-filled compose open. Reset before each
    // recipient so a previous draft never goes to the next number.
    const before = await readComposeState();
    if (before.composeVisible) {
      await driver.get(messagesUrl).catch(() => {});
      await delay(2600);
    }

    // Open the compose window.
    const compose = await waitVisible(
      By.css('[aria-label="Send new message"], [aria-label="Send a message"]'),
      25000
    );
    await jsClick(compose);
    await delay(1000);

    // Recipient chip input.
    const recipient = await waitVisible(
      By.xpath(
        '//input[@placeholder="Type a name or phone number" or contains(@placeholder,"name or phone") or contains(@aria-label,"name or phone") or contains(@class,"mat-mdc-chip-input")]'
      ),
      20000
    );
    await recipient.click();
    await recipient.sendKeys(Key.CONTROL, 'a').catch(() => {});
    await recipient.sendKeys(Key.BACK_SPACE).catch(() => {});
    await recipient.sendKeys(digits);
    await delay(1400);

    // Google Voice shows a "Send to …" suggestion; clicking it creates the
    // recipient chip. Pressing Enter is only a fallback.
    let added = false;
    for (let i = 0; i < 15 && !added; i++) {
      const suggestion = await driver.findElements(By.css('#send-to-button, button.send-to-button'));
      if (suggestion.length) {
        await jsClick(suggestion[0]).catch(() => {});
        added = true;
        break;
      }
      await delay(400);
    }
    if (!added) {
      await recipient.sendKeys(Key.ENTER).catch(() => {});
    }
    await delay(1400);

    // Make sure a chip was really added before writing the body.
    const recipientReady = await driver.executeScript(`
      return (() => {
        const body = document.body.innerText || '';
        if (/(^|\\D)[1-9]\\d* recipients? added/i.test(body)) return true;
        return [...document.querySelectorAll('.mat-mdc-chip, mat-chip, .chip')]
          .some((el) => /\\d{3}/.test(el.innerText || el.textContent || ''));
      })()
    `).catch(() => false);
    if (!recipientReady) {
      const suggestion = await driver.findElements(By.css('#send-to-button, button.send-to-button'));
      if (suggestion.length) {
        await jsClick(suggestion[0]).catch(() => {});
        await delay(1200);
      }
      const stillMissing = await driver.executeScript(`
        return (() => {
          const body = document.body.innerText || '';
          return !/(^|\\D)[1-9]\\d* recipients? added/i.test(body);
        })()
      `).catch(() => true);
      if (stillMissing) {
        throw new Error('Google Voice did not accept the phone number as a recipient.');
      }
    }

    // Message body.
    const textarea = await waitVisible(
      By.css(
        'textarea[aria-label="Text message"], textarea[placeholder="Text message"], textarea[placeholder="Type a message"], textarea.message-input, textarea[aria-label*="message" i]'
      ),
      15000
    );
    await textarea.click();
    await textarea.sendKeys(Key.CONTROL, 'a').catch(() => {});
    await textarea.sendKeys(Key.BACK_SPACE).catch(() => {});
    await textarea.sendKeys(message);
    await delay(900);

    // Send.
    const sendButton = await waitVisible(
      By.css('button[aria-label="Send message"], button[aria-label="Send"], button.send-button'),
      15000
    );
    await driver.wait(
      async () => {
        try {
          return await sendButton.isEnabled();
        } catch (_) {
          return false;
        }
      },
      15000,
      'The Google Voice send button never became enabled.'
    );
    await jsClick(sendButton);

    // Confirm the message left the compose window (or appears in the thread).
    const needle = String(message || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    const deadline = Date.now() + 20000;
    let confirmed = false;
    while (Date.now() < deadline) {
      const state = await readComposeState();
      if (!state.sendVisible && !state.composeVisible) {
        confirmed = true;
        break;
      }
      if (needle && state.body.includes(needle) && !state.composeVisible) {
        confirmed = true;
        break;
      }
      if (state.toast && /error|failed|couldn.?t|cannot|invalid|not sent|try again/i.test(state.toast)) {
        throw new Error(state.toast);
      }
      await delay(500);
    }
    if (!confirmed) {
      throw new Error('Google Voice did not confirm the send (the compose window stayed open).');
    }
    await delay(600);
  }

  async runCampaign(campaign, settings, renderMessage) {
    if (this._running) throw new Error('A campaign is already running.');
    this._running = true;
    this._stop = false;
    this._paused = false;
    this._campaignId = campaign.id;

    const pending = campaign.recipients.filter((r) => r.status === 'pending' || r.status === 'failed');
    const total = pending.length;
    const missingPhone = pending.filter((r) => !isValidPhone(r.phone)).length;
    this._msg(`Starting campaign "${campaign.name}" — ${total} recipient${total === 1 ? '' : 's'}.`, 'info');
    if (missingPhone) {
      this._msg(
        `${missingPhone} recipient${missingPhone === 1 ? ' has' : 's have'} no phone number and will be skipped.`,
        'warn'
      );
    }
    this.onCampaign({ campaignId: campaign.id, status: 'running' });
    this._emit('progress', { sent: 0, total });

    let sent = 0;
    let dailyCount = 0;
    const dailyLimit = Number(settings.dailyLimit) || 0;

    try {
      if (!settings.simulation) {
        await this._ensureSignedIn(settings);
      } else {
        this._msg('Simulation mode — no messages will actually be sent.', 'warn');
      }

      for (const recipient of pending) {
        if (this._stop) break;
        while (this._paused && !this._stop) await delay(300);
        if (this._stop) break;

        if (!settings.simulation && settings.sendWindowEnabled && !this._inSendWindow(settings)) {
          this._msg(
            `Outside the sending window (${settings.sendWindowStart}–${settings.sendWindowEnd}). Waiting for it to open…`,
            'warn'
          );
          this.onCampaign({ campaignId: campaign.id, status: 'paused' });
          while (!this._stop && !this._inSendWindow(settings)) {
            await delay(30000);
          }
          if (this._stop) break;
          this.onCampaign({ campaignId: campaign.id, status: 'running' });
          this._msg('Sending window open — resuming.', 'success');
        }

        if (dailyLimit && dailyCount >= dailyLimit) {
          this._msg(`Daily limit of ${dailyLimit} reached. Pausing campaign.`, 'warn');
          this.onCampaign({ campaignId: campaign.id, status: 'paused' });
          this._paused = true;
          while (this._paused && !this._stop) await delay(300);
          if (this._stop) break;
        }

        if (!isValidPhone(recipient.phone)) {
          this.onRecipient({
            campaignId: campaign.id,
            recipientId: recipient.id,
            status: 'failed',
            message: '',
            error: 'No phone number',
          });
          this._msg(`Skipped ${recipient.name || 'recipient'} — no phone number.`, 'warn');
          continue;
        }

        const message = renderMessage(campaign.body, recipient, settings);
        this._msg(`Sending to ${recipient.name || recipient.phone}…`, 'info');

        try {
          if (settings.simulation) {
            await this._sleep(350 + Math.random() * 650);
            if (this._stop) break;
          } else {
            await this._sendViaVoice(this.driver, recipient.phone, message);
          }
          this.onRecipient({
            campaignId: campaign.id,
            recipientId: recipient.id,
            status: 'sent',
            message,
            sentAt: new Date().toISOString(),
          });
          sent++;
          dailyCount++;
          this._emit('progress', { sent, total });
        } catch (err) {
          this.onRecipient({
            campaignId: campaign.id,
            recipientId: recipient.id,
            status: 'failed',
            message,
            error: err && err.message ? err.message : String(err),
          });
          this._msg(`Failed to send to ${recipient.name || recipient.phone}: ${err.message || err}`, 'error');
          // If the browser died, abort the run.
          if (!settings.simulation && /invalid session|disconnected|chrome not reachable/i.test(String(err))) {
            throw err;
          }
        }

        const min = Math.max(0, Number(campaign.sendDelayMin) || 0);
        const max = Math.max(min, Number(campaign.sendDelayMax) || min);
        const wait = settings.simulation
          ? 250 + Math.random() * 450
          : (min + Math.random() * (max - min)) * 1000;
        if (pending[pending.length - 1] !== recipient && wait > 0) {
          const cont = await this._sleep(wait);
          if (!cont) break;
        }
      }

      const finishedStatus = this._stop ? 'stopped' : 'completed';
      this.onCampaign({
        campaignId: campaign.id,
        status: finishedStatus,
        ...(finishedStatus === 'completed' ? { completedAt: new Date().toISOString() } : {}),
      });
      this._msg(
        `Campaign ${finishedStatus}. ${sent} message${sent === 1 ? '' : 's'} sent this run.`,
        finishedStatus === 'completed' ? 'success' : 'warn'
      );
      this._emit('finished', { status: finishedStatus, sent });
    } catch (err) {
      this.onCampaign({ campaignId: campaign.id, status: 'stopped' });
      this._msg(`Campaign stopped due to error: ${err.message || err}`, 'error');
      this._emit('finished', { status: 'error', error: err.message || String(err) });
    } finally {
      this._running = false;
      this._paused = false;
      this._stop = false;
      this._campaignId = null;
      if (!settings.simulation) {
        await this._quitDriver();
      }
    }
  }
}

module.exports = { SmsEngine };
