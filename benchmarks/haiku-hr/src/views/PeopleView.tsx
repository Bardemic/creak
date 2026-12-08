import { useMemo, useState } from 'react';
import { Avatar, Badge, type BadgeTone, Modal } from '../components/ui';
import Icon from '../components/Icon';
import { formatDate } from '../lib/format';
import { DEPARTMENTS, LOCATIONS, type Department, type Employee, type EmployeeStatus, type Location } from '../types';

export interface Kpis {
  headcount: number;
  onLeaveToday: number;
  pendingApprovals: number;
  nextPayrollAmount: number;
  nextPayrollDate: string;
}

interface PeopleViewProps {
  employees: Employee[];
  kpis: Kpis;
  onAddEmployee: () => void;
}

const STATUS_TONE: Record<EmployeeStatus, BadgeTone> = {
  Active: 'success',
  'On leave': 'warning',
  Onboarding: 'info',
};

function KpiCard({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <article className="card kpi-card">
      <p className="kpi-label">{label}</p>
      <p className="kpi-value">{value}</p>
      <p className="muted kpi-hint">{hint}</p>
    </article>
  );
}

export default function PeopleView({ employees, kpis, onAddEmployee }: PeopleViewProps) {
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState<Department | 'All'>('All');
  const [location, setLocation] = useState<Location | 'All'>('All');
  const [selected, setSelected] = useState<Employee | null>(null);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return employees.filter((e) => {
      if (department !== 'All' && e.department !== department) return false;
      if (location !== 'All' && e.location !== location) return false;
      if (!term) return true;
      return [e.name, e.email, e.role].some((field) => field.toLowerCase().includes(term));
    });
  }, [employees, query, department, location]);

  const hasFilters = query !== '' || department !== 'All' || location !== 'All';

  return (
    <div className="view">
      <div className="page-header">
        <div>
          <h2>People</h2>
          <p className="muted">Find teammates, check who is away, and add new hires.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onAddEmployee}>
          <Icon name="plus" size={16} />
          Add employee
        </button>
      </div>

      <section className="kpi-grid" aria-label="Organization key metrics">
        <KpiCard label="Total headcount" value={String(kpis.headcount)} hint="Across all locations" />
        <KpiCard label="On leave today" value={String(kpis.onLeaveToday)} hint="Approved time off" />
        <KpiCard label="Pending approvals" value={String(kpis.pendingApprovals)} hint="Time-off requests" />
        <KpiCard
          label="Next payroll"
          value={formatCurrencyShort(kpis.nextPayrollAmount)}
          hint={`Pays ${formatDate(kpis.nextPayrollDate)}`}
        />
      </section>

      <section className="card">
        <div className="toolbar">
          <div className="search">
            <Icon name="search" size={16} />
            <input
              type="search"
              className="input"
              placeholder="Search name, email or role"
              aria-label="Search employees"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div className="toolbar-filters">
            <select
              className="select"
              aria-label="Filter by department"
              value={department}
              onChange={(event) => setDepartment(event.target.value as Department | 'All')}
            >
              <option value="All">All departments</option>
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              className="select"
              aria-label="Filter by location"
              value={location}
              onChange={(event) => setLocation(event.target.value as Location | 'All')}
            >
              <option value="All">All locations</option>
              {LOCATIONS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
            {hasFilters && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setQuery('');
                  setDepartment('All');
                  setLocation('All');
                }}
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">
              Employee directory, {filtered.length} of {employees.length} people shown
            </caption>
            <thead>
              <tr>
                <th scope="col">Employee</th>
                <th scope="col" className="hide-md">Work email</th>
                <th scope="col" className="hide-sm">Role</th>
                <th scope="col">Department</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((employee) => (
                <tr key={employee.id}>
                  <td>
                    <div className="cell-person">
                      <Avatar name={employee.name} size="sm" />
                      <div>
                        <div className="strong">{employee.name}</div>
                        <div className="muted small hide-md-only">{employee.location}</div>
                      </div>
                    </div>
                  </td>
                  <td className="hide-md">
                    <span className="truncate">{employee.email}</span>
                  </td>
                  <td className="hide-sm">{employee.role}</td>
                  <td>
                    <Badge tone="neutral">{employee.department}</Badge>
                  </td>
                  <td>
                    <Badge tone={STATUS_TONE[employee.status]}>{employee.status}</Badge>
                  </td>
                  <td className="align-right">
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelected(employee)}>
                      View<span className="sr-only"> {employee.name}</span>
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="empty">
                    No people match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selected && (
        <Modal
          title={selected.name}
          description={selected.role}
          onClose={() => setSelected(null)}
          footer={
            <button type="button" className="btn btn-primary" onClick={() => setSelected(null)}>
              Done
            </button>
          }
        >
          <dl className="detail-list">
            <div>
              <dt>Work email</dt>
              <dd>{selected.email}</dd>
            </div>
            <div>
              <dt>Department</dt>
              <dd>{selected.department}</dd>
            </div>
            <div>
              <dt>Location</dt>
              <dd>{selected.location}</dd>
            </div>
            <div>
              <dt>Employment type</dt>
              <dd>{selected.employmentType}</dd>
            </div>
            <div>
              <dt>Start date</dt>
              <dd>{formatDate(selected.startDate)}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>
                <Badge tone={STATUS_TONE[selected.status]}>{selected.status}</Badge>
              </dd>
            </div>
          </dl>
        </Modal>
      )}
    </div>
  );
}

function formatCurrencyShort(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(amount);
}
