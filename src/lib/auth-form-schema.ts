import { z } from "zod";

export const authFormSchema = z
  .object({
    mode: z.enum(["login", "register"]),
    name: z.string().trim(),
    email: z.string().trim().email("请输入有效的邮箱地址。"),
    password: z.string().min(8, "密码至少需要 8 个字符。"),
  })
  .superRefine(({ mode, name }, context) => {
    if (mode === "register" && name.length < 2) {
      context.addIssue({
        code: "custom",
        path: ["name"],
        message: "昵称至少需要 2 个字符。",
      });
    }
  });

export type AuthFormInput = z.input<typeof authFormSchema>;
export type AuthFormValues = z.output<typeof authFormSchema>;

export type AuthActionState = {
  errors?: Partial<Record<keyof AuthFormInput, string[]>>;
  message?: string;
};
