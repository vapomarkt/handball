import type { LibraryBlock } from "../../schemas/training-library";

/**
 * 14 wiederverwendbare Handball-Übungsblöcke (15–40 Min.).
 * Referenzen per `drillKey` werden beim Auflösen vollständig inkl. Aufbauskizze übernommen.
 */
export const LIBRARY_BLOCKS: readonly LibraryBlock[] = [
  {
    catalogKey: "blk-standard-warmup-tw",
    title: "Standard-Warmup & Torwart-Einwerfen",
    description:
      "Bewährter 20-Minuten-Einstieg: aktiviert Beine, Passsicherheit und bindet Torwarte direkt sinnvoll mit ein.",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["GOALKEEPER_FOCUS", "RESIN_FREE"],
    phase: "WARMUP",
    tags: ["Koordination", "Torwart", "Passen & Fangen"],
    drills: [
      { drillKey: "warmup-quadrat-pass" },
      { drillKey: "warmup-tw-einwerfen-erste-welle" },
    ],
  },
  {
    catalogKey: "blk-daenisches-spilintelligens-warmup",
    title: "Dänisches Spielintelligenz-Warmup",
    description:
      "22 Minuten maximaler Spielfluss ohne Standzeiten: Dänische Acht als Pass-Rhythmus + Endzonen-Parteiball.",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "WARMUP",
    tags: ["Spilintelligens", "Passen & Fangen", "Koordination"],
    drills: [
      { drillKey: "warmup-daenische-acht" },
      { drillKey: "warmup-daenisches-zonen-parteiball" },
    ],
  },
  {
    catalogKey: "blk-praevention-warmup",
    title: "Präventions-Warmup: Schulter, Knie & Ball",
    description:
      "18-Minuten-Verletzungsschutz für Amateure: aktiviert Wurfschulter und Landemechanik vor intensiven Einheiten.",
    methodology: "MODERN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: [
      "SMALL_GROUP",
      "HALF_OR_THIRD_COURT",
      "RESIN_FREE",
      "INJURY_PREVENTION",
    ],
    phase: "WARMUP",
    tags: ["Prävention", "Athletik", "Koordination"],
    drills: [
      { drillKey: "warmup-praevention-schulter" },
      { drillKey: "warmup-praevention-knie-landung" },
    ],
  },
  {
    catalogKey: "blk-kinder-warmup-ballschule",
    title: "Kinderhandball-Warmup & Ballschule",
    description:
      "22 Minuten spielerisches Einstimmen mit maximalen Ballkontakten für Minis & E-Jugend.",
    methodology: "GERMAN",
    ageTiers: ["MINIS_E", "YOUTH_DC"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "WARMUP",
    tags: ["Kinderhandball", "Koordination", "Passen & Fangen"],
    drills: [
      { drillKey: "warmup-prellen-im-chaos" },
      { drillKey: "warmup-aufsetzer-turmball" },
    ],
  },
  {
    catalogKey: "blk-daenisches-ueberzahl-kleingruppen",
    title: "Dänisches Überzahl- & Kleingruppen-Modul",
    description:
      "30 Minuten modernes Lesen von Räumen: erst Stoßen auf die Nahtstelle, dann 3-gegen-2 Kontinuum.",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TACTICS",
    tags: ["Spilintelligens", "Überzahl", "Stoßen"],
    drills: [
      { drillKey: "tech-daenisches-stossen-nahtstelle" },
      { drillKey: "tac-daenisches-3v2-kontinuum" },
    ],
  },
  {
    catalogKey: "blk-dhb-1v1-durchbruch",
    title: "DHB 1-gegen-1 & Durchbruch-Modul",
    description:
      "30 Minuten systematische Durchbruchschule: von der isolierten Körpertäuschung bis zum 2-gegen-2 mit Kreisanspiel.",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TECHNIQUE",
    tags: ["1-gegen-1", "Kreisanspiel", "Wurftraining"],
    drills: [
      { drillKey: "tech-1v1-koerpertaeuschung" },
      { drillKey: "tech-taeuschung-kreisanspiel-2v2" },
    ],
  },
  {
    catalogKey: "blk-wurfschule-positionen",
    title: "Wurfschule & Positionsgruppen-Modul",
    description:
      "30 Minuten gezieltes Positionstraining für Rückraum, Außen und Kreisläufer (ideal als Parallel-Stationen).",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TECHNIQUE",
    tags: ["Wurftraining", "Außenwurf", "Kreisläufer"],
    drills: [
      { drillKey: "tech-rueckraum-wurfserie", durationOverride: 10 },
      { drillKey: "tech-aussenwurf-schule", durationOverride: 10 },
      { drillKey: "tech-kreislaeufer-schule", durationOverride: 10 },
    ],
  },
  {
    catalogKey: "blk-tw-spezialmodul",
    title: "Torwart-Spezialmodul: Stellungsspiel & Reaktion",
    description:
      "27 Minuten gezielte TW-Entwicklung nach dänischer Schule + explosive Nahwurf-Reaktion (ideal für Co-Trainer).",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: [
      "SMALL_GROUP",
      "HALF_OR_THIRD_COURT",
      "RESIN_FREE",
      "GOALKEEPER_FOCUS",
    ],
    phase: "TECHNIQUE",
    tags: ["Torwart", "Außenwurf", "Koordination"],
    drills: [
      { drillKey: "tech-daenische-tw-schule" },
      { drillKey: "tech-tw-nahwurf-reaktion" },
    ],
  },
  {
    catalogKey: "blk-abwehr-umschalt-6-0",
    title: "Abwehr- & Umschalt-Modul (6:0 + Tempo)",
    description:
      "Kompaktes 30-Minuten-Hauptmodul für stabile Deckungsarbeit und sofortiges Umschalten in beide Richtungen.",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    practiceContexts: ["RESIN_FREE"],
    phase: "TACTICS",
    tags: ["6:0-Abwehr", "Gegenstoß", "Rückzugsverhalten"],
    drills: [
      { drillKey: "tac-6-0-verschieben-uebergeben" },
      { drillKey: "tac-schnelle-mitte-rueckzug" },
    ],
  },
  {
    catalogKey: "blk-offensive-abwehr-3-2-1-5-1",
    title: "Offensive Abwehr: 3:2:1 & 5:1 Modul",
    description:
      "30 Minuten Ballgewinne provozieren: Grundbewegung in der 3:2:1-Deckung + „Indianer“-Spitze in der 5:1.",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TACTICS",
    tags: ["3:2:1-Abwehr", "5:1-Abwehr", "Gegenstoß"],
    drills: [
      { drillKey: "tac-3-2-1-abwehr-rtk" },
      { drillKey: "tac-5-1-abwehr-indianer" },
    ],
  },
  {
    catalogKey: "blk-tempohandball-wellen",
    title: "Tempohandball: 1./2. Welle & Umschalten",
    description:
      "30 Minuten Vollgas im Ganzfeld: 3er-Welle/Kreuz als Basis und 3-Phasen-Umschaltspiel unter Wettkampfdruck.",
    methodology: "MODERN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    practiceContexts: ["RESIN_FREE"],
    phase: "TACTICS",
    tags: ["Gegenstoß", "2. Welle", "Rückzugsverhalten"],
    drills: [
      { drillKey: "tac-dreier-welle-kreuz" },
      { drillKey: "tac-3-phasen-umschaltspiel" },
    ],
  },
  {
    catalogKey: "blk-sondersituationen-7v6-unterzahl",
    title: "Sondersituationen: 7-gegen-6 & Unterzahl",
    description:
      "30 Minuten spielentscheidende Phasen meistern: 7:6 Powerplay inkl. TW-Wechsel + kompakte 5:0-Unterzahl.",
    methodology: "MODERN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    practiceContexts: ["HALF_OR_THIRD_COURT"],
    phase: "TACTICS",
    tags: ["7-gegen-6", "Unterzahl", "Überzahl"],
    drills: [
      { drillKey: "tac-7-gegen-6-empty-goal" },
      { drillKey: "tac-unterzahl-5-gegen-6" },
    ],
  },
  {
    catalogKey: "blk-ueberzahl-abschlussspiel-cooldown",
    title: "Überzahl, Abschlussspiel & Cool-down",
    description:
      "40-Minuten-Abschlussblock vom strukturierten Überzahlspiel ins freie Spiel mit sauberem Ausklang.",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["RESIN_FREE"],
    phase: "GAME_FORM",
    tags: ["Überzahl", "Gegenstoß", "Wurftraining"],
    drills: [
      { drillKey: "game-4v3-stossen-weitergeben" },
      { drillKey: "game-abschlussspiel-schwerpunkt" },
      { drillKey: "cool-auslaufen-mobilisation" },
    ],
  },
  {
    catalogKey: "blk-kleiner-kader-halbe-halle",
    title: "Kleiner Kader / Halbe Halle – Intensiv-Hauptteil",
    description:
      "40 Minuten maximale Qualität auch bei nur 6–9 Spielern und geteilter Halle: 1:1, Sperre-Absetzen & 3:3.",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "GAME_FORM",
    tags: ["1-gegen-1", "Sperre-Absetzen", "Spilintelligens"],
    drills: [
      { drillKey: "tech-1v1-koerpertaeuschung", durationOverride: 10 },
      { drillKey: "tac-sperre-absetzen-2v2", durationOverride: 15 },
      { drillKey: "game-3v3-kleiner-kader", durationOverride: 15 },
    ],
  },
];
