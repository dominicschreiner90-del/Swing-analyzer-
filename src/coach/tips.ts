/**
 * Die Tipps: was auffällt, warum es stört, wie es besser geht und eine Übung dazu.
 *
 * Jede Aussage hat eine Quelle oder ist mit `source: null` als eigene Einschätzung markiert.
 * Die Texte sind sinngemäß aus den verlinkten Artikeln übertragen, nicht wörtlich übersetzt.
 */

export interface Source {
  label: string;
  url: string;
}

/** Ein Text mit Beleg; ohne Quelle zeigt die App "eigene Einschätzung". */
export interface Sourced {
  text: string;
  source: Source | null;
}

export type TipId =
  | "posture"
  | "hip_sway"
  | "reverse_pivot"
  | "hanging_back"
  | "head_side"
  | "head_height"
  | "tempo"
  | "stance_narrow"
  | "stance_wide"
  | "lead_arm";

export interface Tip {
  title: string;
  /** Warum das stört. */
  why: Sourced;
  /** Wie es besser aussieht. */
  better: Sourced;
  drill: { name: string; steps: string[]; source: Source; note?: string };
}

const CURDT: Source = {
  label: "Alison Curdt, PGA und LPGA Master Professional (golf.com)",
  url: "https://golf.com/instruction/drill-skills-how-a-chair-can-fix-the-problem-plaguing-70-percent-of-amateur-golfers/",
};
const MAYO: Source = {
  label: "Joshua Mayo, Golf Monthly Top 50 Coach",
  url: "https://www.golfmonthly.com/tips/sway-no-more-rid-your-golf-swing-of-this-destructive-habit-with-one-expert-drill",
};
const BACKHOUSE_WEIGHT: Source = {
  label: "Jack Backhouse, PGA Professional (National Club Golfer)",
  url: "https://www.nationalclubgolfer.com/golf-tips/how-to-transfer-your-weight-properly",
};
const BACKHOUSE_HEAD: Source = {
  label: "Jack Backhouse, PGA Professional (National Club Golfer)",
  url: "https://www.nationalclubgolfer.com/golf-tips/how-to-keep-your-head-still-in-the-golf-swing",
};
const COE: Source = {
  label: "Joanna Coe, PGA Coach (pga.com)",
  url: "https://www.pga.com/story/a-steady-head-will-help-you-make-consistent-contact-in-your-golf-swing",
};
const EMERSON: Source = {
  label: "Ben Emerson, PGA Pro (Golf Monthly)",
  url: "https://www.golfmonthly.com/tips/golf-tempo-drills-to-perfect-your-swing-rhythm",
};
const HACKETT: Source = {
  label: "Mark Hackett, GOLF Top 100 Teacher (golf.com)",
  url: "https://golf.com/instruction/how-to-nail-proper-stance-width-golf-swing/",
};
const HOWES: Source = {
  label: "Michael Howes, Golflehrer (GolfWRX)",
  url: "https://www.golfwrx.com/151932/the-bent-left-arm-and-drills-to-fix-it/",
};

const WALL_DRILL: Tip["drill"] = {
  name: "Kopf an der Wand",
  steps: [
    "Stell dich ohne Schläger vor eine Wand, so wie du vor dem Ball stehst.",
    "Lehne den Kopf leicht an die Wand.",
    "Mach langsam die Schwungbewegung. Der Kopf behält dabei Kontakt zur Wand und rutscht nicht.",
  ],
  source: BACKHOUSE_HEAD,
  note: "Dass du es langsam und ohne Schläger machst, ist meine Ergänzung.",
};

const STANCE_DRILL: Tip["drill"] = {
  name: "Fersen unter die Schultern",
  steps: [
    "Stell dich hin, die Innenseiten der Fersen genau unter den Schultern.",
    "Mach ein paar Probeschwünge. Du solltest dich gut drehen können und dabei sicher stehen.",
    "Schau vor jedem Ball kurz nach, ob die Füße wieder so stehen.",
  ],
  source: HACKETT,
  note: "Die Fersen-Regel stammt aus der Quelle, die Schritte 2 und 3 sind meine Ergänzung.",
};

export const TIPS: Record<TipId, Tip> = {
  posture: {
    title: "Bleib beim Treffen unten",
    why: {
      text: "Wenn sich der Körper vor dem Treffen aufrichtet, triffst du den Ball oft nur oben, oder er fliegt mal weit nach rechts und mal weit nach links. Deine Schläge werden dadurch schwer vorhersehbar.",
      source: CURDT,
    },
    better: {
      text: "Dein Po bleibt vom Ausholen bis nach dem Treffen gleich weit hinten. Der Oberkörper bleibt nach vorne geneigt.",
      source: CURDT,
    },
    drill: {
      name: "Stuhl-Übung",
      steps: [
        "Stell einen Stuhl so hinter dich, dass dein Po ihn beim Ansprechen gerade berührt.",
        "Mach Probeschwünge. Der Po bleibt von Anfang bis Ende am Stuhl.",
        "Fang mit halber Geschwindigkeit an und werde nur langsam schneller.",
      ],
      source: CURDT,
    },
  },
  hip_sway: {
    title: "Dreh dich, statt zur Seite zu rutschen",
    why: {
      text: "Wenn du seitlich wegrutschst, liegt der tiefste Punkt deines Schwungs hinter dem Ball. Du triffst dann leichter zuerst den Boden (das ist meine Folgerung daraus).",
      source: MAYO,
    },
    better: {
      text: "Die Schultern drehen sich vom Ziel weg, die Hüfte dreht weniger mit. Das Gewicht geht dabei auf die Mitte des hinteren Fußes.",
      source: MAYO,
    },
    drill: {
      name: "Drehen mit Schläger vor der Brust",
      steps: [
        "Halte einen Schläger quer vor der Brust und stell dich wie zum Schlag hin.",
        "Dreh die Schultern vom Ziel weg. Spür das Gewicht in der Mitte des hinteren Fußes, nicht an der Außenkante.",
        "Wiederhole das ohne Ball, bis sich das Drehen normal anfühlt.",
      ],
      source: MAYO,
      note: "Der Hinweis mit der Außenkante ist meine Ergänzung. In der Quelle zeigt zusätzlich ein schräg gestellter Stab die richtige Position.",
    },
  },
  reverse_pivot: {
    title: "Beim Ausholen das Gewicht nach hinten bringen",
    why: {
      text: "Bleibt das Gewicht beim Ausholen vorne, kippt es beim Schlag oft nach hinten. Dann liegt der tiefste Punkt hinter dem Ball, und viele gleichen das mit schwachen, seitlich wegdrehenden Schlägen aus.",
      source: BACKHOUSE_WEIGHT,
    },
    better: { text: "Erst geht das Gewicht auf den hinteren Fuß, dann beim Schlag nach vorne.", source: BACKHOUSE_WEIGHT },
    drill: {
      name: "Hinten starten",
      steps: [
        "Stell dich hin und leg das ganze Gewicht auf den hinteren Fuß.",
        "Hol aus.",
        "Verlagere das Gewicht nach vorne und schlag den Ball.",
      ],
      source: BACKHOUSE_WEIGHT,
    },
  },
  hanging_back: {
    title: "Bring das Gewicht nach vorne",
    why: {
      text: "Viele bleiben hinten, weil sie dem Ball in die Luft helfen wollen. Dann liegt der tiefste Punkt des Schwungs hinter dem Ball. Das führt oft zu schwachen Schlägen, die seitlich wegdrehen.",
      source: BACKHOUSE_WEIGHT,
    },
    better: {
      text: "Beim Treffen steht der größte Teil deines Gewichts auf dem vorderen Fuß. Bei Tour-Spielern sind es etwa 80 bis 90 Prozent.",
      source: BACKHOUSE_WEIGHT,
    },
    drill: {
      name: "Durchlaufen wie Gary Player",
      steps: [
        "Hol ganz normal aus.",
        "Heb beim Schlagen den hinteren Fuß an.",
        "Geh mit ihm nach vorne durch, als würdest du loslaufen.",
      ],
      source: BACKHOUSE_WEIGHT,
    },
  },
  head_side: {
    title: "Halt den Kopf beim Ausholen ruhiger",
    why: {
      text: "Wandert der Kopf zur Seite, wandert auch der tiefste Punkt deines Schwungs. Du triffst den Boden dann jedes Mal woanders.",
      source: COE,
    },
    better: { text: "Der Körper dreht sich, der Kopf bleibt dabei ungefähr an seinem Platz.", source: COE },
    drill: WALL_DRILL,
  },
  head_height: {
    title: "Halt den Kopf auf einer Höhe",
    why: {
      text: "Geht der Kopf hoch oder runter, musst du das im selben Schwung wieder ausgleichen. Das klappt mal und mal nicht, und deine Treffer werden ungleichmäßig.",
      source: BACKHOUSE_HEAD,
    },
    better: {
      text: "Der Kopf bleibt ungefähr auf einer Höhe. Drück ihn aber nicht mit Gewalt nach unten, das macht neue Fehler.",
      source: BACKHOUSE_HEAD,
    },
    drill: WALL_DRILL,
  },
  tempo: {
    title: "Hol ruhiger aus",
    why: {
      text: "Wer hastig ausholt, hat weniger Zeit, sich sauber zu drehen, und der Schwung wird schnell ungleichmäßig.",
      source: null,
    },
    better: {
      text: "Es gibt kein festes richtiges Tempo. Such eins, das sich natürlich anfühlt und das du wiederholen kannst.",
      source: EMERSON,
    },
    drill: {
      name: "Drei Bälle, drei Tempos",
      steps: [
        "Leg drei Bälle auf Tees in eine Reihe, mit etwa 30 cm Abstand.",
        "Schlag den ersten so langsam, wie du kannst, aber mit ganzem Schwung.",
        "Schlag den zweiten so schnell, wie du kannst.",
        "Schlag den dritten mit einem Tempo dazwischen, das sich natürlich anfühlt.",
      ],
      source: EMERSON,
      note: "In der Quelle ist die Übung mit dem Driver gezeigt.",
    },
  },
  stance_narrow: {
    title: "Stell dich etwas breiter hin",
    why: {
      text: "Stehen die Füße zu eng, bewegen sich die Beine zu viel. Das stört Gleichgewicht und Timing.",
      source: HACKETT,
    },
    better: { text: "Als Startpunkt stehen die Innenseiten der Fersen unter den Schultern.", source: HACKETT },
    drill: STANCE_DRILL,
  },
  stance_wide: {
    title: "Stell dich etwas enger hin",
    why: {
      text: "Stehen die Füße zu breit, kommst du beim Schlag schwer mit Hüfte und Gewicht nach vorne. Der tiefste Punkt kann dann zu weit hinter dem Ball liegen.",
      source: HACKETT,
    },
    better: { text: "Als Startpunkt stehen die Innenseiten der Fersen unter den Schultern.", source: HACKETT },
    drill: STANCE_DRILL,
  },
  lead_arm: {
    title: "Hol nur so weit aus, wie der vordere Arm lang bleibt",
    why: {
      text: "Holst du weiter aus, als deine Schultern drehen können, knickt der vordere Arm ein oder du verlierst deine Haltung.",
      source: HOWES,
    },
    better: { text: "Der Rückschwung endet dort, wo sich die Schultern mit langem Arm nicht weiter drehen.", source: HOWES },
    drill: {
      name: "Daumen halten",
      steps: [
        "Stell dich ohne Schläger hin. Der vordere Arm hängt locker und lang.",
        "Mach mit der vorderen Hand eine Faust mit ausgestrecktem Daumen. Greif den Daumen mit der anderen Hand wie einen Schläger.",
        "Hol aus, bis die Schultern nicht weiter drehen. Merk dir diesen Punkt, weiter musst du nicht ausholen.",
      ],
      source: HOWES,
    },
  },
};
