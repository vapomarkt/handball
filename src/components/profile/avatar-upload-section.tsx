"use client";

import { useRef, useState } from "react";
import { Camera, Loader2, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { UserAvatar } from "@/components/ui/user-avatar";
import { getUserInitials } from "@/domain/avatar";
import { prepareAvatarUploadFile } from "@/lib/avatar-upload";

interface AvatarUploadSectionProps {
  imageUrl?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  name?: string | null;
  email?: string | null;
  onUpdated: (notice: string) => Promise<void> | void;
}

export function AvatarUploadSection({
  imageUrl,
  firstName,
  lastName,
  name,
  email,
  onUpdated,
}: AvatarUploadSectionProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);

  const initials = getUserInitials({ firstName, lastName, name, email });

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const rawFile = e.target.files?.[0];
    e.target.value = "";
    if (!rawFile) return;

    setError(null);
    setBusy("upload");
    try {
      const prepared = await prepareAvatarUploadFile(rawFile);
      const formData = new FormData();
      formData.append("file", prepared);

      const res = await fetch("/api/v1/me/avatar", {
        method: "POST",
        body: formData,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(
          data?.error?.message || "Profilbild konnte nicht hochgeladen werden."
        );
        return;
      }
      await onUpdated("Dein Profilbild wurde gespeichert.");
    } catch {
      setError("Netzwerkfehler beim Hochladen des Profilbilds.");
    } finally {
      setBusy(null);
    }
  }

  async function handleConfirmRemove() {
    setError(null);
    setBusy("remove");
    try {
      const res = await fetch("/api/v1/me/avatar", { method: "DELETE" });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(
          data?.error?.message || "Profilbild konnte nicht entfernt werden."
        );
        return;
      }
      await onUpdated("Dein Profilbild wurde entfernt.");
    } catch {
      setError("Netzwerkfehler beim Entfernen des Profilbilds.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="border-b border-border pb-4 space-y-3">
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy !== null}
          aria-label={
            imageUrl ? "Profilbild ändern" : "Profilbild hochladen"
          }
          className="group relative inline-flex w-fit shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer disabled:opacity-60"
        >
          <UserAvatar
            src={imageUrl}
            firstName={firstName}
            lastName={lastName}
            name={name}
            email={email}
            size="xl"
          />
          <span
            aria-hidden="true"
            className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-xs transition-colors group-hover:border-primary group-hover:text-primary"
          >
            {busy === "upload" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Camera className="h-3.5 w-3.5" />
            )}
          </span>
        </button>

        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <p className="text-sm font-semibold text-foreground">Profilbild</p>
            <p className="text-xs text-muted-foreground">
              PNG, JPG, WebP oder GIF (max. 2 MB). Ohne Bild wird dein Kürzel{" "}
              <strong className="font-semibold text-foreground">
                {initials}
              </strong>{" "}
              angezeigt.
            </p>
          </div>

          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            aria-label="Profilbild-Datei auswählen"
            data-testid="avatar-file-input"
            onChange={handleFileChange}
          />

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy !== null}
              onClick={() => inputRef.current?.click()}
            >
              {busy === "upload" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              {imageUrl ? "Bild ändern" : "Bild hochladen"}
            </Button>

            {imageUrl && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                disabled={busy !== null}
                onClick={() => setConfirmRemoveOpen(true)}
              >
                {busy === "remove" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                Entfernen
              </Button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-200"
        >
          {error}
        </p>
      )}

      <ConfirmDialog
        open={confirmRemoveOpen}
        onOpenChange={setConfirmRemoveOpen}
        title="Profilbild entfernen?"
        description={`Dein Profilbild wird gelöscht und stattdessen wieder dein Kürzel „${initials}“ angezeigt.`}
        confirmLabel="Profilbild entfernen"
        onConfirm={handleConfirmRemove}
      />
    </div>
  );
}
