import type { Translation } from '@/lib/i18n/catalogue';
import type en from '@/modules/tutor/sample/words/en';

// Brazil stands where the others have Australia: the reader's own winter makes the point.
const ptBR: Translation<typeof en> = {
  'open.about':
    'Esta é uma aula de demonstração. A minha parte foi escrita com antecedência, então você responde escolhendo uma resposta. O plano, o quiz e as estimativas funcionam como em uma aula de verdade.',
  'open.question':
    'A pergunta é esta: **por que faz mais calor no verão do que no inverno?** Escolha o que você pensa de verdade. Uma ideia errada é um bom ponto de partida.',
  'reply.distance': 'No verão a Terra está mais perto do Sol.',
  'reply.tilt': 'É porque a Terra é inclinada.',
  'reply.unsure': 'Não tenho certeza.',

  'plan.distance':
    'Muita gente diria o mesmo, e faz sentido: perto do fogo a gente sente mais calor. Vamos testar. Aqui está um plano curto que começa por essa ideia.',
  'plan.tilt':
    'A inclinação é o lugar certo para olhar. O mais difícil é o que a inclinação faz, então o plano começa por aí.',
  'plan.unsure':
    'Tudo bem. Quase todo mundo ouviu uma resposta um dia e nunca precisou conferir. Aqui está um plano curto.',
  'plan.change': 'Em uma aula de verdade você pode mudar o plano antes de aprovar.',
  'plan.goal': 'Saber explicar por que existem estações',
  'plan.warm': 'O que deixa o verão quente',
  'plan.warm.distance': 'Conferir se a distância até o Sol pode explicar as estações',
  'plan.warm.height': 'Explicar como a altura do Sol muda o quanto ele aquece o chão',
  'plan.days': 'Dias longos e dias curtos',
  'plan.days.why': 'Explicar por que os dias de verão são mais longos que os de inverno',
  'plan.world': 'As estações pelo mundo',
  'plan.world.equator': 'Explicar por que quase não há estações na linha do equador',
  'start.distance': 'Você disse que no verão a Terra está mais perto do Sol.',
  'start.tilt': 'Você disse que as estações vêm da inclinação da Terra.',
  'start.unsure': 'Você disse que não tinha certeza.',

  'test.distance': 'Vamos testar a sua ideia.',
  'test.unsure':
    'Vamos começar pela ideia que quase todo mundo tem: a de que no verão a Terra está mais perto do Sol.',
  'test.australia':
    'Quando é verão na Itália, é inverno no Brasil. Os dois estão na mesma Terra, então estão mais ou menos à mesma distância do Sol. O que isso diz para você?',
  'reply.cannot': 'Então não pode ser a distância. Seria verão nos dois ao mesmo tempo.',
  'reply.leans': 'Talvez a metade em que é verão se incline mais para perto do Sol.',
  'reply.lost': 'Ainda não vejo o problema.',

  'test.tilt':
    'Em dezembro a metade sul da Terra se inclina para o lado do Sol, e em junho para o lado oposto. Como é que se inclinar para o Sol deixa essa metade mais quente?',
  'reply.closer': 'Essa metade fica um pouco mais perto do Sol.',
  'reply.higher': 'O Sol sobe mais alto, então a luz chega mais direta.',
  'reply.only': 'Só lembro que é a inclinação.',

  'seen.says':
    'Isso mesmo. A distância aqueceria a Terra inteira de uma vez, então não pode ser ela que faz o verão. Aliás, a Terra fica mais perto do Sol no começo de janeiro, em pleno inverno italiano.',
  'seen.note': 'Você viu que, com a distância, seria verão na Itália e no Brasil ao mesmo tempo.',
  'closer.says':
    'É uma ideia esperta, e muito comum. Mas a inclinação aproxima essa metade só alguns milhares de quilômetros, e o Sol está a cerca de 150 milhões de quilômetros. A diferença é pequena demais para sentir. Aliás, a Terra fica mais perto do Sol no começo de janeiro, em pleno inverno italiano.',
  'closer.idea':
    'Você achava que a metade em que é verão é mais quente porque se inclina mais para perto do Sol.',
  'lost.says':
    'Vamos com calma. Se estar mais perto fizesse o verão, a Terra inteira se aproximaria junto, e seria verão para todo mundo ao mesmo tempo. Mas no Brasil é inverno enquanto na Itália é verão. Então alguma outra coisa tem que ser diferente entre as duas metades.',
  'higher.says':
    'Sim, e essa é a parte que quase todo mundo deixa passar. A distância quase não importa: a Terra fica mais perto do Sol no começo de janeiro, em pleno inverno italiano.',
  'higher.note': 'Você explicou que, com o Sol mais alto, a luz chega mais direta.',
  'only.says': 'É um bom começo. A inclinação importa porque muda o quanto o Sol sobe no céu.',

  'lamp.question':
    'Agora tente isto. Aponte uma lanterna pequena direto para uma mesa e depois incline a lanterna, para a luz chegar de lado. É a mesma lanterna. O que acontece com a mancha de luz?',
  'reply.spreads': 'Ela se espalha, então cada ponto recebe menos luz.',
  'reply.same': 'Ela só muda de lugar. A luz continua igualmente forte.',
  'spreads.says':
    'Exato. O Sol alto do verão é a lanterna apontada direto para baixo. O Sol baixo do inverno é a lanterna inclinada: a mesma luz, espalhada por mais chão.',
  'spreads.note': 'Você descobriu que a luz inclinada se espalha por mais chão.',
  'same.says':
    'Olhe a forma da mancha. Com a lanterna reta, é um círculo pequeno. Inclinada, ela se estica em um oval comprido. A mesma luz agora cobre mais mesa, então cada ponto recebe menos. O Sol baixo do inverno faz isso com o chão.',
  'same.note': 'Você esperava que a luz inclinada fosse tão forte quanto a que vem direto de cima.',

  'quiz.intro':
    'Além disso, os dias de verão são mais longos, então o chão tem mais tempo para esquentar. Agora, duas perguntas sem a minha ajuda.',
  'quiz.tilt':
    'Imagine que a Terra não fosse nem um pouco inclinada. O que aconteceria com as estações?',
  'quiz.tilt.stronger': 'Seriam mais marcadas',
  'quiz.tilt.none': 'Quase não existiriam',
  'quiz.tilt.same': 'Nada mudaria',
  'quiz.tilt.why':
    'O Sol subiria até a mesma altura todos os dias do ano, então cada lugar ficaria mais ou menos igual o ano todo.',
  'quiz.january':
    'A Terra fica mais perto do Sol no começo de janeiro. Por que, então, faz frio na Itália nessa época?',
  'quiz.january.low': 'O Sol fica baixo e os dias são curtos',
  'quiz.january.late': 'O calor leva seis meses para chegar',
  'quiz.january.away': 'A Itália fica virada para o lado oposto ao Sol o dia todo',
  'quiz.january.why':
    'Estar um pouco mais perto faz pouca diferença. Um Sol baixo e dias curtos pesam muito mais.',

  'estimate.both': 'As duas certas, e você fez sem a minha ajuda.',
  'estimate.one': 'Uma certa, e uma para rever. O cartão explica por quê.',
  'estimate.none': 'Eram difíceis. O cartão explica o porquê de cada uma.',
  'estimate.cleared': 'Também marquei como esclarecida a ideia de se inclinar mais para perto.',
  'estimate.now': 'Agora a minha estimativa para você neste tema é **{percent}**.',
  'estimate.ask':
    'É uma estimativa, e posso me enganar: você sabe coisas sobre o seu próprio entendimento que eu não vejo. Parece certa?',
  'reply.agree': 'Parece mais ou menos certa.',
  'reply.tooHigh': 'Parece alta demais.',
  'reply.tooLow': 'Parece baixa demais.',
  'reply.how': 'Como você chegou a esse número?',
  'how.says':
    'Cada resposta mexeu nela. Um acerto em um quiz sobe um pouco. Usar uma ideia em algo novo sobe mais. Uma resposta errada desce. No painel {hub} você pode abrir o tema, ver cada passo e corrigir quando quiser.',
  'how.ask': 'Então, parece certa?',

  'agree.on': 'Ótimo, então concordamos. Agora passaríamos para os dias longos e os dias curtos.',
  'agree.practice': 'Ótimo, então concordamos. Agora praticaríamos mais um pouco antes de seguir.',
  'lowered.says':
    'Anotado: agora está em {percent}. A sua segurança também conta, então praticaríamos mais antes de seguir.',
  'raised.says':
    'Anotado: agora está em {percent}. Logo eu conferiria com uma pergunta mais difícil, mas a sua palavra conta.',
  'end.says':
    'A demonstração termina aqui. Em uma aula de verdade você escreve as suas próprias respostas, escolhe qualquer assunto e pode adicionar as suas anotações.',

  'aside.estimate': 'Anotado: agora está em {percent}.',
  'aside.other': 'Anotado.',
  'aside.carryOn': 'Vamos continuar de onde paramos.',
};

export default ptBR;
