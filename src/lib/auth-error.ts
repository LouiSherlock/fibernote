export function localizeAuthError(
  error: { body?: unknown; message?: string } | null | undefined,
  mode: "login" | "register",
): string {
  const body =
    error?.body && typeof error.body === "object"
      ? (error.body as { code?: unknown; message?: unknown })
      : null;
  const code = typeof body?.code === "string" ? body.code : "";
  const rawMessage =
    typeof body?.message === "string"
      ? body.message
      : typeof error?.message === "string"
        ? error.message
        : "";
  const normalized = `${code} ${rawMessage}`.toLowerCase();

  if (
    code === "INVALID_EMAIL_OR_PASSWORD" ||
    normalized.includes("invalid email or password") ||
    normalized.includes("invalid credentials")
  ) {
    return "邮箱或密码错误，请检查后重试。";
  }

  if (
    code === "USER_ALREADY_EXISTS" ||
    code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" ||
    normalized.includes("already exists")
  ) {
    return "该邮箱已注册，请直接登录或更换其他邮箱。";
  }

  if (code === "INVALID_EMAIL" || normalized.includes("invalid email")) {
    return "请输入有效的邮箱地址。";
  }

  if (
    code === "PASSWORD_TOO_SHORT" ||
    normalized.includes("password is too short") ||
    normalized.includes("password too short")
  ) {
    return "请输入密码。";
  }

  if (
    code === "PASSWORD_TOO_LONG" ||
    normalized.includes("password is too long")
  ) {
    return "密码长度超出限制，请缩短后重试。";
  }

  if (
    code === "REGISTER_DISABLED" ||
    normalized.includes("registration is currently disabled")
  ) {
    return "当前暂不开放注册。";
  }

  if (
    code === "REGISTER_IP_NOT_ALLOWED" ||
    normalized.includes("not allowed from this ip")
  ) {
    return "当前网络不允许注册，请更换网络后重试。";
  }

  if (
    code === "REGISTER_IP_RATE_LIMITED" ||
    normalized.includes("too many registration attempts")
  ) {
    return "当前 IP 注册次数过多，请稍后再试。";
  }

  if (
    code === "LOGIN_RATE_LIMITED" ||
    normalized.includes("too many login attempts")
  ) {
    return "登录尝试次数过多，请稍后再试。";
  }

  if (
    code === "TOO_MANY_REQUESTS" ||
    normalized.includes("too many requests")
  ) {
    return "尝试次数过多，请稍后再试。";
  }

  if (
    code === "RATE_LIMIT_UNAVAILABLE" ||
    code === "SERVICE_UNAVAILABLE"
  ) {
    return "服务暂时繁忙，请稍后重试。";
  }

  return mode === "login"
    ? "登录失败，请检查邮箱和密码后重试。"
    : "注册失败，请检查输入后重试。";
}
