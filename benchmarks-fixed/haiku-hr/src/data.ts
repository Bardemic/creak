import {
  DEPARTMENTS,
  type CompanySettings,
  type Department,
  type Employee,
  type EmployeeStatus,
  type EmploymentType,
  type LeaveRequest,
  type Location,
  type PayLine,
  type PayRun,
  type PermissionMatrix,
} from './types';

/** The fixed "today" for this demo dataset. */
export const TODAY = '2026-12-07';

export const CURRENT_USER = { name: 'Jordan Lee', role: 'Admin' };

const EMAIL_DOMAIN = 'northwind.example';

type RosterRow = [
  name: string,
  role: string,
  department: Department,
  location: Location,
  employmentType: EmploymentType,
  status: EmployeeStatus,
  annualSalary: number,
];

const ROSTER: RosterRow[] = [
  ['Ava Chen', 'Staff Engineer', 'Engineering', 'San Francisco', 'Full-time', 'Active', 212000],
  ['Marcus Bell', 'Senior Backend Engineer', 'Engineering', 'New York', 'Full-time', 'Active', 178000],
  ['Priya Raman', 'Frontend Engineer', 'Engineering', 'Remote', 'Full-time', 'On leave', 165000],
  ['Diego Alvarez', 'Site Reliability Engineer', 'Engineering', 'Austin', 'Full-time', 'Active', 172000],
  ['Hannah Kim', 'Engineering Manager', 'Engineering', 'San Francisco', 'Full-time', 'Active', 196000],
  ['Tomas Novak', 'QA Engineer', 'Engineering', 'London', 'Contractor', 'Active', 96000],
  ['Lena Okafor', 'Product Designer', 'Design', 'New York', 'Full-time', 'Active', 150000],
  ['Sam Whitfield', 'Design Systems Lead', 'Design', 'Remote', 'Full-time', 'Active', 168000],
  ['Grace Liu', 'Motion Designer', 'Design', 'London', 'Part-time', 'Active', 81000],
  ['Owen Patel', 'Account Executive', 'Sales', 'Austin', 'Full-time', 'Active', 118000],
  ['Rosa Delgado', 'Sales Director', 'Sales', 'New York', 'Full-time', 'Active', 189000],
  ['Ethan Brooks', 'Sales Development Rep', 'Sales', 'Remote', 'Full-time', 'Onboarding', 64000],
  ['Nadia Haddad', 'Growth Marketing Manager', 'Marketing', 'San Francisco', 'Full-time', 'Active', 139000],
  ['Jonah Pierce', 'Content Strategist', 'Marketing', 'Remote', 'Contractor', 'Active', 88000],
  ['Mei Tanaka', 'Brand Manager', 'Marketing', 'London', 'Full-time', 'On leave', 127000],
  ['Victor Ruiz', 'Financial Analyst', 'Finance', 'Austin', 'Full-time', 'Active', 124000],
  ['Chloe Dubois', 'Controller', 'Finance', 'London', 'Full-time', 'Active', 158000],
  ['Samir Khan', 'Payroll Specialist', 'Finance', 'New York', 'Full-time', 'Active', 92000],
  ['Imani Brooks', 'Recruiting Lead', 'People Ops', 'San Francisco', 'Full-time', 'Active', 146000],
  ['Felix Warner', 'HR Business Partner', 'People Ops', 'Remote', 'Full-time', 'Active', 131000],
  ['Aiko Sato', 'People Coordinator', 'People Ops', 'Austin', 'Part-time', 'Active', 58000],
  ['Ravi Menon', 'Support Lead', 'Support', 'Remote', 'Full-time', 'Active', 95000],
  ['Zoe Mitchell', 'Support Specialist', 'Support', 'New York', 'Full-time', 'Active', 61000],
  ['Kofi Mensah', 'Support Specialist', 'Support', 'London', 'Full-time', 'Onboarding', 59000],
  ['Ines Moreau', 'Technical Writer', 'Support', 'Remote', 'Contractor', 'Active', 84000],
];

export const SEED_EMPLOYEES: Employee[] = ROSTER.map(
  ([name, role, department, location, employmentType, status, salary], index) => ({
    id: `emp-${String(index + 1).padStart(2, '0')}`,
    name,
    email: `${name.toLowerCase().replace(' ', '.')}@${EMAIL_DOMAIN}`,
    role,
    department,
    location,
    employmentType,
    status,
    startDate: `${2019 + (index % 7)}-${String((index % 9) + 1).padStart(2, '0')}-15`,
    salary,
  }),
);

export const SEED_REQUESTS: LeaveRequest[] = [
  { id: 'lr-01', employeeId: 'emp-03', type: 'Vacation', start: '2026-12-02', end: '2026-12-11', status: 'approved', note: 'Family trip to Lisbon.' },
  { id: 'lr-02', employeeId: 'emp-15', type: 'Vacation', start: '2026-12-05', end: '2026-12-12', status: 'approved', note: 'Pre-planned holiday.' },
  { id: 'lr-03', employeeId: 'emp-07', type: 'Vacation', start: '2026-12-21', end: '2026-12-31', status: 'pending', note: 'Year-end break.' },
  { id: 'lr-04', employeeId: 'emp-10', type: 'Sick', start: '2026-12-08', end: '2026-12-08', status: 'pending', note: 'Medical appointment.' },
  { id: 'lr-05', employeeId: 'emp-02', type: 'Vacation', start: '2026-12-18', end: '2027-01-02', status: 'pending', note: 'Holiday travel.' },
  { id: 'lr-06', employeeId: 'emp-25', type: 'Unpaid', start: '2026-12-14', end: '2026-12-18', status: 'pending', note: 'Personal project.' },
  { id: 'lr-07', employeeId: 'emp-22', type: 'Vacation', start: '2026-11-23', end: '2026-11-27', status: 'approved', note: 'Thanksgiving week.' },
  { id: 'lr-08', employeeId: 'emp-16', type: 'Vacation', start: '2026-12-10', end: '2026-12-11', status: 'declined', note: 'Overlaps quarter close.' },
  { id: 'lr-09', employeeId: 'emp-09', type: 'Sick', start: '2026-12-03', end: '2026-12-04', status: 'approved', note: 'Flu recovery.' },
  { id: 'lr-10', employeeId: 'emp-20', type: 'Parental', start: '2027-01-04', end: '2027-03-05', status: 'pending', note: 'Parental leave, planned.' },
  { id: 'lr-11', employeeId: 'emp-23', type: 'Vacation', start: '2026-12-24', end: '2026-12-31', status: 'approved', note: 'Holiday break.' },
];

const SALARY_PERIODS_PER_YEAR = 24;
const BENEFITS_RATE = 0.05;
const TAX_WITHHOLDING_RATE = 0.22;

const perPeriod = (annual: number): number => Math.round(annual / SALARY_PERIODS_PER_YEAR);
const sumBy = (items: Employee[]): number => items.reduce((total, e) => total + perPeriod(e.salary), 0);

function buildPayLines(employees: Employee[]): PayLine[] {
  const salaried = employees.filter((e) => e.employmentType !== 'Contractor');
  const contractors = employees.filter((e) => e.employmentType === 'Contractor');

  const salaryLines: PayLine[] = DEPARTMENTS.map((department) => ({
    id: `sal-${department.toLowerCase().replace(/\s+/g, '-')}`,
    label: `${department} salaries`,
    category: 'Salaries',
    amount: sumBy(salaried.filter((e) => e.department === department)),
    status: department === 'Sales' ? 'Needs review' : 'Ready',
  }));

  const grossSalaries = salaryLines.reduce((total, line) => total + line.amount, 0);

  return [
    ...salaryLines,
    {
      id: 'contractors',
      label: 'Contractor payments',
      category: 'Contractors',
      amount: sumBy(contractors),
      status: 'Held',
    },
    {
      id: 'benefits',
      label: 'Benefits deductions',
      category: 'Deductions',
      amount: -Math.round(grossSalaries * BENEFITS_RATE),
      status: 'Ready',
    },
    {
      id: 'tax',
      label: 'Income tax withholding',
      category: 'Deductions',
      amount: -Math.round(grossSalaries * TAX_WITHHOLDING_RATE),
      status: 'Ready',
    },
    {
      id: 'reimbursements',
      label: 'Travel reimbursements',
      category: 'Reimbursements',
      amount: 4250,
      status: 'Needs review',
    },
  ];
}

export const SEED_PAY_RUN: PayRun = {
  periodStart: '2026-12-01',
  periodEnd: '2026-12-15',
  payDate: '2026-12-18',
  status: 'Scheduled',
  lines: buildPayLines(SEED_EMPLOYEES),
};

export const SEED_SETTINGS: CompanySettings = {
  name: 'Northwind Labs',
  legalName: 'Northwind Labs, Inc.',
  address: '500 Howard Street, San Francisco, CA 94105',
  timezone: 'America/Los_Angeles',
  payFrequency: 'Semi-monthly',
};

export const SEED_PERMISSIONS: PermissionMatrix = {
  Owner: {
    'View payroll': true,
    'Approve time off': true,
    'Manage employees': true,
    'Edit company settings': true,
  },
  Admin: {
    'View payroll': true,
    'Approve time off': true,
    'Manage employees': true,
    'Edit company settings': true,
  },
  Manager: {
    'View payroll': false,
    'Approve time off': true,
    'Manage employees': false,
    'Edit company settings': false,
  },
  Employee: {
    'View payroll': false,
    'Approve time off': false,
    'Manage employees': false,
    'Edit company settings': false,
  },
};
