import React, { useEffect, useRef, useState } from 'react';

export interface NumberInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: number;
  onValueChange: (val: number) => void;
  /** Optional minimum enforced on blur ONLY if the field is non-empty */
  minOnBlur?: number;
  /** Optional maximum enforced on blur ONLY if the field is non-empty */
  maxOnBlur?: number;
}

/**
 * Controlled numeric input that stays visually empty ("") when cleared by the user
 * or when its value is 0 on initial/reset state, instead of snapping back to "0".
 */
export const NumberInput: React.FC<NumberInputProps> = React.memo(({
  value,
  onValueChange,
  minOnBlur,
  maxOnBlur,
  onFocus,
  onBlur,
  ...rest
}) => {
  const [text, setText] = useState<string>(() => (value === 0 ? '' : String(value)));
  const isFocusedRef = useRef(false);
  const lastEmittedRef = useRef<number | null>(null);

  useEffect(() => {
    // Do not overwrite user's in-progress typing (including "" or "0." or "0")
    if (isFocusedRef.current && lastEmittedRef.current === value) {
      return;
    }
    // Also keep "" if user intentionally left it empty and blurred
    if (text === '' && value === 0) {
      return;
    }
    setText(value === 0 ? '' : String(value));
    lastEmittedRef.current = null;
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setText(raw);

    if (raw.trim() === '') {
      lastEmittedRef.current = 0;
      onValueChange(0);
      return;
    }

    const parsed = Number(raw);
    if (!Number.isNaN(parsed)) {
      const safeVal = parsed < 0 ? 0 : parsed;
      lastEmittedRef.current = safeVal;
      onValueChange(safeVal);
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    isFocusedRef.current = true;
    onFocus?.(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    isFocusedRef.current = false;
    const trimmed = text.trim();

    if (trimmed === '') {
      setText('');
      lastEmittedRef.current = null;
      if (value !== 0) {
        onValueChange(0);
      }
      onBlur?.(e);
      return;
    }

    let parsed = Number(trimmed);
    if (Number.isNaN(parsed) || parsed < 0) {
      setText('');
      lastEmittedRef.current = null;
      onValueChange(0);
      onBlur?.(e);
      return;
    }

    if (minOnBlur !== undefined && parsed < minOnBlur) {
      parsed = minOnBlur;
    }
    if (maxOnBlur !== undefined && parsed > maxOnBlur) {
      parsed = maxOnBlur;
    }

    setText(String(parsed));
    lastEmittedRef.current = null;
    if (parsed !== value) {
      onValueChange(parsed);
    }
    onBlur?.(e);
  };

  return (
    <input
      {...rest}
      type="number"
      value={text}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
    />
  );
});
