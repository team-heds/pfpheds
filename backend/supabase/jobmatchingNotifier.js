// Jobmatching : prévient l'administration par e-mail quand une institution dépose une offre.
//
// Les offres arrivent par la fonction Supabase submit_jobmatching_offer (page publique, sans
// compte) avec le statut « pending ». Toutes les minutes, ce job lit les offres en attente qui
// n'ont pas encore été annoncées, envoie un e-mail à JOBMATCHING_NOTIFY_EMAIL avec le lien vers
// l'écran de validation, puis note notified_at. En cas d'échec d'envoi, il réessaie au cycle
// suivant (10 essais au plus par offre).
//
// Variables :
//   JOBMATCHING_NOTIFY_EMAIL   destinataire(s), séparés par des virgules (obligatoire pour activer)
//   JOBMATCHING_ADMIN_URL      lien de l'écran de validation (défaut : https://hedsvs.ch/admin/jobmatching)
//   SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, SMTP_FROM

const { logStructured, upstreamErrorContext } = require('../observability/logger')

const TABLE = 'jobmatching_offers'
const INTERVAL_MS = 60 * 1000
const MAX_ATTEMPTS = 10
const BATCH = 20

const OFFER_TYPES = { emploi: 'Emploi', remplacement: 'Remplacement', job_ete: 'Job d’été' }
const DOMAINS = {
  musculo: 'Musculo-squelettique',
  neuro_geriatrie: 'Neuro-gériatrie',
  soins_aigus: 'Soins aigus',
  readaptation: 'Réadaptation',
  ambulatoire: 'Ambulatoire',
  pediatrie: 'Pédiatrie'
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatDate(value) {
  if (!value) return ''
  const date = new Date(`${value}T12:00:00Z`)
  return new Intl.DateTimeFormat('fr-CH', { dateStyle: 'long', timeZone: 'Europe/Zurich' }).format(date)
}

function parseRecipients(value) {
  return String(value || '')
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(entry))
}

function resolveAdminUrl(environment = process.env) {
  const configured = String(environment.JOBMATCHING_ADMIN_URL || '').trim()
  return configured || 'https://hedsvs.ch/admin/jobmatching'
}

/** Construit l'e-mail annonçant une offre à valider (texte et HTML). */
function buildOfferNotification(offer, adminUrl) {
  const partner = offer.is_partner ? 'Partenaire HEdS' : 'Non partenaire (institution hors liste)'
  const facts = [
    ['Institution', `${offer.institution_name} · ${partner}`],
    ['Offre', offer.title],
    ['Type', OFFER_TYPES[offer.offer_type] || offer.offer_type],
    ['Domaine', DOMAINS[offer.domain] || offer.domain],
    ['Lieu', `${offer.locality} (${offer.canton})`],
    ['Taux', offer.workload],
    ['Date limite', formatDate(offer.deadline)],
    ['Contact', `${offer.contact_name} · ${offer.contact_email}`]
  ].filter(([, value]) => value)

  const subject = `Jobmatching : nouvelle offre à valider · ${offer.institution_name}`.slice(0, 200)
  const text = [
    'Une institution vient de déposer une offre sur jobmatching. Elle reste invisible tant qu’elle n’est pas validée.',
    '',
    ...facts.map(([label, value]) => `${label} : ${value}`),
    '',
    `Valider ou refuser : ${adminUrl}`
  ].join('\n')

  const rows = facts
    .map(
      ([label, value]) =>
        `<tr><td style="padding:6px 16px 6px 0;color:#57544b;white-space:nowrap">${escapeHtml(label)}</td><td style="padding:6px 0;color:#26231c">${escapeHtml(value)}</td></tr>`
    )
    .join('')
  const html = `<!doctype html><html lang="fr"><body style="margin:0;padding:24px;background:#f7f7f5;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5">
<div style="max-width:560px;margin:0 auto;padding:28px;background:#ffffff;border:1px solid #ebeae5;border-radius:20px">
<div style="width:36px;height:6px;border-radius:3px;background:#f3c300;margin-bottom:18px"></div>
<h1 style="margin:0 0 8px;font-size:22px;color:#26231c">Nouvelle offre à valider</h1>
<p style="margin:0 0 18px;color:#57544b">Une institution vient de déposer une offre sur jobmatching. Elle reste invisible tant qu’elle n’est pas validée.</p>
<table role="presentation" style="border-collapse:collapse;margin-bottom:22px">${rows}</table>
<a href="${escapeHtml(adminUrl)}" style="display:inline-block;padding:12px 22px;background:#f3c300;color:#26231c;border-radius:999px;font-weight:bold;text-decoration:none">Ouvrir la validation</a>
</div></body></html>`

  return { subject, text, html }
}

function createSmtpTransport(environment = process.env) {
  if (!environment.SMTP_HOST) return null
  const nodemailer = require('nodemailer')
  const port = Number(environment.SMTP_PORT) || 587
  return nodemailer.createTransport({
    host: environment.SMTP_HOST,
    port,
    secure: String(environment.SMTP_SECURE || '').toLowerCase() === 'true' || port === 465,
    auth: environment.SMTP_USER ? { user: environment.SMTP_USER, pass: environment.SMTP_PASS || '' } : undefined
  })
}

/**
 * Un cycle d'annonce : renvoie le nombre d'e-mails envoyés.
 * `client` est le client Supabase serveur (service_role), `transport` un transport nodemailer.
 */
async function notifyPendingOffers({ client, transport, recipients, from, adminUrl, logger = console }) {
  const { data, error } = await client
    .from(TABLE)
    .select('id, institution_name, is_partner, title, offer_type, domain, canton, locality, workload, deadline, contact_name, contact_email, notify_attempts')
    .eq('status', 'pending')
    .is('notified_at', null)
    .lt('notify_attempts', MAX_ATTEMPTS)
    .order('created_at', { ascending: true })
    .limit(BATCH)
  if (error) throw error

  let sent = 0
  for (const offer of data || []) {
    const message = buildOfferNotification(offer, adminUrl)
    try {
      await transport.sendMail({ from, to: recipients.join(', '), ...message })
      const { error: updateError } = await client
        .from(TABLE)
        .update({ notified_at: new Date().toISOString() })
        .eq('id', offer.id)
      if (updateError) throw updateError
      sent += 1
    } catch (sendError) {
      await client
        .from(TABLE)
        .update({ notify_attempts: (offer.notify_attempts || 0) + 1 })
        .eq('id', offer.id)
      logStructured(
        'error',
        upstreamErrorContext(sendError, {
          event: 'jobmatching.notify-error',
          service: 'smtp',
          operation: 'jobmatching-offer-notification'
        }),
        logger
      )
    }
  }
  return sent
}

/** Démarre l'annonce périodique ; ne fait rien (et le dit) si l'e-mail n'est pas configuré. */
function startJobmatchingNotifier({
  client,
  environment = process.env,
  transport = createSmtpTransport(environment),
  logger = console,
  intervalMs = INTERVAL_MS
}) {
  const recipients = parseRecipients(environment.JOBMATCHING_NOTIFY_EMAIL)
  if (!client || !transport || !recipients.length) {
    logger.info?.('[JOBMATCHING] Annonce des offres par e-mail désactivée (SMTP_HOST ou JOBMATCHING_NOTIFY_EMAIL manquant).')
    return null
  }
  const from = environment.SMTP_FROM || environment.SMTP_USER || recipients[0]
  const adminUrl = resolveAdminUrl(environment)
  let running = false

  const run = async () => {
    if (running) return
    running = true
    try {
      await notifyPendingOffers({ client, transport, recipients, from, adminUrl, logger })
    } catch (error) {
      if (['42P01', 'PGRST205'].includes(error?.code)) return
      logStructured(
        'error',
        upstreamErrorContext(error, {
          event: 'jobmatching.notify-read-error',
          service: 'supabase',
          operation: 'jobmatching-pending-offers'
        }),
        logger
      )
    } finally {
      running = false
    }
  }

  run()
  const timer = setInterval(run, intervalMs)
  timer.unref?.()
  return timer
}

module.exports = {
  MAX_ATTEMPTS,
  buildOfferNotification,
  createSmtpTransport,
  notifyPendingOffers,
  parseRecipients,
  resolveAdminUrl,
  startJobmatchingNotifier
}
