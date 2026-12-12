import Papa from 'papaparse';
import { isValidPhone } from './utils.js';

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const PHONE_EXACT = new Set([
  'phone',
  'phonenumber',
  'phonenumbers',
  'phone1',
  'phone2',
  'phone3',
  'phonedisplay',
  'phoneformatted',
  'phoneunformatted',
  'telephone',
  'telephonenumber',
  'mobile',
  'mobilenumber',
  'mobilephone',
  'cell',
  'cellnumber',
  'cellphone',
  'number',
  'tel',
  'whatsapp',
  'msisdn',
]);

/**
 * Match phone columns without letting unrelated scraper metadata win.
 * Google Maps exports, for example, include a boolean column called
 * "additionalInfo/Payments/NFC mobile payments" before the real phone column;
 * a naive /mobile/ test maps that instead.
 */
function isPhoneField(key) {
  if (!key) return false;
  if (PHONE_EXACT.has(key)) return true;
  if (/^phone/.test(key)) return true;
  if (/(phone|telephone)$/.test(key)) return true;
  if (/^whatsapp/.test(key) || /^msisdn/.test(key)) return true;
  return /^(agent|contact|business|company|office|direct|primary|secondary|work|home|main|owner|cell|mobile)number$/.test(
    key
  );
}

const COMPANY_EXACT = new Set([
  'company',
  'companyname',
  'companyoriginal',
  'business',
  'businessname',
  'organization',
  'organisation',
  'org',
  'employer',
  'firm',
  'broker',
  'brokername',
  'brokerage',
  'agency',
  'office',
  'account',
  'accountname',
]);

function isCompanyField(key) {
  if (!key) return false;
  if (COMPANY_EXACT.has(key)) return true;
  return (
    /^(company|business|organization|organisation|broker|brokerage|agency|employer|firm)/.test(key) ||
    /(company|business|organization|organisation|brokerage|agency)$/.test(key)
  );
}

function buildMapping(fields) {
  const map = {
    first: null,
    last: null,
    name: null,
    phone: null,
    email: null,
    company: null,
    tags: null,
    notes: null,
    address: null,
    city: null,
    state: null,
    zip: null,
    broker: null,
    openHouse: null,
    url: null,
  };

  // Nested paths such as "addressParts/city" (Google Maps exports) are useful
  // for address parts, but their other leaves are metadata and must never win
  // over a real top-level "phone" or "company" column. Process flat columns
  // first so exact fields always take priority.
  const flatFields = fields.filter((f) => !String(f).includes('/'));
  const nestedFields = fields.filter((f) => String(f).includes('/'));

  for (const field of flatFields) {
    const key = norm(field);
    if (!key) continue;

    // Business names in listing/business exports double as the display name
    // and the company; both make messages and the lead table readable.
    if (/^(title|businessname|companyname)$/.test(key)) {
      if (map.name == null) map.name = field;
      if (map.company == null) map.company = field;
      continue;
    }

    if (
      map.first == null &&
      /^(first|firstname|givenname|given|agentfirstname|ownerfirstname|contactfirstname)$/.test(key)
    )
      map.first = field;
    else if (
      map.last == null &&
      /^(last|lastname|surname|familyname|family|agentlastname|ownerlastname|contactlastname)$/.test(key)
    )
      map.last = field;
    else if (map.phone == null && isPhoneField(key)) map.phone = field;
    else if (map.email == null && /^(email|emailaddress|mail|contactemail|owneremail)$/.test(key)) map.email = field;
    else if (map.company == null && isCompanyField(key)) map.company = field;
    else if (
      map.address == null &&
      /^(address|street|streetaddress|propertyaddress|fulladdress|formattedaddress|listingaddress|location|address1|addressline1)$/.test(
        key
      )
    )
      map.address = field;
    else if (map.city == null && /^(city|town|locality|formattedlocality)$/.test(key)) map.city = field;
    else if (map.state == null && /^(state|province|region|statecode)$/.test(key)) map.state = field;
    else if (map.zip == null && /^(zip|zipcode|postal|postalcode|postcode|postalcode5)$/.test(key)) map.zip = field;
    else if (map.openHouse == null && /(openhouse|openhousetime|opening|showing|showtime)/.test(key))
      map.openHouse = field;
    else if (map.url == null && /(url|link|listingurl|propertyurl|profile|website)$/.test(key)) map.url = field;
    else if (map.tags == null && /(tag|segment|list|label|group|category)/.test(key)) map.tags = field;
    else if (map.notes == null && /(note|comment|remark|description)/.test(key)) map.notes = field;
    else if (
      map.name == null &&
      /(agentname|ownername|contactname|fullname|^name$|^contact$|^lead$|^customer$|^business$)/.test(key)
    )
      map.name = field;
  }

  for (const field of nestedFields) {
    const leaf = norm(String(field).split('/').pop());
    if (!leaf) continue;
    if (map.address == null && /^(street|address)$/.test(leaf)) map.address = field;
    else if (map.city == null && /^(city|town|locality)$/.test(leaf)) map.city = field;
    else if (map.state == null && /^(state|province|region)$/.test(leaf)) map.state = field;
    else if (map.zip == null && /^(zip|zipcode|postal|postalcode|postcode)$/.test(leaf)) map.zip = field;
  }

  // "Broker Name" usually also becomes the company. Attribute it explicitly
  // when the company rule consumed it first.
  if (map.broker == null) {
    const brokerField = flatFields.find((f) => /(broker|brokerage|agency)/.test(norm(f)));
    if (brokerField) map.broker = brokerField;
  }

  return map;
}

function rowToLead(row, map) {
  const get = (field) => (field ? row[field] : '');
  const first = String(get(map.first) || '').trim();
  const last = String(get(map.last) || '').trim();
  const name = String(get(map.name) || '').trim();
  const broker = String(get(map.broker) || '').trim();
  const company = String(get(map.company) || '').trim() || broker;
  const address = String(get(map.address) || '').trim();
  // Give business/listing rows a readable label so previews and the lead table
  // never show a blank row. Person names win, then property addresses, then the
  // company/broker for company-only exports.
  const displayName = name || [first, last].filter(Boolean).join(' ') || address || company || broker;

  return {
    firstName: first,
    lastName: last,
    name: displayName,
    phone: String(get(map.phone) || '').trim(),
    email: String(get(map.email) || '').trim(),
    company,
    broker: broker || company,
    address,
    city: String(get(map.city) || '').trim(),
    state: String(get(map.state) || '').trim(),
    zip: String(get(map.zip) || '').trim(),
    openHouse: String(get(map.openHouse) || '').trim(),
    url: String(get(map.url) || '').trim(),
    tags: get(map.tags) || '',
    notes: get(map.notes) || '',
  };
}

function looksLikeEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim());
}

/**
 * A row is importable if we have at least one way to identify or reach it:
 * a phone number, an email, a property/street address, or a listing URL.
 * Phone-less rows are valid (e.g. Zillow open-house exports).
 */
export function isImportableLead(lead = {}) {
  return (
    isValidPhone(lead.phone) ||
    looksLikeEmail(lead.email) ||
    Boolean(String(lead.address || '').trim()) ||
    Boolean(String(lead.url || '').trim())
  );
}

function summarize(leads, skipped, total, fields, preview, mapping, extra = {}) {
  return {
    leads,
    skipped,
    total,
    fields,
    mapping,
    preview,
    withoutPhone: leads.filter((l) => !isValidPhone(l.phone)).length,
    ...extra,
  };
}

/**
 * Parse CSV/TSV/text/JSON into normalized lead rows plus a preview + warnings.
 *
 * Supports generic contact exports as well as listing-scraper exports such as:
 * Agent Name, Agent Number, Address, City, Broker Name, Open House, Zip Code, URL
 */
export function parseLeads(content, filename = '') {
  const text = String(content || '').replace(/^\uFEFF/, '');
  const trimmed = text.trim();

  if (!trimmed) {
    return summarize([], 0, 0, [], [], null, { error: 'File is empty.' });
  }

  // JSON array support
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed) ? parsed : parsed.leads || [];
      const leads = arr.map((o) => ({
        firstName: o.firstName || o.first_name || '',
        lastName: o.lastName || o.last_name || '',
        name: o.name || o.fullName || o.full_name || '',
        phone: String(o.phone || o.number || o.mobile || o.phoneNumber || '').trim(),
        email: o.email || '',
        company: o.company || o.broker || o.brokerName || '',
        broker: o.broker || o.brokerName || o.brokerage || o.company || '',
        address: o.address || o.street || o.propertyAddress || '',
        city: o.city || '',
        state: o.state || '',
        zip: o.zip || o.zipCode || o.postalCode || '',
        openHouse: o.openHouse || o.open_house || '',
        url: o.url || o.link || o.listingUrl || '',
        tags: Array.isArray(o.tags) ? o.tags.join(',') : o.tags || '',
        notes: o.notes || '',
      }));
      const valid = leads.filter(isImportableLead);
      return summarize(
        valid,
        leads.length - valid.length,
        leads.length,
        Object.keys(arr[0] || {}),
        leads.slice(0, 8),
        null
      );
    } catch (_) {
      /* fall through to CSV */
    }
  }

  const result = Papa.parse(trimmed, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim(),
  });

  const fields = result.meta.fields || [];
  const map = buildMapping(fields);
  const rows = (result.data || []).filter((r) => r && Object.keys(r).length);
  const leads = rows.map((r) => rowToLead(r, map));
  const valid = leads.filter(isImportableLead);

  return summarize(valid, leads.length - valid.length, leads.length, fields, leads.slice(0, 8), map, {
    delimiter: result.meta.delimiter,
  });
}
