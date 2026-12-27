import { AlertCircle } from 'lucide-react';
import {
  useId,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';

interface BaseFieldProps {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
}

const CONTROL_BASE_CLASS =
  'block w-full rounded-lg border bg-kle-white px-3.5 py-2.5 text-sm text-kle-slate transition-colors duration-150 placeholder:text-slate-400 disabled:cursor-not-allowed disabled:bg-kle-soft-grey disabled:text-kle-muted';

function FieldMessages({
  hintId,
  errorId,
  hint,
  error,
}: {
  hintId: string;
  errorId: string;
  hint?: string;
  error?: string;
}) {
  return (
    <>
      {hint && !error && (
        <p id={hintId} className="mt-1.5 text-xs text-kle-muted">
          {hint}
        </p>
      )}
      {error && (
        <p
          id={errorId}
          role="alert"
          className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-kle-error-text"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </>
  );
}

export interface TextInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'required'>,
    BaseFieldProps {}

export function TextInput({
  label,
  hint,
  error,
  required,
  id,
  className = '',
  ...rest
}: TextInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  return (
    <div className="w-full">
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-kle-navy">
        {label}
        {required && (
          <span className="ml-1 text-kle-error-text" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <input
        id={inputId}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy}
        className={[
          CONTROL_BASE_CLASS,
          'min-h-[42px]',
          error ? 'border-red-600' : 'border-kle-border hover:border-kle-navy/50',
          className,
        ].join(' ')}
        {...rest}
      />
      <FieldMessages hintId={hintId} errorId={errorId} hint={hint} error={error} />
    </div>
  );
}

export interface TextAreaProps
  extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'required'>,
    BaseFieldProps {}

export function TextArea({
  label,
  hint,
  error,
  required,
  id,
  rows = 4,
  className = '',
  ...rest
}: TextAreaProps) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const hintId = `${textareaId}-hint`;
  const errorId = `${textareaId}-error`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  return (
    <div className="w-full">
      <label htmlFor={textareaId} className="mb-1.5 block text-sm font-medium text-kle-navy">
        {label}
        {required && (
          <span className="ml-1 text-kle-error-text" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <textarea
        id={textareaId}
        rows={rows}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy}
        className={[
          CONTROL_BASE_CLASS,
          error ? 'border-red-600' : 'border-kle-border hover:border-kle-navy/50',
          className,
        ].join(' ')}
        {...rest}
      />
      <FieldMessages hintId={hintId} errorId={errorId} hint={hint} error={error} />
    </div>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectFieldProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'required'>,
    BaseFieldProps {
  options: readonly SelectOption[];
  placeholder?: string;
}

export function SelectField({
  label,
  hint,
  error,
  required,
  options,
  placeholder,
  id,
  className = '',
  ...rest
}: SelectFieldProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const hintId = `${selectId}-hint`;
  const errorId = `${selectId}-error`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  return (
    <div className="w-full">
      <label htmlFor={selectId} className="mb-1.5 block text-sm font-medium text-kle-navy">
        {label}
        {required && (
          <span className="ml-1 text-kle-error-text" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <select
        id={selectId}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy}
        className={[
          CONTROL_BASE_CLASS,
          'min-h-[42px]',
          error ? 'border-red-600' : 'border-kle-border hover:border-kle-navy/50',
          className,
        ].join(' ')}
        {...rest}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
      <FieldMessages hintId={hintId} errorId={errorId} hint={hint} error={error} />
    </div>
  );
}

export interface CheckboxFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'required'>,
    BaseFieldProps {}

export function CheckboxField({
  label,
  hint,
  error,
  required,
  id,
  className = '',
  ...rest
}: CheckboxFieldProps) {
  const generatedId = useId();
  const checkboxId = id ?? generatedId;
  const hintId = `${checkboxId}-hint`;
  const errorId = `${checkboxId}-error`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  return (
    <div className="w-full">
      <label
        htmlFor={checkboxId}
        className="flex cursor-pointer items-start gap-2.5 text-sm text-kle-slate"
      >
        <input
          id={checkboxId}
          type="checkbox"
          required={required}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          className={`mt-0.5 h-4 w-4 shrink-0 rounded border-kle-border text-kle-navy accent-kle-navy ${className}`}
          {...rest}
        />
        <span className="font-medium text-kle-navy">
          {label}
          {required && (
            <span className="ml-1 text-kle-error-text" aria-hidden="true">
              *
            </span>
          )}
        </span>
      </label>
      <div className="pl-6">
        <FieldMessages hintId={hintId} errorId={errorId} hint={hint} error={error} />
      </div>
    </div>
  );
}
