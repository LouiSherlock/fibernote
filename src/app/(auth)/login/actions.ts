"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import {
  authFormSchema,
  type AuthActionState,
} from "@/lib/auth-form-schema";

export async function submitAuth(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = authFormSchema.safeParse({
    mode: formData.get("mode"),
    name: formData.get("name") ?? "",
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const { mode, name, email, password } = parsed.data;

  try {
    const requestHeaders = await headers();
    if (mode === "login") {
      await auth.api.signInEmail({
        body: { email, password },
        headers: requestHeaders,
      });
    } else {
      await auth.api.signUpEmail({
        body: { name, email, password },
        headers: requestHeaders,
      });
    }
  } catch (error) {
    if (error instanceof APIError) {
      return {
        message: error.message || "认证失败，请检查输入后重试。",
      };
    }

    console.error("Unexpected authentication action failure.", error);
    return {
      message: mode === "login" ? "登录失败，请稍后重试。" : "注册失败，请稍后重试。",
    };
  }

  redirect("/notes");
}
