export const DEPARTMENTS = [
  'Engineering',
  'Design',
  'Sales',
  'Marketing',
  'Finance',
  'People Ops',
  'Support',
] as const;
export type Department = (typeof DEPARTMENTS)[number];

export const LOCATIONS = ['San Francisco', 'New York', 'Austin', 'London', 'Remote'] as const;
export type Location = (typeof LOCATIONS)[number];

export const EMPLOYMENT_TYPES = ['Full-time', 'Part-time', 'Contractor'] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export type EmployeeStatus = 'Active' | 'On leave' | 'Onboarding';

export interface Employee {
  id: string;
  name: string;
  email: string;
  role: string;
  department: Department;
  location: Location;
  employmentType: EmploymentType;
  status: EmployeeStatus;
  startDate: string;
  salary: number;
}

export type NewEmployeeInput = {
  name: string;
  email: string;
  department: Department;
  employmentType: EmploymentType;
};

export const LEAVE_TYPES = ['Vacation', 'Sick', 'Parental', 'Unpaid'] as const;
export type LeaveType = (typeof LEAVE_TYPES)[number];

export type RequestStatus = 'pending' | 'approved' | 'declined';

export interface LeaveRequest {
  id: string;
  employeeId: string;
  type: LeaveType;
  start: string;
  end: string;
  status: RequestStatus;
  note: string;
}

export type PayCategory = 'Salaries' | 'Contractors' | 'Deductions' | 'Reimbursements';
export type PayLineStatus = 'Ready' | 'Needs review' | 'Held';
export type PayRunStatus = 'Draft' | 'Scheduled' | 'Approved';

export interface PayLine {
  id: string;
  label: string;
  category: PayCategory;
  amount: number;
  status: PayLineStatus;
}

export interface PayRun {
  periodStart: string;
  periodEnd: string;
  payDate: string;
  status: PayRunStatus;
  lines: PayLine[];
}

export const PAY_FREQUENCIES = ['Weekly', 'Biweekly', 'Semi-monthly', 'Monthly'] as const;
export type PayFrequency = (typeof PAY_FREQUENCIES)[number];

export interface CompanySettings {
  name: string;
  legalName: string;
  address: string;
  timezone: string;
  payFrequency: PayFrequency;
}

export const ROLES = ['Owner', 'Admin', 'Manager', 'Employee'] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  'View payroll',
  'Approve time off',
  'Manage employees',
  'Edit company settings',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export type PermissionMatrix = Record<Role, Record<Permission, boolean>>;
