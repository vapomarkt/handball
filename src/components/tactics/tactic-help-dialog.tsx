"use client";

import {
  Eraser,
  Hand,
  MoveRight,
  Play,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface TacticHelpDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Kurzanleitung in einfacher Alltagssprache für Hobbytrainer.
 */
export function TacticHelpDialog({
  open,
  onOpenChange,
}: TacticHelpDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Taktiktafel – kurz erklärt</DialogTitle>
          <DialogDescription>
            Funktioniert wie eine Magnettafel in der Kabine – und jeder Schritt
            lässt sich jederzeit rückgängig machen.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div className="flex items-start gap-3 rounded-xl bg-muted/50 p-3">
            <Hand className="h-5 w-5 shrink-0 text-primary mt-0.5" />
            <div>
              <p className="font-semibold">1. Figuren bewegen & anpassen</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Im Modus <strong>Bewegen</strong> ziehst du Spieler einfach mit
                Finger oder Maus. Tippe eine Figur, eine Zone oder einen Pfeil
                an, um sie umzubenennen, zu verschieben, zu färben oder zu
                entfernen.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl bg-muted/50 p-3">
            <MoveRight className="h-5 w-5 shrink-0 text-primary mt-0.5" />
            <div>
              <p className="font-semibold">2. Laufwege, Pässe & Zonen malen</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Wähle z. B. <strong>Laufweg</strong>, <strong>Passweg</strong>{" "}
                oder <strong>Zone</strong> und ziehe direkt über das Feld.
                Danach tippst du auf <strong>Bewegen</strong>, um wieder Spieler
                zu ziehen.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl bg-muted/50 p-3">
            <Eraser className="h-5 w-5 shrink-0 text-primary mt-0.5" />
            <div>
              <p className="font-semibold">3. Schnell entfernen & rückgängig</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Mit dem <strong>Radiergummi</strong> entfernst du jede Zone,
                jeden Pfeil und jede Figur mit einem einzigen Tipp. Und mit{" "}
                <strong className="inline-flex items-center gap-0.5">
                  <Undo2 className="h-3 w-3" /> Rückgängig
                </strong>{" "}
                holst du jeden Fehler sofort zurück.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl bg-muted/50 p-3">
            <Play className="h-5 w-5 shrink-0 text-primary mt-0.5" />
            <div>
              <p className="font-semibold">4. Spielzug animieren</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Tippe unten auf <strong>+ Nächster Schritt</strong> und ziehe
                die Spieler an ihre neue Position. Die schwachen Schatten zeigen
                dir, wo sie vorher standen. Klicke dann auf{" "}
                <strong>Abspielen</strong>!
              </p>
            </div>
          </div>

          <p className="text-[11px] text-muted-foreground px-1">
            Tipp am PC: <strong>Strg+Z</strong> macht rückgängig,{" "}
            <strong>Strg+Y</strong> wiederholt, <strong>Entf</strong> löscht das
            markierte Element und <strong>Esc</strong> beendet die Auswahl.
          </p>
        </div>

        <div className="flex justify-end pt-1">
          <Button type="button" onClick={() => onOpenChange(false)}>
            Alles klar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
