export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(messageFor(code));
  }
}

const MESSAGES: Record<string, string> = {
  duplicate_name: "名称已存在，请换一个名字。",
  folder_not_found: "目标文件夹不存在，请重新选择。",
  tag_not_found: "标签不存在或已被删除。",
  note_not_found: "笔记不存在或已被删除。",
  note_deleted: "这篇笔记已被移入回收站，无法保存。",
  not_in_trash: "只有回收站中的笔记可以永久删除。",
  invalid_note: "笔记内容无效或超出长度限制（正文最多 100 万字符）。",
  invalid_note_id: "笔记 ID 无效。",
  invalid_note_query: "搜索条件无效，请缩短搜索关键词后重试。",
  invalid_folder: "文件夹名称不能为空且不能超过 50 个字符。",
  note_import_too_large: "文件不能超过 10MB。",
  note_import_too_long: "转换后的正文超过 100 万字符上限，请拆分文件后再导入。",
  note_import_unsupported: "仅支持非空的 Markdown、TXT 与 Word（.docx）文件。",
  note_import_parse_failed: "无法解析这个文件，请确认它是有效的文档。",
  default_folder: "默认笔记不能修改或删除。",
  forbidden: "没有权限执行这个操作。",
  export_failed: "导出 Word 失败，请重试。",
  conversation_not_found: "会话不存在或已被删除。",
  invalid_conversation: "会话内容无效。",
  conversation_too_large: "会话内容过大，无法保存。",
};

function messageFor(code: string) {
  return MESSAGES[code] ?? "操作失败，请重试。";
}

async function ensureOkResponse(response: Response) {
  if (response.status === 401) {
    window.dispatchEvent(new Event("cloud-notes:unauthorized"));
    throw new ApiError("unauthorized", 401);
  }

  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new ApiError(data?.error ?? "server_error", response.status);
  }
}

async function parseResponse<T>(response: Response): Promise<T> {
  await ensureOkResponse(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export async function apiRequest<T = void>(
  path: string,
  init: {
    method?: string;
    body?: unknown;
    signal?: AbortSignal;
    keepalive?: boolean;
  } = {},
): Promise<T> {
  const response = await fetch(path, {
    method: init.method ?? "GET",
    headers:
      init.body === undefined
        ? undefined
        : { "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
    signal: init.signal,
    keepalive: init.keepalive,
  });
  return parseResponse<T>(response);
}

export async function apiFormRequest<T = void>(
  path: string,
  formData: FormData,
  method = "POST",
): Promise<T> {
  const response = await fetch(path, {
    method,
    body: formData,
    cache: "no-store",
  });
  return parseResponse<T>(response);
}

export async function apiBlobRequest(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<Blob> {
  const response = await fetch(path, {
    method: init.method ?? "POST",
    headers:
      init.body === undefined
        ? undefined
        : { "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  await ensureOkResponse(response);
  return response.blob();
}
