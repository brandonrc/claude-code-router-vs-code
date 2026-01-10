// Dynamic Form Component
// Renders forms based on preset schema definitions

import React, { useState, useEffect, useCallback } from 'react';
import type {
  RequiredInput,
  InputOption,
  DynamicOptions,
  Condition,
  Provider,
} from '../../core/types';

// =============================================================================
// Types
// =============================================================================

interface DynamicFormProps {
  schema: RequiredInput[];
  providers?: Provider[];
  initialValues?: Record<string, any>;
  onSubmit: (values: Record<string, any>) => void;
  onCancel: () => void;
  isSubmitting?: boolean;
  submitLabel?: string;
  cancelLabel?: string;
}

// =============================================================================
// Helper Functions
// =============================================================================

function evaluateCondition(
  condition: Condition,
  values: Record<string, any>
): boolean {
  const actualValue = values[condition.field];

  if (condition.operator === 'exists') {
    return actualValue !== undefined && actualValue !== null;
  }

  if (condition.operator === 'in') {
    return Array.isArray(condition.value) && condition.value.includes(actualValue);
  }

  if (condition.operator === 'nin') {
    return Array.isArray(condition.value) && !condition.value.includes(actualValue);
  }

  switch (condition.operator) {
    case 'eq':
      return actualValue === condition.value;
    case 'ne':
      return actualValue !== condition.value;
    case 'gt':
      return actualValue > condition.value;
    case 'lt':
      return actualValue < condition.value;
    case 'gte':
      return actualValue >= condition.value;
    case 'lte':
      return actualValue <= condition.value;
    default:
      return actualValue === condition.value;
  }
}

function shouldShowField(field: RequiredInput, values: Record<string, any>): boolean {
  if (!field.when) return true;
  const conditions = Array.isArray(field.when) ? field.when : [field.when];
  return conditions.every((c) => evaluateCondition(c, values));
}

function getOptions(
  field: RequiredInput,
  providers: Provider[],
  values: Record<string, any>
): InputOption[] {
  if (!field.options) return [];

  const options = field.options as any;

  if (Array.isArray(options)) {
    return options as InputOption[];
  }

  const dynamicOptions = options as DynamicOptions;

  if (dynamicOptions.source === 'providers') {
    return providers.map((p) => ({
      label: p.name,
      value: p.name,
      description: p.api_base_url,
    }));
  }

  if (dynamicOptions.source === 'models') {
    const providerField = dynamicOptions.providerField;
    if (!providerField) return [];

    const providerId = String(providerField).replace(/^{{(.+)}}$/, '$1');
    const selectedProvider = values[providerId];

    if (!selectedProvider) return [];

    const provider = providers.find((p) => p.name === selectedProvider);
    if (!provider?.models) return [];

    return provider.models.map((model) => ({
      label: model,
      value: model,
    }));
  }

  return [];
}

function validateField(
  field: RequiredInput,
  value: any
): string | null {
  const isEmpty =
    value === undefined ||
    value === null ||
    value === '' ||
    (Array.isArray(value) && value.length === 0);

  // Check required (for confirm type, false is a valid value)
  if (field.required !== false && isEmpty && field.type !== 'confirm') {
    return `${field.label || field.id} is required`;
  }

  // Type check for number
  if (field.type === 'number' && value !== '' && isNaN(Number(value))) {
    return `${field.label || field.id} must be a number`;
  }

  if (field.type === 'number' && !isEmpty) {
    const numValue = Number(value);
    if (field.min !== undefined && numValue < field.min) {
      return `${field.label || field.id} must be at least ${field.min}`;
    }
    if (field.max !== undefined && numValue > field.max) {
      return `${field.label || field.id} must be at most ${field.max}`;
    }
  }

  // Custom validator (regex string)
  if (field.validator && typeof field.validator === 'string' && value !== '') {
    const regex = new RegExp(field.validator);
    if (!regex.test(String(value))) {
      return `${field.label || field.id} has an invalid format`;
    }
  }

  return null;
}

// =============================================================================
// Field Components
// =============================================================================

interface FieldProps {
  field: RequiredInput;
  value: any;
  onChange: (value: any) => void;
  error?: string;
  disabled?: boolean;
  options?: InputOption[];
}

function TextField({ field, value, onChange, error, disabled }: FieldProps): React.ReactElement {
  return (
    <input
      id={`field-${field.id}`}
      type={field.type === 'password' ? 'password' : 'text'}
      className={`input ${error ? 'border-red-500' : ''}`}
      placeholder={field.placeholder}
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
    />
  );
}

function NumberField({ field, value, onChange, error, disabled }: FieldProps): React.ReactElement {
  return (
    <input
      id={`field-${field.id}`}
      type="number"
      className={`input ${error ? 'border-red-500' : ''}`}
      placeholder={field.placeholder}
      value={value || ''}
      onChange={(e) => onChange(Number(e.target.value))}
      min={field.min}
      max={field.max}
      disabled={disabled}
    />
  );
}

function SelectField({
  field,
  value,
  onChange,
  error,
  disabled,
  options = [],
}: FieldProps): React.ReactElement {
  return (
    <select
      id={`field-${field.id}`}
      className={`input ${error ? 'border-red-500' : ''}`}
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
    >
      <option value="">{field.placeholder || 'Select...'}</option>
      {options.map((opt) => (
        <option key={String(opt.value)} value={String(opt.value)} disabled={opt.disabled}>
          {opt.label}
          {opt.description && ` - ${opt.description}`}
        </option>
      ))}
    </select>
  );
}

function MultiselectField({
  field,
  value,
  onChange,
  disabled,
  options = [],
}: FieldProps): React.ReactElement {
  const selectedValues = Array.isArray(value) ? value : [];

  const handleChange = (optValue: any, checked: boolean) => {
    if (checked) {
      onChange([...selectedValues, optValue]);
    } else {
      onChange(selectedValues.filter((v) => v !== optValue));
    }
  };

  return (
    <div className="space-y-2">
      {options.map((opt) => (
        <div key={String(opt.value)} className="flex items-center gap-2">
          <input
            type="checkbox"
            id={`field-${field.id}-${opt.value}`}
            checked={selectedValues.includes(opt.value)}
            onChange={(e) => handleChange(opt.value, e.target.checked)}
            disabled={disabled || opt.disabled}
            className="rounded"
          />
          <label
            htmlFor={`field-${field.id}-${opt.value}`}
            className="text-sm cursor-pointer"
          >
            {opt.label}
            {opt.description && (
              <span className="opacity-60 ml-2">{opt.description}</span>
            )}
          </label>
        </div>
      ))}
    </div>
  );
}

function ConfirmField({ field, value, onChange, disabled }: FieldProps): React.ReactElement {
  return (
    <div className="flex items-center gap-2">
      <input
        type="checkbox"
        id={`field-${field.id}`}
        checked={value || false}
        onChange={(e) => onChange(e.target.checked)}
        disabled={disabled}
        className="rounded"
      />
      <label
        htmlFor={`field-${field.id}`}
        className="text-sm cursor-pointer"
      >
        {field.prompt || field.label}
      </label>
    </div>
  );
}

function EditorField({ field, value, onChange, error, disabled }: FieldProps): React.ReactElement {
  return (
    <textarea
      id={`field-${field.id}`}
      className={`input ${error ? 'border-red-500' : ''}`}
      placeholder={field.placeholder}
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      rows={field.rows || 5}
      disabled={disabled}
      style={{ fontFamily: 'var(--vscode-editor-font-family)' }}
    />
  );
}

// =============================================================================
// Main Component
// =============================================================================

export function DynamicForm({
  schema,
  providers = [],
  initialValues = {},
  onSubmit,
  onCancel,
  isSubmitting = false,
  submitLabel = 'Save',
  cancelLabel = 'Cancel',
}: DynamicFormProps): React.ReactElement {
  const [values, setValues] = useState<Record<string, any>>(initialValues);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [visibleFields, setVisibleFields] = useState<Set<string>>(new Set());

  // Update visible fields when values change
  useEffect(() => {
    const visible = new Set<string>();
    for (const field of schema) {
      if (shouldShowField(field, values)) {
        visible.add(field.id);
      }
    }
    setVisibleFields(visible);
  }, [values, schema]);

  // Initialize values from schema defaults
  useEffect(() => {
    const defaultValues: Record<string, any> = {};
    for (const field of schema) {
      if (field.defaultValue !== undefined && initialValues[field.id] === undefined) {
        defaultValues[field.id] = field.defaultValue;
      }
    }
    if (Object.keys(defaultValues).length > 0) {
      setValues((prev) => ({ ...defaultValues, ...prev }));
    }
  }, [schema, initialValues]);

  const updateValue = useCallback((fieldId: string, value: any) => {
    setValues((prev) => ({ ...prev, [fieldId]: value }));
    setErrors((prev) => {
      const newErrors = { ...prev };
      delete newErrors[fieldId];
      return newErrors;
    });
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // Validate all visible fields
    const newErrors: Record<string, string> = {};
    for (const field of schema) {
      if (!visibleFields.has(field.id)) continue;
      const error = validateField(field, values[field.id]);
      if (error) {
        newErrors[field.id] = error;
      }
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    onSubmit(values);
  };

  const renderField = (field: RequiredInput) => {
    if (!visibleFields.has(field.id)) return null;

    const fieldValue = values[field.id];
    const fieldError = errors[field.id];
    const fieldOptions = getOptions(field, providers, values);

    const fieldProps: FieldProps = {
      field,
      value: fieldValue,
      onChange: (v) => updateValue(field.id, v),
      error: fieldError,
      disabled: isSubmitting,
      options: fieldOptions,
    };

    let fieldComponent: React.ReactNode;
    switch (field.type) {
      case 'password':
      case 'input':
        fieldComponent = <TextField {...fieldProps} />;
        break;
      case 'number':
        fieldComponent = <NumberField {...fieldProps} />;
        break;
      case 'select':
        fieldComponent = <SelectField {...fieldProps} />;
        break;
      case 'multiselect':
        fieldComponent = <MultiselectField {...fieldProps} />;
        break;
      case 'confirm':
        fieldComponent = <ConfirmField {...fieldProps} />;
        break;
      case 'editor':
        fieldComponent = <EditorField {...fieldProps} />;
        break;
      default:
        fieldComponent = <TextField {...fieldProps} />;
    }

    return (
      <div key={field.id} className="space-y-1">
        {field.type !== 'confirm' && (
          <label
            htmlFor={`field-${field.id}`}
            className="block text-sm font-medium"
          >
            {field.label || field.id}
            {field.required !== false && (
              <span className="text-red-500 ml-1">*</span>
            )}
          </label>
        )}
        {field.prompt && field.type !== 'confirm' && (
          <p className="text-xs opacity-60">{field.prompt}</p>
        )}
        {fieldComponent}
        {fieldError && <p className="text-xs text-red-500">{fieldError}</p>}
      </div>
    );
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {schema.map(renderField)}

      <div className="flex justify-end gap-2 pt-4">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onCancel}
          disabled={isSubmitting}
        >
          {cancelLabel}
        </button>
        <button type="submit" className="btn" disabled={isSubmitting}>
          {isSubmitting ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  );
}

export default DynamicForm;
