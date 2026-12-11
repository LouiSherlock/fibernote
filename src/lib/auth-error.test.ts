import { describe, expect, it } from "vitest";
import { localizeAuthError } from "@/lib/auth-error";

describe("localizeAuthError", () => {
  it("translates invalid credentials errors", () => {
    expect(
      localizeAuthError(
        { body: { code: "INVALID_EMAIL_OR_PASSWORD" } },
        "login",
      ),
    ).toBe("邮箱或密码错误，请检查后重试。");

    expect(
      localizeAuthError({ message: "Invalid email or password" }, "login"),
    ).toBe("邮箱或密码错误，请检查后重试。");
  });

  it("translates duplicate email errors on registration", () => {
    expect(
      localizeAuthError(
        { body: { code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" } },
        "register",
      ),
    ).toBe("该邮箱已注册，请直接登录或更换其他邮箱。");
  });

  it("falls back to mode-specific Chinese messages for unknown errors", () => {
    expect(localizeAuthError({ message: "Unknown failure" }, "login")).toBe(
      "登录失败，请检查邮箱和密码后重试。",
    );
    expect(localizeAuthError({ message: "Unknown failure" }, "register")).toBe(
      "注册失败，请检查输入后重试。",
    );
  });
});
