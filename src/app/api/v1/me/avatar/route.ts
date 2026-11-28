import { DomainError } from "@/domain/errors";
import { requireViewerContext } from "@/infrastructure/auth/session";
import { handleApiError, jsonOk } from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function POST(request: Request) {
  try {
    const viewer = await requireViewerContext(request.headers);

    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || typeof file === "string") {
      throw DomainError.validation("Bitte wähle eine Bilddatei aus.", {
        file: ["Es wurde keine Bilddatei hochgeladen."],
      });
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const user = await services.userAvatar.uploadOwnAvatar(viewer, bytes);
    return jsonOk({ user });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const user = await services.userAvatar.removeOwnAvatar(viewer);
    return jsonOk({ user });
  } catch (error) {
    return handleApiError(error);
  }
}
