import { describe, it, expect } from 'vitest';
import {
  buildEventEndMessage,
  eventEndRecipients,
  type EventEndSummary,
} from '@/app/lib/event-end-mail';

describe('eventEndRecipients', () => {
  const members = [
    { role: ['Admin'], email: 'Webmaster@Club.be' },
    { role: ['Président'], email: 'president@club.be' },
    { role: ['Capitaine de Route', 'Member'], email: 'captain@club.be' },
    { role: ['Capitaine de route'], email: 'captain2@club.be' },
    { role: ['Trésorier'], email: 'tresorier@club.be' },
    { role: ['Member'], email: 'rider@club.be' },
    { role: ['Vice-Président'], email: 'vice@club.be' },
    { role: ['Capitaine de Route'], email: undefined },
    { role: ['Admin'], email: 'not an address' },
  ];

  it('keeps admins and road captains only, lower-cased and sorted', () => {
    // "Admin" means what the app means (checkIsAdmin): a Vice-Président has the admin rights too.
    expect(eventEndRecipients(members, [])).toEqual([
      'captain2@club.be',
      'captain@club.be',
      'president@club.be',
      'vice@club.be',
      'webmaster@club.be',
    ]);
  });

  it('adds the ADMIN_EMAILS addresses even when they are not in the roster, each address once', () => {
    expect(eventEndRecipients(members, ['webmaster@club.be', 'Owner@Club.be', ' '])).toEqual([
      'captain2@club.be',
      'captain@club.be',
      'owner@club.be',
      'president@club.be',
      'vice@club.be',
      'webmaster@club.be',
    ]);
  });

  it('is empty when nobody qualifies', () => {
    expect(eventEndRecipients([{ role: ['Member'], email: 'rider@club.be' }], [])).toEqual([]);
  });
});

describe('buildEventEndMessage', () => {
  const summary: EventEndSummary = {
    eventId: 'evt-1',
    isoDate: '2026-12-05',
    location: 'Blanmont <Mairie>',
    departure: '9h00',
    riders: [
      { memberId: 'b', name: 'Bob Sprint', group: 'BC', fromPoll: false },
      { memberId: 'a', name: 'Ana Velo', group: 'A', fromPoll: true },
    ],
    missing: [{ name: 'Cid Côte', group: '' }],
  };

  it('puts the place and the date in the subject', () => {
    const { subject } = buildEventEndMessage(summary, 'https://club.example');
    expect(subject).toContain('Carré Vert à vérifier');
    expect(subject).toContain('Blanmont <Mairie>');
    expect(subject.toLowerCase()).toContain('samedi 5 décembre 2026');
  });

  it('lists the riders by name, flags the poll pre-checks and the poll respondents not ticked', () => {
    const { text } = buildEventEndMessage(summary, 'https://club.example');
    expect(text).toContain('2 coureurs pointés, dont 1 pré-coché depuis le sondage');
    expect(text.indexOf('Ana Velo')).toBeLessThan(text.indexOf('Bob Sprint'));
    expect(text).toContain('- Ana Velo (groupe A) · pré-coché depuis le sondage');
    expect(text).toContain('- Bob Sprint (groupe BC)\n');
    expect(text).toContain('mais ne sont pas pointés (1)');
    expect(text).toContain('- Cid Côte');
    expect(text).toContain('Départ : 9h00');
  });

  it('asks to check the list and links to the admin pages', () => {
    const { text, html } = buildEventEndMessage(summary, 'https://club.example');
    expect(text).toContain('Merci de vérifier cette liste');
    expect(text).toContain('https://club.example/admin/pointage-express');
    expect(text).toContain('https://club.example/admin/carre-vert');
    expect(html).toContain('href="https://club.example/admin/pointage-express"');
  });

  it('escapes the HTML of names and places', () => {
    const { html } = buildEventEndMessage(
      { ...summary, riders: [{ memberId: 'x', name: '<img src=x onerror=alert(1)>', group: '', fromPoll: false }] },
      'https://club.example'
    );
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('Blanmont &lt;Mairie&gt;');
  });

  it('omits the "not ticked" block when every respondent is ticked, and says when nobody is ticked', () => {
    const none = buildEventEndMessage({ ...summary, riders: [], missing: [{ name: 'Cid Côte', group: 'C' }] });
    expect(none.text).toContain('(personne n’est pointé)');
    expect(none.html).toContain('Personne n’est pointé.');

    const all = buildEventEndMessage({ ...summary, missing: [] });
    expect(all.text).not.toContain('ne sont pas pointés');
  });

  it('uses a generic place and one rider singular forms when the ride has no location', () => {
    const { subject, text } = buildEventEndMessage({
      ...summary,
      location: ' ',
      riders: [{ memberId: 'a', name: 'Ana Velo', group: '', fromPoll: true }],
      missing: [],
    });
    expect(subject).toContain('Sortie du club');
    expect(text).toContain('1 coureur pointé, dont 1 pré-coché depuis le sondage');
  });
});
