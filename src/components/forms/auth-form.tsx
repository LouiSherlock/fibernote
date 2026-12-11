"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@astryxdesign/core/SegmentedControl";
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
    <form onSubmit={submit} noValidate>
      <input type="hidden" {...register("mode")} />
      <VStack gap={4} hAlign="stretch">
        <VStack gap={1} hAlign="center">
          <Heading level={1}>
            {mode === "login" ? "欢迎回来" : "创建账号"}
          </Heading>
          <Text type="supporting" justify="center">
            {mode === "login"
              ? "登录后，在所有设备上继续记录。"
              : "注册一个账号，开始你的个人知识空间。"}
          </Text>
        </VStack>

        <SegmentedControl
          label="登录或注册"
          value={mode}
          layout="fill"
          isDisabled={isPending}
          onChange={(next) =>
            switchMode(next === "register" ? "register" : "login")
          }
        >
          <SegmentedControlItem value="login" label="登录" />
          <SegmentedControlItem value="register" label="注册" />
        </SegmentedControl>

        {errors.root?.server?.message && (
          <Banner
            status="error"
            title={errors.root.server.message}
            container="card"
            isDismissable
            onDismiss={() => clearErrors("root.server")}
          />
        )}

        {mode === "register" && (
          <Controller
            name="name"
            control={control}
            render={({ field }) => (
              <TextInput
                label="昵称"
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
                statusVariant="detached"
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
              type="email"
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
              statusVariant="detached"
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
              type="password"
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
              description={mode === "register" ? "至少 8 个字符" : undefined}
              statusVariant="detached"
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
          type="submit"
          isLoading={isPending || isSubmitting}
        />
      </VStack>
    </form>
  );
}
