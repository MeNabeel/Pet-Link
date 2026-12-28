import React from 'react';
import { Check } from 'lucide-react';
import { evaluatePasswordStrength } from '../utils/passwordPolicy';
import './PasswordStrengthMeter.css';

export default function PasswordStrengthMeter({ password = '', compact = false }) {
  const { checks, level, label, tone } = evaluatePasswordStrength(password);

  const rules = [
    { key: 'minLength', label: '8+ chars', ok: checks.minLength },
    { key: 'hasUpper', label: 'A-Z', ok: checks.hasUpper },
    { key: 'hasLower', label: 'a-z', ok: checks.hasLower },
    { key: 'hasNumber', label: '0-9', ok: checks.hasNumber },
    { key: 'hasSpecial', label: '!@#', ok: checks.hasSpecial }
  ];

  return (
    <div className={`pwd-meter-wrap ${compact ? 'compact' : ''}`}>
      <div className="pwd-meter-top">
        <div className="pwd-bars" aria-hidden="true">
          {[1, 2, 3, 4].map((seg) => (
            <span
              key={seg}
              className={`pwd-bar-seg ${level >= seg ? `active ${tone}` : ''}`}
            />
          ))}
        </div>
        <span className={`pwd-strength-label ${tone}`}>
          {password ? label : 'Strong required'}
        </span>
      </div>

      <div className="pwd-rule-pills">
        {rules.map((r) => (
          <span key={r.key} className={`pwd-rule-pill ${r.ok ? 'met' : ''}`}>
            {r.ok && <Check size={10} strokeWidth={3} />}
            <span>{r.label}</span>
          </span>
        ))}
        {password && !checks.noSpaces && (
          <span className="pwd-rule-pill err">No spaces</span>
        )}
      </div>
    </div>
  );
}
