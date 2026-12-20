'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { CameraIcon, CheckIcon } from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import type { PhotoAlbum } from '@/app/types';
import AdminSection from '../../components/AdminSection';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import { googlePhotoThumbnail, isGooglePhotosShareUrl } from '@/app/lib/googlePhotos';
import { Select, type SelectOption } from '@/app/components/ui/Select';
import type { AlbumRideOption, AlbumTraceOption } from '@/app/lib/album-links';
import { formatShortDate } from '@/app/utils/date';
import { canOptimizeImage } from '@/app/lib/image-optimizable';

type Category = 'Sorties' | 'Ardennes & Stages' | 'Événements' | 'Équipements';

const STEPS = ['Identité', 'Couverture & lien', 'Publication'] as const;

const fieldClass =
  'w-full rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night-3 px-3 py-2 text-ink dark:text-white placeholder:text-ink-3 dark:placeholder:text-snow-3 focus:border-brand focus:outline-hidden';
const labelClass = 'block font-semibold text-ink-2 dark:text-snow-2 mb-1';

interface AlbumWizardProps {
  /** Album to edit; null creates a new one. */
  album: PhotoAlbum | null;
  /** Ride a new album starts linked to (opened from the ride's sheet in the calendar). */
  initialEventId?: string;
  /** Past calendar rides the album can be linked to, latest first. */
  rideOptions?: AlbumRideOption[];
  /** Catalogue traces the album can be linked to. */
  traceOptions?: AlbumTraceOption[];
  onCancel: () => void;
  onSaved: (album: PhotoAlbum, isEdit: boolean) => void;
}

/**
 * Create / edit an album in three steps, inline in the page (replaces the old pop-up).
 * « Suivant » is a submit button: the browser validates only the fields of the current step.
 */
/** "14 mars 2026 · Blanmont (GR1)". */
const rideLabel = (ride: AlbumRideOption): string =>
  `${formatShortDate(ride.isoDate)} · ${ride.location || 'Sortie du club'}${ride.group ? ` (${ride.group})` : ''}`;

export default function AlbumWizard({
  album,
  initialEventId,
  rideOptions = [],
  traceOptions = [],
  onCancel,
  onSaved,
}: AlbumWizardProps): React.ReactElement {
  const isEdit = Boolean(album);
  const [step, setStep] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);
  const [form, setForm] = useState({
    title: album?.title ?? '',
    description: album?.description ?? '',
    year: album?.year ?? new Date().getFullYear(),
    category: (album?.category ?? 'Sorties') as Category,
    coverUrl: album?.coverUrl ?? '',
    externalAlbumUrl: album?.externalAlbumUrl ?? '',
    photoCount: album?.photoCount ?? 20,
    featured: Boolean(album?.featured),
    isPublic: Boolean(album?.isPublic),
    eventId: album?.eventId ?? initialEventId ?? '',
    traceId: album?.traceId ?? '',
  });
  const [linkCheck, setLinkCheck] = useState<{
    state: 'idle' | 'checking' | 'ok' | 'error';
    message: string;
  }>({ state: 'idle', message: '' });
  // Photos of the Google Photos album read from the link: the cover is picked among them.
  const [albumImages, setAlbumImages] = useState<string[]>([]);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // « Sortie & parcours »: the route sheets that will show the album.
  const traceName = useMemo(() => new Map(traceOptions.map((t) => [t.id, t.name])), [traceOptions]);
  const rideChoices = useMemo<SelectOption[]>(
    () => [
      { value: '', label: 'Aucune sortie' },
      ...rideOptions.map((ride) => ({
        value: ride.id,
        label: rideLabel(ride),
        group: ride.isoDate.slice(0, 4),
        keywords: ride.traceIds.map((id) => traceName.get(id) ?? '').join(' '),
      })),
    ],
    [rideOptions, traceName]
  );
  const traceChoices = useMemo<SelectOption[]>(
    () => [
      { value: '', label: 'Aucun parcours' },
      ...traceOptions.map((t) => ({
        value: t.id,
        label: t.name,
        ...(t.distance > 0 ? { description: `${t.distance} km` } : {}),
      })),
    ],
    [traceOptions]
  );
  const selectedRide = rideOptions.find((r) => r.id === form.eventId);
  const sheetNames = [
    ...new Set(
      [...(selectedRide?.traceIds ?? []), ...(form.traceId ? [form.traceId] : [])]
        .map((id) => traceName.get(id))
        .filter((name): name is string => Boolean(name))
    ),
  ];
  // A stored link to a ride or trace that is no longer listed stays visible (and removable).
  const missingRide = Boolean(form.eventId) && !selectedRide;
  const missingTrace = Boolean(form.traceId) && !traceName.has(form.traceId);

  // Checks a Google Photos link as soon as it is entered and fills the cover and photo count from it.
  const checkLink = async (link: string): Promise<void> => {
    if (!isGooglePhotosShareUrl(link)) {
      setAlbumImages([]);
      setLinkCheck({ state: 'idle', message: '' });
      return;
    }
    const previousImages = albumImages;
    setLinkCheck({ state: 'checking', message: 'Vérification du lien Google Photos…' });
    try {
      const res = await fetch('/api/admin/galerie/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: link }),
      });
      const data = await res.json();
      if (!res.ok || !data.coverUrl) throw new Error(data.error || 'Album Google Photos inaccessible.');
      // An own cover is kept; a share link or a photo picked from the previous album takes the new album's cover.
      setForm((f) => ({
        ...f,
        coverUrl:
          f.coverUrl && !isGooglePhotosShareUrl(f.coverUrl) && !previousImages.includes(f.coverUrl)
            ? f.coverUrl
            : data.coverUrl,
        photoCount: data.photoCount,
      }));
      setAlbumImages(Array.isArray(data.images) ? data.images : []);
      setCoverFailed(false);
      setLinkCheck({ state: 'ok', message: `Album accessible : ${data.photoCount} photos trouvées.` });
    } catch (err: unknown) {
      setAlbumImages([]);
      setLinkCheck({ state: 'error', message: (err as Error).message });
    }
  };

  const isGoogleAlbum = isGooglePhotosShareUrl(form.externalAlbumUrl);
  // With a readable Google Photos album the cover is chosen among its photos: no URL to paste.
  const showCoverPicker = isGoogleAlbum && linkCheck.state === 'ok' && albumImages.length > 0;
  const showCoverUrl =
    !isGoogleAlbum ||
    linkCheck.state === 'error' ||
    (linkCheck.state === 'ok' && albumImages.length === 0);
  // The current cover stays selectable when it is not one of the album's photos (older albums).
  const coverChoices =
    form.coverUrl && !albumImages.includes(form.coverUrl)
      ? [form.coverUrl, ...albumImages]
      : albumImages;

  // Bring the wizard into view when it opens and when the step changes.
  useEffect(() => {
    headingRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  }, [step]);

  const isLast = step === STEPS.length - 1;

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!isLast) {
      if (step === 1 && linkCheck.state === 'error') {
        toast.error(linkCheck.message);
        return;
      }
      // The cover field may be hidden (picked among the album's photos), so it is checked here.
      if (step === 1 && !form.coverUrl) {
        toast.error(
          linkCheck.state === 'checking'
            ? 'Patientez : les photos de l’album sont en cours de chargement.'
            : 'Choisissez une photo de couverture.'
        );
        return;
      }
      // Editing an album: its link is checked as soon as the link step opens.
      if (step === 0) void checkLink(form.externalAlbumUrl);
      setStep(step + 1);
      return;
    }
    setIsSubmitting(true);
    const toastId = toast.loading(
      isEdit ? 'Modification de l’album photo...' : 'Création de l’album photo...'
    );
    try {
      const res = await fetch('/api/admin/galerie', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isEdit ? { id: album!.id, ...form } : form),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.error || `Erreur lors de la ${isEdit ? 'modification' : 'création'}`);
      toast.success(
        isEdit ? 'Album photo mis à jour avec succès !' : 'Album photo ajouté avec succès !',
        { id: toastId }
      );
      onSaved(data.album, isEdit);
    } catch (err: unknown) {
      toast.error(
        (err as Error).message || `Erreur lors de la ${isEdit ? 'modification' : 'création'}`,
        { id: toastId }
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AdminSection
      id="galerie-wizard-section"
      tone="band"
      title={isEdit ? 'Modifier l’album photo' : 'Ajouter un album photo'}
    >
      <h3 ref={headingRef} className="sr-only">
        Étape {step + 1} sur {STEPS.length} : {STEPS[step]}
      </h3>

      <ol className="mb-5 flex flex-wrap gap-2 text-xs" aria-label="Étapes">
        {STEPS.map((label, i) => (
          <li key={label}>
            <button
              type="button"
              // Going back is free; going forward goes through « Suivant » so each step is validated.
              disabled={i > step}
              onClick={() => setStep(i)}
              aria-current={i === step ? 'step' : undefined}
              className={cn(
                'inline-flex items-center gap-2 rounded-sm border px-3 py-1.5 font-narrow font-bold uppercase tracking-wider disabled:cursor-default',
                i === step
                  ? 'border-ink bg-ink text-white dark:border-snow dark:bg-snow dark:text-ink'
                  : 'border-line text-ink-2 dark:border-night-line dark:text-snow-2'
              )}
            >
              {i < step ? (
                <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <span className="tabular-nums">{i + 1}</span>
              )}
              {label}
            </button>
          </li>
        ))}
      </ol>

      <form onSubmit={handleSubmit} className="max-w-2xl space-y-4 text-xs">
        {step === 0 && (
          <>
            <div>
              <label htmlFor="galerie-album-title" className={labelClass}>
                Titre de l&apos;album *
              </label>
              <input
                id="galerie-album-title"
                type="text"
                required
                autoFocus
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="ex: Sortie de rentrée · Saison 2026"
                className={fieldClass}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="galerie-album-year" className={labelClass}>
                  Saison (Année) *
                </label>
                <input
                  id="galerie-album-year"
                  type="number"
                  required
                  value={form.year}
                  onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="galerie-album-category" className={labelClass}>
                  Thème / Catégorie *
                </label>
                <Select
                  id="galerie-album-category"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value as Category })}
                  className={fieldClass}
                >
                  <option value="Sorties">Sorties</option>
                  <option value="Ardennes & Stages">Ardennes &amp; Stages</option>
                  <option value="Événements">Événements</option>
                  <option value="Équipements">Équipements</option>
                </Select>
              </div>
            </div>
            <div>
              <label htmlFor="galerie-album-description" className={labelClass}>
                Description / Récit de la sortie
              </label>
              <textarea
                id="galerie-album-description"
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Quelques phrases pour situer le contexte, la météo, le parcours..."
                className={fieldClass}
              />
            </div>
            <fieldset className="space-y-3 rounded-md border border-line p-3 dark:border-night-line" aria-describedby="galerie-album-links-hint">
              <legend className="px-1 font-semibold text-ink-2 dark:text-snow-2">Sortie &amp; parcours</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="galerie-album-event" className={labelClass}>
                    Sortie du calendrier
                  </label>
                  <Select
                    id="galerie-album-event"
                    value={form.eventId}
                    options={
                      missingRide
                        ? [...rideChoices, { value: form.eventId, label: 'Sortie introuvable (lien actuel)' }]
                        : rideChoices
                    }
                    onChange={(e) => setForm({ ...form, eventId: e.target.value })}
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="galerie-album-trace" className={labelClass}>
                    Parcours du catalogue
                  </label>
                  <Select
                    id="galerie-album-trace"
                    value={form.traceId}
                    options={
                      missingTrace
                        ? [...traceChoices, { value: form.traceId, label: 'Parcours introuvable (lien actuel)' }]
                        : traceChoices
                    }
                    onChange={(e) => setForm({ ...form, traceId: e.target.value })}
                    className={fieldClass}
                  />
                </div>
              </div>
              <p id="galerie-album-links-hint" className="text-legend text-ink-3 dark:text-snow-3">
                {sheetNames.length > 0
                  ? `L’album s’affichera sur la fiche ${sheetNames.length > 1 ? 'des parcours' : 'du parcours'} : ${sheetNames.join(', ')}.`
                  : form.eventId
                    ? 'Cette sortie n’a pas encore de parcours du catalogue : choisissez-en un pour afficher l’album sur sa fiche.'
                    : 'Liez l’album à la sortie où les photos ont été prises : il s’affichera sur la fiche de ses parcours.'}
              </p>
            </fieldset>
          </>
        )}

        {step === 1 && (
          <>
            <div>
              <label htmlFor="galerie-album-external-url" className={labelClass}>
                Lien de l&apos;album (Google Photos, OneDrive...)
              </label>
              <input
                id="galerie-album-external-url"
                type="url"
                autoFocus
                value={form.externalAlbumUrl}
                onChange={(e) => {
                  setLinkCheck({ state: 'idle', message: '' });
                  setForm({ ...form, externalAlbumUrl: e.target.value });
                }}
                onBlur={() => void checkLink(form.externalAlbumUrl)}
                placeholder="https://photos.app.goo.gl/..."
                aria-describedby="galerie-album-link-status"
                className={cn(fieldClass, 'font-narrow tabular-nums')}
              />
              <p
                id="galerie-album-link-status"
                role="status"
                className={cn(
                  'mt-1 text-legend',
                  linkCheck.state === 'error' && 'font-semibold text-brand',
                  linkCheck.state === 'ok' && 'font-semibold text-ink dark:text-snow',
                  (linkCheck.state === 'idle' || linkCheck.state === 'checking') &&
                    'text-ink-3 dark:text-snow-3'
                )}
              >
                {linkCheck.message ||
                  'Un lien Google Photos remplit la couverture et le nombre de photos.'}
              </p>
            </div>
            {showCoverPicker && (
              <fieldset aria-describedby="galerie-album-cover-hint">
                <legend className={labelClass}>Photo de couverture *</legend>
                <p id="galerie-album-cover-hint" className="mb-2 text-legend text-ink-3 dark:text-snow-3">
                  Choisissez la photo de l&apos;album qui servira de couverture.
                </p>
                <div className="grid max-h-80 grid-cols-3 gap-2 overflow-y-auto p-0.5 sm:grid-cols-4 md:grid-cols-6">
                  {coverChoices.map((url) => {
                    const isCurrentOnly = !albumImages.includes(url);
                    const name = isCurrentOnly
                      ? 'Couverture actuelle'
                      : `Photo ${albumImages.indexOf(url) + 1} sur ${albumImages.length}`;
                    return (
                      <label
                        key={url}
                        className="group relative aspect-[4/3] cursor-pointer overflow-hidden rounded-sm border border-line bg-night-2 has-[:checked]:border-brand has-[:checked]:ring-2 has-[:checked]:ring-brand has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand dark:border-night-line"
                      >
                        <input
                          type="radio"
                          name="galerie-album-cover"
                          value={url}
                          checked={form.coverUrl === url}
                          onChange={() => {
                            setCoverFailed(false);
                            setForm({ ...form, coverUrl: url });
                          }}
                          aria-label={name}
                          className="sr-only"
                        />
                        <Image
                          src={googlePhotoThumbnail(url, 240, 180)}
                          alt=""
                          fill
                          unoptimized
                          sizes="120px"
                          className="object-cover"
                        />
                        {isCurrentOnly && (
                          <span className="absolute inset-x-0 bottom-0 bg-night/80 px-1 py-0.5 font-narrow text-legend font-bold uppercase tracking-wider text-snow">
                            Actuelle
                          </span>
                        )}
                        <span
                          aria-hidden="true"
                          className="absolute right-1 top-1 hidden rounded-sm bg-brand p-0.5 text-white group-has-[:checked]:block"
                        >
                          <CheckIcon className="h-3.5 w-3.5" />
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}
            {isGoogleAlbum && !showCoverPicker && !showCoverUrl && (
              <p className="flex items-center gap-2 text-ink-3 dark:text-snow-3">
                <CameraIcon className="h-4 w-4" aria-hidden="true" />
                Les photos de l&apos;album s&apos;afficheront ici pour choisir la couverture.
              </p>
            )}
            {showCoverUrl && (
              <div>
                <label htmlFor="galerie-album-cover" className={labelClass}>
                  URL de l&apos;image de couverture *
                </label>
                <input
                  id="galerie-album-cover"
                  type="text"
                  required
                  value={form.coverUrl}
                  onChange={(e) => {
                    setCoverFailed(false);
                    setForm({ ...form, coverUrl: e.target.value });
                  }}
                  onBlur={() => {
                    // A share link pasted as the cover is an album, not an image: read it as the album link.
                    if (!isGooglePhotosShareUrl(form.coverUrl)) return;
                    const link = form.externalAlbumUrl || form.coverUrl;
                    setForm((f) => ({ ...f, externalAlbumUrl: link }));
                    void checkLink(link);
                  }}
                  placeholder="/images/home-hero.jpg ou https://..."
                  className={cn(fieldClass, 'font-narrow tabular-nums')}
                />
                <div className="relative mt-2 flex h-32 w-52 items-center justify-center overflow-hidden rounded-md border border-line bg-night-2 dark:border-night-line">
                  {form.coverUrl && !coverFailed ? (
                    <Image
                      src={form.coverUrl}
                      alt="Aperçu de la couverture"
                      fill
                      unoptimized={!canOptimizeImage(form.coverUrl)}
                      sizes="208px"
                      className="object-cover"
                      onError={() => setCoverFailed(true)}
                    />
                  ) : (
                    <span className="flex flex-col items-center gap-1 text-snow-3">
                      <CameraIcon className="h-6 w-6" aria-hidden="true" />
                      {form.coverUrl ? 'Image introuvable' : 'Aperçu'}
                    </span>
                  )}
                </div>
              </div>
            )}
            <div className="max-w-48">
              <label htmlFor="galerie-album-photo-count" className={labelClass}>
                Nombre estimé de photos
              </label>
              <input
                id="galerie-album-photo-count"
                type="number"
                value={form.photoCount}
                onChange={(e) => setForm({ ...form, photoCount: Number(e.target.value) })}
                className={fieldClass}
              />
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <label
              htmlFor="galerie-album-featured"
              className="flex cursor-pointer items-center gap-2"
            >
              <input
                id="galerie-album-featured"
                type="checkbox"
                checked={form.featured}
                onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                className="rounded border-line dark:border-night-line accent-brand"
              />
              <span className="font-semibold text-ink dark:text-white">Mettre à la Une</span>
            </label>
            <label
              htmlFor="galerie-album-is-public"
              className="flex cursor-pointer items-center gap-2"
            >
              <input
                id="galerie-album-is-public"
                type="checkbox"
                checked={form.isPublic}
                onChange={(e) => setForm({ ...form, isPublic: e.target.checked })}
                className="rounded border-line dark:border-night-line accent-brand"
              />
              <span className="font-semibold text-ink dark:text-white">
                Album public (visible par les visiteurs non connectés)
              </span>
            </label>
            <p className="text-legend text-ink-3 dark:text-snow-3">
              Par défaut, les albums restent réservés aux membres connectés pour respecter la vie
              privée des coureurs.
            </p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-md border border-line bg-paper-2 p-3 dark:border-night-line dark:bg-night">
              <dt className="text-ink-3 dark:text-snow-3">Titre</dt>
              <dd className="font-bold text-ink dark:text-snow">{form.title}</dd>
              <dt className="text-ink-3 dark:text-snow-3">Saison</dt>
              <dd className="tabular-nums">
                {form.year} · {form.category}
              </dd>
              <dt className="text-ink-3 dark:text-snow-3">Photos</dt>
              <dd className="tabular-nums">{form.photoCount}</dd>
              <dt className="text-ink-3 dark:text-snow-3">Sortie</dt>
              <dd>{selectedRide ? rideLabel(selectedRide) : form.eventId ? 'Sortie introuvable' : '—'}</dd>
              <dt className="text-ink-3 dark:text-snow-3">Parcours</dt>
              <dd>{sheetNames.length > 0 ? sheetNames.join(', ') : '—'}</dd>
            </dl>
          </>
        )}

        <div className="flex justify-between gap-2.5 border-t border-line pt-4 dark:border-night-line">
          <button
            type="button"
            onClick={step === 0 ? onCancel : () => setStep(step - 1)}
            disabled={isSubmitting}
            className={buttonVariants({ variant: 'admin-secondary' })}
          >
            {step === 0 ? 'Annuler' : 'Précédent'}
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className={buttonVariants({ variant: 'admin-primary' })}
          >
            {!isLast
              ? 'Suivant'
              : isSubmitting
                ? 'Enregistrement...'
                : isEdit
                  ? 'Enregistrer les modifications'
                  : 'Créer l’album'}
          </button>
        </div>
      </form>
    </AdminSection>
  );
}
