import { describe, expect, it } from "vitest";
import { authFormSchema } from "@/lib/auth-form-schema";

describe("authFormSchema", () => {
  it("accepts login credentials and trims the email", () => {
    const result = authFormSchema.safeParse({
      mode: "login",
      name: "",
      email: "  loui@example.com  ",
      password: "password1",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("loui@example.com");
    }
  });

  it("rejects malformed email addresses and short passwords", () => {
    const result = authFormSchema.safeParse({
      mode: "login",
      name: "",
      email: "not-an-email",
      password: "short",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const fields = result.error.flatten().fieldErrors;
      expect(fields.email).toContain("请输入有效的邮箱地址。");
      expect(fields.password).toContain("密码至少需要 8 个字符。");
    }
  });

  it("requires a two-character name only when registering", () => {
    const login = authFormSchema.safeParse({
      mode: "login",
      name: "",
      email: "loui@example.com",
      password: "password1",
    });
    const registration = authFormSchema.safeParse({
      mode: "register",
      name: " A ",
      email: "loui@example.com",
      password: "password1",
    });

    expect(login.success).toBe(true);
    expect(registration.success).toBe(false);
    if (!registration.success) {
      expect(registration.error.flatten().fieldErrors.name).toContain(
        "昵称至少需要 2 个字符。",
      );
    }
  });
});
