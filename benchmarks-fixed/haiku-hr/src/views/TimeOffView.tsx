import { useMemo, useState } from 'react';
import { Avatar, Badge, type BadgeTone } from '../components/ui';
import { countDays, formatDateRange } from '../lib/format';
import type { Employee, LeaveRequest, RequestStatus } from '../types';

interface TimeOffViewProps {
  requests: LeaveRequest[];
  employees: Employee[];
  onDecide: (id: string, status: Exclude<RequestStatus, 'pending'>) => void;
}

type Filter = RequestStatus;

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'declined', label: 'Declined' },
];

const STATUS_TONE: Record<RequestStatus, BadgeTone> = {
  pending: 'warning',
  approved: 'success',
  declined: 'danger',
};

const STATUS_LABEL: Record<RequestStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  declined: 'Declined',
};

export default function TimeOffView({ requests, employees, onDecide }: TimeOffViewProps) {
  const [filter, setFilter] = useState<Filter>('pending');

  const employeeById = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);

  const counts = useMemo(() => {
    const result: Record<RequestStatus, number> = { pending: 0, approved: 0, declined: 0 };
    for (const request of requests) result[request.status] += 1;
    return result;
  }, [requests]);

  const visible = useMemo(
    () =>
      requests
        .filter((request) => request.status === filter)
        .sort((a, b) => a.start.localeCompare(b.start)),
    [requests, filter],
  );

  return (
    <div className="view">
      <div className="page-header">
        <div>
          <h2>Time off</h2>
          <p className="muted">Review leave requests and decide who can be away.</p>
        </div>
      </div>

      <section className="card">
        <div className="toolbar">
          <div className="segmented" role="tablist" aria-label="Filter requests by status">
            {FILTERS.map((option) => (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={filter === option.value}
                className={filter === option.value ? 'is-active' : ''}
                onClick={() => setFilter(option.value)}
              >
                {option.label}
                <span className="count">{counts[option.value]}</span>
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <p className="empty">No {STATUS_LABEL[filter].toLowerCase()} requests.</p>
        ) : (
          <ul className="request-list" aria-label={`${STATUS_LABEL[filter]} requests`}>
            {visible.map((request) => {
              const employee = employeeById.get(request.employeeId);
              if (!employee) return null;
              const days = countDays(request.start, request.end);
              return (
                <li key={request.id} className="request">
                  <div className="request-person">
                    <Avatar name={employee.name} />
                    <div className="request-main">
                      <div className="request-title">
                        <span className="strong">{employee.name}</span>
                        <Badge tone="neutral">{request.type}</Badge>
                      </div>
                      <p className="muted small">
                        {formatDateRange(request.start, request.end)} · {days} {days === 1 ? 'day' : 'days'}
                      </p>
                      <p className="small">{request.note}</p>
                    </div>
                  </div>

                  <div className="request-side">
                    <Badge tone={STATUS_TONE[request.status]}>{STATUS_LABEL[request.status]}</Badge>
                    {request.status === 'pending' && (
                      <div className="request-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onDecide(request.id, 'declined')}
                        >
                          Decline
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => onDecide(request.id, 'approved')}
                        >
                          Approve
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
