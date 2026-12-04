import React from 'react';
import { Check, Circle } from 'lucide-react';
import { evaluatePasswordStrength } from '../../utils/passwordPolicy';

interface PasswordStrengthMeterProps {
  password: string;
  email?: string;
  displayName?: string;
  compact?: boolean;
}

export const PasswordStrengthMeter: React.FC<PasswordStrengthMeterProps> = ({
  password,
  email,
  displayName,
  compact = false,
}) => {
  const result = evaluatePasswordStrength(password, { email, displayName });
  const filledSegments = password.length === 0 ? 0 : result.score + 1;

  return (
    <div className="space-y-2" data-testid="password-strength-meter">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[#4D515E] dark:text-[#858B96]">Password strength</span>
        <span
          data-testid="password-strength-label"
          className="font-mono font-semibold"
          style={{ color: password.length === 0 ? '#858B96' : result.color }}
        >
          {password.length === 0 ? 'Enter a password' : result.label}
        </span>
      </div>

      <div className="grid grid-cols-5 gap-1.5" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="h-1.5 rounded-full bg-[#DDD9CE] dark:bg-[#2F3542]"
            style={
              idx < filledSegments
                ? { backgroundColor: result.color }
                : undefined
            }
          />
        ))}
      </div>

      {!compact && (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] pt-0.5">
          {[
            { ok: result.checks.minLength, label: '8+ characters' },
            {
              ok: result.checks.hasUppercase && result.checks.hasLowercase,
              label: 'Upper & lowercase',
            },
            { ok: result.checks.hasNumber, label: 'At least 1 number' },
            { ok: result.checks.hasSymbol, label: 'Symbol (!@#$)' },
          ].map((item) => (
            <li
              key={item.label}
              className={`inline-flex items-center gap-1.5 ${
                item.ok
                  ? 'text-[#3D8B74] dark:text-[#71B8A4]'
                  : 'text-[#6A6E7A] dark:text-[#858B96]'
              }`}
            >
              {item.ok ? (
                <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
              ) : (
                <Circle className="w-2.5 h-2.5 shrink-0 opacity-50" aria-hidden="true" />
              )}
              <span>{item.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
