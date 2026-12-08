import { useCallback, useEffect, useMemo, useState } from 'react';
import AddEmployeeModal from './components/AddEmployeeModal';
import Icon, { type IconName } from './components/Icon';
import { useTheme } from './hooks/useTheme';
import PeopleView, { type Kpis } from './views/PeopleView';
import PayrollView from './views/PayrollView';
import SettingsView from './views/SettingsView';
import TimeOffView from './views/TimeOffView';
import { CURRENT_USER, SEED_EMPLOYEES, SEED_PAY_RUN, SEED_PERMISSIONS, SEED_REQUESTS, SEED_SETTINGS, TODAY } from './data';
import { isWithin } from './lib/format';
import type { CompanySettings, Employee, LeaveRequest, NewEmployeeInput, PermissionMatrix, RequestStatus } from './types';

type ViewId = 'people' | 'time-off' | 'payroll' | 'settings';

const NAV: { id: ViewId; label: string; icon: IconName; title: string; subtitle: string }[] = [
  { id: 'people', label: 'People', icon: 'people', title: 'People', subtitle: 'Directory and org overview' },
  { id: 'time-off', label: 'Time off', icon: 'calendar', title: 'Time off', subtitle: 'Leave requests' },
  { id: 'payroll', label: 'Payroll', icon: 'payroll', title: 'Payroll', subtitle: 'Pay runs and line items' },
  { id: 'settings', label: 'Settings', icon: 'settings', title: 'Settings', subtitle: 'Company and permissions' },
];

export default function App() {
  const { theme, toggle: toggleTheme } = useTheme();
  const [view, setView] = useState<ViewId>('people');
  const [employees, setEmployees] = useState<Employee[]>(SEED_EMPLOYEES);
  const [requests, setRequests] = useState<LeaveRequest[]>(SEED_REQUESTS);
  const [settings, setSettings] = useState<CompanySettings>(SEED_SETTINGS);
  const [permissions, setPermissions] = useState<PermissionMatrix>(SEED_PERMISSIONS);
  const [addOpen, setAddOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const kpis: Kpis = useMemo(
    () => ({
      headcount: employees.length,
      onLeaveToday: requests.filter(
        (r) => r.status === 'approved' && isWithin(TODAY, r.start, r.end),
      ).length,
      pendingApprovals: requests.filter((r) => r.status === 'pending').length,
      nextPayrollAmount: SEED_PAY_RUN.lines.reduce((total, line) => total + line.amount, 0),
      nextPayrollDate: SEED_PAY_RUN.payDate,
    }),
    [employees, requests],
  );

  const existingEmails = useMemo(() => employees.map((e) => e.email.toLowerCase()), [employees]);

  const handleCreateEmployee = useCallback((input: NewEmployeeInput) => {
    const created: Employee = {
      id: `emp-${Date.now().toString(36)}`,
      name: input.name,
      email: input.email,
      role: 'Unassigned',
      department: input.department,
      location: 'Remote',
      employmentType: input.employmentType,
      status: 'Onboarding',
      startDate: TODAY,
      salary: 0,
    };
    setEmployees((current) => [created, ...current]);
    setAddOpen(false);
    setToast(`${input.name} was added to ${input.department}.`);
  }, []);

  const handleDecide = useCallback(
    (id: string, status: Exclude<RequestStatus, 'pending'>) => {
      const target = requests.find((r) => r.id === id);
      if (!target) return;
      const name = employees.find((e) => e.id === target.employeeId)?.name ?? 'Employee';
      setRequests((current) => current.map((r) => (r.id === id ? { ...r, status } : r)));
      setToast(`${status === 'approved' ? 'Approved' : 'Declined'} leave for ${name}.`);
    },
    [requests, employees],
  );

  const handleSaveSettings = useCallback((nextSettings: CompanySettings, nextPermissions: PermissionMatrix) => {
    setSettings(nextSettings);
    setPermissions(nextPermissions);
    setToast('Company settings saved.');
  }, []);

  const current = NAV.find((item) => item.id === view) ?? NAV[0];

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">PP</span>
          <span className="brand-name">PeoplePulse</span>
        </div>

        <nav className="nav" aria-label="Main">
          {NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${view === item.id ? 'is-active' : ''}`}
              aria-current={view === item.id ? 'page' : undefined}
              onClick={() => setView(item.id)}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer muted small">{settings.name}</div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-title">
            <h1>{current.title}</h1>
            <p className="muted small">{current.subtitle}</p>
          </div>
          <div className="topbar-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
            </button>
            <div className="user-chip" aria-label={`Signed in as ${CURRENT_USER.name}, ${CURRENT_USER.role}`}>
              <span className="avatar avatar-sm user-avatar" aria-hidden="true">JL</span>
              <span className="user-meta">
                <span className="strong small">{CURRENT_USER.name}</span>
                <span className="muted small">{CURRENT_USER.role}</span>
              </span>
            </div>
          </div>
        </header>

        <main className="content">
          {view === 'people' && (
            <PeopleView employees={employees} kpis={kpis} onAddEmployee={() => setAddOpen(true)} />
          )}
          {view === 'time-off' && (
            <TimeOffView requests={requests} employees={employees} onDecide={handleDecide} />
          )}
          {view === 'payroll' && <PayrollView payRun={SEED_PAY_RUN} />}
          {view === 'settings' && (
            <SettingsView settings={settings} permissions={permissions} onSave={handleSaveSettings} />
          )}
        </main>
      </div>

      {addOpen && (
        <AddEmployeeModal
          existingEmails={existingEmails}
          onClose={() => setAddOpen(false)}
          onCreate={handleCreateEmployee}
        />
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <Icon name="check" size={16} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
