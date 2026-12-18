"use client";

import { AlertCircle } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Icon } from "@astryxdesign/core/Icon";
import { queryErrorMessage } from "@/lib/query-error";

interface QueryErrorStateProps {
  title: string;
  error?: Error | null;
  fallbackDescription: string;
  onRetry: () => void;
  isRetrying?: boolean;
  isCompact?: boolean;
  headingLevel?: 1 | 2 | 3 | 4 | 5 | 6;
}

export function QueryErrorState({
  title,
  error,
  fallbackDescription,
  onRetry,
  isRetrying = false,
  isCompact = false,
  headingLevel,
}: QueryErrorStateProps) {
  return (
    <EmptyState
      isCompact={isCompact}
      headingLevel={headingLevel}
      icon={<Icon icon={AlertCircle} color="error" size="lg" />}
      title={title}
      description={queryErrorMessage(error, fallbackDescription)}
      actions={
        <Button
          label="重试"
          variant="secondary"
          size="sm"
          isLoading={isRetrying}
          isDisabled={isRetrying}
          onClick={onRetry}
        />
      }
    />
  );
}
