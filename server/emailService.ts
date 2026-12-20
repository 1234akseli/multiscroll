import fs from 'fs';
import path from 'path';
import nodemailer, { type Transporter } from 'nodemailer';

export type EmailCategory =
  | 'security_code'
  | 'subscription_receipt'
  | 'ad_receipt'
  | 'tip_receipt'
  | 'tip_received'
  | 'owner_payment_alert'
  | 'payout_confirmation'
  | 'friend_invite'
  | 'support_request'
  | 'support_confirmation';

export type EmailDeliveryMode = 'smtp' | 'preview' | 'logged';

export interface EmailOutboxRecord {
  id: string;
  toEmail: string;
  category: EmailCategory;
  subject: string;
  deliveryMode: EmailDeliveryMode;
  previewUrl?: string | null;
  messageId?: string;
  ownerUid?: string;
  ownerUsername?: string;
  recipientUsername?: string;
  createdAt: string;
}

export interface DispatchEmailParams {
  toEmail: string;
  toName?: string;
  subject: string;
  text: string;
  html: string;
  category: EmailCategory;
  replyTo?: string;
  ownerUid?: string;
  ownerUsername?: string;
  recipientUsername?: string;
  dataDir: string;
}

export interface DispatchEmailResult {
  sent: boolean;
  deliveryMode: EmailDeliveryMode;
  previewUrl: string | null;
  messageId?: string;
  outboxRecord?: EmailOutboxRecord;
}

const MAX_OUTBOX_RECORDS = 400;
let mailTransporter: Transporter | null = null;
let transporterMode: EmailDeliveryMode = 'preview';
let initPromise: Promise<Transporter> | null = null;

export function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'MY_APP_URL') return null;
  if (!/^https?:\/\/[^\s"'<>]+$/i.test(trimmed)) return null;
  return trimmed;
}

function getSafeAppUrl(): string | null {
  return sanitizeHttpUrl(process.env.APP_URL);
}

function formatDateTimeFr(isoOrDate?: string): string {
  try {
    const d = isoOrDate ? new Date(isoOrDate) : new Date();
    return d.toLocaleString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return new Date().toISOString();
  }
}

function formatLocalHint(localAmount?: number, localCurrency?: string): string {
  if (
    typeof localAmount === 'number' &&
    Number.isFinite(localAmount) &&
    localAmount > 0 &&
    localCurrency &&
    localCurrency.toUpperCase() !== 'EUR'
  ) {
    return ` (${localAmount.toFixed(2)} ${escapeHtml(localCurrency.toUpperCase())})`;
  }
  return '';
}

export function isValidEmailAddress(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const clean = raw.trim().toLowerCase();
  if (clean.length < 5 || clean.length > 180) return false;
  if (/^(client|supporter|visitor)@multiscroll\.app$/i.test(clean)) return false;
  return /^[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]{2,}$/.test(clean);
}

export function isAnySyntaxEmail(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const clean = raw.trim().toLowerCase();
  return clean.length >= 5 && clean.length <= 180 && /^[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]{2,}$/.test(clean);
}

export function getEmailServiceStatus(): {
  smtpConfigured: boolean;
  mode: 'smtp' | 'preview';
  fromAddress: string;
} {
  const smtpConfigured = Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
  return {
    smtpConfigured,
    mode: smtpConfigured ? 'smtp' : 'preview',
    fromAddress: process.env.SMTP_FROM || '"MultiScroll" <no-reply@multiscroll.app>',
  };
}

export async function getMailTransporter(): Promise<{
  transporter: Transporter;
  mode: EmailDeliveryMode;
}> {
  if (mailTransporter) {
    return { transporter: mailTransporter, mode: transporterMode };
  }
  if (!initPromise) {
    initPromise = (async () => {
      if (process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim()) {
        mailTransporter = nodemailer.createTransport({
          host: process.env.SMTP_HOST.trim(),
          port: Number(process.env.SMTP_PORT) || 587,
          secure: Number(process.env.SMTP_PORT) === 465,
          auth: {
            user: process.env.SMTP_USER.trim(),
            pass: process.env.SMTP_PASS || '',
          },
        });
        transporterMode = 'smtp';
        console.log(`[SMTP] Using custom SMTP server: ${process.env.SMTP_HOST}`);
        return mailTransporter;
      }

      try {
        const testAccount = await nodemailer.createTestAccount();
        mailTransporter = nodemailer.createTransport({
          host: testAccount.smtp.host,
          port: testAccount.smtp.port,
          secure: testAccount.smtp.secure,
          auth: {
            user: testAccount.user,
            pass: testAccount.pass,
          },
        });
        transporterMode = 'preview';
        console.log(`[Email Service] Initialized Ethereal preview transport (${testAccount.user})`);
        return mailTransporter;
      } catch (err) {
        console.warn('[Email Service] Fallback jsonTransport active:', err);
        mailTransporter = nodemailer.createTransport({
          jsonTransport: true,
        });
        transporterMode = 'logged';
        return mailTransporter;
      }
    })();
  }
  const t = await initPromise;
  return { transporter: t, mode: transporterMode };
}

function getOutboxFilePath(dataDir: string): string {
  return path.join(dataDir, 'server_email_outbox.json');
}

export function loadEmailOutbox(dataDir: string): EmailOutboxRecord[] {
  const file = getOutboxFilePath(dataDir);
  try {
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf-8'));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn('Erreur lecture server_email_outbox.json:', err);
  }
  return [];
}

function appendEmailOutboxRecord(dataDir: string, record: EmailOutboxRecord): void {
  const file = getOutboxFilePath(dataDir);
  try {
    const existing = loadEmailOutbox(dataDir);
    const next = [record, ...existing].slice(0, MAX_OUTBOX_RECORDS);
    fs.writeFileSync(file, JSON.stringify(next, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Erreur sauvegarde server_email_outbox.json:', err);
  }
}

export function getOutboxForUser(
  dataDir: string,
  params: { uid?: string; email?: string; username?: string }
): EmailOutboxRecord[] {
  const cleanUid = String(params.uid || '').trim();
  const cleanEmail = String(params.email || '').trim().toLowerCase();
  const cleanUsername = String(params.username || '').trim().toLowerCase().replace(/^@+/, '');

  if (!cleanUid && !cleanEmail && !cleanUsername) return [];

  return loadEmailOutbox(dataDir)
    .filter((rec) => {
      if (cleanUid && rec.ownerUid && rec.ownerUid === cleanUid) return true;
      if (cleanEmail && rec.toEmail.toLowerCase() === cleanEmail) return true;
      if (
        cleanUsername &&
        ((rec.ownerUsername && rec.ownerUsername.toLowerCase() === cleanUsername) ||
          (rec.recipientUsername && rec.recipientUsername.toLowerCase() === cleanUsername))
      ) {
        return true;
      }
      return false;
    })
    .slice(0, 40);
}

export async function dispatchTransactionalEmail(
  params: DispatchEmailParams
): Promise<DispatchEmailResult> {
  const toEmail = String(params.toEmail || '').trim().toLowerCase();
  if (!isValidEmailAddress(toEmail)) {
    return { sent: false, deliveryMode: 'logged', previewUrl: null };
  }

  try {
    const { transporter, mode } = await getMailTransporter();
    const from = process.env.SMTP_FROM || '"MultiScroll" <no-reply@multiscroll.app>';
    const safeToName = params.toName ? params.toName.replace(/[\r\n"]/g, ' ').trim().slice(0, 80) : '';
    const safeSubject = params.subject.replace(/[\r\n]+/g, ' ').trim().slice(0, 180);
    const info = await transporter.sendMail({
      from,
      to: safeToName ? `"${safeToName}" <${toEmail}>` : toEmail,
      ...(params.replyTo && isAnySyntaxEmail(params.replyTo)
        ? { replyTo: params.replyTo.replace(/[\r\n]+/g, '').trim().toLowerCase() }
        : {}),
      subject: safeSubject,
      text: params.text,
      html: params.html,
    });

    const rawPreview = nodemailer.getTestMessageUrl(info);
    const previewUrl = typeof rawPreview === 'string' && rawPreview.startsWith('http') ? rawPreview : null;
    const messageId = info?.messageId ? String(info.messageId) : undefined;

    const outboxRecord: EmailOutboxRecord = {
      id: `eml_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      toEmail,
      category: params.category,
      subject: safeSubject,
      deliveryMode: mode,
      previewUrl,
      messageId,
      ...(params.ownerUid ? { ownerUid: params.ownerUid } : {}),
      ...(params.ownerUsername ? { ownerUsername: params.ownerUsername.toLowerCase() } : {}),
      ...(params.recipientUsername ? { recipientUsername: params.recipientUsername.toLowerCase() } : {}),
      createdAt: new Date().toISOString(),
    };

    appendEmailOutboxRecord(params.dataDir, outboxRecord);
    return {
      sent: true,
      deliveryMode: mode,
      previewUrl,
      messageId,
      outboxRecord,
    };
  } catch (err) {
    console.warn(`[Email Dispatch Error] category=${params.category} to=${toEmail}:`, err);
    return { sent: false, deliveryMode: 'logged', previewUrl: null };
  }
}

function renderSummaryRows(rows: Array<{ label: string; value: string; highlight?: boolean }>): string {
  const htmlRows = rows
    .map(
      (r) => `
        <tr>
          <td style="padding: 8px 0; color: #94a3b8; font-size: 13px; border-bottom: 1px solid rgba(255,255,255,0.06);">${escapeHtml(r.label)}</td>
          <td style="padding: 8px 0; text-align: right; color: ${r.highlight ? '#34d399' : '#f8fafc'}; font-weight: ${r.highlight ? '800' : '600'}; font-size: 13px; border-bottom: 1px solid rgba(255,255,255,0.06);">${r.value}</td>
        </tr>
      `
    )
    .join('');

  return `
    <div style="background: #111827; border: 1px solid rgba(255,255,255,0.1); border-radius: 14px; padding: 10px 16px; margin: 16px 0;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse: collapse;">
        ${htmlRows}
      </table>
    </div>
  `;
}

function wrapMultiScrollLayout(params: {
  title: string;
  subtitle: string;
  badgeText?: string;
  accentGradient?: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string | null;
}): string {
  const gradient = params.accentGradient || 'linear-gradient(135deg, #f97316 0%, #ea580c 50%, #f59e0b 100%)';
  const safeCtaUrl = sanitizeHttpUrl(params.ctaUrl) || getSafeAppUrl();
  const ctaHtml =
    params.ctaLabel && safeCtaUrl
      ? `
        <div style="margin: 24px 0 8px; text-align: center;">
          <a href="${escapeHtml(safeCtaUrl)}" style="display: inline-block; padding: 13px 26px; border-radius: 14px; background: ${gradient}; color: #ffffff; font-weight: 800; text-decoration: none; font-size: 14px; letter-spacing: 0.2px;">
            ${escapeHtml(params.ctaLabel)}
          </a>
        </div>
      `
      : '';

  return `
    <!DOCTYPE html>
    <html lang="fr">
    <body style="margin: 0; padding: 20px 10px; background: #030712;">
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #0b0f19; color: #f8fafc; border-radius: 22px; overflow: hidden; border: 1px solid rgba(255,255,255,0.12); box-shadow: 0 20px 45px rgba(0,0,0,0.45);">
        <div style="background: ${gradient}; padding: 26px 24px; text-align: center;">
          <div style="font-size: 25px; font-weight: 900; color: #ffffff; letter-spacing: -0.5px;">MultiScroll</div>
          <p style="margin: 6px 0 0; font-size: 13px; color: rgba(255,255,255,0.92); font-weight: 600;">${escapeHtml(params.subtitle)}</p>
          ${
            params.badgeText
              ? `<div style="display: inline-block; margin-top: 10px; padding: 4px 12px; border-radius: 999px; background: rgba(0,0,0,0.28); border: 1px solid rgba(255,255,255,0.28); color: #ffffff; font-size: 11px; font-weight: 800; letter-spacing: 0.4px;">${escapeHtml(params.badgeText)}</div>`
              : ''
          }
        </div>
        <div style="padding: 28px 24px;">
          <h2 style="margin: 0 0 12px; font-size: 19px; color: #ffffff; line-height: 1.3;">${escapeHtml(params.title)}</h2>
          ${params.bodyHtml}
          ${ctaHtml}
          <hr style="border: none; border-top: 1px solid rgba(255,255,255,0.08); margin: 24px 0 16px;" />
          <p style="font-size: 11px; color: #64748b; line-height: 1.6; margin: 0;">
            MultiScroll Global · Notification transactionnelle chiffrée · ${escapeHtml(formatDateTimeFr())}<br/>
            Cet e-mail a été généré automatiquement suite à une action sécurisée sur votre compte.
          </p>
        </div>
      </div>
    </body>
    </html>
  `;
}

export function buildVerificationCodeEmail(params: {
  name: string;
  email: string;
  code: string;
}): { subject: string; text: string; html: string } {
  const safeName = escapeHtml(params.name || 'Créateur MultiScroll');
  const safeEmail = escapeHtml(params.email);
  const safeCode = escapeHtml(params.code);
  return {
    subject: `[MultiScroll] Votre code de vérification : ${params.code}`,
    text: `Bonjour ${params.name || 'Créateur MultiScroll'},\n\nVotre code de vérification MultiScroll est : ${params.code}\nCe code est valable 10 minutes.\n\nSi vous n'avez pas demandé ce code, ignorez cet e-mail.`,
    html: wrapMultiScrollLayout({
      title: 'Code de sécurité à 6 chiffres',
      subtitle: 'Authentification & Vérification de compte',
      badgeText: 'SÉCURITÉ COMPTE',
      accentGradient: 'linear-gradient(135deg, #0284c7 0%, #4f46e5 100%)',
      bodyHtml: `
        <p style="font-size: 14px; line-height: 1.6; color: #cbd5e1;">Bonjour <strong>${safeName}</strong>,</p>
        <p style="font-size: 14px; line-height: 1.6; color: #94a3b8;">
          Saisissez ce code pour vérifier l'adresse <strong style="color: #38bdf8;">${safeEmail}</strong> sur MultiScroll :
        </p>
        <div style="margin: 26px 0; text-align: center;">
          <div style="display: inline-block; padding: 16px 36px; background: rgba(6, 182, 212, 0.12); border: 2px solid #06b6d4; border-radius: 16px; font-size: 34px; font-weight: 900; letter-spacing: 10px; color: #22d3ee; font-family: 'Courier New', Courier, monospace;">
            ${safeCode}
          </div>
        </div>
        <p style="font-size: 12px; color: #94a3b8; line-height: 1.5;">
          Valable pendant <strong>10 minutes</strong> · Ne partagez jamais ce code avec qui que ce soit.
        </p>
      `,
      ctaLabel: 'Ouvrir MultiScroll',
    }),
  };
}

export function buildSubscriptionReceiptEmail(params: {
  planName: string;
  amountEur: number;
  transactionId: string;
  cardLabel: string;
  localCurrency?: string;
  localAmount?: number;
  createdAt?: string;
}): { subject: string; text: string; html: string } {
  const safePlan = escapeHtml(params.planName);
  const safeTxId = escapeHtml(params.transactionId);
  const safeCard = escapeHtml(params.cardLabel);
  const amountStr = params.amountEur.toFixed(2);
  const localHint = formatLocalHint(params.localAmount, params.localCurrency);
  return {
    subject: `[MultiScroll] Reçu abonnement ${params.planName} (${amountStr} €)`,
    text: `Merci ! Votre abonnement ${params.planName} est désormais actif.\nMontant réglé : ${amountStr} €${localHint}\nMoyen de paiement : ${params.cardLabel}\nDate : ${formatDateTimeFr(params.createdAt)}\nRéférence : ${params.transactionId}`,
    html: wrapMultiScrollLayout({
      title: `Abonnement ${params.planName} activé`,
      subtitle: 'Reçu officiel de paiement MultiScroll',
      badgeText: 'PAIEMENT CONFIRMÉ',
      bodyHtml: `
        <p style="font-size: 14px; color: #cbd5e1; line-height: 1.6;">
          Votre formule <strong>${safePlan}</strong> est active immédiatement sur tous vos appareils, sans interruption.
        </p>
        ${renderSummaryRows([
          { label: 'Formule activée', value: safePlan },
          { label: 'Montant réglé', value: `${amountStr} € / mois${localHint}`, highlight: true },
          { label: 'Moyen de paiement', value: safeCard },
          { label: 'Date', value: escapeHtml(formatDateTimeFr(params.createdAt)) },
          { label: 'Référence', value: `<code>${safeTxId}</code>` },
        ])}
      `,
      ctaLabel: 'Accéder à mon espace MultiScroll',
    }),
  };
}

export function buildAdCampaignReceiptEmail(params: {
  brandName: string;
  title: string;
  budgetEur: number;
  durationDays: number;
  estimatedPlayers: number;
  transactionId: string;
  websiteUrl?: string;
  cardLabel?: string;
  localCurrency?: string;
  localAmount?: number;
}): { subject: string; text: string; html: string } {
  const safeBrand = escapeHtml(params.brandName);
  const safeTitle = escapeHtml(params.title);
  const safeTxId = escapeHtml(params.transactionId);
  const safeSite = params.websiteUrl ? sanitizeHttpUrl(params.websiteUrl) : null;
  const amountStr = params.budgetEur.toFixed(2);
  const localHint = formatLocalHint(params.localAmount, params.localCurrency);
  return {
    subject: `[MultiScroll Ads] Campagne "${params.brandName}" en ligne (${amountStr} €)`,
    text: `Votre campagne publicitaire "${params.title}" pour ${params.brandName} est active pendant ${params.durationDays} jour(s).\nBudget : ${amountStr} €${localHint}\nPortée estimée : ~${params.estimatedPlayers} vues.\nRéférence : ${params.transactionId}`,
    html: wrapMultiScrollLayout({
      title: 'Campagne publicitaire activée',
      subtitle: 'MultiScroll Ads Manager · Facture & Reçu',
      badgeText: 'CAMPAGNE EN LIGNE',
      bodyHtml: `
        <p style="font-size: 14px; color: #cbd5e1; line-height: 1.6;">
          Votre publicité vidéo pour <strong>${safeBrand}</strong> a été réglée via paiement sécurisé et injectée dans le flux global MultiScroll.
        </p>
        ${renderSummaryRows([
          { label: 'Annonceur / Marque', value: safeBrand },
          { label: 'Titre campagne', value: safeTitle },
          { label: 'Budget réglé', value: `${amountStr} €${localHint}`, highlight: true },
          { label: 'Durée de diffusion', value: `${params.durationDays} jour(s)` },
          { label: 'Portée estimée', value: `~${params.estimatedPlayers.toLocaleString('fr-FR')} vues` },
          ...(params.cardLabel ? [{ label: 'Paiement', value: escapeHtml(params.cardLabel) }] : []),
          ...(safeSite ? [{ label: 'Lien cible', value: escapeHtml(safeSite) }] : []),
          { label: 'Référence', value: `<code>${safeTxId}</code>` },
        ])}
      `,
      ctaLabel: 'Voir ma campagne dans MultiScroll',
    }),
  };
}

export function buildTipSenderReceiptEmail(params: {
  recipientLabel: string;
  amountEur: number;
  transactionId: string;
  message?: string;
  cardLabel?: string;
  localCurrency?: string;
  localAmount?: number;
}): { subject: string; text: string; html: string } {
  const safeRecipient = escapeHtml(params.recipientLabel);
  const safeTxId = escapeHtml(params.transactionId);
  const safeMessage = params.message ? escapeHtml(params.message) : '';
  const amountStr = params.amountEur.toFixed(2);
  const localHint = formatLocalHint(params.localAmount, params.localCurrency);
  return {
    subject: `[MultiScroll] Reçu de votre soutien de ${amountStr} € à ${params.recipientLabel}`,
    text: `Votre envoi de ${amountStr} €${localHint} à ${params.recipientLabel} a bien été confirmé.\nRéférence : ${params.transactionId}${params.message ? `\nMessage : ${params.message}` : ''}`,
    html: wrapMultiScrollLayout({
      title: `Soutien confirmé (${amountStr} €)`,
      subtitle: 'Reçu de transfert & pourboire créateur',
      badgeText: 'TRANSFERT VALIDÉ',
      accentGradient: 'linear-gradient(135deg, #06b6d4 0%, #10b981 100%)',
      bodyHtml: `
        <p style="font-size: 14px; color: #cbd5e1; line-height: 1.6;">
          Merci pour votre soutien ! Votre paiement sécurisé vers <strong>${safeRecipient}</strong> a été confirmé.
        </p>
        ${renderSummaryRows([
          { label: 'Destinataire', value: safeRecipient },
          { label: 'Montant total', value: `${amountStr} €${localHint}`, highlight: true },
          ...(params.cardLabel ? [{ label: 'Méthode', value: escapeHtml(params.cardLabel) }] : []),
          ...(safeMessage ? [{ label: 'Message joint', value: `"${safeMessage}"` }] : []),
          { label: 'Référence', value: `<code>${safeTxId}</code>` },
        ])}
      `,
      ctaLabel: 'Retourner sur MultiScroll',
    }),
  };
}

export function buildTipCreatorNotificationEmail(params: {
  creatorUsername: string;
  senderLabel: string;
  grossAmountEur: number;
  creatorNetEur: number;
  transactionId?: string;
  message?: string;
  pendingCardActivation?: boolean;
  totalPendingActivationEur?: number;
  payoutDestinationMasked?: string;
}): { subject: string; text: string; html: string } {
  const safeCreator = escapeHtml(params.creatorUsername);
  const safeSender = escapeHtml(params.senderLabel);
  const safeMessage = params.message ? escapeHtml(params.message) : '';
  const netStr = params.creatorNetEur.toFixed(2);
  const grossStr = params.grossAmountEur.toFixed(2);
  const isPendingCard = Boolean(params.pendingCardActivation);
  const pendingTotalStr =
    typeof params.totalPendingActivationEur === 'number'
      ? params.totalPendingActivationEur.toFixed(2)
      : netStr;
  const safeDest = params.payoutDestinationMasked ? escapeHtml(params.payoutDestinationMasked) : '';

  return {
    subject: isPendingCard
      ? `[MultiScroll] +${netStr} € ajoutés à vos statistiques (activez votre carte pour tout recevoir)`
      : `[MultiScroll] Vous avez reçu +${netStr} € sur votre portefeuille créateur !`,
    text: isPendingCard
      ? `Bonne nouvelle @${params.creatorUsername} !\n${params.senderLabel} vous a envoyé un don de soutien de ${grossStr} € (part créateur : +${netStr} €, 100% financée par les dons de vos supporters).\nComme aucune carte bancaire n'est encore activée sur votre compte, cet argent est conservé en sécurité sur vos statistiques créateur (Total en attente : ${pendingTotalStr} €).\nÀ tout moment, activez votre carte bancaire (ou IBAN / PayPal) dans votre Profil > Statistiques Créateur pour tout recevoir d'un coup !`
      : `Bonne nouvelle @${params.creatorUsername} !\n${params.senderLabel} vous a envoyé ${grossStr} € (part créateur créditée : +${netStr} €, financée par les dons de soutien).\nVous pouvez recevoir votre solde à tout moment depuis votre Profil ou votre Portefeuille MultiScroll.`,
    html: wrapMultiScrollLayout({
      title: isPendingCard
        ? `+${netStr} € enregistrés sur vos statistiques`
        : `Nouveau revenu créateur : +${netStr} €`,
      subtitle: isPendingCard
        ? 'Dons supporters en attente d’activation bancaire'
        : 'Portefeuille Créateur MultiScroll',
      badgeText: isPendingCard ? 'STATISTIQUES · CARTE NON ACTIVÉE' : 'DON SUPPORTER +80%',
      accentGradient: isPendingCard
        ? 'linear-gradient(135deg, #f59e0b 0%, #ea580c 100%)'
        : 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
      bodyHtml: `
        <p style="font-size: 14px; color: #cbd5e1; line-height: 1.6;">
          Félicitations <strong>@${safeCreator}</strong> ! <strong>${safeSender}</strong> vient de vous envoyer un don de soutien sur MultiScroll.
        </p>
        ${renderSummaryRows([
          { label: 'Supporter', value: safeSender },
          { label: 'Don du supporter', value: `${grossStr} €` },
          { label: 'Votre part créateur (80%)', value: `+${netStr} €`, highlight: true },
          ...(isPendingCard
            ? [
                {
                  label: 'Statut',
                  value: 'Conservé sur vos statistiques (carte non activée)',
                },
                {
                  label: 'Total accumulé à débloquer',
                  value: `${pendingTotalStr} €`,
                  highlight: true,
                },
              ]
            : safeDest
            ? [{ label: 'Compte de réception actif', value: safeDest }]
            : []),
          ...(safeMessage ? [{ label: 'Mot du supporter', value: `"${safeMessage}"` }] : []),
          ...(params.transactionId ? [{ label: 'Référence', value: `<code>${escapeHtml(params.transactionId)}</code>` }] : []),
        ])}
        <p style="font-size: 12px; color: #94a3b8; margin-top: 12px; line-height: 1.55;">
          ${
            isPendingCard
              ? 'Aucune carte bancaire n’étant encore liée, vos gains s’accumulent dans <strong>Profil &gt; Statistiques Créateur</strong>. Dès que vous voudrez activer votre carte bancaire (ou IBAN / PayPal), vous recevrez <strong>100% du montant accumulé</strong>.'
              : 'Ouvrez <strong>Profil &gt; Statistiques Créateur</strong> ou <strong>Portefeuille MultiScroll</strong> pour recevoir vos gains sur votre carte ou compte bancaire.'
          }
        </p>
      `,
      ctaLabel: isPendingCard ? 'Activer ma carte & Tout recevoir' : 'Consulter mes statistiques',
    }),
  };
}

export function buildOwnerPaymentAlertEmail(params: {
  ownerEmail: string;
  purpose: 'ad_campaign' | 'subscription' | 'creator_tip';
  grossAmountEur: number;
  ownerNetEur: number;
  creatorShareEur?: number;
  payerEmail: string;
  senderUsername?: string;
  creatorUsername?: string;
  description: string;
  cardLabel: string;
  transactionId: string;
  availableBalanceEur: number;
  localCurrency?: string;
  localAmount?: number;
  message?: string;
  pendingCardActivation?: boolean;
}): { subject: string; text: string; html: string } {
  const netStr = params.ownerNetEur.toFixed(2);
  const grossStr = params.grossAmountEur.toFixed(2);
  const balStr = params.availableBalanceEur.toFixed(2);
  const localHint = formatLocalHint(params.localAmount, params.localCurrency);
  const purposeLabel =
    params.purpose === 'ad_campaign'
      ? 'Campagne publicitaire (100% pour vous)'
      : params.purpose === 'subscription'
      ? 'Abonnement MultiScroll (100% pour vous)'
      : params.ownerNetEur >= params.grossAmountEur - 0.01
      ? 'Envoi direct propriétaire (100% pour vous)'
      : 'Commission don supporter (20% plateforme · 0,00 € à votre charge)';
  const payerDisplay = params.senderUsername
    ? `@${params.senderUsername} (${params.payerEmail})`
    : params.payerEmail;
  const creatorEscrowNote =
    params.creatorShareEur && params.creatorShareEur > 0
      ? params.pendingCardActivation
        ? `${params.creatorShareEur.toFixed(2)} € (financé par le supporter · en attente sur ses stats créateur)`
        : `${params.creatorShareEur.toFixed(2)} € (financé par le supporter · carte créateur active)`
      : '';

  return {
    subject: `[MultiScroll Revenus] +${netStr} € encaissés pour vous (${purposeLabel.split('(')[0].trim()})`,
    text: `Nouveau paiement encaissé vers ${params.ownerEmail} !\nType : ${purposeLabel}\nMontant net pour vous : +${netStr} € (brut payé par le client/supporter : ${grossStr} €${localHint})\nCoût à votre charge : 0,00 €\nPayeur : ${payerDisplay}\nMoyen : ${params.cardLabel}\nDescription : ${params.description}\nSolde disponible total : ${balStr} €\nRéférence : ${params.transactionId}`,
    html: wrapMultiScrollLayout({
      title: `+${netStr} € crédités sur votre compte propriétaire`,
      subtitle: `Encaissement direct · ${params.ownerEmail}`,
      badgeText: 'ARGENT REÇU',
      accentGradient: 'linear-gradient(135deg, #10b981 0%, #f59e0b 100%)',
      bodyHtml: `
        <div style="text-align: center; margin: 12px 0 20px; padding: 18px; border-radius: 16px; background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(16, 185, 129, 0.35);">
          <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.8px; color: #6ee7b7; font-weight: 800;">Revenu net vers vous</div>
          <div style="font-size: 32px; font-weight: 900; color: #34d399; margin-top: 4px;">+${netStr} €</div>
          <div style="font-size: 12px; color: #cbd5e1; margin-top: 4px;">${escapeHtml(purposeLabel)}</div>
        </div>
        ${renderSummaryRows([
          { label: 'Destinataire final', value: escapeHtml(params.ownerEmail), highlight: true },
          { label: 'Montant brut payé', value: `${grossStr} €${localHint}` },
          ...(params.creatorShareEur && params.creatorShareEur > 0
            ? [{ label: `Part créateur (@${params.creatorUsername || 'créateur'})`, value: escapeHtml(creatorEscrowNote) }]
            : []),
          ...(params.purpose === 'creator_tip'
            ? [{ label: 'À votre charge', value: '0,00 € (financé à 100% par le don du supporter)', highlight: true }]
            : []),
          { label: 'Payeur', value: escapeHtml(payerDisplay) },
          { label: 'Moyen de paiement', value: escapeHtml(params.cardLabel) },
          { label: 'Détail', value: escapeHtml(params.description) },
          ...(params.message ? [{ label: 'Message', value: `"${escapeHtml(params.message)}"` }] : []),
          { label: 'Solde disponible total', value: `${balStr} €`, highlight: true },
          { label: 'Référence', value: `<code>${escapeHtml(params.transactionId)}</code>` },
        ])}
      `,
      ctaLabel: 'Ouvrir mon tableau de revenus',
    }),
  };
}

export function buildPayoutConfirmationEmail(params: {
  recipientLabel: string;
  amountEur: number;
  method: string;
  destinationMasked: string;
  payoutId: string;
}): { subject: string; text: string; html: string } {
  const safeLabel = escapeHtml(params.recipientLabel);
  const safeMethod = escapeHtml(params.method.toUpperCase());
  const safeDest = escapeHtml(params.destinationMasked);
  const safeId = escapeHtml(params.payoutId);
  const amountStr = params.amountEur.toFixed(2);
  return {
    subject: `[MultiScroll] Virement confirmé de ${amountStr} €`,
    text: `Votre retrait de ${amountStr} € vers ${params.destinationMasked} (${params.method.toUpperCase()}) a été enregistré.\nRéférence : ${params.payoutId}`,
    html: wrapMultiScrollLayout({
      title: `Virement de ${amountStr} € confirmé`,
      subtitle: 'Confirmation de retrait portefeuille',
      badgeText: 'VIREMENT EFFECTUÉ',
      accentGradient: 'linear-gradient(135deg, #10b981 0%, #0d9488 100%)',
      bodyHtml: `
        <p style="font-size: 14px; color: #cbd5e1; line-height: 1.6;">
          Bonjour <strong>${safeLabel}</strong>, votre transfert vers votre compte de versement a été validé.
        </p>
        ${renderSummaryRows([
          { label: 'Montant viré', value: `${amountStr} €`, highlight: true },
          { label: 'Méthode', value: safeMethod },
          { label: 'Destination', value: safeDest },
          { label: 'Référence', value: `<code>${safeId}</code>` },
        ])}
      `,
      ctaLabel: 'Voir mes virements',
    }),
  };
}

export function buildFriendInviteEmail(params: {
  senderName: string;
  senderUsername: string;
  inviteUrl: string;
  personalMessage?: string;
}): { subject: string; text: string; html: string } {
  const safeSender = escapeHtml(params.senderName || params.senderUsername);
  const safeHandle = escapeHtml(params.senderUsername);
  const safeUrl = sanitizeHttpUrl(params.inviteUrl) || getSafeAppUrl() || 'https://multiscroll.app';
  const safeMsg = params.personalMessage ? escapeHtml(params.personalMessage) : '';
  return {
    subject: `${params.senderName || `@${params.senderUsername}`} vous invite sur MultiScroll`,
    text: `${params.senderName || `@${params.senderUsername}`} (@${params.senderUsername}) vous invite à rejoindre MultiScroll !\n${params.personalMessage ? `\nMessage : "${params.personalMessage}"\n` : ''}\nRejoindre : ${safeUrl}`,
    html: wrapMultiScrollLayout({
      title: `${params.senderName || `@${params.senderUsername}`} vous invite !`,
      subtitle: 'Invitation MultiScroll',
      badgeText: 'INVITATION AMIS',
      bodyHtml: `
        <p style="font-size: 14px; color: #cbd5e1; line-height: 1.6;">
          <strong>${safeSender}</strong> (@${safeHandle}) vous invite à découvrir vidéos, mini-jeux, filtres AR et créations sur MultiScroll.
        </p>
        ${safeMsg ? `<blockquote style="margin: 16px 0; padding: 12px 16px; border-left: 3px solid #f97316; background: rgba(249,115,22,0.08); color: #fed7aa; font-size: 13px; border-radius: 8px;">"${safeMsg}"</blockquote>` : ''}
        <p style="font-size: 11px; color: #94a3b8; word-break: break-all;">Lien direct : ${escapeHtml(safeUrl)}</p>
      `,
      ctaLabel: 'Rejoindre MultiScroll',
      ctaUrl: safeUrl,
    }),
  };
}

export function buildSupportRequestEmail(params: {
  senderEmail: string;
  senderUsername?: string;
  subject: string;
  message: string;
}): { subject: string; text: string; html: string } {
  const safeSenderEmail = escapeHtml(params.senderEmail);
  const safeHandle = escapeHtml(params.senderUsername || 'visiteur');
  const safeSubject = escapeHtml(params.subject);
  const safeMessage = escapeHtml(params.message).replace(/\n/g, '<br/>');
  return {
    subject: `[MultiScroll Support] ${params.subject.slice(0, 90)}`,
    text: `De : ${params.senderEmail} (@${params.senderUsername || 'visiteur'})\nSujet : ${params.subject}\n\n${params.message}`,
    html: wrapMultiScrollLayout({
      title: 'Nouveau message utilisateur',
      subtitle: 'Support & Contact MultiScroll',
      badgeText: 'TICKET SUPPORT',
      accentGradient: 'linear-gradient(135deg, #4f46e5 0%, #0284c7 100%)',
      bodyHtml: `
        ${renderSummaryRows([
          { label: 'Expéditeur', value: safeSenderEmail },
          { label: 'Compte', value: `@${safeHandle}` },
          { label: 'Sujet', value: safeSubject },
        ])}
        <div style="font-size: 14px; color: #cbd5e1; line-height: 1.6; padding: 12px 14px; border-radius: 12px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08);">
          ${safeMessage}
        </div>
      `,
    }),
  };
}

export function buildSupportConfirmationEmail(params: {
  subject: string;
}): { subject: string; text: string; html: string } {
  const safeSubject = escapeHtml(params.subject);
  return {
    subject: `[MultiScroll Support] Demande bien reçue : ${params.subject.slice(0, 80)}`,
    text: `Votre message "${params.subject}" a bien été transmis à l'équipe MultiScroll. Nous vous répondrons dès que possible.`,
    html: wrapMultiScrollLayout({
      title: 'Message transmis au support',
      subtitle: 'Confirmation de réception',
      badgeText: 'DEMANDE ENREGISTRÉE',
      accentGradient: 'linear-gradient(135deg, #4f46e5 0%, #0284c7 100%)',
      bodyHtml: `
        <p style="font-size: 14px; color: #cbd5e1; line-height: 1.6;">
          Nous avons bien reçu votre demande concernant <strong>${safeSubject}</strong> et l’avons transmise au support MultiScroll.
        </p>
      `,
      ctaLabel: 'Retourner sur MultiScroll',
    }),
  };
}
