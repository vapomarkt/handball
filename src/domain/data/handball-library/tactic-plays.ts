import type { LibraryTacticPlay } from "../../schemas/training-library";
import { atk, ball, board, def, frame, gk, pass, run, screen, shot, zone } from "./diagram-builders";

/**
 * 12 kuratierte, voll animierte Handball-Playbook-Vorlagen
 * (Auslösehandlungen, Abwehrsysteme, Überzahl/7:6, Unterzahl, Freiwurf & Gegenstoß)
 * für freiwillige 1-Klick-Übernahme unter /taktik.
 */
export const LIBRARY_TACTIC_PLAYS: readonly LibraryTacticPlay[] = [
  {
    catalogKey: "play-kreuz-links-kreisanspiel",
    title: "Kreuz Links (RL–RM) + Sperre-Absetzen am Kreis",
    description:
      "Klassische deutsche Auslösehandlung gegen 6:0: RL stößt schräg zur Mitte, kreuzt mit RM und öffnet den Wurf- oder Durchbruchraum über Halblinks, während KM den Innenblock sperrt.",
    coachingPoints:
      "RL muss echte Torgefahr ausstrahlen (D2 binden!), RM startet tief aus 11m mit vollem Tempo. Bei Hilfe von D3 sofort Bodenpass an KM.",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    category: "TRIGGER_PLAY",
    courtMode: "HALF_COURT",
    tags: ["6:0-Abwehr", "Kreisanspiel", "Sperre-Absetzen"],
    boardData: board(
      frame(
        "kf-1",
        "1. Stoßen von RL zur Mitte",
        "RL attackiert zwischen D2 und D3; RM startet tief dahinter zum Kreuzen.",
        [
          gk("tw", 500, 125),
          def("d1", "1", 215, 305),
          def("d2", "2", 345, 340),
          def("d3", "3", 455, 335),
          def("d4", "4", 555, 335),
          def("d5", "5", 665, 340),
          def("d6", "6", 785, 305),
          atk("la", "LA", 110, 290),
          atk("rl", "RL", 295, 535),
          atk("rm", "RM", 510, 600),
          atk("rr", "RR", 715, 535),
          atk("ra", "RA", 890, 290),
          atk("km", "KM", 495, 305),
          ball(315, 505),
        ],
        [
          run("r1", 295, 535, 430, 425),
          run("r2", 510, 600, 345, 465),
          screen("sc1", 495, 305, 460, 335),
        ]
      ),
      frame(
        "kf-2",
        "2. Ballübergabe im Kreuzen",
        "RL übergibt eng an den durchstartenden RM und zieht D2 mit zur Mitte.",
        [
          gk("tw", 495, 125),
          def("d1", "1", 220, 315),
          def("d2", "2", 390, 375),
          def("d3", "3", 470, 345),
          def("d4", "4", 565, 340),
          def("d5", "5", 670, 340),
          def("d6", "6", 785, 305),
          atk("la", "LA", 115, 270),
          atk("rl", "RL", 440, 445),
          atk("rm", "RM", 345, 445),
          atk("rr", "RR", 710, 520),
          atk("ra", "RA", 890, 290),
          atk("km", "KM", 485, 310),
          ball(365, 425),
        ],
        [
          pass("p1", 420, 445, 370, 445),
          run("r3", 345, 445, 330, 365),
        ]
      ),
      frame(
        "kf-3",
        "3. Wurf, Durchbruch oder Kreisanspiel",
        "RM geht über Halblinks zum Wurf – rückt D3/D1 ein, sind KM oder LA komplett frei.",
        [
          gk("tw", 480, 130),
          def("d1", "1", 250, 340),
          def("d2", "2", 395, 385),
          def("d3", "3", 460, 360),
          def("d4", "4", 560, 345),
          def("d5", "5", 665, 340),
          def("d6", "6", 785, 305),
          atk("la", "LA", 145, 240),
          atk("rl", "RL", 470, 470),
          atk("rm", "RM", 335, 380),
          atk("rr", "RR", 695, 500),
          atk("ra", "RA", 885, 290),
          atk("km", "KM", 510, 300),
          ball(350, 355),
        ],
        [
          shot("sh1", 350, 355, 535, 95),
          pass("p2", 350, 355, 495, 310),
          pass("p3", 350, 355, 165, 250),
        ]
      )
    ),
  },
  {
    catalogKey: "play-uebergang-la",
    title: "Übergang Linksaußen (Einlaufen zum 2. Kreis)",
    description:
      "Bewährte Auslösehandlung gegen 6:0 und 5:1: Linksaußen läuft im Rücken der Abwehr als 2. Kreisläufer ein, RL zieht breit nach links außen und RR/RM greifen die aufgerissene rechte Seite an.",
    coachingPoints:
      "LA startet erst, wenn RM den Ball nach rechts auf RR spielt! Beide Kreisläufer binden den Innenblock – RR muss konsequent auf die Nahtstelle stoßen.",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    category: "TRIGGER_PLAY",
    courtMode: "HALF_COURT",
    tags: ["6:0-Abwehr", "5:1-Abwehr", "Kreisläufer"],
    boardData: board(
      frame(
        "kf-1",
        "1. Ballverlagerung nach rechts & Start LA",
        "RM passt auf RR; zeitgleich startet LA den Übergang an den 6m-Kreis.",
        [
          gk("tw", 500, 125),
          def("d1", "1", 215, 305),
          def("d2", "2", 345, 340),
          def("d3", "3", 455, 335),
          def("d4", "4", 555, 335),
          def("d5", "5", 665, 340),
          def("d6", "6", 785, 305),
          atk("la", "LA", 110, 290),
          atk("rl", "RL", 295, 535),
          atk("rm", "RM", 500, 565),
          atk("rr", "RR", 715, 535),
          atk("ra", "RA", 890, 290),
          atk("km", "KM", 585, 305),
          ball(525, 550),
        ],
        [
          pass("p1", 525, 550, 690, 535),
          run("r1", 110, 290, 415, 315),
          run("r2", 295, 535, 195, 435),
        ]
      ),
      frame(
        "kf-2",
        "2. 2-Kreisläufer-Bindung & Rückpass",
        "LA bindet D3; RR stößt auf D5 und verlagert direkt zurück auf den nachstoßenden RM.",
        [
          gk("tw", 510, 125),
          def("d1", "1", 240, 315),
          def("d2", "2", 365, 340),
          def("d3", "3", 455, 340),
          def("d4", "4", 570, 340),
          def("d5", "5", 675, 380),
          def("d6", "6", 785, 310),
          atk("la", "LA", 415, 315),
          atk("rl", "RL", 205, 440),
          atk("rm", "RM", 505, 515),
          atk("rr", "RR", 690, 455),
          atk("ra", "RA", 890, 280),
          atk("km", "KM", 605, 310),
          ball(665, 465),
        ],
        [
          screen("sc1", 415, 315, 450, 340),
          pass("p2", 665, 465, 535, 500),
          run("r3", 505, 515, 540, 395),
        ]
      ),
      frame(
        "kf-3",
        "3. Abschluss über Mitte oder KM",
        "RM nutzt die aufgerissene Lücke zwischen D3 und D4 zum Durchbruch oder Kreisanspiel.",
        [
          gk("tw", 505, 130),
          def("d1", "1", 245, 315),
          def("d2", "2", 370, 340),
          def("d3", "3", 455, 355),
          def("d4", "4", 580, 360),
          def("d5", "5", 675, 365),
          def("d6", "6", 785, 310),
          atk("la", "LA", 415, 310),
          atk("rl", "RL", 205, 425),
          atk("rm", "RM", 530, 385),
          atk("rr", "RR", 715, 470),
          atk("ra", "RA", 885, 275),
          atk("km", "KM", 615, 305),
          ball(530, 355),
        ],
        [
          shot("sh1", 530, 355, 470, 95),
          pass("p3", 530, 355, 600, 315),
        ]
      )
    ),
  },
  {
    catalogKey: "play-daenischer-doppel-uebergang",
    title: "Dänisches Breite-&-Tiefe-Konzept (Bredde og Dybde)",
    description:
      "Typisch dänischer Spielfluss gegen 6:0: Hohes Passtempo von Seite zu Seite, zwei aufeinanderfolgende Nahtstellen-Stöße mit dynamischem Kreis-Shift bis zum freien Überzahl-Abschluss.",
    coachingPoints:
      "Keine starre Pflicht-Option! Jeder Spieler liest seinen direkten Gegner: Zieht er mit → Pass weiter; bleibt er stehen → eigener Durchbruch.",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    category: "TRIGGER_PLAY",
    courtMode: "HALF_COURT",
    tags: ["Spilintelligens", "Stoßen", "6:0-Abwehr"],
    boardData: board(
      frame(
        "kf-1",
        "1. Schneller Stoß über Halblinks",
        "RL stößt steil auf D2/D3, KM zieht nach rechts – die gesamte Abwehr verschiebt nach links.",
        [
          gk("tw", 495, 125),
          def("d1", "1", 215, 305),
          def("d2", "2", 345, 375),
          def("d3", "3", 455, 355),
          def("d4", "4", 555, 335),
          def("d5", "5", 665, 335),
          def("d6", "6", 785, 305),
          atk("la", "LA", 110, 290),
          atk("rl", "RL", 325, 455),
          atk("rm", "RM", 510, 565),
          atk("rr", "RR", 725, 550),
          atk("ra", "RA", 890, 290),
          atk("km", "KM", 545, 305),
          ball(355, 465),
        ],
        [
          pass("p1", 355, 465, 495, 520),
          run("r1", 510, 565, 535, 450),
          run("r2", 545, 305, 620, 305),
        ]
      ),
      frame(
        "kf-2",
        "2. Tempowechsel über RM → RR",
        "RM bindet D4 im Lauf und legt präzise auf den aus der Tiefe kommenden RR.",
        [
          gk("tw", 515, 125),
          def("d1", "1", 235, 310),
          def("d2", "2", 365, 345),
          def("d3", "3", 465, 350),
          def("d4", "4", 545, 385),
          def("d5", "5", 655, 355),
          def("d6", "6", 775, 310),
          atk("la", "LA", 115, 290),
          atk("rl", "RL", 315, 525),
          atk("rm", "RM", 535, 445),
          atk("rr", "RR", 715, 450),
          atk("ra", "RA", 885, 260),
          atk("km", "KM", 615, 305),
          ball(565, 445),
        ],
        [
          pass("p2", 565, 445, 695, 445),
          run("r3", 715, 450, 725, 370),
        ]
      ),
      frame(
        "kf-3",
        "3. Freie Entscheidung auf rechts",
        "RR hat 3 Optionen: Durchbruch zwischen D5/D6, Bodenpass an KM oder Abräumen auf RA.",
        [
          gk("tw", 530, 130),
          def("d1", "1", 250, 310),
          def("d2", "2", 380, 340),
          def("d3", "3", 480, 345),
          def("d4", "4", 570, 360),
          def("d5", "5", 675, 385),
          def("d6", "6", 770, 330),
          atk("la", "LA", 115, 290),
          atk("rl", "RL", 320, 535),
          atk("rm", "RM", 525, 500),
          atk("rr", "RR", 720, 390),
          atk("ra", "RA", 865, 225),
          atk("km", "KM", 620, 305),
          ball(745, 365),
        ],
        [
          pass("p3", 745, 365, 845, 240),
          pass("p4", 745, 365, 635, 315),
          shot("sh1", 720, 365, 465, 95),
        ]
      )
    ),
  },
  {
    catalogKey: "play-russische-sperre-innenblock",
    title: "Russische Sperre / Jugo-Kreuz am Innenblock",
    description:
      "Hochwirksame Auslösehandlung für starke Rückraumwerfer: Doppel-Aktion aus Rückraum-Kreuzen und gleichzeitiger Innenblock-Sperre schafft freien Wurfkorridor auf 8–9m.",
    coachingPoints:
      "KM sperrt gezielt den ballnahen Innenblocker (D3) erst im Moment des Kreuzens, damit die Abwehr nicht frühzeitig übergeben kann.",
    methodology: "MODERN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    category: "TRIGGER_PLAY",
    courtMode: "HALF_COURT",
    tags: ["Sperre-Absetzen", "Wurftraining", "6:0-Abwehr"],
    boardData: board(
      frame(
        "kf-1",
        "1. Anstoß RM + Sperre auf D3",
        "RM bindet D4; KM positioniert sich für die Sperre gegen D3, RL zieht aus der Tiefe an.",
        [
          gk("tw", 500, 125),
          def("d1", "1", 215, 305),
          def("d2", "2", 345, 340),
          def("d3", "3", 455, 335),
          def("d4", "4", 560, 340),
          def("d5", "5", 670, 340),
          def("d6", "6", 785, 305),
          atk("la", "LA", 110, 290),
          atk("rl", "RL", 295, 585),
          atk("rm", "RM", 535, 535),
          atk("rr", "RR", 725, 535),
          atk("ra", "RA", 890, 290),
          atk("km", "KM", 415, 325),
          ball(525, 505),
        ],
        [
          screen("sc1", 415, 325, 450, 335),
          run("r1", 295, 585, 475, 450),
          pass("p1", 525, 505, 485, 465),
        ]
      ),
      frame(
        "kf-2",
        "2. Freier Wurfkorridor für RL",
        "RL übernimmt zentral hinter der Sperre mit vollem Tempo gegen den gebundenen Innenblock.",
        [
          gk("tw", 500, 130),
          def("d1", "1", 225, 310),
          def("d2", "2", 360, 345),
          def("d3", "3", 455, 345),
          def("d4", "4", 575, 360),
          def("d5", "5", 675, 340),
          def("d6", "6", 785, 305),
          atk("la", "LA", 110, 290),
          atk("rl", "RL", 480, 420),
          atk("rm", "RM", 590, 505),
          atk("rr", "RR", 735, 515),
          atk("ra", "RA", 890, 290),
          atk("km", "KM", 415, 325),
          ball(485, 390),
        ],
        [
          zone("z1", 440, 355, 540, 440, "#22c55e"),
          shot("sh1", 485, 390, 540, 95),
        ]
      )
    ),
  },
  {
    catalogKey: "play-abwehr-6-0-verbund",
    title: "6:0-Abwehr: Dreiecksbildung & Übergabe im Verbund",
    description:
      "Referenz-Abwehrsystem für alle Spielklassen: Ballnaher Halbverteidiger tritt aktiv heraus, Innenblock sichert im Dreieck den Kreis ab, ballferne Seite rückt kompakt ein.",
    coachingPoints:
      "Immer Dreiecks-Staffelung (1 raus, 2 tief sichern)! Laute Übergabe-Kommandos beim Kreuzen verhindern einfache Durchbrüche.",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    category: "DEFENSE_6_0",
    courtMode: "HALF_COURT",
    tags: ["6:0-Abwehr", "Kreisanspiel"],
    boardData: board(
      frame(
        "kf-1",
        "1. Ball auf RL – Heraustreten D2",
        "D2 tritt auf RL heraus; D1 und D3 sichern dahinter das Dreieck ab.",
        [
          gk("tw", 485, 125),
          def("d1", "1", 225, 315),
          def("d2", "2", 345, 405),
          def("d3", "3", 460, 330),
          def("d4", "4", 565, 330),
          def("d5", "5", 665, 335),
          def("d6", "6", 765, 310),
          atk("la", "LA", 110, 290),
          atk("rl", "RL", 325, 505),
          atk("rm", "RM", 510, 560),
          atk("rr", "RR", 715, 520),
          atk("ra", "RA", 890, 290),
          atk("km", "KM", 495, 305),
          ball(340, 475),
        ],
        [
          zone("z1", 290, 350, 415, 440, "#38bdf8"),
          pass("p1", 340, 475, 495, 540),
        ]
      ),
      frame(
        "kf-2",
        "2. Verschieben auf RM & Kreis-Sicherung",
        "D2 sinkt sofort zurück auf 6m, D3 tritt aktiv auf RM heraus, D4 übernimmt KM.",
        [
          gk("tw", 500, 125),
          def("d1", "1", 240, 315),
          def("d2", "2", 365, 335),
          def("d3", "3", 495, 410),
          def("d4", "4", 585, 330),
          def("d5", "5", 680, 335),
          def("d6", "6", 785, 310),
          atk("la", "LA", 110, 290),
          atk("rl", "RL", 320, 535),
          atk("rm", "RM", 500, 505),
          atk("rr", "RR", 715, 520),
          atk("ra", "RA", 890, 290),
          atk("km", "KM", 545, 305),
          ball(500, 470),
        ],
        [
          run("r1", 345, 405, 365, 335),
          run("r2", 460, 330, 495, 410),
          pass("p2", 500, 470, 690, 510),
        ]
      ),
      frame(
        "kf-3",
        "3. Ball auf RR – Spiegelbild rechts",
        "D3 sinkt ab, D5 tritt auf RR heraus, D4 und D6 bilden das Sicherheitsdreieck.",
        [
          gk("tw", 515, 125),
          def("d1", "1", 240, 310),
          def("d2", "2", 355, 335),
          def("d3", "3", 455, 330),
          def("d4", "4", 560, 330),
          def("d5", "5", 665, 405),
          def("d6", "6", 785, 315),
          atk("la", "LA", 110, 290),
          atk("rl", "RL", 320, 535),
          atk("rm", "RM", 500, 560),
          atk("rr", "RR", 690, 500),
          atk("ra", "RA", 890, 290),
          atk("km", "KM", 545, 305),
          ball(680, 470),
        ],
        [
          zone("z2", 605, 350, 725, 440, "#38bdf8"),
        ]
      )
    ),
  },
  {
    catalogKey: "play-abwehr-5-1-spitze",
    title: "5:1-Abwehr: Aktive Spitze („Indianer“) & Passweg-Lenkung",
    description:
      "Rhythmusbrecher gegen spielstarke Rückraum-Mitte-Spieler: Spitze lenkt den Spielaufbau auf eine Seite und jagt ungenaue Rückpässe zum sofortigen Gegenstoß.",
    coachingPoints:
      "Spitze steht immer leicht versetzt (Ball + RM im Blick), hinterer 5er-Riegel verschiebt geschlossen zur Ballseite und deckt den Raum hinter der Spitze ab.",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    category: "DEFENSE_5_1",
    courtMode: "HALF_COURT",
    tags: ["5:1-Abwehr", "Gegenstoß"],
    boardData: board(
      frame(
        "kf-1",
        "1. Grundstellung: Spitze isoliert RM",
        "Spitze (S) steht offensiv auf RM; 5er-Kette sichert kompakt am 6m.",
        [
          gk("tw", 500, 125),
          def("d1", "1", 215, 305),
          def("d2", "2", 355, 335),
          def("d3", "3", 500, 330),
          def("d4", "4", 645, 335),
          def("d5", "5", 785, 305),
          def("sp", "S", 500, 495),
          atk("rl", "RL", 295, 550),
          atk("rm", "RM", 500, 625),
          atk("rr", "RR", 705, 550),
          atk("km", "KM", 510, 305),
          ball(500, 590),
        ],
        [
          pass("p1", 500, 590, 325, 550),
          run("r1", 500, 495, 425, 525),
        ]
      ),
      frame(
        "kf-2",
        "2. Rückpassweg sperren & Doppeln",
        "D2 tritt auf RL heraus, Spitze (S) schneidet den Rückpass zu RM ab.",
        [
          gk("tw", 490, 125),
          def("d1", "1", 220, 315),
          def("d2", "2", 330, 420),
          def("d3", "3", 465, 335),
          def("d4", "4", 595, 335),
          def("d5", "5", 745, 315),
          def("sp", "S", 425, 525),
          atk("rl", "RL", 295, 535),
          atk("rm", "RM", 510, 610),
          atk("rr", "RR", 705, 550),
          atk("km", "KM", 495, 305),
          ball(315, 510),
        ],
        [
          zone("z1", 370, 495, 480, 575, "#ef4444"),
          run("r2", 425, 525, 445, 670),
        ]
      )
    ),
  },
  {
    catalogKey: "play-abwehr-3-2-1-rtk",
    title: "3:2:1-Abwehr: DHB-Raumdeckung & Ballseiten-Druck",
    description:
      "Das zentrale offensive Abwehrsystem der DHB-Rahmentrainingskonzeption: Hohe Ballgewinne durch aggressives Heraustreten auf der Ballseite bei gleichzeitiger Absicherung durch HM.",
    coachingPoints:
      "Ballnaher Halb (HL) aggressiv auf 9m, ballferner Halb (HR) sinkt tief zum Kreis ab! HM dirigiert lautstark die gesamte Abwehr.",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    category: "DEFENSE_3_2_1",
    courtMode: "HALF_COURT",
    tags: ["3:2:1-Abwehr", "1-gegen-1"],
    boardData: board(
      frame(
        "kf-1",
        "1. 3:2:1 Ausgangsformation",
        "VM vorgezogen auf RM, HL/HR auf 8m, HM als zentraler Abwehrchef vor dem Kreis.",
        [
          gk("tw", 500, 125),
          def("al", "AL", 205, 295),
          def("hl", "HL", 345, 395),
          def("hm", "HM", 500, 325),
          def("hr", "HR", 655, 395),
          def("ar", "AR", 795, 295),
          def("vm", "VM", 500, 480),
          atk("rl", "RL", 300, 560),
          atk("rm", "RM", 500, 615),
          atk("rr", "RR", 700, 560),
          atk("km", "KM", 510, 305),
          ball(500, 580),
        ],
        [
          pass("p1", 500, 580, 670, 560),
          run("r1", 655, 395, 680, 475),
          run("r2", 345, 395, 405, 345),
        ]
      ),
      frame(
        "kf-2",
        "2. Druck auf Halbrechts & Absinken links",
        "HR greift RR auf 9m an; VM schließt nach rechts; HL sinkt tief zum Kreis ab.",
        [
          gk("tw", 510, 125),
          def("al", "AL", 245, 310),
          def("hl", "HL", 405, 345),
          def("hm", "HM", 545, 335),
          def("hr", "HR", 680, 475),
          def("ar", "AR", 795, 315),
          def("vm", "VM", 545, 505),
          atk("rl", "RL", 305, 555),
          atk("rm", "RM", 495, 600),
          atk("rr", "RR", 700, 540),
          atk("km", "KM", 515, 305),
          ball(685, 515),
        ],
        [
          zone("z1", 615, 425, 745, 520, "#ef4444"),
          zone("z2", 455, 295, 585, 365, "#38bdf8"),
        ]
      )
    ),
  },
  {
    catalogKey: "play-ueberzahl-6-gegen-5",
    title: "Überzahl 6-gegen-5: Stoßen, Binden & Außen abräumen",
    description:
      "Strukturierte Überzahl-Auflösung gegen 5:0: Gezieltes Stoßen von links nach rechts erzeugt eine klare 2-gegen-1-Situation auf der ballfernen Außenbahn.",
    coachingPoints:
      "Nicht zu früh abwerfen! Jeder Rückraumspieler stößt steil auf die Lücke, bindet seinen Mann und hält das Passtempo hoch.",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    category: "POWERPLAY_7_6",
    courtMode: "HALF_COURT",
    tags: ["Überzahl", "Außenwurf", "Stoßen"],
    boardData: board(
      frame(
        "kf-1",
        "1. Anstoß links bindet die 5er-Kette",
        "RL stößt steil zwischen D1 und D2 und zieht die Abwehr nach links.",
        [
          gk("tw", 485, 125),
          def("d1", "1", 245, 325),
          def("d2", "2", 375, 360),
          def("d3", "3", 495, 340),
          def("d4", "4", 620, 340),
          def("d5", "5", 745, 320),
          atk("la", "LA", 110, 290),
          atk("rl", "RL", 315, 470),
          atk("rm", "RM", 515, 555),
          atk("rr", "RR", 715, 535),
          atk("ra", "RA", 890, 290),
          atk("km", "KM", 495, 305),
          ball(345, 480),
        ],
        [
          pass("p1", 345, 480, 495, 520),
          run("r1", 515, 555, 560, 440),
        ]
      ),
      frame(
        "kf-2",
        "2. Weiterleiten in die Überzahl rechts",
        "RM bindet D4; RR zieht D5 nach innen und spielt den finalen Pass auf den freien RA.",
        [
          gk("tw", 535, 130),
          def("d1", "1", 275, 320),
          def("d2", "2", 405, 340),
          def("d3", "3", 525, 345),
          def("d4", "4", 615, 375),
          def("d5", "5", 725, 360),
          atk("la", "LA", 110, 290),
          atk("rl", "RL", 320, 525),
          atk("rm", "RM", 555, 445),
          atk("rr", "RR", 700, 435),
          atk("ra", "RA", 845, 225),
          atk("km", "KM", 535, 305),
          ball(725, 410),
        ],
        [
          pass("p2", 585, 445, 680, 435),
          pass("p3", 725, 410, 830, 245),
          shot("sh1", 815, 210, 465, 95),
        ]
      )
    ),
  },
  {
    catalogKey: "play-7-gegen-6-powerplay",
    title: "7-gegen-6 Powerplay: Zwei 2-gegen-2-Inseln",
    description:
      "Modernes dänisches 7-gegen-6 ohne Torwart: Zwei Kreisläufer fixieren den Innenblock und erzwingen auf beiden Halbseiten unlösbare 2-gegen-2-Überzahlen.",
    coachingPoints:
      "Klare Wechselregel für den Torwart vorab definieren! Geduldige, risikofreie Pässe bis zur 100%-Chance.",
    methodology: "DANISH",
    ageTiers: ["YOUTH_BA", "ADULT"],
    category: "POWERPLAY_7_6",
    courtMode: "HALF_COURT",
    tags: ["7-gegen-6", "Überzahl", "Kreisläufer"],
    boardData: board(
      frame(
        "kf-1",
        "1. 7-gegen-6 Grundordnung",
        "K1 und K2 stehen zwischen 2/3 und 4/5 und spalten die 6:0-Abwehr in zwei Inseln.",
        [
          gk("tw", 500, 125),
          def("d1", "1", 215, 305),
          def("d2", "2", 345, 335),
          def("d3", "3", 455, 330),
          def("d4", "4", 555, 330),
          def("d5", "5", 665, 335),
          def("d6", "6", 785, 305),
          atk("la", "LA", 110, 290),
          atk("rl", "RL", 290, 540),
          atk("rm", "RM", 500, 565),
          atk("rr", "RR", 710, 540),
          atk("ra", "RA", 890, 290),
          atk("k1", "K1", 395, 310),
          atk("k2", "K2", 610, 310),
          ball(500, 530),
        ],
        [
          zone("z1", 325, 295, 470, 375, "#facc15"),
          zone("z2", 540, 295, 685, 375, "#facc15"),
          pass("p1", 500, 530, 315, 530),
        ]
      ),
      frame(
        "kf-2",
        "2. Sperre auf D2 & Entscheidung links",
        "K1 sperrt D2; RL greift die Lücke an – hilft D3, ist K1 frei; hilft D1, ist LA frei!",
        [
          gk("tw", 485, 130),
          def("d1", "1", 230, 325),
          def("d2", "2", 355, 365),
          def("d3", "3", 445, 355),
          def("d4", "4", 560, 335),
          def("d5", "5", 665, 335),
          def("d6", "6", 785, 305),
          atk("la", "LA", 135, 240),
          atk("rl", "RL", 320, 425),
          atk("rm", "RM", 500, 545),
          atk("rr", "RR", 710, 535),
          atk("ra", "RA", 890, 290),
          atk("k1", "K1", 395, 310),
          atk("k2", "K2", 610, 310),
          ball(315, 395),
        ],
        [
          screen("sc1", 395, 310, 360, 350),
          pass("p2", 315, 395, 385, 325),
          pass("p3", 315, 395, 155, 255),
          shot("sh1", 320, 395, 535, 95),
        ]
      )
    ),
  },
  {
    catalogKey: "play-unterzahl-5-gegen-6-abwehr",
    title: "Unterzahl 5-gegen-6: Kompakte 5:0-Sicherung",
    description:
      "Klare Defensiv-Ordnung bei 2-Minuten-Strafe: Zentrum und Kreis bleiben kompromisslos geschlossen, der Gegner wird zu Würfen aus spitzem Außenwinkel gezwungen.",
    coachingPoints:
      "Ballferner Außenverteidiger rückt weit ein, um den Kreis mit abzudecken. Kein Herausstürzen auf 10m!",
    methodology: "MODERN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    category: "SHORTHANDED",
    courtMode: "HALF_COURT",
    tags: ["Unterzahl", "6:0-Abwehr"],
    boardData: board(
      frame(
        "kf-1",
        "1. Kompaktes 5:0-Zentrum",
        "Alle 5 Verteidiger stehen eng am 6m-Kreis und schützen die gefährliche Mitte.",
        [
          gk("tw", 500, 125),
          def("d1", "1", 255, 315),
          def("d2", "2", 380, 340),
          def("d3", "3", 500, 335),
          def("d4", "4", 620, 340),
          def("d5", "5", 745, 315),
          atk("la", "LA", 110, 290),
          atk("rl", "RL", 295, 535),
          atk("rm", "RM", 500, 560),
          atk("rr", "RR", 705, 535),
          atk("ra", "RA", 890, 290),
          atk("km", "KM", 505, 305),
          ball(500, 525),
        ],
        [
          zone("z1", 340, 295, 660, 370, "#38bdf8"),
          pass("p1", 500, 525, 680, 530),
        ]
      ),
      frame(
        "kf-2",
        "2. Geschlossenes Verschieben nach rechts",
        "Die 5er-Kette verschiebt geschlossen, lenkt den Abschluss auf den spitzen Winkel von RA.",
        [
          gk("tw", 545, 130),
          def("d1", "1", 300, 325),
          def("d2", "2", 425, 340),
          def("d3", "3", 545, 340),
          def("d4", "4", 660, 355),
          def("d5", "5", 775, 315),
          atk("la", "LA", 115, 290),
          atk("rl", "RL", 300, 535),
          atk("rm", "RM", 505, 540),
          atk("rr", "RR", 700, 480),
          atk("ra", "RA", 875, 255),
          atk("km", "KM", 525, 305),
          ball(725, 455),
        ],
        [
          pass("p2", 725, 455, 855, 270),
          shot("sh1", 830, 215, 535, 100),
        ]
      )
    ),
  },
  {
    catalogKey: "play-freiwurf-9m-sperre-shooter",
    title: "Freiwurf-Variante am 9m: Sperre für Rückraum-Shooter",
    description:
      "Einfache, hochwirksame Standard-Variante bei Zeitdruck oder direktem Freiwurf: KM sperrt die Blockkante, der Werfer läuft im Bogen mit vollem Tempo in den Wurf.",
    coachingPoints:
      "Ausführender (RM) hält den Ball sichtbar bereit und passt exakt auf Brusthöhe in den Anlauf; KM steht stabil vor dem äußeren Blocker.",
    methodology: "MODERN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    category: "FREE_THROW",
    courtMode: "HALF_COURT",
    tags: ["Wurftraining", "Sperre-Absetzen", "Crunchtime"],
    boardData: board(
      frame(
        "kf-1",
        "1. Aufstellung am 9m-Freiwurfpunkt",
        "Abwehr bildet 4er-Mauer; KM positioniert sich links neben der Mauer, RL holt Anlauf.",
        [
          gk("tw", 500, 125),
          def("d1", "1", 390, 355),
          def("d2", "2", 450, 350),
          def("d3", "3", 510, 350),
          def("d4", "4", 570, 355),
          atk("rm", "RM", 480, 440),
          atk("rl", "RL", 265, 575),
          atk("rr", "RR", 720, 515),
          atk("km", "KM", 355, 365),
          ball(480, 415),
        ],
        [
          screen("sc1", 355, 365, 385, 355),
          run("r1", 265, 575, 340, 435),
          pass("p1", 480, 415, 355, 440),
        ]
      ),
      frame(
        "kf-2",
        "2. Abschluss an der Blockkante vorbei",
        "RL fängt im Vollsprint und schließt über/neben der gesperrten Mauer ab.",
        [
          gk("tw", 495, 130),
          def("d1", "1", 395, 355),
          def("d2", "2", 450, 350),
          def("d3", "3", 510, 350),
          def("d4", "4", 570, 355),
          atk("rm", "RM", 480, 440),
          atk("rl", "RL", 340, 425),
          atk("rr", "RR", 720, 515),
          atk("km", "KM", 355, 365),
          ball(355, 395),
        ],
        [
          shot("sh1", 355, 395, 545, 95),
        ]
      )
    ),
  },
  {
    catalogKey: "play-gegenstoss-1-und-2-welle",
    title: "Gegenstoß 1. & 2. Welle: Schnelle Mitte + Kreuzen im Lauf",
    description:
      "Kompletter Tempogegenstoß im Ganzfeld: Ist die 1. Welle auf Außen gedeckt, übernimmt sofort die 2. Welle über die Mitte mit Kreuzen im Vollsprint gegen die unsortierte Abwehr.",
    coachingPoints:
      "Außen sprinten immer bis in die Tiefe (ziehen Verteidiger mit!), Rückraum kommt gestaffelt nach ohne zu prellen.",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    category: "FAST_BREAK",
    courtMode: "FULL_COURT",
    tags: ["Gegenstoß", "2. Welle", "Schnelle Mitte"],
    boardData: board(
      frame(
        "kf-1",
        "1. Ballgewinn & 1. Welle auf Außen",
        "TW prüft zuerst den langen Pass auf LA; ist LA gedeckt, geht der Ball direkt auf RM.",
        [
          gk("tw1", 80, 500),
          gk("tw2", 920, 500),
          atk("la", "LA", 420, 175),
          atk("rm", "RM", 300, 500),
          atk("rl", "RL", 260, 330),
          atk("rr", "RR", 260, 680),
          def("d1", "1", 540, 225),
          def("d2", "2", 560, 495),
          def("d3", "3", 545, 725),
          ball(120, 495),
        ],
        [
          pass("p1", 120, 495, 275, 500),
          run("r1", 420, 175, 765, 190),
          run("r2", 300, 500, 560, 500),
          run("r3", 260, 680, 620, 660),
        ]
      ),
      frame(
        "kf-2",
        "2. 2. Welle: Kreuzen gegen unsortierte Abwehr",
        "RM sprintet über die Mittellinie, bindet D2 und legt in den Lauf des durchstartenden RR.",
        [
          gk("tw1", 80, 500),
          gk("tw2", 920, 500),
          atk("la", "LA", 765, 190),
          atk("rm", "RM", 585, 490),
          atk("rl", "RL", 560, 325),
          atk("rr", "RR", 640, 660),
          def("d1", "1", 735, 250),
          def("d2", "2", 720, 490),
          def("d3", "3", 730, 650),
          ball(615, 505),
        ],
        [
          pass("p2", 615, 505, 675, 615),
          run("r4", 640, 660, 775, 565),
          shot("sh1", 785, 555, 935, 480),
        ]
      )
    ),
  },
];
