import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

describe('logger', () => {

  beforeEach(() => {
    vi.resetModules();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('should log info in development', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const { logger } = await import('../../app/lib/logger');
    logger.info('test info', { data: 1 });
    expect(console.log).toHaveBeenCalledWith('[INFO] test info', { data: 1 });
  });

  it('should not log info in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const { logger } = await import('../../app/lib/logger');
    logger.info('test info');
    expect(console.log).not.toHaveBeenCalled();
  });

  it('should always log warn', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const { logger } = await import('../../app/lib/logger');
    logger.warn('test warn', { data: 2 });
    expect(console.warn).toHaveBeenCalledWith('[WARN] test warn', { data: 2 });
  });

  it('should always log error', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const { logger } = await import('../../app/lib/logger');
    logger.error('test error', { data: 3 });
    expect(console.error).toHaveBeenCalledWith('[ERROR] test error', { data: 3 });
  });
});
