import type { LibraryDrill } from "../../schemas/training-library";
import { atk, ball, board, def, frame, gk, pass, run, screen, shot, zone } from "./diagram-builders";

/**
 * 16 kuratierte Taktik-, Kleingruppen-, Abwehr- (6:0, 5:1, 3:2:1, 1:5)
 * & Umschaltübungen (Dänische Schule, Deutsche Schule / DHB-RTK & Moderner Handball).
 */
export const LIBRARY_TACTICS_DRILLS: readonly LibraryDrill[] = [
  {
    catalogKey: "tac-daenisches-3v2-kontinuum",
    title: "Dänisches 3-gegen-2 Kontinuum (Hallen-Klassiker)",
    subtitle: "Dauerspielfluss: Angriff, sofortiger Rückzug & neue Welle",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TACTICS",
    durationMinutes: 15,
    minPlayers: 7,
    maxPlayers: 16,
    hallSpace: "HALF_COURT",
    intensity: "HIGH",
    tags: ["Überzahl", "Spilintelligens", "Stoßen", "Rückzugsverhalten"],
    equipment: "8 Handbälle, Leibchen (1 Farbe)",
    description:
      "3 Angreifer (LA/RL/RM oder RL/RM/RR) spielen gegen 2 Verteidiger auf ein Tor. Nach dem Abschluss (oder Ballverlust) sprintet der Werfer sofort zurück, die 2 anderen Angreifer bleiben als neue 2 Verteidiger stehen und 3 wartende Spieler starten sofort die nächste 3:2-Welle.",
    coachingPoints:
      "Mittlerer Angreifer bindet einen Verteidiger im Zentrum, erst dann nach außen verlagern! Neue Verteidiger sofort kompakt an den 6m stellen und kommunizieren.",
    variations:
      "Ohne Prellen für hohes Passtempo; bei 12+ Spielern auf Ganzfeld mit Gegenstoß-Umschalten erweitern.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "3-gegen-2 Angriffswelle",
        "RM stößt zentral auf D1 und D2; RL und RR halten optimale Breite.",
        [
          gk("tw", 500, 125),
          def("d1", "D1", 400, 345),
          def("d2", "D2", 600, 345),
          atk("rl", "RL", 250, 520),
          atk("rm", "RM", 500, 560),
          atk("rr", "RR", 750, 520),
          ball(500, 525),
        ],
        [
          run("r1", 500, 560, 480, 400),
          run("r2", 250, 520, 275, 385),
          run("r3", 750, 520, 725, 385),
        ]
      ),
      frame(
        "kf-2",
        "Bindung & freier Abschluss",
        "D2 rückt zur Mitte ein → RM legt sofort in den Lauf von RR zum freien Abschluss.",
        [
          gk("tw", 515, 130),
          def("d1", "D1", 390, 355),
          def("d2", "D2", 545, 385),
          atk("rl", "RL", 280, 395),
          atk("rm", "RM", 485, 420),
          atk("rr", "RR", 715, 355),
          ball(515, 405),
        ],
        [
          pass("p1", 515, 405, 690, 360),
          shot("sh1", 715, 325, 470, 95),
        ]
      ),
      frame(
        "kf-3",
        "Sofortiger Rollenwechsel",
        "Werfer RR läuft raus; RL und RM bleiben sofort als neue Verteidiger am 6m stehen.",
        [
          gk("tw", 500, 125),
          def("d1", "RL", 410, 345),
          def("d2", "RM", 590, 345),
          atk("n1", "N1", 250, 610),
          atk("n2", "N2", 500, 640),
          atk("n3", "N3", 750, 610),
          ball(500, 605),
        ],
        [
          run("r4", 500, 640, 500, 480),
          run("r5", 250, 610, 260, 470),
          run("r6", 750, 610, 740, 470),
        ]
      )
    ),
  },
  {
    catalogKey: "tac-daenisches-gegenstoss-kontinuum",
    title: "Dänisches Gegenstoß-Kontinuum (3:2 → 2:1 Ganzfeld)",
    subtitle: "Hohes Tempo, Entscheidungsfindung & Rückzug in einem Fluss",
    methodology: "DANISH",
    ageTiers: ["YOUTH_BA", "ADULT"],
    practiceContexts: ["RESIN_FREE"],
    phase: "TACTICS",
    durationMinutes: 15,
    minPlayers: 10,
    maxPlayers: 18,
    hallSpace: "FULL_COURT",
    intensity: "HIGH",
    tags: ["Gegenstoß", "2. Welle", "Rückzugsverhalten", "Spilintelligens"],
    equipment: "6 Handbälle, 2 Torwarte",
    description:
      "3 Angreifer laufen im 3-gegen-2 auf Tor B. Nach Abschluss/Parade leitet TW B sofort den Gegenstoß mit den 2 bisherigen Verteidigern im 2-gegen-1 zurück auf Tor A ein (der letzte Werfer muss im Vollsprint zurückverteidigen!).",
    coachingPoints:
      "Kein Abschalten nach dem Wurf! Wer wirft, ist sofort Verteidiger. Beim 2:1-Gegenstoß Abstand breit halten (mind. 8m), Verteidiger binden und sauber querlegen.",
    variations:
      "Mit Zeitlimit: Abschluss im 2:1 muss innerhalb von 6 Sekunden erfolgen.",
    courtMode: "FULL_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Welle 1: 3-gegen-2 nach rechts",
        "A1, A2, A3 attackieren im 3:2 gegen D1 und D2 auf das rechte Tor.",
        [
          gk("tw1", 80, 500),
          gk("tw2", 920, 500),
          atk("a1", "A1", 590, 230),
          atk("a2", "A2", 560, 500),
          atk("a3", "A3", 590, 770),
          def("d1", "D1", 720, 390),
          def("d2", "D2", 720, 610),
          ball(590, 500),
        ],
        [
          pass("p1", 590, 500, 680, 260),
          run("r1", 590, 230, 740, 260),
          shot("sh1", 755, 275, 935, 480),
        ]
      ),
      frame(
        "kf-2",
        "Sofort-Konter: 2-gegen-1 zurück",
        "TW2 eröffnet sofort auf D1 & D2; der bisherige Werfer A1 sprintet als einziger Verteidiger zurück.",
        [
          gk("tw1", 80, 500),
          gk("tw2", 910, 500),
          def("d1", "D1", 620, 250),
          def("d2", "D2", 620, 740),
          atk("a1", "A1", 680, 490),
          ball(875, 470),
        ],
        [
          pass("p2", 875, 470, 595, 265),
          run("r2", 620, 250, 320, 310),
          run("r3", 620, 740, 320, 690),
          run("r4", 680, 490, 370, 500),
        ]
      )
    ),
  },
  {
    catalogKey: "tac-spilintelligens-4v3",
    title: "Spilintelligens 4-gegen-3: Freies Lesen ohne Spielzug",
    subtitle: "Dänisches Entscheidungs-Training mit variabler Abwehrreaktion",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TACTICS",
    durationMinutes: 15,
    minPlayers: 8,
    maxPlayers: 14,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["Spilintelligens", "Überzahl", "Kreisanspiel", "Stoßen"],
    equipment: "6 Handbälle, Leibchen (1 Farbe)",
    description:
      "RL, RM, RR + KM (oder LA) greifen im 4-gegen-3 ohne angesagte Auslösehandlung an. Die 3 Verteidiger wechseln unangekündigt zwischen offensivem Heraustreten (2:1) und defensivem 3:0-Block – der Angriff muss die Lösung in Echtzeit selbst erkennen.",
    coachingPoints:
      "Trainer stellt Leitfragen statt Lösungen vorzugeben: „Wo war der 2-gegen-1-Vorteil? Warum war der Kreis frei?“. Ballfluss vor Einzelaktion.",
    variations:
      "Zusatzpunkt für jeden Treffer nach maximal 3 Pässen oder nach erfolgreichem Kreisanspiel.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Abwehr tritt offensiv heraus",
        "D2 tritt auf RM heraus; dadurch öffnet sich der Raum im Rücken für KM oder der Pass auf RL/RR.",
        [
          gk("tw", 500, 125),
          def("d1", "D1", 340, 340),
          def("d2", "D2", 500, 425),
          def("d3", "D3", 660, 340),
          atk("rl", "RL", 280, 550),
          atk("rm", "RM", 500, 560),
          atk("rr", "RR", 720, 550),
          atk("km", "KM", 540, 320),
          ball(500, 525),
        ],
        [
          zone("z1", 435, 290, 585, 375, "#22c55e"),
          pass("p1", 500, 525, 690, 540),
          run("r1", 720, 550, 625, 405),
        ]
      ),
      frame(
        "kf-2",
        "Freie Lösung über RR & Kreis",
        "RR stößt in die geöffnete Lücke und wählt je nach D3 zwischen eigenem Wurf oder Pass zum KM.",
        [
          gk("tw", 510, 130),
          def("d1", "D1", 360, 345),
          def("d2", "D2", 510, 415),
          def("d3", "D3", 645, 375),
          atk("rl", "RL", 290, 480),
          atk("rm", "RM", 495, 535),
          atk("rr", "RR", 630, 425),
          atk("km", "KM", 560, 305),
          ball(610, 395),
        ],
        [
          pass("p2", 610, 395, 575, 325),
          shot("sh1", 630, 395, 470, 95),
        ]
      )
    ),
  },
  {
    catalogKey: "tac-sperre-absetzen-2v2",
    title: "Sperre-Absetzen im 2-gegen-2 (Pick & Roll)",
    subtitle: "Die wichtigste Kleingruppen-Kooperation im modernen Handball",
    methodology: "MODERN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TACTICS",
    durationMinutes: 15,
    minPlayers: 6,
    maxPlayers: 14,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["Sperre-Absetzen", "Kreisanspiel", "Kreisläufer", "1-gegen-1"],
    equipment: "8 Handbälle, 2 Leibchen",
    description:
      "Rückraum (RM/RL) und KM spielen 2-gegen-2 gegen den Innenblock. KM setzt eine saubere, regelfeste Sperre seitlich am Verteidiger. Der Rückraum zieht eng Schulter-an-Schulter an der Sperre vorbei; KM dreht sich im richtigen Moment ab und bietet sich zum Bodenpass an.",
    coachingPoints:
      "KM muss stillstehen (kein Bewegen = Stürmerfoul!), Rückraum nutzt die Sperre eng (nicht 2m Abstand lassen!). Verteidiger lesen: Wenn beide auf den Werfer gehen → KM frei!",
    variations:
      "Verteidiger dürfen aktiv „Übernehmen/Wechseln“ spielen → Angriff reagiert mit schnellem Absetzen zur Gegenseite.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Sperre stellen & eng vorbeiziehen",
        "KM sperrt D3 sauber seitlich; RM greift eng an der Sperre vorbei die Lücke an.",
        [
          gk("tw", 500, 125),
          def("d3", "D3", 440, 355),
          def("d4", "D4", 585, 345),
          atk("rm", "RM", 535, 535),
          atk("km", "KM", 390, 350),
          ball(525, 500),
        ],
        [
          screen("sc1", 390, 350, 430, 355),
          run("r1", 535, 535, 420, 410),
        ]
      ),
      frame(
        "kf-2",
        "Absetzen & Entscheidung",
        "D4 hilft gegen RM aus → KM setzt sich über die linke Schulter zum freien 6m-Abschluss ab.",
        [
          gk("tw", 485, 130),
          def("d3", "D3", 455, 380),
          def("d4", "D4", 495, 395),
          atk("rm", "RM", 425, 420),
          atk("km", "KM", 355, 295),
          ball(405, 390),
        ],
        [
          run("r2", 390, 350, 355, 295),
          pass("p1", 405, 390, 365, 315),
          shot("sh1", 355, 270, 530, 95),
        ]
      )
    ),
  },
  {
    catalogKey: "tac-dreier-welle-kreuz",
    title: "3er-Welle & 3er-Kreuz (1. & 2. Welle Ganzfeld)",
    subtitle: "Deutscher Tempohandball-Standard für strukturierten Gegenstoß",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["RESIN_FREE"],
    phase: "TACTICS",
    durationMinutes: 15,
    minPlayers: 8,
    maxPlayers: 18,
    hallSpace: "FULL_COURT",
    intensity: "HIGH",
    tags: ["Gegenstoß", "2. Welle", "Passen & Fangen"],
    equipment: "8 Handbälle, 2 Torwarte",
    description:
      "Drei Spieler starten nach Torwart-Abwurf von der eigenen 6m-Linie über drei Bahnen (Links, Mitte, Rechts) im Vollsprint über das gesamte Feld. An der Mittellinie kreuzt der Mittelspieler mit einem Außen (oder schneller Doppelpass ohne Prellen) bis zum Abschluss.",
    coachingPoints:
      "Bahnen sauber besetzen (Abstand halten!), nicht prellen – der Ball ist schneller als jeder Sprinter. Letzter Pass rechtzeitig vor 9m in den Lauf spielen.",
    variations:
      "Mit 1 oder 2 rückwärts sprintenden Verteidigern (3-gegen-1 / 3-gegen-2) für echten Wettkampfcharakter.",
    courtMode: "FULL_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "TW-Eröffnung auf 3 Bahnen",
        "TW eröffnet auf die Mitte (A2); A1 und A3 sprinten parallel auf den Außenbahnen.",
        [
          gk("tw1", 80, 500),
          gk("tw2", 925, 500),
          atk("a1", "A1", 250, 210),
          atk("a2", "A2", 260, 500),
          atk("a3", "A3", 250, 790),
          ball(120, 500),
        ],
        [
          pass("p1", 120, 500, 240, 500),
          run("r1", 250, 210, 560, 230),
          run("r2", 260, 500, 520, 500),
          run("r3", 250, 790, 560, 770),
        ]
      ),
      frame(
        "kf-2",
        "Kreuzen an der Mittellinie & Abschluss",
        "A2 spielt nach außen auf A1 und kreuzt dahinter; A1 legt quer auf den durchstartenden A3.",
        [
          gk("tw1", 80, 500),
          gk("tw2", 925, 500),
          atk("a1", "A1", 575, 250),
          atk("a2", "A2", 525, 490),
          atk("a3", "A3", 610, 750),
          ball(555, 455),
        ],
        [
          pass("p2", 555, 455, 580, 285),
          run("r4", 575, 250, 735, 360),
          pass("p3", 710, 370, 765, 620),
          run("r5", 610, 750, 780, 625),
          shot("sh1", 790, 610, 935, 515),
        ]
      )
    ),
  },
  {
    catalogKey: "tac-schnelle-mitte-rueckzug",
    title: "Schnelle Mitte & Rückzugsverhalten",
    subtitle: "Sofortiges Umschalten in beide Richtungen nach Torerfolg",
    methodology: "MODERN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["RESIN_FREE"],
    phase: "TACTICS",
    durationMinutes: 15,
    minPlayers: 10,
    maxPlayers: 16,
    hallSpace: "FULL_COURT",
    intensity: "HIGH",
    tags: ["Gegenstoß", "Rückzugsverhalten", "Schnelle Mitte"],
    equipment: "Leibchen (2 Farben), 4 Handbälle",
    description:
      "Nach jedem Torabschluss startet die Verteidigung sofort den Gegenstoß über die schnelle Mitte; die bisherige Angriffsmannschaft sprintet mit klaren Zuordnungen zurück.",
    coachingPoints:
      "Zuerst das Zentrum schließen (Mitte vor Außen), im Rückwärtslaufen Ball und Gegenspieler gleichzeitig im Blick behalten.",
    variations:
      "Ohne Prellen für höheres Passtempo; Zusatzpunkt, wenn der Abschluss in unter 7 Sekunden erfolgt.",
    courtMode: "FULL_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Anwurf an der Mittellinie",
        "Nach Gegentor bringt A2 den Ball sofort zum Anwurf; A1 und A3 starten über die Halb- und Außenbahnen.",
        [
          gk("tw1", 80, 500),
          gk("tw2", 920, 500),
          atk("a1", "A1", 440, 240),
          atk("a2", "A2", 500, 500),
          atk("a3", "A3", 440, 760),
          def("d1", "D1", 560, 360),
          def("d2", "D2", 570, 520),
          def("d3", "D3", 560, 680),
          ball(500, 470),
        ],
        [
          pass("p1", 500, 470, 540, 260),
          run("r1", 440, 240, 740, 290),
          run("r2", 440, 760, 740, 710),
          run("r3", 570, 520, 760, 500),
        ]
      ),
      frame(
        "kf-2",
        "Zentrum schließen im Rückzug",
        "Die Abwehr sprintet konsequent erst in den zentralen Blockbereich (Mitte vor Außen!).",
        [
          gk("tw1", 80, 500),
          gk("tw2", 920, 500),
          atk("a1", "A1", 720, 290),
          atk("a2", "A2", 650, 500),
          atk("a3", "A3", 720, 710),
          def("d1", "D1", 755, 415),
          def("d2", "D2", 765, 500),
          def("d3", "D3", 755, 585),
          ball(710, 320),
        ],
        [
          zone("z1", 715, 370, 810, 630, "#38bdf8"),
          pass("p2", 710, 320, 675, 480),
        ]
      )
    ),
  },
  {
    catalogKey: "tac-6-0-verschieben-uebergeben",
    title: "6:0-Abwehr: Verschieben, Helfen & Übergeben",
    subtitle: "Stabile Dreiecksbildung und klare Kommunikation im Verbund",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    practiceContexts: ["HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TACTICS",
    durationMinutes: 15,
    minPlayers: 8,
    maxPlayers: 14,
    hallSpace: "HALF_COURT",
    intensity: "HIGH",
    tags: ["6:0-Abwehr", "Kreisanspiel"],
    equipment: "Leibchen (2 Farben), 6 Handbälle",
    description:
      "4 Abwehrspieler gegen 4 Rückraum-/Kreisangreifer. Ballseite tritt aktiv auf 8–9m heraus, Nachbar sichert den Kreis ab, Übergabe bei Kreuzen laut ansagen.",
    coachingPoints:
      "Lautstarke Kommunikation („Meiner!“, „Wechsel!“), Arme hoch beim Heraustreten, nicht zu früh springen.",
    variations:
      "Bei weniger Spielern als 3-gegen-3 auf einer Seite; später um Außen auf 5:5 oder 6:6 erweitern.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Ball auf Halblinks: Dreiecksbildung",
        "D2 tritt aktiv auf RL heraus; D3 sichert tief den Kreisläufer ab (Dreieck!).",
        [
          gk("tw", 500, 125),
          def("d1", "1", 230, 315),
          def("d2", "2", 365, 395),
          def("d3", "3", 480, 325),
          def("d4", "4", 615, 330),
          atk("rl", "RL", 345, 500),
          atk("rm", "RM", 520, 535),
          atk("rr", "RR", 700, 505),
          atk("km", "KM", 495, 310),
          ball(355, 465),
        ],
        [
          run("r1", 365, 335, 365, 395),
          pass("p1", 355, 465, 500, 515),
          zone("z1", 440, 290, 540, 355, "#38bdf8"),
        ]
      ),
      frame(
        "kf-2",
        "Verschieben zur Mitte & Übergabe",
        "Ball geht zu RM: D2 sinkt ab, D3 tritt auf RM heraus, D4 übernimmt den Kreisläufer.",
        [
          gk("tw", 500, 125),
          def("d1", "1", 250, 315),
          def("d2", "2", 380, 335),
          def("d3", "3", 505, 400),
          def("d4", "4", 600, 325),
          atk("rl", "RL", 335, 520),
          atk("rm", "RM", 510, 495),
          atk("rr", "RR", 695, 500),
          atk("km", "KM", 565, 310),
          ball(510, 460),
        ],
        [
          run("r2", 480, 325, 505, 400),
          run("r3", 365, 395, 380, 335),
        ]
      )
    ),
  },
  {
    catalogKey: "tac-6-0-innenblock-tw-kooperation",
    title: "6:0 Innenblock- & Torwart-Kooperation",
    subtitle: "Abgestimmter 2er-Block: Kurze Ecke Block, lange Ecke Torwart",
    methodology: "MODERN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "GOALKEEPER_FOCUS"],
    phase: "TACTICS",
    durationMinutes: 15,
    minPlayers: 7,
    maxPlayers: 14,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["6:0-Abwehr", "Torwart", "Wurftraining"],
    equipment: "10 Handbälle, Leibchen",
    description:
      "3 Rückraumwerfer + KM greifen gegen den 6:0-Innenblock (Halb + Mitte) und Torwart an. Feste Absprache: Innenblock deckt konsequent die kurze Ecke (Arme geschlossen, kein „Fenster“), der Torwart übernimmt die lange Ecke und dirigiert lautstark.",
    coachingPoints:
      "Blockspieler springen senkrecht und geschlossen hoch (Hände über die Schulter des Werfers, nicht ausweichen!). Torwart gibt nach jedem Wurf direktes 1-Satz-Feedback.",
    variations:
      "Bonus-Punkt für die Abwehr bei jedem geblockten Ball oder jeder TW-Parade aus 9m.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Innenblock schließt kurze Ecke",
        "Bei Wurf von RL bilden D2 & D3 einen geschlossenen Block vor der linken Ecke; TW steht lang.",
        [
          gk("tw", 535, 130),
          def("d2", "D2", 385, 340),
          def("d3", "D3", 445, 335),
          atk("rl", "RL", 365, 455),
          atk("rm", "RM", 530, 535),
          atk("rr", "RR", 695, 520),
          ball(380, 425),
        ],
        [
          zone("z-blk", 360, 305, 470, 365, "#38bdf8"),
          zone("z-tw", 505, 72, 570, 145, "#22c55e"),
          shot("sh1", 380, 425, 540, 100),
        ]
      ),
      frame(
        "kf-2",
        "Seitenwechsel auf RR",
        "Schneller Pass auf RR: D3 & D4 verschieben zum Block rechts, TW übernimmt die linke Ecke.",
        [
          gk("tw", 465, 130),
          def("d3", "D3", 555, 335),
          def("d4", "D4", 615, 340),
          atk("rl", "RL", 345, 520),
          atk("rm", "RM", 500, 540),
          atk("rr", "RR", 635, 455),
          ball(620, 425),
        ],
        [
          zone("z-blk2", 530, 305, 640, 365, "#38bdf8"),
          zone("z-tw2", 430, 72, 495, 145, "#22c55e"),
          shot("sh2", 620, 425, 460, 100),
        ]
      )
    ),
  },
  {
    catalogKey: "tac-3-2-1-abwehr-rtk",
    title: "3:2:1-Abwehr: Grundbewegung & Balljagd (DHB-RTK)",
    subtitle: "Das offensive Jugend- & Aktivensystem für aktive Ballgewinne",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TACTICS",
    durationMinutes: 15,
    minPlayers: 10,
    maxPlayers: 14,
    hallSpace: "HALF_COURT",
    intensity: "HIGH",
    tags: ["3:2:1-Abwehr", "1-gegen-1", "Gegenstoß"],
    equipment: "Leibchen (2 Farben), 4 Handbälle",
    description:
      "6-gegen-6 in der offensiven 3:2:1-Deckung: Vorgezogener VM stört RM, die Halbverteidiger (HL/HR) arbeiten aggressiv auf 8–9m gegen RL/RR, HM sichert hinten zentral den Kreisläufer. Ballferner Halbverteidiger sinkt immer tief ab!",
    coachingPoints:
      "Ständige Dreiecks-Verschiebung zum Ball! HM ist der „Abwehrchef“ und dirigiert lautstark. Ballferner Außen und Halb decken Einläufer und Kreis ab.",
    variations:
      "Zunächst als 4-gegen-4 (VM, HL, HR, HM gegen RL, RM, RR, KM) schulen, bevor die Außen dazukommen.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "3:2:1 Grundstellung",
        "VM steht vorgezogen auf RM, HL/HR auf 8m, HM sichert zentral vor dem Kreis.",
        [
          gk("tw", 500, 125),
          def("al", "AL", 205, 290),
          def("hl", "HL", 345, 390),
          def("hm", "HM", 500, 325),
          def("hr", "HR", 655, 390),
          def("ar", "AR", 795, 290),
          def("vm", "VM", 500, 470),
          atk("rl", "RL", 300, 560),
          atk("rm", "RM", 500, 610),
          atk("rr", "RR", 700, 560),
          atk("km", "KM", 510, 305),
          ball(500, 575),
        ],
        [
          pass("p1", 500, 575, 330, 550),
          run("r1", 345, 390, 325, 470),
          run("r2", 655, 390, 595, 345),
        ]
      ),
      frame(
        "kf-2",
        "Verschieben zur Ballseite (RL)",
        "HL greift RL offensiv auf 9m an; VM macht Passweg zurück zu RM eng; HR sinkt tief zum Kreis ab.",
        [
          gk("tw", 500, 125),
          def("al", "AL", 205, 315),
          def("hl", "HL", 325, 465),
          def("hm", "HM", 455, 335),
          def("hr", "HR", 590, 340),
          def("ar", "AR", 745, 310),
          def("vm", "VM", 465, 495),
          atk("rl", "RL", 305, 535),
          atk("rm", "RM", 505, 595),
          atk("rr", "RR", 705, 555),
          atk("km", "KM", 495, 310),
          ball(315, 505),
        ],
        [
          zone("z1", 265, 415, 405, 520, "#ef4444"),
          run("r3", 500, 325, 455, 335),
        ]
      )
    ),
  },
  {
    catalogKey: "tac-5-1-abwehr-indianer",
    title: "5:1-Abwehr mit offensivem Spitze-Spieler („Indianer“)",
    subtitle: "Spielmacher stören, Passwege lenken & Konter provozieren",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TACTICS",
    durationMinutes: 15,
    minPlayers: 10,
    maxPlayers: 14,
    hallSpace: "HALF_COURT",
    intensity: "HIGH",
    tags: ["5:1-Abwehr", "Gegenstoß", "1-gegen-1"],
    equipment: "Leibchen (2 Farben), 4 Handbälle",
    description:
      "5 Spieler bilden einen kompakten Riegel am 6m, der 1 vorgezogene Spitze-Spieler („Indianer“) stört den gegnerischen Spielmacher auf 10–11m, lenkt Pässe gezielt auf eine Seite und lauert auf Quer- und Rückpässe zum sofortigen Gegenstoß.",
    coachingPoints:
      "Spitze bleibt immer leicht seitlich (nicht frontal überlaufen lassen!), hinterer 5er-Riegel verschiebt geschlossen wie ein Scheibenwischer und sichert den Raum hinter der Spitze.",
    variations:
      "Spitze wechselt auf Zuruf zwischen „RM rausnehmen“ und „RL/RR-Passweg jagen“.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "5:1-Grundstellung mit aktivem Spitze-Spieler",
        "Spitze (S) stört RM und lenkt das Spiel auf die schwächere Seite; 5er-Riegel steht kompakt.",
        [
          gk("tw", 500, 125),
          def("d1", "1", 215, 300),
          def("d2", "2", 355, 335),
          def("d3", "3", 500, 330),
          def("d4", "4", 645, 335),
          def("d5", "5", 785, 300),
          def("sp", "S", 500, 495),
          atk("rl", "RL", 295, 560),
          atk("rm", "RM", 500, 625),
          atk("rr", "RR", 705, 560),
          atk("km", "KM", 495, 305),
          ball(500, 590),
        ],
        [
          pass("p1", 500, 590, 325, 560),
          run("r1", 500, 495, 425, 520),
          run("r2", 355, 335, 340, 395),
        ]
      ),
      frame(
        "kf-2",
        "Passweg-Jagd & Ballgewinn",
        "Spitze macht den Rückpassweg RL→RM dicht; bei ungenauem Querpass sofortiger Steal & Konter!",
        [
          gk("tw", 500, 125),
          def("d1", "1", 220, 315),
          def("d2", "2", 340, 405),
          def("d3", "3", 470, 335),
          def("d4", "4", 605, 335),
          def("d5", "5", 745, 315),
          def("sp", "S", 425, 525),
          atk("rl", "RL", 300, 540),
          atk("rm", "RM", 510, 610),
          atk("rr", "RR", 705, 555),
          atk("km", "KM", 495, 305),
          ball(335, 545),
        ],
        [
          zone("z1", 370, 495, 485, 585, "#ef4444"),
          run("r3", 425, 525, 455, 760),
        ]
      )
    ),
  },
  {
    catalogKey: "tac-1-5-zwei-linien-abwehr",
    title: "1:5- & Zwei-Linien-Abwehr (DHB D-/E-Jugend)",
    subtitle: "Offensives, ballorientiertes Verteidigen statt passivem Kreisstehen",
    methodology: "GERMAN",
    ageTiers: ["MINIS_E", "YOUTH_DC"],
    practiceContexts: ["HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TACTICS",
    durationMinutes: 15,
    minPlayers: 8,
    maxPlayers: 14,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["1:5-Abwehr", "Kinderhandball", "1-gegen-1"],
    equipment: "Leibchen (2 Farben), 4 Handbälle",
    description:
      "5-gegen-5 oder 6-gegen-6 in der offensiven 1:5-Deckung: Alle 5 Feldverteidiger stehen offensiv zwischen 9m und 12m nah an ihren Gegenspielern, der 1 hintere Spieler sichert die Tiefe vor dem 6m-Kreis ab. Ziel: Ballgewinne durch aktives Herausspielen statt Fouls.",
    coachingPoints:
      "Regel für Kinder: „Immer Ball UND deinen Gegenspieler gleichzeitig sehen (Dreieck!)“. Wer überspielt wird, sprintet sofort wieder in die Tiefe – nie stehenbleiben.",
    variations:
      "Extrapunkt für jeden sauberen Ballgewinn im Passweg ohne Foul.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "1:5-Raumdeckung in zwei Linien",
        "Fünf Verteidiger decken offensiv am 9–11m; 1 Absicherer (H) schützt den Raum vor 6m.",
        [
          gk("tw", 500, 125),
          def("h", "H", 500, 335),
          def("v1", "V1", 200, 420),
          def("v2", "V2", 360, 480),
          def("v3", "V3", 500, 510),
          def("v4", "V4", 640, 480),
          def("v5", "V5", 800, 420),
          atk("a1", "A1", 150, 470),
          atk("a2", "A2", 335, 570),
          atk("a3", "A3", 500, 610),
          atk("a4", "A4", 665, 570),
          atk("a5", "A5", 850, 470),
          ball(500, 575),
        ],
        [
          zone("z1", 160, 395, 840, 540, "#38bdf8"),
          pass("p1", 500, 575, 365, 565),
        ]
      ),
      frame(
        "kf-2",
        "Ballorientiertes Heraustreten & Absichern",
        "V2 greift den Ballbesitzer A2 an; V1 und V3 machen die Nachbar-Passwege eng, H verschiebt nach links.",
        [
          gk("tw", 500, 125),
          def("h", "H", 420, 345),
          def("v1", "V1", 225, 455),
          def("v2", "V2", 345, 520),
          def("v3", "V3", 460, 530),
          def("v4", "V4", 605, 455),
          def("v5", "V5", 745, 405),
          atk("a1", "A1", 155, 475),
          atk("a2", "A2", 335, 570),
          atk("a3", "A3", 500, 610),
          atk("a4", "A4", 665, 570),
          atk("a5", "A5", 850, 470),
          ball(340, 540),
        ],
        [
          run("r1", 500, 335, 420, 345),
          run("r2", 360, 480, 345, 520),
        ]
      )
    ),
  },
  {
    catalogKey: "tac-uebergang-einlaufen-aussen",
    title: "Übergang & Einlaufen von Außen (2. Kreisläufer)",
    subtitle: "6:0-Abwehr durch Positionswechsel und Überzahl am Kreis sprengen",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    practiceContexts: ["HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TACTICS",
    durationMinutes: 15,
    minPlayers: 10,
    maxPlayers: 14,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["Kreisläufer", "6:0-Abwehr", "Sperre-Absetzen", "Kreisanspiel"],
    equipment: "Leibchen (2 Farben), 6 Handbälle",
    description:
      "Aus dem 6-gegen-6 startet Linksaußen im richtigen Timing (Ball bei RM→RR) den Übergang an den Kreis zwischen 2. und 3. Verteidiger. RL rückt breit nach außen nach, während zwei Kreisläufer gezielt eine 2-gegen-2-Insel oder Wurfposition für RR schaffen.",
    coachingPoints:
      "Übergang erst starten, wenn der Ball auf die Gegenseite läuft – sonst verstopft man den Raum! RL muss sofort konsequent in die Breite aufrücken.",
    variations:
      "Spiegelbildlich über Rechtsaußen trainieren; Abwehr muss laut „Übergang!“ rufen und sauber übergeben.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Start des Übergangs von LA",
        "Ball wandert RM → RR; LA läuft im Rücken der Abwehr an den 6m-Kreis ein.",
        [
          gk("tw", 500, 125),
          def("d1", "1", 215, 305),
          def("d2", "2", 350, 340),
          def("d3", "3", 460, 335),
          def("d4", "4", 565, 335),
          def("d5", "5", 675, 340),
          def("d6", "6", 790, 305),
          atk("la", "LA", 110, 290),
          atk("rl", "RL", 295, 535),
          atk("rm", "RM", 500, 560),
          atk("rr", "RR", 715, 530),
          atk("ra", "RA", 890, 290),
          atk("km", "KM", 575, 305),
          ball(525, 550),
        ],
        [
          pass("p1", 525, 550, 690, 530),
          run("r1", 110, 290, 415, 315),
          run("r2", 295, 535, 195, 420),
        ]
      ),
      frame(
        "kf-2",
        "Zwei Kreisläufer binden Innenblock",
        "LA sperrt als 2. Kreis auf D3; RR greift mit RM die geöffnete Lücke auf Halbrechts/Mitte an.",
        [
          gk("tw", 500, 125),
          def("d1", "1", 240, 315),
          def("d2", "2", 365, 345),
          def("d3", "3", 455, 340),
          def("d4", "4", 565, 345),
          def("d5", "5", 675, 360),
          def("d6", "6", 790, 310),
          atk("la", "LA", 415, 315),
          atk("rl", "RL", 215, 445),
          atk("rm", "RM", 495, 525),
          atk("rr", "RR", 675, 465),
          atk("ra", "RA", 890, 290),
          atk("km", "KM", 605, 310),
          ball(655, 455),
        ],
        [
          screen("sc1", 415, 315, 450, 335),
          run("r3", 675, 465, 590, 395),
          pass("p2", 655, 455, 520, 505),
        ]
      )
    ),
  },
  {
    catalogKey: "tac-rueckraum-kreuzen-doppelkreuz",
    title: "Rückraum-Kreuzen & Doppelkreuz (Auslöse-Basis)",
    subtitle: "Sauberes Timing, Tiefenstaffelung & Anschluss-Entscheidung",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TACTICS",
    durationMinutes: 15,
    minPlayers: 7,
    maxPlayers: 14,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["Stoßen", "6:0-Abwehr", "Wurftraining", "Kreisanspiel"],
    equipment: "8 Handbälle, Leibchen",
    description:
      "RL stößt schräg Richtung Mitte an, bindet seinen Verteidiger und übergibt den Ball eng im Kreuzen an den von hinten durchstartenden RM. RM liest sofort die Abwehrübergabe: eigener Wurf, Durchbruch oder direktes Weiterkreuzen mit RR (Doppelkreuz).",
    coachingPoints:
      "Kein „Alibi-Kreuzen“ auf 13m! Der erste Spieler muss echte Torgefahr ausstrahlen, der zweite startet erst spät aus der Tiefe mit vollem Tempo in die Lücke.",
    variations:
      "KM stellt zeitgleich eine Sperre für den zweiten Kreuzer → ideale Vorbereitung auf echte Spielzüge.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Stoßen von RL & Start RM aus der Tiefe",
        "RL attackiert zwischen D2 und D3; RM startet tief dahinter zum Kreuzen nach links.",
        [
          gk("tw", 500, 125),
          def("d2", "D2", 370, 345),
          def("d3", "D3", 500, 340),
          def("d4", "D4", 630, 345),
          atk("rl", "RL", 320, 520),
          atk("rm", "RM", 530, 610),
          atk("rr", "RR", 720, 535),
          atk("km", "KM", 535, 305),
          ball(340, 495),
        ],
        [
          run("r1", 320, 520, 445, 425),
          run("r2", 530, 610, 365, 470),
        ]
      ),
      frame(
        "kf-2",
        "Ballübergabe im Kreuzen & Abschluss",
        "RL überreicht eng an RM; RM zieht mit Tempo über Halblinks Richtung Tor oder spielt auf KM.",
        [
          gk("tw", 485, 130),
          def("d2", "D2", 405, 370),
          def("d3", "D3", 490, 360),
          def("d4", "D4", 625, 345),
          atk("rl", "RL", 455, 445),
          atk("rm", "RM", 360, 445),
          atk("rr", "RR", 705, 515),
          atk("km", "KM", 525, 305),
          ball(375, 415),
        ],
        [
          pass("p1", 435, 445, 385, 445),
          run("r3", 360, 445, 340, 360),
          shot("sh1", 355, 355, 530, 95),
        ]
      )
    ),
  },
  {
    catalogKey: "tac-7-gegen-6-empty-goal",
    title: "7-gegen-6 Powerplay & Empty-Goal-Disziplin",
    subtitle: "Moderner Überzahl-Angriff mit 2 Kreisläufern & sauberem TW-Wechsel",
    methodology: "DANISH",
    ageTiers: ["YOUTH_BA", "ADULT"],
    practiceContexts: ["HALF_OR_THIRD_COURT"],
    phase: "TACTICS",
    durationMinutes: 15,
    minPlayers: 12,
    maxPlayers: 16,
    hallSpace: "FULL_COURT",
    intensity: "HIGH",
    tags: ["7-gegen-6", "Überzahl", "Kreisläufer", "Rückzugsverhalten"],
    equipment: "1 Leibchen (7. Feldspieler), 4 Handbälle",
    description:
      "Angriff spielt mit 2 Kreisläufern (7 Feldspieler, leeres Tor!) gegen 6:0. Ziel: Zwei klare 2-gegen-2-Inseln schaffen und ohne unnötige Ballverluste hochprozentig abschließen. Nach jedem Abschluss sofortiger Sprint des designierten Spielers zur Wechselbank für den Torwart!",
    coachingPoints:
      "Null Risiko-Pässe quer durch die Mitte! Vor jedem Angriff klar benennen, wer als Erster für den TW wechselt (immer der banknächste Rückraumspieler).",
    variations:
      "Bei Ballverlust darf die Abwehr sofort aufs leere Tor werfen → schult maximale Abschlussdisziplin.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "7-gegen-6 Aufstellung mit 2 Kreisläufern",
        "KM1 und KM2 binden die beiden Halb-/Innenverteidiger und schaffen 2:2-Inseln.",
        [
          gk("tw", 500, 125),
          def("d1", "1", 215, 305),
          def("d2", "2", 345, 335),
          def("d3", "3", 455, 330),
          def("d4", "4", 555, 330),
          def("d5", "5", 665, 335),
          def("d6", "6", 785, 305),
          atk("la", "LA", 110, 290),
          atk("rl", "RL", 290, 535),
          atk("rm", "RM", 500, 565),
          atk("rr", "RR", 710, 535),
          atk("ra", "RA", 890, 290),
          atk("km1", "K1", 390, 310),
          atk("km2", "K2", 610, 310),
          ball(500, 530),
        ],
        [
          zone("z1", 330, 295, 470, 370, "#facc15"),
          zone("z2", 540, 295, 680, 370, "#facc15"),
          pass("p1", 500, 530, 685, 530),
        ]
      ),
      frame(
        "kf-2",
        "Überzahl-Auflösung rechts",
        "RR stößt auf die Nahtstelle D5/D6; K2 sperrt D4 → freier Wurf, Kreisanspiel oder Pass auf RA.",
        [
          gk("tw", 515, 130),
          def("d1", "1", 230, 310),
          def("d2", "2", 360, 335),
          def("d3", "3", 465, 335),
          def("d4", "4", 570, 340),
          def("d5", "5", 665, 375),
          def("d6", "6", 775, 325),
          atk("la", "LA", 110, 290),
          atk("rl", "RL", 300, 535),
          atk("rm", "RM", 500, 540),
          atk("rr", "RR", 695, 435),
          atk("ra", "RA", 880, 260),
          atk("km1", "K1", 400, 310),
          atk("km2", "K2", 610, 305),
          ball(715, 415),
        ],
        [
          screen("sc1", 610, 305, 575, 335),
          pass("p2", 715, 415, 860, 275),
          pass("p3", 715, 415, 625, 320),
        ]
      )
    ),
  },
  {
    catalogKey: "tac-unterzahl-5-gegen-6",
    title: "Unterzahl 5-gegen-6: Kompakte 5:0-Abwehr & Zeitgewinn",
    subtitle: "Die 2-Minuten-Strafe klug überstehen (Abwehr & Angriff)",
    methodology: "MODERN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    practiceContexts: ["HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TACTICS",
    durationMinutes: 15,
    minPlayers: 11,
    maxPlayers: 14,
    hallSpace: "HALF_COURT",
    intensity: "HIGH",
    tags: ["Unterzahl", "6:0-Abwehr", "Überzahl"],
    equipment: "Leibchen (2 Farben), 4 Handbälle",
    description:
      "Simulation einer 2-Minuten-Zeitstrafe im 5-gegen-6: Die 5er-Abwehr steht extrem kompakt am 6m-Kreis, gibt bewusst den spitzen Außenwinkel frei (Torwart-Duell!) und schützt kompromisslos Zentrum & Kreis. Im Angriff: geduldiges Stoßen ohne Risiko, Zeit von der Uhr nehmen.",
    coachingPoints:
      "In Unterzahl niemals unnötig auf 10m rauslaufen! Zentrum dicht halten, Ball bis ganz nach außen lenken und dort sauber helfen.",
    variations:
      "Mit laufender 2-Minuten-Uhr: Wer gewinnt die 2-Minuten-Sequenz nach Toren?",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Kompakte 5:0-Unterzahl-Abwehr",
        "5 Verteidiger schützen das Zentrum; ballferner Außen steht bewusst etwas eingerückt.",
        [
          gk("tw", 500, 125),
          def("d1", "1", 250, 315),
          def("d2", "2", 380, 340),
          def("d3", "3", 500, 335),
          def("d4", "4", 620, 340),
          def("d5", "5", 745, 315),
          atk("la", "LA", 110, 290),
          atk("rl", "RL", 295, 535),
          atk("rm", "RM", 500, 560),
          atk("rr", "RR", 705, 535),
          atk("ra", "RA", 890, 290),
          atk("km", "KM", 515, 305),
          ball(500, 525),
        ],
        [
          zone("z1", 340, 295, 660, 370, "#38bdf8"),
          pass("p1", 500, 525, 325, 530),
        ]
      ),
      frame(
        "kf-2",
        "Abdrängen auf spitzen Außenwinkel",
        "5er-Kette verschiebt geschlossen nach links; Abschluss wird auf spitzen Winkel von LA gelenkt.",
        [
          gk("tw", 455, 130),
          def("d1", "1", 225, 315),
          def("d2", "2", 350, 355),
          def("d3", "3", 465, 340),
          def("d4", "4", 575, 335),
          def("d5", "5", 695, 325),
          atk("la", "LA", 125, 255),
          atk("rl", "RL", 300, 485),
          atk("rm", "RM", 495, 540),
          atk("rr", "RR", 700, 525),
          atk("ra", "RA", 885, 295),
          atk("km", "KM", 495, 305),
          ball(275, 455),
        ],
        [
          pass("p2", 275, 455, 145, 275),
          shot("sh1", 175, 215, 465, 100),
        ]
      )
    ),
  },
  {
    catalogKey: "tac-3-phasen-umschaltspiel",
    title: "3-Phasen-Umschaltspiel (Abwehr → Konter → Rückzug)",
    subtitle: "Ganzheitliche Spielrealität mit maximaler Mental- & Laufintensität",
    methodology: "MODERN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    practiceContexts: ["RESIN_FREE"],
    phase: "TACTICS",
    durationMinutes: 15,
    minPlayers: 10,
    maxPlayers: 16,
    hallSpace: "FULL_COURT",
    intensity: "HIGH",
    tags: ["Gegenstoß", "2. Welle", "Rückzugsverhalten", "6:0-Abwehr"],
    equipment: "Leibchen (2 Farben), 4 Handbälle",
    description:
      "Team A verteidigt einen Positionsangriff gegen Team B (Phase 1). Nach Ballgewinn/Parade oder Gegentor startet Team A sofort in die 1./2. Welle auf das gegenüberliegende Tor (Phase 2) und sprintet danach auf Trainerpfiff mit einem neuen Ball von Team B sofort zurück (Phase 3).",
    coachingPoints:
      "Die ersten 2 Sekunden nach Ballbesitzwechsel entscheiden das Spiel! Kein Hadern nach Fehlwurf – sofort umschalten.",
    variations:
      "Doppelte Punkte für Tore innerhalb der ersten 8 Sekunden nach Ballgewinn.",
    courtMode: "FULL_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Phase 1: Ballgewinn in der Abwehr",
        "Team A verteidigt kompakt links; TW hält und eröffnet die Umschaltbewegung.",
        [
          gk("tw1", 80, 500),
          gk("tw2", 920, 500),
          def("a1", "A1", 230, 260),
          def("a2", "A2", 255, 430),
          def("a3", "A3", 255, 570),
          def("a4", "A4", 230, 740),
          atk("b1", "B1", 340, 310),
          atk("b2", "B2", 355, 500),
          atk("b3", "B3", 340, 690),
          ball(115, 485),
        ],
        [
          pass("p1", 115, 485, 360, 220),
          run("r1", 230, 260, 560, 210),
          run("r2", 255, 430, 520, 480),
          run("r3", 230, 740, 560, 790),
        ]
      ),
      frame(
        "kf-2",
        "Phase 2: 2. Welle im Überzahl-Sprint",
        "Team A überläuft das Mittelfeld mit Breite; Team B sprintet ins Zentrum zurück.",
        [
          gk("tw1", 80, 500),
          gk("tw2", 920, 500),
          def("a1", "A1", 620, 220),
          def("a2", "A2", 580, 500),
          def("a3", "A3", 620, 780),
          atk("b1", "B1", 690, 405),
          atk("b2", "B2", 690, 595),
          ball(605, 250),
        ],
        [
          pass("p2", 605, 250, 610, 475),
          run("r4", 580, 500, 745, 500),
          run("r5", 620, 780, 760, 720),
        ]
      )
    ),
  },
];
