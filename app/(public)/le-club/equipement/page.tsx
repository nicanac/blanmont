import { getEquipment } from '@/app/lib/firebase/equipment';
import { getOpenCampaign } from '@/app/lib/firebase/equipment-campaigns';
import EquipementCatalogue, { type OpenCampaign } from './EquipementCatalogue';

export const dynamic = 'force-dynamic';

/** Loads the live catalogue and the open group order on the server: no static data flashes first. */
export default async function EquipementPage() {
  const [equipment, campaign] = await Promise.all([
    getEquipment(),
    getOpenCampaign().catch((error: unknown) => {
      console.error('Error fetching open campaign:', error);
      return null;
    }),
  ]);

  const openCampaign: OpenCampaign | null = campaign
    ? { id: campaign.id, title: campaign.title, closesAt: campaign.closesAt, equipmentIds: campaign.equipmentIds }
    : null;

  return <EquipementCatalogue equipment={equipment} campaign={openCampaign} />;
}
