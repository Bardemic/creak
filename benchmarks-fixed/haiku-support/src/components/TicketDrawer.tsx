import { useEffect, useState } from "react";
import { AGENTS } from "../lib/seed";
import { formatDateTime, formatDuration } from "../lib/format";
import type { Ticket, TicketStatus } from "../lib/types";
import { PriorityBadge, SlaText, StatusBadge } from "./Badges";
import { CloseIcon } from "./Icons";

const MAX_REPLY_LENGTH = 2000;

interface TicketDrawerProps {
  ticket: Ticket;
  targetMinutes: number;
  onClose: () => void;
  onUpdate: (patch: Partial<Ticket>) => void;
  onReply: (body: string) => void;
}

export function TicketDrawer({ ticket, targetMinutes, onClose, onUpdate, onReply }: TicketDrawerProps) {
  const [draft, setDraft] = useState("");

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  // Clear the composer when the user opens a different ticket.
  useEffect(() => {
    setDraft("");
  }, [ticket.id]);

  const trimmed = draft.trim();
  const isSolved = ticket.status === "Solved";

  function sendReply() {
    if (!trimmed) return;
    onReply(trimmed);
    setDraft("");
  }

  function nextStatus(): TicketStatus {
    return isSolved ? "Open" : "Solved";
  }

  return (
    <>
      <div className="overlay" onClick={onClose} aria-hidden="true" />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
        <header className="drawer-head">
          <div>
            <div className="row-head" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <span className="mono muted">{ticket.id}</span>
              <StatusBadge status={ticket.status} />
              <PriorityBadge priority={ticket.priority} />
            </div>
            <h3 id="drawer-title">{ticket.subject}</h3>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close ticket details" autoFocus>
            <CloseIcon />
          </button>
        </header>

        <div className="drawer-body">
          <dl className="meta-grid">
            <div>
              <dt>Customer</dt>
              <dd className="truncate" title={ticket.customerEmail}>{ticket.customerEmail}</dd>
            </div>
            <div>
              <dt>Category</dt>
              <dd>{ticket.category}</dd>
            </div>
            <div>
              <dt>Assignee</dt>
              <dd>
                <select
                  aria-label="Assign ticket"
                  className="select"
                  value={ticket.assignee}
                  onChange={(event) => onUpdate({ assignee: event.target.value })}
                >
                  <option value="Unassigned">Unassigned</option>
                  {AGENTS.filter((a) => a.role !== "Viewer").map((agent) => (
                    <option key={agent.id} value={agent.name}>
                      {agent.name}
                    </option>
                  ))}
                </select>
              </dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>{formatDateTime(ticket.createdAt)}</dd>
            </div>
            <div>
              <dt>First response SLA</dt>
              <dd>
                <SlaText
                  createdAt={ticket.createdAt}
                  slaDueAt={ticket.slaDueAt}
                  firstResponseMinutes={ticket.firstResponseMinutes}
                />
                <div className="muted" style={{ fontSize: 12 }}>
                  Target: {formatDuration(targetMinutes)}
                </div>
              </dd>
            </div>
            <div>
              <dt>CSAT</dt>
              <dd>{ticket.csat === null ? "No rating yet" : `${ticket.csat} / 5`}</dd>
            </div>
          </dl>

          <section aria-label="Conversation">
            <h4 className="section-title" style={{ marginBottom: 12 }}>
              Conversation
            </h4>
            <div className="thread">
              {ticket.messages.map((message) => (
                <article key={message.id} className={`message ${message.role}`}>
                  <div className="message-head">
                    <strong>{message.author}</strong>
                    <span>{formatDateTime(message.sentAt)}</span>
                  </div>
                  <p>{message.body}</p>
                </article>
              ))}
            </div>
          </section>

          <form
            className="composer"
            onSubmit={(event) => {
              event.preventDefault();
              sendReply();
            }}
          >
            <label htmlFor="reply-body" className="label">
              Reply to customer
            </label>
            <textarea
              id="reply-body"
              className="textarea"
              placeholder="Write a reply. Use plain language and state the next step."
              maxLength={MAX_REPLY_LENGTH}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  sendReply();
                }
              }}
            />
            <div className="composer-foot">
              <span className="muted" style={{ fontSize: 12 }}>
                {draft.length} / {MAX_REPLY_LENGTH} · Press Ctrl or Cmd + Enter to send
              </span>
              <button type="submit" className="btn btn-primary" disabled={!trimmed}>
                Send reply
              </button>
            </div>
          </form>
        </div>

        <footer className="drawer-foot">
          <span className="muted" style={{ fontSize: 12 }}>
            {ticket.messages.length} {ticket.messages.length === 1 ? "message" : "messages"}
          </span>
          <button
            type="button"
            className="btn"
            onClick={() => onUpdate({ status: nextStatus() })}
          >
            {isSolved ? "Reopen ticket" : "Mark as solved"}
          </button>
        </footer>
      </aside>
    </>
  );
}
