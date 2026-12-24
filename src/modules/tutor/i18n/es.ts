// Español. Typed from the English source (en.ts); GLOSSARY.md keeps the words
// used throughout. Informal address, plain words, the app's warm voice.

import type en from './en';
import type { Translation } from '@/lib/i18n/catalogue';

const messages: Translation<typeof en> = {
  // How a topic stands
  'status.done': 'Hecho',
  'status.skipped': 'Dejado por ahora',
  'status.inProgress': 'En curso',
  'status.startsAfter': 'Empieza después de {topics}',
  'status.quoted': '«{name}»',
  'status.upNext': 'El siguiente',
  'status.notStarted': 'Sin empezar',
  'status.due': 'Para repasar',
  'idea.youThought': 'Pensabas que {belief}',

  // The Learning Hub
  'hub.topicsDone': {
    one: '{done} de {count} tema hecho',
    other: '{done} de {count} temas hechos',
  },
  'hub.hours': {
    one: 'aproximadamente {count} hora en total',
    other: 'unas {count} horas en total',
  },
  'hub.hint':
    'Un punto se marca cuando lo has hecho bien dos veces sin ayuda, en respuestas distintas. Ábrelo para leer tus respuestas.',
  'hub.hintCorrect':
    'Un punto se marca cuando lo has hecho bien dos veces sin ayuda, en respuestas distintas. Ábrelo para leer tus respuestas, o para decir dónde se equivoca la lista.',
  'hub.count': '{shown} de {count}',
  'hub.shown': '{shown} de {count} demostrados',
  'hub.goal': 'Lo que viniste a aprender',
  'hub.goalNext': 'Estás a punto de intentarlo.',
  'hub.goalIn': {
    one: 'Lo intentarás en {count} respuesta más, como mucho.',
    other: 'Lo intentarás en {count} respuestas más, como mucho.',
  },
  'hub.mixups': {
    one: 'Queda {count} confusión frecuente por comprobar aquí. Solo la verás si aparece en una respuesta.',
    other:
      'Quedan {count} confusiones frecuentes por comprobar aquí. Solo verás una si aparece en una respuesta.',
  },
  'hub.before': 'De antes de esta lista',
  'hub.notSure': 'Aquí tengo dudas',
  'hub.toClear': { one: '{count} cosa por aclarar', other: '{count} cosas por aclarar' },
  'hub.objectives': 'Podrás',
  'hub.toClearLabel': 'Por aclarar',
  'hub.gotIt': 'Ya lo tengo claro',
  'hub.startsOnce': 'Empieza cuando termines {topics}.',
  'hub.title': 'Recorrido',
  'hub.open': 'Abrir el recorrido',
  'hub.close': 'Cerrar el recorrido',
  'hub.labelWith': 'Recorrido: {detail}',
  'hub.topicsOf': { one: '{done} de {count} tema', other: '{done} de {count} temas' },
  'hub.editing': 'Editando el plan',
  'hub.proposed': 'Plan propuesto',
  'hub.done': 'Listo',
  'hub.editPlan': 'Editar el plan',

  // A line of a topic's checklist: where it stands, and how each answer on it went
  'line.unasked': 'Aún sin preguntar',
  'line.now': 'Es la pregunta de ahora',
  'line.notYet': 'Todavía no',
  'line.partly': 'En parte bien, por ahora',
  'line.helped': 'Bien, con ayuda',
  'line.once': 'Bien una vez sin ayuda',
  'line.shown': 'Bien dos veces sin ayuda',
  'line.said': 'Dijiste que ya lo sabes',
  'line.cleared': 'Aclarado: bien dos veces desde entonces',
  'line.saidCleared': 'Lo marcaste como aclarado',
  'line.onceSince': 'Bien una vez desde entonces',
  'line.left': {
    one: 'Se deja por ahora, tras {count} intento',
    other: 'Se deja por ahora, tras {count} intentos',
  },
  'answer.right': 'Bien',
  'answer.helped': 'Bien, con ayuda',
  'answer.partly': 'En parte bien',
  'answer.unsure': 'No lo sabías',

  // Coming back to topics studied a while ago
  'review.title': 'Hora de repasar',
  'review.hint': 'Unas preguntas rápidas ahora te ayudan a no olvidar lo que aprendiste.',
  'review.studiedToday': 'Estudiado hoy',
  'review.studied': { one: 'Estudiado hace {count} día', other: 'Estudiado hace {count} días' },
  'review.now': 'Repasar ahora',

  // What is known of a topic from outside its checklist
  'carried.elsewhere': '{topic} en otra sesión de estudio',
  'carried.inChat': '{topic} en {title}',
  'carried.plain': 'Ya lo estudiaste: {from} ({date}). Aquí lo demostrarás de nuevo.',
  'note.fromBefore': 'Por lo que dijiste antes del plan',
  'note.markedKnown': 'Marcado como ya sabido.',
  'note.you': 'Tú ',
  'note.quizRight': 'Acertaste una pregunta del quiz: «{question}»',
  'note.quizWrong': 'Fallaste una pregunta del quiz: «{question}»',
  'note.checkRight': 'Acertaste una pregunta de la comprobación rápida: «{question}»',
  'note.checkWrong': 'Fallaste una pregunta de la comprobación rápida: «{question}»',
  'common.close': 'Cerrar',
  'common.cancel': 'Cancelar',
  'common.next': 'Siguiente',

  // Learn: starting and leaving a learning session
  'learn.label': 'Aprender',
  'learn.chat': 'Chat',
  'learn.mode': 'Modo',
  'learn.forcedHint': 'Cada chat es una sesión de estudio (Ajustes › Tutor)',
  'learn.leaveHint':
    'Salir de esta sesión de estudio. Se queda en tu historial y se abre un chat nuevo.',
  'learn.startHint':
    'Empezar una sesión de estudio. Se abre como un chat nuevo; este se queda en tu historial.',
  'learn.forced': 'Cada chat es una sesión de estudio',
  'learn.tapToLeave': 'En una sesión de estudio; toca para salir',
  'learn.start': 'Empezar una sesión de estudio',

  // Editing the plan in the Hub
  'revise.hint': 'Para añadir, quitar o reordenar temas, pídeselo al tutor.',
  'revise.ask': 'Pedir cambios al tutor',
  'revise.confirm': '¿Saltarlo y seguir?',
  'revise.skip': 'Saltarlo',
  'revise.next': 'Hacer este después',
  'revise.known': 'Ya lo sé',
  'revise.reopen': 'Retomarlo',
  'plan.applying': 'Aplicando…',
  'plan.approve': 'Aprobar el plan',
  'plan.suggest': 'Sugerir cambios',

  // A plan proposal
  'plan.approved': 'Aprobado',
  'plan.begun': 'Empezado mientras seguías',
  'plan.changesRequested': 'Cambios pedidos',
  'plan.revisedBelow': 'Revisado más abajo',
  'plan.hours': { one: 'Aproximadamente {count} hora', other: 'Unas {count} horas' },
  'plan.things': {
    one: '{count} cosa por demostrar, en al menos {answers} respuestas',
    other: '{count} cosas por demostrar, en al menos {answers} respuestas',
  },
  'plan.recording': 'Guardando…',
  'plan.viewFull': 'Ver el plan completo',

  // The end of a topic
  'chapter.label': 'Fin del tema: {name}',
  'chapter.kicker': 'Tema {at} de {count} terminado',
  'chapter.ready': '¿Seguimos?',
  'chapter.last': 'Era el último tema del plan.',
  'chapter.goOn': 'Seguir: {topic}',
  'chapter.morePractice': 'Antes, más práctica',
  'chapter.back': 'De vuelta para practicar más',
  'chapter.finished': 'Terminado',
  'chapter.left': 'Falta por demostrar: {lines}.',
  'chapter.next': 'Después: {topic}',

  // Cards in a tutor's reply
  'cards.plan': 'Plan de estudio',
  'cards.revisedPlan': 'Plan revisado',
  'cards.beforeStart': 'Antes de empezar',
  'cards.exercises': 'Ejercicios',
  'cards.refresher': 'Repaso',

  // Quizzes and the quick check
  'quiz.question': 'Pregunta {at} de {count}',
  'quiz.questionNumber': 'Pregunta {number}',
  'quiz.correct': 'Correcto',
  'quiz.notQuite': 'No exactamente',
  'quiz.check': 'Comprobar',
  'quiz.rightAnswer': 'Respuesta correcta',
  'quiz.yourAnswer': 'Tu respuesta',
  'diagnostic.title': 'Una comprobación rápida sobre {topic}',
  'diagnostic.why': 'Para que el tutor sepa por dónde empezar.',
  'diagnostic.score': { one: '{right} de {count} bien', other: '{right} de {count} bien' },

  // The opening questions
  'intake.title': 'Cuéntame tus objetivos',
  'intake.thanks': 'Gracias. El plan se ajustará a esto.',
  'intake.skippedHint': 'Omitidas. El tutor siguió sin estas respuestas.',
  'intake.chooseAny': 'Elige todas las que encajen contigo.',
  'intake.sending': 'Enviando…',
  'intake.send': 'Enviar respuestas',

  // Margin notes beside a reply
  'margin.label': 'Lo que anotó el tutor',

  // Asking the tutor to change the plan
  'feedback.title': 'Dile al tutor qué cambiar',
  'feedback.about': 'Sobre {topic}',
  'feedback.placeholderTopic':
    'Profundizar en algo antes de seguir, reordenar los temas, o añadir bases si {topic} te parece demasiado avanzado.',
  'feedback.placeholder':
    'Más práctica con lo básico, saltar lo que ya sabes, o un enfoque distinto.',
  'feedback.hint': 'Tu nota aparece en el chat y el tutor responde con un plan revisado.',
  'feedback.shortcut': '{key} Intro para enviar',
  'feedback.send': 'Enviar al tutor',

  // Settings › Tutor
  'settings.title': 'Tutor',
  'settings.newest': 'Siempre la versión más reciente',
  'settings.offer': 'Ofrecer Aprender',
  'settings.offerHint':
    'Aprender está junto a Chat: un tutor prepara contigo un curso corto, te lo enseña y comprueba lo que sabes con preguntas rápidas.',
  'settings.always': 'Aprender siempre',
  'settings.alwaysHint': 'Cada chat es una sesión de estudio. No se ofrece Chat.',
  'settings.follow': 'Seguir al tutor',
  'settings.followHint': 'Bajar hasta el último mensaje mientras responde el tutor.',
  'settings.model': 'Modelo del tutor',
  'settings.searchModel': 'Buscar otro modelo',
  'settings.searchModelLabel': 'Buscar un modelo para el tutor',
  'settings.modelHint': 'Todas las sesiones de estudio usan este modelo.',
  'settings.lessonCost': 'Una lección cuesta unos {cost} con {model}',
  'settings.useModelAt': 'Usar {model}, unos {cost} por lección',
  'settings.useModel': 'Usar {model}',
  'settings.howItWorks':
    'Cada sesión de estudio prepara un plan a partir de tu primer mensaje y va siguiendo lo que sabes. El tutor pasa al siguiente tema cuando tú quieras.',

  // The update that moved lessons to a dearer model
  'moved.notice':
    'Las lecciones usan ahora {model} y cuestan unos {cost} cada una. Con {before} costaban unos {costBefore}.',
  'moved.back': 'Volver a {before}',
  'moved.keep': 'Seguir con {model}',

  // The tutor's greeting at the top of a learning session
  'welcome.first':
    'Cuéntame qué quieres aprender, y por qué. Esbozaré un plan para los dos, tú puedes cambiarlo, y mientras trabajamos llevaremos la cuenta de lo que sabes. Si tienes apuntes o lecturas, añádelos y trabajaré también con ellos.',
  'welcome.goal': '«{goal}»',
  'welcome.back': 'Hola de nuevo',
  'welcome.finished': 'Hemos terminado el plan para {goal}',
  'welcome.goBack': 'Podemos repasar cualquier parte, o fijar un objetivo nuevo',
  'welcome.notesWelcome': 'Los apuntes o lecturas nuevos también son bienvenidos',
  'welcome.workingToward': 'Estamos trabajando hacia {goal}',
  'welcome.nextWithDescription': 'Lo siguiente es {topic}: {description}',
  'welcome.next': 'Lo siguiente es {topic}',
  'welcome.ask': 'Haz una pregunta, o pide práctica, cuando quieras',
  'welcome.addNotes': 'Puedes añadir apuntes o lecturas en cualquier momento',

  // The sample lesson: the way in, what stands in the composer's place, and its end
  'sample.name': 'Lección de prueba',
  'sample.title': 'Lección de prueba: por qué hay estaciones',
  'sample.invite': 'Mira cómo enseña el tutor',
  'sample.inviteBody':
    'Una lección de prueba de tres minutos sobre las estaciones. Sin clave ni cuenta.',
  'sample.try': 'Probar la lección',
  'sample.resume': 'Continuar',
  'sample.choose': 'Elige una respuesta',
  'sample.approve': 'Aprueba el plan de arriba para continuar.',
  'sample.quiz': 'Responde a las dos preguntas de arriba para continuar.',
  'sample.goOn': 'Seguir',
  'sample.overTitle': 'Ahora aprende algo tuyo',
  'sample.overConnect': 'Conecta un modelo, y el tutor puede enseñarte así cualquier materia.',
  'sample.overReady': 'El tutor puede enseñarte así cualquier materia.',
  'sample.connect': 'Conectar un modelo',
  'sample.start': 'Empezar una lección',
  'sample.again': 'Repetirla',

  // The learner's actions, as lines in the transcript
  'ledger.score': { one: '{right} de {count} bien', other: '{right} de {count} bien' },
  'ledger.intake': 'He respondido las preguntas iniciales',
  'ledger.quiz': 'He respondido el quiz: {score}',
  'ledger.diagnostic': 'He terminado la comprobación rápida: {score}',
  'ledger.approved': 'He aprobado el plan',
  'ledger.declined': 'He pedido cambios en el plan: {feedback}',
  'ledger.goingOn': 'Sigo con: {topic}',
  'ledger.morePractice': 'He pedido más práctica: {topic}',
  'ledger.started': 'He elegido lo siguiente: {topic}',
  'ledger.reopened': 'He retomado un tema: {topic}',
  'ledger.markedKnown': 'He marcado como sabido: {topic}',
  'ledger.notSure': 'Aquí todavía tengo dudas: {line}',
  'ledger.knownLine': 'Esto ya lo sé: {line}',
  'ledger.clearedUp': 'He marcado como aclarado: {idea}',
  'ledger.review': 'He pedido repasar: {topics}',
  'notice.saveFailed':
    'No se pudo guardar el progreso del tutor. Se mantiene en esta pestaña y se volverá a intentar con el próximo cambio.',
};

export default messages;
