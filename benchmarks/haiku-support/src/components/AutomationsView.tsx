import { useState } from "react";
import { AUTOMATIONS } from "../lib/seed";
import type { AutomationRule } from "../lib/types";

export function AutomationsView() {
  const [rules, setRules] = useState<AutomationRule[]>(AUTOMATIONS);
  const enabledCount = rules.filter((rule) => rule.enabled).length;

  function toggleRule(id: string) {
    setRules((current) =>
      current.map((rule) => (rule.id === id ? { ...rule, enabled: !rule.enabled } : rule)),
    );
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h2>SLA routing rules</h2>
          <p className="muted">
            {enabledCount} of {rules.length} rules active. Rules run in the order shown.
          </p>
        </div>
      </div>

      <section className="card" aria-label="Automation rules">
        {rules.map((rule) => (
          <article key={rule.id} className="rule">
            <div>
              <h4>{rule.name}</h4>
              <div className="muted" style={{ fontSize: 13 }}>
                Trigger: {rule.trigger}
              </div>

              <div className="chips" aria-label="Conditions">
                {rule.conditions.map((condition) => (
                  <span key={condition} className="chip">
                    If {condition}
                  </span>
                ))}
              </div>

              <p className="rule-flow">
                <strong>Then:</strong> {rule.action}
              </p>
            </div>

            <div className="toggle-row">
              <span id={`${rule.id}-label`}>{rule.enabled ? "Enabled" : "Disabled"}</span>
              <button
                type="button"
                role="switch"
                className="toggle"
                aria-checked={rule.enabled}
                aria-labelledby={`${rule.id}-label`}
                onClick={() => toggleRule(rule.id)}
              />
            </div>
          </article>
        ))}
      </section>
    </>
  );
}
