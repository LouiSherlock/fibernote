"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { BottomSheet } from "@astryxdesign/core/BottomSheet";
import { LayoutPanel } from "@astryxdesign/core/Layout";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { AI_ASSISTANT_NAME } from "@/lib/ai/assistant-name";
import type { AiAssistantPanelProps } from "./ai/ai-types";

const AiAssistantContent = dynamic(
  () =>
    import("./ai/ai-assistant-content").then(
      (mod) => mod.AiAssistantContent,
    ),
  {
    ssr: false,
    loading: () => (
      <VStack
        height="100%"
        hAlign="center"
        vAlign="center"
        gap={3}
        padding={6}
      >
        <Spinner
          size="md"
          aria-label={`正在加载${AI_ASSISTANT_NAME}`}
        />
        <Text type="supporting" size="sm" color="secondary">
          正在加载{AI_ASSISTANT_NAME}…
        </Text>
      </VStack>
    ),
  },
);

function useDesktopPanelWidth() {
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window === "undefined" ? 1440 : window.innerWidth,
  );

  useEffect(() => {
    const update = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  return Math.min(680, viewportWidth * 0.36);
}

export function AiAssistantPanel({
  isOpen,
  isNarrow = false,
  resizable,
  isResizing = false,
  onExitComplete,
  ...contentProps
}: AiAssistantPanelProps) {
  const prefersReducedMotion = useReducedMotion();
  const fallbackWidth = useDesktopPanelWidth();
  const panelWidth = resizable?.size ?? fallbackWidth;

  if (isNarrow) {
    return (
      <BottomSheet
        isOpen={isOpen}
        onOpenChange={(open) => {
          if (!open) contentProps.onClose();
        }}
        label={AI_ASSISTANT_NAME}
        height="tall"
        padding={0}
        purpose="form"
      >
        <AiAssistantContent {...contentProps} />
      </BottomSheet>
    );
  }

  const transition =
    prefersReducedMotion || isResizing
      ? { duration: 0 }
      : {
          duration: 0.24,
          ease: [0.22, 1, 0.36, 1] as const,
        };

  return (
    <AnimatePresence onExitComplete={onExitComplete}>
      {isOpen ? (
        <motion.div
          key="ai-panel-shell"
          className="ai-panel-shell"
          initial={prefersReducedMotion ? false : { width: "0px" }}
          animate={{ width: `${panelWidth}px` }}
          exit={{ width: "0px" }}
          transition={transition}
        >
          <motion.div
            className="ai-panel-slide"
            initial={prefersReducedMotion ? false : { x: panelWidth }}
            animate={{ x: 0 }}
            exit={prefersReducedMotion ? { x: 0 } : { x: panelWidth }}
            transition={transition}
          >
            <LayoutPanel
              width={resizable ? undefined : panelWidth}
              resizable={resizable}
              padding={0}
              hasDivider={!resizable}
              label={AI_ASSISTANT_NAME}
              role="complementary"
              isScrollable={false}
              className="ai-panel"
            >
              <AiAssistantContent {...contentProps} />
            </LayoutPanel>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
