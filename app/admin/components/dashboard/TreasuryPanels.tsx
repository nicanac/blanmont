import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { ProgressTick } from '@/app/components/carte/ProgressTick';
import Badge from '@/app/components/ui/Badge';
import { formatPaymentReference } from '@/app/lib/payments/ogm';
import { formatCents, formatDateShort, pluralize } from '@/app/utils/format';
import { cn } from '@/app/utils/cn';
import OrderPipeline from '../../commandes/components/OrderPipeline';
import { REASON_LABELS } from '../../commandes/components/format';
import AdminSection from '../AdminSection';
import {
  adminEyebrowClass,
  adminInsetClass,
  adminLedgerClass,
  adminQuietLinkClass,
  adminStatValueClass,
  adminTextLinkClass,
} from '../admin-ui';
import type { AffiliationSummary, InboxSummary, StockSummary, TreasurySummary } from '../../lib/treasury-summary';
import { EuroFigure } from './EuroFigure';
import { MonthReceiptsChart } from './MonthReceiptsChart';

/**
 * Panels of the delegated dashboard, one per section a role holds: the treasury band and its
 * cards (commandes), the club stock (equipements), the unread messages (contacts) and the affiliation
 * bulletins to handle (affiliations). Cut on the
 * Quartier Général grammar: one band for the main sheet, hairline cards and ledgers around it.
 * One moving figure on the page (the amount to collect); everything else is static.
 */

function PanelLink({ href, children }: { href: string; children: React.ReactNode }): React.ReactElement {
  return (
    <Link href={href} className={cn(adminTextLinkClass, 'min-h-11')}>
      <span>{children}</span>
      <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
    </Link>
  );
}

function EmptyLine({ children }: { children: React.ReactNode }): React.ReactElement {
  return <p className="py-3 text-xs text-ink-3 dark:text-snow-3">{children}</p>;
}

/** The cash book: amount to collect, receipts this year and per month, the order register. */
export function TreasuryBand({ t }: { t: TreasurySummary }): React.ReactElement {
  const rate = t.collectionRate ?? 0;
  return (
    <AdminSection
      tone="band"
      id="caisse"
      title="Caisse des équipements"
      description="Les commandes de tenues : ce qui reste à encaisser, ce qui est rentré et ce qui attend d’être remis."
      aside={<PanelLink href="/admin/commandes">Toutes les commandes</PanelLink>}
    >
      {!t.hasBankAccount && (
        <p
          role="status"
          className="mb-5 flex items-start gap-2 rounded-md border border-ambre/40 bg-ambre/10 px-4 py-3 text-xs text-ink dark:text-snow"
        >
          <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-ambre-ink dark:text-ambre" aria-hidden="true" />
          <span>
            Le compte bancaire du club n’est pas configuré : les membres ne voient ni IBAN ni QR de paiement.{' '}
            <Link href="/admin/commandes/paiements" className="font-semibold text-brand-strong underline dark:text-brand-soft">
              Configurer les paiements
            </Link>
          </span>
        </p>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10">
        <div className="min-w-0">
          <p className={adminEyebrowClass}>À encaisser</p>
          <p className="mt-1 font-wide text-4xl font-extrabold leading-none tracking-tight text-ink sm:text-5xl dark:text-snow">
            <EuroFigure cents={t.toCollect.cents} />
          </p>
          <p className="mt-2 text-xs text-ink-2 dark:text-snow-2">
            {t.toCollect.count > 0
              ? `${pluralize(t.toCollect.count, 'commande')} en attente de paiement`
              : 'Aucune commande en attente de paiement'}
            {t.lateUnpaidCount > 0 && (
              <span className="font-semibold text-brand-strong dark:text-brand-soft">
                {' '}
                · {t.lateUnpaidCount} au-delà de {t.deadlineDays} j
              </span>
            )}
          </p>

          {t.collectionRate !== null && (
            <div className="mt-6 space-y-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className={adminEyebrowClass}>Commandes {t.year} déjà payées</span>
                <span className="font-semiwide text-sm font-bold tabular-nums text-ink dark:text-snow">
                  {t.collectionRate}&nbsp;%
                </span>
              </div>
              <ProgressTick
                value={rate}
                max={100}
                ticks={10}
                ink="vert"
                label={`Commandes ${t.year} déjà payées`}
                valueText={`${t.collectionRate} % du montant commandé en ${t.year}`}
              />
            </div>
          )}

          <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-4 dark:border-night-line">
            <div className="min-w-0">
              <dt className={adminEyebrowClass}>Encaissé en {t.year}</dt>
              <dd className={cn(adminStatValueClass, 'mt-1 text-lg')}>{formatCents(t.collectedThisYear.cents)}</dd>
              <dd className="text-xs text-ink-3 dark:text-snow-3">{pluralize(t.collectedThisYear.count, 'paiement')}</dd>
            </div>
            <div className="min-w-0">
              <dt className={adminEyebrowClass}>Payées, à remettre</dt>
              <dd className={cn(adminStatValueClass, 'mt-1 text-lg')}>{t.toHandOver.count}</dd>
              <dd className="text-xs text-ink-3 dark:text-snow-3">{formatCents(t.toHandOver.cents)} de tenues</dd>
            </div>
          </dl>
        </div>

        <div className="min-w-0">
          <p className={cn(adminEyebrowClass, 'mb-3')}>Encaissements par mois</p>
          <MonthReceiptsChart months={t.months} />
        </div>
      </div>

      {t.register.length > 0 && (
        <div className="mt-6 border-t border-line pt-5 dark:border-night-line">
          <p className={cn(adminEyebrowClass, 'mb-3')}>Registre des commandes</p>
          <OrderPipeline orders={t.register} />
        </div>
      )}

      <nav aria-label="Outils de la caisse" className="mt-6 flex flex-wrap gap-x-6 gap-y-1 border-t border-line pt-3 dark:border-night-line">
        <Link href="/admin/commandes/campagnes" className={cn(adminQuietLinkClass, 'min-h-11')}>
          Campagnes
        </Link>
        <Link href="/admin/commandes/banque" className={cn(adminQuietLinkClass, 'min-h-11')}>
          Banque CODA
        </Link>
        <Link href="/admin/commandes/paiements" className={cn(adminQuietLinkClass, 'min-h-11')}>
          Paiements &amp; IBAN
        </Link>
      </nav>
    </AdminSection>
  );
}

/** Pending orders, the oldest first: who owes what, since when, with the reference to check. */
export function UnpaidCard({ t }: { t: TreasurySummary }): React.ReactElement {
  return (
    <AdminSection
      id="impayes"
      title="Impayés les plus anciens"
      description={`Délai de paiement : ${t.deadlineDays} jours après la commande.`}
      aside={t.toCollect.count > 0 && <Badge variant={t.lateUnpaidCount > 0 ? 'brand' : 'paper'} size="sm">{t.toCollect.count} en attente</Badge>}
    >
      {t.oldestUnpaid.length === 0 ? (
        <EmptyLine>Aucune commande en attente de paiement.</EmptyLine>
      ) : (
        <ul className={cn(adminLedgerClass, 'text-xs')}>
          {t.oldestUnpaid.map((row) => (
            <li key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-x-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink dark:text-snow">{row.memberName}</p>
                {row.reference && (
                  <p className="truncate tabular-nums text-ink-3 dark:text-snow-3">{formatPaymentReference(row.reference)}</p>
                )}
              </div>
              <span className="font-semiwide font-bold tabular-nums text-ink dark:text-snow">{formatCents(row.cents)}</span>
              <span
                className={cn(
                  'w-16 text-right font-narrow font-bold tabular-nums',
                  row.late ? 'text-brand-strong dark:text-brand-soft' : 'text-ink-3 dark:text-snow-3'
                )}
              >
                {row.ageLabel ?? '—'}
                {row.late && <span className="sr-only"> (en retard)</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 border-t border-line pt-1 dark:border-night-line">
        <PanelLink href="/admin/commandes">Suivre les paiements</PanelLink>
      </div>
    </AdminSection>
  );
}

/** Credits imported from CODA that no order claimed yet. */
export function BankCard({ t }: { t: TreasurySummary }): React.ReactElement {
  const { bank } = t;
  return (
    <AdminSection
      id="banque"
      title="Banque · à rapprocher"
      description={
        bank.lastImportAt ? `Dernier relevé CODA importé le ${formatDateShort(bank.lastImportAt)}.` : 'Aucun relevé CODA importé.'
      }
      aside={
        bank.unmatchedCount > 0 && (
          <Badge variant="warning" size="sm">
            {bank.unmatchedCount} · {formatCents(bank.unmatchedCents)}
          </Badge>
        )
      }
    >
      {bank.unmatched.length === 0 ? (
        <EmptyLine>
          {bank.lastImportAt ? 'Tous les virements importés sont rapprochés.' : 'Importez un relevé CODA pour rapprocher les virements.'}
        </EmptyLine>
      ) : (
        <ul className={cn(adminLedgerClass, 'text-xs')}>
          {bank.unmatched.map((tx) => (
            <li key={tx.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink dark:text-snow">{tx.counterpartyName}</p>
                <p className="truncate text-ink-3 dark:text-snow-3">
                  <span className="tabular-nums">{formatDateShort(tx.valueDate)}</span>
                  {tx.reason && <> · {REASON_LABELS[tx.reason]}</>}
                </p>
              </div>
              <span className="font-semiwide font-bold tabular-nums text-ink dark:text-snow">{formatCents(tx.cents)}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 border-t border-line pt-1 dark:border-night-line">
        <PanelLink href="/admin/commandes/banque">{bank.unmatchedCount > 0 ? 'Rapprocher en banque' : 'Importer un relevé'}</PanelLink>
      </div>
    </AdminSection>
  );
}

/** The open group order (Gobik): time left, orders taken, amount. */
export function CampaignCard({ t }: { t: TreasurySummary }): React.ReactElement {
  const c = t.campaign;
  return (
    <AdminSection
      id="campagne"
      title="Commande groupée"
      description={c ? `Clôture le ${formatDateShort(c.closesAt)}.` : 'Aucune campagne ouverte en ce moment.'}
      aside={c && <Badge variant="success" size="sm">Ouverte</Badge>}
    >
      {c ? (
        <div className="space-y-4">
          <p className="font-semiwide text-sm font-bold text-ink dark:text-snow">{c.title}</p>
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className={adminEyebrowClass}>Temps restant</span>
              <span className="font-narrow font-bold tabular-nums text-ink dark:text-snow">
                {c.daysLeft === 0 ? 'clôture aujourd’hui' : `${pluralize(c.daysLeft, 'jour')}`}
              </span>
            </div>
            <ProgressTick
              value={c.spanDays - c.daysLeft}
              max={c.spanDays}
              ticks={Math.min(10, Math.max(1, c.spanDays))}
              ink="ambre"
              label="Durée de la campagne écoulée"
              valueText={`${c.spanDays - c.daysLeft} jours écoulés sur ${c.spanDays}`}
            />
          </div>
          <dl className={cn(adminInsetClass, 'grid grid-cols-2 gap-4 px-4 py-3')}>
            <div>
              <dt className={adminEyebrowClass}>Commandes</dt>
              <dd className={cn(adminStatValueClass, 'mt-0.5 text-lg')}>{c.orderCount}</dd>
            </div>
            <div>
              <dt className={adminEyebrowClass}>Montant</dt>
              <dd className={cn(adminStatValueClass, 'mt-0.5 text-lg')}>{formatCents(c.cents)}</dd>
            </div>
          </dl>
        </div>
      ) : (
        <EmptyLine>Les membres commandent sur le stock du club.</EmptyLine>
      )}
      <div className="mt-2 border-t border-line pt-1 dark:border-night-line">
        <PanelLink href={c ? `/admin/commandes/campagnes/${c.id}` : '/admin/commandes/campagnes'}>
          {c ? 'Ouvrir la campagne' : 'Préparer une campagne'}
        </PanelLink>
      </div>
    </AdminSection>
  );
}

/** Club stock: value on the shelf and the sizes about to run out. */
export function StockCard({ s }: { s: StockSummary }): React.ReactElement {
  return (
    <AdminSection
      id="stock"
      title="Stock du club"
      description={`${pluralize(s.units, 'pièce')} en stock · ${formatCents(s.valueCents)} au prix membre.`}
      aside={
        s.lowSizeCount > 0 && (
          <Badge variant="warning" size="sm">
            {pluralize(s.lowSizeCount, 'taille')} à réassortir
          </Badge>
        )
      }
    >
      {s.lowSizes.length === 0 ? (
        <EmptyLine>Aucune taille en rupture parmi les {pluralize(s.availableItems, 'article')} en vente.</EmptyLine>
      ) : (
        <ul className={cn(adminLedgerClass, 'text-xs')}>
          {s.lowSizes.map((row) => (
            <li key={`${row.id}-${row.size}`} className="flex items-baseline justify-between gap-4 py-2.5">
              <span className="min-w-0 truncate text-ink dark:text-snow">
                <span className="font-semibold">{row.name}</span>
                <span className="text-ink-3 dark:text-snow-3"> · taille {row.size}</span>
              </span>
              <span
                className={cn(
                  'shrink-0 font-narrow font-bold uppercase tracking-wider tabular-nums',
                  row.units === 0 ? 'text-brand-strong dark:text-brand-soft' : 'text-ambre-ink dark:text-ambre'
                )}
              >
                {row.units === 0 ? 'Épuisé' : `${row.units} restant`}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 border-t border-line pt-1 dark:border-night-line">
        <PanelLink href="/admin/equipements">Gérer le stock</PanelLink>
      </div>
    </AdminSection>
  );
}

/** New contact messages, the newest first. */
export function InboxCard({ inbox }: { inbox: InboxSummary }): React.ReactElement {
  return (
    <AdminSection
      id="messages"
      title="Messages de contact"
      description={inbox.unreadCount > 0 ? `${pluralize(inbox.unreadCount, 'nouveau message', 'nouveaux messages')} à lire.` : 'Rien de nouveau.'}
      aside={inbox.unreadCount > 0 && <Badge variant="brand" size="sm">{inbox.unreadCount} non lus</Badge>}
    >
      {inbox.latest.length === 0 ? (
        <EmptyLine>Aucun nouveau message.</EmptyLine>
      ) : (
        <ul className={cn(adminLedgerClass, 'text-xs')}>
          {inbox.latest.map((m) => (
            <li key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink dark:text-snow">{m.fullName}</p>
                <p className="truncate text-ink-3 dark:text-snow-3">{m.subject}</p>
              </div>
              <span className="font-narrow font-bold tabular-nums text-ink-3 dark:text-snow-3">{m.ageLabel ?? ''}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 border-t border-line pt-1 dark:border-night-line">
        <PanelLink href="/admin/contacts">Ouvrir les messages</PanelLink>
      </div>
    </AdminSection>
  );
}

/** Affiliation bulletins waiting on the club: a total to confirm, or members to create once paid. */
export function AffiliationCard({ a }: { a: AffiliationSummary }): React.ReactElement {
  const toHandle = a.newCount + a.paidCount;
  const parts = [
    a.newCount > 0 && `${pluralize(a.newCount, 'total', 'totaux')} à confirmer`,
    a.paidCount > 0 && `${pluralize(a.paidCount, 'bulletin payé', 'bulletins payés')}, membres à créer`,
  ].filter(Boolean);
  const awaiting =
    a.awaitingCount > 0 ? ` ${pluralize(a.awaitingCount, 'autre attend', 'autres attendent')} le virement.` : '';
  return (
    <AdminSection
      id="affiliations"
      title="Bulletins d’affiliation"
      description={(parts.length > 0 ? `${parts.join(' · ')}.` : 'Rien à traiter.') + awaiting}
      aside={
        toHandle > 0 && (
          <Badge variant={a.oldest.some((r) => r.late) ? 'brand' : 'paper'} size="sm">
            {toHandle} à traiter
          </Badge>
        )
      }
    >
      {a.oldest.length === 0 ? (
        <EmptyLine>Aucun bulletin en attente.</EmptyLine>
      ) : (
        <ul className={cn(adminLedgerClass, 'text-xs')}>
          {a.oldest.map((row) => (
            <li key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-x-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink dark:text-snow">
                  <Link href={`/admin/affiliations/${row.id}`} className="hover:text-brand-strong dark:hover:text-brand-soft">
                    {row.name}
                  </Link>
                </p>
                <p className="truncate text-ink-3 dark:text-snow-3">
                  {row.statusLabel} · {pluralize(row.people, 'personne')}
                </p>
              </div>
              <span className="font-semiwide font-bold tabular-nums text-ink dark:text-snow">{formatCents(row.cents)}</span>
              <span
                className={cn(
                  'w-16 text-right font-narrow font-bold tabular-nums',
                  row.late ? 'text-brand-strong dark:text-brand-soft' : 'text-ink-3 dark:text-snow-3'
                )}
              >
                {row.ageLabel ?? '—'}
                {row.late && <span className="sr-only"> (en retard)</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 border-t border-line pt-1 dark:border-night-line">
        <PanelLink href="/admin/affiliations">Traiter les affiliations</PanelLink>
      </div>
    </AdminSection>
  );
}
