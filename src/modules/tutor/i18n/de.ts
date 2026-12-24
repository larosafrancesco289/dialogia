// Deutsch. Typed from the English source (en.ts); GLOSSARY.md keeps the words
// used throughout. Informal address, plain words, the app's warm voice.

import type en from './en';
import type { Translation } from '@/lib/i18n/catalogue';

const messages: Translation<typeof en> = {
  // How a topic stands
  'status.done': 'Erledigt',
  'status.skipped': 'Vorerst beiseitegelegt',
  'status.inProgress': 'In Arbeit',
  'status.startsAfter': 'Beginnt nach {topics}',
  'status.quoted': '„{name}“',
  'status.upNext': 'Als Nächstes',
  'status.notStarted': 'Noch nicht begonnen',
  'status.due': 'Zum Auffrischen',
  'idea.youThought': 'Du dachtest: {belief}',

  // The Learning Hub
  'hub.topicsDone': {
    one: '{done} von {count} Thema erledigt',
    other: '{done} von {count} Themen erledigt',
  },
  'hub.hours': { one: 'etwa {count} Stunde insgesamt', other: 'etwa {count} Stunden insgesamt' },
  'hub.hint':
    'Ein Punkt ist abgehakt, wenn du ihn zweimal ohne Hilfe richtig hattest, in verschiedenen Antworten. Öffne ihn, um deine Antworten zu lesen.',
  'hub.hintCorrect':
    'Ein Punkt ist abgehakt, wenn du ihn zweimal ohne Hilfe richtig hattest, in verschiedenen Antworten. Öffne ihn, um deine Antworten zu lesen oder zu sagen, wo die Liste falsch liegt.',
  'hub.count': '{shown} von {count}',
  'hub.shown': '{shown} von {count} gezeigt',
  'hub.goal': 'Was du lernen willst',
  'hub.goalNext': 'Du bist gleich dran damit.',
  'hub.goalIn': {
    one: 'Du versuchst es in höchstens {count} weiteren Antwort.',
    other: 'Du versuchst es in höchstens {count} weiteren Antworten.',
  },
  'hub.mixups': {
    one: 'Hier ist noch {count} häufiger Irrtum zu prüfen. Du siehst ihn nur, wenn er in einer Antwort auftaucht.',
    other:
      'Hier sind noch {count} häufige Irrtümer zu prüfen. Du siehst einen nur, wenn er in einer Antwort auftaucht.',
  },
  'hub.before': 'Aus der Zeit vor dieser Liste',
  'hub.notSure': 'Hier bin ich unsicher',
  'hub.toClear': { one: '{count} Punkt zu klären', other: '{count} Punkte zu klären' },
  'hub.objectives': 'Danach kannst du',
  'hub.toClearLabel': 'Zu klären',
  'hub.gotIt': 'Jetzt hab ich’s',
  'hub.startsOnce': 'Beginnt, sobald du {topics} abgeschlossen hast.',
  'hub.title': 'Lernpfad',
  'hub.open': 'Lernpfad öffnen',
  'hub.close': 'Lernpfad schließen',
  'hub.labelWith': 'Lernpfad: {detail}',
  'hub.topicsOf': { one: '{done} von {count} Thema', other: '{done} von {count} Themen' },
  'hub.editing': 'Plan bearbeiten',
  'hub.proposed': 'Vorgeschlagener Plan',
  'hub.done': 'Fertig',
  'hub.editPlan': 'Plan bearbeiten',

  // A line of a topic's checklist: where it stands, and how each answer on it went
  'line.unasked': 'Noch nicht gefragt',
  'line.now': 'Danach wird gerade gefragt',
  'line.notYet': 'Noch nicht',
  'line.partly': 'Bisher teilweise richtig',
  'line.helped': 'Richtig, mit Hilfe',
  'line.once': 'Einmal ohne Hilfe richtig',
  'line.shown': 'Zweimal ohne Hilfe richtig',
  'line.said': 'Du hast gesagt, das kannst du',
  'line.cleared': 'Geklärt: seitdem zweimal richtig',
  'line.saidCleared': 'Du hast es als geklärt markiert',
  'line.onceSince': 'Seitdem einmal richtig',
  'line.left': {
    one: 'Erst mal zurückgestellt, nach {count} Versuch',
    other: 'Erst mal zurückgestellt, nach {count} Versuchen',
  },
  'answer.right': 'Richtig',
  'answer.helped': 'Richtig, mit Hilfe',
  'answer.partly': 'Teilweise richtig',
  'answer.unsure': 'Noch nicht gewusst',

  // Coming back to topics studied a while ago
  'review.title': 'Zeit zum Auffrischen',
  'review.hint': 'Ein paar kurze Fragen jetzt helfen dir, das Gelernte zu behalten.',
  'review.studiedToday': 'Heute gelernt',
  'review.studied': { one: 'Vor {count} Tag gelernt', other: 'Vor {count} Tagen gelernt' },
  'review.now': 'Jetzt auffrischen',

  // What is known of a topic from outside its checklist
  'carried.elsewhere': '{topic} in einer anderen Lerneinheit',
  'carried.inChat': '{topic} in {title}',
  'carried.plain': 'Das hast du schon gelernt: {from} ({date}). Hier zeigst du es noch einmal.',
  'note.fromBefore': 'Aus dem, was du vor dem Plan gesagt hast',
  'note.markedKnown': 'Als bereits bekannt markiert.',
  'note.you': 'Du ',
  'note.quizRight': 'Du hast eine Quizfrage richtig beantwortet: „{question}“',
  'note.quizWrong': 'Du hast eine Quizfrage verfehlt: „{question}“',
  'note.checkRight': 'Du hast eine Frage des Kurzchecks richtig beantwortet: „{question}“',
  'note.checkWrong': 'Du hast eine Frage des Kurzchecks verfehlt: „{question}“',
  'common.close': 'Schließen',
  'common.cancel': 'Abbrechen',
  'common.next': 'Weiter',

  // Learn: starting and leaving a learning session
  'learn.label': 'Lernen',
  'learn.chat': 'Chat',
  'learn.mode': 'Modus',
  'learn.forcedHint': 'Jeder Chat ist eine Lerneinheit (Einstellungen › Tutor)',
  'learn.leaveHint':
    'Diese Lerneinheit verlassen. Sie bleibt in deinem Verlauf, und ein neuer Chat öffnet sich.',
  'learn.startHint':
    'Eine Lerneinheit beginnen. Sie öffnet sich als neuer Chat; dieser bleibt in deinem Verlauf.',
  'learn.forced': 'Jeder Chat ist eine Lerneinheit',
  'learn.tapToLeave': 'In einer Lerneinheit; tippen zum Verlassen',
  'learn.start': 'Lerneinheit beginnen',

  // Editing the plan in the Hub
  'revise.hint': 'Um Themen hinzuzufügen, zu entfernen oder umzustellen, frag den Tutor.',
  'revise.ask': 'Den Tutor um Änderungen bitten',
  'revise.confirm': 'Überspringen und weitermachen?',
  'revise.skip': 'Überspringen',
  'revise.next': 'Als Nächstes',
  'revise.known': 'Kann ich schon',
  'revise.reopen': 'Wieder aufnehmen',
  'plan.applying': 'Wird übernommen …',
  'plan.approve': 'Plan annehmen',
  'plan.suggest': 'Änderungen vorschlagen',

  // A plan proposal
  'plan.approved': 'Angenommen',
  'plan.begun': 'Begonnen, während du weitergemacht hast',
  'plan.changesRequested': 'Änderungen gewünscht',
  'plan.revisedBelow': 'Unten überarbeitet',
  'plan.hours': { one: 'Etwa {count} Stunde', other: 'Etwa {count} Stunden' },
  'plan.things': {
    one: '{count} Punkt zu zeigen, in mindestens {answers} Antworten',
    other: '{count} Punkte zu zeigen, in mindestens {answers} Antworten',
  },
  'plan.recording': 'Wird notiert …',
  'plan.viewFull': 'Ganzen Plan ansehen',

  // The end of a topic
  'chapter.label': 'Ende des Themas: {name}',
  'chapter.kicker': 'Thema {at} von {count} abgeschlossen',
  'chapter.ready': 'Bereit weiterzumachen?',
  'chapter.last': 'Das war das letzte Thema im Plan.',
  'chapter.goOn': 'Weiter: {topic}',
  'chapter.morePractice': 'Erst noch mehr üben',
  'chapter.back': 'Zurück zum Üben',
  'chapter.finished': 'Abgeschlossen',
  'chapter.left': 'Noch zu zeigen: {lines}.',
  'chapter.next': 'Danach: {topic}',

  // Cards in a tutor's reply
  'cards.plan': 'Lernplan',
  'cards.revisedPlan': 'Überarbeiteter Plan',
  'cards.beforeStart': 'Bevor wir anfangen',
  'cards.exercises': 'Übungen',
  'cards.refresher': 'Auffrischung',

  // Quizzes and the quick check
  'quiz.question': 'Frage {at} von {count}',
  'quiz.questionNumber': 'Frage {number}',
  'quiz.correct': 'Richtig',
  'quiz.notQuite': 'Nicht ganz',
  'quiz.check': 'Prüfen',
  'quiz.rightAnswer': 'Richtige Antwort',
  'quiz.yourAnswer': 'Deine Antwort',
  'diagnostic.title': 'Ein Kurzcheck zu {topic}',
  'diagnostic.why': 'Damit der Tutor weiß, wo er anfangen soll.',
  'diagnostic.score': { one: '{right} von {count} richtig', other: '{right} von {count} richtig' },

  // The opening questions
  'intake.title': 'Erzähl mir von deinen Zielen',
  'intake.thanks': 'Danke. Der Plan richtet sich danach.',
  'intake.skippedHint': 'Übersprungen. Der Tutor hat ohne diese Antworten weitergemacht.',
  'intake.chooseAny': 'Wähle alle, die auf dich zutreffen.',
  'intake.sending': 'Wird gesendet …',
  'intake.send': 'Antworten senden',

  // Margin notes beside a reply
  'margin.label': 'Was der Tutor notiert hat',

  // Asking the tutor to change the plan
  'feedback.title': 'Sag dem Tutor, was er ändern soll',
  'feedback.about': 'Zu {topic}',
  'feedback.placeholderTopic':
    'Etwas vertiefen, bevor es weitergeht, die Themen umstellen oder Grundlagen ergänzen, falls {topic} dir zu fortgeschritten vorkommt.',
  'feedback.placeholder':
    'Mehr Übung bei den Grundlagen, überspringen, was du schon kannst, oder ein anderer Schwerpunkt.',
  'feedback.hint':
    'Deine Notiz erscheint im Chat, und der Tutor antwortet mit einem überarbeiteten Plan.',
  'feedback.shortcut': '{key} Enter zum Senden',
  'feedback.send': 'An den Tutor senden',

  // Settings › Tutor
  'settings.title': 'Tutor',
  'settings.newest': 'Immer die neueste Version',
  'settings.offer': 'Lernen anbieten',
  'settings.offerHint':
    'Lernen steht neben Chat: Ein Tutor plant mit dir einen kurzen Kurs, unterrichtet ihn und prüft mit kurzen Fragen, was du kannst.',
  'settings.always': 'Immer lernen',
  'settings.alwaysHint': 'Jeder Chat ist eine Lerneinheit. Chat wird nicht angeboten.',
  'settings.follow': 'Dem Tutor folgen',
  'settings.followHint': 'Zur neuesten Nachricht scrollen, während der Tutor antwortet.',
  'settings.model': 'Tutor-Modell',
  'settings.searchModel': 'Nach einem anderen Modell suchen',
  'settings.searchModelLabel': 'Nach einem Tutor-Modell suchen',
  'settings.modelHint': 'Jede Lerneinheit nutzt dieses Modell.',
  'settings.lessonCost': 'Eine Lektion kostet mit {model} etwa {cost}',
  'settings.useModelAt': '{model} verwenden, etwa {cost} pro Lektion',
  'settings.useModel': '{model} verwenden',
  'settings.howItWorks':
    'Jede Lerneinheit entwirft aus deiner ersten Nachricht einen Plan und verfolgt unterwegs, was du kannst. Der Tutor geht zum nächsten Thema, wenn du so weit bist.',

  // The update that moved lessons to a dearer model
  'moved.notice':
    'Lektionen laufen jetzt mit {model} und kosten je etwa {cost}. Mit {before} waren es etwa {costBefore}.',
  'moved.back': 'Zurück zu {before}',
  'moved.keep': '{model} behalten',

  // The tutor's greeting at the top of a learning session
  'welcome.first':
    'Sag mir, was du lernen willst und warum. Ich skizziere einen Plan für uns, du kannst ihn umgestalten, und beim Arbeiten behalten wir im Blick, was du schon kannst. Wenn du Notizen oder Texte hast, füge sie hinzu, dann arbeite ich auch damit.',
  'welcome.goal': '„{goal}“',
  'welcome.back': 'Schön, dass du wieder da bist',
  'welcome.finished': 'Wir haben den Plan für {goal} abgeschlossen',
  'welcome.goBack': 'Wir können jeden Teil wiederholen oder ein neues Ziel setzen',
  'welcome.notesWelcome': 'Neue Notizen oder Texte sind auch willkommen',
  'welcome.workingToward': 'Wir arbeiten auf {goal} hin',
  'welcome.nextWithDescription': 'Als Nächstes geht es um {topic}: {description}',
  'welcome.next': 'Als Nächstes geht es um {topic}',
  'welcome.ask': 'Stell eine Frage oder bitte um eine Übung, wann immer du bereit bist',
  'welcome.addNotes': 'Du kannst jederzeit Notizen oder Texte hinzufügen',

  // The sample lesson: the way in, what stands in the composer's place, and its end
  'sample.name': 'Probelektion',
  'sample.title': 'Probelektion: warum es Jahreszeiten gibt',
  'sample.invite': 'Sieh dir an, wie der Tutor lehrt',
  'sample.inviteBody':
    'Eine Probelektion von drei Minuten über die Jahreszeiten. Ohne Schlüssel, ohne Konto.',
  'sample.try': 'Lektion ausprobieren',
  'sample.resume': 'Weitermachen',
  'sample.choose': 'Wähle eine Antwort',
  'sample.approve': 'Nimm oben den Plan an, um weiterzumachen.',
  'sample.quiz': 'Beantworte oben beide Fragen, um weiterzumachen.',
  'sample.goOn': 'Weiter',
  'sample.overTitle': 'Lerne jetzt etwas Eigenes',
  'sample.overConnect': 'Verbinde ein Modell, dann kann dir der Tutor jedes Thema so beibringen.',
  'sample.overReady': 'Der Tutor kann dir jedes Thema so beibringen.',
  'sample.connect': 'Modell verbinden',
  'sample.start': 'Lektion beginnen',
  'sample.again': 'Noch einmal',

  // The learner's actions, as lines in the transcript
  'ledger.score': { one: '{right} von {count} richtig', other: '{right} von {count} richtig' },
  'ledger.intake': 'Die Einstiegsfragen beantwortet',
  'ledger.quiz': 'Das Quiz beantwortet: {score}',
  'ledger.diagnostic': 'Den Kurzcheck abgeschlossen: {score}',
  'ledger.approved': 'Den Plan angenommen',
  'ledger.declined': 'Änderungen am Plan gewünscht: {feedback}',
  'ledger.goingOn': 'Weiter mit: {topic}',
  'ledger.morePractice': 'Mehr Übung gewünscht: {topic}',
  'ledger.started': 'Als Nächstes gewählt: {topic}',
  'ledger.reopened': 'Ein Thema wieder aufgenommen: {topic}',
  'ledger.markedKnown': 'Als bekannt markiert: {topic}',
  'ledger.notSure': 'Hier bin ich noch unsicher: {line}',
  'ledger.knownLine': 'Das kann ich schon: {line}',
  'ledger.clearedUp': 'Als geklärt markiert: {idea}',
  'ledger.review': 'Um Auffrischung gebeten: {topics}',
  'notice.saveFailed':
    'Der Lernfortschritt konnte nicht gespeichert werden. Er bleibt in diesem Tab und wird mit der nächsten Änderung erneut gespeichert.',
};

export default messages;
