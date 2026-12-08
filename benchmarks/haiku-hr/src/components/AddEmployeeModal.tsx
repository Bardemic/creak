import { useState, type FormEvent } from 'react';
import { DEPARTMENTS, EMPLOYMENT_TYPES, type Department, type EmploymentType, type NewEmployeeInput } from '../types';
import { Modal } from './ui';

interface AddEmployeeModalProps {
  existingEmails: string[];
  onClose: () => void;
  onCreate: (input: NewEmployeeInput) => void;
}

type FormState = {
  name: string;
  email: string;
  department: Department | '';
  employmentType: EmploymentType | '';
};

type FormErrors = Partial<Record<keyof FormState, string>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const INITIAL_STATE: FormState = { name: '', email: '', department: '', employmentType: '' };

export default function AddEmployeeModal({ existingEmails, onClose, onCreate }: AddEmployeeModalProps) {
  const [form, setForm] = useState<FormState>(INITIAL_STATE);
  const [errors, setErrors] = useState<FormErrors>({});

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const validate = (state: FormState): FormErrors => {
    const next: FormErrors = {};
    if (!state.name.trim()) next.name = 'Enter a full name.';
    if (!state.email.trim()) {
      next.email = 'Enter a work email.';
    } else if (!EMAIL_PATTERN.test(state.email.trim())) {
      next.email = 'Enter a valid email address.';
    } else if (existingEmails.includes(state.email.trim().toLowerCase())) {
      next.email = 'This email already belongs to an employee.';
    }
    if (!state.department) next.department = 'Select a department.';
    if (!state.employmentType) next.employmentType = 'Select an employment type.';
    return next;
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length > 0 || !form.department || !form.employmentType) return;
    onCreate({
      name: form.name.trim(),
      email: form.email.trim().toLowerCase(),
      department: form.department,
      employmentType: form.employmentType,
    });
  };

  return (
    <Modal
      title="Add employee"
      description="Create a profile. You can complete role and pay details later."
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="add-employee-form" className="btn btn-primary">
            Add employee
          </button>
        </>
      }
    >
      <form id="add-employee-form" className="form-stack" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="emp-name">Full name</label>
          <input
            id="emp-name"
            className="input"
            autoComplete="off"
            autoFocus
            value={form.name}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'emp-name-error' : undefined}
            onChange={(event) => update('name', event.target.value)}
          />
          {errors.name && (
            <p id="emp-name-error" className="field-error">
              {errors.name}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="emp-email">Work email</label>
          <input
            id="emp-email"
            type="email"
            className="input"
            autoComplete="off"
            value={form.email}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'emp-email-error' : undefined}
            onChange={(event) => update('email', event.target.value)}
          />
          {errors.email && (
            <p id="emp-email-error" className="field-error">
              {errors.email}
            </p>
          )}
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="emp-department">Department</label>
            <select
              id="emp-department"
              className="select"
              value={form.department}
              aria-invalid={Boolean(errors.department)}
              aria-describedby={errors.department ? 'emp-department-error' : undefined}
              onChange={(event) => update('department', event.target.value as Department | '')}
            >
              <option value="">Select a department</option>
              {DEPARTMENTS.map((department) => (
                <option key={department} value={department}>
                  {department}
                </option>
              ))}
            </select>
            {errors.department && (
              <p id="emp-department-error" className="field-error">
                {errors.department}
              </p>
            )}
          </div>

          <div className="field">
            <label htmlFor="emp-type">Employment type</label>
            <select
              id="emp-type"
              className="select"
              value={form.employmentType}
              aria-invalid={Boolean(errors.employmentType)}
              aria-describedby={errors.employmentType ? 'emp-type-error' : undefined}
              onChange={(event) => update('employmentType', event.target.value as EmploymentType | '')}
            >
              <option value="">Select a type</option>
              {EMPLOYMENT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
            {errors.employmentType && (
              <p id="emp-type-error" className="field-error">
                {errors.employmentType}
              </p>
            )}
          </div>
        </div>
      </form>
    </Modal>
  );
}
