'use client';

import type React from 'react';
import { useTranslations } from 'next-intl';
import { Button } from './Button';
import { Modal } from './Modal';

export interface ConfirmDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
  readonly cancelLabel: string;
  readonly loadingLabel?: string;
  readonly variant?: 'danger' | 'primary';
  readonly isLoading?: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  loadingLabel,
  variant = 'danger',
  isLoading = false,
  onConfirm,
  onCancel,
}) => {
  const tCommon = useTranslations('common');
  const resolvedLoadingLabel = loadingLabel ?? tCommon('loading');
  return (
    <Modal
      open={open}
      title={title}
      description={description}
      closeLabel={cancelLabel}
      onClose={isLoading ? () => undefined : onCancel}
    >
      <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        <Button
          variant="secondary"
          onClick={onCancel}
          disabled={isLoading}
          aria-label={cancelLabel}
        >
          {cancelLabel}
        </Button>
        <Button
          variant={variant}
          onClick={onConfirm}
          isLoading={isLoading}
          loadingLabel={resolvedLoadingLabel}
          aria-label={confirmLabel}
        >
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
};
