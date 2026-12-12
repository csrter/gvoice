'use strict';

/**
 * Demo data used only when SMOKE_TEST is set (screenshots / smoke checks).
 * Never runs in a normal launch.
 */

const FIRST = [
  'Sarah', 'Marcus', 'Priya', 'Diego', 'Emma', 'Liam', 'Noah', 'Olivia', 'Ava', 'Ethan',
  'Mia', 'Lucas', 'Sofia', 'Henry', 'Amara', 'Kai', 'Elena', 'Omar', 'Chloe', 'Raj',
  'Isabella', 'Mateo', 'Nora', 'Felix', 'Zoe', 'Andre',
];
const LAST = [
  'Jones', 'Chen', 'Patel', 'Rivera', 'Wilson', 'Okafor', 'Kim', 'Nguyen', 'Rossi', 'Silva',
  'Ahmed', 'Fischer', 'Novak', 'Costa', 'Bennett', 'Park', 'Haddad', 'Moreau', 'Ibrahim', 'Tanaka',
  'Lopez', 'Schmidt', 'Dubois', 'Kowalski', 'Reed', 'Mensah',
];
const COMPANIES = [
  'Northwind Labs', 'Acme Inc.', 'Vertex Health', 'Blue Pine Co.', 'Orbit Media', 'Cedar & Co.',
  'Lumen Studio', 'Harbor Freight', 'Atlas Realty', 'Nova Fitness', 'Greenline', 'Summit Legal',
];
const TAGS = [['vip'], ['warm-lead'], ['demo-booked'], ['event-2026'], ['newsletter'], ['vip', 'warm-lead']];

function pick(arr, i) {
  return arr[i % arr.length];
}

function iso(daysAgo, hour = 10, min = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, min, 0, 0);
  return d.toISOString();
}

function seedDemo(store) {
  const data = store.data;
  const leads = [];
  for (let i = 0; i < 26; i++) {
    const first = pick(FIRST, i);
    const last = pick(LAST, i * 3 + 1);
    leads.push({
      id: `demo-lead-${i}`,
      name: `${first} ${last}`,
      firstName: first,
      lastName: last,
      phone: `555${String(1000000 + i * 137).slice(0, 7)}`,
      email: `${first.toLowerCase()}.${last.toLowerCase()}@example.com`,
      company: pick(COMPANIES, i * 5),
      tags: pick(TAGS, i),
      source: i < 18 ? 'Facebook Leads' : 'Referral',
      notes: '',
      unsubscribed: i === 7,
      createdAt: iso(20 - (i % 14), 9 + (i % 8)),
    });
  }

  const makeRecipients = (subset, opts) => {
    return subset.map((lead, i) => {
      const sent = opts.sentAll || i < opts.sentCount;
      const replied = sent && i < opts.repliedCount;
      const sentAt = sent ? iso(opts.daysAgo - (i % 3), 9 + (i % 9), (i * 7) % 60) : null;
      return {
        id: `rcpt-${opts.id}-${i}`,
        leadId: lead.id,
        name: lead.name,
        firstName: lead.firstName,
        lastName: lead.lastName,
        phone: lead.phone,
        email: lead.email,
        company: lead.company,
        status: replied ? 'replied' : sent ? 'sent' : 'pending',
        message:
          `Hi ${lead.firstName}! 👋 This is Alex from ${opts.senderCompany}.\n\n` +
          `I wanted to reach out about how we can help ${lead.company}. ` +
          `Would ${i % 2 ? 'tomorrow' : 'this week'} work for a quick call?`,
        sentAt,
        repliedAt: replied ? iso(Math.max(0, opts.daysAgo - (i % 3) - 1), 12 + (i % 6), (i * 11) % 60) : null,
        error: null,
      };
    });
  };

  const subset1 = leads.slice(0, 20);
  const subset2 = leads.slice(4, 18);
  const subset3 = leads.slice(6, 22);

  data.campaigns = [
    {
      id: 'demo-campaign-1',
      name: 'March re-engagement',
      body:
        'Hi {{first_name}}! 👋 We {miss you|haven’t connected in a while} at {{company}}.\n\n' +
        'Reply here and I’ll send over the details. 🚀',
      signature: '— Alex',
      status: 'completed',
      leadIds: subset1.map((l) => l.id),
      recipients: makeRecipients(subset1, {
        id: 'c1', sentAll: true, sentCount: 20, repliedCount: 7, daysAgo: 12, senderCompany: 'Northwind Labs',
      }),
      sendDelayMin: 15,
      sendDelayMax: 35,
      createdAt: iso(14, 11),
      startedAt: iso(12, 9),
      completedAt: iso(12, 10, 30),
    },
    {
      id: 'demo-campaign-2',
      name: 'Warm lead follow-up',
      body:
        'Hey {{first_name}}, just following up on my last message — {no rush at all|whenever you have a sec}.\n\n' +
        'Would {tomorrow|later this week} work for a quick call?',
      signature: '— Alex',
      status: 'completed',
      leadIds: subset2.map((l) => l.id),
      recipients: makeRecipients(subset2, {
        id: 'c2', sentAll: true, sentCount: 14, repliedCount: 5, daysAgo: 6, senderCompany: 'Northwind Labs',
      }),
      sendDelayMin: 20,
      sendDelayMax: 40,
      createdAt: iso(8, 14),
      startedAt: iso(6, 10),
      completedAt: iso(6, 11, 20),
    },
    {
      id: 'demo-campaign-3',
      name: 'Event invite — Summit 2026',
      body:
        'Hi {{first_name}}! We’re hosting an exclusive dinner during Summit 2026 and would love to have you.\n\n' +
        'Want me to save you a seat?',
      signature: '— Alex',
      status: 'paused',
      leadIds: subset3.map((l) => l.id),
      recipients: makeRecipients(subset3, {
        id: 'c3', sentAll: false, sentCount: 9, repliedCount: 2, daysAgo: 2, senderCompany: 'Northwind Labs',
      }),
      sendDelayMin: 15,
      sendDelayMax: 30,
      createdAt: iso(3, 16),
      startedAt: iso(2, 9),
      completedAt: null,
    },
    {
      id: 'demo-campaign-4',
      name: 'April newsletter blast',
      body:
        'Hi {{first_name}}, here’s what’s new at {{company}} this month — {new features|fresh updates|a few big wins}. 🎉',
      signature: '— Alex',
      status: 'draft',
      leadIds: leads.slice(0, 12).map((l) => l.id),
      recipients: makeRecipients(leads.slice(0, 12), {
        id: 'c4', sentAll: false, sentCount: 0, repliedCount: 0, daysAgo: 0, senderCompany: 'Northwind Labs',
      }),
      sendDelayMin: 15,
      sendDelayMax: 35,
      createdAt: iso(0, 8),
      startedAt: null,
      completedAt: null,
    },
  ];

  data.settings = {
    ...data.settings,
    senderName: 'Alex Rivera',
    company: 'Northwind Labs',
    googleEmail: 'alex@northwindlabs.com',
    signature: '— Alex\nNorthwind Labs',
    simulation: true,
  };

  data.activity = [
    { id: 'a1', type: 'campaign', message: 'Campaign "Warm lead follow-up" completed — 14 sent', meta: { campaignId: 'demo-campaign-2' }, ts: iso(6, 11, 20) },
    { id: 'a2', type: 'reply', message: '5 simulated replies recorded', meta: { campaignId: 'demo-campaign-2' }, ts: iso(6, 12) },
    { id: 'a3', type: 'campaign', message: 'Campaign "Event invite — Summit 2026" paused', meta: { campaignId: 'demo-campaign-3' }, ts: iso(2, 10) },
    { id: 'a4', type: 'import', message: 'Imported 18 leads', meta: { count: 18, source: 'Facebook Leads' }, ts: iso(9, 9) },
    { id: 'a5', type: 'campaign', message: 'Campaign "March re-engagement" completed — 20 sent', meta: { campaignId: 'demo-campaign-1' }, ts: iso(12, 10, 30) },
    { id: 'a6', type: 'reply', message: '7 simulated replies recorded', meta: { campaignId: 'demo-campaign-1' }, ts: iso(12, 13) },
  ];

  data.leads = leads;
  store.save();
}

module.exports = { seedDemo };
