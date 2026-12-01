import type { PaymentSettings } from '../../types/equipment';
import { isMockMode } from './client';
import { getAdminDatabase } from './admin';
import { PaymentSettingsSchema, type PaymentSettingsInput } from '../payments/settings';

export { PaymentSettingsSchema, type PaymentSettingsInput } from '../payments/settings';

const SETTINGS_PATH = 'settings/payment';
let mockPaymentSettings: PaymentSettings | null = null;

/** The club payment setup as saved, or null while never configured. Read it through toPaymentInfo. */
export async function getPaymentSettings(): Promise<PaymentSettings | null> {
  if (isMockMode) return mockPaymentSettings;
  const snapshot = await getAdminDatabase().ref(SETTINGS_PATH).once('value');
  return snapshot.exists() ? (snapshot.val() as PaymentSettings) : null;
}

/** Validates (throws ZodError) and replaces the whole setup. */
export async function savePaymentSettings(input: PaymentSettingsInput): Promise<PaymentSettings> {
  const { bic, ...rest } = PaymentSettingsSchema.parse(input);
  const settings: PaymentSettings = { ...rest, ...(bic ? { bic } : {}), updatedAt: new Date().toISOString() };
  if (isMockMode) {
    mockPaymentSettings = settings;
    return settings;
  }
  await getAdminDatabase().ref(SETTINGS_PATH).set(settings);
  return settings;
}
