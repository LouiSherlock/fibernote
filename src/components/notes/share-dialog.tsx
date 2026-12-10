"use client";

import { useCallback, useEffect, useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { HStack } from "@astryxdesign/core/HStack";
import {
  Layout,
  LayoutContent,
  LayoutFooter,
} from "@astryxdesign/core/Layout";
import { List, ListItem } from "@astryxdesign/core/List";
import { MoreMenu } from "@astryxdesign/core/MoreMenu";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@astryxdesign/core/SegmentedControl";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { useToast } from "@astryxdesign/core/Toast";
import { VStack } from "@astryxdesign/core/VStack";

type ShareMode = "off" | "public" | "password";
type MemberRole = "editor" | "viewer";

interface ShareSettings {
  mode: ShareMode;
  token: string | null;
  shareUrl: string | null;
  hasPassword: boolean;
  updatedAt: string | null;
}

interface Member {
  id: string;
  name: string;
  email: string;
  role: MemberRole;
}

interface MembersResponse {
  owner: { id: string; name: string; email: string; role: "owner" } | null;
  members: Member[];
  canManage: boolean;
  role: "owner" | "editor" | "viewer";
}

interface ShareDialogProps {
  noteId: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  canManage: boolean;
}

function messageFromError(error: unknown) {
  return error instanceof Error ? error.message : "操作失败，请重试。";
}

export function ShareDialog({
  noteId,
  isOpen,
  onOpenChange,
  canManage,
}: ShareDialogProps) {
  const toast = useToast();
  const [settings, setSettings] = useState<ShareSettings | null>(null);
  const [members, setMembers] = useState<MembersResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState<ShareMode>("off");
  const [password, setPassword] = useState("");
  const [isSavingShare, setIsSavingShare] = useState(false);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<MemberRole>("editor");
  const [isInviting, setIsInviting] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const requests: Array<Promise<Response>> = [
        fetch(`/api/notes/${noteId}/members`, { cache: "no-store" }),
      ];
      if (canManage) {
        requests.push(
          fetch(`/api/notes/${noteId}/share`, { cache: "no-store" }),
        );
      }
      const [membersResponse, shareResponse] = await Promise.all(requests);
      if (!membersResponse.ok) {
        throw new Error("无法读取协作者列表。");
      }
      setMembers((await membersResponse.json()) as MembersResponse);
      if (shareResponse) {
        if (!shareResponse.ok) throw new Error("无法读取分享设置。");
        const data = (await shareResponse.json()) as ShareSettings;
        setSettings(data);
        setMode(data.mode);
        setPassword("");
      }
    } catch (loadError) {
      setError(messageFromError(loadError));
    } finally {
      setIsLoading(false);
    }
  }, [canManage, noteId]);

  useEffect(() => {
    if (!isOpen) return;
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [isOpen, load]);

  async function saveShareSettings() {
    if (!canManage) return;
    if (
      mode === "password" &&
      password.trim().length > 0 &&
      password.trim().length < 4
    ) {
      setError("密码至少需要 4 个字符。");
      return;
    }
    if (mode === "password" && !settings?.hasPassword && !password.trim()) {
      setError("请设置分享密码。");
      return;
    }
    setIsSavingShare(true);
    setError(null);
    try {
      const response = await fetch(`/api/notes/${noteId}/share`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "password" && password.trim()
            ? { mode, password }
            : { mode },
        ),
      });
      if (!response.ok) throw new Error("保存分享设置失败。");
      const data = (await response.json()) as ShareSettings;
      setSettings(data);
      setMode(data.mode);
      setPassword("");
      toast({ body: "分享设置已更新。" });
    } catch (saveError) {
      setError(messageFromError(saveError));
    } finally {
      setIsSavingShare(false);
    }
  }

  async function copyLink() {
    if (!settings?.shareUrl) return;
    try {
      await navigator.clipboard.writeText(settings.shareUrl);
      toast({ body: "分享链接已复制。" });
    } catch {
      toast({ body: "复制失败，请手动选择链接。", type: "error" });
    }
  }

  async function invite() {
    const email = inviteEmail.trim();
    if (!email) return;
    setIsInviting(true);
    setError(null);
    try {
      const response = await fetch(`/api/notes/${noteId}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role: inviteRole }),
      });
      if (response.status === 404) {
        throw new Error("没有找到这个邮箱对应的账号。");
      }
      if (!response.ok) throw new Error("邀请协作者失败。");
      setInviteEmail("");
      await load();
      toast({ body: "协作者已添加。" });
    } catch (inviteError) {
      setError(messageFromError(inviteError));
    } finally {
      setIsInviting(false);
    }
  }

  async function updateRole(member: Member, role: MemberRole) {
    setError(null);
    try {
      const response = await fetch(
        `/api/notes/${noteId}/members/${member.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role }),
        },
      );
      if (!response.ok) throw new Error("修改权限失败。");
      await load();
      toast({ body: "协作者权限已更新。" });
    } catch (roleError) {
      setError(messageFromError(roleError));
    }
  }

  async function removeMember(member: Member) {
    setError(null);
    try {
      const response = await fetch(
        `/api/notes/${noteId}/members/${member.id}`,
        { method: "DELETE" },
      );
      if (!response.ok) throw new Error("移除协作者失败。");
      await load();
      toast({ body: "协作者已移除。" });
    } catch (removeError) {
      setError(messageFromError(removeError));
    }
  }

  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      width={560}
      purpose="required"
    >
      <Layout
        height="auto"
        header={
          <DialogHeader
            title="共享与权限"
            subtitle="链接分享面向所有人；协作者需要登录并拥有对应权限。"
            onOpenChange={onOpenChange}
          />
        }
        content={
          <LayoutContent padding={5}>
            <VStack gap={5}>
              {error ? (
                <Banner
                  status="error"
                  title="操作未完成"
                  description={error}
                  isDismissable
                  onDismiss={() => setError(null)}
                />
              ) : null}

              {isLoading ? (
                <HStack gap={2} vAlign="center">
                  <Spinner size="sm" label="正在读取共享设置" />
                  <Text type="supporting">正在读取共享设置…</Text>
                </HStack>
              ) : (
                <>
                  {canManage ? (
                    <VStack gap={3}>
                      <Text type="label">链接分享</Text>
                      <SegmentedControl
                        label="链接分享范围"
                        value={mode}
                        onChange={(next) => setMode(next as ShareMode)}
                        size="sm"
                      >
                        <SegmentedControlItem value="off" label="关闭" />
                        <SegmentedControlItem value="public" label="公开" />
                        <SegmentedControlItem
                          value="password"
                          label="密码"
                        />
                      </SegmentedControl>
                      <Text type="supporting" size="sm">
                        {mode === "off"
                          ? "只有你自己和已邀请的协作者可以访问。"
                          : mode === "public"
                            ? "任何拿到链接的人都可以只读查看。"
                            : "拿到链接的人需要输入密码才能查看。"}
                      </Text>
                      {mode === "password" ? (
                        <TextInput
                          label="分享密码"
                          type="password"
                          value={password}
                          onChange={setPassword}
                          placeholder={
                            settings?.hasPassword
                              ? "输入新密码以替换旧密码"
                              : "至少 4 个字符"
                          }
                        />
                      ) : null}
                      <HStack gap={2} wrap="wrap">
                        <Button
                          label="保存分享设置"
                          variant="primary"
                          size="sm"
                          isLoading={isSavingShare}
                          onClick={() => void saveShareSettings()}
                        />
                        {settings?.shareUrl ? (
                          <Button
                            label="复制链接"
                            variant="secondary"
                            size="sm"
                            onClick={() => void copyLink()}
                          />
                        ) : null}
                      </HStack>
                      {settings?.shareUrl ? (
                        <Text type="supporting" size="sm">
                          {settings.shareUrl}
                        </Text>
                      ) : null}
                    </VStack>
                  ) : (
                    <Banner
                      status="info"
                      title="你是这篇笔记的协作者"
                      description="只有所有者可以修改链接分享和协作者权限。"
                    />
                  )}

                  <VStack gap={2}>
                    <Text type="label">协作者</Text>
                    {members ? (
                      <List density="compact">
                        {members.owner ? (
                          <ListItem
                            label={members.owner.name}
                            description={members.owner.email}
                            endContent={
                              <Text type="supporting" size="sm">
                                所有者
                              </Text>
                            }
                          />
                        ) : null}
                        {members.members.map((member) => (
                          <ListItem
                            key={member.id}
                            label={member.name}
                            description={member.email}
                            endContent={
                              <HStack gap={2} vAlign="center">
                                <Text type="supporting" size="sm">
                                  {member.role === "editor"
                                    ? "可编辑"
                                    : "只读"}
                                </Text>
                                {canManage ? (
                                  <MoreMenu
                                    label={`管理 ${member.name} 的权限`}
                                    size="sm"
                                    variant="ghost"
                                    items={[
                                      {
                                        label: "设为可编辑",
                                        isDisabled:
                                          member.role === "editor",
                                        onClick: () =>
                                          void updateRole(member, "editor"),
                                      },
                                      {
                                        label: "设为只读",
                                        isDisabled:
                                          member.role === "viewer",
                                        onClick: () =>
                                          void updateRole(member, "viewer"),
                                      },
                                      { type: "divider" },
                                      {
                                        label: "移除协作者",
                                        variant: "destructive",
                                        onClick: () =>
                                          void removeMember(member),
                                      },
                                    ]}
                                  />
                                ) : null}
                              </HStack>
                            }
                          />
                        ))}
                      </List>
                    ) : (
                      <Text type="supporting" size="sm">
                        还没有协作者。
                      </Text>
                    )}
                  </VStack>

                  {canManage ? (
                    <VStack gap={2}>
                      <Text type="label">邀请协作者</Text>
                      <HStack gap={2} vAlign="end" wrap="wrap">
                        <TextInput
                          label="协作者邮箱"
                          type="email"
                          value={inviteEmail}
                          onChange={setInviteEmail}
                          placeholder="name@example.com"
                        />
                        <SegmentedControl
                          label="协作者权限"
                          value={inviteRole}
                          onChange={(next) =>
                            setInviteRole(next as MemberRole)
                          }
                          size="sm"
                        >
                          <SegmentedControlItem
                            value="editor"
                            label="可编辑"
                          />
                          <SegmentedControlItem
                            value="viewer"
                            label="只读"
                          />
                        </SegmentedControl>
                        <Button
                          label="邀请"
                          variant="secondary"
                          size="sm"
                          isLoading={isInviting}
                          isDisabled={!inviteEmail.trim()}
                          onClick={() => void invite()}
                        />
                      </HStack>
                    </VStack>
                  ) : null}
                </>
              )}
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter padding={5}>
            <HStack gap={2} hAlign="end">
              <Button
                label="关闭"
                variant="ghost"
                onClick={() => onOpenChange(false)}
              />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}
