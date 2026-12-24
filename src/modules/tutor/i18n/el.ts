// Ελληνικά. Typed from the English source (en.ts); GLOSSARY.md keeps the words
// used throughout. Informal address, plain words, the app's warm voice.

import type en from './en';
import type { Translation } from '@/lib/i18n/catalogue';

const messages: Translation<typeof en> = {
  // How a topic stands
  'status.done': 'Ολοκληρώθηκε',
  'status.skipped': 'Αφέθηκε για τώρα',
  'status.inProgress': 'Σε εξέλιξη',
  'status.startsAfter': 'Ξεκινά μετά από {topics}',
  'status.quoted': '«{name}»',
  'status.upNext': 'Επόμενη',
  'status.notStarted': 'Δεν ξεκίνησε',
  'status.due': 'Για επανάληψη',
  'idea.youThought': 'Νόμιζες ότι {belief}',

  // The Learning Hub
  'hub.topicsDone': {
    one: '{done} από {count} ενότητα ολοκληρώθηκε',
    other: '{done} από {count} ενότητες ολοκληρώθηκαν',
  },
  'hub.hours': { one: 'περίπου {count} ώρα συνολικά', other: 'περίπου {count} ώρες συνολικά' },
  'hub.hint':
    'Ένα σημείο τσεκάρεται όταν το κάνεις σωστά δύο φορές χωρίς βοήθεια, σε διαφορετικές απαντήσεις. Άνοιξέ το για να διαβάσεις τις απαντήσεις σου.',
  'hub.hintCorrect':
    'Ένα σημείο τσεκάρεται όταν το κάνεις σωστά δύο φορές χωρίς βοήθεια, σε διαφορετικές απαντήσεις. Άνοιξέ το για να διαβάσεις τις απαντήσεις σου ή για να πεις πού κάνει λάθος η λίστα.',
  'hub.count': '{shown} από {count}',
  'hub.shown': 'Έδειξες {shown} από {count}',
  'hub.goal': 'Αυτό που θέλεις να μάθεις',
  'hub.goalNext': 'Έρχεται αμέσως μετά.',
  'hub.goalIn': {
    one: 'Θα το δοκιμάσεις το πολύ σε {count} απάντηση.',
    other: 'Θα το δοκιμάσεις το πολύ σε {count} απαντήσεις.',
  },
  'hub.mixups': {
    one: 'Μένει {count} συνηθισμένη παρανόηση να ελεγχθεί εδώ. Θα τη δεις μόνο αν φανεί σε μια απάντηση.',
    other:
      'Μένουν {count} συνηθισμένες παρανοήσεις να ελεγχθούν εδώ. Θα δεις κάποια μόνο αν φανεί σε μια απάντηση.',
  },
  'hub.before': 'Από πριν από αυτή τη λίστα',
  'hub.notSure': 'Εδώ έχω αμφιβολίες',
  'hub.toClear': {
    one: '{count} πράγμα να ξεκαθαρίσει',
    other: '{count} πράγματα να ξεκαθαρίσουν',
  },
  'hub.objectives': 'Θα μπορείς να',
  'hub.toClearLabel': 'Να ξεκαθαρίσει',
  'hub.gotIt': 'Τώρα το κατάλαβα',
  'hub.startsOnce': 'Ξεκινά μόλις τελειώσεις {topics}.',
  'hub.title': 'Πορεία',
  'hub.open': 'Άνοιγμα της πορείας',
  'hub.close': 'Κλείσιμο της πορείας',
  'hub.labelWith': 'Πορεία: {detail}',
  'hub.topicsOf': { one: '{done} από {count} ενότητα', other: '{done} από {count} ενότητες' },
  'hub.editing': 'Επεξεργασία του πλάνου',
  'hub.proposed': 'Προτεινόμενο πλάνο',
  'hub.done': 'Τέλος',
  'hub.editPlan': 'Επεξεργασία πλάνου',

  // A line of a topic's checklist: where it stands, and how each answer on it went
  'line.unasked': 'Δεν ρωτήθηκε ακόμα',
  'line.now': 'Είναι η τωρινή ερώτηση',
  'line.notYet': 'Όχι ακόμα',
  'line.partly': 'Εν μέρει σωστό ως τώρα',
  'line.helped': 'Σωστό, με βοήθεια',
  'line.once': 'Σωστό μία φορά χωρίς βοήθεια',
  'line.shown': 'Σωστό δύο φορές χωρίς βοήθεια',
  'line.said': 'Είπες ότι το ξέρεις',
  'line.cleared': 'Ξεκαθάρισε: σωστό δύο φορές από τότε',
  'line.saidCleared': 'Το σημείωσες ως ξεκαθαρισμένο',
  'line.onceSince': 'Σωστό μία φορά από τότε',
  'line.left': {
    one: 'Μένει για αργότερα, μετά από {count} προσπάθεια',
    other: 'Μένει για αργότερα, μετά από {count} προσπάθειες',
  },
  'answer.right': 'Σωστό',
  'answer.helped': 'Σωστό, με βοήθεια',
  'answer.partly': 'Εν μέρει σωστό',
  'answer.unsure': 'Δεν ήξερες',

  // Coming back to topics studied a while ago
  'review.title': 'Ώρα για επανάληψη',
  'review.hint': 'Λίγες γρήγορες ερωτήσεις τώρα σε βοηθούν να κρατήσεις όσα έμαθες.',
  'review.studiedToday': 'Μελετήθηκε σήμερα',
  'review.studied': {
    one: 'Μελετήθηκε πριν από {count} μέρα',
    other: 'Μελετήθηκε πριν από {count} μέρες',
  },
  'review.now': 'Επανάληψη τώρα',

  // What is known of a topic from outside its checklist
  'carried.elsewhere': '{topic} σε άλλο μάθημα',
  'carried.inChat': '{topic} στο {title}',
  'carried.plain': 'Το έχεις ξαναμελετήσει: {from} ({date}). Εδώ θα το δείξεις ξανά.',
  'note.fromBefore': 'Από όσα είπες πριν από το πλάνο',
  'note.markedKnown': 'Σημειώθηκε ως ήδη γνωστό.',
  'note.you': 'Εσύ ',
  'note.quizRight': 'Απάντησες σωστά σε μια ερώτηση του κουίζ: «{question}»',
  'note.quizWrong': 'Έχασες μια ερώτηση του κουίζ: «{question}»',
  'note.checkRight': 'Απάντησες σωστά σε μια ερώτηση του γρήγορου ελέγχου: «{question}»',
  'note.checkWrong': 'Έχασες μια ερώτηση του γρήγορου ελέγχου: «{question}»',
  'common.close': 'Κλείσιμο',
  'common.cancel': 'Ακύρωση',
  'common.next': 'Επόμενο',

  // Learn: starting and leaving a learning session
  'learn.label': 'Μάθηση',
  'learn.chat': 'Συζήτηση',
  'learn.mode': 'Λειτουργία',
  'learn.forcedHint': 'Κάθε συζήτηση είναι μάθημα (Ρυθμίσεις › Δάσκαλος)',
  'learn.leaveHint':
    'Έξοδος από αυτό το μάθημα. Μένει στο ιστορικό σου και ανοίγει μια νέα συζήτηση.',
  'learn.startHint': 'Ξεκίνα ένα μάθημα. Ανοίγει ως νέα συζήτηση· αυτή εδώ μένει στο ιστορικό σου.',
  'learn.forced': 'Κάθε συζήτηση είναι μάθημα',
  'learn.tapToLeave': 'Σε μάθημα· πάτησε για έξοδο',
  'learn.start': 'Ξεκίνα ένα μάθημα',

  // Editing the plan in the Hub
  'revise.hint':
    'Για να προσθέσεις, να αφαιρέσεις ή να αλλάξεις τη σειρά των ενοτήτων, ρώτα τον δάσκαλο.',
  'revise.ask': 'Ζήτα αλλαγές από τον δάσκαλο',
  'revise.confirm': 'Να παραλειφθεί και να συνεχίσεις;',
  'revise.skip': 'Παράλειψη',
  'revise.next': 'Αυτή μετά',
  'revise.known': 'Το ξέρω ήδη',
  'revise.reopen': 'Ξανά από την αρχή',
  'plan.applying': 'Εφαρμογή…',
  'plan.approve': 'Έγκριση πλάνου',
  'plan.suggest': 'Πρότεινε αλλαγές',

  // A plan proposal
  'plan.approved': 'Εγκρίθηκε',
  'plan.begun': 'Ξεκίνησε καθώς συνέχιζες',
  'plan.changesRequested': 'Ζητήθηκαν αλλαγές',
  'plan.revisedBelow': 'Αναθεωρήθηκε παρακάτω',
  'plan.hours': { one: 'Περίπου {count} ώρα', other: 'Περίπου {count} ώρες' },
  'plan.things': {
    one: '{count} πράγμα να δείξεις, σε τουλάχιστον {answers} απαντήσεις',
    other: '{count} πράγματα να δείξεις, σε τουλάχιστον {answers} απαντήσεις',
  },
  'plan.recording': 'Καταγραφή…',
  'plan.viewFull': 'Όλο το πλάνο',

  // The end of a topic
  'chapter.label': 'Τέλος ενότητας: {name}',
  'chapter.kicker': 'Ολοκληρώθηκε η ενότητα {at} από {count}',
  'chapter.ready': 'Πάμε παρακάτω;',
  'chapter.last': 'Αυτή ήταν η τελευταία ενότητα του πλάνου.',
  'chapter.goOn': 'Συνέχεια: {topic}',
  'chapter.morePractice': 'Πρώτα λίγη εξάσκηση ακόμα',
  'chapter.back': 'Ξανά για εξάσκηση',
  'chapter.finished': 'Ολοκληρώθηκε',
  'chapter.left': 'Μένει να δείξεις: {lines}.',
  'chapter.next': 'Μετά: {topic}',

  // Cards in a tutor's reply
  'cards.plan': 'Πλάνο μάθησης',
  'cards.revisedPlan': 'Αναθεωρημένο πλάνο',
  'cards.beforeStart': 'Πριν ξεκινήσουμε',
  'cards.exercises': 'Ασκήσεις',
  'cards.refresher': 'Επανάληψη',

  // Quizzes and the quick check
  'quiz.question': 'Ερώτηση {at} από {count}',
  'quiz.questionNumber': 'Ερώτηση {number}',
  'quiz.correct': 'Σωστό',
  'quiz.notQuite': 'Όχι ακριβώς',
  'quiz.check': 'Έλεγχος',
  'quiz.rightAnswer': 'Σωστή απάντηση',
  'quiz.yourAnswer': 'Η απάντησή σου',
  'diagnostic.title': 'Ένας γρήγορος έλεγχος για {topic}',
  'diagnostic.why': 'Για να ξέρει ο δάσκαλος από πού να ξεκινήσει.',
  'diagnostic.score': { one: '{right} από {count} σωστή', other: '{right} από {count} σωστές' },

  // The opening questions
  'intake.title': 'Πες μου για τους στόχους σου',
  'intake.thanks': 'Ευχαριστώ. Το πλάνο θα φτιαχτεί με βάση αυτά.',
  'intake.skippedHint': 'Παραλείφθηκαν. Ο δάσκαλος συνέχισε χωρίς αυτές τις απαντήσεις.',
  'intake.chooseAny': 'Διάλεξε όσα σου ταιριάζουν.',
  'intake.sending': 'Αποστολή…',
  'intake.send': 'Αποστολή απαντήσεων',

  // Margin notes beside a reply
  'margin.label': 'Τι σημείωσε ο δάσκαλος',

  // Asking the tutor to change the plan
  'feedback.title': 'Πες στον δάσκαλο τι να αλλάξει',
  'feedback.about': 'Για {topic}',
  'feedback.placeholderTopic':
    'Να εμβαθύνετε σε κάτι πριν προχωρήσετε, να αλλάξει η σειρά των ενοτήτων ή να μπουν βάσεις, αν το {topic} σου φαίνεται πολύ προχωρημένο.',
  'feedback.placeholder':
    'Περισσότερη εξάσκηση στα βασικά, παράλειψη όσων ήδη ξέρεις ή άλλη εστίαση.',
  'feedback.hint':
    'Η σημείωσή σου εμφανίζεται στη συζήτηση και ο δάσκαλος απαντά με αναθεωρημένο πλάνο.',
  'feedback.shortcut': '{key} Enter για αποστολή',
  'feedback.send': 'Αποστολή στον δάσκαλο',

  // Settings › Tutor
  'settings.title': 'Δάσκαλος',
  'settings.newest': 'Πάντα η νεότερη έκδοση',
  'settings.offer': 'Προσφορά της Μάθησης',
  'settings.offerHint':
    'Η Μάθηση βρίσκεται δίπλα στη Συζήτηση: ένας δάσκαλος σχεδιάζει μαζί σου ένα σύντομο μάθημα, σε διδάσκει και ελέγχει τι ξέρεις με γρήγορες ερωτήσεις.',
  'settings.always': 'Πάντα μάθηση',
  'settings.alwaysHint': 'Κάθε συζήτηση είναι μάθημα. Η Συζήτηση δεν προσφέρεται.',
  'settings.follow': 'Ακολούθησε τον δάσκαλο',
  'settings.followHint': 'Κύλιση στο τελευταίο μήνυμα όσο απαντά ο δάσκαλος.',
  'settings.model': 'Μοντέλο του δασκάλου',
  'settings.searchModel': 'Αναζήτηση άλλου μοντέλου',
  'settings.searchModelLabel': 'Αναζήτηση μοντέλου για τον δάσκαλο',
  'settings.modelHint': 'Κάθε μάθημα χρησιμοποιεί αυτό το μοντέλο.',
  'settings.lessonCost': 'Ένα μάθημα κοστίζει περίπου {cost} με το {model}',
  'settings.useModelAt': 'Χρήση του {model}, περίπου {cost} ανά μάθημα',
  'settings.useModel': 'Χρήση του {model}',
  'settings.howItWorks':
    'Κάθε μάθημα φτιάχνει ένα πλάνο από το πρώτο σου μήνυμα και παρακολουθεί τι ξέρεις καθώς προχωράς. Ο δάσκαλος περνά στην επόμενη ενότητα όταν το θέλεις.',

  // The update that moved lessons to a dearer model
  'moved.notice':
    'Τα μαθήματα γίνονται πλέον με το {model} και κοστίζουν περίπου {cost} το καθένα. Με το {before} κόστιζαν περίπου {costBefore}.',
  'moved.back': 'Επιστροφή στο {before}',
  'moved.keep': 'Διατήρηση του {model}',

  // The tutor's greeting at the top of a learning session
  'welcome.first':
    'Πες μου τι θέλεις να μάθεις και γιατί. Θα σχεδιάσω ένα πλάνο για εμάς, μπορείς να το αλλάξεις, και καθώς δουλεύουμε θα κρατάμε σημειώσεις για το τι ξέρεις. Αν έχεις σημειώσεις ή κείμενα, πρόσθεσέ τα και θα δουλέψω και με αυτά.',
  'welcome.goal': '«{goal}»',
  'welcome.back': 'Καλώς ήρθες πάλι',
  'welcome.finished': 'Ολοκληρώσαμε το πλάνο για {goal}',
  'welcome.goBack': 'Μπορούμε να ξαναδούμε οποιοδήποτε κομμάτι του ή να βάλουμε νέο στόχο',
  'welcome.notesWelcome': 'Νέες σημειώσεις ή κείμενα είναι επίσης ευπρόσδεκτα',
  'welcome.workingToward': 'Δουλεύουμε για {goal}',
  'welcome.nextWithDescription': 'Η επόμενη ενότητα είναι {topic}: {description}',
  'welcome.next': 'Η επόμενη ενότητα είναι {topic}',
  'welcome.ask': 'Κάνε μια ερώτηση ή ζήτα εξάσκηση, όποτε θέλεις',
  'welcome.addNotes': 'Μπορείς να προσθέσεις σημειώσεις ή κείμενα οποιαδήποτε στιγμή',

  // The sample lesson: the way in, what stands in the composer's place, and its end
  'sample.name': 'Δοκιμαστικό μάθημα',
  'sample.title': 'Δοκιμαστικό μάθημα: γιατί υπάρχουν εποχές',
  'sample.invite': 'Δες πώς διδάσκει ο δάσκαλος',
  'sample.inviteBody':
    'Ένα δοκιμαστικό μάθημα τριών λεπτών για τις εποχές. Χωρίς κλειδί, χωρίς λογαριασμό.',
  'sample.try': 'Δοκίμασε το μάθημα',
  'sample.resume': 'Συνέχισε',
  'sample.choose': 'Διάλεξε μια απάντηση',
  'sample.approve': 'Έγκρινε το πλάνο παραπάνω για να συνεχίσεις.',
  'sample.quiz': 'Απάντησε στις δύο ερωτήσεις παραπάνω για να συνεχίσεις.',
  'sample.goOn': 'Συνέχεια',
  'sample.overTitle': 'Τώρα μάθε κάτι δικό σου',
  'sample.overConnect':
    'Σύνδεσε ένα μοντέλο και ο δάσκαλος μπορεί να σου διδάξει έτσι οποιοδήποτε θέμα.',
  'sample.overReady': 'Ο δάσκαλος μπορεί να σου διδάξει έτσι οποιοδήποτε θέμα.',
  'sample.connect': 'Σύνδεση μοντέλου',
  'sample.start': 'Ξεκίνα ένα μάθημα',
  'sample.again': 'Ξανά από την αρχή',

  // The learner's actions, as lines in the transcript
  'ledger.score': { one: '{right} από {count} σωστή', other: '{right} από {count} σωστές' },
  'ledger.intake': 'Απάντησα στις αρχικές ερωτήσεις',
  'ledger.quiz': 'Απάντησα στο κουίζ: {score}',
  'ledger.diagnostic': 'Τελείωσα τον γρήγορο έλεγχο: {score}',
  'ledger.approved': 'Ενέκρινα το πλάνο',
  'ledger.declined': 'Ζήτησα αλλαγές στο πλάνο: {feedback}',
  'ledger.goingOn': 'Συνεχίζω: {topic}',
  'ledger.morePractice': 'Ζήτησα περισσότερη εξάσκηση: {topic}',
  'ledger.started': 'Διάλεξα τι ακολουθεί: {topic}',
  'ledger.reopened': 'Ξανάπιασα μια ενότητα: {topic}',
  'ledger.markedKnown': 'Το σημείωσα ως γνωστό: {topic}',
  'ledger.notSure': 'Εδώ έχω ακόμα αμφιβολίες: {line}',
  'ledger.knownLine': 'Αυτό το ξέρω: {line}',
  'ledger.clearedUp': 'Το σημείωσα ως ξεκαθαρισμένο: {idea}',
  'ledger.review': 'Ζήτησα επανάληψη: {topics}',
  'notice.saveFailed':
    'Η πρόοδος του μαθήματος δεν αποθηκεύτηκε. Κρατιέται σε αυτή την καρτέλα και θα ξαναδοκιμαστεί με την επόμενη αλλαγή.',
};

export default messages;
