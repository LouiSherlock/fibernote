import { requireUser, unauthorized } from "@/lib/session";
import {
  defaultAiModel,
  isAiConfigured,
  listAiModels,
} from "@/lib/ai/settings";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  return Response.json(
    {
      models: listAiModels(),
      defaultModel: defaultAiModel(),
      isConfigured: isAiConfigured(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
