'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import {
    PencilIcon,
    CheckCircleIcon,
    XCircleIcon,
    EyeSlashIcon,
} from '@heroicons/react/24/outline';
import { JerseyIcon } from '@/app/components/ui/CyclingIcons';
import Badge from '@/app/components/ui/Badge';
import { formatEuro, pluralize } from '@/app/utils/format';
import AdminPageHeader from '../../components/AdminPageHeader';
import AdminRecordUnavailable, { type RecordLoadFailure } from '../../components/AdminRecordUnavailable';
import { ADMIN_SECTION_HEADING } from '../../components/AdminSection';
import { Equipment } from '../../../types/equipment';
import EquipmentPhoto from '@/app/components/equipment/EquipmentPhoto';
import { availabilityOf, equipmentPhotoUrl, totalStock } from '@/app/utils/equipment';

export default function ViewEquipmentPage() {
    const params = useParams();
    // Safely handle params.id which can be string or string[]
    const id = Array.isArray(params?.id) ? params.id[0] : params?.id;
    const [equipment, setEquipment] = useState<Equipment | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [failure, setFailure] = useState<RecordLoadFailure | null>(null);

    useEffect(() => {
        const fetchEquipment = async () => {
            setIsLoading(true);
            try {
                const response = await fetch(`/api/admin/equipements/${id}`);
                if (response.ok) {
                    setEquipment(await response.json());
                } else {
                    setFailure(response.status === 404 ? 'missing' : 'failed');
                }
            } catch (error) {
                console.error('Error fetching equipment:', error);
                setFailure('failed');
            } finally {
                setIsLoading(false);
            }
        };

        if (id) {
            fetchEquipment();
        }
    }, [id]);

    if (isLoading) {
        return (
            <div className="flex h-64 items-center justify-center">
                <div className="h-8 w-8 md:h-8 md:w-8 animate-spin rounded-full border-4 border-brand border-t-transparent"></div>
            </div>
        );
    }

    if (!equipment) {
        return (
            <AdminRecordUnavailable
                failure={failure ?? 'missing'}
                missingTitle="Cet équipement n’existe plus"
                backHref="/admin/equipements"
                backLabel="Retour aux équipements"
            />
        );
    }

    const availability = availabilityOf(equipment);

    return (
        <div className="space-y-6">
            <AdminPageHeader
                variant="compact"
                backHref="/admin/equipements"
                backLabel="Retour à la liste des équipements"
                title={equipment.name}
                actions={[{ label: 'Modifier', href: `/admin/equipements/${equipment.id}/edit`, icon: PencilIcon }]}
            />

            {/* Content */}
            <div className="grid gap-6 lg:grid-cols-3">
                {/* Image */}
                <div className="lg:col-span-1">
                    <div className="overflow-hidden rounded-xl bg-white shadow-sm dark:bg-night-2">
                        <div className="aspect-square bg-paper-2 dark:bg-night-3">
                            <div className="relative flex h-full w-full items-center justify-center">
                                <EquipmentPhoto
                                    src={equipmentPhotoUrl(equipment)}
                                    alt={equipment.name}
                                    sizes="(max-width: 1024px) 100vw, 33vw"
                                    fallback={<JerseyIcon className="h-24 w-24 text-line-strong" />}
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Details */}
                <div className="lg:col-span-2 space-y-6">
                    {/* Main Info */}
                    <div className="rounded-xl bg-white p-6 shadow-sm dark:bg-night-2">
                        <h2 className={`${ADMIN_SECTION_HEADING} mb-4`}>Informations générales</h2>
                        <dl className="grid gap-4 sm:grid-cols-2">
                            <div>
                                <dt className="text-sm font-medium text-ink-3 dark:text-snow-3">Catégorie</dt>
                                <dd className="mt-1">
                                    <span className="inline-flex rounded-full bg-paper-2 dark:bg-night-3 px-3 py-1 text-sm font-medium text-ink-2 dark:text-snow-2">
                                        {equipment.category}
                                    </span>
                                </dd>
                            </div>
                            <div>
                                <dt className="text-sm font-medium text-ink-3 dark:text-snow-3">Prix</dt>
                                <dd className="mt-1 text-2xl font-bold text-ink dark:text-snow">{formatEuro(equipment.price)}</dd>
                            </div>
                            <div>
                                <dt className="text-sm font-medium text-ink-3 dark:text-snow-3">Statut</dt>
                                <dd className="mt-1">
                                    {availability === 'unlisted' ? (
                                        <Badge variant="neutral" icon={EyeSlashIcon}>Masqué : non commandable</Badge>
                                    ) : availability === 'sold-out' ? (
                                        <Badge variant="danger" icon={XCircleIcon}>Épuisé</Badge>
                                    ) : (
                                        <Badge variant="success" icon={CheckCircleIcon}>En stock</Badge>
                                    )}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-sm font-medium text-ink-3 dark:text-snow-3">Stock total</dt>
                                <dd className="mt-1 text-2xl font-bold text-ink dark:text-snow">{pluralize(totalStock(equipment), 'pièce')}</dd>
                            </div>
                            {equipment.productCode && (
                                <div>
                                    <dt className="text-sm font-medium text-ink-3 dark:text-snow-3">Code produit</dt>
                                    <dd className="mt-1 font-narrow tabular-nums text-sm text-ink dark:text-snow">{equipment.productCode}</dd>
                                </div>
                            )}
                            {equipment.gobikReference && (
                                <div>
                                    <dt className="text-sm font-medium text-ink-3 dark:text-snow-3">Référence GOBIK</dt>
                                    <dd className="mt-1 text-sm text-ink dark:text-snow">{equipment.gobikReference}</dd>
                                </div>
                            )}
                        </dl>
                    </div>

                    {/* Description */}
                    <div className="rounded-xl bg-white p-6 shadow-sm dark:bg-night-2">
                        <h2 className={`${ADMIN_SECTION_HEADING} mb-4`}>Description</h2>
                        <p className="text-ink-3 dark:text-snow-3 leading-relaxed">{equipment.description}</p>
                    </div>

                    {/* Stock by Size */}
                    <div className="rounded-xl bg-white p-6 shadow-sm dark:bg-night-2">
                        <h2 className={`${ADMIN_SECTION_HEADING} mb-4`}>Stock par taille</h2>
                        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
                            {equipment.sizes.map((size) => (
                                <div
                                    key={size}
                                    className={`rounded-lg p-3 text-center ${equipment.stock[size] > 0
                                        ? 'border border-vert/30 bg-vert/10 dark:bg-vert/15'
                                        : 'border border-brand/30 bg-brand/10 dark:bg-brand/15'
                                        }`}
                                >
                                    <p className="text-sm font-medium text-ink dark:text-snow">{size}</p>
                                    <p className={`text-lg font-bold ${equipment.stock[size] > 0 ? 'text-vert-strong dark:text-vert-vif' : 'text-brand-strong dark:text-brand-soft'
                                        }`}>
                                        {equipment.stock[size] || 0}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
