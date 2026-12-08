import { Badge, type BadgeTone } from '../components/ui';
import { formatCurrency, formatDate, formatDateRange } from '../lib/format';
import type { PayCategory, PayLine, PayLineStatus, PayRun, PayRunStatus } from '../types';

interface PayrollViewProps {
  payRun: PayRun;
}

const LINE_TONE: Record<PayLineStatus, BadgeTone> = {
  Ready: 'success',
  'Needs review': 'warning',
  Held: 'danger',
};

const RUN_TONE: Record<PayRunStatus, BadgeTone> = {
  Draft: 'neutral',
  Scheduled: 'info',
  Approved: 'success',
};

const CATEGORY_ORDER: PayCategory[] = ['Salaries', 'Contractors', 'Deductions', 'Reimbursements'];

export default function PayrollView({ payRun }: PayrollViewProps) {
  const gross = sumWhere(payRun.lines, (line) => line.amount > 0);
  const deductions = sumWhere(payRun.lines, (line) => line.amount < 0);
  const net = gross + deductions;
  const needsReview = payRun.lines.filter((line) => line.status !== 'Ready').length;

  const grouped = CATEGORY_ORDER.map((category) => ({
    category,
    lines: payRun.lines.filter((line) => line.category === category),
  })).filter((group) => group.lines.length > 0);

  return (
    <div className="view">
      <div className="page-header">
        <div>
          <h2>Payroll</h2>
          <p className="muted">
            Pay period {formatDateRange(payRun.periodStart, payRun.periodEnd)}. Pays {formatDate(payRun.payDate)}.
          </p>
        </div>
        <Badge tone={RUN_TONE[payRun.status]}>Pay run {payRun.status.toLowerCase()}</Badge>
      </div>

      <section className="summary-grid" aria-label="Pay run totals">
        <article className="card stat-card">
          <p className="kpi-label">Gross pay</p>
          <p className="kpi-value">{formatCurrency(gross)}</p>
        </article>
        <article className="card stat-card">
          <p className="kpi-label">Deductions</p>
          <p className="kpi-value">{formatCurrency(Math.abs(deductions))}</p>
        </article>
        <article className="card stat-card">
          <p className="kpi-label">Net pay</p>
          <p className="kpi-value">{formatCurrency(net)}</p>
          <p className="muted small">{needsReview} lines need attention</p>
        </article>
      </section>

      <section className="card">
        <div className="card-header">
          <h3>Line items</h3>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">Category</th>
                <th scope="col" className="align-right">
                  Amount
                </th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {grouped.map((group) => (
                <GroupRows key={group.category} category={group.category} lines={group.lines} />
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={2}>
                  Net pay
                </th>
                <td className="align-right strong numeric">{formatCurrency(net)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}

function GroupRows({ category, lines }: { category: PayCategory; lines: PayLine[] }) {
  return (
    <>
      {lines.map((line) => (
        <tr key={line.id}>
          <td>{line.label}</td>
          <td className="muted">{category}</td>
          <td className={`align-right numeric ${line.amount < 0 ? 'negative' : ''}`}>
            {line.amount < 0 ? `−${formatCurrency(Math.abs(line.amount))}` : formatCurrency(line.amount)}
          </td>
          <td>
            <Badge tone={LINE_TONE[line.status]}>{line.status}</Badge>
          </td>
        </tr>
      ))}
    </>
  );
}

function sumWhere(lines: PayLine[], predicate: (line: PayLine) => boolean): number {
  return lines.filter(predicate).reduce((total, line) => total + line.amount, 0);
}
