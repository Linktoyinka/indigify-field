import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FamilyView } from '../../shared/models';
import { api } from '../api';
import { fakeApp, renderAt } from '../test/harness';
import { LogActivity } from './LogActivity';

const family: FamilyView = {
  id: 'f-morin',
  name: 'Morin family',
  community: 'Demo First Nation',
  programs: ['prevention'],
  members: [],
  timeline: [],
  hiddenEntries: 0,
  canSeeSensitive: false,
  canLog: ['prevention'],
};

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(api, 'family').mockResolvedValue(family);
});

describe('LogActivity', () => {
  it('checks the form before saving anything', async () => {
    const app = fakeApp();
    renderAt('/families/f-morin/log', '/families/:id/log', <LogActivity />, app);
    await userEvent.click(await screen.findByRole('radio', { name: 'Direct support' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Enter the amount.')).toBeInTheDocument();
    expect(screen.getByText('Choose the funding source.')).toBeInTheDocument();
    expect(screen.getByLabelText('Amount (CAD)')).toHaveAttribute('aria-invalid', 'true');
    expect(app.saveVisit).not.toHaveBeenCalled();
  });

  it('warns that larger support goes for approval', async () => {
    renderAt('/families/f-morin/log', '/families/:id/log', <LogActivity />);
    await userEvent.click(await screen.findByRole('radio', { name: 'Direct support' }));
    await userEvent.type(screen.getByLabelText('Amount (CAD)'), '300');
    expect(screen.getByText(/goes to a second person for approval/)).toBeInTheDocument();
  });

  it('saves to the phone with one id per form and completes the planned visit', async () => {
    const app = fakeApp({ saveVisit: vi.fn().mockResolvedValue('queued') });
    renderAt('/families/f-morin/log?planned=a5&kind=home-visit&program=prevention', '/families/:id/log', <LogActivity />, app);
    await userEvent.type(await screen.findByLabelText('Note'), 'Kids at school all week.');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const input = vi.mocked(app.saveVisit).mock.calls[0][0];
    expect(input).toMatchObject({ familyId: 'f-morin', program: 'prevention', kind: 'home-visit', scheduledId: 'a5', note: 'Kids at school all week.' });
    expect(input.clientId).toMatch(/^dev-/);
    expect(app.say).toHaveBeenCalledWith(expect.stringMatching(/Saved on this phone, encrypted/));
    expect(await screen.findByText('elsewhere')).toBeInTheDocument();
  });
});
