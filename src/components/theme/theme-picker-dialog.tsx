"use client";

import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { SelectableCard } from "@astryxdesign/core/SelectableCard";
import { SelectableCardGroup } from "@astryxdesign/core/SelectableCardGroup";
import { Text } from "@astryxdesign/core/Text";
import { Theme } from "@astryxdesign/core/theme";
import { VStack } from "@astryxdesign/core/VStack";
import { themeModes, themes } from "@/astryx-themes";
import { AdaptiveDialog } from "@/components/common/adaptive-dialog";
import { parseThemeSlug } from "@/lib/theme-mode";
import { useThemeMode } from "./app-theme";
import { THEME_OPTIONS } from "./theme-options";

interface ThemePickerDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

export function ThemePickerDialog({
  isOpen,
  onOpenChange,
}: ThemePickerDialogProps) {
  const { themeSlug, resolvedMode, setThemeSlug } = useThemeMode();

  return (
    <AdaptiveDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="主题风格"
      purpose="info"
      width={720}
      padding={5}
      touchPresentation="bottom-sheet"
      bottomSheetHeight="tall"
      footer={
        <HStack gap={2} hAlign="end">
          <Button
            label="完成"
            variant="primary"
            onClick={() => onOpenChange(false)}
          />
        </HStack>
      }
    >
      <VStack gap={4}>
        <Text type="supporting" size="sm">
          选择一套界面风格，点击即可预览并立即应用；支持浅色与深色模式的主题可在外观菜单中切换。
        </Text>

        <SelectableCardGroup
          type="single"
          value={themeSlug}
          onChange={(value) => setThemeSlug(parseThemeSlug(value))}
          label="界面主题"
          isLabelHidden
          controlStyle={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: "var(--spacing-3)",
          }}
        >
          {THEME_OPTIONS.map((option) => (
            <SelectableCard
              key={option.slug}
              value={option.slug}
              label={option.label}
              padding={3}
            >
              <Theme
                theme={themes[option.slug]}
                mode={themeModes[option.slug] ?? resolvedMode}
              >
                <VStack gap={3}>
                  <HStack hAlign="between" vAlign="center" gap={2}>
                    <HStack gap={2} vAlign="center">
                      <Icon icon={option.icon} size="md" color="accent" />
                      <Text type="label" weight="semibold">
                        {option.label}
                      </Text>
                    </HStack>
                    {option.slug === themeSlug ? (
                      <Badge label="当前" variant="info" />
                    ) : null}
                  </HStack>

                  <Card variant="muted" padding={2}>
                    <VStack gap={1}>
                      <HStack hAlign="between" vAlign="center" gap={2}>
                        <Text type="label" size="sm" weight="medium">
                          云笺笔记
                        </Text>
                        <Text type="supporting" size="sm" color="secondary">
                          12:30
                        </Text>
                      </HStack>
                      <HStack gap={2} vAlign="center">
                        <Text type="label" size="sm" color="accent">
                          Aa
                        </Text>
                        <Text type="supporting" size="sm" color="secondary">
                          正文样式预览
                        </Text>
                      </HStack>
                    </VStack>
                  </Card>

                  <Text type="supporting" size="sm">
                    {option.description}
                  </Text>
                </VStack>
              </Theme>
            </SelectableCard>
          ))}
        </SelectableCardGroup>
      </VStack>
    </AdaptiveDialog>
  );
}
