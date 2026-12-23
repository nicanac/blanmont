import React from 'react';
import EquipmentForm from '../../components/EquipmentForm';

export const metadata = { title: 'Modifier l’équipement · Admin' };

export default async function EditEquipmentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  return <EquipmentForm equipmentId={id} />;
}
