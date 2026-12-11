"use client";

import { type ReactNode } from "react";
import { BottomSheet } from "@astryxdesign/core/BottomSheet";
import {
  Dialog,
  DialogHeader,
  type DialogPurpose,
} from "@astryxdesign/core/Dialog";
import { Heading } from "@astryxdesign/core/Heading";
import {
  Layout,
  LayoutContent,
  LayoutFooter,
  VStack,
  type SpacingStep,
} from "@astryxdesign/core/Layout";
import { useMediaQuery } from "@astryxdesign/core/hooks";

/**
 * Touch-oriented phones and tablets up to the large breakpoint: narrow enough
 * that a centered dialog feels cramped, and driven by touch rather than a
 * mouse. A desktop window at the same width keeps the Dialog presentation.
 */
const TOUCH_ORIENTED_LG_QUERY =
  "(max-width: 1024px) and (pointer: coarse) and (hover: none)";

type AdaptivePresentation = "dialog" | "fullscreen" | "bottom-sheet";

interface AdaptiveDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  purpose?: DialogPurpose;
  width?: number | string;
  maxHeight?: number | string;
  /** Internal padding of the body and footer, using the spacing scale. */
  padding?: SpacingStep;
  /** Presentation used on touch-oriented screens up to the large breakpoint. */
  touchPresentation?: AdaptivePresentation;
  /** Explicit presentation, overriding the media query (tests, unusual setups). */
  presentation?: AdaptivePresentation;
  bottomSheetHeight?: "hug" | "capped" | "tall" | number | string;
}

/**
 * Picks the surface for a modal flow: a Bottom Sheet on touch-oriented
 * screens, otherwise a Dialog. Both presentations share one title, body, and
 * footer so callers write the content once.
 */
export function AdaptiveDialog({
  isOpen,
  onOpenChange,
  title,
  children,
  footer,
  purpose = "info",
  width = 480,
  maxHeight = "75dvh",
  padding,
  touchPresentation = "dialog",
  presentation,
  bottomSheetHeight = "capped",
}: AdaptiveDialogProps) {
  const isTouchOrientedLargeOrBelow = useMediaQuery(TOUCH_ORIENTED_LG_QUERY);
  const resolvedPresentation =
    presentation ??
    (isTouchOrientedLargeOrBelow ? touchPresentation : "dialog");

  if (resolvedPresentation === "bottom-sheet") {
    return (
      <BottomSheet
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        label={title}
        purpose={purpose}
        height={bottomSheetHeight}
        padding={padding}
      >
        <VStack gap={4}>
          <Heading level={3}>{title}</Heading>
          {children}
          {footer}
        </VStack>
      </BottomSheet>
    );
  }

  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      purpose={purpose}
      width={width}
      maxHeight={maxHeight}
      variant={resolvedPresentation === "fullscreen" ? "fullscreen" : "standard"}
    >
      <Layout
        header={<DialogHeader title={title} onOpenChange={onOpenChange} />}
        content={<LayoutContent padding={padding}>{children}</LayoutContent>}
        footer={
          footer ? (
            <LayoutFooter padding={padding}>{footer}</LayoutFooter>
          ) : undefined
        }
      />
    </Dialog>
  );
}
