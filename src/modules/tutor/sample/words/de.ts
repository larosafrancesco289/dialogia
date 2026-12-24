import type { Translation } from '@/lib/i18n/catalogue';
import type en from '@/modules/tutor/sample/words/en';

const de: Translation<typeof en> = {
  'open.about':
    'Das ist eine Probelektion. Mein Teil wurde vorab geschrieben, deshalb antwortest du, indem du eine Antwort auswählst. Der Plan, das Quiz und die Liste mit dem, was du gezeigt hast, funktionieren wie in einer echten Lektion.',
  'open.question':
    'Hier ist die Frage: **Warum ist es im Sommer wärmer als im Winter?** Wähle, was du wirklich denkst. Eine falsche Idee ist ein guter Anfang.',
  'reply.distance': 'Im Sommer ist die Erde näher an der Sonne.',
  'reply.tilt': 'Weil die Erde geneigt ist.',
  'reply.unsure': 'Ich bin mir nicht sicher.',

  'plan.distance':
    'Viele würden dasselbe sagen, und es klingt sinnvoll: Nah am Feuer ist es wärmer. Prüfen wir das. Hier ist ein kurzer Plan, der mit dieser Idee beginnt.',
  'plan.tilt':
    'Die Neigung ist die richtige Stelle. Schwieriger ist, was die Neigung bewirkt, deshalb beginnt der Plan dort.',
  'plan.unsure':
    'Das macht nichts. Die meisten von uns haben einmal eine Antwort gehört und mussten sie nie prüfen. Hier ist ein kurzer Plan.',
  'plan.change': 'In einer echten Lektion kannst du den Plan ändern, bevor du ihn annimmst.',
  'plan.goal': 'Erklären können, warum es Jahreszeiten gibt',
  'plan.warm': 'Was den Sommer warm macht',
  'plan.warm.distance': 'Prüfen, ob der Abstand zur Sonne die Jahreszeiten erklären kann',
  'plan.warm.height': 'Erklären, wie die Höhe der Sonne verändert, wie stark sie den Boden wärmt',
  'plan.warm.mixup': 'Du dachtest, im Sommer sei die Erde näher an der Sonne.',
  'plan.days': 'Lange und kurze Tage',
  'plan.days.why': 'Erklären, warum Sommertage länger sind als Wintertage',
  'plan.world': 'Jahreszeiten auf der ganzen Welt',
  'plan.world.equator': 'Erklären, warum es am Äquator kaum Jahreszeiten gibt',

  'test.distance': 'Prüfen wir deine Idee.',
  'test.unsure':
    'Beginnen wir mit der Idee, auf die fast alle kommen: dass die Erde im Sommer näher an der Sonne ist.',
  'test.australia':
    'Wenn in Italien Sommer ist, ist in Australien Winter. Beide liegen auf derselben Erde, also sind beide ungefähr gleich weit von der Sonne entfernt. Was sagt dir das?',
  'reply.cannot': 'Dann kann es nicht der Abstand sein. Sonst wäre in beiden gleichzeitig Sommer.',
  'reply.leans': 'Vielleicht neigt sich die Hälfte mit Sommer näher zur Sonne.',
  'reply.lost': 'Ich sehe das Problem noch nicht.',

  'test.tilt':
    'Im Juni neigt sich die Nordhälfte der Erde zur Sonne, im Dezember von ihr weg. Wieso wird es dort wärmer, wenn sie sich zur Sonne neigt?',
  'reply.closer': 'Diese Hälfte kommt der Sonne etwas näher.',
  'reply.higher': 'Die Sonne steigt höher, also trifft ihr Licht direkter auf.',
  'reply.only': 'Ich weiß nur noch, dass es die Neigung ist.',

  'seen.says':
    'Richtig. Der Abstand würde die ganze Erde gleichzeitig wärmen, also kann er nicht den Sommer machen. Tatsächlich ist die Erde Anfang Januar der Sonne am nächsten, mitten im italienischen Winter.',
  'closer.says':
    'Das ist eine kluge Idee, und eine verbreitete. Aber durch die Neigung kommt diese Hälfte nur ein paar tausend Kilometer näher, und die Sonne ist etwa 150 Millionen Kilometer entfernt. Der Unterschied ist viel zu klein, um ihn zu spüren. Tatsächlich ist die Erde Anfang Januar der Sonne am nächsten, mitten im italienischen Winter.',
  'closer.idea':
    'Du dachtest, die Hälfte mit Sommer sei wärmer, weil sie sich näher zur Sonne neigt.',
  'lost.says':
    'Gehen wir es langsam an. Wenn Nähe den Sommer machen würde, käme die ganze Erde gleichzeitig näher, und überall wäre zugleich Sommer. Aber in Australien ist Winter, während in Italien Sommer ist. Also muss sich noch etwas anderes zwischen den beiden Hälften unterscheiden.',
  'higher.says':
    'Ja, und genau das übersehen die meisten. Der Abstand spielt kaum eine Rolle: Die Erde ist Anfang Januar der Sonne am nächsten, mitten im italienischen Winter.',
  'only.says':
    'Das ist ein guter Anfang. Die Neigung ist wichtig, weil sie verändert, wie hoch die Sonne am Himmel steigt.',

  'lamp.question':
    'Probier jetzt Folgendes. Leuchte mit einer kleinen Lampe senkrecht auf einen Tisch und kippe sie dann, sodass das Licht schräg auftrifft. Es ist dieselbe Lampe. Was passiert mit dem Lichtfleck?',
  'reply.spreads': 'Er wird größer, also bekommt jede Stelle weniger Licht.',
  'reply.same': 'Er wandert nur. Das Licht ist genauso stark.',
  'spreads.says':
    'Genau. Die hohe Sommersonne ist die Lampe, die senkrecht leuchtet. Die tiefe Wintersonne ist die schräge Lampe: dasselbe Licht, auf mehr Boden verteilt.',
  'same.says':
    'Sieh dir die Form des Flecks an. Senkrecht ist er ein kleiner Kreis. Schräg wird er zu einem langen Oval. Dasselbe Licht bedeckt jetzt mehr Tisch, also bekommt jede Stelle weniger. Genau das macht die tiefe Wintersonne mit dem Boden.',

  'quiz.intro':
    'Außerdem sind die Tage im Sommer länger, also hat der Boden mehr Zeit, warm zu werden. Jetzt zwei Fragen, ohne meine Hilfe.',
  'quiz.tilt':
    'Stell dir vor, die Erde wäre überhaupt nicht geneigt. Was würde mit den Jahreszeiten passieren?',
  'quiz.tilt.stronger': 'Sie wären stärker ausgeprägt',
  'quiz.tilt.none': 'Es gäbe fast keine mehr',
  'quiz.tilt.same': 'Nichts würde sich ändern',
  'quiz.tilt.why':
    'Die Sonne würde an jedem Tag des Jahres gleich hoch steigen, also bliebe es an jedem Ort das ganze Jahr über ungefähr gleich.',
  'quiz.january':
    'Die Erde ist Anfang Januar der Sonne am nächsten. Warum ist es dann in Italien trotzdem kalt?',
  'quiz.january.low': 'Die Sonne steht tief und die Tage sind kurz',
  'quiz.january.late': 'Die Wärme braucht sechs Monate, bis sie ankommt',
  'quiz.january.away': 'Italien ist den ganzen Tag von der Sonne abgewandt',
  'quiz.january.why':
    'Etwas näher zu sein macht wenig aus. Eine tiefe Sonne und kurze Tage zählen viel mehr.',

  'estimate.both': 'Beide richtig, und das ohne meine Hilfe.',
  'estimate.one': 'Eine richtig, und eine zum Nachlesen. Die Karte sagt, warum.',
  'estimate.none': 'Die waren schwer. Die Karte sagt bei jeder, warum.',
  'estimate.now':
    'Damit hast du bei diesem Thema **{shown} von {total}** gezeigt. Die Liste mit deinen Antworten siehst du im Bereich {hub}.',
  'estimate.ask':
    'Ich bewerte die Antworten und kann mich irren: Du weißt über dein eigenes Verständnis Dinge, die ich nicht sehe. Kommt dir das richtig vor?',
  'reply.agree': 'Das kommt ungefähr hin.',
  'reply.notSure': 'Bei einem davon bin ich noch unsicher.',
  'reply.knowMore': 'Ich kann mehr, als da steht.',
  'reply.how': 'Wie wird gezählt?',
  'how.says':
    'Zwei richtige Antworten ohne Hilfe, zu verschiedenen Zeitpunkten, haken einen Punkt ab. Eine falsche Antwort tut das nicht, und auch keine, bei der ich geholfen habe. Im Bereich {hub} kannst du einen Punkt öffnen, die Antworten dahinter lesen und sagen, wenn etwas nicht stimmt.',
  'how.ask': 'Also, kommt dir das richtig vor?',

  'agree.on': 'Gut, dann sind wir uns einig. Als Nächstes kämen lange und kurze Tage.',
  'agree.practice':
    'Gut, dann sind wir uns einig. Als Nächstes würden wir noch etwas üben, bevor es weitergeht.',
  'lowered.says':
    'Notiert: Dieser Punkt ist wieder offen, jetzt sind es {shown} von {total}. Wie sicher du dich fühlst, zählt auch, deshalb würden wir noch üben, bevor es weitergeht.',
  'raised.says':
    'Notiert: Da würde ich dir glauben und nicht noch einmal fragen. Es bleibt bei {shown} von {total}, denn gezählt wird nur, was du gezeigt hast.',
  'end.says':
    'Hier endet die Probelektion. In einer echten Lektion schreibst du deine eigenen Antworten, wählst jedes Thema, das du willst, und kannst deine Notizen hinzufügen.',

  'aside.estimate': 'Notiert: Jetzt sind es {shown} von {total}.',
  'aside.other': 'Notiert.',
  'aside.carryOn': 'Machen wir da weiter, wo wir waren.',
};

export default de;
