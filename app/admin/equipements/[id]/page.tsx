'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
    ArrowLeftIcon,
    PencilIcon,
    CheckCircleIcon,
    XCircleIcon,
    EyeSlashIcon,
} from '@heroicons/react/24/outline';
import { JerseyIcon } from '@/app/components/ui/CyclingIcons';
import Badge from '@/app/components/ui/Badge';
import { buttonVariants } from '@/app/components/ui/Button';
import { formatEuro, pluralize } from '@/app/utils/format';
import AdminPageHeader from '../../components/AdminPageHeader';
import { ADMIN_SECTION_HEADING } from '../../components/AdminSection';
import { Equipment } from '../../../types/equipment';
import { EQUIPMENT_DATA } from '../../../data/equipment';
import EquipmentPhoto from '@/app/components/equipment/EquipmentPhoto';
import { availabilityOf, totalStock } from '@/app/utils/equipment';

export default function ViewEquipmentPage() {
    const params = useParams();
    // Safely handle params.id which can be string or string[]
    const id = Array.isArray(params?.id) ? params.id[0] : params?.id;
    const [equipment, setEquipment] = useState<Equipment | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const fetchEquipment = async () => {
            setIsLoading(true);
            try {
                // Try to fetch from API first (which has its own fallback to mock data)
                const response = await fetch(`/api/admin/equipements/${id}`);

                if (response.ok) {
                    const data = await response.json();
                    setEquipment(data);
                } else {
                    // If API returns 404/500, fallback to local mock data
                    console.warn('API error, using fallback data');
                    const found = EQUIPMENT_DATA.find(e => e.id === id);
                    setEquipment(found || null);
                }
            } catch (error) {
                console.error('Network error, using fallback data:', error);
                const found = EQUIPMENT_DATA.find(e => e.id === params.id);
                setEquipment(found || null);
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
            <div className="rounded-xl bg-white p-12 text-center shadow-sm dark:bg-night-2">
                <JerseyIcon className="mx-auto h-16 w-16 text-line-strong" />
                <h2 className="mt-4 text-lg font-semibold text-ink dark:text-snow">Équipement non trouvé</h2>
                <p className="mt-2 text-ink-3 dark:text-snow-3">L&apos;équipement demandé n&apos;existe pas.</p>
                <Link
                    href="/admin/equipements"
                    className={`${buttonVariants({ variant: 'admin-primary' })} mt-6`}
                >
                    <ArrowLeftIcon className="h-4 w-4" />
                    Retour à la liste
                </Link>
            </div>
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
                                    src={equipment.imageUrl}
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
