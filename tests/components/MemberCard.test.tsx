/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import MemberCard from '@/app/features/members/components/MemberCard';
import type { Member } from '@/app/types';

vi.mock('next/image', () => ({
  default: ({ src, alt, fill: _fill, unoptimized: _unoptimized, priority: _priority, ...props }: any) => (
    <img src={src} alt={alt} {...props} />
  ),
}));
// The monogram fallback prints the territory sheet: not under test here.
vi.mock('@/app/components/carte/TerritoryMap', () => ({ default: () => null }));

const member = (photoUrl: string, extra: Partial<Member> = {}): Member =>
  ({
    id: 'm1',
    name: 'Dany Niset',
    role: ['Capitaine de route'],
    bio: '',
    photoUrl,
    photoPosition: 'center 20%',
    ...extra,
  }) as Member;

const upload = 'https://res.cloudinary.com/dizy3s5zh/image/upload/v1795693458/profiles/profile-m1.jpg';

describe('MemberCard portrait (#260)', () => {
  it('prints a Cloudinary portrait from a 1200 px rendition, never the raw upload', () => {
    render(<ul><MemberCard member={member(upload)} /></ul>);

    const img = screen.getByRole('img', { name: 'Dany Niset' });
    expect(img).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/dizy3s5zh/image/upload/c_limit,w_1200,f_auto,q_auto:good/v1795693458/profiles/profile-m1.jpg'
    );
    // The framing chosen in the admin is kept.
    expect(img).toHaveStyle({ objectPosition: 'center 20%' });
  });

  it('keeps any other photo URL as it is', () => {
    const external = 'https://lh3.googleusercontent.com/pw/abc=w1200';
    render(<ul><MemberCard member={member(external)} /></ul>);
    expect(screen.getByRole('img', { name: 'Dany Niset' })).toHaveAttribute('src', external);
  });

  it('lays the one-ink copy over the photo, hidden from assistive technology', () => {
    const { container } = render(<ul><MemberCard member={member(upload)} /></ul>);
    const ink = container.querySelector('img.develop-ink');
    expect(ink).not.toBeNull();
    expect(ink).toHaveAttribute('alt', '');
    expect(ink).toHaveAttribute('aria-hidden', 'true');
    expect(ink).toHaveAttribute('src', screen.getByRole('img', { name: 'Dany Niset' }).getAttribute('src'));
    // Only the colour photo is announced.
    expect(screen.getAllByRole('img')).toHaveLength(1);
  });

  it('index rows load the small pass rendition', () => {
    render(<ul><MemberCard member={member(upload)} variant="row" /></ul>);
    expect(screen.getByRole('img', { name: 'Dany Niset' }).getAttribute('src')).toContain('w_384');
  });

  it('prints each role once, most important first, without the plain membership (#262)', () => {
    render(
      <ul>
        <MemberCard
          member={member('', {
            role: ['Member', 'Capitaine de Route', 'Membre du comité', 'Membre du comité', 'Trésorier', 'Treasurer'],
          })}
        />
      </ul>
    );
    expect(screen.getAllByText('Membre du comité')).toHaveLength(1);
    expect(screen.queryByText('Treasurer')).not.toBeInTheDocument();
    expect(screen.queryByText('Member')).not.toBeInTheDocument();
    // The post comes first, the other roles after it.
    const line = screen.getByText('Trésorier').closest('p');
    expect(line?.textContent).toBe('Trésorier · , Capitaine de Route · , Membre du comité');
  });

  it('prints the monogram when there is no real photo', () => {
    render(<ul><MemberCard member={member('/images/default-avatar.png')} /></ul>);
    expect(screen.queryByRole('img', { name: 'Dany Niset' })).not.toBeInTheDocument();
    expect(screen.getByText('DN')).toBeInTheDocument();
  });

  it('never prints filler when the member wrote no bio', () => {
    render(<ul><MemberCard member={member(upload)} /></ul>);
    expect(screen.queryByText(/membre actif/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Club de Blanmont')).not.toBeInTheDocument();
  });

  it('links the Strava profile with a name for screen readers', () => {
    render(<ul><MemberCard member={member(upload, { stravaId: '123' })} variant="bureau" /></ul>);
    const link = screen.getByRole('link', { name: /strava.*dany niset/i });
    expect(link).toHaveAttribute('href', 'https://www.strava.com/athletes/123');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('feature plate: name as heading, post above it, other roles in the legend strip', () => {
    render(
      <ul>
        <MemberCard member={member(upload, { role: ['President', 'Capitaine de Route'] })} variant="feature" />
      </ul>
    );
    expect(screen.getByRole('heading', { level: 3, name: 'Dany Niset' })).toBeInTheDocument();
    expect(screen.getByText('Président')).toBeInTheDocument();
    expect(screen.getByText('Aussi').nextElementSibling).toHaveTextContent('Capitaine de Route');
  });
});
