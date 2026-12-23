'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import EquipmentPhoto from '@/app/components/equipment/EquipmentPhoto';
import {
    ArrowLeftIcon,
    CheckIcon,
    CloudArrowUpIcon,
    PhotoIcon,
    XMarkIcon,
} from '@heroicons/react/24/outline';
import { JerseyIcon } from '@/app/components/ui/CyclingIcons';
import { Equipment } from '../../../types/equipment';
import { EQUIPMENT_DATA, EQUIPMENT_CATEGORIES } from '../../../data/equipment';
import { useImageUpload } from '@/app/hooks/useImageUpload';
import { UploadProgress } from '@/app/components/ui/UploadProgress';
import { Spinner } from '@/app/components/ui/Spinner';
import AdminPageHeader from '../../components/AdminPageHeader';
import AdminFormActions from '../../components/AdminFormActions';
import { ADMIN_SECTION_HEADING } from '../../components/AdminSection';
import { adminInputClass, adminLabelClass, adminTextareaClass } from '../../components/AdminFields';
import { cn } from '@/app/utils/cn';
import { Select } from '@/app/components/ui/Select';
import { getBrusselsTodayIso } from '@/app/utils/date';

const SIZE_OPTIONS = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'S/M', 'L/XL', 'Unique'];

/** The article form of the club shop: edits `equipmentId`, or adds an article when there is none. */
export default function EquipmentForm({ equipmentId }: { equipmentId?: string }): React.ReactElement {
    const router = useRouter();
    const id = equipmentId ?? '';
    const isNew = !equipmentId;
    const fileInputRef = useRef<HTMLInputElement>(null);
    const { uploadImage, isUploading, progress, error: uploadError } = useImageUpload();
    const [isLoading, setIsLoading] = useState(!isNew);
    const [notFound, setNotFound] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);
    const [isDragOver, setIsDragOver] = useState(false);

    // Form state
    const [formData, setFormData] = useState<Partial<Equipment>>({
        name: '',
        category: 'Maillot',
        description: '',
        price: 0,
        sizes: [],
        stock: {},
        imageUrl: '',
        isAvailable: true,
        gobikReference: '',
        productCode: '',
    });

    useEffect(() => {
        if (!id) return;
        const fetchEquipment = async () => {
            try {
                // Try to fetch from API first
                const response = await fetch(`/api/admin/equipements/${id}`);
                if (response.ok) {
                    const data = await response.json();
                    setFormData({
                        name: data.name || '',
                        category: data.category || 'Maillot',
                        description: data.description || '',
                        price: data.price || 0,
                        sizes: data.sizes ? [...data.sizes] : [],
                        stock: data.stock ? { ...data.stock } : {},
                        imageUrl: data.imageUrl || '',
                        isAvailable: data.isAvailable ?? true,
                        gobikReference: data.gobikReference || '',
                        productCode: data.productCode || '',
                    });
                } else {
                    // Fallback to local data
                    const found = EQUIPMENT_DATA.find(e => e.id === id);
                    if (found) {
                        setFormData({
                            name: found.name,
                            category: found.category,
                            description: found.description,
                            price: found.price,
                            sizes: [...found.sizes],
                            stock: { ...found.stock },
                            imageUrl: found.imageUrl,
                            isAvailable: found.isAvailable,
                            gobikReference: found.gobikReference || '',
                            productCode: found.productCode || '',
                        });
                    } else {
                        setNotFound(true);
                    }
                }
            } catch {
                // Fallback to local data on error
                const found = EQUIPMENT_DATA.find(e => e.id === id);
                if (found) {
                    setFormData({
                        name: found.name,
                        category: found.category,
                        description: found.description,
                        price: found.price,
                        sizes: [...found.sizes],
                        stock: { ...found.stock },
                        imageUrl: found.imageUrl,
                        isAvailable: found.isAvailable,
                        gobikReference: found.gobikReference || '',
                        productCode: found.productCode || '',
                    });
                } else {
                    setNotFound(true);
                }
            } finally {
                setIsLoading(false);
            }
        };

        fetchEquipment();
    }, [id]);

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value, type } = e.target;

        if (type === 'checkbox') {
            setFormData(prev => ({
                ...prev,
                [name]: (e.target as HTMLInputElement).checked,
            }));
        } else if (type === 'number') {
            setFormData(prev => ({
                ...prev,
                [name]: parseFloat(value) || 0,
            }));
        } else {
            setFormData(prev => ({
                ...prev,
                [name]: value,
            }));
        }
    };

    const handleSizeToggle = (size: string) => {
        setFormData(prev => {
            const currentSizes = prev.sizes || [];
            const isSelected = currentSizes.includes(size);

            if (isSelected) {
                const newSizes = currentSizes.filter(s => s !== size);
                const newStock = { ...prev.stock };
                delete newStock[size];
                return { ...prev, sizes: newSizes, stock: newStock };
            } else {
                return {
                    ...prev,
                    sizes: [...currentSizes, size],
                    stock: { ...prev.stock, [size]: 0 },
                };
            }
        });
    };

    const handleStockChange = (size: string, value: string) => {
        const numValue = parseInt(value) || 0;
        setFormData(prev => ({
            ...prev,
            stock: { ...prev.stock, [size]: numValue },
        }));
    };

    const handleImageUpload = async (file: File) => {
        try {
            const date = getBrusselsTodayIso();
            const filename = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
            const path = `equipment/uploads/${date}-${filename}`;

            const url = await uploadImage(file, path);
            setFormData(prev => ({ ...prev, imageUrl: url }));
        } catch (err: unknown) {
            console.error('Error uploading image:', err);
            setError(`Erreur lors du téléchargement: ${err instanceof Error ? err.message : String(err)}`);
        }
    };

    const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            await handleImageUpload(e.target.files[0]);
        }
    };

    const handleDrop = async (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            await handleImageUpload(e.dataTransfer.files[0]);
        }
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragOver(true);
    };

    const handleDragLeave = () => {
        setIsDragOver(false);
    };

    const removeImage = () => {
        setFormData(prev => ({ ...prev, imageUrl: '' }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        // Members order by size: an article without one could never be ordered.
        if (!formData.sizes?.length) {
            setError('Choisissez au moins une taille (« Unique » pour un article sans taille).');
            return;
        }
        setIsSaving(true);

        try {
            const response = await fetch(isNew ? '/api/admin/equipements' : `/api/admin/equipements/${id}`, {
                method: isNew ? 'POST' : 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData),
            });

            if (response.ok) {
                setSuccess(true);
                setTimeout(() => {
                    router.push('/admin/equipements');
                    router.refresh();
                }, 1500);
            } else {
                const data = await response.json();
                setError(data.error || 'Erreur lors de la sauvegarde');
            }
        } catch {
            setError('Erreur lors de la sauvegarde. Veuillez réessayer.');
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-12">
                <Spinner size="md" />
            </div>
        );
    }

    if (notFound) {
        return (
            <div className="rounded-xl bg-white dark:bg-night-2 p-12 text-center shadow-sm border border-line dark:border-night-line">
                <JerseyIcon className="mx-auto h-16 w-16 text-line-strong dark:text-ink-3" />
                <h2 className="mt-4 text-lg font-semibold text-ink dark:text-snow dark:text-white">Équipement non trouvé</h2>
                <p className="mt-2 text-ink-3 dark:text-snow-3">L&apos;équipement demandé n&apos;existe pas.</p>
                <Link
                    href="/admin/equipements"
                    className="mt-6 inline-flex items-center gap-2 rounded-md bg-brand px-4 py-2 text-white hover:bg-brand-strong transition-colors duration-150"
                >
                    <ArrowLeftIcon className="h-4 w-4" />
                    Retour à la liste
                </Link>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <AdminPageHeader
                variant="compact"
                backHref="/admin/equipements"
                backLabel="Retour à la liste des équipements"
                title={isNew ? 'Ajouter un équipement' : 'Modifier l’équipement'}
                description={isNew ? 'Nouvel article du catalogue officiel.' : formData.name}
            />

            {/* Success Message */}
            {success && (
                <div role="status" className="rounded-lg bg-vert-tint border border-vert/30 p-4 flex items-center gap-3">
                    <CheckIcon className="h-5 w-5 text-vert" />
                    <p className="text-vert-strong">{isNew ? 'Équipement ajouté.' : 'Équipement modifié.'} Retour à la liste…</p>
                </div>
            )}

            {/* Error Message */}
            {(error || uploadError) && (
                <div role="alert" className="rounded-lg bg-brand-tint border border-brand/30 p-4">
                    <p className="text-brand-strong">{error || uploadError}</p>
                </div>
            )}

            {/* Form with Grid Layout */}
            <form onSubmit={handleSubmit}>
                <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                    {/* Left Column - Image Upload (Sticky) */}
                    <div className="xl:col-span-4">
                        <div className="xl:sticky xl:top-6">
                            <div className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-2 p-6 shadow-xs">
                                <h2 className={`${ADMIN_SECTION_HEADING} mb-4`}>Image du produit</h2>

                                {/* Hidden file input */}
                                <input
                                     id="equipment-image-file"
                                     ref={fileInputRef}
                                     type="file"
                                     accept="image/*"
                                     aria-label="Téléverser une image du produit"
                                     onChange={handleImageSelect}
                                     className="hidden"
                                />

                                {/* Image Preview / Upload Zone */}
                                <div
                                    onClick={() => !isUploading && !formData.imageUrl && fileInputRef.current?.click()}
                                    onDrop={handleDrop}
                                    onDragOver={handleDragOver}
                                    onDragLeave={handleDragLeave}
                                    className={`relative aspect-square rounded-lg overflow-hidden transition-all duration-200 ${formData.imageUrl
                                        ? 'bg-paper dark:bg-night-2'
                                        : isDragOver
                                             ? 'bg-brand-tint dark:bg-brand-strong/20 border border-dashed border-brand cursor-pointer'
                                             : 'bg-paper dark:bg-night-2 border border-dashed border-line dark:border-ink-2 cursor-pointer hover:border-brand hover:bg-brand/20 transition-colors duration-150'
                                        }`}
                                >
                                    {formData.imageUrl ? (
                                        <>
                                            <EquipmentPhoto
                                                src={formData.imageUrl}
                                                alt={formData.name || 'Produit'}
                                                sizes="(max-width: 1024px) 100vw, 33vw"
                                                fallback={
                                                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-paper-2 dark:bg-night-3">
                                                        <JerseyIcon className="h-16 w-16 text-ink-3" />
                                                        <p className="text-xs text-ink-3 dark:text-snow-3">Photo introuvable</p>
                                                    </div>
                                                }
                                            />
                                            {/* Remove button */}
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    removeImage();
                                                }}
                                                aria-label="Retirer l’image"
                                                className="absolute top-3 right-3 rounded-full bg-brand p-1.5 text-white shadow-lg hover:bg-brand-strong transition-colors duration-150"
                                            >
                                                <XMarkIcon className="h-4 w-4" aria-hidden="true" />
                                            </button>
                                        </>
                                    ) : isUploading ? (
                                        <div className="flex flex-col items-center justify-center h-full p-6">
                                            <span className="text-sm text-ink-3 dark:text-snow-3">Téléversement en cours…</span>
                                        </div>
                                    ) : (
                                        <div className="flex flex-col items-center justify-center h-full p-6 text-center">
                                            <CloudArrowUpIcon className={`h-16 w-16 mb-4 transition-colors duration-150 ${isDragOver ? 'text-brand' : 'text-line-strong dark:text-ink-3'}`} />
                                            <p className="text-sm font-medium text-ink-2 dark:text-snow-2 mb-1">
                                                {isDragOver ? 'Déposez l\'image ici' : 'Glissez une image ici'}
                                            </p>
                                            <p className="text-xs text-ink-3 dark:text-snow-3 dark:text-ink-3 mb-4">ou cliquez pour sélectionner</p>
                                            <span className="inline-flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong transition-colors duration-150">
                                                <PhotoIcon className="h-4 w-4" />
                                                Choisir une image
                                            </span>
                                        </div>
                                    )}
                                </div>

                                {isUploading && (
                                    <UploadProgress className="mt-3" value={progress} label={progress === null ? 'Traitement de l’image…' : 'Téléversement de l’image…'} />
                                )}

                                {/* Change Image Button (when image exists) */}
                                {formData.imageUrl && !isUploading && (
                                    <button
                                        type="button"
                                        onClick={() => fileInputRef.current?.click()}
                                        className="mt-4 w-full rounded-md border border-line dark:border-night-line bg-white dark:bg-night-2 px-4 py-2 text-sm font-medium text-ink-2 dark:text-snow-2 dark:text-snow hover:bg-paper dark:hover:bg-night-3 transition-colors duration-150"
                                    >
                                        Changer l&apos;image
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Right Column - Form Fields */}
                    <div className="xl:col-span-8 space-y-6">
                        {/* Basic Info Card */}
                        <div className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-2 p-6 shadow-xs">
                            <h2 className={`${ADMIN_SECTION_HEADING} mb-4`}>Informations générales</h2>
                            <div className="space-y-4">
                                {/* Name */}
                                <div>
                                    <label htmlFor="name" className={adminLabelClass}>
                                        Nom du produit *
                                    </label>
                                    <input
                                        type="text"
                                        id="name"
                                        name="name"
                                        required
                                        value={formData.name || ''}
                                        onChange={handleInputChange}
                                        className={adminInputClass}
                                        placeholder="Nom du produit"
                                    />
                                </div>

                                {/* Category & Price */}
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div>
                                        <label htmlFor="category" className={adminLabelClass}>
                                            Catégorie *
                                        </label>
                                        <Select
                                            id="category"
                                            name="category"
                                            required
                                            value={formData.category || 'Maillot'}
                                            onChange={(e) => setFormData(prev => ({ ...prev, category: e.target.value }))}
                                            className={adminInputClass}
                                        >
                                            {EQUIPMENT_CATEGORIES.filter(c => c !== 'Tous').map(cat => (
                                                <option key={cat} value={cat}>{cat}</option>
                                            ))}
                                        </Select>
                                    </div>
                                    <div>
                                        <label htmlFor="price" className={adminLabelClass}>
                                            Prix (€) *
                                        </label>
                                        <input
                                            type="number"
                                            id="price"
                                            name="price"
                                            required
                                            min="0"
                                            step="0.01"
                                            value={formData.price || ''}
                                            onChange={handleInputChange}
                                            className={adminInputClass}
                                            placeholder="0.00"
                                        />
                                    </div>
                                </div>

                                {/* Product Code & GOBIK Reference */}
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div>
                                        <label htmlFor="productCode" className={adminLabelClass}>
                                            Code produit
                                        </label>
                                        <input
                                            type="text"
                                            id="productCode"
                                            name="productCode"
                                            value={formData.productCode || ''}
                                            onChange={handleInputChange}
                                            className={adminInputClass}
                                            placeholder="Ex: MaiCXPRO"
                                        />
                                    </div>
                                    <div>
                                        <label htmlFor="gobikReference" className={adminLabelClass}>
                                            Référence GOBIK
                                        </label>
                                        <input
                                            type="text"
                                            id="gobikReference"
                                            name="gobikReference"
                                            value={formData.gobikReference || ''}
                                            onChange={handleInputChange}
                                            className={adminInputClass}
                                            placeholder="Ex: SHORT SLEEVE JERSEY CX PRO"
                                        />
                                    </div>
                                </div>

                                {/* Description */}
                                <div>
                                    <label htmlFor="description" className={adminLabelClass}>
                                        Description
                                    </label>
                                    <textarea
                                        id="description"
                                        name="description"
                                        rows={3}
                                        value={formData.description || ''}
                                        onChange={handleInputChange}
                                        className={adminTextareaClass}
                                        placeholder="Description du produit"
                                    />
                                </div>

                                {/* Availability Toggle */}
                                <div className="flex items-center justify-between gap-4 rounded-lg bg-paper dark:bg-night-2 border border-line dark:border-night-line p-4">
                                    <div className="min-w-0">
                                        <p className="font-medium text-ink dark:text-snow">Visible à la commande</p>
                                        <p className="text-sm text-ink-3 dark:text-snow-3">Désactivé : l’article est masqué et non commandable, même avec du stock</p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setFormData(prev => ({ ...prev, isAvailable: !prev.isAvailable }))}
                                        role="switch"
                                        aria-checked={formData.isAvailable}
                                        aria-label="Visible à la commande"
                                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 ${formData.isAvailable ? 'bg-ink dark:bg-snow' : 'bg-line-strong dark:bg-night-line'
                                            }`}
                                    >
                                        <span
                                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform dark:bg-night duration-150 ${formData.isAvailable ? 'translate-x-6' : 'translate-x-1'
                                                }`}
                                        />
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Sizes & Stock Card */}
                        <div className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-2 p-6 shadow-xs">
                            <h2 className={`${ADMIN_SECTION_HEADING} mb-4`}>Tailles et Stock</h2>

                            {/* Size Selection */}
                            <div className="mb-6">
                                <label className={adminLabelClass}>
                                    Tailles disponibles
                                </label>
                                <div className="flex flex-wrap gap-2">
                                    {SIZE_OPTIONS.map(size => (
                                        <button
                                            key={size}
                                            type="button"
                                            onClick={() => handleSizeToggle(size)}
                                            aria-pressed={Boolean(formData.sizes?.includes(size))}
                                            className={`min-h-11 rounded-md border px-4 py-2 font-narrow text-sm font-bold uppercase tracking-[0.07em] transition-colors duration-150 sm:min-h-9 ${formData.sizes?.includes(size)
                                                ? 'border-ink bg-ink text-white dark:border-snow dark:bg-snow dark:text-night'
                                                : 'border-line bg-white text-ink-2 hover:border-ink dark:border-night-line dark:bg-night-2 dark:text-snow-2 dark:hover:border-snow-3'
                                                }`}
                                        >
                                            {size}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Stock per Size */}
                            {formData.sizes && formData.sizes.length > 0 && (
                                <div>
                                    <label className={adminLabelClass}>
                                        Stock par taille
                                    </label>
                                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                                        {formData.sizes.map(size => (
                                            <div
                                                key={size}
                                                className="flex items-center gap-2 rounded-md bg-paper dark:bg-night-2 border border-line dark:border-night-line px-3 py-2"
                                            >
                                                <label htmlFor={`stock-${size}`} className="text-sm font-semibold text-ink-2 dark:text-snow-2 dark:text-snow min-w-[2rem] cursor-pointer">{size}</label>
                                                <input
                                                    id={`stock-${size}`}
                                                    type="number"
                                                    value={formData.stock?.[size] || 0}
                                                    onChange={(e) => handleStockChange(size, e.target.value)}
                                                    min="0"
                                                    aria-label={`Stock taille ${size}`}
                                                    className={cn(adminInputClass, 'min-h-0 min-w-[4.5rem] px-2 py-1 text-center tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none')}
                                                />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        <AdminFormActions
                            cancelHref="/admin/equipements"
                            submitLabel={isNew ? 'Ajouter l’article' : 'Enregistrer'}
                            submittingLabel={isUploading ? 'Téléversement…' : 'Enregistrement…'}
                            isSubmitting={isSaving || isUploading || success}
                        />
                    </div>
                </div>
            </form>
        </div>
    );
}
