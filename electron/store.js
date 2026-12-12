'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const uid = () => crypto.randomUUID();

const STORE_VERSION = 2;

const DEFAULT_TEMPLATES = [
  {
    id: uid(),
    name: 'Friendly intro',
    body:
      'Hi {{first_name}}! 👋 This is {{sender_name}} from {{company}}.\n\n' +
      "I wanted to reach out and see if you'd be open to a quick chat this week about how we can help.",
    createdAt: new Date().toISOString(),
  },
  {
    id: uid(),
    name: 'Follow-up',
    body:
      'Hey {{first_name}}, just following up on my last message — {no rush at all|whenever you have a sec|when things calm down}.\n\n' +
      'Would {tomorrow|later this week|next week} work for a quick call?',
    createdAt: new Date().toISOString(),
  },
  {
    id: uid(),
    name: 'Re-engagement',
    body:
      'Hi {{first_name}}, it’s {{sender_name}} again. We {miss you|haven’t connected in a while}!\n\n' +
      'Reply here and I’ll send over the details. 🚀',
    createdAt: new Date().toISOString(),
  },
];

function defaultState() {
  return {
    version: STORE_VERSION,
    settings: {
      senderName: '',
      company: '',
      googleEmail: '',
      googlePassword: '',
      signature: '',
      delayMin: 15,
      delayMax: 35,
      dailyLimit: 250,
      simulation: true,
      headless: true,
      chromedriverPath: '',
      useBundledDriver: false,
      spintax: true,
      theme: 'dark',
      sendWindowEnabled: false,
      sendWindowStart: '09:00',
      sendWindowEnd: '18:00',
    },
    leads: [],
    templates: DEFAULT_TEMPLATES,
    campaigns: [],
    activity: [],
  };
}

class Store {
  constructor(userDataDir) {
    this.dir = userDataDir;
    this.file = path.join(userDataDir, 'data.json');
    try {
      fs.mkdirSync(userDataDir, { recursive: true });
    } catch (_) {}
    this.data = defaultState();
    this._load();
  }

  _load() {
    try {
      if (fs.existsSync(this.file)) {
        const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
        this.data = this._migrate(raw);
      } else {
        this._persist();
      }
    } catch (err) {
      // Corrupt file — back it up and start fresh so the app always launches.
      try {
        if (fs.existsSync(this.file)) {
          fs.copyFileSync(this.file, `${this.file}.corrupt-${Date.now()}`);
        }
      } catch (_) {}
      this.data = defaultState();
      this._persist();
    }
  }

  _migrate(raw) {
    const base = defaultState();
    const merged = {
      ...base,
      ...raw,
      settings: { ...base.settings, ...(raw.settings || {}) },
      leads: Array.isArray(raw.leads) ? raw.leads : [],
      templates:
        Array.isArray(raw.templates) && raw.templates.length
          ? raw.templates
          : base.templates,
      campaigns: Array.isArray(raw.campaigns) ? raw.campaigns : [],
      activity: Array.isArray(raw.activity) ? raw.activity : [],
    };
    merged.version = STORE_VERSION;
    return merged;
  }

  _persist() {
    try {
      const tmp = `${this.file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
      fs.renameSync(tmp, this.file);
    } catch (err) {
      console.error('Failed to persist store:', err);
    }
  }

  getState() {
    return this.data;
  }

  log(type, message, meta = {}) {
    const entry = {
      id: uid(),
      type,
      message,
      meta,
      ts: new Date().toISOString(),
    };
    this.data.activity.unshift(entry);
    if (this.data.activity.length > 800) {
      this.data.activity.length = 800;
    }
    return entry;
  }

  save() {
    this._persist();
  }

  // ---------- Settings ----------
  updateSettings(patch) {
    this.data.settings = { ...this.data.settings, ...patch };
    this.save();
    return this.data.settings;
  }

  // ---------- Leads ----------
  normalizeLead(input = {}) {
    const first = (input.firstName || input.first_name || '').toString().trim();
    const last = (input.lastName || input.last_name || '').toString().trim();
    const givenName = (input.name || input.fullName || input.full_name || '').toString().trim();
    const address = (input.address || input.street || input.propertyAddress || '').toString().trim();
    const city = (input.city || input.town || '').toString().trim();
    const state = (input.state || input.province || '').toString().trim();
    const zip = (input.zip || input.zipCode || input.postalCode || input.postal || '').toString().trim();
    const broker = (input.broker || input.brokerName || input.brokerage || input.agency || '').toString().trim();
    const openHouse = (
      input.openHouse ||
      input.open_house ||
      input.openHouseTime ||
      input.showing ||
      ''
    )
      .toString()
      .trim();
    const url = (input.url || input.link || input.listingUrl || input.listingURL || input.propertyUrl || '')
      .toString()
      .trim();
    const phoneRaw = (input.phone || input.number || input.phoneNumber || input.mobile || '').toString();
    const email = (input.email || '').toString().trim();
    const company = (input.company || broker || '').toString().trim();

    let name = givenName;
    if (!name) name = [first, last].filter(Boolean).join(' ');
    let firstName = first;
    let lastName = last;
    // Derive a first name from a full name, but never from a property address
    // or a company/business name (company-only lead exports).
    if (!firstName && name && name !== address && name !== company && (givenName || !address)) {
      const parts = name.split(/\s+/);
      firstName = parts.shift() || '';
      lastName = parts.join(' ');
    }
    if (!name) name = address || broker || phoneRaw.trim() || 'Unknown';

    const tags = Array.isArray(input.tags)
      ? input.tags.map((t) => String(t).trim()).filter(Boolean)
      : (input.tags || '')
          .toString()
          .split(/[,;|]/)
          .map((t) => t.trim())
          .filter(Boolean);
    if (openHouse && !tags.includes('open-house')) tags.push('open-house');

    return {
      id: input.id || uid(),
      name,
      firstName,
      lastName,
      phone: phoneRaw.trim(),
      email,
      company,
      broker: broker || company,
      address,
      city,
      state,
      zip,
      openHouse,
      url,
      tags,
      source: (input.source || 'Manual').toString().trim(),
      notes: (input.notes || '').toString().trim(),
      unsubscribed: Boolean(input.unsubscribed),
      createdAt: input.createdAt || new Date().toISOString(),
    };
  }

  addLeads(leads, source = 'Import') {
    const cleaned = [];
    const seen = new Set(this.data.leads.map(leadKey));
    for (const raw of leads) {
      const lead = this.normalizeLead({ source, ...raw });
      const key = leadKey(lead);
      if (!key) continue;
      if (seen.has(key)) continue;
      seen.add(key);
      this.data.leads.push(lead);
      cleaned.push(lead);
    }
    this.log('import', `Imported ${cleaned.length} lead${cleaned.length === 1 ? '' : 's'}`, {
      count: cleaned.length,
      source,
    });
    this.save();
    return cleaned;
  }

  updateLead(id, patch) {
    const idx = this.data.leads.findIndex((l) => l.id === id);
    if (idx === -1) return null;
    const merged = this.normalizeLead({ ...this.data.leads[idx], ...patch });
    merged.id = id;
    this.data.leads[idx] = merged;
    this.save();
    return merged;
  }

  deleteLeads(ids) {
    const set = new Set(ids);
    const before = this.data.leads.length;
    this.data.leads = this.data.leads.filter((l) => !set.has(l.id));
    this.log('delete', `Removed ${before - this.data.leads.length} lead(s)`);
    this.save();
    return this.data.leads.length;
  }

  // ---------- Templates ----------
  saveTemplate(tpl) {
    if (tpl.id) {
      const idx = this.data.templates.findIndex((t) => t.id === tpl.id);
      if (idx !== -1) {
        this.data.templates[idx] = { ...this.data.templates[idx], ...tpl };
        this.save();
        return this.data.templates[idx];
      }
    }
    const created = {
      id: tpl.id || uid(),
      name: tpl.name || 'Untitled template',
      body: tpl.body || '',
      createdAt: new Date().toISOString(),
    };
    this.data.templates.push(created);
    this.save();
    return created;
  }

  deleteTemplate(id) {
    this.data.templates = this.data.templates.filter((t) => t.id !== id);
    this.save();
  }

  // ---------- Campaigns ----------
  createCampaign(input) {
    const leads = this.data.leads.filter((l) => (input.leadIds || []).includes(l.id));
    const campaign = {
      id: uid(),
      name: input.name || 'Untitled campaign',
      body: input.body || '',
      signature: input.signature || '',
      status: 'draft',
      leadIds: leads.map((l) => l.id),
      recipients: leads.map((l) => ({
        id: uid(),
        leadId: l.id,
        name: l.name,
        firstName: l.firstName,
        lastName: l.lastName,
        phone: l.phone,
        email: l.email,
        company: l.company,
        broker: l.broker,
        address: l.address,
        city: l.city,
        state: l.state,
        zip: l.zip,
        openHouse: l.openHouse,
        url: l.url,
        status: 'pending',
        message: '',
        sentAt: null,
        repliedAt: null,
        error: null,
      })),
      sendDelayMin: input.sendDelayMin ?? this.data.settings.delayMin,
      sendDelayMax: input.sendDelayMax ?? this.data.settings.delayMax,
      createdAt: new Date().toISOString(),
      startedAt: null,
      completedAt: null,
    };
    this.data.campaigns.unshift(campaign);
    this.log('campaign', `Created campaign "${campaign.name}"`, {
      campaignId: campaign.id,
      count: campaign.recipients.length,
    });
    this.save();
    return campaign;
  }

  updateCampaign(id, patch) {
    const c = this.data.campaigns.find((x) => x.id === id);
    if (!c) return null;
    Object.assign(c, patch);
    this.save();
    return c;
  }

  deleteCampaign(id) {
    this.data.campaigns = this.data.campaigns.filter((c) => c.id !== id);
    this.save();
  }

  getCampaign(id) {
    return this.data.campaigns.find((c) => c.id === id) || null;
  }

  setRecipientStatus(campaignId, recipientId, status, extra = {}) {
    const c = this.getCampaign(campaignId);
    if (!c) return null;
    const r = c.recipients.find((x) => x.id === recipientId);
    if (!r) return null;
    r.status = status;
    Object.assign(r, extra);
    this.save();
    return r;
  }

  markReplied(campaignId, recipientId, replied = true) {
    const c = this.getCampaign(campaignId);
    if (!c) return false;
    const r = c.recipients.find((x) => x.id === recipientId);
    if (!r) return false;
    if (replied) {
      r.status = 'replied';
      r.repliedAt = r.repliedAt || new Date().toISOString();
      if (!r.sentAt) r.sentAt = new Date().toISOString();
    } else {
      r.status = r.sentAt ? 'sent' : 'pending';
      r.repliedAt = null;
    }
    this.save();
    return true;
  }

  simulateReplies(campaignId, rate = 0.28) {
    const c = this.getCampaign(campaignId);
    if (!c) return 0;
    let count = 0;
    for (const r of c.recipients) {
      if (r.status === 'sent' && Math.random() < rate) {
        r.status = 'replied';
        r.repliedAt = new Date().toISOString();
        count++;
      }
    }
    if (count) {
      this.log('reply', `${count} simulated repl${count === 1 ? 'y' : 'ies'} recorded`, {
        campaignId,
      });
    }
    this.save();
    return count;
  }
}

function normalizePhone(phone) {
  if (!phone) return '';
  return phone.toString().replace(/[^\d]/g, '');
}

/**
 * Dedupe key for a lead. Phone-first, then email, listing URL, address, or
 * name + company. This lets phone-less imports (Zillow open houses, etc.)
 * coexist without collapsing every row into one.
 */
function leadKey(lead = {}) {
  const phone = normalizePhone(lead.phone);
  if (phone.length >= 10 && phone.length <= 15) return `p:${phone}`;

  const email = String(lead.email || '').trim().toLowerCase();
  if (email) return `e:${email}`;

  const url = String(lead.url || '').trim().toLowerCase().replace(/[?#].*$/, '').replace(/\/+$/, '');
  if (url) return `u:${url}`;

  const address = [lead.address, lead.city, lead.zip]
    .filter(Boolean)
    .join('|')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  if (address) return `a:${address}`;

  const name = [lead.name, lead.company]
    .filter(Boolean)
    .join('|')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  if (name && name !== 'unknown') return `n:${name}`;

  return '';
}

/**
 * Render a message body for a single lead.
 * Supported: {{first_name}}, {{last_name}}, {{name}}, {{phone}}, {{email}},
 *            {{company}}, {{sender_name}}, {{signature}}, {{tag}}
 * Spintax:   {option a|option b|option c}
 */
function renderMessage(body, lead = {}, settings = {}, options = {}) {
  const spintax = options.spintax ?? settings.spintax ?? true;
  const leadTags = Array.isArray(lead.tags) ? lead.tags : [];
  const values = {
    first_name: lead.firstName || '',
    last_name: lead.lastName || '',
    name: lead.name || '',
    full_name: lead.name || '',
    phone: lead.phone || '',
    email: lead.email || '',
    company: lead.company || lead.broker || settings.company || '',
    broker: lead.broker || lead.company || '',
    address: lead.address || '',
    city: lead.city || '',
    state: lead.state || '',
    zip: lead.zip || lead.zipCode || '',
    open_house: lead.openHouse || lead.open_house || '',
    url: lead.url || lead.link || '',
    sender_name: settings.senderName || '',
    signature: settings.signature || '',
    tag: leadTags[0] || '',
  };

  let out = String(body || '');

  const substitute = (token) => {
    const key = token.trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(values, key)) {
      return values[key] ?? '';
    }
    return `{{${token}}}`; // leave unknown tokens untouched
  };

  out = out.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, token) => substitute(token));

  if (spintax) {
    // Resolve innermost spintax groups. Guard against runaway loops.
    let guard = 0;
    const re = /\{([^{}]*\|[^{}]*)\}/;
    let match;
    while ((match = re.exec(out)) && guard < 500) {
      const choices = match[1].split('|');
      const pick = choices[Math.floor(Math.random() * choices.length)];
      out = out.slice(0, match.index) + pick + out.slice(match.index + match[0].length);
      guard++;
    }
  }

  return out.trim();
}

module.exports = {
  Store,
  renderMessage,
  normalizePhone,
  uid,
  defaultState,
};
