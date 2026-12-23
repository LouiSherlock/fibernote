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

  it("translates registration IP restriction errors", () => {
    expect(
      localizeAuthError(
        { body: { code: "REGISTER_IP_NOT_ALLOWED" } },
        "register",
      ),
    ).toBe("当前网络不允许注册，请更换网络后重试。");
    expect(
      localizeAuthError(
        { body: { code: "REGISTER_IP_RATE_LIMITED" } },
        "register",
      ),
    ).toBe("当前 IP 注册次数过多，请稍后再试。");
    expect(
      localizeAuthError({ body: { code: "REGISTER_DISABLED" } }, "register"),
    ).toBe("当前暂不开放注册。");
  });

  it("translates login rate limit and unavailable limiter errors", () => {
    expect(
      localizeAuthError({ body: { code: "LOGIN_RATE_LIMITED" } }, "login"),
    ).toBe("登录尝试次数过多，请稍后再试。");
    expect(
      localizeAuthError({ body: { code: "RATE_LIMIT_UNAVAILABLE" } }, "login"),
    ).toBe("服务暂时繁忙，请稍后重试。");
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
