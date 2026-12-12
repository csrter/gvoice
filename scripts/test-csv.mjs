import { createRequire } from 'node:module';
import { parseLeads } from '../src/lib/csv.js';

const require = createRequire(import.meta.url);
const { Store } = require('../electron/store.js');

const csv = `Name,Phone,Email,Company,Tags
Sarah Jones,(555) 123-4567,sarah@acme.com,Acme Inc.,vip;warm
Marcus Chen,5559876543,marcus@vertex.io,Vertex,
Bad Row,abc,,,`;

const r = parseLeads(csv, 'test.csv');
console.log('total', r.total, 'valid', r.leads.length, 'skipped', r.skipped);
console.log('mapping', r.mapping);

const json = JSON.stringify([
  { firstName: 'Ava', lastName: 'Mensah', phone: '+1 555 222 3333', company: 'Orbit' },
  { name: 'No Phone', phone: 'nope' },
]);
const j = parseLeads(json, 'test.json');
console.log('json valid', j.leads.length, 'skipped', j.skipped);

const semicolon = `first_name;last_name;mobile\nZoe;Schmidt;5551112222`;
const s = parseLeads(semicolon, 'test.txt');
console.log('semicolon valid', s.leads.length, s.leads[0] && s.leads[0].firstName, s.leads[0] && s.leads[0].phone);

// Zillow open-house export: no agent name / number, listing columns only.
const zillow = `"Agent Name","Agent Number","Address","City","Broker Name","Open House","Zip Code","URL"
"","","3423 E MARLETTE Avenue, Paradise Valley, AZ 85253","Paradise Valley","RETSY","Sat. 3-5pm","85253","https://www.zillow.com/homedetails/3423-E-Marlette/7805320_zpid/"
"","","4737 E CRYSTAL Lane, Paradise Valley, AZ 85253","Paradise Valley","RETSY","Sun. 1-3:30pm","85253","https://www.zillow.com/homedetails/4737-E-Crystal/7830906_zpid/"
"","","5115 E Berneil Drive, Paradise Valley, AZ 85253","Paradise Valley","eXp Realty","Sat. 10am-12pm","85253","https://www.zillow.com/homedetails/5115-E-Berneil/7829259_zpid/"`;
const z = parseLeads(zillow, 'zillow.csv');
console.log('zillow', z.leads.length, 'skipped', z.skipped, 'withoutPhone', z.withoutPhone);
console.log('zillow mapping', z.mapping);
console.log('zillow first', z.leads[0]);

// Google Maps scraper export: noisy "additionalInfo/..." columns appear before
// the real phone/company fields and used to steal the mapping.
const maps = `"additionalInfo/Payments/NFC mobile payments","additionalInfo/From the business/Identifies as Asian-owned","address","addressParts/city","addressParts/state","addressParts/postalCode","phone","phoneUnformatted","url","website","categoryName","title"
"TRUE","TRUE","123 Main St, Tampa, FL 33619","Tampa","FL","33619","(727) 946-2835","+17279462835","https://maps.google.com/x","https://phoenixpressurewash.us/","Pressure washing service","Phoenix Pressure Wash"`;
const g = parseLeads(maps, 'google-maps.csv');
console.log('maps', g.leads.length, 'phone', g.mapping.phone, 'company', g.mapping.company, g.leads[0]);

// Company-only outreach export.
const outreach = `company,company_original,phone,phone_display,category,city,state,website,rating,reviews,search_term,google_maps_url,name_flag,tier
"Acme Air","Acme Air",+19042744454,(904) 274-4454,"Air conditioning repair service",Jacksonville,FL,https://acme.com,4.9,10,"heavy equipment cleaning",https://maps.google.com/x,,adjacent`;
const o = parseLeads(outreach, 'outreach.csv');
console.log('outreach', o.leads.length, 'phone', o.mapping.phone, o.leads[0]);

// Verify store normalization (first-name derivation + tag splitting + dedupe)
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agv-test-'));
const store = new Store(dir);
const added = store.addLeads(r.leads, 'Test');
const dup = store.addLeads(r.leads, 'Test');
const lead = store.getState().leads[0];
console.log('normalized', lead.firstName, '|', lead.lastName, '|', JSON.stringify(lead.tags));
console.log('dedupe', added.length, dup.length);

const zAdded = store.addLeads(z.leads, 'Zillow');
const zDup = store.addLeads(z.leads, 'Zillow');
const zLead = store.getState().leads.find((l) => l.source === 'Zillow');
console.log('zillow store', zAdded.length, zDup.length);
console.log('zillow lead', JSON.stringify(zLead));

const oAdded = store.addLeads(o.leads, 'Outreach');
const oLead = store.getState().leads.find((l) => l.source === 'Outreach');
console.log('outreach store', oAdded.length, 'firstName', JSON.stringify(oLead && oLead.firstName), 'name', oLead && oLead.name);

fs.rmSync(dir, { recursive: true, force: true });

const ok =
  r.leads.length === 2 &&
  r.skipped === 1 &&
  r.leads[0].name === 'Sarah Jones' &&
  j.leads.length === 1 &&
  s.leads.length === 1 &&
  lead.firstName === 'Sarah' &&
  lead.lastName === 'Jones' &&
  lead.tags.length === 2 &&
  added.length === 2 &&
  dup.length === 0 &&
  z.leads.length === 3 &&
  z.skipped === 0 &&
  z.withoutPhone === 3 &&
  z.mapping.name === 'Agent Name' &&
  z.mapping.phone === 'Agent Number' &&
  z.mapping.address === 'Address' &&
  z.mapping.broker === 'Broker Name' &&
  z.mapping.openHouse === 'Open House' &&
  z.mapping.zip === 'Zip Code' &&
  z.mapping.url === 'URL' &&
  zAdded.length === 3 &&
  zDup.length === 0 &&
  zLead &&
  zLead.phone === '' &&
  zLead.firstName === '' &&
  zLead.name === '3423 E MARLETTE Avenue, Paradise Valley, AZ 85253' &&
  zLead.broker === 'RETSY' &&
  zLead.company === 'RETSY' &&
  zLead.openHouse === 'Sat. 3-5pm' &&
  zLead.zip === '85253' &&
  zLead.tags.includes('open-house') &&
  g.leads.length === 1 &&
  g.mapping.phone === 'phone' &&
  g.mapping.company === 'title' &&
  g.leads[0].phone === '(727) 946-2835' &&
  g.leads[0].name === 'Phoenix Pressure Wash' &&
  g.leads[0].company === 'Phoenix Pressure Wash' &&
  g.leads[0].address === '123 Main St, Tampa, FL 33619' &&
  g.leads[0].city === 'Tampa' &&
  g.leads[0].zip === '33619' &&
  o.leads.length === 1 &&
  o.mapping.phone === 'phone' &&
  o.leads[0].phone === '+19042744454' &&
  o.leads[0].name === 'Acme Air' &&
  o.leads[0].company === 'Acme Air' &&
  oAdded.length === 1 &&
  oLead &&
  oLead.firstName === '' &&
  oLead.phone === '+19042744454';

console.log(ok ? 'CSV TEST PASS' : 'CSV TEST FAIL');
process.exit(ok ? 0 : 1);
