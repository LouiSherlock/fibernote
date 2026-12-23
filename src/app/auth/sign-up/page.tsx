"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import Link from "next/link";
import {
  startTransition,
  useActionState,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import { Controller, useForm } from "react-hook-form";
import { submitAuth } from "@/app/auth/actions";
import { useToast } from "@/hooks/use-toast";
import {
  authFormSchema,
  type AuthActionState,
  type AuthFormInput,
  type AuthFormValues,
} from "@/lib/auth-form-schema";

const initialState: AuthActionState = {};

const defaultValues: AuthFormInput = {
  mode: "register",
  name: "",
  email: "",
  password: "",
};

export default function SignUpPage() {
  const toast = useToast();
  const [actionState, formAction, isPending] = useActionState(
    submitAuth,
    initialState,
  );
  const processedActionState = useRef<AuthActionState | null>(null);
  const {
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AuthFormInput, undefined, AuthFormValues>({
    resolver: zodResolver(authFormSchema),
    defaultValues,
    mode: "onTouched",
    reValidateMode: "onChange",
  });

  // Cache Components keeps visited routes mounted in a hidden Activity. Clear
  // the form when this page is hidden so switching pages starts fresh.
  useLayoutEffect(() => {
    return () => {
      reset(defaultValues);
    };
  }, [reset]);

  useEffect(() => {
    // React re-runs effects when a hidden Activity becomes visible again; only
    // handle each action result once so stale errors are not replayed.
    if (processedActionState.current === actionState) return;
    processedActionState.current = actionState;

    for (const field of ["name", "email", "password"] as const) {
      const message = actionState.errors?.[field]?.[0];
      if (message) {
        setError(field, { type: "server", message });
      }
    }
    const modeError = actionState.errors?.mode?.[0];
    const message = actionState.message ?? modeError;
    if (message) {
      toast({ body: message, type: "error" });
    }
  }, [actionState, setError, toast]);

  function onValid(values: AuthFormValues) {
    const formData = new FormData();
    formData.set("mode", "register");
    formData.set("name", values.name);
    formData.set("email", values.email);
    formData.set("password", values.password);
    startTransition(() => formAction(formData));
  }

  return (
    <form
      className="login-form"
      action={formAction}
      method="post"
      onSubmit={handleSubmit(onValid)}
      noValidate
    >
      <input type="hidden" name="mode" value="register" />
      <VStack height="100%" gap={8} vAlign="between" hAlign="stretch">
        <VStack gap={6} hAlign="stretch">
          <VStack gap={2}>
            <Heading level={1} type="display-2" textWrap="balance">
              创建账号
            </Heading>
            <Text type="body" color="secondary">
              注册一个账号，开始你的个人知识空间。
            </Text>
          </VStack>

          <VStack gap={4} hAlign="stretch">
            <Controller
              name="name"
              control={control}
              render={({ field }) => (
                <TextInput
                  label="昵称"
                  size="lg"
                  placeholder="请输入昵称"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  htmlName={field.name}
                  autoComplete="name"
                  enterKeyHint="next"
                  hasClear
                  statusVariant="attached"
                  status={
                    errors.name?.message
                      ? { type: "error", message: errors.name.message }
                      : undefined
                  }
                  isRequired
                  isReadOnly={isPending}
                />
              )}
            />

            <Controller
              name="email"
              control={control}
              render={({ field }) => (
                <TextInput
                  label="邮箱"
                  size="lg"
                  type="email"
                  placeholder="请输入邮箱"
                  inputMode="email"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  htmlName={field.name}
                  autoComplete="email"
                  autoCapitalize="none"
                  hasAutoCorrect={false}
                  hasSpellCheck={false}
                  enterKeyHint="next"
                  hasClear
                  statusVariant="attached"
                  status={
                    errors.email?.message
                      ? { type: "error", message: errors.email.message }
                      : undefined
                  }
                  isRequired
                  isReadOnly={isPending}
                />
              )}
            />

            <Controller
              name="password"
              control={control}
              render={({ field }) => (
                <TextInput
                  label="密码"
                  size="lg"
                  type="password"
                  placeholder="请输入密码"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  htmlName={field.name}
                  autoComplete="new-password"
                  enterKeyHint="done"
                  statusVariant="attached"
                  status={
                    errors.password?.message
                      ? { type: "error", message: errors.password.message }
                      : undefined
                  }
                  isRequired
                  isReadOnly={isPending}
                />
              )}
            />

            <Button
              label="注册"
              variant="primary"
              size="lg"
              type="submit"
              isLoading={isPending || isSubmitting}
            />
          </VStack>
        </VStack>

        <HStack gap={1} vAlign="center" wrap="wrap">
          <Text type="supporting" size="sm">
            已经有账号？
          </Text>
          <Button
            as={Link}
            href="/auth/sign-in"
            label="登录"
            variant="ghost"
            size="sm"
            isDisabled={isPending}
          />
        </HStack>
      </VStack>
    </form>
  );
}
