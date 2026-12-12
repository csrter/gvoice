'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

const { Store, renderMessage } = require('./store');
const { SmsEngine } = require('./smsEngine');

let mainWindow = null;
let store = null;
let engine = null;

const isDev = !!process.env.VITE_DEV_SERVER_URL;
const SMOKE = !!process.env.SMOKE_TEST;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 720,
    backgroundColor: '#080a10',
    show: false,
    title: 'AutoGVoice Studio',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  if (isDev) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  if (SMOKE) runSmoke(mainWindow);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function broadcast() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('state:changed', store.getState());
  }
}

function emitEngine(event) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('engine:event', event);
  }
}

function bundledDriverPath() {
  // In a packaged app the driver lives next to the executable's resources.
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'chromedriver.exe');
  }
  return path.join(__dirname, '..', 'chromedriver.exe');
}

function buildMessage(campaign, recipient, settings) {
  const effective = {
    ...settings,
    signature: campaign.signature != null ? campaign.signature : settings.signature,
  };
  let message = renderMessage(campaign.body, recipient, effective);
  const sig = (campaign.signature != null ? campaign.signature : settings.signature || '').trim();
  const bodyHasToken = /\{\{\s*signature\s*\}\}/i.test(campaign.body || '');
  if (sig && !bodyHasToken && !message.trim().endsWith(sig)) {
    message = `${message.trim()}\n\n${sig}`;
  }
  return message;
}

function csvEscape(value) {
  const s = value == null ? '' : String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function registerIpc() {
  ipcMain.handle('state:get', () => store.getState());

  ipcMain.handle('settings:save', (_e, patch) => {
    const settings = store.updateSettings(patch || {});
    broadcast();
    return settings;
  });

  ipcMain.handle('leads:add', (_e, { leads, source }) => {
    const added = store.addLeads(leads || [], source || 'Import');
    broadcast();
    return added;
  });

  ipcMain.handle('leads:update', (_e, { id, patch }) => {
    const updated = store.updateLead(id, patch || {});
    broadcast();
    return updated;
  });

  ipcMain.handle('leads:delete', (_e, ids) => {
    const result = store.deleteLeads(ids || []);
    broadcast();
    return result;
  });

  ipcMain.handle('templates:save', (_e, tpl) => {
    const saved = store.saveTemplate(tpl || {});
    broadcast();
    return saved;
  });

  ipcMain.handle('templates:delete', (_e, id) => {
    store.deleteTemplate(id);
    broadcast();
  });

  ipcMain.handle('campaign:create', (_e, input) => {
    const campaign = store.createCampaign(input || {});
    broadcast();
    return campaign;
  });

  ipcMain.handle('campaign:update', (_e, { id, patch }) => {
    const c = store.updateCampaign(id, patch || {});
    broadcast();
    return c;
  });

  ipcMain.handle('campaign:delete', (_e, id) => {
    if (engine.running) {
      const active = store.getCampaign(id);
      if (active && active.status === 'running') engine.stop();
    }
    store.deleteCampaign(id);
    broadcast();
  });

  ipcMain.handle('campaign:start', async (_e, id) => {
    if (engine.running) return { ok: false, error: 'A campaign is already running.' };
    const campaign = store.getCampaign(id);
    if (!campaign) return { ok: false, error: 'Campaign not found.' };
    if (!campaign.recipients.length) return { ok: false, error: 'This campaign has no recipients.' };

    const settings = store.getState().settings;
    // Kick off the run in the background; progress streams over engine:event.
    engine
      .runCampaign(campaign, settings, (body, recipient, s) => buildMessage(campaign, recipient, s))
      .catch((err) => {
        emitEngine({ type: 'fatal', message: err.message || String(err), ts: Date.now() });
      });
    return { ok: true };
  });

  ipcMain.handle('campaign:pause', () => ({ ok: engine.pause() }));
  ipcMain.handle('campaign:resume', () => ({ ok: engine.resume() }));

  ipcMain.handle('campaign:stop', async () => {
    const ok = await engine.stop();
    return { ok };
  });

  ipcMain.handle('campaign:markReplied', (_e, { campaignId, recipientId, replied }) => {
    const ok = store.markReplied(campaignId, recipientId, replied !== false);
    broadcast();
    return ok;
  });

  ipcMain.handle('campaign:simulateReplies', (_e, { campaignId, rate }) => {
    const count = store.simulateReplies(campaignId, rate);
    broadcast();
    return count;
  });

  ipcMain.handle('dialog:import', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Import leads',
      properties: ['openFile'],
      filters: [
        { name: 'Lead files', extensions: ['csv', 'tsv', 'txt', 'json'] },
        { name: 'All files', extensions: ['*'] },
      ],
    });
    if (res.canceled || !res.filePaths.length) return { canceled: true };
    const filePath = res.filePaths[0];
    const content = fs.readFileSync(filePath, 'utf8');
    return { canceled: false, name: path.basename(filePath), path: filePath, content };
  });

  ipcMain.handle('campaign:export', async (_e, id) => {
    const campaign = store.getCampaign(id);
    if (!campaign) return { canceled: true };
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Export campaign report',
      defaultPath: `${campaign.name.replace(/[^\w.-]+/g, '_')}-report.csv`,
      filters: [{ name: 'CSV', extensions: ['csv'] }],
    });
    if (res.canceled || !res.filePath) return { canceled: true };
    const header = [
      'Name',
      'Phone',
      'Email',
      'Company',
      'Address',
      'City',
      'Open House',
      'URL',
      'Status',
      'Message',
      'Sent At',
      'Replied At',
      'Error',
    ];
    const rows = campaign.recipients.map((r) => [
      r.name,
      r.phone,
      r.email,
      r.company,
      r.address,
      r.city,
      r.openHouse,
      r.url,
      r.status,
      r.message,
      r.sentAt,
      r.repliedAt,
      r.error,
    ]);
    const csv = [header, ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n');
    fs.writeFileSync(res.filePath, csv, 'utf8');
    return { canceled: false, path: res.filePath };
  });

  ipcMain.handle('leads:export', async () => {
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Export leads',
      defaultPath: 'leads.csv',
      filters: [{ name: 'CSV', extensions: ['csv'] }],
    });
    if (res.canceled || !res.filePath) return { canceled: true };
    const header = [
      'Name',
      'First Name',
      'Last Name',
      'Phone',
      'Email',
      'Company',
      'Broker',
      'Address',
      'City',
      'State',
      'Zip Code',
      'Open House',
      'URL',
      'Tags',
      'Notes',
      'Source',
      'Unsubscribed',
    ];
    const rows = store.getState().leads.map((l) => [
      l.name,
      l.firstName,
      l.lastName,
      l.phone,
      l.email,
      l.company,
      l.broker,
      l.address,
      l.city,
      l.state,
      l.zip,
      l.openHouse,
      l.url,
      (l.tags || []).join(';'),
      l.notes,
      l.source,
      l.unsubscribed ? 'yes' : 'no',
    ]);
    const csv = [header, ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n');
    fs.writeFileSync(res.filePath, csv, 'utf8');
    return { canceled: false, path: res.filePath };
  });

  ipcMain.handle('data:clear', (_e, scope) => {
    if (scope === 'leads' || scope === 'all') store.data.leads = [];
    if (scope === 'campaigns' || scope === 'all') store.data.campaigns = [];
    if (scope === 'activity' || scope === 'all') store.data.activity = [];
    store.log('delete', `Cleared ${scope === 'all' ? 'workspace' : scope} data`);
    store.save();
    broadcast();
    return true;
  });

  ipcMain.handle('app:openExternal', (_e, url) => {
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) shell.openExternal(url);
  });

  ipcMain.handle('app:openDataFolder', () => {
    shell.openPath(app.getPath('userData'));
  });

  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    userData: app.getPath('userData'),
    isPackaged: app.isPackaged,
    platform: process.platform,
  }));
}

async function runSmoke(win) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const errors = [];

  win.webContents.on('console-message', (_e, level, message) => {
    if (level >= 2) errors.push(`[console ${level}] ${message}`);
  });
  win.webContents.on('render-process-gone', (_e, details) => {
    errors.push('renderer gone: ' + JSON.stringify(details));
  });

  await new Promise((resolve) => win.webContents.once('did-finish-load', resolve));
  await wait(1400);

  const outDir = path.join(__dirname, '..', 'screenshots');
  fs.mkdirSync(outDir, { recursive: true });

  const capture = async (name) => {
    await wait(900);
    try {
      const img = await win.webContents.capturePage();
      fs.writeFileSync(path.join(outDir, `${name}.png`), img.toPNG());
    } catch (err) {
      errors.push(`capture ${name}: ${err.message}`);
    }
  };

  const clickNav = (label) =>
    win.webContents.executeJavaScript(
      `(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith(${JSON.stringify(
        label
      )}));if(b){b.click();return true}return false})()`
    );

  const pages = [
    ['dashboard', 'Dashboard'],
    ['leads', 'Leads'],
    ['campaigns', 'Campaigns'],
    ['composer', 'Composer'],
    ['analytics', 'Analytics'],
    ['activity', 'Activity'],
    ['settings', 'Settings'],
  ];

  for (const [file, label] of pages) {
    const ok = await clickNav(label);
    if (!ok) errors.push(`nav not found: ${label}`);
    await capture(file);
  }

  // Campaign detail
  await clickNav('Campaigns');
  await wait(700);
  const opened = await win.webContents.executeJavaScript(
    `(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Open');if(b){b.click();return true}return false})()`
  );
  if (!opened) errors.push('no Open button on campaigns');
  await capture('campaign-detail');

  // Composer message step
  await clickNav('Composer');
  await wait(700);
  await win.webContents.executeJavaScript(`(()=>{
    const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Select all'); if(b)b.click();
    const inp=document.querySelector('input[placeholder^="e.g. March"]');
    if(inp){const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; setter.call(inp,'Spring outreach'); inp.dispatchEvent(new Event('input',{bubbles:true}));}
    return true;
  })()`);
  await wait(400);
  await win.webContents.executeJavaScript(
    `(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Compose message'));if(b){b.click();return true}return false})()`
  );
  await capture('composer-message');

  if (process.env.SMOKE_IMPORT) {
    const zillowCsv = [
      '"Agent Name","Agent Number","Address","City","Broker Name","Open House","Zip Code","URL"',
      '"","","3423 E MARLETTE Avenue, Paradise Valley, AZ 85253","Paradise Valley","RETSY","Sat. 3-5pm","85253","https://www.zillow.com/homedetails/3423-E-Marlette/7805320_zpid/"',
      '"","","4737 E CRYSTAL Lane, Paradise Valley, AZ 85253","Paradise Valley","RETSY","Sun. 1-3:30pm","85253","https://www.zillow.com/homedetails/4737-E-Crystal/7830906_zpid/"',
      '"","","5115 E Berneil Drive, Paradise Valley, AZ 85253","Paradise Valley","eXp Realty","Sat. 10am-12pm","85253","https://www.zillow.com/homedetails/5115-E-Berneil/7829259_zpid/"',
    ].join('\n');

    await clickNav('Leads');
    await wait(600);
    await win.webContents.executeJavaScript(
      `(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith('Import'));if(b){b.click();return true}return false})()`
    );
    await wait(600);
    const injected = await win.webContents.executeJavaScript(`(() => {
      const csv = ${JSON.stringify(zillowCsv)};
      const input = document.querySelector('input[type=file]');
      if (!input) return false;
      const file = new File([csv], 'zillow-open-houses.csv', { type: 'text/csv' });
      const dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    if (!injected) errors.push('could not inject Zillow CSV into the import input');
    await capture('import-preview');
    const imported = await win.webContents.executeJavaScript(
      `(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Import 3 leads'));if(b){b.click();return true}return false})()`
    );
    if (!imported) errors.push('could not click Import 3 leads');
    await capture('leads-zillow');

    const openedListing = await win.webContents.executeJavaScript(
      `(()=>{const row=[...document.querySelectorAll('tbody tr')].find(r=>r.textContent.includes('3423 E MARLETTE'));if(row){row.click();return true}return false})()`
    );
    if (!openedListing) errors.push('could not open imported listing lead');
    await capture('lead-listing-editor');
    await win.webContents.executeJavaScript(
      `(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Cancel');if(b){b.click();return true}return false})()`
    );

    await clickNav('Composer');
    await capture('composer-no-phone');

    // Google Maps / business export with noisy scraper metadata columns.
    const mapsCsv = [
      'company,company_original,phone,phone_display,category,city,state,website,rating,reviews,search_term,google_maps_url,name_flag,tier',
      '"Acme Air","Acme Air",+19042744454,(904) 274-4454,"Air conditioning repair service",Jacksonville,FL,https://acme.com,4.9,10,"heavy equipment cleaning",https://maps.google.com/x,,adjacent',
      '"Fenwick Air","Fenwick Air",+19048509168,(904) 850-9168,"HVAC contractor",Jacksonville,FL,https://fenwick.com,4.8,10356,"drive thru cleaning service",https://maps.google.com/y,,adjacent',
    ].join('\n');

    await clickNav('Leads');
    await wait(600);
    await win.webContents.executeJavaScript(
      `(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith('Import'));if(b){b.click();return true}return false})()`
    );
    await wait(600);
    const mapsInjected = await win.webContents.executeJavaScript(`(() => {
      const csv = ${JSON.stringify(mapsCsv)};
      const input = document.querySelector('input[type=file]');
      if (!input) return false;
      const file = new File([csv], 'google-maps-leads.csv', { type: 'text/csv' });
      const dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    if (!mapsInjected) errors.push('could not inject Google Maps CSV into the import input');
    await capture('import-maps-preview');
    const mapsImported = await win.webContents.executeJavaScript(
      `(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Import 2 leads'));if(b){b.click();return true}return false})()`
    );
    if (!mapsImported) errors.push('could not click Import 2 leads');
    await capture('leads-maps');
    const mapsRow = await win.webContents.executeJavaScript(
      `(()=>{const row=[...document.querySelectorAll('tbody tr')].find(r=>r.textContent.includes('Acme Air'));return row ? row.innerText : ''})()`
    );
    if (!mapsRow) errors.push('Google Maps lead was not added to the table');
    else if (!/\(904\) 274-4454/.test(mapsRow)) {
      errors.push('Google Maps phone number was not recognized: ' + mapsRow.replace(/\\s+/g, ' '));
    }
  }

  if (process.env.SMOKE_SEND) {
    await clickNav('Campaigns');
    await wait(700);
    const openedDraft = await win.webContents.executeJavaScript(
      `(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Open');if(b){b.click();return true}return false})()`
    );
    await wait(900);
    const started = await win.webContents.executeJavaScript(
      `(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Start campaign'));if(b){b.click();return true}return false})()`
    );
    await wait(1800);
    await capture('sending-live');

    let status = 'none';
    for (let i = 0; i < 45; i++) {
      await wait(1000);
      status = await win.webContents.executeJavaScript(
        `window.api.getState().then(s=>{const c=s.campaigns.find(x=>x.id==='demo-campaign-4');return c?(c.recipients.filter(r=>r.status==='sent'||r.status==='replied').length+'/'+c.recipients.length+' '+c.status):'none'})`
      );
      if (String(status).includes('completed')) break;
    }
    await capture('campaign-completed');
    console.log('SMOKE_SEND_RESULT: ' + status);
    if (!openedDraft) errors.push('could not open draft campaign');
    if (!started) errors.push('could not start draft campaign');
    if (!String(status).includes('completed')) errors.push('campaign did not complete: ' + status);
  }

  console.log('SMOKE_ERRORS_START');
  console.log(errors.length ? errors.join('\n') : 'none');
  console.log('SMOKE_ERRORS_END');
  setTimeout(() => app.quit(), 400);
}

app.whenReady().then(() => {
  const menu = Menu.buildFromTemplate([
    { label: 'File', submenu: [{ role: 'quit' }] },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'close' }] },
  ]);
  Menu.setApplicationMenu(menu);

  if (SMOKE && process.env.SMOKE_DATA) {
    try {
      app.setPath('userData', process.env.SMOKE_DATA);
    } catch (err) {
      console.error('Failed to set smoke data path:', err);
    }
  }

  store = new Store(app.getPath('userData'));

  if (SMOKE) {
    try {
      const { seedDemo } = require('./demo');
      if (!store.getState().leads.length) seedDemo(store);
    } catch (err) {
      console.error('Demo seed failed:', err);
    }
  }

  engine = new SmsEngine({
    bundledDriverPath: bundledDriverPath(),
    profileDir: app.getPath('userData'),
    onEvent: (event) => emitEngine(event),
    onRecipient: ({ campaignId, recipientId, status, message, sentAt, error }) => {
      store.setRecipientStatus(campaignId, recipientId, status, { message, sentAt, error });
      broadcast();
    },
    onCampaign: ({ campaignId, status, completedAt }) => {
      const c = store.getCampaign(campaignId);
      if (c) {
        c.status = status;
        if (completedAt) c.completedAt = completedAt;
        if (status === 'completed') {
          const replied = c.recipients.filter((r) => r.status === 'replied').length;
          const sent = c.recipients.filter((r) => r.sentAt).length;
          store.log('campaign', `Campaign "${c.name}" completed — ${sent} sent`, {
            campaignId,
            replied,
          });
        }
        store.save();
      }
      broadcast();
    },
    onLog: (entry) => {
      emitEngine({ type: 'log', level: entry.level, message: entry.message, ts: entry.ts });
    },
  });

  registerIpc();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (engine) engine.stop();
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  if (engine) {
    try {
      engine.stop();
    } catch (_) {}
  }
});
