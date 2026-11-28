import {
  CreateDrillInput,
  CreateTrainingBlockInput,
  CreateTrainingPlanInput,
  TrainingScope,
} from "../schemas/training";

/**
 * Kuratiertes Handball-Starterpaket für Hobby- & Jugendtrainer.
 * Kann per 1 Klick (idempotent) in Team- oder Vereinsbibliothek übernommen werden.
 */

export interface StarterPackDefinition {
  drills: Array<Omit<CreateDrillInput, "teamScope" | "scope">>;
  blocks: Array<
    Omit<CreateTrainingBlockInput, "teamScope" | "scope" | "items"> & {
      drillTitles: Array<{
        drillTitle: string;
        durationOverride?: number;
        notes?: string;
      }>;
    }
  >;
  templates: Array<{
    title: string;
    focus: string;
    targetDurationMinutes: number;
    intensity: "LOW" | "MEDIUM" | "HIGH";
    hallSpace: "THIRD_COURT" | "HALF_COURT" | "FULL_COURT" | "OUTDOOR_GYM";
    tags: string[];
    teamNotice: string;
    coachPrepNotes: string;
    blockTitles: string[];
  }>;
}

export const HANDBALL_STARTER_PACK: StarterPackDefinition = {
  drills: [
    {
      title: "Koordinations- & Pass-Warmup im Quadrat",
      description:
        "Spieler laufen im Viereck mit Ballstaffetten, kurzen Richtungswechseln und Direktpässen im Lauf. Nach 5 Minuten zweiten Ball dazunehmen.",
      coachingPoints:
        "Blick hoch vor dem Fangen, saubere Beinarbeit bei Richtungswechseln, frühzeitig anspielbereit machen.",
      variations:
        "Leichter: mit 1 Ball starten. Schwerer: nur schwache Hand oder Prellen verboten.",
      phase: "WARMUP",
      durationMinutes: 10,
      minPlayers: 6,
      maxPlayers: 18,
      hallSpace: "HALF_COURT",
      intensity: "LOW",
      tags: ["Koordination", "Passen & Fangen"],
      equipment: "4 Hütchen, 4 Handbälle",
      referenceUrl: null,
      tacticPlayId: null,
    },
    {
      title: "Torwart-Einwerfen mit 1.-Welle-Pass",
      description:
        "Halbrechts und Halblinks werfen den Torwart systematisch warm (erst hoch/tief angesagt, dann frei). Nach jeder Parade leitet der Torwart sofort den langen Pass auf den startenden Außen ein.",
      coachingPoints:
        "Werfer zielen sauber für den Torwart; Außen starten erst bei Ballberührung, Blickkontakt mit dem TW halten.",
      variations:
        "Bei 2 Torwarten schneller Wechsel nach je 5 Würfen; bei 1 Torwart kurze Trinkpause einbauen.",
      phase: "WARMUP",
      durationMinutes: 10,
      minPlayers: 6,
      maxPlayers: 16,
      hallSpace: "FULL_COURT",
      intensity: "MEDIUM",
      tags: ["Torwart", "Gegenstoß", "Wurftraining"],
      equipment: "12 Handbälle, 2 Hütchen",
      referenceUrl: null,
      tacticPlayId: null,
    },
    {
      title: "1-gegen-1 Körpertäuschung mit Abschluss",
      description:
        "Angreifer startet von 11 Metern mit Ball auf einen aktiven Abwehrspieler zu, setzt Körpertäuschung (Wurfhand- oder Gegenhandseite) und schließt frei am 6m-Kreis ab.",
      coachingPoints:
        "Tiefer Körperschwerpunkt, erster Schritt explosiv am Verteidiger vorbei, Ball sicher am Körper führen.",
      variations:
        "Leichter: Abwehrspieler zunächst mit Händen hinter dem Rücken. Schwerer: Hilfsverteidiger rückt ein → Pass zum Kreis.",
      phase: "TECHNIQUE",
      durationMinutes: 15,
      minPlayers: 6,
      maxPlayers: 16,
      hallSpace: "HALF_COURT",
      intensity: "MEDIUM",
      tags: ["1-gegen-1", "Wurftraining", "Stoßen"],
      equipment: "8 Handbälle, 4 Hütchen",
      referenceUrl: null,
      tacticPlayId: null,
    },
    {
      title: "6:0-Abwehr: Verschieben, Helfen & Übergeben",
      description:
        "4 Abwehrspieler gegen 4 Rückraum-/Kreisangreifer. Ballseite tritt aktiv auf 8–9m heraus, Nachbar sichert den Kreis ab, Übergabe bei Kreuzen laut ansagen.",
      coachingPoints:
        "Lautstarke Kommunikation („Meiner!“, „Wechsel!“), Arme hoch beim Heraustreten, nicht zu früh springen.",
      variations:
        "Bei weniger Spielern als 3-gegen-3 auf einer Seite; später um Außen auf 5:5 oder 6:6 erweitern.",
      phase: "TACTICS",
      durationMinutes: 15,
      minPlayers: 8,
      maxPlayers: 14,
      hallSpace: "HALF_COURT",
      intensity: "HIGH",
      tags: ["6:0-Abwehr", "Kreisanspiel"],
      equipment: "Leibchen (2 Farben), 6 Handbälle",
      referenceUrl: null,
      tacticPlayId: null,
    },
    {
      title: "Schnelle Mitte & Rückzugsverhalten",
      description:
        "Nach jedem Torabschluss startet die Verteidigung sofort den Gegenstoß über die schnelle Mitte; die bisherige Angriffsmannschaft sprintet mit klaren Zuordnungen zurück.",
      coachingPoints:
        "Zuerst das Zentrum schließen (Mitte vor Außen), im Rückwärtslaufen Ball und Gegenspieler gleichzeitig im Blick behalten.",
      variations:
        "Ohne Prellen für höheres Passtempo; Zusatzpunkt, wenn der Abschluss in unter 7 Sekunden erfolgt.",
      phase: "TACTICS",
      durationMinutes: 15,
      minPlayers: 10,
      maxPlayers: 16,
      hallSpace: "FULL_COURT",
      intensity: "HIGH",
      tags: ["Gegenstoß", "Rückzugsverhalten", "Schnelle Mitte"],
      equipment: "Leibchen (2 Farben), 4 Handbälle",
      referenceUrl: null,
      tacticPlayId: null,
    },
    {
      title: "Stoßen & Weitergeben im 4-gegen-3 (Überzahl)",
      description:
        "Vier Angreifer spielen gegen drei Abwehrspieler auf ein Tor. Ziel ist das konsequente Stoßen in die Lücke, um den Verteidiger zu binden und die freie Außen- oder Kreisposition freizuspielen.",
      coachingPoints:
        "Torgefahr selbst ausstrahlen, bevor gepasst wird; Ballfluss hochhalten statt im Stand prellen.",
      variations:
        "Bei 7–8 Spielern als 3-gegen-2 spielen; Zeitlimit 15 Sekunden pro Angriff für Entscheidungsdruck.",
      phase: "GAME_FORM",
      durationMinutes: 15,
      minPlayers: 8,
      maxPlayers: 14,
      hallSpace: "HALF_COURT",
      intensity: "MEDIUM",
      tags: ["Überzahl", "Stoßen", "Passen & Fangen"],
      equipment: "Leibchen (1 Farbe), 6 Handbälle",
      referenceUrl: null,
      tacticPlayId: null,
    },
    {
      title: "Abschlussspiel mit Schwerpunkt-Regel",
      description:
        "Freies Spiel (5-gegen-5 oder 6-gegen-6) mit klarer Sonderregel zum Tagesthema: Tore nach Gegenstoß oder über die Außen zählen doppelt.",
      coachingPoints:
        "Wenig unterbrechen, nur 1–2 kurze Coaching-Freeze-Momente nutzen, um gute Lösungen zu loben.",
      variations:
        "Bei unter 10 Spielern auf 4-gegen-4 im Halbfeld mit schnellem Ballwechsel umstellen.",
      phase: "GAME_FORM",
      durationMinutes: 15,
      minPlayers: 8,
      maxPlayers: 16,
      hallSpace: "FULL_COURT",
      intensity: "HIGH",
      tags: ["Gegenstoß", "6:0-Abwehr", "Überzahl"],
      equipment: "Leibchen (2 Farben), 2 Handbälle",
      referenceUrl: null,
      tacticPlayId: null,
    },
    {
      title: "Auslaufen, Mobilisation & kurze Abschlussrunde",
      description:
        "Lockeres Auslaufen, 5 Minuten Dehnen (Schulter, Hüfte, Wade) und 2 Minuten kurzes Feedback aus der Mannschaft.",
      coachingPoints:
        "Ein positives Highlight benennen und organisatorische Infos fürs Wochenende (Treffpunkt, Trikots) klären.",
      variations: "Bei intensiver Einheit Fokus auf ruhige Atmung und Waden/Oberschenkel.",
      phase: "COOLDOWN",
      durationMinutes: 10,
      minPlayers: 4,
      maxPlayers: 20,
      hallSpace: "HALF_COURT",
      intensity: "LOW",
      tags: ["Athletik"],
      equipment: null,
      referenceUrl: null,
      tacticPlayId: null,
    },
  ],
  blocks: [
    {
      title: "Standard-Warmup & Torwart-Einwerfen",
      description:
        "Bewährter 20-Minuten-Einstieg: aktiviert Beine, Passsicherheit und bindet Torwarte direkt sinnvoll mit ein.",
      phase: "WARMUP",
      tags: ["Koordination", "Torwart", "Passen & Fangen"],
      drillTitles: [
        { drillTitle: "Koordinations- & Pass-Warmup im Quadrat" },
        { drillTitle: "Torwart-Einwerfen mit 1.-Welle-Pass" },
      ],
    },
    {
      title: "Abwehr- & Umschalt-Modul (6:0 + Tempo)",
      description:
        "Kompaktes 30-Minuten-Hauptmodul für stabile Deckungsarbeit und sofortiges Umschalten in beide Richtungen.",
      phase: "TACTICS",
      tags: ["6:0-Abwehr", "Gegenstoß", "Rückzugsverhalten"],
      drillTitles: [
        { drillTitle: "6:0-Abwehr: Verschieben, Helfen & Übergeben" },
        { drillTitle: "Schnelle Mitte & Rückzugsverhalten" },
      ],
    },
    {
      title: "Überzahl, Abschlussspiel & Cool-down",
      description:
        "40-Minuten-Abschlussblock vom strukturierten Überzahlspiel ins freie Spiel mit sauberem Ausklang.",
      phase: "GAME_FORM",
      tags: ["Überzahl", "Gegenstoß", "Wurftraining"],
      drillTitles: [
        { drillTitle: "Stoßen & Weitergeben im 4-gegen-3 (Überzahl)" },
        { drillTitle: "Abschlussspiel mit Schwerpunkt-Regel" },
        { drillTitle: "Auslaufen, Mobilisation & kurze Abschlussrunde" },
      ],
    },
  ],
  templates: [
    {
      title: "Standard-Training: 6:0-Abwehr, Tempo & Überzahl (90 Min.)",
      focus: "Aktive 6:0-Abwehr, schnelles Umschalten und sauberes Überzahlspiel",
      targetDurationMinutes: 90,
      intensity: "MEDIUM",
      hallSpace: "FULL_COURT",
      tags: ["6:0-Abwehr", "Gegenstoß", "Überzahl", "Torwart"],
      teamNotice:
        "Bitte 10 Minuten früher in der Halle sein – wir starten pünktlich mit Ball-Warmup!",
      coachPrepNotes:
        "Hütchen und Leibchen vorab bereitlegen. Bei weniger als 10 Spielern das Abschlussspiel auf 4-gegen-4 im Halbfeld anpassen.",
      blockTitles: [
        "Standard-Warmup & Torwart-Einwerfen",
        "Abwehr- & Umschalt-Modul (6:0 + Tempo)",
        "Überzahl, Abschlussspiel & Cool-down",
      ],
    },
  ],
};

export function buildStarterDrillInput(
  drill: StarterPackDefinition["drills"][number],
  scope: TrainingScope
): CreateDrillInput {
  return {
    ...drill,
    scope,
    teamScope: scope,
  };
}

export function buildStarterTemplateDefaults(
  tpl: StarterPackDefinition["templates"][number],
  scope: TrainingScope
): Omit<CreateTrainingPlanInput, "blocks" | "phases"> {
  return {
    title: tpl.title,
    focus: tpl.focus,
    eventId: null,
    sourceTemplateId: null,
    isTemplate: true,
    scope,
    status: "PLANNED",
    tags: tpl.tags,
    intensity: tpl.intensity,
    hallSpace: tpl.hallSpace,
    targetDurationMinutes: tpl.targetDurationMinutes,
    isSharedWithTeam: false,
    teamNotice: tpl.teamNotice,
    coachPrepNotes: tpl.coachPrepNotes,
    sessionRating: null,
  };
}
