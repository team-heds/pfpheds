const test = require('node:test')
const assert = require('node:assert/strict')

const {
  MAX_ATTEMPTS,
  buildApplicationNotification,
  buildOfferNotification,
  notifyNewApplications,
  notifyPendingOffers,
  parseRecipients,
  startJobmatchingNotifier
} = require('../supabase/jobmatchingNotifier')

const OFFER = {
  id: 'offer-1',
  institution_name: 'Clinique <Test> & Cie',
  is_partner: true,
  title: 'Physiothérapeute 80 %',
  offer_type: 'emploi',
  domain: 'musculo',
  canton: 'VS',
  locality: 'Sion',
  workload: '80 %',
  deadline: '2027-01-31',
  contact_name: 'Alex Exemple',
  contact_email: 'alex@example.invalid',
  notify_attempts: 0
}

// Client Supabase factice : enregistre la requête de lecture et les mises à jour.
function createClient(rows, { failRead = null } = {}) {
  const calls = { filters: [], updates: [] }
  const client = {
    calls,
    from(table) {
      assert.equal(table, 'jobmatching_offers')
      const query = {
        select() { return query },
        eq(column, value) { calls.filters.push(['eq', column, value]); return query },
        is(column, value) { calls.filters.push(['is', column, value]); return query },
        lt(column, value) { calls.filters.push(['lt', column, value]); return query },
        order() { return query },
        limit() { return Promise.resolve(failRead ? { data: null, error: failRead } : { data: rows, error: null }) },
        update(changes) {
          return { eq: (_column, id) => { calls.updates.push({ id, changes }); return Promise.resolve({ error: null }) } }
        }
      }
      return query
    }
  }
  return client
}

const silentLogger = { info() {}, warn() {}, error() {}, log() {} }

test('reads only pending offers that were not announced yet', async () => {
  const client = createClient([])
  await notifyPendingOffers({ client, transport: { sendMail: async () => {} }, recipients: ['a@b.ch'], from: 'a@b.ch', adminUrl: 'https://x.test/admin', logger: silentLogger })
  assert.deepEqual(client.calls.filters, [
    ['eq', 'status', 'pending'],
    ['is', 'notified_at', null],
    ['lt', 'notify_attempts', MAX_ATTEMPTS]
  ])
})

test('sends one e-mail per pending offer and marks it as announced', async () => {
  const client = createClient([OFFER])
  const mails = []
  const sent = await notifyPendingOffers({
    client,
    transport: { sendMail: async (mail) => mails.push(mail) },
    recipients: ['admin@example.invalid'],
    from: 'jobmatching@example.invalid',
    adminUrl: 'https://hedsvs.ch/admin/jobmatching',
    logger: silentLogger
  })
  assert.equal(sent, 1)
  assert.equal(mails[0].to, 'admin@example.invalid')
  assert.match(mails[0].subject, /nouvelle offre à valider/)
  assert.match(mails[0].text, /https:\/\/hedsvs\.ch\/admin\/jobmatching/)
  assert.equal(client.calls.updates.length, 1)
  assert.ok(client.calls.updates[0].changes.notified_at)
})

test('a failed delivery counts an attempt and leaves the offer to retry', async () => {
  const client = createClient([{ ...OFFER, notify_attempts: 2 }])
  const sent = await notifyPendingOffers({
    client,
    transport: { sendMail: async () => { throw new Error('SMTP down') } },
    recipients: ['admin@example.invalid'],
    from: 'jobmatching@example.invalid',
    adminUrl: 'https://hedsvs.ch/admin/jobmatching',
    logger: silentLogger
  })
  assert.equal(sent, 0)
  assert.deepEqual(client.calls.updates, [{ id: 'offer-1', changes: { notify_attempts: 3 } }])
})

test('the e-mail escapes what the institution typed', () => {
  const { html, text } = buildOfferNotification(OFFER, 'https://hedsvs.ch/admin/jobmatching')
  assert.doesNotMatch(html, /<Test>/)
  assert.match(html, /Clinique &lt;Test&gt; &amp; Cie/)
  assert.match(text, /Partenaire HEdS/)
  assert.match(text, /31 janvier 2027/)
})

test('recipients are parsed and invalid addresses dropped', () => {
  assert.deepEqual(parseRecipients(' a@b.ch, pas-une-adresse ,c@d.ch '), ['a@b.ch', 'c@d.ch'])
})

test('the notifier stays off without SMTP or sender', () => {
  assert.equal(startJobmatchingNotifier({ client: createClient([]), environment: {}, transport: null, logger: silentLogger }), null)
  assert.equal(
    startJobmatchingNotifier({ client: createClient([]), environment: { JOBMATCHING_NOTIFY_EMAIL: '' }, transport: { sendMail() {} }, logger: silentLogger }),
    null
  )
})

// Client factice pour les candidatures : deux tables, candidatures puis profils.
function createApplicationsClient(applications, profiles) {
  const calls = { filters: [], updates: [], profileIds: null }
  return {
    calls,
    from(table) {
      if (table === 'user_profiles') {
        return { select() { return { in: (_c, ids) => { calls.profileIds = ids; return Promise.resolve({ data: profiles, error: null }) } } } }
      }
      assert.equal(table, 'jobmatching_applications')
      const query = {
        select() { return query },
        eq(column, value) { calls.filters.push(['eq', column, value]); return query },
        is(column, value) { calls.filters.push(['is', column, value]); return query },
        lt(column, value) { calls.filters.push(['lt', column, value]); return query },
        order() { return query },
        limit() { return Promise.resolve({ data: applications, error: null }) },
        update(changes) {
          return { eq: (_column, id) => { calls.updates.push({ id, changes }); return Promise.resolve({ error: null }) } }
        }
      }
      return query
    }
  }
}

const APPLICATION = {
  id: 'app-1',
  user_id: 'user-1',
  message: 'Disponible dès mars <b>',
  notify_attempts: 0,
  offer: { title: 'Physiothérapeute 80 %', institution_name: 'Clinique', contact_name: 'Alex', contact_email: 'rh@clinique.invalid', application_mode: 'plateforme' }
}
const PROFILE = { user_id: 'user-1', email: 'eli@students.invalid', forname: 'Eli', family_name: 'Exemple', pfp_cohort: 'PFP2A' }

test('a new application is sent once to the institution, replying to the student', async () => {
  const client = createApplicationsClient([APPLICATION], [PROFILE])
  const mails = []
  const sent = await notifyNewApplications({ client, transport: { sendMail: async (mail) => mails.push(mail) }, from: 'jobmatching@example.invalid', logger: silentLogger })
  assert.equal(sent, 1)
  assert.deepEqual(client.calls.filters, [
    ['eq', 'status', 'envoyee'],
    ['is', 'notified_at', null],
    ['lt', 'notify_attempts', MAX_ATTEMPTS]
  ])
  assert.deepEqual(client.calls.profileIds, ['user-1'])
  assert.equal(mails[0].to, 'rh@clinique.invalid')
  assert.equal(mails[0].replyTo, 'eli@students.invalid')
  assert.match(mails[0].subject, /Eli Exemple/)
  assert.match(mails[0].text, /Disponible dès mars/)
  assert.ok(client.calls.updates[0].changes.notified_at)
})

test('the application e-mail escapes the student message and copes without a profile', () => {
  const { html, replyTo, text } = buildApplicationNotification(APPLICATION, null)
  assert.doesNotMatch(html, /<b>/)
  assert.equal(replyTo, undefined)
  assert.match(text, /contactez la HEdS/)
})

test('a failed application e-mail counts an attempt', async () => {
  const client = createApplicationsClient([APPLICATION], [PROFILE])
  const sent = await notifyNewApplications({ client, transport: { sendMail: async () => { throw new Error('SMTP down') } }, from: 'a@b.ch', logger: silentLogger })
  assert.equal(sent, 0)
  assert.deepEqual(client.calls.updates, [{ id: 'app-1', changes: { notify_attempts: 1 } }])
})
