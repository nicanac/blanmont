import { describe, expect, it } from 'vitest';
import { memberInvitationHref, memberInvitationText } from '@/app/lib/auth/member-invitation';

describe('memberInvitationHref', () => {
  it('writes the whole e-mail: address to type, first sign-in tab, then the poll', () => {
    const href = memberInvitationHref({ firstName: 'Zoé', email: ' Zoe.Nouvelle@Exemple.be ' })!;
    const url = new URL(href);
    expect(url.protocol).toBe('mailto:');
    expect(url.pathname).toBe('zoe.nouvelle@exemple.be');
    const body = url.searchParams.get('body')!;
    expect(body).toMatch(/^Bonjour Zoé,\r\n/);
    expect(body).toContain('zoe.nouvelle@exemple.be');
    expect(body).toMatch(/https:\/\/\S+\/login\?mode=activate&redirect=%2Fsondage\r\n/);
    expect(body).toContain('indésirables');
  });

  it('keeps an address from adding recipients or headers to the e-mail', () => {
    const href = memberInvitationHref({ firstName: 'X', email: 'a@exemple.be?bcc=b@exemple.be&cc=c,d' })!;
    expect(href.split('?')).toHaveLength(2);
    expect([...new URL(href).searchParams.keys()]).toEqual(['subject', 'body']);
  });

  it('gives nothing without an address, and greets a member without a first name', () => {
    expect(memberInvitationHref({ firstName: 'Lou', email: '' })).toBeNull();
    expect(memberInvitationHref({ firstName: 'Lou' })).toBeNull();
    expect(memberInvitationText('', 'a@exemple.be')).toMatch(/^Bonjour,\n/);
  });
});
