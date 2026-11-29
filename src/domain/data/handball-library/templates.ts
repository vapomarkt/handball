import type { LibraryTemplate } from "../../schemas/training-library";

/**
 * 10 komplette, praxisfertige Trainingsvorlagen (60–90 Min.)
 * aus dänischer, deutscher (DHB-RTK) und moderner Handball-Praxis.
 */
export const LIBRARY_TEMPLATES: readonly LibraryTemplate[] = [
  {
    catalogKey: "tpl-standard-6-0-tempo-ueberzahl",
    title: "Standard-Training: 6:0-Abwehr, Tempo & Überzahl (90 Min.)",
    focus: "Aktive 6:0-Abwehr, schnelles Umschalten und sauberes Überzahlspiel",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    practiceContexts: ["RESIN_FREE"],
    targetDurationMinutes: 90,
    intensity: "MEDIUM",
    hallSpace: "FULL_COURT",
    tags: ["6:0-Abwehr", "Gegenstoß", "Überzahl", "Torwart"],
    teamNotice:
      "Bitte 10 Minuten früher in der Halle sein – wir starten pünktlich mit Ball-Warmup!",
    coachPrepNotes:
      "Hütchen und Leibchen vorab bereitlegen. Bei weniger als 10 Spielern das Abschlussspiel auf 4-gegen-4 im Halbfeld anpassen.",
    blockKeys: [
      "blk-standard-warmup-tw",
      "blk-abwehr-umschalt-6-0",
      "blk-ueberzahl-abschlussspiel-cooldown",
    ],
  },
  {
    catalogKey: "tpl-daenische-schule-spilintelligens",
    title: "Dänische Schule: Spilintelligens & Kleingruppen-Kontinuum (90 Min.)",
    focus: "Spielfluss ohne Wartezeit, Räume lesen im 3:2/4:4 & Entscheidungsfreude",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    targetDurationMinutes: 90,
    intensity: "HIGH",
    hallSpace: "HALF_COURT",
    tags: ["Spilintelligens", "Überzahl", "Stoßen", "Passen & Fangen"],
    teamNotice:
      "Heute viel Spieltempo und kurze Wechsel – ausreichend Wasser mitbringen!",
    coachPrepNotes:
      "Wenig unterbrechen! Mit gezielten Fragen coachen („Welche Lücke ging auf?“) statt starre Laufwege vorzugeben.",
    blockKeys: [
      "blk-daenisches-spilintelligens-warmup",
      "blk-daenisches-ueberzahl-kleingruppen",
      "blk-kleiner-kader-halbe-halle",
    ],
  },
  {
    catalogKey: "tpl-halbe-halle-kleiner-kader",
    title: "Halbe Halle / Kleiner Kader (6–9 Spieler) – Intensiv (75 Min.)",
    focus: "Maximale Ballkontakte trotz kleiner Gruppe: 1-gegen-1, 2-gegen-2 & 3:3",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    targetDurationMinutes: 75,
    intensity: "HIGH",
    hallSpace: "HALF_COURT",
    tags: ["1-gegen-1", "Sperre-Absetzen", "Spilintelligens"],
    teamNotice:
      "Kompakte, intensive Einheit in der halben Halle – jeder ist permanent im Spiel!",
    coachPrepNotes:
      "Ideal bei Ferien, Krankheitswelle oder Hallenteilung. Bei nur 1 Torwart wechseln die Teams nach Ballgewinn über die 9m-Reset-Zone.",
    blockKeys: [
      "blk-daenisches-spilintelligens-warmup",
      "blk-kleiner-kader-halbe-halle",
    ],
  },
  {
    catalogKey: "tpl-wurf-positionstraining-tw",
    title: "Wurf-, Abschluss- & Positionstraining + Torwart (90 Min.)",
    focus: "Wurftechnik Rückraum/Außen/Kreis und systematisches TW-Stellungsspiel",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: [
      "SMALL_GROUP",
      "HALF_OR_THIRD_COURT",
      "RESIN_FREE",
      "GOALKEEPER_FOCUS",
    ],
    targetDurationMinutes: 90,
    intensity: "MEDIUM",
    hallSpace: "HALF_COURT",
    tags: ["Wurftraining", "Torwart", "Außenwurf", "Kreisläufer", "Prävention"],
    teamNotice:
      "Heute Schwerpunkt Wurfschule & Torwart – wir starten mit Schulter-Aktivierung!",
    coachPrepNotes:
      "Wenn ein Co-Trainer da ist, kann das Torwart-Spezialmodul parallel zur Wurfschule auf der zweiten Seite laufen.",
    blockKeys: [
      "blk-praevention-warmup",
      "blk-wurfschule-positionen",
      "blk-tw-spezialmodul",
    ],
  },
  {
    catalogKey: "tpl-offensive-abwehr-3-2-1-5-1",
    title: "Offensive Abwehrschule: 3:2:1 & 5:1 + Ballgewinne (90 Min.)",
    focus: "Aktives Herausspielen, Passweg-Jagd und direktes Umschalten",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["HALF_OR_THIRD_COURT", "RESIN_FREE"],
    targetDurationMinutes: 90,
    intensity: "HIGH",
    hallSpace: "FULL_COURT",
    tags: ["3:2:1-Abwehr", "5:1-Abwehr", "Gegenstoß", "1-gegen-1"],
    teamNotice:
      "Heute aktive Abwehrarbeit und Tempo – Leibchen bereithalten, volle Konzentration!",
    coachPrepNotes:
      "Auf saubere Beinarbeit statt unnötiger 2-Minuten-Fouls achten. Viel verbales Feedback zur Kommunikation einfordern.",
    blockKeys: [
      "blk-standard-warmup-tw",
      "blk-offensive-abwehr-3-2-1-5-1",
      "blk-ueberzahl-abschlussspiel-cooldown",
    ],
  },
  {
    catalogKey: "tpl-moderner-handball-sondersituationen",
    title: "Moderner Handball: 7-gegen-6, Unterzahl & Spielabschluss (90 Min.)",
    focus: "Souverän in Überzahl, 7:6 Powerplay und 2-Minuten-Unterzahl",
    methodology: "MODERN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    practiceContexts: ["HALF_OR_THIRD_COURT"],
    targetDurationMinutes: 90,
    intensity: "HIGH",
    hallSpace: "FULL_COURT",
    tags: ["7-gegen-6", "Unterzahl", "Überzahl", "Crunchtime"],
    teamNotice:
      "Heute trainieren wir spielentscheidende Sondersituationen (7:6 & Unterzahl).",
    coachPrepNotes:
      "Ein markantes Leibchen für den 7. Feldspieler bereitlegen und vorab klare Wechselzuständigkeiten für den Torwart festlegen.",
    blockKeys: [
      "blk-standard-warmup-tw",
      "blk-sondersituationen-7v6-unterzahl",
      "blk-ueberzahl-abschlussspiel-cooldown",
    ],
  },
  {
    catalogKey: "tpl-saisonvorbereitung-tempo-praevention",
    title: "Saisonvorbereitung: Tempo, 2. Welle & Prävention (90 Min.)",
    focus: "Hohe Umschalt-Intensität sauber eingebettet in Schulter-/Knie-Schutz",
    methodology: "MODERN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    practiceContexts: ["RESIN_FREE", "INJURY_PREVENTION"],
    targetDurationMinutes: 90,
    intensity: "HIGH",
    hallSpace: "FULL_COURT",
    tags: ["Gegenstoß", "2. Welle", "Prävention", "Athletik"],
    teamNotice:
      "Intensive Vorbereitungseinheit mit Tempo-Fokus – genug zu trinken mitbringen!",
    coachPrepNotes:
      "Zwischen den hochintensiven Wellen-Blöcken konsequent 2–3 Min. Trinkpausen einplanen, um Technikqualität zu halten.",
    blockKeys: [
      "blk-praevention-warmup",
      "blk-tempohandball-wellen",
      "blk-ueberzahl-abschlussspiel-cooldown",
    ],
  },
  {
    catalogKey: "tpl-spieltags-abschlusstraining",
    title: "Spieltags-Abschlusstraining: Spielfluss, Überzahl & Lockerheit (75 Min.)",
    focus: "Frische Beine, Selbstvertrauen im Abschluss & abgestimmte Überzahl",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["HALF_OR_THIRD_COURT", "RESIN_FREE"],
    targetDurationMinutes: 75,
    intensity: "LOW",
    hallSpace: "HALF_COURT",
    tags: ["Spilintelligens", "Überzahl", "Torwart", "Wurftraining"],
    teamNotice:
      "Lockeres, spritziges Abschlusstraining fürs Wochenende – volle Konzentration bei kurzer Belastung!",
    coachPrepNotes:
      "Keine harten Zweikämpfe mehr 24–48h vor dem Spiel! Fokus auf Erfolgserlebnisse für Werfer und Torwarte.",
    blockKeys: [
      "blk-daenisches-spilintelligens-warmup",
      "blk-daenisches-ueberzahl-kleingruppen",
      "blk-tw-spezialmodul",
    ],
  },
  {
    catalogKey: "tpl-jugend-dc-rtk-grundlagen",
    title: "Jugend-Grundlagen (D-/C-Jugend, DHB-RTK): 1:1 & Überzahl (75 Min.)",
    focus: "Individuelle Durchbruchstärke, sauberes Passen & Kleingruppen-Überzahl",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    targetDurationMinutes: 75,
    intensity: "MEDIUM",
    hallSpace: "HALF_COURT",
    tags: ["1-gegen-1", "Überzahl", "Koordination", "Kreisanspiel"],
    teamNotice:
      "Bitte pünktlich umgezogen in der Halle sein – wir starten direkt mit Ball!",
    coachPrepNotes:
      "Altersgerecht harzfrei aufgebaut. Viel positives Feedback für mutige 1-gegen-1-Aktionen und sauberes Freilaufen.",
    blockKeys: [
      "blk-standard-warmup-tw",
      "blk-dhb-1v1-durchbruch",
      "blk-daenisches-ueberzahl-kleingruppen",
    ],
  },
  {
    catalogKey: "tpl-kinderhandball-minis-e",
    title: "Kinderhandball (Minis / E-Jugend): Ballschule & Spielspaß (60 Min.)",
    focus: "Freude am Ball, sicheres Fangen/Prellen, Werfen & freies Spielen",
    methodology: "GERMAN",
    ageTiers: ["MINIS_E"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    targetDurationMinutes: 60,
    intensity: "LOW",
    hallSpace: "HALF_COURT",
    tags: ["Kinderhandball", "Koordination", "Passen & Fangen", "Wurftraining"],
    teamNotice:
      "Hallenschuhe, Trinkflasche und gute Laune mitbringen – wir spielen viel mit Ball!",
    coachPrepNotes:
      "Stationen kurz halten (max. 8–10 Min.), kaum Wartezeiten. Alle Kinder rotieren durch alle Aufgaben inkl. Tor.",
    blockKeys: [
      "blk-kinder-warmup-ballschule",
      "blk-dhb-1v1-durchbruch",
    ],
  },
];
