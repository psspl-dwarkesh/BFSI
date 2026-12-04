import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { Icon } from './Icon';
import { cx } from './cx';

/*
 * Form primitives. Every control can render its own label/hint/error (pass `label`), wiring
 * aria-describedby and aria-invalid automatically. Give each control an `id` or a `name`
 * (the id defaults to `f-<name>`).
 */

export const fieldIds = (id: string) => ({ hint: `${id}-hint`, error: `${id}-error` });

function controlId(id: string | undefined, name: string | undefined): string {
  return id ?? (name ? `f-${name}` : 'f-field');
}

function describedBy(id: string, hint: unknown, error: unknown, extra?: string) {
  const ids = [extra, hint ? fieldIds(id).hint : null, error ? fieldIds(id).error : null].filter(Boolean);
  return ids.length ? ids.join(' ') : undefined;
}

export interface FieldProps {
  /** Id of the control this field labels. */
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  /** Show "Optional" after the label (preferred over marking required fields). */
  optional?: boolean;
  /** Visually hide the label (it stays for screen readers). */
  labelHidden?: boolean;
  /** Labels for the Required/Optional markers (localise). */
  markers?: { required?: string; optional?: string };
  children: ReactNode;
  className?: string;
}

/** Label + hint + control + error, stacked. */
export function Field({ id, label, hint, error, required, optional, labelHidden, markers, children, className }: FieldProps) {
  const ids = fieldIds(id);
  return (
    <div className={cx('ui-field', error ? 'ui-field--invalid' : null, className)}>
      <label htmlFor={id} className={cx('ui-field__label', labelHidden && 'visually-hidden')}>
        {label}
        {optional ? <span className="ui-field__marker"> ({markers?.optional ?? 'Optional'})</span> : null}
        {required ? <span className="ui-field__marker ui-field__marker--required" aria-hidden="true"> *</span> : null}
      </label>
      {hint ? <p id={ids.hint} className="ui-field__hint">{hint}</p> : null}
      {children}
      {error ? <FormFieldError id={ids.error}>{error}</FormFieldError> : null}
    </div>
  );
}

function FormFieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="ui-field__error">
      <Icon name="alert-circle" size={16} />
      <span>{children}</span>
    </p>
  );
}

interface FieldLabelProps {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  optional?: boolean;
  labelHidden?: boolean;
  fieldClassName?: string;
}

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'>, FieldLabelProps {
  /** Leading adornment, e.g. "₹" or an icon. */
  prefix?: ReactNode;
  /** Trailing adornment, e.g. "days". */
  suffix?: ReactNode;
}

export function Input({ id, name, label, hint, error, optional, labelHidden, fieldClassName, prefix, suffix, className, required, ...rest }: InputProps) {
  const cid = controlId(id, name);
  const control = (
    <input
      {...rest}
      id={cid}
      name={name}
      required={required}
      aria-invalid={error ? true : rest['aria-invalid']}
      aria-describedby={describedBy(cid, hint && label, error && label, rest['aria-describedby'])}
      className={cx('ui-input', className)}
    />
  );
  const adorned =
    prefix || suffix ? (
      <div className="ui-input-group">
        {prefix ? <span className="ui-input-group__affix" aria-hidden="true">{prefix}</span> : null}
        {control}
        {suffix ? <span className="ui-input-group__affix" aria-hidden="true">{suffix}</span> : null}
      </div>
    ) : (
      control
    );
  if (!label) return adorned;
  return (
    <Field id={cid} label={label} hint={hint} error={error} optional={optional} required={required} labelHidden={labelHidden} className={fieldClassName}>
      {adorned}
    </Field>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement>, FieldLabelProps {
  options?: SelectOption[];
  /** First, empty option text, e.g. "Choose a reason". */
  placeholder?: string;
}

export function Select({ id, name, label, hint, error, optional, labelHidden, fieldClassName, options, placeholder, className, children, required, ...rest }: SelectProps) {
  const cid = controlId(id, name);
  const control = (
    <div className="ui-select">
      <select
        {...rest}
        id={cid}
        name={name}
        required={required}
        aria-invalid={error ? true : rest['aria-invalid']}
        aria-describedby={describedBy(cid, hint && label, error && label, rest['aria-describedby'])}
        className={cx('ui-input', 'ui-select__control', className)}
      >
        {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
        {options?.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
        {children}
      </select>
      <Icon name="chevron-down" size={16} className="ui-select__chevron" />
    </div>
  );
  if (!label) return control;
  return (
    <Field id={cid} label={label} hint={hint} error={error} optional={optional} required={required} labelHidden={labelHidden} className={fieldClassName}>
      {control}
    </Field>
  );
}

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement>, FieldLabelProps {}

export function Textarea({ id, name, label, hint, error, optional, labelHidden, fieldClassName, className, rows = 4, required, ...rest }: TextareaProps) {
  const cid = controlId(id, name);
  const control = (
    <textarea
      {...rest}
      id={cid}
      name={name}
      rows={rows}
      required={required}
      aria-invalid={error ? true : rest['aria-invalid']}
      aria-describedby={describedBy(cid, hint && label, error && label, rest['aria-describedby'])}
      className={cx('ui-input', 'ui-textarea', className)}
    />
  );
  if (!label) return control;
  return (
    <Field id={cid} label={label} hint={hint} error={error} optional={optional} required={required} labelHidden={labelHidden} className={fieldClassName}>
      {control}
    </Field>
  );
}

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
}

/** Checkbox with its label to the right; the whole row is a 24px+ target. */
export function Checkbox({ id, name, label, hint, error, className, ...rest }: CheckboxProps) {
  const cid = controlId(id, name);
  return (
    <div className={cx('ui-check', error ? 'ui-check--invalid' : null, className)}>
      <input
        {...rest}
        type="checkbox"
        id={cid}
        name={name}
        className="ui-check__input"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(cid, hint, error)}
      />
      <span className="ui-check__text">
        <label htmlFor={cid} className="ui-check__label">{label}</label>
        {hint ? <span id={fieldIds(cid).hint} className="ui-field__hint">{hint}</span> : null}
        {error ? <FormFieldError id={fieldIds(cid).error}>{error}</FormFieldError> : null}
      </span>
    </div>
  );
}

export interface RadioOption {
  value: string;
  label: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
}

export interface RadioGroupProps {
  name: string;
  legend: ReactNode;
  options: RadioOption[];
  defaultValue?: string;
  value?: string;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  /** Options side by side on wide screens. */
  inline?: boolean;
  /** Bordered, card-like options (good for plan / add-on pickers). */
  cards?: boolean;
  id?: string;
  className?: string;
}

/** Fieldset + legend radio group. */
export function RadioGroup({ name, legend, options, defaultValue, value, hint, error, required, inline, cards, id, className }: RadioGroupProps) {
  const gid = id ?? `rg-${name}`;
  const ids = fieldIds(gid);
  return (
    <fieldset
      className={cx('ui-radios', inline && 'ui-radios--inline', cards && 'ui-radios--cards', error ? 'ui-field--invalid' : null, className)}
      aria-describedby={describedBy(gid, hint, error)}
    >
      <legend className="ui-field__label">{legend}</legend>
      {hint ? <p id={ids.hint} className="ui-field__hint">{hint}</p> : null}
      <div className="ui-radios__options">
        {options.map((o) => {
          const oid = `${gid}-${o.value}`;
          return (
            <div key={o.value} className="ui-check ui-radio">
              <input
                type="radio"
                id={oid}
                name={name}
                value={o.value}
                defaultChecked={value === undefined ? defaultValue === o.value : undefined}
                checked={value !== undefined ? value === o.value : undefined}
                readOnly={value !== undefined ? true : undefined}
                disabled={o.disabled}
                required={required}
                className="ui-check__input"
                aria-describedby={o.hint ? `${oid}-hint` : undefined}
              />
              <span className="ui-check__text">
                <label htmlFor={oid} className="ui-check__label">{o.label}</label>
                {o.hint ? <span id={`${oid}-hint`} className="ui-field__hint">{o.hint}</span> : null}
              </span>
            </div>
          );
        })}
      </div>
      {error ? <FormFieldError id={ids.error}>{error}</FormFieldError> : null}
    </fieldset>
  );
}

export interface FormErrorProps {
  /** Summary heading: "Please fix 2 things before you continue". */
  title?: ReactNode;
  /** Field errors as links to the fields: [{ href: '#f-mobile', message: 'Enter a 10-digit mobile number' }]. */
  errors?: Array<{ href?: string; message: ReactNode }>;
  children?: ReactNode;
  id?: string;
}

/** Error summary at the top of a form. Rendered after a failed submit; announced assertively. */
export function FormError({ title, errors, children, id }: FormErrorProps) {
  return (
    <div className="ui-form-error" role="alert" id={id} tabIndex={-1}>
      <Icon name="alert" size={20} className="ui-form-error__icon" />
      <div>
        {title ? <p className="ui-form-error__title">{title}</p> : null}
        {children}
        {errors && errors.length > 0 ? (
          <ul>
            {errors.map((e, i) => (
              <li key={i}>{e.href ? <a href={e.href}>{e.message}</a> : e.message}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

/** Standalone hint text (when not using Field). */
export function FormHint({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className="ui-field__hint">
      {children}
    </p>
  );
}

/** Form layout: stacked fields with consistent rhythm and an actions row. */
export function FormActions({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('ui-form-actions', className)}>{children}</div>;
}
