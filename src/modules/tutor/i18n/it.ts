// Italiano. Typed from the English source (en.ts); GLOSSARY.md keeps the words
// used throughout. Informal address, plain words, the app's warm voice.

import type en from './en';
import type { Translation } from '@/lib/i18n/catalogue';

const messages: Translation<typeof en> = {
  // How a topic stands
  'status.done': 'Fatto',
  'status.skipped': 'Lasciato per ora',
  'status.inProgress': 'In corso',
  'status.startsAfter': 'Inizia dopo {topics}',
  'status.quoted': '“{name}”',
  'status.upNext': 'Il prossimo',
  'status.notStarted': 'Non iniziato',
  'status.due': 'Da ripassare',
  'idea.youThought': 'Pensavi che {belief}',

  // The Learning Hub
  'hub.topicsDone': {
    one: '{done} di {count} argomento fatto',
    other: '{done} di {count} argomenti fatti',
  },
  'hub.hours': { one: 'circa {count} ora in tutto', other: 'circa {count} ore in tutto' },
  'hub.hint':
    'Un punto è spuntato quando l’hai fatto giusto due volte senza aiuto, in risposte diverse. Aprilo per rileggere le tue risposte.',
  'hub.hintCorrect':
    'Un punto è spuntato quando l’hai fatto giusto due volte senza aiuto, in risposte diverse. Aprilo per rileggere le tue risposte, o per dire dove l’elenco sbaglia.',
  'hub.count': '{shown} di {count}',
  'hub.shown': '{shown} di {count} dimostrati',
  'hub.goal': 'Quello che vuoi imparare',
  'hub.goalNext': 'Stai per provarci.',
  'hub.goalIn': {
    one: 'Ci proverai entro {count} altra risposta.',
    other: 'Ci proverai entro altre {count} risposte.',
  },
  'hub.mixups': {
    one: '{count} errore comune ancora da controllare qui. Lo vedrai solo se compare in una risposta.',
    other:
      '{count} errori comuni ancora da controllare qui. Ne vedrai uno solo se compare in una risposta.',
  },
  'hub.before': 'Da prima di questo elenco',
  'hub.notSure': 'Qui ho dei dubbi',
  'hub.toClear': { one: '{count} cosa da chiarire', other: '{count} cose da chiarire' },
  'hub.objectives': 'Saprai',
  'hub.toClearLabel': 'Da chiarire',
  'hub.gotIt': 'Ora l’ho capito',
  'hub.startsOnce': 'Inizia quando avrai finito {topics}.',
  'hub.title': 'Percorso',
  'hub.open': 'Apri il percorso',
  'hub.close': 'Chiudi il percorso',
  'hub.labelWith': 'Percorso: {detail}',
  'hub.topicsOf': { one: '{done} di {count} argomento', other: '{done} di {count} argomenti' },
  'hub.editing': 'Modifica del piano',
  'hub.proposed': 'Piano proposto',
  'hub.done': 'Fatto',
  'hub.editPlan': 'Modifica il piano',

  // A line of a topic's checklist: where it stands, and how each answer on it went
  'line.unasked': 'Non ancora chiesto',
  'line.now': 'Te lo sto chiedendo ora',
  'line.notYet': 'Non ancora',
  'line.partly': 'Giusto in parte, finora',
  'line.helped': 'Giusto, con un aiuto',
  'line.once': 'Giusto una volta senza aiuto',
  'line.shown': 'Giusto due volte senza aiuto',
  'line.said': 'Hai detto di saperlo',
  'line.cleared': 'Chiarito: giusto due volte da allora',
  'line.saidCleared': 'L’hai segnato come chiarito',
  'line.onceSince': 'Giusto una volta da allora',
  'line.left': {
    one: 'Lasciato per ora, dopo {count} tentativo',
    other: 'Lasciato per ora, dopo {count} tentativi',
  },
  'answer.right': 'Giusto',
  'answer.helped': 'Giusto, con un aiuto',
  'answer.partly': 'Giusto in parte',
  'answer.unsure': 'Non lo sapevi',

  // Coming back to topics studied a while ago
  'review.title': 'È ora di ripassare',
  'review.hint': 'Qualche domanda veloce adesso ti aiuta a ricordare quello che hai imparato.',
  'review.studiedToday': 'Studiato oggi',
  'review.studied': { one: 'Studiato {count} giorno fa', other: 'Studiato {count} giorni fa' },
  'review.now': 'Ripassa ora',

  // What is known of a topic from outside its checklist
  'carried.elsewhere': '{topic} in un’altra sessione di studio',
  'carried.inChat': '{topic} in {title}',
  'carried.plain': 'L’hai già studiato: {from} ({date}). Qui lo dimostrerai di nuovo.',
  'note.fromBefore': 'Da quello che hai detto prima del piano',
  'note.markedKnown': 'Segnato come già noto.',
  'note.you': 'Tu ',
  'note.quizRight': 'Hai risposto giusto a una domanda del quiz: “{question}”',
  'note.quizWrong': 'Hai sbagliato una domanda del quiz: “{question}”',
  'note.checkRight': 'Hai risposto giusto a una domanda della verifica: “{question}”',
  'note.checkWrong': 'Hai sbagliato una domanda della verifica: “{question}”',
  'common.close': 'Chiudi',
  'common.cancel': 'Annulla',
  'common.next': 'Avanti',

  // Learn: starting and leaving a learning session
  'learn.label': 'Impara',
  'learn.chat': 'Chat',
  'learn.mode': 'Modalità',
  'learn.forcedHint': 'Ogni chat è una sessione di studio (Impostazioni › Tutor)',
  'learn.leaveHint':
    'Esci da questa sessione di studio. Resta nella cronologia e si apre una nuova chat.',
  'learn.startHint':
    'Inizia una sessione di studio. Si apre in una nuova chat; questa resta nella cronologia.',
  'learn.forced': 'Ogni chat è una sessione di studio',
  'learn.tapToLeave': 'In una sessione di studio; tocca per uscire',
  'learn.start': 'Inizia una sessione di studio',

  // Editing the plan in the Hub
  'revise.hint': 'Per aggiungere, togliere o riordinare argomenti, chiedi al tutor.',
  'revise.ask': 'Chiedi modifiche al tutor',
  'revise.confirm': 'Lo salti e vai avanti?',
  'revise.skip': 'Saltalo',
  'revise.next': 'Fai questo dopo',
  'revise.known': 'Lo so già',
  'revise.reopen': 'Riprendilo',
  'plan.applying': 'Applico…',
  'plan.approve': 'Approva il piano',
  'plan.suggest': 'Suggerisci modifiche',

  // A plan proposal
  'plan.approved': 'Approvato',
  'plan.begun': 'Iniziato mentre andavi avanti',
  'plan.changesRequested': 'Modifiche richieste',
  'plan.revisedBelow': 'Rivisto qui sotto',
  'plan.hours': { one: 'Circa {count} ora', other: 'Circa {count} ore' },
  'plan.things': {
    one: '{count} cosa da dimostrare, in almeno {answers} risposte',
    other: '{count} cose da dimostrare, in almeno {answers} risposte',
  },
  'plan.recording': 'Registro…',
  'plan.viewFull': 'Vedi il piano completo',

  // The end of a topic
  'chapter.label': 'Fine dell’argomento: {name}',
  'chapter.kicker': 'Argomento {at} di {count} finito',
  'chapter.ready': 'Vuoi andare avanti?',
  'chapter.last': 'Era l’ultimo argomento del piano.',
  'chapter.goOn': 'Avanti: {topic}',
  'chapter.morePractice': 'Prima ancora un po’ di esercizio',
  'chapter.back': 'Di nuovo in esercizio',
  'chapter.finished': 'Finito',
  'chapter.left': 'Ancora da dimostrare: {lines}.',
  'chapter.next': 'Dopo: {topic}',

  // Cards in a tutor's reply
  'cards.plan': 'Piano di studio',
  'cards.revisedPlan': 'Piano rivisto',
  'cards.beforeStart': 'Prima di iniziare',
  'cards.exercises': 'Esercizi',
  'cards.refresher': 'Ripasso',

  // Quizzes and the quick check
  'quiz.question': 'Domanda {at} di {count}',
  'quiz.questionNumber': 'Domanda {number}',
  'quiz.correct': 'Giusto',
  'quiz.notQuite': 'Non proprio',
  'quiz.check': 'Verifica',
  'quiz.rightAnswer': 'Risposta giusta',
  'quiz.yourAnswer': 'La tua risposta',
  'diagnostic.title': 'Una verifica veloce su {topic}',
  'diagnostic.why': 'Così il tutor sa da dove partire.',
  'diagnostic.score': { one: '{right} su {count} giusta', other: '{right} su {count} giuste' },

  // The opening questions
  'intake.title': 'Raccontami i tuoi obiettivi',
  'intake.thanks': 'Grazie. Il piano terrà conto di questo.',
  'intake.skippedHint': 'Saltate. Il tutor è andato avanti senza queste risposte.',
  'intake.chooseAny': 'Scegli tutte quelle che ti descrivono.',
  'intake.sending': 'Invio…',
  'intake.send': 'Invia le risposte',

  // Margin notes beside a reply
  'margin.label': 'Cosa ha annotato il tutor',

  // Asking the tutor to change the plan
  'feedback.title': 'Di’ al tutor cosa cambiare',
  'feedback.about': 'Su {topic}',
  'feedback.placeholderTopic':
    'Approfondire qualcosa prima di andare avanti, riordinare gli argomenti, o aggiungere basi se {topic} ti sembra troppo avanzato.',
  'feedback.placeholder':
    'Più esercizio sulle basi, saltare quello che sai già, o un’altra direzione.',
  'feedback.hint': 'La tua nota compare nella chat, e il tutor risponde con un piano rivisto.',
  'feedback.shortcut': '{key} Invio per inviare',
  'feedback.send': 'Invia al tutor',

  // Settings › Tutor
  'settings.title': 'Tutor',
  'settings.newest': 'Sempre la versione più recente',
  'settings.offer': 'Offri Impara',
  'settings.offerHint':
    'Impara sta accanto a Chat: un tutor prepara con te un breve corso, te lo insegna e verifica cosa sai con domande veloci.',
  'settings.always': 'Impara sempre',
  'settings.alwaysHint': 'Ogni chat è una sessione di studio. Chat non viene offerta.',
  'settings.follow': 'Segui il tutor',
  'settings.followHint': 'Scorri fino all’ultimo messaggio mentre il tutor risponde.',
  'settings.model': 'Modello del tutor',
  'settings.searchModel': 'Cerca un altro modello',
  'settings.searchModelLabel': 'Cerca un modello per il tutor',
  'settings.modelHint': 'Ogni sessione di studio usa questo modello.',
  'settings.lessonCost': 'Una lezione costa circa {cost} con {model}',
  'settings.useModelAt': 'Usa {model}, circa {cost} a lezione',
  'settings.useModel': 'Usa {model}',
  'settings.howItWorks':
    'Ogni sessione di studio prepara un piano dal tuo primo messaggio e tiene traccia di quello che sai man mano. Il tutor passa all’argomento successivo quando te la senti.',

  // The update that moved lessons to a dearer model
  'moved.notice':
    'Le lezioni ora usano {model} e costano circa {cost} l’una. Con {before} costavano circa {costBefore}.',
  'moved.back': 'Torna a {before}',
  'moved.keep': 'Continua con {model}',

  // The tutor's greeting at the top of a learning session
  'welcome.first':
    'Dimmi cosa vuoi imparare, e perché. Preparo un piano per noi, tu puoi cambiarlo, e mentre lavoriamo terremo traccia di quello che sai. Se hai appunti o letture, aggiungili e lavorerò anche da quelli.',
  'welcome.goal': '“{goal}”',
  'welcome.back': 'Eccoci di nuovo',
  'welcome.finished': 'Abbiamo finito il piano per {goal}',
  'welcome.goBack': 'Possiamo ripassarne qualsiasi parte, o fissare un nuovo obiettivo',
  'welcome.notesWelcome': 'Nuovi appunti o letture sono benvenuti',
  'welcome.workingToward': 'Stiamo lavorando verso {goal}',
  'welcome.nextWithDescription': 'Il prossimo passo è {topic}: {description}',
  'welcome.next': 'Il prossimo passo è {topic}',
  'welcome.ask': 'Fai una domanda, o chiedi un esercizio, quando vuoi',
  'welcome.addNotes': 'Puoi aggiungere appunti o letture in qualsiasi momento',

  // The sample lesson: the way in, what stands in the composer's place, and its end
  'sample.name': 'Lezione di prova',
  'sample.title': 'Lezione di prova: perché ci sono le stagioni',
  'sample.invite': 'Guarda come insegna il tutor',
  'sample.inviteBody':
    'Una lezione di prova di tre minuti sulle stagioni. Senza chiave né account.',
  'sample.try': 'Prova la lezione',
  'sample.resume': 'Continua',
  'sample.choose': 'Scegli una risposta',
  'sample.approve': 'Approva il piano qui sopra per continuare.',
  'sample.quiz': 'Rispondi alle due domande qui sopra per continuare.',
  'sample.goOn': 'Vai avanti',
  'sample.overTitle': 'Ora impara qualcosa di tuo',
  'sample.overConnect': 'Collega un modello, e il tutor può insegnarti così qualsiasi materia.',
  'sample.overReady': 'Il tutor può insegnarti così qualsiasi materia.',
  'sample.connect': 'Collega un modello',
  'sample.start': 'Inizia una lezione',
  'sample.again': 'Rifalla da capo',

  // The learner's actions, as lines in the transcript
  'ledger.score': { one: '{right} su {count} giusta', other: '{right} su {count} giuste' },
  'ledger.intake': 'Ho risposto alle domande iniziali',
  'ledger.quiz': 'Ho risposto al quiz: {score}',
  'ledger.diagnostic': 'Ho finito la verifica veloce: {score}',
  'ledger.approved': 'Ho approvato il piano',
  'ledger.declined': 'Ho chiesto modifiche al piano: {feedback}',
  'ledger.goingOn': 'Vado avanti: {topic}',
  'ledger.morePractice': 'Ho chiesto più esercizio: {topic}',
  'ledger.started': 'Ho scelto cosa fare dopo: {topic}',
  'ledger.reopened': 'Ho ripreso un argomento: {topic}',
  'ledger.markedKnown': 'Ho segnato come già noto: {topic}',
  'ledger.notSure': 'Qui ho ancora dei dubbi: {line}',
  'ledger.knownLine': 'Questo lo so: {line}',
  'ledger.clearedUp': 'Ho segnato come chiarito: {idea}',
  'ledger.review': 'Ho chiesto di ripassare: {topics}',
  'notice.saveFailed':
    'I progressi del tutor non si sono potuti salvare. Restano in questa scheda e verranno salvati con la prossima modifica.',
};

export default messages;
