import type { Translation } from '@/lib/i18n/catalogue';
import type en from '@/modules/tutor/sample/words/en';

const it: Translation<typeof en> = {
  'open.about':
    'Questa è una lezione di prova. La mia parte è stata scritta in anticipo, quindi rispondi scegliendo una risposta. Il piano, il quiz e le stime funzionano come in una vera lezione.',
  'open.question':
    'Ecco la domanda: **perché d’estate fa più caldo che d’inverno?** Scegli quello che pensi davvero. Un’idea sbagliata è un buon punto di partenza.',
  'reply.distance': 'D’estate la Terra è più vicina al Sole.',
  'reply.tilt': 'Perché la Terra è inclinata.',
  'reply.unsure': 'Non ne ho la certezza.',

  'plan.distance':
    'Molti direbbero la stessa cosa, e ha senso: vicino al fuoco fa più caldo. Mettiamola alla prova. Ecco un piano breve che parte proprio da questa idea.',
  'plan.tilt':
    'L’inclinazione è il posto giusto dove guardare. La parte più difficile è che cosa fa l’inclinazione, quindi il piano parte da lì.',
  'plan.unsure':
    'Va bene così. Quasi tutti abbiamo sentito una risposta una volta, senza mai doverla verificare. Ecco un piano breve.',
  'plan.change': 'In una vera lezione puoi cambiare il piano prima di approvarlo.',
  'plan.goal': 'Saper spiegare perché ci sono le stagioni',
  'plan.warm': 'Che cosa rende calda l’estate',
  'plan.warm.distance': 'Verificare se la distanza dal Sole può spiegare le stagioni',
  'plan.warm.height': 'Spiegare come l’altezza del Sole cambia quanto si scalda il suolo',
  'plan.days': 'Giorni lunghi e giorni corti',
  'plan.days.why': 'Spiegare perché i giorni d’estate sono più lunghi di quelli d’inverno',
  'plan.world': 'Le stagioni nel mondo',
  'plan.world.equator': 'Spiegare perché all’equatore quasi non ci sono stagioni',
  'start.distance': 'Hai detto che d’estate la Terra è più vicina al Sole.',
  'start.tilt': 'Hai detto che le stagioni dipendono dall’inclinazione della Terra.',
  'start.unsure': 'Hai detto di non averne la certezza.',

  'test.distance': 'Mettiamo alla prova la tua idea.',
  'test.unsure':
    'Partiamo dall’idea che viene in mente a quasi tutti: che d’estate la Terra sia più vicina al Sole.',
  'test.australia':
    'Quando in Italia è estate, in Australia è inverno. Sono sulla stessa Terra, quindi sono più o meno alla stessa distanza dal Sole. Che cosa ti dice questo?',
  'reply.cannot': 'Allora non può essere la distanza. Sarebbe estate per tutti e due insieme.',
  'reply.leans': 'Forse la metà in cui è estate si inclina più vicino al Sole.',
  'reply.lost': 'Non vedo ancora il problema.',

  'test.tilt':
    'A giugno la metà nord della Terra è inclinata verso il Sole, a dicembre dalla parte opposta. In che modo essere inclinata verso il Sole la rende più calda?',
  'reply.closer': 'Quella metà finisce un po’ più vicina al Sole.',
  'reply.higher': 'Il Sole sale più in alto, quindi la sua luce arriva più diretta.',
  'reply.only': 'Ricordo solo che è l’inclinazione.',

  'seen.says':
    'Giusto. La distanza scalderebbe tutta la Terra insieme, quindi non può essere lei a fare l’estate. Anzi, la Terra è più vicina al Sole all’inizio di gennaio, in pieno inverno italiano.',
  'seen.note':
    'Hai visto che con la distanza sarebbe estate in Italia e in Australia nello stesso momento.',
  'closer.says':
    'È un’idea ingegnosa, e molto diffusa. Ma l’inclinazione avvicina quella metà solo di qualche migliaio di chilometri, e il Sole è a circa 150 milioni di chilometri. La differenza è troppo piccola per sentirla. Anzi, la Terra è più vicina al Sole all’inizio di gennaio, in pieno inverno italiano.',
  'closer.idea':
    'Pensavi che la metà in cui è estate fosse più calda perché si inclina più vicino al Sole.',
  'lost.says':
    'Andiamo con calma. Se fosse la vicinanza a fare l’estate, tutta la Terra si avvicinerebbe insieme e sarebbe estate per tutti nello stesso momento. Ma in Australia è inverno mentre in Italia è estate. Quindi tra le due metà dev’esserci qualcos’altro di diverso.',
  'higher.says':
    'Sì, ed è la parte che sfugge a quasi tutti. La distanza conta pochissimo: la Terra è più vicina al Sole all’inizio di gennaio, in pieno inverno italiano.',
  'higher.note': 'Hai spiegato che quando il Sole è più alto la sua luce arriva più diretta.',
  'only.says':
    'È un buon inizio. L’inclinazione conta perché cambia quanto in alto sale il Sole nel cielo.',

  'lamp.question':
    'Ora prova così. Punta una piccola lampada dritta su un tavolo, poi inclinala in modo che la luce arrivi di sbieco. La lampada è la stessa. Che cosa succede alla macchia di luce?',
  'reply.spreads': 'Si allarga, quindi ogni punto riceve meno luce.',
  'reply.same': 'Si sposta soltanto. La luce è forte uguale.',
  'spreads.says':
    'Esatto. Il Sole alto dell’estate è la lampada puntata dritta. Il Sole basso dell’inverno è la lampada di sbieco: la stessa luce, sparsa su più terreno.',
  'spreads.note': 'Hai capito che la luce di sbieco si sparge su più terreno.',
  'same.says':
    'Guarda la forma della macchia. Con la lampada dritta è un piccolo cerchio. Di sbieco si allunga in un ovale. La stessa luce ora copre più tavolo, quindi ogni punto ne riceve meno. Il Sole basso dell’inverno fa la stessa cosa con il terreno.',
  'same.note': 'Ti aspettavi che la luce di sbieco fosse forte come quella che arriva dall’alto.',

  'quiz.intro':
    'In più, d’estate i giorni sono più lunghi, quindi il suolo ha più tempo per scaldarsi. Ora due domande, senza il mio aiuto.',
  'quiz.tilt':
    'Immagina che la Terra non sia per niente inclinata. Che cosa succederebbe alle stagioni?',
  'quiz.tilt.stronger': 'Sarebbero più marcate',
  'quiz.tilt.none': 'Quasi non ce ne sarebbero',
  'quiz.tilt.same': 'Non cambierebbe niente',
  'quiz.tilt.why':
    'Il Sole salirebbe alla stessa altezza ogni giorno dell’anno, quindi in ogni luogo il clima resterebbe più o meno uguale tutto l’anno.',
  'quiz.january':
    'La Terra è più vicina al Sole all’inizio di gennaio. Perché allora in Italia fa freddo?',
  'quiz.january.low': 'Il Sole resta basso e i giorni sono corti',
  'quiz.january.late': 'Il calore ci mette sei mesi ad arrivare',
  'quiz.january.away': 'L’Italia è girata dalla parte opposta al Sole tutto il giorno',
  'quiz.january.why':
    'Essere un po’ più vicini cambia poco. Un Sole basso e giorni corti contano molto di più.',

  'estimate.both': 'Tutte e due giuste, e le hai fatte senza il mio aiuto.',
  'estimate.one': 'Una giusta, e una da rivedere. La scheda spiega perché.',
  'estimate.none': 'Erano difficili. La scheda spiega il perché di ognuna.',
  'estimate.cleared': 'Ho anche segnato come chiarita l’idea dell’inclinarsi più vicino.',
  'estimate.now': 'Ora la mia stima per te su questo argomento è **{percent}**.',
  'estimate.ask':
    'È una stima, e posso sbagliarmi: tu di quello che hai capito sai cose che io non vedo. Ti sembra giusta?',
  'reply.agree': 'Mi sembra più o meno giusta.',
  'reply.tooHigh': 'Mi sembra troppo alta.',
  'reply.tooLow': 'Mi sembra troppo bassa.',
  'reply.how': 'Come sei arrivato a quel numero?',
  'how.says':
    'Ogni risposta l’ha spostata. Una risposta giusta in un quiz la alza un po’. Usare un’idea su qualcosa di nuovo la alza di più. Una risposta sbagliata la abbassa. Nel pannello {hub} puoi aprire l’argomento, vedere ogni passo e correggerla quando vuoi.',
  'how.ask': 'Allora, ti sembra giusta?',

  'agree.on': 'Bene, allora siamo d’accordo. Adesso passeremmo ai giorni lunghi e ai giorni corti.',
  'agree.practice':
    'Bene, allora siamo d’accordo. Adesso faremmo ancora un po’ di esercizio prima di andare avanti.',
  'lowered.says':
    'Segnato: ora è {percent}. Conta anche la sicurezza che senti, quindi faremmo altro esercizio prima di andare avanti.',
  'raised.says':
    'Segnato: ora è {percent}. Presto lo verificherei con una domanda più difficile, ma la tua parola conta.',
  'end.says':
    'La lezione di prova finisce qui. In una vera lezione scrivi le risposte con parole tue, scegli la materia che vuoi e puoi aggiungere i tuoi appunti.',

  'aside.estimate': 'Segnato: ora è {percent}.',
  'aside.other': 'Segnato.',
  'aside.carryOn': 'Riprendiamo da dove eravamo.',
};

export default it;
