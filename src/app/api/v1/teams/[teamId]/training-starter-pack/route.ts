import { DomainError } from "@/domain/errors";
import { requireViewerContext } from "@/infrastructure/auth/session";
import {
  handleApiError,
  jsonCreated,
} from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function POST(
  request: Request,
  context: { params: Promise<{ teamId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId } = await context.params;
    let body: unknown = {};
    const text = await request.text();
    if (text.trim().length > 0) {
      try {
        body = JSON.parse(text);
      } catch {
        throw DomainError.validation("Ungültiger JSON-Body in der Anfrage.");
      }
    }
    const result = await services.training.importStarterPack(
      viewer,
      teamId,
      body
    );
    return jsonCreated({ result });
  } catch (error) {
    return handleApiError(error);
  }
}
