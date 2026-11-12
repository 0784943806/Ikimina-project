import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LogoutButton } from './LogoutButton.jsx';

const { logoutMock, navigateMock, t } = vi.hoisted(() => {
  const translations = {
    'appShell.signOut': 'Sign out',
    'appShell.logoutTitle': 'Confirm Logout',
    'appShell.logoutMessage': 'Are you sure you want to log out of your Ibimina account?',
    'appShell.confirmLogout': 'Yes, Log Out',
    'appShell.loggingOut': 'Signing out…',
    'common.cancel': 'Cancel',
    'common.close': 'Close'
  };

  return {
    logoutMock: vi.fn(),
    navigateMock: vi.fn(),
    t: (key) => translations[key] || key
  };
});

vi.mock('react-i18next', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useTranslation: () => ({ t })
  };
});

vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: () => ({ logout: logoutMock })
}));

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useNavigate: () => navigateMock
  };
});

async function openDialog(user, trigger) {
  await user.click(trigger);
  return screen.getByRole('dialog', { name: 'Confirm Logout' });
}

describe('logout confirmation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    logoutMock.mockResolvedValue(undefined);
  });

  it('opens from the sidebar icon trigger', async () => {
    const user = userEvent.setup();
    render(<LogoutButton trigger="icon" />);

    await openDialog(user, screen.getByRole('button', { name: 'Sign out' }));

    expect(screen.getByText('Are you sure you want to log out of your Ibimina account?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yes, Log Out' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(logoutMock).not.toHaveBeenCalled();
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it('opens from the page and onboarding button trigger', async () => {
    const user = userEvent.setup();
    render(<LogoutButton variant="ghost" size="sm" />);

    await openDialog(user, screen.getByRole('button', { name: 'Sign out' }));

    expect(screen.getByRole('dialog', { name: 'Confirm Logout' })).toBeInTheDocument();
  });

  it('cancels without logging out or changing the page', async () => {
    const user = userEvent.setup();
    render(<LogoutButton trigger="icon" />);
    const trigger = screen.getByRole('button', { name: 'Sign out' });

    await openDialog(user, trigger);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog', { name: 'Confirm Logout' })).not.toBeInTheDocument();
    expect(logoutMock).not.toHaveBeenCalled();
    expect(navigateMock).not.toHaveBeenCalled();
    expect(trigger).toHaveFocus();
  });

  it('logs out and redirects to login when confirmed', async () => {
    const user = userEvent.setup();
    render(<LogoutButton trigger="icon" />);

    await openDialog(user, screen.getByRole('button', { name: 'Sign out' }));
    await user.click(screen.getByRole('button', { name: 'Yes, Log Out' }));

    await waitFor(() => expect(logoutMock).toHaveBeenCalledTimes(1));
    expect(navigateMock).toHaveBeenCalledWith('/login', { replace: true });
    expect(screen.queryByRole('dialog', { name: 'Confirm Logout' })).not.toBeInTheDocument();
  });

  it('closes on Escape without logging out', async () => {
    const user = userEvent.setup();
    render(<LogoutButton trigger="icon" />);

    await openDialog(user, screen.getByRole('button', { name: 'Sign out' }));
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog', { name: 'Confirm Logout' })).not.toBeInTheDocument();
    expect(logoutMock).not.toHaveBeenCalled();
  });

  it('confirms with Enter when the primary action is focused', async () => {
    const user = userEvent.setup();
    render(<LogoutButton trigger="icon" />);

    await openDialog(user, screen.getByRole('button', { name: 'Sign out' }));
    const confirm = screen.getByRole('button', { name: 'Yes, Log Out' });
    await waitFor(() => expect(confirm).toHaveFocus());
    await user.keyboard('{Enter}');

    await waitFor(() => expect(logoutMock).toHaveBeenCalledTimes(1));
    expect(navigateMock).toHaveBeenCalledWith('/login', { replace: true });
  });

  it('prevents duplicate logout submissions', async () => {
    let resolveLogout;
    logoutMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLogout = resolve;
        })
    );
    const user = userEvent.setup();
    render(<LogoutButton trigger="icon" />);

    await openDialog(user, screen.getByRole('button', { name: 'Sign out' }));
    const confirm = screen.getByRole('button', { name: 'Yes, Log Out' });
    fireEvent.click(confirm);
    fireEvent.click(confirm);

    expect(logoutMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveLogout();
    });
    await waitFor(() => expect(navigateMock).toHaveBeenCalledTimes(1));
  });
});
