import type React from 'react';

export interface SpinnerProps {
  readonly size?: 'sm' | 'md' | 'lg';
  readonly label?: string;
  readonly className?: string;
}

const SIZE_CLASSES: Record<NonNullable<SpinnerProps['size']>, string> = {
  sm: 'h-4 w-4 border-2',
  md: 'h-6 w-6 border-2',
  lg: 'h-9 w-9 border-[3px]',
};

export const Spinner: React.FC<SpinnerProps> = ({
  size = 'md',
  label = 'Loading...',
  className = '',
}) => {
  return (
    <span
      role="status"
      aria-label={label}
      className={`inline-flex items-center justify-center ${className}`.trim()}
    >
      <span
        aria-hidden="true"
        className={`${SIZE_CLASSES[size]} animate-spin rounded-full border-teal-400/25 border-t-teal-400`}
      />
      <span className="sr-only">{label}</span>
    </span>
  );
};
