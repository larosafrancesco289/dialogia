// Português (Brasil). Typed from the English source (en.ts); GLOSSARY.md keeps the words
// used throughout. Informal address, plain words, the app's warm voice.

import type en from './en';
import type { Translation } from '@/lib/i18n/catalogue';

const messages: Translation<typeof en> = {
  // How a topic stands
  'status.done': 'Concluído',
  'status.skipped': 'Deixado por ora',
  'status.inProgress': 'Em andamento',
  'status.startsAfter': 'Começa depois de {topics}',
  'status.quoted': '“{name}”',
  'status.upNext': 'O próximo',
  'status.notStarted': 'Não começado',
  'status.due': 'Para revisar',
  'idea.youThought': 'Você achava que {belief}',

  // The Learning Hub
  'hub.topicsDone': {
    one: '{done} de {count} tema concluído',
    other: '{done} de {count} temas concluídos',
  },
  'hub.hours': { one: 'cerca de {count} hora no total', other: 'cerca de {count} horas no total' },
  'hub.hint':
    'Um ponto é marcado quando você acerta duas vezes sem ajuda, em respostas diferentes. Abra um para ler suas respostas.',
  'hub.hintCorrect':
    'Um ponto é marcado quando você acerta duas vezes sem ajuda, em respostas diferentes. Abra um para ler suas respostas, ou para dizer onde a lista errou.',
  'hub.count': '{shown} de {count}',
  'hub.shown': '{shown} de {count} demonstrados',
  'hub.goal': 'O que você veio aprender',
  'hub.goalNext': 'Você está prestes a tentar.',
  'hub.goalIn': {
    one: 'Você vai tentar em até {count} resposta.',
    other: 'Você vai tentar em até {count} respostas.',
  },
  'hub.mixups': {
    one: 'Ainda há {count} confusão comum para verificar aqui. Você só vai vê-la se aparecer em uma resposta.',
    other:
      'Ainda há {count} confusões comuns para verificar aqui. Você só vai ver uma se aparecer em uma resposta.',
  },
  'hub.before': 'De antes desta lista',
  'hub.notSure': 'Tenho dúvida aqui',
  'hub.toClear': { one: '{count} ponto para esclarecer', other: '{count} pontos para esclarecer' },
  'hub.objectives': 'Você vai conseguir',
  'hub.toClearLabel': 'Para esclarecer',
  'hub.gotIt': 'Agora entendi',
  'hub.startsOnce': 'Começa quando você terminar {topics}.',
  'hub.title': 'Trilha',
  'hub.open': 'Abrir a trilha',
  'hub.close': 'Fechar a trilha',
  'hub.labelWith': 'Trilha: {detail}',
  'hub.topicsOf': { one: '{done} de {count} tema', other: '{done} de {count} temas' },
  'hub.editing': 'Editando o plano',
  'hub.proposed': 'Plano proposto',
  'hub.done': 'Pronto',
  'hub.editPlan': 'Editar o plano',

  // A line of a topic's checklist: where it stands, and how each answer on it went
  'line.unasked': 'Ainda não perguntado',
  'line.now': 'É a pergunta de agora',
  'line.notYet': 'Ainda não',
  'line.partly': 'Certo em parte, por enquanto',
  'line.helped': 'Certo, com ajuda',
  'line.once': 'Certo uma vez sem ajuda',
  'line.shown': 'Certo duas vezes sem ajuda',
  'line.said': 'Você disse que já sabe',
  'line.cleared': 'Esclarecido: certo duas vezes desde então',
  'line.saidCleared': 'Você marcou como esclarecido',
  'line.onceSince': 'Certo uma vez desde então',
  'line.left': {
    one: 'Deixado por enquanto, depois de {count} tentativa',
    other: 'Deixado por enquanto, depois de {count} tentativas',
  },
  'answer.right': 'Certo',
  'answer.helped': 'Certo, com ajuda',
  'answer.partly': 'Certo em parte',
  'answer.unsure': 'Você não sabia',

  // Coming back to topics studied a while ago
  'review.title': 'Hora de revisar',
  'review.hint': 'Algumas perguntas rápidas agora ajudam você a guardar o que aprendeu.',
  'review.studiedToday': 'Estudado hoje',
  'review.studied': { one: 'Estudado há {count} dia', other: 'Estudado há {count} dias' },
  'review.now': 'Revisar agora',

  // What is known of a topic from outside its checklist
  'carried.elsewhere': '{topic} em outra sessão de estudo',
  'carried.inChat': '{topic} em {title}',
  'carried.plain': 'Você já estudou isto: {from} ({date}). Aqui você vai demonstrar de novo.',
  'note.fromBefore': 'Pelo que você disse antes do plano',
  'note.markedKnown': 'Marcado como já sabido.',
  'note.you': 'Você ',
  'note.quizRight': 'Você acertou uma pergunta do quiz: “{question}”',
  'note.quizWrong': 'Você errou uma pergunta do quiz: “{question}”',
  'note.checkRight': 'Você acertou uma pergunta da verificação rápida: “{question}”',
  'note.checkWrong': 'Você errou uma pergunta da verificação rápida: “{question}”',
  'common.close': 'Fechar',
  'common.cancel': 'Cancelar',
  'common.next': 'Próxima',

  // Learn: starting and leaving a learning session
  'learn.label': 'Aprender',
  'learn.chat': 'Conversar',
  'learn.mode': 'Modo',
  'learn.forcedHint': 'Toda conversa é uma sessão de estudo (Configurações › Tutor)',
  'learn.leaveHint':
    'Sair desta sessão de estudo. Ela fica no seu histórico, e uma nova conversa abre.',
  'learn.startHint':
    'Começar uma sessão de estudo. Ela abre como uma nova conversa; esta fica no seu histórico.',
  'learn.forced': 'Toda conversa é uma sessão de estudo',
  'learn.tapToLeave': 'Em uma sessão de estudo; toque para sair',
  'learn.start': 'Começar uma sessão de estudo',

  // Editing the plan in the Hub
  'revise.hint': 'Para adicionar, tirar ou reordenar temas, peça ao tutor.',
  'revise.ask': 'Pedir mudanças ao tutor',
  'revise.confirm': 'Pular e seguir?',
  'revise.skip': 'Pular',
  'revise.next': 'Fazer este depois',
  'revise.known': 'Já sei isto',
  'revise.reopen': 'Retomar',
  'plan.applying': 'Aplicando…',
  'plan.approve': 'Aprovar o plano',
  'plan.suggest': 'Sugerir mudanças',

  // A plan proposal
  'plan.approved': 'Aprovado',
  'plan.begun': 'Iniciado enquanto você continuava',
  'plan.changesRequested': 'Mudanças pedidas',
  'plan.revisedBelow': 'Revisado abaixo',
  'plan.hours': { one: 'Cerca de {count} hora', other: 'Cerca de {count} horas' },
  'plan.things': {
    one: '{count} coisa para demonstrar, em pelo menos {answers} respostas',
    other: '{count} coisas para demonstrar, em pelo menos {answers} respostas',
  },
  'plan.recording': 'Registrando…',
  'plan.viewFull': 'Ver o plano completo',

  // The end of a topic
  'chapter.label': 'Fim do tema: {name}',
  'chapter.kicker': 'Tema {at} de {count} concluído',
  'chapter.ready': 'Vamos seguir?',
  'chapter.last': 'Esse era o último tema do plano.',
  'chapter.goOn': 'Seguir: {topic}',
  'chapter.morePractice': 'Antes, mais prática',
  'chapter.back': 'De volta para praticar mais',
  'chapter.finished': 'Concluído',
  'chapter.left': 'Ainda por demonstrar: {lines}.',
  'chapter.next': 'Depois: {topic}',

  // Cards in a tutor's reply
  'cards.plan': 'Plano de estudo',
  'cards.revisedPlan': 'Plano revisado',
  'cards.beforeStart': 'Antes de começar',
  'cards.exercises': 'Exercícios',
  'cards.refresher': 'Revisão',

  // Quizzes and the quick check
  'quiz.question': 'Pergunta {at} de {count}',
  'quiz.questionNumber': 'Pergunta {number}',
  'quiz.correct': 'Certo',
  'quiz.notQuite': 'Não exatamente',
  'quiz.check': 'Verificar',
  'quiz.rightAnswer': 'Resposta certa',
  'quiz.yourAnswer': 'Sua resposta',
  'diagnostic.title': 'Uma verificação rápida sobre {topic}',
  'diagnostic.why': 'Para o tutor saber por onde começar.',
  'diagnostic.score': { one: '{right} de {count} certa', other: '{right} de {count} certas' },

  // The opening questions
  'intake.title': 'Me conte seus objetivos',
  'intake.thanks': 'Obrigado. O plano vai ser montado em cima disso.',
  'intake.skippedHint': 'Puladas. O tutor seguiu sem essas respostas.',
  'intake.chooseAny': 'Escolha todas as que combinam com você.',
  'intake.sending': 'Enviando…',
  'intake.send': 'Enviar as respostas',

  // Margin notes beside a reply
  'margin.label': 'O que o tutor anotou',

  // Asking the tutor to change the plan
  'feedback.title': 'Diga ao tutor o que mudar',
  'feedback.about': 'Sobre {topic}',
  'feedback.placeholderTopic':
    'Aprofundar algo antes de seguir, reordenar os temas, ou incluir uma base se {topic} parecer avançado demais.',
  'feedback.placeholder': 'Mais prática no básico, pular o que você já sabe, ou um foco diferente.',
  'feedback.hint': 'Sua nota aparece na conversa, e o tutor responde com um plano revisado.',
  'feedback.shortcut': '{key} Enter para enviar',
  'feedback.send': 'Enviar ao tutor',

  // Settings › Tutor
  'settings.title': 'Tutor',
  'settings.newest': 'Sempre a versão mais nova',
  'settings.offer': 'Oferecer Aprender',
  'settings.offerHint':
    'Aprender fica ao lado de Conversar: um tutor monta com você um curso curto, ensina e confere o que você sabe com perguntas rápidas.',
  'settings.always': 'Sempre aprender',
  'settings.alwaysHint': 'Toda conversa é uma sessão de estudo. Conversar não é oferecido.',
  'settings.follow': 'Seguir o tutor',
  'settings.followHint': 'Rolar até a última mensagem enquanto o tutor responde.',
  'settings.model': 'Modelo do tutor',
  'settings.searchModel': 'Procurar outro modelo',
  'settings.searchModelLabel': 'Procurar um modelo para o tutor',
  'settings.modelHint': 'Todas as sessões de estudo usam este modelo.',
  'settings.lessonCost': 'Uma aula custa cerca de {cost} com {model}',
  'settings.useModelAt': 'Usar {model}, cerca de {cost} por aula',
  'settings.useModel': 'Usar {model}',
  'settings.howItWorks':
    'Cada sessão de estudo monta um plano a partir da sua primeira mensagem e acompanha o que você sabe ao longo do caminho. O tutor passa para o próximo tema quando você quiser.',

  // The update that moved lessons to a dearer model
  'moved.notice':
    'As aulas agora usam {model} e custam cerca de {cost} cada. Com {before}, custavam cerca de {costBefore}.',
  'moved.back': 'Voltar para {before}',
  'moved.keep': 'Continuar com {model}',

  // The tutor's greeting at the top of a learning session
  'welcome.first':
    'Me conte o que você quer aprender, e por quê. Vou esboçar um plano para nós, você pode mudá-lo, e enquanto trabalhamos vamos acompanhar o que você já sabe. Se tiver anotações ou leituras, adicione e eu trabalho com elas também.',
  'welcome.goal': '“{goal}”',
  'welcome.back': 'Que bom te ver de novo',
  'welcome.finished': 'Terminamos o plano para {goal}',
  'welcome.goBack': 'Podemos revisar qualquer parte, ou definir um novo objetivo',
  'welcome.notesWelcome': 'Novas anotações ou leituras também são bem-vindas',
  'welcome.workingToward': 'Estamos trabalhando rumo a {goal}',
  'welcome.nextWithDescription': 'O próximo foco é {topic}: {description}',
  'welcome.next': 'O próximo foco é {topic}',
  'welcome.ask': 'Faça uma pergunta, ou peça prática, quando quiser',
  'welcome.addNotes': 'Você pode adicionar anotações ou leituras a qualquer momento',

  // The sample lesson: the way in, what stands in the composer's place, and its end
  'sample.name': 'Aula de demonstração',
  'sample.title': 'Aula de demonstração: por que existem estações',
  'sample.invite': 'Veja como o tutor ensina',
  'sample.inviteBody':
    'Uma aula de demonstração de três minutos sobre as estações. Sem chave e sem conta.',
  'sample.try': 'Experimentar a aula',
  'sample.resume': 'Continuar',
  'sample.choose': 'Escolha uma resposta',
  'sample.approve': 'Aprove o plano acima para continuar.',
  'sample.quiz': 'Responda às duas perguntas acima para continuar.',
  'sample.goOn': 'Seguir',
  'sample.overTitle': 'Agora aprenda algo seu',
  'sample.overConnect': 'Conecte um modelo, e o tutor pode ensinar qualquer assunto deste jeito.',
  'sample.overReady': 'O tutor pode ensinar qualquer assunto deste jeito.',
  'sample.connect': 'Conectar um modelo',
  'sample.start': 'Começar uma aula',
  'sample.again': 'Fazer de novo',

  // The learner's actions, as lines in the transcript
  'ledger.score': { one: '{right} de {count} certa', other: '{right} de {count} certas' },
  'ledger.intake': 'Respondi as perguntas iniciais',
  'ledger.quiz': 'Respondi o quiz: {score}',
  'ledger.diagnostic': 'Terminei a verificação rápida: {score}',
  'ledger.approved': 'Aprovei o plano',
  'ledger.declined': 'Pedi mudanças no plano: {feedback}',
  'ledger.goingOn': 'Seguindo: {topic}',
  'ledger.morePractice': 'Pedi mais prática: {topic}',
  'ledger.started': 'Escolhi o próximo: {topic}',
  'ledger.reopened': 'Retomei um tema: {topic}',
  'ledger.markedKnown': 'Marquei como já sabido: {topic}',
  'ledger.notSure': 'Ainda tenho dúvida aqui: {line}',
  'ledger.knownLine': 'Isto eu já sei: {line}',
  'ledger.clearedUp': 'Marquei como esclarecido: {idea}',
  'ledger.review': 'Pedi para revisar: {topics}',
  'notice.saveFailed':
    'Não foi possível salvar o progresso do tutor. Ele fica nesta aba e vai ser salvo de novo na próxima mudança.',
};

export default messages;
