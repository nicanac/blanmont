'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { EnvelopeIcon, IdentificationIcon, TrashIcon, UserPlusIcon } from '@heroicons/react/24/outline';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';
import AdminSection from '@/app/admin/components/AdminSection';
import { AdminCheckbox, AdminField, AdminInput, AdminSelect, AdminTextarea } from '@/app/admin/components/AdminFields';
import { adminTextLinkClass } from '@/app/admin/components/admin-ui';
import Badge from '@/app/components/ui/Badge';
import { Button } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import { composeMemberName } from '@/app/lib/member-name';
import { INVITE_LABEL, memberInvitationHref } from '@/app/lib/auth/member-invitation';
import { ageInSeason, formatEuros } from '@/app/lib/affiliation/pricing';
import {
  AFFILIATION_STATUSES,
  CIVILITY_LABELS,
  TARIFF_KIND_LABELS,
  affiliationStatusMeta,
  applicantName,
  disciplinesLabel,
  requestTotal,
} from '@/app/lib/affiliation/status';
import type { AffiliationConfig, AffiliationRequest, AffiliationRequestStatus } from '@/app/types/affiliation';
import {
  convertAffiliationAction,
  deleteAffiliationAction,
  setAffiliationStatusAction,
  updateAffiliationDetailsAction,
} from '../actions';

const DT = 'font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3';
const DD = 'text-sm text-ink dark:text-snow';

function formatDate(iso: string | undefined, withTime = false): string {
  if (!iso) return '—';
  try {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00Z`) : new Date(iso);
    return new Intl.DateTimeFormat('fr-BE', {
      timeZone: 'Europe/Brussels',
      dateStyle: 'long',
      ...(withTime ? { timeStyle: 'short' as const } : {}),
    }).format(date);
  } catch {
    return iso;
  }
}

function Row({ term, children }: { term: string; children: React.ReactNode }): React.ReactElement | null {
  if (children === undefined || children === null || children === '') return null;
  return (
    <div className="grid gap-0.5 py-2 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-4">
      <dt className={DT}>{term}</dt>
      <dd className={cn(DD, 'wrap-anywhere')}>{children}</dd>
    </div>
  );
}

/** A person already in the directory: their record, and the e-mail that tells them how to sign in. */
function ConvertedPerson({
  person,
  memberId,
  applicantEmail,
}: {
  person: { key: string; name: string; firstName: string; email?: string };
  memberId: string;
  applicantEmail: string;
}): React.ReactElement {
  // A family member on the applicant's address was created without one (one sign-in per address).
  const ownEmail = person.key === 'p0' || person.email !== applicantEmail ? person.email : undefined;
  const invitation = memberInvitationHref({ firstName: person.firstName, email: ownEmail });
  return (
    <div className="space-y-1 text-sm">
      <p className="font-semibold text-ink dark:text-snow">{person.name}</p>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {invitation && (
          <a href={invitation} className={adminTextLinkClass}>
            {INVITE_LABEL}
          </a>
        )}
        <Link href={`/admin/members/${memberId}/edit`} className={adminTextLinkClass}>
          Voir la fiche
        </Link>
      </p>
      {!invitation && (
        <p className="text-xs text-ink-3 dark:text-snow-3">Sans e-mail à son nom : pas de connexion au site.</p>
      )}
    </div>
  );
}

export default function AffiliationRequestDetail({
  initialRequest,
  config,
}: {
  initialRequest: AffiliationRequest;
  config: AffiliationConfig;
}): React.ReactElement {
  const router = useRouter();
  const [request, setRequest] = useState(initialRequest);
  const [notes, setNotes] = useState(initialRequest.adminNotes ?? '');
  const [confirmed, setConfirmed] = useState(
    typeof initialRequest.confirmedTotal === 'number' ? (initialRequest.confirmedTotal / 100).toFixed(2) : ''
  );
  const [savingDetails, setSavingDetails] = useState(false);
  const [busyStatus, setBusyStatus] = useState(false);
  const [converting, setConverting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const { applicant: a } = request;
  const name = applicantName(request);
  const meta = affiliationStatusMeta(request.status);
  const total = requestTotal(request);
  const converted = request.convertedMembers ?? {};
  const people = [
    { key: 'p0', name, firstName: a.firstName, birthDate: a.birthDate, email: a.email },
    ...request.family.map((m, i) => ({
      key: `p${i + 1}`,
      name: composeMemberName(m.firstName, m.lastName),
      firstName: m.firstName,
      birthDate: m.birthDate,
      email: m.email,
    })),
  ];
  const pendingKeys = people.filter((p) => !converted[p.key]).map((p) => p.key);
  const [selected, setSelected] = useState<string[]>(pendingKeys);

  const changeStatus = async (status: AffiliationRequestStatus): Promise<void> => {
    if (status === request.status) return;
    setBusyStatus(true);
    const res = await setAffiliationStatusAction(request.id, status);
    setBusyStatus(false);
    if (!res.success) {
      toast.error(res.error);
      return;
    }
    setRequest((r) => ({ ...r, status, paidAt: status === 'paid' ? new Date().toISOString() : status === 'converted' ? r.paidAt : undefined }));
    toast.success(`Statut : ${affiliationStatusMeta(status).label}`);
    router.refresh();
  };

  const saveDetails = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    setSavingDetails(true);
    const res = await updateAffiliationDetailsAction(request.id, { adminNotes: notes, confirmedTotal: confirmed.replace(',', '.') }, request.status);
    setSavingDetails(false);
    if (!res.success) {
      toast.error(res.error);
      return;
    }
    setRequest((r) => ({
      ...r,
      status: res.status,
      adminNotes: notes || undefined,
      confirmedTotal: confirmed === '' ? undefined : Math.round(Number(confirmed.replace(',', '.')) * 100),
    }));
    toast.success(res.status !== request.status ? 'Total confirmé : la demande attend le paiement.' : 'Enregistré.');
    router.refresh();
  };

  const convert = async (): Promise<void> => {
    setConverting(true);
    const res = await convertAffiliationAction(request.id, selected);
    setConverting(false);
    if (!res.success) {
      toast.error(res.error);
      return;
    }
    const created = res.people.filter((p) => p.memberId);
    const skipped = res.people.filter((p) => p.error);
    const nextConverted = { ...converted, ...Object.fromEntries(created.map((p) => [p.key, p.memberId!])) };
    const complete = people.every((p) => nextConverted[p.key]);
    setRequest((r) => ({ ...r, convertedMembers: nextConverted, ...(complete ? { status: 'converted' as const } : {}) }));
    setSelected(people.filter((p) => !nextConverted[p.key]).map((p) => p.key));
    toast.success(`${created.length} membre${created.length > 1 ? 's' : ''} créé${created.length > 1 ? 's' : ''} dans l’annuaire. Invitez-${created.length > 1 ? 'les' : 'le'} à se connecter.`);
    for (const p of skipped) toast.error(`${p.name} : ${p.error}`);
    router.refresh();
  };

  const remove = async (): Promise<void> => {
    const res = await deleteAffiliationAction(request.id);
    if (!res.success) {
      toast.error(res.error);
      return;
    }
    toast.success('Demande supprimée.');
    router.push('/admin/affiliations');
    router.refresh();
  };

  const mailSubject = encodeURIComponent(`Votre affiliation ${request.season} au CC Saint-Martin Blanmont`);
  const mailBody = encodeURIComponent(
    `Bonjour ${a.firstName},\n\nMerci pour votre bulletin d’affiliation ${request.season}.\n` +
      `Le total à verser est de ${formatEuros(total.cents)}` +
      (config.payment.iban ? ` sur le compte ${config.payment.iban.replace(/(.{4})/g, '$1 ').trim()} (${config.payment.beneficiary})` : '') +
      `, avec la communication « Affiliation ${request.season} ${name} ».\n\nSportivement,\nLe secrétariat du CC Blanmont`
  );

  return (
    <div className="space-y-6">
      <AdminPageHeader
        variant="compact"
        backHref="/admin/affiliations"
        backLabel="Affiliations"
        title={name}
        badge={{ icon: IdentificationIcon, label: `Saison ${request.season}` }}
        description={`Bulletin reçu le ${formatDate(request.createdAt, true)} · ${people.length} personne${people.length > 1 ? 's' : ''}`}
        actions={[
          {
            label: 'Écrire à l’affilié',
            href: `mailto:${a.email}?subject=${mailSubject}&body=${mailBody}`,
            icon: EnvelopeIcon,
            variant: 'secondary',
          },
        ]}
      >
        <Badge variant={meta.badgeVariant} size="sm">
          {meta.label}
        </Badge>
      </AdminPageHeader>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-6">
          <AdminSection title="Affilié principal">
            <dl className="divide-y divide-line dark:divide-night-line">
              <Row term="Nom">{[a.civility ? CIVILITY_LABELS[a.civility] : '', name].filter(Boolean).join(' ')}</Row>
              <Row term="E-mail">
                <a href={`mailto:${a.email}`} className={cn(adminTextLinkClass, 'text-sm normal-case tracking-normal')}>
                  {a.email}
                </a>
              </Row>
              <Row term="Adresse">
                {a.street || a.postalCode || a.city ? (
                  <>
                    {a.street}
                    {a.box ? `, boîte ${a.box}` : ''}
                    <br />
                    {[a.postalCode, a.city].filter(Boolean).join(' ')}
                    {a.province ? ` · ${a.province}` : ''}
                  </>
                ) : undefined}
              </Row>
              <Row term="Date de naissance">
                {a.birthDate ? `${formatDate(a.birthDate)} · ${ageInSeason(a.birthDate, request.season)} ans en ${request.season}` : undefined}
              </Row>
              <Row term="Profession">{a.profession}</Row>
              <Row term="GSM">{a.mobile && <a href={`tel:${a.mobile}`} className={cn(adminTextLinkClass, 'tabular-nums')}>{a.mobile}</a>}</Row>
              <Row term="Téléphone">{a.phone && <a href={`tel:${a.phone}`} className={cn(adminTextLinkClass, 'tabular-nums')}>{a.phone}</a>}</Row>
              <Row term="Urgence">{a.emergencyPhone && <span className="tabular-nums">{a.emergencyPhone}</span>}</Row>
              <Row term="Disciplines">{a.disciplines ? disciplinesLabel(a.disciplines) : undefined}</Row>
              <Row term="Fonction">{a.membershipType ? (a.membershipType === 'supporter' ? 'Membre sympathisant' : 'Membre') : undefined}</Row>
              <Row term="N° FFBC">{a.ffbcNumber && <span className="tabular-nums">{a.ffbcNumber}</span>}</Row>
            </dl>
          </AdminSection>

          {request.family.length > 0 && (
            <AdminSection title="Membres de la famille">
              <ol className="divide-y divide-line dark:divide-night-line">
                {request.family.map((m, i) => (
                  <li key={`${m.firstName}-${i}`} className="py-3 first:pt-0">
                    <p className="font-bold text-ink dark:text-snow">{composeMemberName(m.firstName, m.lastName)}</p>
                    <dl>
                      <Row term="Date de naissance">
                        {m.birthDate ? `${formatDate(m.birthDate)} · ${ageInSeason(m.birthDate, request.season)} ans en ${request.season}` : undefined}
                      </Row>
                      <Row term="Profession">{m.profession}</Row>
                      <Row term="E-mail">{m.email}</Row>
                      <Row term="Disciplines">{m.disciplines ? disciplinesLabel(m.disciplines) : undefined}</Row>
                    </dl>
                  </li>
                ))}
              </ol>
            </AdminSection>
          )}

          {(request.answers || request.message || request.parentalConsent) && (
            <AdminSection title="Réponses et remarques">
              <dl className="divide-y divide-line dark:divide-night-line">
                {Object.entries(request.answers ?? {}).map(([qid, value]) => (
                  <Row key={qid} term={request.questionLabels?.[qid] ?? config.questions.find((q) => q.id === qid)?.label ?? qid}>
                    {typeof value === 'boolean' ? (value ? 'Oui' : 'Non') : value}
                  </Row>
                ))}
                <Row term="Accord parental">{request.parentalConsent ? 'Donné par l’affilié principal' : undefined}</Row>
                <Row term="Message">{request.message && <span className="whitespace-pre-line">{request.message}</span>}</Row>
              </dl>
            </AdminSection>
          )}

          <AdminSection title="Estimation envoyée" description="Calculée avec les tarifs en vigueur le jour de l’envoi.">
            <table className="w-full text-sm">
              <caption className="sr-only">Détail de l’estimation</caption>
              <tbody className="divide-y divide-line dark:divide-night-line">
                {request.quote.lines.map((line, i) => (
                  <tr key={i}>
                    <td className="py-2 pr-4 text-ink-2 dark:text-snow-2">{line.label}</td>
                    <td className="py-2 text-right font-semibold tabular-nums text-ink dark:text-snow">{formatEuros(line.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-ink dark:border-snow-2">
                  <th scope="row" className="py-2 text-left font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink dark:text-snow">
                    Total estimé · {TARIFF_KIND_LABELS[request.quote.tariff]}
                  </th>
                  <td className="py-2 text-right font-bold tabular-nums text-ink dark:text-snow">{formatEuros(request.quote.total)}</td>
                </tr>
              </tfoot>
            </table>
          </AdminSection>
        </div>

        <div className="space-y-6">
          <AdminSection title="Suivi" description={meta.hint}>
            <div className="space-y-4">
              <AdminField label="Statut" htmlFor="aff-status">
                <AdminSelect
                  id="aff-status"
                  value={request.status}
                  disabled={busyStatus}
                  onValueChange={(value) => void changeStatus(value as AffiliationRequestStatus)}
                  options={AFFILIATION_STATUSES.map((s) => ({
                    value: s.id,
                    label: s.label,
                    description: s.hint,
                    disabled: s.id === 'converted' && request.status !== 'converted',
                  }))}
                />
              </AdminField>
              {request.paidAt && <p className="text-xs text-ink-3 dark:text-snow-3">Paiement noté le {formatDate(request.paidAt, true)}.</p>}

              <form onSubmit={saveDetails} className="space-y-4 border-t border-line pt-4 dark:border-night-line">
                <AdminField
                  label="Total confirmé (€)"
                  htmlFor="aff-confirmed"
                  hint={`Estimation : ${formatEuros(request.quote.total)}. Le confirmer fait passer la demande en « Total confirmé ».`}
                >
                  <AdminInput
                    id="aff-confirmed"
                    inputMode="decimal"
                    pattern="^\d+([.,]\d{1,2})?$"
                    placeholder={(request.quote.total / 100).toFixed(2)}
                    value={confirmed}
                    onChange={(e) => setConfirmed(e.target.value)}
                    className="tabular-nums"
                  />
                </AdminField>
                <AdminField label="Notes internes" htmlFor="aff-notes">
                  <AdminTextarea id="aff-notes" rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
                </AdminField>
                <Button type="submit" variant="admin-secondary" isLoading={savingDetails} className="w-full">
                  Enregistrer le suivi
                </Button>
              </form>
            </div>
          </AdminSection>

          <AdminSection
            title="Créer les membres"
            description={
              request.status === 'paid' || request.paidAt
                ? 'Cotisation notée « À jour » sur les fiches créées.'
                : 'Paiement pas encore noté : les fiches seront créées avec la cotisation « En attente ».'
            }
          >
            <fieldset className="space-y-3" disabled={converting || request.status === 'rejected'}>
              <legend className="sr-only">Personnes à inscrire dans l’annuaire</legend>
              {people.map((p) =>
                converted[p.key] ? (
                  <ConvertedPerson key={p.key} person={p} memberId={converted[p.key]} applicantEmail={a.email} />
                ) : (
                  <AdminCheckbox
                    key={p.key}
                    id={`aff-convert-${p.key}`}
                    label={p.name}
                    hint={p.email || 'Sans e-mail : pas de connexion au site tant qu’il n’en a pas.'}
                    checked={selected.includes(p.key)}
                    onChange={(e) =>
                      setSelected((list) => (e.target.checked ? [...list, p.key] : list.filter((k) => k !== p.key)))
                    }
                  />
                )
              )}
            </fieldset>
            {pendingKeys.length > 0 ? (
              <Button
                type="button"
                variant="admin-primary"
                className="mt-4 w-full"
                isLoading={converting}
                disabled={selected.length === 0 || request.status === 'rejected'}
                onClick={() => void convert()}
              >
                <UserPlusIcon className="size-4" aria-hidden="true" />
                {selected.length > 1 ? `Créer ${selected.length} membres` : 'Créer le membre'}
              </Button>
            ) : (
              <p className="mt-4 text-sm text-ink-2 dark:text-snow-2">Toutes les personnes du bulletin sont dans l’annuaire.</p>
            )}
            {request.status === 'rejected' && (
              <p className="mt-2 text-xs text-ink-3 dark:text-snow-3">Demande refusée : changez son statut pour créer les membres.</p>
            )}
          </AdminSection>

          <div className="border-t border-line pt-4 dark:border-night-line">
            {confirmDelete ? (
              <div role="group" aria-label="Confirmer la suppression" className="space-y-3">
                <p className="text-sm text-ink dark:text-snow">
                  Supprimer définitivement ce bulletin ? Les fiches membres déjà créées restent dans l’annuaire.
                </p>
                <div className="flex gap-2">
                  <Button type="button" variant="admin-danger" onClick={() => void remove()}>
                    Supprimer le bulletin
                  </Button>
                  <Button type="button" variant="admin-secondary" autoFocus onClick={() => setConfirmDelete(false)}>
                    Annuler
                  </Button>
                </div>
              </div>
            ) : (
              <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmDelete(true)}>
                <TrashIcon className="size-4" aria-hidden="true" />
                Supprimer la demande
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
