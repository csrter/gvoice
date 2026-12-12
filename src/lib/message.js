export const TOKENS = [
  { token: 'first_name', label: 'First name', sample: 'Sarah' },
  { token: 'last_name', label: 'Last name', sample: 'Jones' },
  { token: 'name', label: 'Full name', sample: 'Sarah Jones' },
  { token: 'company', label: 'Company / broker', sample: 'Acme Inc.' },
  { token: 'phone', label: 'Phone', sample: '(555) 123-4567' },
  { token: 'email', label: 'Email', sample: 'sarah@acme.com' },
  { token: 'address', label: 'Address', sample: '123 Main St' },
  { token: 'city', label: 'City', sample: 'Scottsdale' },
  { token: 'zip', label: 'ZIP code', sample: '85251' },
  { token: 'open_house', label: 'Open house', sample: 'Sat. 3-5pm' },
  { token: 'url', label: 'Listing URL', sample: 'https://…' },
  { token: 'sender_name', label: 'Your name', sample: 'Alex' },
  { token: 'signature', label: 'Signature', sample: '— Alex' },
];

const VALUES = (lead = {}, settings = {}) => {
  const tags = Array.isArray(lead.tags) ? lead.tags : [];
  return {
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
    tag: tags[0] || '',
  };
};

/**
 * Mirrors electron/store.js renderMessage so the composer preview matches
 * exactly what gets sent.
 */
export function renderMessage(body, lead = {}, settings = {}, options = {}) {
  const spintax = options.spintax ?? settings.spintax ?? true;
  const values = VALUES(lead, settings);

  let out = String(body || '');

  out = out.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (full, token) => {
    const key = token.trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(values, key)) {
      return values[key] ?? '';
    }
    return full;
  });

  if (spintax) {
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

export function appendSignature(body, signature) {
  const sig = (signature || '').trim();
  if (!sig) return body;
  if (/\{\{\s*signature\s*\}\}/i.test(body || '')) return body;
  return `${String(body || '').trim()}\n\n${sig}`;
}

export function unknownTokens(body) {
  const known = new Set(TOKENS.map((t) => t.token));
  const found = new Set();
  String(body || '').replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, token) => {
    const key = token.trim().toLowerCase();
    if (!known.has(key)) found.add(token);
    return _;
  });
  return [...found];
}

/** Count spintax variation combinations (capped for display). */
export function variationCount(body) {
  const groups = [...String(body || '').matchAll(/\{([^{}]*\|[^{}]*)\}/g)];
  if (!groups.length) return 1;
  let total = 1;
  for (const g of groups) {
    total *= g[1].split('|').length;
    if (total > 999999) return 999999;
  }
  return total;
}
