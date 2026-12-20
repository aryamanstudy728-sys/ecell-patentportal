import { describe, it, expect, beforeEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

// Mock useAuth so ProtectedRoute receives a controlled currentUser
vi.mock('../features/auth/AuthContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../features/auth/AuthContext')>();
  return {
    ...actual,
    useAuth: vi.fn(() => ({ currentUser: null, isLoading: false })),
  };
});

import { ProtectedRoute } from '../components/ProtectedRoute';
import { useAuth } from '../features/auth/AuthContext';

const mockedUseAuth = vi.mocked(useAuth);

const DocketPlaceholder: React.FC = () => <div data-testid="docket">Examination Docket</div>;

const renderWithRole = async (role: 'admin' | 'student' | null, pathname: string) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  mockedUseAuth.mockReturnValue({
    currentUser: role ? { id: 'u-1', university_email: `${role}@muj.manipal.edu`, full_name: 'User', role, department: 'CSE', registration_number: null, phone: null, created_at: '', updated_at: '' } : null,
    isLoading: false,
  } as any);

  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[pathname]}>
        <Routes>
          <Route path="/admin/docket" element={<ProtectedRoute allowedRoles={["admin"]}><DocketPlaceholder /></ProtectedRoute>} />
        </Routes>
      </MemoryRouter>
    );
  });

  await new Promise((r) => setTimeout(r, 50));
  return { container, root };
};

describe('Route guard on /admin/docket', () => {
  beforeEach(() => {
    mockedUseAuth.mockReset();
  });

  it('renders docket content for admin user', async () => {
    const { container, root } = await renderWithRole('admin', '/admin/docket');
    expect(container.textContent).toContain('Examination Docket');
    root.unmount();
    container.remove();
  });

  it('redirects student away from /admin/docket', async () => {
    const { container, root } = await renderWithRole('student', '/admin/docket');
    expect(container.textContent).not.toContain('Examination Docket');
    root.unmount();
    container.remove();
  });

  it('redirects unauthenticated user away from /admin/docket', async () => {
    const { container, root } = await renderWithRole(null, '/admin/docket');
    expect(container.textContent).not.toContain('Examination Docket');
    root.unmount();
    container.remove();
  });
});
