import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { Category, NewTicketInput, Priority } from "../lib/types";

const PRIORITIES: Priority[] = ["Urgent", "High", "Normal", "Low"];
const CATEGORIES: Category[] = ["Billing", "Technical", "Account", "Feature request", "Integration"];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface NewTicketModalProps {
  onClose: () => void;
  onCreate: (input: NewTicketInput) => void;
}

interface FormErrors {
  subject?: string;
  customerEmail?: string;
}

export function NewTicketModal({ onClose, onCreate }: NewTicketModalProps) {
  const [subject, setSubject] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [priority, setPriority] = useState<Priority>("Normal");
  const [category, setCategory] = useState<Category>("Technical");
  const [errors, setErrors] = useState<FormErrors>({});
  const subjectRef = useRef<HTMLInputElement>(null);
  const titleId = useId();

  useEffect(() => {
    subjectRef.current?.focus();
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: FormErrors = {};
    if (subject.trim().length < 5) {
      next.subject = "Enter a subject of at least 5 characters.";
    }
    if (!EMAIL_PATTERN.test(customerEmail.trim())) {
      next.customerEmail = "Enter a valid customer email address.";
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    onCreate({
      subject: subject.trim(),
      customerEmail: customerEmail.trim().toLowerCase(),
      priority,
      category,
    });
  }

  return (
    <div
      className="modal-wrap"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
        <form
          className="card modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          noValidate
          onSubmit={handleSubmit}
        >
          <header>
            <h2 id={titleId} style={{ fontSize: 18 }}>
              New ticket
            </h2>
            <p className="muted" style={{ fontSize: 13 }}>
              Open a ticket on behalf of a customer. The SLA timer starts at creation.
            </p>
          </header>

          <div className="form-grid">
            <div className="field span-2">
              <label htmlFor="new-ticket-subject">Subject</label>
              <input
                id="new-ticket-subject"
                ref={subjectRef}
                className="input"
                placeholder="Example: Invoice shows duplicate seat charge"
                maxLength={120}
                value={subject}
                aria-invalid={Boolean(errors.subject)}
                aria-describedby={errors.subject ? "new-ticket-subject-error" : undefined}
                onChange={(event) => setSubject(event.target.value)}
              />
              {errors.subject && (
                <span id="new-ticket-subject-error" className="error-text">
                  {errors.subject}
                </span>
              )}
            </div>

            <div className="field span-2">
              <label htmlFor="new-ticket-email">Customer email</label>
              <input
                id="new-ticket-email"
                className="input"
                type="email"
                autoComplete="off"
                placeholder="name@company.com"
                value={customerEmail}
                aria-invalid={Boolean(errors.customerEmail)}
                aria-describedby={errors.customerEmail ? "new-ticket-email-error" : undefined}
                onChange={(event) => setCustomerEmail(event.target.value)}
              />
              {errors.customerEmail && (
                <span id="new-ticket-email-error" className="error-text">
                  {errors.customerEmail}
                </span>
              )}
            </div>

            <div className="field">
              <label htmlFor="new-ticket-priority">Priority</label>
              <select
                id="new-ticket-priority"
                className="select"
                value={priority}
                onChange={(event) => setPriority(event.target.value as Priority)}
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="new-ticket-category">Category</label>
              <select
                id="new-ticket-category"
                className="select"
                value={category}
                onChange={(event) => setCategory(event.target.value as Category)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Create ticket
            </button>
          </div>
        </form>
    </div>
  );
}
