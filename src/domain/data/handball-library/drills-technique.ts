import type { LibraryDrill } from "../../schemas/training-library";
import { atk, ball, board, cone, def, frame, gk, pass, run, screen, shot, zone } from "./diagram-builders";

/**
 * 15 kuratierte Technik-, Positions- & 1-gegen-1-Übungen
 * (Dänische Schule, Deutsche Schule / DHB-RTK & Moderner Handball).
 */
export const LIBRARY_TECHNIQUE_DRILLS: readonly LibraryDrill[] = [
  {
    catalogKey: "tech-1v1-koerpertaeuschung",
    title: "1-gegen-1 Körpertäuschung mit Abschluss",
    subtitle: "DHB-Grundbaustein für Durchbruch zur Wurfhand- & Gegenhandseite",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TECHNIQUE",
    durationMinutes: 15,
    minPlayers: 6,
    maxPlayers: 16,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["1-gegen-1", "Wurftraining", "Stoßen"],
    equipment: "8 Handbälle, 4 Hütchen",
    description:
      "Angreifer startet von 11 Metern mit Ball auf einen aktiven Abwehrspieler zu, setzt Körpertäuschung (Wurfhand- oder Gegenhandseite) und schließt frei am 6m-Kreis ab.",
    coachingPoints:
      "Tiefer Körperschwerpunkt, erster Schritt explosiv am Verteidiger vorbei, Ball sicher am Körper führen.",
    variations:
      "Leichter: Abwehrspieler zunächst mit Händen hinter dem Rücken. Schwerer: Hilfsverteidiger rückt ein → Pass zum Kreis.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Anlauf & Täuschung am 9m",
        "RL läuft zentral auf Verteidiger D2 zu und deutet den Durchbruch nach links an.",
        [
          gk("tw", 500, 125),
          def("d2", "D2", 370, 355),
          atk("rl", "RL", 360, 620),
          cone("c1", 260, 425),
          cone("c2", 490, 425),
          ball(360, 585),
        ],
        [
          run("r1", 360, 620, 320, 430),
          zone("z1", 390, 290, 495, 395, "#22c55e"),
        ]
      ),
      frame(
        "kf-2",
        "Explosiver Durchbruch & Abschluss",
        "Nach der Gewichtsverlagerung zieht RL explosiv rechts an D2 vorbei zum 6m-Abschluss.",
        [
          gk("tw", 490, 130),
          def("d2", "D2", 335, 365),
          atk("rl", "RL", 440, 325),
          cone("c1", 260, 425),
          cone("c2", 490, 425),
          ball(445, 290),
        ],
        [
          run("r2", 320, 430, 440, 325),
          shot("sh1", 445, 290, 535, 95),
        ]
      )
    ),
  },
  {
    catalogKey: "tech-1v1-ueberzieher-nullschritt",
    title: "1-gegen-1 Überzieher & Nullschritt-Timing",
    subtitle: "Dynamisches Zweikampfverhalten mit sauberem Schritt-Rhythmus",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TECHNIQUE",
    durationMinutes: 15,
    minPlayers: 6,
    maxPlayers: 16,
    hallSpace: "HALF_COURT",
    intensity: "HIGH",
    tags: ["1-gegen-1", "Stoßen", "Wurftraining"],
    equipment: "8 Handbälle, 2 Hütchen",
    description:
      "RM spielt den Ball in die Vorwärtsbewegung von RL/RR. Mit dem Nullschritt (Ballannahme in der Luft) erfolgt ein tiefer Antritt zur Wurfarmseite und der dynamische Überzieher zur Gegenhand – gefolgt vom Sprungwurf.",
    coachingPoints:
      "Ball im Sprung fangen (Nullschritt!), erst Gegner auf den falschen Fuß binden, dann tief und eng an der Hüfte vorbei beschleunigen.",
    variations:
      "Verteidiger schließt bewusst die Gegenhandseite → Angreifer liest und geht konsequent zur Wurfhandseite durch.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Zuspiel in den Nullschritt",
        "RM passt in den Lauf von RL; RL fängt den Ball in der Luft vor dem Verteidiger.",
        [
          gk("tw", 500, 125),
          def("d2", "D2", 355, 365),
          atk("rm", "RM", 535, 575),
          atk("rl", "RL", 320, 610),
          ball(500, 570),
        ],
        [
          pass("p1", 500, 570, 350, 470),
          run("r1", 320, 610, 345, 455),
        ]
      ),
      frame(
        "kf-2",
        "Überzieher & Abschluss",
        "RL zieht zur Mitte an und überzieht explosiv nach außen in die offene Lücke.",
        [
          gk("tw", 470, 135),
          def("d2", "D2", 385, 360),
          atk("rm", "RM", 535, 575),
          atk("rl", "RL", 280, 340),
          ball(295, 305),
        ],
        [
          run("r2", 345, 455, 280, 340),
          shot("sh1", 295, 305, 525, 95),
        ]
      )
    ),
  },
  {
    catalogKey: "tech-lauftaeuschung-ohne-ball",
    title: "Lauftäuschung ohne Ball & Freilaufen",
    subtitle: "Spielintelligenz ohne Ball: erst Lücke öffnen, dann fangen",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TECHNIQUE",
    durationMinutes: 12,
    minPlayers: 6,
    maxPlayers: 14,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["Spilintelligens", "1-gegen-1", "Passen & Fangen"],
    equipment: "6 Handbälle, 2 Hütchen",
    description:
      "Angreifer ohne Ball startet mit einer klaren Lauftäuschung (z. B. kurz Richtung 6m oder nach außen), zieht den Verteidiger mit und explodiert im Richtungswechsel in den freien Raum. Der Passgeber spielt exakt ins Timing.",
    coachingPoints:
      "Die Täuschung muss glaubhaft sein (Körper + Blick!), erst nach dem Kontakt/Reagieren des Verteidigers beschleunigen. Passgeber wartet auf den klaren Blick- und Hand-Cue.",
    variations:
      "Als 2-gegen-2 mit zusätzlichem Passgeber erweitern; Verteidiger darf Passweg aktiv abfangen.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Glaubhafte Lauftäuschung",
        "RR täuscht den Lauf nach außen an und zieht seinen Bewacher mit.",
        [
          gk("tw", 500, 125),
          def("d2", "D2", 650, 375),
          atk("rm", "RM", 480, 560),
          atk("rr", "RR", 690, 540),
          ball(480, 525),
        ],
        [
          run("r1", 690, 540, 770, 440),
          zone("z1", 535, 300, 650, 415, "#22c55e"),
        ]
      ),
      frame(
        "kf-2",
        "Richtungswechsel & Pass in die Gasse",
        "RR bricht nach innen durch, erhält den Pass von RM direkt in den Lauf und schließt ab.",
        [
          gk("tw", 515, 130),
          def("d2", "D2", 720, 395),
          atk("rm", "RM", 480, 545),
          atk("rr", "RR", 590, 360),
          ball(505, 515),
        ],
        [
          run("r2", 770, 440, 590, 355),
          pass("p1", 505, 515, 585, 375),
          shot("sh1", 590, 330, 470, 95),
        ]
      )
    ),
  },
  {
    catalogKey: "tech-rueckraum-wurfserie",
    title: "Rückraum-Wurfserie (Stemm-, Sprung-, Schlag- & Knickwurf)",
    subtitle: "Variable Wurftechnik aus 9–11 Metern mit sauberer Zielvorgabe",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TECHNIQUE",
    durationMinutes: 15,
    minPlayers: 6,
    maxPlayers: 16,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["Wurftraining", "Torwart"],
    equipment: "12 Handbälle, 2 Hütchen, 2–3 passive Blocker oder Weichbodenmatte",
    description:
      "Stationstraining aus RL, RM und RR: Pro Durchgang wechselt die Wurfart – 1) hoher Sprungwurf über den Block, 2) dynamischer Stemmwurf am Block vorbei, 3) Schlag-/Knickwurf auf Hüft-/Kniehöhe. Ziel-Ecken vorab klar vorgeben.",
    coachingPoints:
      "Stemmbein aktiv gegen den Boden arbeiten, Bogenspannung über Hüfte und Schulter aufbauen, Ellenbogen über Schulterhöhe (außer beim bewussten Knickwurf). Nach jedem Wurf kurz auslaufen.",
    variations:
      "Trainer hält farbige Leibchen hoch (Farbe = Wurfecke kurz vor Abwurf); Harzfrei: stärkerer Fokus auf Stemm- und flache Aufsetzer.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Anspiel aus der Mitte auf RL/RR",
        "Passgeber RM bedient im Wechsel RL und RR für die angesagte Wurfvariante.",
        [
          gk("tw", 500, 125),
          def("b1", "B", 385, 340),
          def("b2", "B", 615, 340),
          atk("rl", "RL", 320, 620),
          atk("rm", "RM", 500, 570),
          atk("rr", "RR", 680, 620),
          ball(470, 560),
        ],
        [
          pass("p1", 470, 560, 355, 495),
          run("r1", 320, 620, 365, 465),
        ]
      ),
      frame(
        "kf-2",
        "Abschluss über/am Block vorbei",
        "RL schließt am 9m-Bogen mit Sprung- oder Stemmwurf zielgenau in die lange Ecke ab.",
        [
          gk("tw", 480, 130),
          def("b1", "B", 385, 340),
          def("b2", "B", 615, 340),
          atk("rl", "RL", 370, 445),
          atk("rm", "RM", 500, 570),
          atk("rr", "RR", 680, 620),
          ball(385, 415),
        ],
        [
          shot("sh1", 385, 415, 545, 95),
          zone("z1", 515, 72, 568, 120, "#facc15"),
        ]
      )
    ),
  },
  {
    catalogKey: "tech-sprungwurf-gegen-block",
    title: "Sprungwurf gegen 2er-Block (Lesen & Abknicken)",
    subtitle: "Block-Torwart-Absprache im Angriff gezielt ausspielen",
    methodology: "MODERN",
    ageTiers: ["YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT"],
    phase: "TECHNIQUE",
    durationMinutes: 15,
    minPlayers: 6,
    maxPlayers: 14,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["Wurftraining", "Torwart", "6:0-Abwehr"],
    equipment: "10 Handbälle, 2 Leibchen",
    description:
      "Zwei aktive Abwehrspieler stellen einen Block (kurze oder lange Ecke abgedeckt) in Absprache mit dem Torwart. Der Rückraumwerfer muss im Absprung lesen, welche Ecke der Block schließt, und den Wurf entsprechend setzen oder abknicken.",
    coachingPoints:
      "Höhe und Gleichgewicht im Sprung halten, spät entscheiden (nicht vorher schon die Ecke verraten!), beim Abknicken Hüfte aktiv mitdrehen.",
    variations:
      "Zusätzlicher Kreisläufer am 6m: Wenn beide Blocker hochspringen, darf statt Wurf der Bodenpass an den Kreis gespielt werden.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Anlauf gegen 2er-Block",
        "D2 und D3 schließen die kurze Ecke; TW sichert die lange Ecke.",
        [
          gk("tw", 525, 125),
          def("d2", "D2", 390, 330),
          def("d3", "D3", 445, 325),
          atk("rl", "RL", 360, 580),
          atk("rm", "RM", 550, 560),
          ball(520, 555),
        ],
        [
          pass("p1", 520, 555, 400, 480),
          run("r1", 360, 580, 415, 445),
        ]
      ),
      frame(
        "kf-2",
        "Wurf am Block vorbei / Knickwurf",
        "RL liest den Block und wirft am äußeren Blockarm vorbei oder knickt flach ab.",
        [
          gk("tw", 525, 130),
          def("d2", "D2", 395, 345),
          def("d3", "D3", 450, 340),
          atk("rl", "RL", 420, 430),
          atk("rm", "RM", 550, 560),
          ball(445, 405),
        ],
        [
          shot("sh1", 445, 405, 465, 95),
          shot("sh2", 445, 405, 550, 100),
        ]
      )
    ),
  },
  {
    catalogKey: "tech-aussenwurf-schule",
    title: "Außenwurf-Schule (Winkel, Kurz/Lang, Heber & Dreher)",
    subtitle: "Winkelvergrößerung & Wurfwahl für Links- und Rechtsaußen",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE", "GOALKEEPER_FOCUS"],
    phase: "TECHNIQUE",
    durationMinutes: 15,
    minPlayers: 6,
    maxPlayers: 14,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["Außenwurf", "Wurftraining", "Torwart"],
    equipment: "12 Handbälle, 2 Matten oder Hütchen zur Winkelmarkierung",
    description:
      "Links- und Rechtsaußen werden im Wechsel aus dem Rückraum angespielt. Fokus auf weiten Absprung Richtung 7m-Punkt (Winkel öffnen!), langes Stehen in der Luft und bewusste Reaktion auf die Torwartbewegung (lang hoch, lang tief, kurz, Heber/Dreher).",
    coachingPoints:
      "Erst breit an der Seitenlinie stehen, im spitzen Winkel weit in den Kreis springen (nicht nach vorne-außen wegkippen!). Blick bleibt auf dem Torwart – erst werfen, wenn der TW sich bewegt.",
    variations:
      "Harzfrei: Fokus auf präzise Aufsetzer, flach lang und saubere Heber statt riskanter Dreher; mit aktivem Außenverteidiger als Störer.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Breite Ausgangsposition & Anspiel",
        "LA startet ganz breit an der Seitenlinie und erhält den Pass von RL in den Lauf.",
        [
          gk("tw", 445, 130),
          atk("rl", "RL", 340, 480),
          atk("la", "LA", 95, 290),
          atk("ra", "RA", 905, 290),
          cone("c1", 250, 210),
          ball(310, 465),
        ],
        [
          pass("p1", 310, 465, 145, 265),
          run("r1", 95, 290, 235, 215),
        ]
      ),
      frame(
        "kf-2",
        "Weiter Sprung & Winkelvergrößerung",
        "LA springt weit in Richtung Tor-Mitte ab, liest den TW und wählt kurz, lang oder Heber.",
        [
          gk("tw", 445, 135),
          atk("rl", "RL", 340, 480),
          atk("la", "LA", 285, 195),
          atk("ra", "RA", 905, 290),
          cone("c1", 250, 210),
          ball(315, 185),
        ],
        [
          shot("sh1", 315, 185, 550, 92),
          shot("sh2", 315, 185, 445, 92),
        ]
      )
    ),
  },
  {
    catalogKey: "tech-kreislaeufer-schule",
    title: "Kreisläufer-Schule (Sperre, Fangen unter Kontakt & Fallwurf)",
    subtitle: "Spezialtraining für Kreisspieler & Rückraum-Anspieler",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TECHNIQUE",
    durationMinutes: 15,
    minPlayers: 6,
    maxPlayers: 12,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["Kreisläufer", "Kreisanspiel", "Sperre-Absetzen", "Wurftraining"],
    equipment: "8 Handbälle, optional 1 Weichbodenmatte für Fallwurf-Einstieg",
    description:
      "KM arbeitet aktiv gegen einen Verteidiger am 6m-Kreis: Position erkämpfen (breiter, tiefer Stand), Handziel für den Rückraum zeigen, Boden- oder Direktpass unter leichtem Kontakt fangen, sauber abdrehen und per Sprung- oder Fallwurf abschließen.",
    coachingPoints:
      "KM: Tiefer Schwerpunkt, breite Basis, erst nach dem Fangen drehen (nicht vorher wegkippen!). Rückraum: flache Bodenpässe auf die ballferne Seite des Verteidigers spielen.",
    variations:
      "Zwei Bälle schnell hintereinander (Rebound-/Nachwurf-Reaktion); Abwehrspieler darf Passweg zustellen → KM setzt sich auf die andere Seite ab.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Sperre stellen & Zielhand zeigen",
        "KM blockt Verteidiger D3 am 6m und bietet RM die freie Hand zum Bodenpass an.",
        [
          gk("tw", 500, 125),
          def("d3", "D3", 465, 330),
          atk("km", "KM", 515, 325),
          atk("rm", "RM", 545, 520),
          ball(545, 485),
        ],
        [
          screen("sc1", 515, 325, 475, 330),
          pass("p1", 545, 485, 550, 345),
        ]
      ),
      frame(
        "kf-2",
        "Abdrehen & Fallwurf am 6m",
        "KM fängt den Ball sicher, dreht eng über die freie Schulter ab und schließt frei ab.",
        [
          gk("tw", 510, 135),
          def("d3", "D3", 465, 340),
          atk("km", "KM", 545, 285),
          atk("rm", "RM", 545, 520),
          ball(540, 250),
        ],
        [
          run("r1", 515, 325, 545, 285),
          shot("sh1", 540, 250, 465, 95),
        ]
      )
    ),
  },
  {
    catalogKey: "tech-daenisches-stossen-nahtstelle",
    title: "Dänisches Stoßen auf die Nahtstelle (Bredde og Dybde)",
    subtitle: "Tiefe holen, Verteidiger binden & im Lauf weiterleiten",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TECHNIQUE",
    durationMinutes: 15,
    minPlayers: 6,
    maxPlayers: 14,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["Stoßen", "Spilintelligens", "Passen & Fangen"],
    equipment: "8 Handbälle, 3 Hütchen",
    description:
      "Drei Rückraumspieler und ein Außen spielen gegen 2–3 halbaktive Verteidiger. Jeder Ballbesitzer holt erst Tiefe (11–12m), stößt mit voller Torgefahr auf die Nahtstelle zwischen zwei Verteidigern und passt erst im letzten Moment weiter, wenn der Gegner gebunden ist.",
    coachingPoints:
      "Keine Alibi-Pässe im Stand! Erst wenn du selbst gefährlich zum Tor gehst, muss der Verteidiger reagieren und öffnet die nächste Lücke („Binde einen – mach den nächsten frei“).",
    variations:
      "Verteidiger dürfen frei entscheiden, ob sie heraustreten (→ Pass weiter) oder passiv bleiben (→ eigener Durchbruch/Wurf).",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Tiefe holen & auf Nahtstelle stoßen",
        "RL kommt aus der Tiefe und stößt mit Torgefahr zwischen D1 und D2.",
        [
          gk("tw", 500, 125),
          def("d1", "D1", 260, 330),
          def("d2", "D2", 420, 350),
          def("d3", "D3", 600, 350),
          atk("la", "LA", 120, 285),
          atk("rl", "RL", 320, 620),
          atk("rm", "RM", 510, 610),
          atk("rr", "RR", 720, 620),
          ball(330, 585),
        ],
        [
          run("r1", 320, 620, 355, 420),
          zone("z1", 315, 325, 390, 415, "#facc15"),
        ]
      ),
      frame(
        "kf-2",
        "Bindung & Weiterleiten in die Breite",
        "D2 tritt heraus; RL passt exakt im Lauf auf RM, der die nächste Nahtstelle attackiert.",
        [
          gk("tw", 500, 125),
          def("d1", "D1", 275, 345),
          def("d2", "D2", 395, 395),
          def("d3", "D3", 585, 355),
          atk("la", "LA", 120, 270),
          atk("rl", "RL", 355, 430),
          atk("rm", "RM", 505, 495),
          atk("rr", "RR", 710, 560),
          ball(385, 440),
        ],
        [
          pass("p1", 385, 440, 490, 485),
          run("r2", 505, 495, 535, 385),
          run("r3", 710, 560, 695, 440),
        ]
      )
    ),
  },
  {
    catalogKey: "tech-druckpass-2v1-aussenbahn",
    title: "Druckpass & 2-gegen-1 auf der Außenbahn",
    subtitle: "Präzises Abräumen bis zum freien Außen",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TECHNIQUE",
    durationMinutes: 12,
    minPlayers: 6,
    maxPlayers: 14,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["Überzahl", "Außenwurf", "Stoßen"],
    equipment: "8 Handbälle, 2 Hütchen",
    description:
      "Auf beiden Hallenseiten parallel: Rückraumspieler (RL/RR) und Außen (LA/RA) spielen im 2-gegen-1 gegen den Außenverteidiger (D1). Stößt der Rückraum sauber nach innen, bleibt D1 innen → Pass auf Außen. Bleibt D1 außen → eigener Durchbruch.",
    coachingPoints:
      "Rückraumspieler darf nicht nach außen abdriften (nimmt dem Außen sonst den Winkel weg!). Steiler Laufweg Richtung Torpfosten, Pass auf Brusthöhe in den Lauf.",
    variations:
      "Start nach schnellem Doppelpass mit der Mitte; Verteidiger startet versetzt von 6m für realen Spielrhythmus.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Steiler Stoß von RL gegen D1",
        "RL greift konsequent die Lücke innen an; LA hält maximale Breite.",
        [
          gk("tw", 470, 130),
          def("d1", "D1", 250, 325),
          atk("rl", "RL", 325, 540),
          atk("la", "LA", 110, 300),
          ball(315, 505),
        ],
        [
          run("r1", 325, 540, 310, 375),
          run("r2", 110, 300, 175, 235),
        ]
      ),
      frame(
        "kf-2",
        "Freispielen oder Durchbruch",
        "D1 hilft nach innen ein → RL spielt den scharfen Druckpass auf den startenden LA.",
        [
          gk("tw", 455, 135),
          def("d1", "D1", 285, 355),
          atk("rl", "RL", 315, 395),
          atk("la", "LA", 180, 235),
          ball(285, 375),
        ],
        [
          pass("p1", 285, 375, 195, 250),
          shot("sh1", 215, 215, 535, 95),
        ]
      )
    ),
  },
  {
    catalogKey: "tech-taeuschung-kreisanspiel-2v2",
    title: "Täuschung & Kreisanspiel im 2-gegen-2",
    subtitle: "Kooperation Rückraum – Kreisläufer im Entscheidungsdruck",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TECHNIQUE",
    durationMinutes: 15,
    minPlayers: 6,
    maxPlayers: 14,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["Kreisanspiel", "1-gegen-1", "Kreisläufer"],
    equipment: "8 Handbälle, 2 Leibchen",
    description:
      "Rückraumspieler und Kreisläufer spielen 2-gegen-2 im Mittel- oder Halbbereich. Der Rückraum attackiert im 1-gegen-1 seinen direkten Gegenspieler. Hilft der zweite Verteidiger aus, öffnet sich sofort der Passweg zum sich lösenden Kreisläufer.",
    coachingPoints:
      "Erst 1-gegen-1 gewinnen, damit Hilfe erzwungen wird! KM bewegt sich immer ins Sichtfeld des Ballführenden und gegenläufig zum helfenden Verteidiger.",
    variations:
      "Bodenpass-Pflicht bei hohem Block; nach Abschluss sofortiger Rollenwechsel (Angriff wird Abwehr).",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "1-gegen-1 erzwingt Hilfe",
        "RM attackiert D3 im 1-gegen-1; D4 muss zum Helfen einrücken.",
        [
          gk("tw", 500, 125),
          def("d3", "D3", 435, 345),
          def("d4", "D4", 575, 340),
          atk("rm", "RM", 440, 540),
          atk("km", "KM", 575, 305),
          ball(440, 505),
        ],
        [
          run("r1", 440, 540, 495, 395),
          run("r2", 575, 340, 520, 365),
        ]
      ),
      frame(
        "kf-2",
        "Bodenpass an den freien Kreis",
        "KM löst sich im Rücken von D4, empfängt den Bodenpass und schließt am 6m ab.",
        [
          gk("tw", 515, 130),
          def("d3", "D3", 445, 370),
          def("d4", "D4", 525, 375),
          atk("rm", "RM", 495, 415),
          atk("km", "KM", 605, 295),
          ball(525, 395),
        ],
        [
          pass("p1", 525, 395, 595, 315),
          shot("sh1", 605, 265, 470, 95),
        ]
      )
    ),
  },
  {
    catalogKey: "tech-daenische-tw-schule",
    title: "Dänische Torwart-Schule: Ruhiger Stand & Außenwinkel",
    subtitle: "Stellungsspiel, Balance & langes Stehenbleiben statt Abtauchen",
    methodology: "DANISH",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE", "GOALKEEPER_FOCUS"],
    phase: "TECHNIQUE",
    durationMinutes: 15,
    minPlayers: 4,
    maxPlayers: 10,
    hallSpace: "HALF_COURT",
    intensity: "MEDIUM",
    tags: ["Torwart", "Außenwurf", "Wurftraining"],
    equipment: "12 Handbälle, 3 Hütchen auf dem Torwart-Halbkreis",
    description:
      "Drei Werfer (LA, RL, RA) passen den Ball im Bogen hin und her. Der Torwart verschiebt mit kurzen, flachen Seitgaloppschritten sauber auf dem Halbkreis (ohne Hüpfen!) und schließt bei angesagtem Wurf die Ecke mit ruhigem Oberkörper und aktivem Bein.",
    coachingPoints:
      "Hände bleiben hoch im Sichtfeld, kein vorzeitiges Wegtauchen („lange groß bleiben!“). Bei Außenwürfen kurzen Pfosten konsequent mit Körper + oberem Arm schließen.",
    variations:
      "Freie Wurfwahl auf Trainer-Kommando; 2. Ball direkt als Nachwurf aus 6m für sofortige Anschluss-Reaktion.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Verschieben auf dem TW-Halbkreis",
        "Ball wandert von RL nach LA; TW verschiebt ruhig und flach an den kurzen Pfosten.",
        [
          gk("tw", 495, 130),
          cone("c1", 435, 130),
          cone("c2", 500, 165),
          cone("c3", 565, 130),
          atk("la", "LA", 160, 230),
          atk("rl", "RL", 350, 440),
          atk("ra", "RA", 840, 230),
          ball(325, 425),
        ],
        [
          pass("p1", 325, 425, 185, 250),
          run("r1", 495, 130, 445, 125),
        ]
      ),
      frame(
        "kf-2",
        "Winkelverkürzung gegen Außen",
        "TW steht ruhig am Pfosten, hält Hände hoch und reagiert erst auf den Abwurf.",
        [
          gk("tw", 445, 125),
          cone("c1", 435, 130),
          cone("c2", 500, 165),
          cone("c3", 565, 130),
          atk("la", "LA", 240, 190),
          atk("rl", "RL", 350, 440),
          atk("ra", "RA", 840, 230),
          ball(270, 180),
        ],
        [
          shot("sh1", 270, 180, 445, 105),
          zone("z1", 425, 75, 475, 145, "#38bdf8"),
        ]
      )
    ),
  },
  {
    catalogKey: "tech-tw-nahwurf-reaktion",
    title: "Torwart-Nahwurf & Tennisball-Reaktion",
    subtitle: "Explosive Fußarbeit & Hand-Auge-Koordination für Torwarte",
    methodology: "MODERN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE", "GOALKEEPER_FOCUS"],
    phase: "TECHNIQUE",
    durationMinutes: 12,
    minPlayers: 2,
    maxPlayers: 8,
    hallSpace: "THIRD_COURT",
    intensity: "HIGH",
    tags: ["Torwart", "Koordination"],
    equipment: "4 Tennisbälle, 6 Handbälle, 2 Hütchen",
    description:
      "Block 1 (Tennisball): TW steht mit dem Rücken zur Wand/zum Trainer, dreht sich auf Kommando und fängt/wehrt schnelle Tennisbälle ab. Block 2 (6m-Nahwurf): Schnelle Serien à 4–5 halbhohe und flache Würfe im Wechsel mit kurzer aktiver Pause.",
    coachingPoints:
      "Schnelle Ausgangsstellung nach jedem Ball, Gewicht auf dem Vorfuß, aktive Fuß-Hand-Kombination bei flachen Würfen (Fuß führt, Hand deckt darüber ab).",
    variations:
      "Perfekt als separate Station für den Co-Trainer, während die Feldspieler parallel 1-gegen-1 trainieren.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Reaktions-Serie am 6m",
        "Zwei Werfer wechseln schnelle halbhohe und flache Würfe aus 7m ab.",
        [
          gk("tw", 500, 135),
          atk("w1", "W1", 390, 365),
          atk("w2", "W2", 610, 365),
          ball(405, 335, "b1"),
          ball(595, 335, "b2"),
        ],
        [
          shot("sh1", 405, 335, 465, 110),
          run("r1", 500, 135, 470, 135),
        ]
      ),
      frame(
        "kf-2",
        "Anschluss-Reaktion Gegenseite",
        "Sofort nach der Parade folgt der zweite Ball von W2 in die andere Ecke.",
        [
          gk("tw", 525, 135),
          atk("w1", "W1", 390, 365),
          atk("w2", "W2", 610, 365),
          ball(595, 335, "b2"),
        ],
        [
          shot("sh2", 595, 335, 545, 110),
          run("r2", 470, 135, 535, 135),
        ]
      )
    ),
  },
  {
    catalogKey: "tech-abwehr-individualtechnik",
    title: "Abwehr-Individualtechnik: Beinarbeit, Kontakt & Festmachen",
    subtitle: "Sauberes 1-gegen-1-Verteidigen ohne 2-Minuten-Fouls",
    methodology: "GERMAN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TECHNIQUE",
    durationMinutes: 15,
    minPlayers: 6,
    maxPlayers: 16,
    hallSpace: "HALF_COURT",
    intensity: "HIGH",
    tags: ["6:0-Abwehr", "1-gegen-1", "3:2:1-Abwehr"],
    equipment: "4 Hütchen, 6 Handbälle",
    description:
      "In zwei Gassen am 9m-Kreis: Angreifer greift mit 70–90 % Tempo an. Der Verteidiger tritt aktiv auf 8–9m entgegen, stellt den Körper vor den Angreifer (Beine arbeiten zuerst!), nimmt den Kontakt mit angewinkelten Armen an der Wurfschulter/Hüfte an und macht sauber fest.",
    coachingPoints:
      "Beine schlagen Arme! Nie nur mit ausgestreckten Armen greifen (= 2 Min.!), tiefer Schwerpunkt, eine Hand Richtung Wurfarm/Ball, eine an die Hüfte, danach sofort wieder auf 6m zurückschieben.",
    variations:
      "Ohne Ball (reine Beinarbeit-Spiegelung) als Einstieg; danach mit Ball und live Schiedsrichter-Pfiff bei sauberem Festmachen.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Aktives Entgegentreten am 8–9m",
        "D2 tritt aus 6m explosiv dem anlaufenden RL entgegen und schließt die Wurfarmseite.",
        [
          gk("tw", 500, 125),
          def("d2", "D2", 360, 325),
          atk("rl", "RL", 360, 560),
          cone("c1", 270, 425),
          cone("c2", 460, 425),
          ball(360, 525),
        ],
        [
          run("r1", 360, 325, 360, 410),
          run("r2", 360, 560, 360, 445),
        ]
      ),
      frame(
        "kf-2",
        "Sauberes Festmachen & Rückzug",
        "Nach dem Stopp-Foul am 9m sofort wieder kompakt Richtung 6m-Linie orientieren.",
        [
          gk("tw", 500, 125),
          def("d2", "D2", 360, 400),
          atk("rl", "RL", 360, 455),
          cone("c1", 270, 425),
          cone("c2", 460, 425),
          ball(360, 435),
        ],
        [
          zone("z1", 315, 370, 405, 430, "#38bdf8"),
          run("r3", 360, 400, 360, 325),
        ]
      )
    ),
  },
  {
    catalogKey: "tech-wurf-abc-kinderhandball",
    title: "Wurf-ABC im Kinderhandball (Schlagwurf & Stemmschritt)",
    subtitle: "Spielerische Wurfschule mit Zielzielen für Minis & E-Jugend",
    methodology: "GERMAN",
    ageTiers: ["MINIS_E", "YOUTH_DC"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TECHNIQUE",
    durationMinutes: 12,
    minPlayers: 6,
    maxPlayers: 16,
    hallSpace: "HALF_COURT",
    intensity: "LOW",
    tags: ["Kinderhandball", "Wurftraining", "Koordination"],
    equipment: "12 Kinderhandbälle, 4 Hütchen, 2 Reifen oder Leibchen in den Torecken",
    description:
      "Stationen-Parcours mit Zielwerfen: 1) Großer Stemmschritt (links vor bei Rechtshändern) über ein flaches Hütchen, 2) „Bogen spannen“ (freier Arm zeigt zum Ziel), 3) Zielwurf auf aufgehängte Leibchen oder Hütchen auf dem Kasten.",
    coachingPoints:
      "Einfache Bilder nutzen: „Freie Hand zeigt aufs Ziel – Ellenbogen hoch wie ein Speer – großer Schritt nach vorn!“. Viel werfen lassen, wenig Schlange stehen.",
    variations:
      "Wettkampf: Welches Team räumt zuerst 5 Hütchen vom Kasten ab? Schwache Hand als Bonus-Runde.",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "2 Wurf-Gassen auf Zielzonen",
        "Kinder laufen über Markierungshütchen in den Stemmschritt und zielen auf die Ecken.",
        [
          cone("c1", 350, 440),
          cone("c2", 650, 440),
          atk("a1", "1", 350, 580),
          atk("a2", "2", 650, 580),
          ball(350, 545, "b1"),
          ball(650, 545, "b2"),
        ],
        [
          zone("z1", 435, 72, 478, 120, "#22c55e"),
          zone("z2", 522, 72, 565, 120, "#22c55e"),
          run("r1", 350, 580, 360, 420),
          run("r2", 650, 580, 640, 420),
        ]
      ),
      frame(
        "kf-2",
        "Zielwurf auf die Eck-Ziele",
        "Nach dem Stemmschritt sauberer Schlagwurf in die markierten Zielzonen.",
        [
          cone("c1", 350, 440),
          cone("c2", 650, 440),
          atk("a1", "1", 365, 410),
          atk("a2", "2", 635, 410),
          ball(375, 380, "b1"),
          ball(625, 380, "b2"),
        ],
        [
          zone("z1", 435, 72, 478, 120, "#22c55e"),
          zone("z2", 522, 72, 565, 120, "#22c55e"),
          shot("sh1", 375, 380, 455, 95),
          shot("sh2", 625, 380, 545, 95),
        ]
      )
    ),
  },
  {
    catalogKey: "tech-beidhaendiges-passen-zeitdruck",
    title: "Schnellpass-Rhythmus & Beidhändigkeit unter Zeitdruck",
    subtitle: "Ballfluss ohne Prellen für harzfreies & schnelles Spiel",
    methodology: "MODERN",
    ageTiers: ["YOUTH_DC", "YOUTH_BA", "ADULT"],
    practiceContexts: ["SMALL_GROUP", "HALF_OR_THIRD_COURT", "RESIN_FREE"],
    phase: "TECHNIQUE",
    durationMinutes: 10,
    minPlayers: 6,
    maxPlayers: 16,
    hallSpace: "THIRD_COURT",
    intensity: "MEDIUM",
    tags: ["Passen & Fangen", "Koordination", "Spilintelligens"],
    equipment: "4 Handbälle, 4 Hütchen",
    description:
      "Dreier- oder Vierergruppen spielen auf engem Raum (8×8m) im 45-Sekunden-Takt: 1) beidhändiges sicheres Fangen mit sofortigem Weiterleiten, 2) Pass mit der schwachen Hand, 3) Bodenpass um einen zentralen Störer herum.",
    coachingPoints:
      "Weiche Hände beim Fangen (Ball aktiv dämpfen, besonders ohne Harz!), Ellbogen beim Pass sauber durchstrecken, Füße immer in Bewegung.",
    variations:
      "Wettkampf: Welche Gruppe schafft in 60 Sekunden die meisten fehlerfreien Pässe ohne Prellen?",
    courtMode: "HALF_COURT",
    diagramData: board(
      frame(
        "kf-1",
        "Enger Pass-Rhythmus im 4er-Feld",
        "Vier Spieler halten den Ball im hohen Tempo gegen 1 aktiven Störer im Zentrum.",
        [
          atk("a1", "1", 300, 520),
          atk("a2", "2", 700, 520),
          atk("a3", "3", 700, 800),
          atk("a4", "4", 300, 800),
          def("d1", "S", 500, 660),
          ball(330, 530),
        ],
        [
          pass("p1", 330, 530, 665, 525),
          run("r1", 500, 660, 610, 570),
        ]
      ),
      frame(
        "kf-2",
        "Bodenpass am Störer vorbei",
        "Spieler 2 nutzt die geöffnete Gasse für den scharfen Pass auf 3 oder diagonal auf 4.",
        [
          atk("a1", "1", 300, 520),
          atk("a2", "2", 700, 520),
          atk("a3", "3", 700, 800),
          atk("a4", "4", 300, 800),
          def("d1", "S", 605, 575),
          ball(685, 555),
        ],
        [
          pass("p2", 685, 555, 695, 765),
          pass("p3", 685, 555, 335, 785),
        ]
      )
    ),
  },
];
