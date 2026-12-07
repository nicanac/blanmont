import { describe, expect, it } from 'vitest';
import { effectiveTopics, isPushTopic, PUSH_TOPIC_IDS } from '@/app/lib/push/topics';

describe('push topics', () => {
  it('knows the ride review topic', () => {
    expect(PUSH_TOPIC_IDS).toContain('avis');
    expect(isPushTopic('avis')).toBe(true);
    expect(isPushTopic('nope')).toBe(false);
    expect(isPushTopic(3)).toBe(false);
  });

  it('turns « avis » on for a device saved before the topic existed (opt-out)', () => {
    expect(effectiveTopics(['message', 'trace'], '2026-12-03T09:00:00.000Z')).toEqual(['message', 'trace', 'avis']);
    expect(effectiveTopics(['sondage'], null)).toEqual(['sondage', 'avis']);
  });

  it('keeps the member’s own choice once the device was saved with the topic offered', () => {
    expect(effectiveTopics(['message', 'trace'], '2026-12-08T10:00:00.000Z')).toEqual(['message', 'trace']);
    expect(effectiveTopics(['avis', 'message'], '2026-12-08T10:00:00.000Z')).toEqual(['message', 'avis']);
  });

  it('drops unknown stored values', () => {
    expect(effectiveTopics(['trace', 'old-topic', 7], '2026-12-08T10:00:00.000Z')).toEqual(['trace']);
  });
});
