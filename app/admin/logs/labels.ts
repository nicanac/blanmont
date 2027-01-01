import type { LogCategory, LogSeverity } from '@/app/types/logging';

/** French labels of the journal's stored keys: raw enum keys never reach the screen. */
export const LOG_CATEGORY_LABELS: Record<LogCategory, string> = {
  auth: 'Connexion',
  navigation: 'Navigation',
  participation: 'Participation',
  admin: 'Administration',
  security: 'Sécurité',
  technical: 'Technique',
};

export const LOG_SEVERITY_LABELS: Record<LogSeverity, string> = {
  info: 'Info',
  warn: 'Alerte',
  error: 'Erreur',
  security: 'Sécurité',
};

export const logCategoryLabel = (category: string): string =>
  LOG_CATEGORY_LABELS[category as LogCategory] ?? category;

export const logSeverityLabel = (severity: string): string =>
  LOG_SEVERITY_LABELS[severity as LogSeverity] ?? severity;
