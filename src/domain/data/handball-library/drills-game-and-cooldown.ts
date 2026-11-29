import type { LibraryDrill } from "../../schemas/training-library";
import { atk, ball, board, cone, def, frame, gk, pass, run, screen, shot, zone } from "./diagram-builders";

/**
 * 10 Spielformen & Wettkämpfe (GAME_FORM) + 5 Cool-down- & Athletik-Finisher (COOLDOWN).
 */
export const LIBRARY_GAME_AND_COOLDOWN_DRILLS: readonly LibraryDrill[] = [
  // ==========================================================================
  // GAME_FORM (10 Spielformen)
  // ==========================================================================
  {
    catalogKey: "game-4v3-stossen-weitergeben",
    title: "Stoßen & Weitergeben im 4-gegen-3 (Überzahl)",
    subtitle: "Strukturierte Überzahl-Spielform für sauberes Abräumen",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "GAME_FORM",
    durationMinutes: 15,
    minPlayers: 8,
    maxPlayers: 14,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["Überzahl", "Stoßen", "Passen & Fangen"],
    equipment: "Leibchen (1 Farbe), 6 Handbälle",
    description:
      "Vier Angreifer spielen gegen drei Abwehrspieler auf ein Tor. Ziel ist das konsequente Stoßen in die Lücke, um den Verteidiger zu binden und die freie Außen- oder Kreisposition freizuspielen.",
    coachingPoints:
      "Torgefahr selbst ausstrahlen, bevor gepasst wird; Ballfluss hochhalten statt im Stand prellen.",
    variations:
      "Bei 7–8 Spielern als 3-gegen-2 spielen; Zeitlimit 15 Sekunden pro Angriff für Entscheidungsdruck.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "4-gegen-3 Überzahl-Aufbau",
        "LA, RL, RM und RR gegen 3 kompakte Verteidiger; RL startet den Stoß auf die Lücke.",
        [
          gk("tw", 500, 125),
          def("d1", "D1", 320, 340),
          def("d2", "D2", 500, 345),
          def("d3", "D3", 680, 340),
          atk("la", "LA", 120, 290),
          atk("rl", "RL", 320, 540),
          atk("rm", "RM", 520, 560),
          atk("rr", "RR", 740, 535),
          ball(335, 510),
        ],
        [
          run("r1", 320, 540, 390, 415),
          pass("p1", 390, 415, 515, 480),
        ]
      ),
      frame(
        "kf-2",
        "Abräumen zur freien Seite",
        "D2 hilft nach links → RM stößt in die Lücke und legt weiter auf den freien RR.",
        [
          gk("tw", 515, 130),
          def("d1", "D1", 345, 360),
          def("d2", "D2", 455, 385),
          def("d3", "D3", 640, 355),
          atk("la", "LA", 120, 285),
          atk("rl", "RL", 385, 435),
          atk("rm", "RM", 525, 455),
          atk("rr", "RR", 745, 410),
          ball(555, 445),
        ],
        [
          pass("p2", 555, 445, 720, 415),
          shot("sh1", 745, 380, 470, 95),
        ]
      )
    ),
  },
  {
    catalogKey: "game-daenisches-4v4-turnier",
    title: "Dänisches 4-gegen-4 Halbfeld-Turnier",
    subtitle: "Maximale Ballkontakte, Kreativität & Tempo auf engem Raum",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "GAME_FORM",
    durationMinutes: 15,
    minPlayers: 8,
    maxPlayers: 16,
    hallSpace: "HALF_COURT",
    intensity: "HIGH",
    tags: ["Spilintelligens", "1-gegen-1", "Kreisanspiel"],
    equipment: "Leibchen (2–3 Farben), 2 Handbälle",
    description:
      "4-gegen-4 auf ein Tor (bei 12+ Spielern 3 Teams im fliegenden Wechsel: Wer ein Tor kassiert oder nach 2 Min. wechselt raus). Jeder Spieler muss im Angriff alle Positionen (Rückraum, Kreis, Außen) einnehmen – keine starren Rollen!",
    coachingPoints:
      "Hohe Spielfreude & Tempo fördern! Kurze Spielzeiten (2–3 Min.), damit die Intensität im 1-gegen-1 und beim Freilaufen hoch bleibt.",
    variations:
      "Regel-Impulse: Nur 1× Prellen erlaubt; Tore vom Kreis oder nach Doppelpass zählen doppelt.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "4-gegen-4 mit fließendem Raumtausch",
        "Viel Platz im Halbfeld erzwingt aktive 1-gegen-1-Duelle und ständiges Freilaufen.",
        [
          gk("tw", 500, 125),
          def("d1", "D1", 285, 340),
          def("d2", "D2", 440, 355),
          def("d3", "D3", 580, 355),
          def("d4", "D4", 730, 340),
          atk("a1", "A1", 240, 505),
          atk("a2", "A2", 475, 550),
          atk("a3", "A3", 735, 505),
          atk("a4", "A4", 515, 310),
          ball(475, 515),
        ],
        [
          run("r1", 475, 550, 395, 420),
          run("r2", 515, 310, 610, 305),
          pass("p1", 475, 515, 270, 495),
        ]
      ),
      frame(
        "kf-2",
        "Direktes Ausspielen der Lücke",
        "A1 zieht nach innen, A4 löst sich auf der Gegenseite zum freien Abschluss.",
        [
          gk("tw", 495, 130),
          def("d1", "D1", 315, 385),
          def("d2", "D2", 435, 375),
          def("d3", "D3", 575, 350),
          def("d4", "D4", 715, 340),
          atk("a1", "A1", 320, 445),
          atk("a2", "A2", 510, 520),
          atk("a3", "A3", 740, 460),
          atk("a4", "A4", 625, 305),
          ball(350, 430),
        ],
        [
          pass("p2", 350, 430, 600, 315),
          shot("sh1", 625, 275, 470, 95),
        ]
      )
    ),
  },
  {
    catalogKey: "game-6v5-ueberzahl-wettkampf",
    title: "6-gegen-5 Überzahl-Wettkampf (Zeitstrafe ausspielen)",
    subtitle: "Konsequente Chancenverwertung in jeder Überzahlsituation",
    methodology: "MODERN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    practiceContexts: ["HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "GAME_FORM",
    durationMinutes: 15,
    minPlayers: 12,
    maxPlayers: 16,
    hallSpace: "HALF_COURT",
    intensity: "HIGH",
    tags: ["Überzahl", "Außenwurf", "Kreisanspiel"],
    equipment: "Leibchen (2 Farben), 4 Handbälle",
    description:
      "Jedes Team hat 5 Überzahl-Angriffe im 6-gegen-5 (mit 1 oder 2 Kreisläufern) gegen eine kompakte 5:0-Abwehr. Ziel: Mindestens 4 von 5 Angriffen erfolgreich abschließen! Bei technischem Fehler gibt es 1 Minuspunkt.",
    coachingPoints:
      "Geduld vor Hektik! Erst die Lücke durch konsequentes Stoßen von der Mitte nach außen erarbeiten, keine Notwürfe aus 11m.",
    variations:
      "Nach 5 Angriffen Rollenwechsel – das unterlegene Team macht 10 gemeinsame Core-Wiederholungen.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "6-gegen-5 Aufbau gegen 5:0",
        "Angriff nutzt die komplette Feldbreite gegen den kompakten 5er-Riegel.",
        [
          gk("tw", 500, 125),
          def("d1", "1", 250, 315),
          def("d2", "2", 375, 340),
          def("d3", "3", 500, 335),
          def("d4", "4", 625, 340),
          def("d5", "5", 750, 315),
          atk("la", "LA", 110, 290),
          atk("rl", "RL", 295, 535),
          atk("rm", "RM", 500, 560),
          atk("rr", "RR", 705, 535),
          atk("ra", "RA", 890, 290),
          atk("km", "KM", 500, 305),
          ball(500, 525),
        ],
        [
          pass("p1", 500, 525, 680, 530),
          run("r1", 705, 535, 685, 425),
          run("r2", 890, 290, 840, 230),
        ]
      ),
      frame(
        "kf-2",
        "Abräumen auf den freien Rechtsaußen",
        "RR bindet D5 innen und spielt den scharfen Pass in den freien Lauf von RA.",
        [
          gk("tw", 540, 130),
          def("d1", "1", 275, 320),
          def("d2", "2", 405, 340),
          def("d3", "3", 525, 340),
          def("d4", "4", 645, 360),
          def("d5", "5", 735, 355),
          atk("la", "LA", 115, 290),
          atk("rl", "RL", 310, 535),
          atk("rm", "RM", 505, 540),
          atk("rr", "RR", 690, 425),
          atk("ra", "RA", 845, 230),
          atk("km", "KM", 545, 305),
          ball(720, 400),
        ],
        [
          pass("p2", 720, 400, 825, 250),
          shot("sh1", 810, 215, 470, 95),
        ]
      )
    ),
  },
  {
    catalogKey: "game-2x3v3-kinderhandball",
    title: "2×3-gegen-3 / 4+1 Spielform (DHB-Kinderhandball)",
    subtitle: "Altersgerechte Wettspielform für Minis, E- und D-Jugend",
    methodology: "GERMAN",
    ageTiers: ["MINIS_E", "YOUTH_DC"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "GAME_FORM",
    durationMinutes: 15,
    minPlayers: 8,
    maxPlayers: 16,
    hallSpace: "FULL_COURT",
    intensity: "MEDIUM",
    tags: ["Kinderhandball", "1-gegen-1", "Spilintelligens"],
    equipment: "Leibchen (2 Farben), 1 Jugendhandball, ggf. abgehängte Tore",
    description:
      "Spielform nach DHB-Kinderhandball-Konzept: In der eigenen Hälfte verteidigen 3 Kinder im 1-gegen-1 (Manndeckung), in der gegnerischen Hälfte greifen 3 Kinder frei an (nach Ballgewinn langer Pass über die Mittellinie). Alle 4 Minuten wechseln Angriffs- und Abwehrgruppe.",
    coachingPoints:
      "Viel Lob für Mut zum 1-gegen-1 und Abspielen an freie Mitspieler! Keine starren Positionen – jedes Kind lernt Angriff, Abwehr und Torwart.",
    variations:
      "Bei kleinerer Gruppe als 4+1 auf dem Querfeld (halbe Halle) mit Hütchentoren spielen.",
    courtMode: "FULL_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "2×3-gegen-3 Zonenaufteilung",
        "Links spielen 3 Angreifer (Schwarz) gegen 3 Verteidiger (Orange), rechts umgekehrt.",
        [
          gk("tw1", 80, 500),
          gk("tw2", 920, 500),
          def("o1", "O1", 265, 290),
          def("o2", "O2", 315, 500),
          def("o3", "O3", 265, 710),
          atk("s1", "S1", 340, 290),
          atk("s2", "S2", 390, 500),
          atk("s3", "S3", 340, 710),
          atk("o4", "O4", 660, 290),
          atk("o5", "O5", 610, 500),
          atk("o6", "O6", 660, 710),
          def("s4", "S4", 735, 290),
          def("s5", "S5", 685, 500),
          def("s6", "S6", 735, 710),
          ball(365, 500),
        ],
        [
          zone("z-left", 220, 120, 490, 880, "#38bdf8"),
          zone("z-right", 510, 120, 780, 880, "#22c55e"),
        ]
      ),
      frame(
        "kf-2",
        "Ballgewinn & Pass über die Mittellinie",
        "Orange erobert den Ball links und eröffnet sofort auf die eigenen 3 Angreifer in der rechten Hälfte.",
        [
          gk("tw1", 80, 500),
          gk("tw2", 920, 500),
          def("o1", "O1", 290, 310),
          def("o2", "O2", 360, 480),
          def("o3", "O3", 290, 690),
          atk("o4", "O4", 665, 275),
          atk("o5", "O5", 615, 500),
          atk("o6", "O6", 665, 725),
          def("s4", "S4", 740, 310),
          def("s5", "S5", 710, 500),
          def("s6", "S6", 740, 690),
          ball(395, 480),
        ],
        [
          pass("p1", 395, 480, 595, 500),
          run("r1", 665, 275, 760, 360),
        ]
      )
    ),
  },
  {
    catalogKey: "game-abschlussspiel-schwerpunkt",
    title: "Abschlussspiel mit Schwerpunkt-Regel",
    subtitle: "Freies 6-gegen-6 mit gezielter Regel-Steuerung zum Tagesthema",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["RESIN_FREE"],
    phase: "GAME_FORM",
    durationMinutes: 15,
    minPlayers: 8,
    maxPlayers: 16,
    hallSpace: "FULL_COURT",
    intensity: "HIGH",
    tags: ["Gegenstoß", "6:0-Abwehr", "Überzahl"],
    equipment: "Leibchen (2 Farben), 2 Handbälle",
    description:
      "Freies Spiel (5-gegen-5 oder 6-gegen-6) mit klarer Sonderregel zum Tagesthema: Tore nach Gegenstoß oder über die Außen zählen doppelt.",
    coachingPoints:
      "Wenig unterbrechen, nur 1–2 kurze Coaching-Freeze-Momente nutzen, um gute Lösungen zu loben.",
    variations:
      "Bei unter 10 Spielern auf 4-gegen-4 im Halbfeld mit schnellem Ballwechsel umstellen.",
    courtMode: "FULL_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Freies Spiel mit Schwerpunkt-Zonen",
        "Tore über die markierten Außenbahnen oder aus der 1./2. Welle zählen doppelt.",
        [
          gk("tw1", 80, 500),
          gk("tw2", 920, 500),
          atk("a1", "LA", 715, 165),
          atk("a2", "RL", 585, 320),
          atk("a3", "RM", 560, 500),
          atk("a4", "RR", 585, 680),
          atk("a5", "RA", 715, 835),
          def("d1", "1", 760, 260),
          def("d2", "2", 755, 420),
          def("d3", "3", 755, 580),
          def("d4", "4", 760, 740),
          ball(590, 500),
        ],
        [
          zone("z-top", 650, 70, 910, 220, "#22c55e"),
          zone("z-bot", 650, 780, 910, 930, "#22c55e"),
          pass("p1", 590, 500, 610, 345),
        ]
      ),
      frame(
        "kf-2",
        "Umschalten & Abschluss über Außen",
        "Nach Verlagerung auf Außen entsteht der hochprozentige Doppelpunkt-Abschluss.",
        [
          gk("tw1", 80, 500),
          gk("tw2", 915, 470),
          atk("a1", "LA", 760, 175),
          atk("a2", "RL", 640, 325),
          atk("a3", "RM", 600, 500),
          atk("a4", "RR", 620, 680),
          atk("a5", "RA", 725, 830),
          def("d1", "1", 760, 290),
          def("d2", "2", 755, 440),
          def("d3", "3", 755, 590),
          def("d4", "4", 760, 735),
          ball(665, 305),
        ],
        [
          zone("z-top", 650, 70, 910, 220, "#22c55e"),
          zone("z-bot", 650, 780, 910, 930, "#22c55e"),
          pass("p2", 665, 305, 745, 195),
          shot("sh1", 790, 200, 935, 520),
        ]
      )
    ),
  },
  {
    catalogKey: "game-crunchtime-simulation",
    title: "Crunchtime-Simulation (Letzte 2 Min., -1 Tor Rückstand)",
    subtitle: "Nervenstärke, Time-Out-Absprache & kluge Entscheidungen unter Druck",
    methodology: "MODERN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    practiceContexts: ["RESIN_FREE"],
    phase: "GAME_FORM",
    durationMinutes: 15,
    minPlayers: 10,
    maxPlayers: 16,
    hallSpace: "FULL_COURT",
    intensity: "HIGH",
    tags: ["Crunchtime", "7-gegen-6", "5:1-Abwehr", "Schnelle Mitte"],
    equipment: "Leibchen (2 Farben), Stoppuhr / Hallenuhr, 2 Handbälle",
    description:
      "Realistische Schlussphasen-Szenarien mit laufender Hallenuhr: Team A liegt 2:00 Minuten vor Schluss mit 1 Tor hinten (Ballbesitz Team B!). Beide Teams bekommen 30 Sekunden Team-Time-Out, um ihre Taktik (offensive Deckung/Manndeckung, 7:6, Zeitspiel) selbst festzulegen.",
    coachingPoints:
      "Trainer greift während der 2 Minuten nicht ein! Danach 2 Minuten gemeinsames Fazit: Wer hat Verantwortung übernommen? War die Abwehr-Taktik klar abgesprochen?",
    variations:
      "Szenario 2: 90 Sekunden, Gleichstand, eigene Unterzahl; Szenario 3: 45 Sekunden, +1 Tor Führung (Ball sicher halten!).",
    courtMode: "FULL_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Offensives Pressing bei -1 Tor",
        "Team A deckt extrem offensiv (Manndeckung/5:1), um Ballgewinne zu erzwingen.",
        [
          gk("tw1", 80, 500),
          gk("tw2", 920, 500),
          atk("b1", "B1", 560, 250),
          atk("b2", "B2", 520, 500),
          atk("b3", "B3", 560, 750),
          def("a1", "A1", 615, 270),
          def("a2", "A2", 580, 500),
          def("a3", "A3", 615, 730),
          ball(520, 470),
        ],
        [
          zone("z1", 500, 120, 670, 880, "#ef4444"),
          run("r1", 580, 500, 545, 500),
        ]
      ),
      frame(
        "kf-2",
        "Ballgewinn & schneller Ausgleich",
        "Nach erzwungenem Fehlpass sofortiger Sprint aufs gegnerische Tor vor Ablauf der Uhr.",
        [
          gk("tw1", 80, 500),
          gk("tw2", 920, 500),
          def("a1", "A1", 340, 290),
          def("a2", "A2", 380, 520),
          atk("b1", "B1", 460, 440),
          ball(365, 315),
        ],
        [
          run("r2", 340, 290, 235, 385),
          shot("sh1", 230, 390, 55, 515),
        ]
      )
    ),
  },
  {
    catalogKey: "game-passives-spiel-4-paesse",
    title: "Passives Spiel: Max. 4 Pässe nach Warnzeichen",
    subtitle: "Klare Abschlusslösungen statt Hektik bei drohendem Zeitspiel",
    methodology: "MODERN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    practiceContexts: ["HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "GAME_FORM",
    durationMinutes: 12,
    minPlayers: 10,
    maxPlayers: 14,
    hallSpace: "HALF_COURT",
    intensity: "HIGH",
    tags: ["Crunchtime", "Sperre-Absetzen", "Wurftraining"],
    equipment: "Leibchen (2 Farben), 4 Handbälle",
    description:
      "6-gegen-6 im Halbfeld. Jeder Angriff beginnt direkt mit erhobenem Arm des Trainers („Passives Spiel – noch 4 Pässe!“). Der Angriff muss in maximal 4 Pässen eine klare Wurfchance herausspielen – die Abwehr will den Freiwurf oder Block erzwingen.",
    coachingPoints:
      "Keine Alibi-Querpässe verschwenden! Sofortige 1-gegen-1-Aktion oder klare Sperre-Absetzen-Lösung suchen; Freiwurf am 9m zählt als Bonus-Situation.",
    variations:
      "Reduzieren auf nur 2 Pässe nach Freiwurf am 9m.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Warnzeichen: Noch 4 Pässe!",
        "RM startet sofort mit Druck auf die Mitte; KM stellt eine direkte Sperre für RL.",
        [
          gk("tw", 500, 125),
          def("d2", "2", 355, 345),
          def("d3", "3", 465, 335),
          def("d4", "4", 575, 335),
          def("d5", "5", 685, 345),
          atk("rl", "RL", 320, 540),
          atk("rm", "RM", 505, 560),
          atk("rr", "RR", 700, 535),
          atk("km", "KM", 415, 325),
          ball(505, 525),
        ],
        [
          screen("sc1", 415, 325, 370, 345),
          pass("p1", 505, 525, 355, 480),
          run("r1", 320, 540, 385, 430),
        ]
      ),
      frame(
        "kf-2",
        "Konsequenter Abschluss innerhalb 4 Pässen",
        "RL nutzt die Sperre für den direkten Sprungwurf über den Block.",
        [
          gk("tw", 495, 130),
          def("d2", "2", 375, 360),
          def("d3", "3", 465, 350),
          def("d4", "4", 575, 340),
          def("d5", "5", 680, 345),
          atk("rl", "RL", 390, 425),
          atk("rm", "RM", 510, 535),
          atk("rr", "RR", 695, 515),
          atk("km", "KM", 425, 315),
          ball(405, 395),
        ],
        [
          shot("sh1", 405, 395, 540, 95),
        ]
      )
    ),
  },
  {
    catalogKey: "game-abwehrwechsel-signal",
    title: "Spontaner Abwehrwechsel (6:0 ↔ 5:1) auf Signal",
    subtitle: "Taktische Flexibilität in Abwehr und Angriff live schulen",
    methodology: "MODERN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    practiceContexts: ["HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "GAME_FORM",
    durationMinutes: 15,
    minPlayers: 12,
    maxPlayers: 14,
    hallSpace: "HALF_COURT",
    intensity: "HIGH",
    tags: ["6:0-Abwehr", "5:1-Abwehr", "Spilintelligens"],
    equipment: "Leibchen (2 Farben), 4 Handbälle",
    description:
      "6-gegen-6 im Halbfeld. Auf Handzeichen/Zuruf des Trainers (oder nach jedem Freiwurf) wechselt die Abwehr sofort von 6:0 auf 5:1 (oder 3:2:1) und zurück. Der Angriff muss den Systemwechsel sofort erkennen und sein Spiel anpassen (z. B. Übergang gegen 5:1).",
    coachingPoints:
      "Abwehr: Lautes Kommando („5-1!“ / „6-0!“), klare Zuordnung wer rausgeht. Angriff: Nicht blind den alten Spielzug weiterlaufen, sondern Kopf hoch!",
    variations:
      "Abwehrchef im Innenblock darf den Wechsel selbstständig ansagen statt der Trainer.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Start in 6:0-Deckung",
        "Kompakter 6:0-Verbund am 6m-Kreis; Trainer gibt Signal zum Wechsel.",
        [
          gk("tw", 500, 125),
          def("d1", "1", 215, 305),
          def("d2", "2", 345, 340),
          def("d3", "3", 455, 335),
          def("d4", "4", 555, 335),
          def("d5", "5", 665, 340),
          def("d6", "6", 785, 305),
          atk("rl", "RL", 295, 545),
          atk("rm", "RM", 500, 585),
          atk("rr", "RR", 705, 545),
          ball(500, 550),
        ],
        [
          run("r1", 455, 335, 500, 485),
          run("r2", 555, 335, 500, 335),
        ]
      ),
      frame(
        "kf-2",
        "Blitzschnell in 5:1-Deckung",
        "D3 tritt explosiv auf RM heraus; D4 rückt ins Zentrum ein – Angriff reagiert sofort.",
        [
          gk("tw", 500, 125),
          def("d1", "1", 215, 305),
          def("d2", "2", 355, 340),
          def("d3", "3", 500, 485),
          def("d4", "4", 500, 335),
          def("d5", "5", 645, 340),
          def("d6", "6", 785, 305),
          atk("rl", "RL", 295, 545),
          atk("rm", "RM", 500, 600),
          atk("rr", "RR", 705, 545),
          ball(500, 565),
        ],
        [
          zone("z1", 450, 445, 550, 535, "#ef4444"),
          pass("p1", 500, 565, 325, 545),
        ]
      )
    ),
  },
  {
    catalogKey: "game-freiwurf-zeitdruck-wettkampf",
    title: "Freiwurf- & Zeitdruck-Wettkampf am 9m",
    subtitle: "Standardsituationen & letzter Wurf spielnah trainieren",
    methodology: "MODERN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "GAME_FORM",
    durationMinutes: 12,
    minPlayers: 8,
    maxPlayers: 14,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["Wurftraining", "Sperre-Absetzen", "Crunchtime"],
    equipment: "8 Handbälle, Leibchen",
    description:
      "Zwei Teams treten in je 6 Freiwurf-Situationen am 9m gegeneinander an: 3× mit 1 Pass + Abschluss (5 Sekunden Uhr), 3× direkter Freiwurf nach Ablauf der Spielzeit über/neben den 4er-Block.",
    coachingPoints:
      "Klare Rollen bei Freiwurf-Varianten (Wer führt aus? Wer sperrt? Wer wirft?). Beim direkten Freiwurf: sauberer Ausfallschritt um den Block statt wildem Gewaltwurf.",
    variations:
      "Jeder Spieler muss einmal als Werfer oder Ausführender dran sein.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Freiwurf am 9m mit Sperre",
        "RM führt aus, KM sperrt den äußeren Blockspieler; RL läuft mit Tempo in den Wurf.",
        [
          gk("tw", 500, 125),
          def("d1", "1", 390, 355),
          def("d2", "2", 450, 350),
          def("d3", "3", 510, 350),
          def("d4", "4", 570, 355),
          atk("rm", "RM", 480, 440),
          atk("rl", "RL", 285, 545),
          atk("km", "KM", 355, 365),
          ball(480, 415),
        ],
        [
          screen("sc1", 355, 365, 385, 355),
          pass("p1", 480, 415, 355, 455),
          run("r1", 285, 545, 345, 435),
        ]
      ),
      frame(
        "kf-2",
        "Direkter Abschluss am Block vorbei",
        "RL nimmt den Pass im Sprung an und wirft an der gestellten Sperre vorbei ins Tor.",
        [
          gk("tw", 495, 130),
          def("d1", "1", 395, 355),
          def("d2", "2", 450, 350),
          def("d3", "3", 510, 350),
          def("d4", "4", 570, 355),
          atk("rm", "RM", 480, 440),
          atk("rl", "RL", 340, 430),
          atk("km", "KM", 355, 365),
          ball(355, 400),
        ],
        [
          shot("sh1", 355, 400, 545, 95),
        ]
      )
    ),
  },
  {
    catalogKey: "game-7m-gegenstoss-duell",
    title: "7-Meter- & Gegenstoß-Duell (Torwart vs. Feldspieler)",
    subtitle: "Hoher Spaßfaktor + Nervenstärke unter Wettkampfdruck",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE", "GOALKEEPER_FOCUS"],
    phase: "GAME_FORM",
    durationMinutes: 10,
    minPlayers: 6,
    maxPlayers: 18,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["Torwart", "Wurftraining", "Gegenstoß", "Crunchtime"],
    equipment: "8 Handbälle",
    description:
      "Wettkampf Team Torwarte gegen Team Feldspieler (oder 2 Teams gegeneinander): Im Wechsel 1× freier Gegenstoß-Alleingang ab Mittellinie und 1× 7-Meter-Strafwurf. Jede Parade bringt dem TW-Team 2 Punkte, jedes Tor dem Feld-Team 1 Punkt.",
    coachingPoints:
      "Feldspieler: Blick hoch auf den TW, erst täuschen dann platziert abschließen! Torwart: ruhig bleiben, spät reagieren, Winkel aktiv verkürzen.",
    variations:
      "Perfekt als motivierendes Finish vor dem Cool-down am Abschlusstraining vor dem Spieltag.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Duell 1: Freier Gegenstoß ab Mittellinie",
        "Angreifer A1 startet mit Ball von der Mittellinie ins 1-gegen-0-Duell mit dem TW.",
        [
          gk("tw", 500, 165),
          atk("a1", "A1", 500, 820),
          atk("a2", "7m", 500, 375),
          ball(500, 785),
        ],
        [
          run("r1", 500, 820, 500, 345),
          shot("sh1", 500, 325, 545, 95),
        ]
      ),
      frame(
        "kf-2",
        "Duell 2: 7-Meter unter Druck",
        "Direkt im Anschluss tritt der 7m-Schütze an der 7m-Linie gegen den TW an.",
        [
          gk("tw", 500, 195),
          atk("a2", "7m", 500, 375),
          ball(500, 345),
        ],
        [
          shot("sh2", 500, 345, 455, 95),
          zone("z1", 435, 72, 565, 115, "#facc15"),
        ]
      )
    ),
  },
  {
    catalogKey: "game-3v3-kleiner-kader",
    title: "Intensives 3-gegen-3 auf ein Tor (Kleiner Kader / Halbe Halle)",
    subtitle: "Die Amateur-Lösung, wenn nur 6–9 Spieler in der Halle sind",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "GAME_FORM",
    durationMinutes: 15,
    minPlayers: 6,
    maxPlayers: 10,
    hallSpace: "HALF_COURT",
    intensity: "HIGH",
    tags: ["1-gegen-1", "Spilintelligens", "Sperre-Absetzen"],
    equipment: "Leibchen (1 Farbe), 2 Handbälle",
    description:
      "3-gegen-3 auf ein Tor (bei 7–9 Spielern mit 1–3 fliegenden Auswechselspielern oder 1 neutralem Joker). Nach Ballgewinn muss die Abwehr den Ball erst hinter die 9m-Linie (oder Mittellinie) spielen, bevor sie angreift – genau wie Streetball im Handball!",
    coachingPoints:
      "Extrem viele 1-gegen-1- und 2-gegen-2-Aktionen! Angreifer ständig in Bewegung (Sperre-Absetzen, Einlaufen), Abwehr kommuniziert lautstark beim Übernehmen.",
    variations:
      "Mit nur 1 Torwart spielen beide Teams auf dasselbe Tor; ohne TW auf Kastenziel / abgehängte Torecken.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "3-gegen-3 auf ein Tor",
        "Viel Raum für 1-gegen-1 und 2-gegen-2-Kooperation – ideal bei kleinem Kader.",
        [
          gk("tw", 500, 125),
          def("d1", "D1", 340, 355),
          def("d2", "D2", 500, 365),
          def("d3", "D3", 660, 355),
          atk("a1", "A1", 285, 535),
          atk("a2", "A2", 500, 565),
          atk("a3", "A3", 715, 535),
          ball(500, 530),
        ],
        [
          run("r1", 285, 535, 420, 360),
          pass("p1", 500, 530, 685, 530),
        ]
      ),
      frame(
        "kf-2",
        "Ballwechsel über die 9m-Reset-Zone",
        "Bei Ballgewinn spielt die Abwehr kurz über die gelbe Reset-Zone zurück und startet ihren Angriff.",
        [
          gk("tw", 500, 125),
          def("d1", "D1", 355, 425),
          def("d2", "D2", 510, 625),
          def("d3", "D3", 680, 440),
          atk("a1", "A1", 390, 365),
          atk("a2", "A2", 535, 385),
          atk("a3", "A3", 665, 365),
          ball(375, 455),
        ],
        [
          zone("z-reset", 180, 560, 820, 680, "#facc15"),
          pass("p2", 375, 455, 505, 600),
        ]
      )
    ),
  },

  // ==========================================================================
  // COOLDOWN (5 Cool-down- & Athletik-Finisher)
  // ==========================================================================
  {
    catalogKey: "cool-auslaufen-mobilisation",
    title: "Auslaufen, Mobilisation & kurze Abschlussrunde",
    subtitle: "Bewährter Trainingsausklang für Regeneration & Team-Feedback",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE", "INJURY_PREVENTION"],
    phase: "COOLDOWN",
    durationMinutes: 10,
    minPlayers: 4,
    maxPlayers: 20,
    hallSpace: "HALF_COURT",
    intensity: "LOW",
    tags: ["Athletik", "Prävention"],
    equipment: null,
    description:
      "Lockeres Auslaufen, 5 Minuten Dehnen (Schulter, Hüfte, Wade) und 2 Minuten kurzes Feedback aus der Mannschaft.",
    coachingPoints:
      "Ein positives Highlight benennen und organisatorische Infos fürs Wochenende (Treffpunkt, Trikots) klären.",
    variations:
      "Bei intensiver Einheit Fokus auf ruhige Atmung und Waden/Oberschenkel.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Lockeres Auslaufen im Kreis",
        "2–3 Minuten lockeres Traben und Ausschütteln entlang der Hallenlinien.",
        [
          atk("a1", "1", 240, 520),
          atk("a2", "2", 500, 470),
          atk("a3", "3", 760, 520),
          atk("a4", "4", 760, 780),
          atk("a5", "5", 500, 830),
          atk("a6", "6", 240, 780),
        ],
        [
          run("r1", 240, 520, 480, 475),
          run("r2", 500, 470, 745, 515),
          run("r3", 760, 780, 520, 825),
        ]
      ),
      frame(
        "kf-2",
        "Dehnen & Abschlusskreis",
        "Gemeinsamer Mobilisations-Kreis in der Hallenmitte mit kurzem Team-Feedback.",
        [
          atk("a1", "1", 390, 580),
          atk("a2", "2", 500, 540),
          atk("a3", "3", 610, 580),
          atk("a4", "4", 610, 700),
          atk("a5", "5", 500, 740),
          atk("a6", "6", 390, 700),
        ],
        [
          zone("z1", 350, 505, 650, 775, "#22c55e"),
        ]
      )
    ),
  },
  {
    catalogKey: "cool-schulter-bws-regeneration",
    title: "Schulter- & BWS-Cool-down (Wurfarm-Regeneration)",
    subtitle: "Gezielte Entlastung nach wurfintensiven Einheiten",
    methodology: "MODERN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE", "INJURY_PREVENTION"],
    phase: "COOLDOWN",
    durationMinutes: 8,
    minPlayers: 4,
    maxPlayers: 20,
    hallSpace: "THIRD_COURT",
    intensity: "LOW",
    tags: ["Prävention", "Athletik", "Wurftraining"],
    equipment: "Optional Turnmatten",
    description:
      "Geführtes 8-Minuten-Programm im Sitzkreis: 1) Sleeper-Stretch / hintere Schulterkapsel (sanft!), 2) Brustwirbelsäulen-Rotation („Open Book“) in Seitenlage, 3) Brustmuskel- & Lat-Dehnung, 4) 60 Sekunden ruhige Nasen-Bauchatmung.",
    coachingPoints:
      "Niemals in stechenden Schmerz dehnen! Gleichmäßig ausatmen, um den Muskeltonus in Wurfschulter und Nacken spürbar herunterzufahren.",
    variations:
      "Partnerweise sanfte Schulterblatt-Lockerung oder Blackroll für Brustwirbelsäule.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Mobilisations-Reihen auf Matten",
        "Spieler sitzen locker mit genügend Armfreiheit für BWS-Rotation und Schulter-Stretch.",
        [
          atk("a1", "1", 260, 560),
          atk("a2", "2", 420, 560),
          atk("a3", "3", 580, 560),
          atk("a4", "4", 740, 560),
          atk("a5", "5", 340, 740),
          atk("a6", "6", 500, 740),
          atk("a7", "7", 660, 740),
        ],
        [
          zone("z1", 190, 490, 810, 815, "#22c55e"),
        ]
      ),
      frame(
        "kf-2",
        "Seitenwechsel & Atem-Reset",
        "Beide Seiten symmetrisch mobilisieren und mit ruhiger Atmung abschließen.",
        [
          atk("a1", "1", 260, 560),
          atk("a2", "2", 420, 560),
          atk("a3", "3", 580, 560),
          atk("a4", "4", 740, 560),
          atk("a5", "5", 340, 740),
          atk("a6", "6", 500, 740),
          atk("a7", "7", 660, 740),
        ],
        [
          zone("z2", 190, 490, 810, 815, "#38bdf8"),
        ]
      )
    ),
  },
  {
    catalogKey: "cool-handball-core-zweikampf",
    title: "Handball-Core & Zweikampf-Stabilität (ohne Geräte)",
    subtitle: "10-Minuten-Athletik-Finisher für Körperspannung in Luft & Abwehr",
    methodology: "MODERN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE", "INJURY_PREVENTION"],
    phase: "COOLDOWN",
    durationMinutes: 10,
    minPlayers: 4,
    maxPlayers: 20,
    hallSpace: "THIRD_COURT",
    intensity: "MEDIUM",
    tags: ["Athletik", "Prävention"],
    equipment: "1 Handball pro Paar",
    description:
      "Partner-Zirkel (30 Sek. Belastung / 15 Sek. Pause, 2 Runden): 1) Unterarmstütz mit Handball-Rollen zum Partner, 2) Seitstütz mit Hüft-Stabilität, 3) Ausfallschritt-Rotation mit Ball, 4) Partner-Schiebeduell Schulter-an-Schulter im tiefen Abwehrstand.",
    coachingPoints:
      "Saubere Körperlinie statt Rekordzeit! Rumpfspannung entscheidet über Wurfqualität im Sprung und Standfestigkeit im 1-gegen-1.",
    variations:
      "Für D-/C-Jugend mit spielerischen Partner-Aufgaben (z. B. Ball im Plank unter dem Bauch durchrollen).",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Partner-Paare im Core-Zirkel",
        "Paare arbeiten gegenüber mit 1 Handball auf 2m Abstand (Plank-Pass & Rotation).",
        [
          atk("a1", "A1", 320, 540),
          def("b1", "B1", 680, 540),
          atk("a2", "A2", 320, 720),
          def("b2", "B2", 680, 720),
          ball(355, 540, "ba1"),
          ball(355, 720, "ba2"),
        ],
        [
          pass("p1", 355, 540, 645, 540),
          pass("p2", 355, 720, 645, 720),
        ]
      ),
      frame(
        "kf-2",
        "Zweikampf-Stabilität im tiefen Stand",
        "Partner rücken zusammen: kontrolliertes Gleichgewichts- und Abwehr-Stabilitätsspiel.",
        [
          atk("a1", "A1", 460, 540),
          def("b1", "B1", 540, 540),
          atk("a2", "A2", 460, 720),
          def("b2", "B2", 540, 720),
        ],
        [
          zone("z1", 405, 490, 595, 775, "#facc15"),
        ]
      )
    ),
  },
  {
    catalogKey: "cool-daenischer-passkreis-reset",
    title: "Dänischer Passkreis & Atem-Reset",
    subtitle: "Lockeres Runterfahren mit Ballgefühl & Gemeinschaft",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "COOLDOWN",
    durationMinutes: 8,
    minPlayers: 6,
    maxPlayers: 18,
    hallSpace: "THIRD_COURT",
    intensity: "LOW",
    tags: ["Passen & Fangen", "Koordination"],
    equipment: "2 Handbälle",
    description:
      "Alle stehen im großen Kreis und passen 1–2 Bälle ruhig im Gehen (nur schwache Hand, Bodenpässe, gefühlvolle Heber). Währenddessen fasst reihum jeder Spieler in 1 Satz zusammen, was heute gut lief – am Ende 2 Minuten gemeinsames Ausschütteln.",
    coachingPoints:
      "Schafft eine positive, ruhige Teamkultur nach harten Einheiten – Trainer moderiert knapp und lässt Spieler selbst reflektieren.",
    variations:
      "Mit Trickpässen (Rückenpass, Bodenheber) für entspannten Ausklang.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Ruhiger Passkreis im Zentrum",
        "Weiche, gefühlvolle Pässe mit der schwachen Hand quer durch den Kreis.",
        [
          atk("a1", "1", 500, 470),
          atk("a2", "2", 690, 545),
          atk("a3", "3", 730, 710),
          atk("a4", "4", 585, 845),
          atk("a5", "5", 415, 845),
          atk("a6", "6", 270, 710),
          atk("a7", "7", 310, 545),
          ball(500, 505),
        ],
        [
          pass("p1", 500, 505, 425, 810),
          pass("p2", 425, 810, 675, 565),
        ]
      ),
      frame(
        "kf-2",
        "Reflexionskreis & Abschluss",
        "Alle rücken enger zusammen für kurzes positives Team-Feedback und Wochenend-Infos.",
        [
          atk("a1", "1", 500, 545),
          atk("a2", "2", 615, 595),
          atk("a3", "3", 640, 700),
          atk("a4", "4", 560, 780),
          atk("a5", "5", 440, 780),
          atk("a6", "6", 360, 700),
          atk("a7", "7", 385, 595),
        ],
        [
          zone("z1", 325, 510, 675, 815, "#22c55e"),
        ]
      )
    ),
  },
  {
    catalogKey: "cool-kinder-abschluss-konzentration",
    title: "Ruhiges Abschluss- & Konzentrationsspiel (Kinderhandball)",
    subtitle: "Spielerisches Runterfahren für Minis & E-Jugend",
    methodology: "GERMAN",
    ageTiers: ["MINIS_E", "YOUTH_DC"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "COOLDOWN",
    durationMinutes: 8,
    minPlayers: 6,
    maxPlayers: 18,
    hallSpace: "THIRD_COURT",
    intensity: "LOW",
    tags: ["Kinderhandball", "Koordination"],
    equipment: "1–2 Bälle, optional 1 Hütchen",
    description:
      "Die Kinder sitzen im Kreis (z. B. „Stille Ball-Post“, „Ball-Kreisen auf Zeit“ oder „Reaktions-Klatsch“): Ein Ball wandert lautlos im Kreis, die Kinder beruhigen Puls und Atmung, danach gemeinsamer Team-Schlachtruf zum Abschied.",
    coachingPoints:
      "Kinder gehen mit einem Lächeln und ruhigem Puls aus der Halle – Eltern schätzen den strukturierten, pünktlichen Abschluss.",
    variations:
      "Zielrollen: Jedes Kind versucht, seinen Ball so nah wie möglich an das Hütchen in der Kreismitte zu rollen.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Zielrollen im Sitzkreis",
        "Alle Kinder sitzen im Kreis und rollen ihren Ball gefühlvoll ans Mittelhütchen.",
        [
          cone("c1", 500, 665),
          atk("a1", "1", 500, 480),
          atk("a2", "2", 685, 575),
          atk("a3", "3", 685, 760),
          atk("a4", "4", 500, 855),
          atk("a5", "5", 315, 760),
          atk("a6", "6", 315, 575),
          ball(350, 595),
        ],
        [
          pass("p1", 350, 595, 485, 655),
        ]
      ),
      frame(
        "kf-2",
        "Gemeinsamer Team-Schlachtruf",
        "Hände in der Mitte zusammen – positiver, motivierender Trainingsabschluss.",
        [
          atk("a1", "1", 500, 575),
          atk("a2", "2", 590, 620),
          atk("a3", "3", 590, 715),
          atk("a4", "4", 500, 760),
          atk("a5", "5", 410, 715),
          atk("a6", "6", 410, 620),
        ],
        [
          zone("z1", 375, 540, 625, 795, "#22c55e"),
        ]
      )
    ),
  },
];
