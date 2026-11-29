import type { LibraryDrill } from "../../schemas/training-library";
import { atk, ball, board, cone, def, frame, gk, pass, run, shot, zone } from "./diagram-builders";

/**
 * 12 kuratierte Aufwärm-, Koordinations-, Kinderhandball- & Präventionsübungen
 * (Dänische Schule, Deutsche Schule / DHB-RTK & Moderner Handball).
 */
export const LIBRARY_WARMUP_DRILLS: readonly LibraryDrill[] = [
  {
    catalogKey: "warmup-daenische-acht",
    title: "Dänische Acht (Dansk 8-tal)",
    subtitle: "Der dänische Pass- & Lauf-Klassiker ohne Wartezeit",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "WARMUP",
    durationMinutes: 10,
    minPlayers: 6,
    maxPlayers: 16,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["Passen & Fangen", "Koordination", "Spilintelligens"],
    equipment: "4 Hütchen, 2–3 Handbälle",
    description:
      "Drei Spieler (oder drei kleine Gruppen) bewegen sich im stetigen Achter-Lauf zwischen 9m und Mittellinie. Wer passt, läuft im Bogen hinter dem Passempfänger herum auf die nächste Bahn – der Ball wandert im hohen Rhythmus quer über das Feld, bevor die nächste Welle startet.",
    coachingPoints:
      "Ball im Laufen annehmen (nicht abstoppen!), Schultern früh zur nächsten Passrichtung eindrehen, scharfe Brust- und Bodenpässe auf Augenhöhe. Blick vor dem Fangen heben.",
    variations:
      "Leichter: 1 Ball, 3 Schritte erlaubt. Schwerer: 2 Bälle gegenläufig, 1-Kontakt-Direktpass oder Abschluss am 6m-Kreis am Ende der Bahn.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Start in der Achter-Bahn",
        "Mitte (A2) eröffnet nach links auf A1 und umläuft A1 außen herum.",
        [
          cone("c1", 200, 560),
          cone("c2", 800, 560),
          atk("a1", "A1", 260, 620),
          atk("a2", "A2", 500, 660),
          atk("a3", "A3", 740, 620),
          ball(500, 625),
        ],
        [
          pass("p1", 500, 625, 290, 620),
          run("r1", 500, 660, 210, 530),
          run("r2", 260, 620, 480, 560),
        ]
      ),
      frame(
        "kf-2",
        "Seitenwechsel zur rechten Bahn",
        "A1 zieht ins Zentrum und spielt auf A3; A2 rückt links nach, A1 umläuft A3.",
        [
          cone("c1", 200, 560),
          cone("c2", 800, 560),
          atk("a1", "A1", 490, 570),
          atk("a2", "A2", 240, 550),
          atk("a3", "A3", 740, 600),
          ball(515, 570),
        ],
        [
          pass("p2", 515, 570, 710, 595),
          run("r3", 490, 570, 790, 520),
          run("r4", 740, 600, 520, 650),
        ]
      ),
      frame(
        "kf-3",
        "Kontinuum zurück nach links",
        "A3 bringt den Ball wieder über die Mitte zu A2 – permanenter Spielfluss ohne Standzeit.",
        [
          cone("c1", 200, 560),
          cone("c2", 800, 560),
          atk("a1", "A1", 760, 550),
          atk("a2", "A2", 260, 600),
          atk("a3", "A3", 510, 640),
          ball(485, 635),
        ],
        [
          pass("p3", 485, 635, 290, 605),
          run("r5", 510, 640, 210, 535),
        ]
      )
    ),
  },
  {
    catalogKey: "warmup-daenisches-chaos-passspiel",
    title: "Dänisches Chaos-Passspiel (2–3 Bälle)",
    subtitle: "Wahrnehmung, Kommunikation & periphere Übersicht",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "WARMUP",
    durationMinutes: 10,
    minPlayers: 6,
    maxPlayers: 18,
    hallSpace: "HALF_COURT",
    intensity: "LOW",
    tags: ["Passen & Fangen", "Koordination", "Spilintelligens"],
    equipment: "3–4 Handbälle, 4 Hütchen",
    description:
      "Alle Spieler bewegen sich frei in einem markierten Feld (z. B. zwischen 9m und Mittellinie). 2 bis 3 Bälle laufen gleichzeitig: Erst Blickkontakt + Namen rufen, dann passen und sofort in einen freien Raum lösen.",
    coachingPoints:
      "Lautstarke Kommunikation („Hier!“, Name), nach jedem Pass sofort explosiv in eine neue Gasse starten – nie stehenbleiben und dem eigenen Pass zuschauen.",
    variations:
      "Zusatzaufgaben nach dem Pass: 360°-Drehung, kurze Bodenberührung oder Sonderball (andere Farbe) nur mit der schwachen Hand spielen.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Freie Bewegung mit 2 Bällen",
        "Spieler suchen Blickkontakt im Feld; nach jedem Pass sofort Raumwechsel.",
        [
          cone("c1", 150, 440),
          cone("c2", 850, 440),
          cone("c3", 150, 880),
          cone("c4", 850, 880),
          atk("a1", "1", 260, 540),
          atk("a2", "2", 520, 520),
          atk("a3", "3", 740, 580),
          atk("a4", "4", 320, 780),
          atk("a5", "5", 660, 800),
          atk("a6", "6", 480, 690),
          ball(290, 545, "b1"),
          ball(635, 785, "b2"),
        ],
        [
          zone("z1", 150, 440, 850, 880, "#38bdf8"),
          pass("p1", 290, 545, 495, 525),
          pass("p2", 635, 785, 505, 705),
          run("r1", 260, 540, 340, 680),
          run("r2", 660, 800, 740, 690),
        ]
      ),
      frame(
        "kf-2",
        "Freilaufen nach Abspiel",
        "Bälle wandern sofort weiter in freie Räume; Spieler kreuzen aktiv das Zentrum.",
        [
          cone("c1", 150, 440),
          cone("c2", 850, 440),
          cone("c3", 150, 880),
          cone("c4", 850, 880),
          atk("a1", "1", 340, 680),
          atk("a2", "2", 540, 530),
          atk("a3", "3", 730, 520),
          atk("a4", "4", 260, 780),
          atk("a5", "5", 740, 690),
          atk("a6", "6", 480, 660),
          ball(565, 530, "b1"),
          ball(455, 675, "b2"),
        ],
        [
          zone("z1", 150, 440, 850, 880, "#38bdf8"),
          pass("p3", 565, 530, 705, 525),
          pass("p4", 455, 675, 290, 770),
          run("r3", 540, 530, 420, 580),
        ]
      )
    ),
  },
  {
    catalogKey: "warmup-daenisches-zonen-parteiball",
    title: "Dänisches Zonen-Parteiball (Endzonen-Handball)",
    subtitle: "Spielerisches Aufwärmen mit sofortiger Spielintelligenz",
    methodology: "DANISH",
    ageTiers: ["MINIS_E", "YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "WARMUP",
    durationMinutes: 12,
    minPlayers: 6,
    maxPlayers: 16,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["Spilintelligens", "Passen & Fangen", "Koordination"],
    equipment: "Leibchen (2 Farben), 4 Hütchen, 1 Handball",
    description:
      "Zwei Teams spielen ohne Tor im Halbfeld auf zwei markierte Endzonen (oder Matten). Ein Punkt zählt, wenn ein Mitspieler den Ball kontrolliert in der gegnerischen Endzone fängt (ohne Prellen!). Bei Ballverlust sofortiger Wechsel.",
    coachingPoints:
      "Breite und Tiefe im Feld schaffen statt Balltraube! Vor dem Fangen bereits wissen, wo der nächste freie Mitspieler steht; Abwehr deckt aktiv Passwege.",
    variations:
      "Punkt nur nach Bodenpass oder Sprungpass; Joker-Spieler (immer im Ballbesitz-Team) sorgt für Überzahl und höheres Tempo.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Aufbau mit zwei Endzonen",
        "Orange greift auf die obere Zone an; Schwarz verteidigt die Passwege.",
        [
          atk("a1", "A1", 250, 760),
          atk("a2", "A2", 520, 700),
          atk("a3", "A3", 770, 620),
          atk("a4", "A4", 360, 540),
          def("d1", "D1", 330, 690),
          def("d2", "D2", 560, 620),
          def("d3", "D3", 700, 560),
          def("d4", "D4", 440, 510),
          ball(520, 668),
        ],
        [
          zone("z-top", 120, 420, 880, 510, "#22c55e"),
          zone("z-bot", 120, 840, 880, 930, "#38bdf8"),
          pass("p1", 520, 668, 745, 625),
          run("r1", 360, 540, 260, 465),
          run("r2", 770, 620, 730, 535),
        ]
      ),
      frame(
        "kf-2",
        "Einlaufen in die Zielzone",
        "A3 verlagert den Ball diagonal auf A4, der sich im Rücken der Abwehr löst.",
        [
          atk("a1", "A1", 280, 690),
          atk("a2", "A2", 510, 650),
          atk("a3", "A3", 730, 550),
          atk("a4", "A4", 270, 465),
          def("d1", "D1", 340, 630),
          def("d2", "D2", 560, 590),
          def("d3", "D3", 670, 540),
          def("d4", "D4", 450, 515),
          ball(700, 545),
        ],
        [
          zone("z-top", 120, 420, 880, 510, "#22c55e"),
          zone("z-bot", 120, 840, 880, 930, "#38bdf8"),
          pass("p2", 700, 545, 305, 470),
        ]
      )
    ),
  },
  {
    catalogKey: "warmup-daenisches-dreieck-kontinuum",
    title: "Dänisches Dreieck- & Rauten-Kontinuum",
    subtitle: "Passen, Stoßen & Positionswechsel im Rhythmus",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "WARMUP",
    durationMinutes: 10,
    minPlayers: 6,
    maxPlayers: 14,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["Stoßen", "Passen & Fangen", "Koordination"],
    equipment: "4 Hütchen, 4 Handbälle",
    description:
      "Aufbau einer Raute am 9m–14m-Bereich (LA, RL, RM, RR). Spieler stoßen dynamisch auf das Hütchen vor sich, passen sauber im Lauf weiter und rücken eine Position im Uhrzeigersinn nach – nach 5 Minuten Richtungswechsel.",
    coachingPoints:
      "Immer im Bogen anlaufen (Tiefe holen!), Ball in der Vorwärtsbewegung fangen, Pass vor dem Körper spielen ohne Tempo zu verlieren.",
    variations:
      "Nach jedem dritten Pass schließt RR/RL per Sprungwurf auf das Tor ab; zweiten Ball zeitversetzt starten.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Rauten-Aufbau im Rückraum",
        "A1 stößt auf die Lücke, passt zu A2 und rückt im Bogen nach rechts auf.",
        [
          cone("c1", 280, 480),
          cone("c2", 500, 450),
          cone("c3", 720, 480),
          atk("a1", "A1", 240, 660),
          atk("a2", "A2", 500, 620),
          atk("a3", "A3", 760, 660),
          atk("a4", "A4", 500, 820),
          ball(265, 640),
        ],
        [
          run("r1", 240, 660, 290, 520),
          pass("p1", 290, 520, 485, 515),
          run("r2", 500, 620, 500, 500),
        ]
      ),
      frame(
        "kf-2",
        "Weiterleiten & Nachrücken",
        "A2 nimmt den Ball im Vorwärtslaufen an und spielt auf den einlaufenden A3.",
        [
          cone("c1", 280, 480),
          cone("c2", 500, 450),
          cone("c3", 720, 480),
          atk("a1", "A1", 320, 530),
          atk("a2", "A2", 500, 510),
          atk("a3", "A3", 740, 550),
          atk("a4", "A4", 310, 740),
          ball(525, 510),
        ],
        [
          pass("p2", 525, 510, 715, 540),
          run("r3", 500, 510, 660, 680),
          run("r4", 310, 740, 240, 640),
        ]
      )
    ),
  },
  {
    catalogKey: "warmup-quadrat-pass",
    title: "Koordinations- & Pass-Warmup im Quadrat",
    subtitle: "Bewährter Hallen-Einstieg mit Ballstaffetten",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "WARMUP",
    durationMinutes: 10,
    minPlayers: 6,
    maxPlayers: 18,
    hallSpace: "HALF_COURT",
    intensity: "LOW",
    tags: ["Koordination", "Passen & Fangen"],
    equipment: "4 Hütchen, 4 Handbälle",
    description:
      "Spieler laufen im Viereck mit Ballstaffetten, kurzen Richtungswechseln und Direktpässen im Lauf. Nach 5 Minuten zweiten Ball dazunehmen.",
    coachingPoints:
      "Blick hoch vor dem Fangen, saubere Beinarbeit bei Richtungswechseln, frühzeitig anspielbereit machen.",
    variations:
      "Leichter: mit 1 Ball starten. Schwerer: nur schwache Hand oder Prellen verboten.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Pass im Quadrat + Nachlaufen",
        "An jeder Ecke stehen 2–4 Spieler. Pass zur nächsten Ecke, dann koordinativer Laufweg hinterher.",
        [
          cone("c1", 220, 480),
          cone("c2", 780, 480),
          cone("c3", 780, 840),
          cone("c4", 220, 840),
          atk("a1", "1", 220, 520),
          atk("a2", "2", 740, 480),
          atk("a3", "3", 780, 800),
          atk("a4", "4", 260, 840),
          ball(255, 510, "b1"),
          ball(750, 800, "b2"),
        ],
        [
          pass("p1", 255, 510, 710, 485),
          run("r1", 220, 520, 680, 515),
          pass("p2", 750, 800, 295, 835),
          run("r2", 780, 800, 340, 810),
        ]
      ),
      frame(
        "kf-2",
        "Diagonal-Variante",
        "Nach 5 Minuten Richtungswechsel oder Diagonalpässe mit kurzem Zwischensprint zur Mitte.",
        [
          cone("c1", 220, 480),
          cone("c2", 780, 480),
          cone("c3", 780, 840),
          cone("c4", 220, 840),
          atk("a1", "1", 720, 490),
          atk("a2", "2", 780, 780),
          atk("a3", "3", 280, 830),
          atk("a4", "4", 220, 540),
          ball(745, 520, "b1"),
          ball(255, 805, "b2"),
        ],
        [
          pass("p3", 745, 520, 775, 750),
          pass("p4", 255, 805, 225, 575),
        ]
      )
    ),
  },
  {
    catalogKey: "warmup-tannenbaum",
    title: "Tannenbaum-Übung (Klassiker: Passen, Laufen & Werfen)",
    subtitle: "Deutscher Hallen-Klassiker für Tempo, Timing & Abschluss",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "WARMUP",
    durationMinutes: 12,
    minPlayers: 8,
    maxPlayers: 18,
    hallSpace: "FULL_COURT",
    intensity: "MEDIUM",
    tags: ["Passen & Fangen", "Gegenstoß", "Wurftraining"],
    equipment: "8 Handbälle, 4 Hütchen",
    description:
      "Links und rechts am Feld stehen Anspielstationen wie Äste eines Tannenbaums (auf 9m, Mittellinie, gegnerische 9m). Der Läufer startet von der Grundlinie, spielt Doppelpässe im Wechsel links/rechts über das gesamte Feld und schließt per Sprungwurf ab. Danach rückt er an die erste Station.",
    coachingPoints:
      "Läufer bleibt zentral im Tempo, Stationen passen rechtzeitig in den Lauf (nicht in den Rücken!), sauberer Abschluss am Ende ohne Schrittfehler.",
    variations:
      "Halbe Halle: verkürzter Tannenbaum mit 2 Stationen je Seite; schwerer: Bodenpass oder Rückhand-Anspiel einbauen.",
    courtMode: "FULL_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Start am eigenen Kreis",
        "Läufer A1 startet zentral und spielt ersten Doppelpass mit Station S1 (links).",
        [
          gk("tw", 925, 500),
          atk("a1", "A1", 190, 500),
          atk("s1", "S1", 340, 210),
          atk("s2", "S2", 520, 790),
          atk("s3", "S3", 680, 220),
          ball(225, 485),
        ],
        [
          run("r1", 190, 500, 420, 500),
          pass("p1", 225, 485, 330, 240),
          pass("p2", 355, 240, 430, 470),
        ]
      ),
      frame(
        "kf-2",
        "Doppelpass über S2 & S3",
        "Im Vollsprint folgt der Doppelpass nach rechts (S2) und wieder links (S3).",
        [
          gk("tw", 925, 500),
          atk("a1", "A1", 500, 500),
          atk("s1", "S1", 340, 210),
          atk("s2", "S2", 520, 790),
          atk("s3", "S3", 680, 220),
          ball(515, 535),
        ],
        [
          run("r2", 500, 500, 740, 500),
          pass("p3", 515, 535, 520, 755),
          pass("p4", 545, 760, 620, 520),
          pass("p5", 625, 480, 675, 255),
        ]
      ),
      frame(
        "kf-3",
        "Abschluss am 6m-Kreis",
        "S3 legt final in den Lauf von A1 zum freien Sprungwurf auf den Torwart.",
        [
          gk("tw", 925, 500),
          atk("a1", "A1", 755, 500),
          atk("s1", "S1", 340, 210),
          atk("s2", "S2", 520, 790),
          atk("s3", "S3", 680, 220),
          ball(785, 500),
        ],
        [
          pass("p6", 690, 255, 745, 470),
          shot("sh1", 785, 500, 935, 475),
        ]
      )
    ),
  },
  {
    catalogKey: "warmup-stern-passen",
    title: "Stern-Passen (5-Eck-Klassiker)",
    subtitle: "Passschärfe, Orientierung & Antritt im Rhythmus",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "WARMUP",
    durationMinutes: 10,
    minPlayers: 5,
    maxPlayers: 15,
    hallSpace: "HALF_COURT",
    intensity: "LOW",
    tags: ["Passen & Fangen", "Koordination"],
    equipment: "5 Hütchen, 2 Handbälle",
    description:
      "5 Positionen bilden ein Fünfeck (Stern). Jeder Spieler passt schräg über das Zentrum zur übernächsten Station und sprintet seinem Pass (oder einer definierten Station) nach. Ab Minute 4 mit 2 Bällen.",
    coachingPoints:
      "Klarer Blickkontakt vor jedem Pass, entgegenkommen beim Fangen (Ball entgegengehen!), saubere Wurfhand-Technik statt Schlenzen.",
    variations:
      "Richtungswechsel auf Trainerpfiff; Pass mit der schwachen Hand; nach dem Fangen 1× tief prellen und weiterspielen.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Stern-Passwege im 5-Eck",
        "A1 passt diagonal zu A3 und läuft seinem Pass nach; A3 spielt weiter zu A5.",
        [
          atk("a1", "1", 500, 440),
          atk("a2", "2", 790, 590),
          atk("a3", "3", 680, 860),
          atk("a4", "4", 320, 860),
          atk("a5", "5", 210, 590),
          ball(525, 470),
        ],
        [
          pass("p1", 525, 470, 665, 830),
          run("r1", 500, 440, 645, 800),
          pass("p2", 650, 845, 240, 610),
        ]
      ),
      frame(
        "kf-2",
        "Zweiter Ball im Stern",
        "A5 spielt diagonal zu A2, A2 zu A4, A4 zurück zu A1 – geschlossener Stern.",
        [
          atk("a1", "1", 670, 850),
          atk("a2", "2", 790, 590),
          atk("a3", "3", 230, 600),
          atk("a4", "4", 320, 860),
          atk("a5", "5", 500, 450),
          ball(250, 590, "b1"),
          ball(760, 620, "b2"),
        ],
        [
          pass("p3", 250, 590, 755, 590),
          pass("p4", 760, 620, 355, 845),
          pass("p5", 340, 830, 490, 480),
        ]
      )
    ),
  },
  {
    catalogKey: "warmup-tw-einwerfen-erste-welle",
    title: "Torwart-Einwerfen mit 1.-Welle-Pass",
    subtitle: "Systematisches TW-Warmup direkt kombiniert mit Konterstart",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["GOALKEEPER_FOCUS", "RESIN_FREE"],
    phase: "WARMUP",
    durationMinutes: 10,
    minPlayers: 6,
    maxPlayers: 16,
    hallSpace: "FULL_COURT",
    intensity: "MEDIUM",
    tags: ["Torwart", "Gegenstoß", "Wurftraining"],
    equipment: "12 Handbälle, 2 Hütchen",
    description:
      "Halbrechts und Halblinks werfen den Torwart systematisch warm (erst hoch/tief angesagt, dann frei). Nach jeder Parade leitet der Torwart sofort den langen Pass auf den startenden Außen ein.",
    coachingPoints:
      "Werfer zielen sauber für den Torwart; Außen starten erst bei Ballberührung, Blickkontakt mit dem TW halten.",
    variations:
      "Bei 2 Torwarten schneller Wechsel nach je 5 Würfen; bei 1 Torwart kurze Trinkpause einbauen.",
    courtMode: "FULL_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Systematisches Einwerfen",
        "RL wirft sauber in die angesagte Ecke; TW hält, LA macht sich am linken Flügel startbereit.",
        [
          gk("tw", 85, 500),
          atk("rl", "RL", 340, 320),
          atk("rr", "RR", 340, 680),
          atk("la", "LA", 380, 140),
          ball(310, 335),
        ],
        [
          shot("s1", 310, 335, 105, 470),
          run("r1", 380, 140, 740, 190),
        ]
      ),
      frame(
        "kf-2",
        "1.-Welle-Eröffnungspass",
        "TW leitet unmittelbar nach der Parade den präzisen langen Pass auf den startenden LA ein.",
        [
          gk("tw", 120, 500),
          atk("rl", "RL", 350, 350),
          atk("rr", "RR", 340, 680),
          atk("la", "LA", 710, 190),
          ball(155, 480),
        ],
        [
          pass("p1", 155, 480, 685, 200),
          run("r2", 710, 190, 830, 380),
        ]
      )
    ),
  },
  {
    catalogKey: "warmup-aufsetzer-turmball",
    title: "Aufsetzerball & Turmball (Kinderhandball)",
    subtitle: "Spielerisches Fangen, Passen & Raumorientierung für Minis/E",
    methodology: "GERMAN",
    ageTiers: ["MINIS_E", "YOUTH_DC"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "WARMUP",
    durationMinutes: 12,
    minPlayers: 6,
    maxPlayers: 16,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["Kinderhandball", "Passen & Fangen", "Koordination"],
    equipment: "Leibchen (2 Farben), 2 Kästen/Matten, 1 Soft-/Jugendball",
    description:
      "Zwei Teams spielen gegeneinander: Ein Punkt zählt, wenn der Ball auf eine Matte aufsetzt (Aufsetzerball) oder ein Mitspieler auf dem kleinen Kasten/Reifen den Ball sicher fängt (Turmball). Kein Körperkontakt, nur Bälle abfangen.",
    coachingPoints:
      "Kinder ermutigen, sich frei anzubieten („Freien Platz suchen!“), beidhändig sicher fangen und alle Kinder ins Spiel einbinden.",
    variations:
      "Jeder Spieler muss einmal am Ball gewesen sein vor dem Punkt; 2 Bälle gleichzeitig für mehr Ballkontakte.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Turmball im Kleinfeld",
        "Beide Teams spielen auf ihre Turm-Zone; Freilaufen ohne Ball steht im Mittelpunkt.",
        [
          atk("a1", "A1", 260, 740),
          atk("a2", "A2", 520, 690),
          atk("a3", "A3", 730, 560),
          atk("t1", "T", 500, 440),
          def("d1", "D1", 340, 670),
          def("d2", "D2", 580, 580),
          def("d3", "D3", 680, 690),
          ball(520, 658),
        ],
        [
          zone("z1", 430, 390, 570, 490, "#22c55e"),
          zone("z2", 430, 840, 570, 930, "#38bdf8"),
          pass("p1", 520, 658, 705, 570),
          run("r1", 260, 740, 360, 540),
        ]
      ),
      frame(
        "kf-2",
        "Zuspiel auf den Turm",
        "A3 hebt den Blick und bedient den freien Turm-Spieler T im Zielkreis.",
        [
          atk("a1", "A1", 360, 540),
          atk("a2", "A2", 520, 650),
          atk("a3", "A3", 720, 540),
          atk("t1", "T", 500, 440),
          def("d1", "D1", 410, 580),
          def("d2", "D2", 610, 560),
          def("d3", "D3", 650, 660),
          ball(690, 535),
        ],
        [
          zone("z1", 430, 390, 570, 490, "#22c55e"),
          zone("z2", 430, 840, 570, 930, "#38bdf8"),
          pass("p2", 690, 535, 530, 450),
        ]
      )
    ),
  },
  {
    catalogKey: "warmup-prellen-im-chaos",
    title: "Prellen im Chaos (Ballkontrolle & Blick hoch)",
    subtitle: "Jeder Spieler hat einen Ball – maximale Ballkontakte",
    methodology: "GERMAN",
    ageTiers: ["MINIS_E", "YOUTH_DC"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "WARMUP",
    durationMinutes: 10,
    minPlayers: 6,
    maxPlayers: 20,
    hallSpace: "THIRD_COURT",
    intensity: "LOW",
    tags: ["Kinderhandball", "Koordination", "Passen & Fangen"],
    equipment: "1 Handball pro Spieler, 4 Hütchen",
    description:
      "Alle Spieler prellen frei im abgesteckten Feld. Auf Trainer-Handzeichen (Fingerzahl zeigen!) rufen alle die Zahl laut aus, wechseln die Hand, tauschen Bälle oder versuchen den Ball anderer wegzutippen, während sie den eigenen schützen.",
    coachingPoints:
      "Kopf hoch – nicht auf den Ball starren! Ball seitlich neben dem Körper tief und druckvoll aus den Fingern prellen, freie Hand schützt.",
    variations:
      "Bälle auf Signal liegen lassen und sofort neuen Ball erobern; Prellen im Slalom um Mitspieler.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Freies Prellen mit Blick zum Trainer",
        "Alle Spieler prellen im Feld und reagieren auf visuelle Zeichen am Feldrand.",
        [
          cone("c1", 180, 450),
          cone("c2", 820, 450),
          cone("c3", 180, 870),
          cone("c4", 820, 870),
          atk("a1", "1", 280, 560),
          atk("a2", "2", 520, 540),
          atk("a3", "3", 710, 620),
          atk("a4", "4", 350, 770),
          atk("a5", "5", 640, 790),
          ball(310, 580, "b1"),
          ball(550, 560, "b2"),
          ball(680, 645, "b3"),
        ],
        [
          zone("z1", 180, 450, 820, 870, "#facc15"),
          run("r1", 280, 560, 440, 670),
          run("r2", 710, 620, 530, 720),
          run("r3", 350, 770, 290, 640),
        ]
      ),
      frame(
        "kf-2",
        "Handwechsel & Ball-Schutz",
        "Auf Signal: Richtungswechsel mit Körper zwischen Ball und Nachbar.",
        [
          cone("c1", 180, 450),
          cone("c2", 820, 450),
          cone("c3", 180, 870),
          cone("c4", 820, 870),
          atk("a1", "1", 440, 670),
          atk("a2", "2", 620, 560),
          atk("a3", "3", 530, 720),
          atk("a4", "4", 290, 640),
          atk("a5", "5", 720, 760),
          ball(470, 690, "b1"),
          ball(650, 580, "b2"),
          ball(500, 740, "b3"),
        ],
        [
          zone("z1", 180, 450, 820, 870, "#facc15"),
          run("r4", 440, 670, 320, 540),
          run("r5", 530, 720, 700, 620),
        ]
      )
    ),
  },
  {
    catalogKey: "warmup-praevention-schulter",
    title: "Wurfschulter-Aktivierung & Rotatoren-Warmup",
    subtitle: "Verletzungsprävention ohne Kraftraum (VBG-orientiert)",
    methodology: "MODERN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: [
      "SMALL_GROUP",
      "HALF_OR_THIRD_COURT",
      "RESIN_FREE",
      "INJURY_PREVENTION",
    ],
    phase: "WARMUP",
    durationMinutes: 8,
    minPlayers: 4,
    maxPlayers: 20,
    hallSpace: "THIRD_COURT",
    intensity: "LOW",
    tags: ["Prävention", "Athletik", "Wurftraining"],
    equipment: "1 Handball pro Paar, optional Minibänder / Therabänder",
    description:
      "Partnerweise gegenüber auf 6–8 Metern: 1) Außenrotation & Schulterblatt-Mobilisation (90°/90°), 2) kontrollierte Überkopf- & Brustpässe aus der BWS-Rotation, 3) schnelles Abbremsen (exzentrisches Auffangen) des Wurfarms bei Partner-Abklatsch.",
    coachingPoints:
      "Schulterblätter bewusst nach hinten-unten führen, Rippenbogen stabil halten (kein Hohlkreuz!). Kontrollierte Ausführung vor Tempo – schützt vor Werferschulter.",
    variations:
      "Ohne Bänder: Partner-Widerstand mit der Hand in der 90°-Wurfposition; für Jugend als spielerische Ball-Übergabe über Kopf und zwischen den Beinen.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Partner-Gassen auf 6–8 Metern",
        "Paare stehen sich gegenüber: Mobilisation, Außenrotation und saubere BWS-Rotation.",
        [
          atk("a1", "A1", 260, 520),
          atk("a2", "A2", 260, 680),
          atk("a3", "A3", 260, 840),
          def("b1", "B1", 740, 520),
          def("b2", "B2", 740, 680),
          def("b3", "B3", 740, 840),
          ball(295, 520, "ball1"),
          ball(295, 680, "ball2"),
          ball(295, 840, "ball3"),
        ],
        [
          pass("p1", 295, 520, 705, 520),
          pass("p2", 295, 680, 705, 680),
          pass("p3", 295, 840, 705, 840),
        ]
      ),
      frame(
        "kf-2",
        "Überkopf- & Abbrems-Drills",
        "Partner rücken auf 4m zusammen: schnelles Fangen über Kopf und stabiles Abbremsen im Ausfallschritt.",
        [
          atk("a1", "A1", 370, 520),
          atk("a2", "A2", 370, 680),
          atk("a3", "A3", 370, 840),
          def("b1", "B1", 630, 520),
          def("b2", "B2", 630, 680),
          def("b3", "B3", 630, 840),
          ball(595, 520, "ball1"),
          ball(595, 680, "ball2"),
          ball(595, 840, "ball3"),
        ],
        [
          pass("p4", 595, 520, 405, 520),
          pass("p5", 595, 680, 405, 680),
          pass("p6", 595, 840, 405, 840),
        ]
      )
    ),
  },
  {
    catalogKey: "warmup-praevention-knie-landung",
    title: "Knie- & Sprunggelenk-Landemechanik (Prävention)",
    subtitle: "Kreuzband- & Umknickschutz für Sprungwurf und 1-gegen-1",
    methodology: "MODERN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: [
      "SMALL_GROUP",
      "HALF_OR_THIRD_COURT",
      "RESIN_FREE",
      "INJURY_PREVENTION",
    ],
    phase: "WARMUP",
    durationMinutes: 10,
    minPlayers: 4,
    maxPlayers: 20,
    hallSpace: "THIRD_COURT",
    intensity: "MEDIUM",
    tags: ["Prävention", "Koordination", "Athletik"],
    equipment: "6 Hütchen, optional 4 Handbälle",
    description:
      "3 Bahnen à 10 Meter: 1) Beidbeinige und einbeinige Sprünge mit 2 Sekunden Einfrieren („Stick the Landing“), 2) Seitliche Skater-Sprünge mit sauberer Beinachse, 3) Kurzer Antritt + kontrollierter Stopp + Ballfang aus der Luft.",
    coachingPoints:
      "Knie bleibt stabil über dem Mittelfuß (kein X-Bein / Valgus!), weich und leise landen, Hüfte leicht nach hinten schieben. Qualität schlägt Tempo.",
    variations:
      "Schwerer: Partner gibt während der Landung einen leichten Schulterimpuls oder wirft einen Ball zu.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "3 Präventions-Bahnen",
        "Hütchen-Reihen markieren die Landepunkte für einbeinige Sprünge & Skater-Hops.",
        [
          cone("c1", 250, 740),
          cone("c2", 250, 620),
          cone("c3", 250, 500),
          cone("c4", 500, 740),
          cone("c5", 500, 620),
          cone("c6", 500, 500),
          cone("c7", 750, 740),
          cone("c8", 750, 620),
          cone("c9", 750, 500),
          atk("a1", "1", 250, 860),
          atk("a2", "2", 500, 860),
          atk("a3", "3", 750, 860),
        ],
        [
          run("r1", 250, 860, 250, 480),
          run("r2", 500, 860, 500, 480),
          run("r3", 750, 860, 750, 480),
        ]
      ),
      frame(
        "kf-2",
        "Landung + Ballfang unter Kontrolle",
        "Am Bahnende fängt der Spieler einen kurzen Zuspielball stabil im Einbeinstand.",
        [
          cone("c1", 250, 740),
          cone("c2", 250, 620),
          cone("c3", 250, 500),
          cone("c4", 500, 740),
          cone("c5", 500, 620),
          cone("c6", 500, 500),
          cone("c7", 750, 740),
          cone("c8", 750, 620),
          cone("c9", 750, 500),
          atk("a1", "1", 250, 500),
          atk("a2", "2", 500, 500),
          atk("a3", "3", 750, 500),
          def("p1", "Z", 500, 380),
          ball(500, 415),
        ],
        [
          pass("pa1", 500, 415, 275, 490),
          pass("pa2", 500, 415, 725, 490),
        ]
      )
    ),
  },
  {
    catalogKey: "warmup-reaktive-agility-staffel",
    title: "Reaktive Agility- & Antritt-Staffel",
    subtitle: "Spielnahe Richtungswechsel & Sprint-Aktivierung",
    methodology: "MODERN",
    ageTiers: ["MINIS_E", "YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "WARMUP",
    durationMinutes: 10,
    minPlayers: 6,
    maxPlayers: 18,
    hallSpace: "HALF_COURT",
    intensity: "HIGH",
    tags: ["Athletik", "Koordination", "Gegenstoß"],
    equipment: "6 Hütchen (2 Farben), 2 Handbälle",
    description:
      "Zwei Teams starten parallel aus der Grundstellung. Auf Farbsignal des Trainers (z. B. linkes oder rechtes Hütchen) sprinten die Spieler um das angesagte Hütchen, nehmen den Ball auf und passen zurück zur Startlinie.",
    coachingPoints:
      "Tiefer Schwerpunkt vor dem Richtungswechsel, explosive erste 3 Schritte (wichtig für Gegenstoß und Abwehr-Heraustreten), hohe Motivation durch kurzen Wettkampf.",
    variations:
      "Start aus Bauchlage, Schneidersitz oder mit dem Rücken zum Feld; am Ende kurzer Torabschluss statt Rückpass.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Start auf Farbsignal",
        "A1 und B1 starten gleichzeitig; Trainer ruft Farbe/Seite für das Zielhütchen.",
        [
          cone("cl1", 220, 520),
          cone("cl2", 400, 520),
          cone("cr1", 600, 520),
          cone("cr2", 780, 520),
          atk("a1", "A1", 310, 840),
          def("b1", "B1", 690, 840),
          ball(310, 450, "ba"),
          ball(690, 450, "bb"),
        ],
        [
          run("r1", 310, 840, 220, 520),
          run("r2", 690, 840, 780, 520),
        ]
      ),
      frame(
        "kf-2",
        "Ballaufnahme & Rückpass",
        "Nach Umlaufen des Hütchens Ball sichern und scharf an den nächsten Starter passen.",
        [
          cone("cl1", 220, 520),
          cone("cl2", 400, 520),
          cone("cr1", 600, 520),
          cone("cr2", 780, 520),
          atk("a1", "A1", 310, 480),
          atk("a2", "A2", 310, 840),
          def("b1", "B1", 690, 480),
          def("b2", "B2", 690, 840),
          ball(310, 515, "ba"),
          ball(690, 515, "bb"),
        ],
        [
          pass("p1", 310, 515, 310, 805),
          pass("p2", 690, 515, 690, 805),
        ]
      )
    ),
  },
];
