import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FamilyView } from '../../shared/models';
import { api } from '../api';
import { renderAt } from '../test/harness';
import { FamilyPage } from './FamilyPage';

const family = (over: Partial<FamilyView> = {}): FamilyView => ({
  id: 'f-morin',
  name: 'Morin family',
  community: 'Demo First Nation',
  programs: ['prevention'],
  members: [{ id: 'p-jessica', name: 'Jessica Morin', relation: 'Mom', birthYear: 1994, has: { sin: true, healthCard: false } }],
  timeline: [{ id: 'a1', familyId: 'f-morin', program: 'prevention', kind: 'home-visit', at: '2026-12-20T15:00:00Z', note: 'First visit.', status: 'recorded', by: 'u-dana' }],
  hiddenEntries: 1,
  canSeeSensitive: false,
  canLog: ['prevention'],
  ...over,
});

beforeEach(() => vi.restoreAllMocks());

describe('FamilyPage', () => {
  it('hides the SIN and says why when the role cannot see it', async () => {
    vi.spyOn(api, 'family').mockResolvedValue(family());
    const reveal = vi.spyOn(api, 'reveal');
    renderAt('/families/f-morin', '/families/:id', <FamilyPage />);
    expect(await screen.findByRole('heading', { name: 'Morin family' })).toBeInTheDocument();
    expect(screen.getByText('Hidden for your role')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Show SIN/ })).not.toBeInTheDocument();
    expect(screen.getByText(/1 entry belongs to a program you’re not part of/)).toBeInTheDocument();
    expect(reveal).not.toHaveBeenCalled();
  });

  it('fetches the number only when asked, then hides it again', async () => {
    vi.spyOn(api, 'family').mockResolvedValue(family({ canSeeSensitive: true }));
    const reveal = vi.spyOn(api, 'reveal').mockResolvedValue({ value: '046 454 286' });
    renderAt('/families/f-morin', '/families/:id', <FamilyPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Show SIN' }));
    expect(reveal).toHaveBeenCalledWith('f-morin', 'p-jessica', 'sin');
    expect(await screen.findByText('046 454 286')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Hide' }));
    await waitFor(() => expect(screen.queryByText('046 454 286')).not.toBeInTheDocument());
  });

  it('treats a family outside your programs as not available', async () => {
    const { ApiError } = await import('../api');
    vi.spyOn(api, 'family').mockRejectedValue(new ApiError('Family not found.', 404));
    renderAt('/families/f-hansen', '/families/:id', <FamilyPage />);
    expect(await screen.findByRole('heading', { name: 'Not available' })).toBeInTheDocument();
  });
});
