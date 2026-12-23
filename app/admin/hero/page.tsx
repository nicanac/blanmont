'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { ArrowPathIcon, CheckIcon, WindowIcon } from '@heroicons/react/24/outline';
import getCroppedImg from '@/app/lib/canvasUtils';
import { toast } from 'sonner';
import type { HeroSettings, HeroSlide, HeroTelemetryCard } from '@/app/types';
import { DEFAULT_HERO_SETTINGS } from '@/app/constants/hero';
import { sanitizeUrl } from '@/app/lib/urlUtils';
import { useImageUpload } from '@/app/hooks/useImageUpload';
import HeroTelemetryFrame from '@/app/components/HeroTelemetryFrame';
import HeroInfoStrip from '@/app/components/home/HeroInfoStrip';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import { groupSummaryText } from '@/app/lib/groupSummary';
import { weekendSchedule } from '@/app/lib/weekendSchedule';
import { resolveHeroCards } from '@/app/lib/heroCards';
import AdminPageHeader from '../components/AdminPageHeader';
import AdminSection from '../components/AdminSection';
import { buttonVariants } from '@/app/components/ui/Button';
import HeroTutorialModal from './components/HeroTutorialModal';
import HeroSlidesSection from './components/HeroSlidesSection';
import HeroTelemetryCardsSection from './components/HeroTelemetryCardsSection';
import HeroCropperModal from './components/HeroCropperModal';
import { useAdminTours } from '../components/tours/adminTours';
import { cn } from '@/app/utils/cn';
import { getBrusselsTodayIso } from '@/app/utils/date';

const readFile = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(reader.result as string), false);
    reader.addEventListener('error', (err) => reject(err));
    reader.readAsDataURL(file);
  });
};

export default function AdminHeroPage(): React.ReactElement {
  const [formData, setFormData] = useState<HeroSettings>(DEFAULT_HERO_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [failedThumbnails, setFailedThumbnails] = useState<Record<string, boolean>>({});
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const { startHeroTour } = useAdminTours();
  const { settings: groupSettings } = useGroupLabels();

  // Cards 2 to 4 are computed on the home page: show the officer exactly what visitors read.
  const automaticSchedule = useMemo(() => weekendSchedule(new Date()), []);
  const automaticGroupNames = groupSummaryText(groupSettings);
  const previewCards = resolveHeroCards(
    formData.cards || [],
    automaticSchedule,
    automaticGroupNames
  );

  const { uploadImage, isUploading, progress } = useImageUpload();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [newSlideUrl, setNewSlideUrl] = useState('');
  const [newSlideAlt, setNewSlideAlt] = useState('');
  const [expandedPositionIndex, setExpandedPositionIndex] = useState<number | null>(null);

  // Cropper state
  const [isCropperOpen, setIsCropperOpen] = useState(false);
  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null);
  const [cropFileName, setCropFileName] = useState('hero-slide.jpg');
  const [cropTargetIndex, setCropTargetIndex] = useState<number | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const [isProcessingCrop, setIsProcessingCrop] = useState(false);

  useEffect(() => {
    async function loadSettings() {
      try {
        const res = await fetch('/api/admin/hero');
        if (res.ok) {
          const data = await res.json();
          setFormData(data);
        } else {
          toast.error('Impossible de charger la configuration du hero');
        }
      } catch (err) {
        console.error('Error loading hero settings:', err);
        toast.error('Erreur réseau lors du chargement');
      } finally {
        setIsLoading(false);
      }
    }
    loadSettings();
  }, []);

  const updateSettings = (updater: (prev: HeroSettings) => HeroSettings) => {
    setFormData((prev) => updater(prev));
    setHasChanges(true);
  };

  const handleCardChange = (index: number, field: keyof HeroTelemetryCard, value: string) => {
    updateSettings((prev) => {
      const newCards = [...prev.cards];
      newCards[index] = { ...newCards[index], [field]: value };
      return { ...prev, cards: newCards };
    });
  };

  const moveSlide = (index: number, direction: 'up' | 'down') => {
    updateSettings((prev) => {
      const newSlides = [...prev.slides];
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= newSlides.length) return prev;
      const temp = newSlides[index];
      newSlides[index] = newSlides[targetIndex];
      newSlides[targetIndex] = temp;
      return { ...prev, slides: newSlides };
    });
  };

  const removeSlide = (index: number) => {
    if (formData.slides.length <= 1) {
      toast.error('Il faut conserver au moins une photo pour le slider.');
      return;
    }
    updateSettings((prev) => ({
      ...prev,
      slides: prev.slides.filter((_, i) => i !== index),
    }));
    if (expandedPositionIndex === index) setExpandedPositionIndex(null);
    toast.info('Photo retirée');
  };

  const handleAddSlideByUrl = () => {
    const cleanUrl = sanitizeUrl(newSlideUrl);
    if (!cleanUrl) {
      toast.error('Veuillez saisir une URL valide.');
      return;
    }
    const newSlide: HeroSlide = {
      id: `slide_${Date.now()}`,
      url: cleanUrl,
      alt: newSlideAlt.trim() || 'Club de Blanmont – peloton cycliste',
      position: 'center center',
    };
    updateSettings((prev) => ({ ...prev, slides: [...prev.slides, newSlide] }));
    setNewSlideUrl('');
    setNewSlideAlt('');
    toast.success('Nouvelle image ajoutée au slider');
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFile(file);
      setCropImageSrc(dataUrl);
      setCropFileName(file.name);
      setCropTargetIndex(null);
      setCrop({ x: 0, y: 0 });
      setZoom(1);
      setIsCropperOpen(true);
    } catch {
      toast.error('Impossible de lire le fichier image sélectionné.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleOpenRecrop = (index: number) => {
    const targetSlide = formData.slides[index];
    if (!targetSlide) return;
    setCropImageSrc(targetSlide.url);
    setCropFileName(`slide-${index + 1}.jpg`);
    setCropTargetIndex(index);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setIsCropperOpen(true);
  };

  const onCropComplete = useCallback(
    (_croppedArea: unknown, pixelCrop: { x: number; y: number; width: number; height: number }) => {
      setCroppedAreaPixels(pixelCrop);
    },
    []
  );

  const handleConfirmCrop = async () => {
    if (!cropImageSrc || !croppedAreaPixels) return;
    setIsProcessingCrop(true);
    const toastId = toast.loading('Recadrage et téléversement vers le serveur...');
    try {
      const croppedBlob = await getCroppedImg(cropImageSrc, croppedAreaPixels);
      if (!croppedBlob) throw new Error('Échec de la génération du recadrage');

      const date = getBrusselsTodayIso();
      const cleanBaseName = cropFileName.replace(/[^a-zA-Z0-9.-]/g, '_').replace(/\.[^/.]+$/, '');
      const finalFileName = `${cleanBaseName}-crop.jpg`;
      const uploadPath = `hero/uploads/${date}-${finalFileName}`;
      const file = new File([croppedBlob], finalFileName, { type: 'image/jpeg' });
      const uploadedUrl = await uploadImage(file, uploadPath);

      if (cropTargetIndex === null) {
        const newSlide: HeroSlide = {
          id: `slide_${Date.now()}`,
          url: uploadedUrl,
          alt: 'Club de Blanmont – peloton cycliste',
          position: 'center center',
        };
        updateSettings((prev) => ({ ...prev, slides: [...prev.slides, newSlide] }));
        toast.success('Nouvelle photo recadrée et ajoutée au slider !', { id: toastId });
      } else {
        updateSettings((prev) => {
          const newSlides = [...prev.slides];
          newSlides[cropTargetIndex] = { ...newSlides[cropTargetIndex], url: uploadedUrl };
          return { ...prev, slides: newSlides };
        });
        toast.success('Photo recadrée et mise à jour avec succès !', { id: toastId });
      }
      setIsCropperOpen(false);
      setCropImageSrc(null);
    } catch (err: unknown) {
      console.error('Crop / upload error:', err);
      toast.error(
        `Erreur: ${(err instanceof Error && err.message) || 'Impossible de téléverser'}`,
        { id: toastId }
      );
    } finally {
      setIsProcessingCrop(false);
    }
  };

  const handleSetSlidePosition = (index: number, newPosition: string) => {
    updateSettings((prev) => {
      const newSlides = [...prev.slides];
      newSlides[index] = { ...newSlides[index], position: newPosition };
      return { ...prev, slides: newSlides };
    });
  };

  const handleResetDefaults = () => {
    if (confirm("Voulez-vous rétablir les valeurs et photos initiales d'origine ?")) {
      setFormData(DEFAULT_HERO_SETTINGS);
      setHasChanges(true);
      toast.info("Paramètres d'origine restaurés (pensez à enregistrer).");
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = await fetch('/api/admin/hero', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Erreur lors de la sauvegarde');
      }
      const result = await res.json();
      setFormData(result.settings);
      setHasChanges(false);
      toast.success("Bannière d'accueil mise à jour avec succès !");
    } catch (err: unknown) {
      console.error('Save error:', err);
      toast.error(`Erreur: ${(err instanceof Error && err.message) || "Impossible d'enregistrer"}`);
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center space-y-4">
        <ArrowPathIcon className="h-8 w-8 md:h-8 md:w-8 text-brand animate-spin" />
        <p className="text-xs uppercase tracking-widest text-ink-3 font-bold dark:text-snow-3">
          Chargement des paramètres du Hero...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-24">
      <AdminPageHeader
        id="hero-header-section"
        title="Bannière Accueil"
        sheet="Bannière Accueil"
        icon={WindowIcon}
        legend={[
          { term: 'Photos', value: formData.slides.length },
          { term: 'Blocs', value: (formData.cards || []).length },
          {
            term: 'État',
            value: hasChanges ? (
              <span className="text-ambre-ink dark:text-ambre">Modifications non enregistrées</span>
            ) : (
              <span className="text-vert-strong dark:text-vert-vif">Publié sur l’accueil</span>
            ),
          },
        ]}
        onOpenTutorial={() => setTutorialOpen(true)}
        tutorialButtonId="hero-tutorial-btn"
        actions={[
          {
            label: 'Rétablir défaut',
            onClick: handleResetDefaults,
            icon: ArrowPathIcon,
            variant: 'secondary',
            tooltip: 'Rétablir les valeurs et photos initiales d’origine',
          },
        ]}
        rightExtra={
          <button
            id="hero-save-btn"
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className={cn(
              buttonVariants({
                variant: hasChanges ? 'admin-primary' : 'admin-secondary',
                size: 'sm',
              }),
              'shrink-0'
            )}
          >
            {isSaving ? (
              <>
                <ArrowPathIcon
                  className="h-4 w-4 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
                <span>Enregistrement…</span>
              </>
            ) : hasChanges ? (
              <>
                <CheckIcon className="h-4 w-4" aria-hidden="true" />
                <span>Enregistrer les modifications</span>
              </>
            ) : (
              <>
                <CheckIcon className="h-4 w-4 text-vert" aria-hidden="true" />
                <span>Enregistré</span>
              </>
            )}
          </button>
        }
      />

      <HeroTutorialModal
        isOpen={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        onStartTour={() => {
          setTimeout(() => startHeroTour(), 200);
        }}
      />

      <AdminSection
        id="hero-preview-section"
        flush
        title="Aperçu en direct"
        description="Rendu public : le cadrage et les positions suivent vos réglages ci-dessous."
      >
        <div className="bg-night p-4 sm:p-6">
          <HeroTelemetryFrame settings={formData} isPreview showCards={false} />
        </div>
        <div className="border-t border-ink bg-paper px-4 py-4 sm:px-6 dark:border-night-line-strong dark:bg-night">
          <HeroInfoStrip cards={previewCards} />
        </div>
      </AdminSection>

      <HeroSlidesSection
        badge={formData.badge}
        slides={formData.slides}
        failedThumbnails={failedThumbnails}
        expandedPositionIndex={expandedPositionIndex}
        fileInputRef={fileInputRef}
        isUploading={isUploading}
        progress={progress}
        newSlideUrl={newSlideUrl}
        onBadgeChange={(value) => updateSettings((prev) => ({ ...prev, badge: value }))}
        onSlideAltChange={(index, value) =>
          updateSettings((prev) => {
            const newSlides = [...prev.slides];
            newSlides[index] = { ...newSlides[index], alt: value };
            return { ...prev, slides: newSlides };
          })
        }
        onThumbnailError={(key) => setFailedThumbnails((prev) => ({ ...prev, [key]: true }))}
        onTogglePositionPanel={(index) =>
          setExpandedPositionIndex(expandedPositionIndex === index ? null : index)
        }
        onMoveSlide={moveSlide}
        onRemoveSlide={removeSlide}
        onOpenRecrop={handleOpenRecrop}
        onSetSlidePosition={handleSetSlidePosition}
        onFileSelect={handleFileSelect}
        onNewSlideUrlChange={setNewSlideUrl}
        onAddSlideByUrl={handleAddSlideByUrl}
      />

      <HeroTelemetryCardsSection
        cards={formData.cards || []}
        previewCards={previewCards}
        onCardChange={handleCardChange}
      />

      {isCropperOpen && cropImageSrc && (
        <HeroCropperModal
          cropImageSrc={cropImageSrc}
          crop={crop}
          zoom={zoom}
          isProcessingCrop={isProcessingCrop}
          isUploading={isUploading}
          progress={progress}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onCropComplete={onCropComplete}
          onClose={() => {
            setIsCropperOpen(false);
            setCropImageSrc(null);
          }}
          onConfirm={handleConfirmCrop}
        />
      )}

      {hasChanges && (
        <div data-bottom-bar className="fixed bottom-6 right-6 z-40 flex items-center gap-3 rounded-md border border-brand bg-ink dark:bg-night-2 p-4 text-white shadow-lg transition-all">
          <div className="space-y-0.5">
            <p className="text-xs font-bold uppercase tracking-wider text-white font-narrow">
              Modifications non enregistrées
            </p>
            <p className="text-xs text-snow-3">Cliquez pour publier instantanément sur le site.</p>
          </div>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="rounded-md bg-brand hover:bg-brand-strong px-4 py-2 text-xs font-bold uppercase tracking-wider text-white transition-colors cursor-pointer"
          >
            {isSaving ? 'Enregistrement...' : 'Enregistrer'}
          </button>
        </div>
      )}
    </div>
  );
}
