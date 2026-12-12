"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { startTransition, useActionState, useEffect } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { submitAuth } from "@/app/(auth)/login/actions";
import {
  authFormSchema,
  type AuthActionState,
  type AuthFormInput,
  type AuthFormValues,
} from "@/lib/auth-form-schema";

const initialState: AuthActionState = {};

export function AuthForm() {
  const [actionState, formAction, isPending] = useActionState(
    submitAuth,
    initialState,
  );
  const {
    clearErrors,
    control,
    handleSubmit,
    register,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<AuthFormInput, undefined, AuthFormValues>({
    resolver: zodResolver(authFormSchema),
    defaultValues: {
      mode: "login",
      name: "",
      email: "",
      password: "",
    },
    mode: "onTouched",
    reValidateMode: "onChange",
  });
  const mode = useWatch({ control, name: "mode" });

  useEffect(() => {
    for (const field of ["name", "email", "password"] as const) {
      const message = actionState.errors?.[field]?.[0];
      if (message) {
        setError(field, { type: "server", message });
      }
    }
    const modeError = actionState.errors?.mode?.[0];
    const message = actionState.message ?? modeError;
    if (message) {
      setError("root.server", { type: "server", message });
    }
  }, [actionState, setError]);

  function switchMode(nextMode: "login" | "register") {
    if (nextMode === mode || isPending) return;
    setValue("mode", nextMode);
    setValue("password", "");
    clearErrors();
  }

  function onValid(values: AuthFormValues) {
    const formData = new FormData();
    formData.set("mode", values.mode);
    formData.set("name", values.name);
    formData.set("email", values.email);
    formData.set("password", values.password);
    startTransition(() => formAction(formData));
  }

  const submit = handleSubmit(onValid);

  return (
    <form className="login-form" onSubmit={submit} noValidate>
      <input type="hidden" {...register("mode")} />
      <VStack height="100%" gap={8} vAlign="between" hAlign="stretch">
        <VStack gap={6} hAlign="stretch">
          <VStack gap={2}>
            <Heading level={1} type="display-2" textWrap="balance">
              {mode === "login" ? "欢迎回来" : "创建账号"}
            </Heading>
            <Text type="body" color="secondary">
              {mode === "login"
                ? "登录后，在所有设备上继续记录。"
                : "注册一个账号，开始你的个人知识空间。"}
            </Text>
          </VStack>

          {errors.root?.server?.message && (
            <Banner
              status="error"
              title={errors.root.server.message}
              container="card"
              isDismissable
              onDismiss={() => clearErrors("root.server")}
            />
          )}

          <VStack gap={4} hAlign="stretch">
            {mode === "register" && (
              <Controller
                name="name"
                control={control}
                render={({ field }) => (
                  <TextInput
                    label="昵称"
                    size="lg"
                    placeholder="请输入昵称"
                    value={field.value}
                    onChange={(value) => {
                      field.onChange(value);
                      clearErrors("root.server");
                    }}
                    onBlur={field.onBlur}
                    htmlName={field.name}
                    autoComplete="name"
                    enterKeyHint="next"
                    hasClear
                    hasAutoFocus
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
            )}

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
                  onChange={(value) => {
                    field.onChange(value);
                    clearErrors("root.server");
                  }}
                  onBlur={field.onBlur}
                  htmlName={field.name}
                  autoComplete="email"
                  autoCapitalize="none"
                  hasAutoCorrect={false}
                  hasSpellCheck={false}
                  enterKeyHint="next"
                  hasClear
                  hasAutoFocus={mode === "login"}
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
                  onChange={(value) => {
                    field.onChange(value);
                    clearErrors("root.server");
                  }}
                  onBlur={field.onBlur}
                  htmlName={field.name}
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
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
              label={mode === "login" ? "登录" : "注册"}
              variant="primary"
              size="lg"
              type="submit"
              isLoading={isPending || isSubmitting}
            />
          </VStack>
        </VStack>

        <HStack gap={1} vAlign="center" wrap="wrap">
          <Text type="supporting" size="sm">
            {mode === "login" ? "还没有账号？" : "已经有账号？"}
          </Text>
          <Button
            label={mode === "login" ? "注册" : "登录"}
            variant="ghost"
            size="sm"
            isDisabled={isPending}
            onClick={() =>
              switchMode(mode === "login" ? "register" : "login")
            }
          />
        </HStack>
      </VStack>
    </form>
  );
}
