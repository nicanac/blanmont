// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import MailHealthSection from '@/app/admin/components/dashboard/sections/MailHealthSection';
import type { DashboardMailHealth } from '@/app/admin/lib/dashboard-data';

const calm: DashboardMailHealth = { lost: [], rescued: 0, today: 0, limit: 100, nearLimit: false };
const at = '2026-06-10T07:00:00.000Z';

describe('MailHealthSection (QG)', () => {
  it('names each e-mail that did not leave and leads to the page that repairs it', () => {
    render(
      <MailHealthSection
        health={{
          ...calm,
          lost: [
            { kind: 'password', ref: 'ana@exemple.be', at, missed: [], member: { id: 'm1', name: 'Ana Test' } },
            { kind: 'ride-end', ref: 'evt', at, missed: [] },
          ],
        }}
      />
    );
    expect(screen.getByText('2 non partis')).toBeInTheDocument();
    expect(screen.getByText('Mot de passe de Ana Test')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Donner un mot de passe' })).toHaveAttribute('href', '/admin/members/m1/reset-password');
    expect(screen.getByText('Carré Vert à vérifier : reçu par personne')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Renvoyer la liste' })).toHaveAttribute('href', '/admin/pointage-express');
    expect(screen.getAllByText(/Dernier essai le 10 juin/)).toHaveLength(2);
  });

  it('shows who missed a list the others got, and an address that is on no record without a button', () => {
    render(
      <MailHealthSection
        health={{ ...calm, lost: [{ kind: 'ride-end', ref: 'evt', at, missed: ['bob@exemple.be'] }, { kind: 'password', ref: 'zoe@exemple.be', at, missed: [] }] }}
      />
    );
    expect(screen.getByText('Carré Vert à vérifier : non reçu par bob@exemple.be')).toBeInTheDocument();
    expect(screen.getByText('Mot de passe de zoe@exemple.be')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Donner un mot de passe' })).toBeNull();
  });

  it('says that all left when another service helped or the limit is near', () => {
    render(<MailHealthSection health={{ ...calm, rescued: 1, today: 82, nearLimit: true }} />);
    expect(screen.getByText('Tous les e-mails sont partis.')).toBeInTheDocument();
    expect(screen.getByText(/1 e-mail est parti par un autre service/)).toBeInTheDocument();
    expect(screen.getByText('82 messages aujourd’hui, pour une limite de 100 par jour.')).toBeInTheDocument();
  });
});
