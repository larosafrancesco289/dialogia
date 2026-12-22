import type { Translation } from '@/lib/i18n/catalogue';
import type en from '@/modules/tutor/sample/words/en';

const fr: Translation<typeof en> = {
  'open.about':
    'Voici une leçon d’essai. Ma part a été écrite à l’avance, alors tu réponds en choisissant une réponse. Le plan, le quiz et les estimations marchent comme dans une vraie leçon.',
  'open.question':
    'Voici la question : **pourquoi fait-il plus chaud en été qu’en hiver ?** Choisis ce que tu penses vraiment. Une idée fausse est un bon point de départ.',
  'reply.distance': 'La Terre est plus près du Soleil en été.',
  'reply.tilt': 'C’est parce que la Terre est inclinée.',
  'reply.unsure': 'Je n’en ai pas la certitude.',

  'plan.distance':
    'Beaucoup de gens diraient pareil, et ça se comprend : près du feu, on a plus chaud. Mettons cette idée à l’épreuve. Voici un plan court qui part de là.',
  'plan.tilt':
    'L’inclinaison, c’est bien là qu’il faut regarder. Le plus difficile est de dire ce qu’elle fait, alors le plan commence par là.',
  'plan.unsure':
    'Pas de souci. La plupart d’entre nous ont entendu une réponse un jour, sans jamais avoir à la vérifier. Voici un plan court.',
  'plan.change': 'Dans une vraie leçon, tu peux changer le plan avant de l’approuver.',
  'plan.goal': 'Savoir expliquer pourquoi il y a des saisons',
  'plan.warm': 'Ce qui rend l’été chaud',
  'plan.warm.distance': 'Vérifier si la distance au Soleil peut expliquer les saisons',
  'plan.warm.height': 'Expliquer comment la hauteur du Soleil change la chaleur que reçoit le sol',
  'plan.days': 'Jours longs et jours courts',
  'plan.days.why': 'Expliquer pourquoi les jours d’été sont plus longs que ceux d’hiver',
  'plan.world': 'Les saisons dans le monde',
  'plan.world.equator': 'Expliquer pourquoi il n’y a presque pas de saisons à l’équateur',
  'start.distance': 'Tu as dit que la Terre est plus près du Soleil en été.',
  'start.tilt': 'Tu as dit que les saisons viennent de l’inclinaison de la Terre.',
  'start.unsure': 'Tu as dit ne pas en avoir la certitude.',

  'test.distance': 'Mettons ton idée à l’épreuve.',
  'test.unsure':
    'Partons de l’idée qui vient à presque tout le monde : la Terre serait plus près du Soleil en été.',
  'test.australia':
    'Quand c’est l’été en Italie, c’est l’hiver en Australie. Les deux sont sur la même Terre, donc à peu près à la même distance du Soleil. Qu’est-ce que cela te dit ?',
  'reply.cannot':
    'Alors ça ne peut pas être la distance. Ce serait l’été aux deux endroits à la fois.',
  'reply.leans': 'Peut-être que la moitié où c’est l’été se penche plus près du Soleil.',
  'reply.lost': 'Je ne vois pas encore le problème.',

  'test.tilt':
    'En juin, la moitié nord de la Terre penche vers le Soleil, et en décembre elle penche de l’autre côté. En quoi le fait de pencher vers le Soleil la rend-il plus chaude ?',
  'reply.closer': 'Cette moitié se retrouve un peu plus près du Soleil.',
  'reply.higher': 'Le Soleil monte plus haut, donc sa lumière arrive plus directement.',
  'reply.only': 'Je me souviens seulement que c’est l’inclinaison.',

  'seen.says':
    'Exact. La distance réchaufferait toute la Terre en même temps, donc ce n’est pas elle qui fait l’été. D’ailleurs, la Terre est au plus près du Soleil début janvier, en plein hiver italien.',
  'seen.note':
    'Tu as vu qu’avec la distance, ce serait l’été en Italie et en Australie en même temps.',
  'closer.says':
    'C’est une idée astucieuse, et très répandue. Mais pencher ne rapproche cette moitié que de quelques milliers de kilomètres, et le Soleil est à environ 150 millions de kilomètres. La différence est bien trop petite pour se sentir. D’ailleurs, la Terre est au plus près du Soleil début janvier, en plein hiver italien.',
  'closer.idea':
    'Tu pensais que la moitié où c’est l’été est plus chaude parce qu’elle se penche plus près du Soleil.',
  'lost.says':
    'Allons-y doucement. Si être plus près faisait l’été, toute la Terre se rapprocherait en même temps, et ce serait l’été partout à la fois. Or c’est l’hiver en Australie pendant que c’est l’été en Italie. Il y a donc autre chose de différent entre les deux moitiés.',
  'higher.says':
    'Oui, et c’est ce qui échappe à presque tout le monde. La distance compte à peine : la Terre est au plus près du Soleil début janvier, en plein hiver italien.',
  'higher.note': 'Tu as expliqué que la lumière d’un Soleil plus haut arrive plus directement.',
  'only.says':
    'C’est un bon début. L’inclinaison compte parce qu’elle change la hauteur à laquelle le Soleil monte dans le ciel.',

  'lamp.question':
    'Maintenant, essaie ceci. Éclaire une table avec une petite lampe tenue bien droite, puis penche-la pour que la lumière arrive de biais. C’est la même lampe. Que devient la tache de lumière ?',
  'reply.spreads': 'Elle s’étale, donc chaque endroit reçoit moins de lumière.',
  'reply.same': 'Elle se déplace, c’est tout. La lumière est aussi forte.',
  'spreads.says':
    'Exactement. Le Soleil haut de l’été, c’est la lampe tenue bien droite. Le Soleil bas de l’hiver, c’est la lampe penchée : la même lumière, étalée sur plus de sol.',
  'spreads.note': 'Tu as trouvé que la lumière qui arrive de biais s’étale sur plus de sol.',
  'same.says':
    'Regarde la forme de la tache. Avec la lampe droite, c’est un petit cercle. De biais, elle s’étire en un long ovale. La même lumière couvre maintenant plus de table, donc chaque endroit en reçoit moins. Le Soleil bas de l’hiver fait la même chose avec le sol.',
  'same.note':
    'Tu t’attendais à ce que la lumière de biais soit aussi forte que celle qui vient d’en haut.',

  'quiz.intro':
    'En plus, les jours d’été sont plus longs, donc le sol a plus de temps pour se réchauffer. Maintenant, deux questions, sans mon aide.',
  'quiz.tilt': 'Imagine que la Terre ne soit pas du tout inclinée. Que deviendraient les saisons ?',
  'quiz.tilt.stronger': 'Elles seraient plus marquées',
  'quiz.tilt.none': 'Il n’y en aurait presque plus',
  'quiz.tilt.same': 'Rien ne changerait',
  'quiz.tilt.why':
    'Le Soleil monterait à la même hauteur chaque jour de l’année, donc chaque endroit garderait à peu près le même temps toute l’année.',
  'quiz.january':
    'La Terre est au plus près du Soleil début janvier. Pourquoi fait-il quand même froid en Italie à ce moment-là ?',
  'quiz.january.low': 'Le Soleil reste bas et les jours sont courts',
  'quiz.january.late': 'La chaleur met six mois à arriver',
  'quiz.january.away': 'L’Italie tourne le dos au Soleil toute la journée',
  'quiz.january.why':
    'Être un peu plus près ne change pas grand-chose. Un Soleil bas et des jours courts comptent bien plus.',

  'estimate.both': 'Les deux sont justes, et tu les as faites sans mon aide.',
  'estimate.one': 'Une juste, et une à revoir. La carte dit pourquoi.',
  'estimate.none': 'Elles étaient difficiles. La carte dit pourquoi pour chacune.',
  'estimate.cleared': 'J’ai aussi noté comme éclaircie l’idée de se pencher plus près.',
  'estimate.now': 'Je t’estime maintenant à **{percent}** sur ce sujet.',
  'estimate.ask':
    'C’est une estimation, et je peux me tromper : tu sais sur ta propre compréhension des choses que je ne vois pas. Est-ce qu’elle te paraît juste ?',
  'reply.agree': 'Elle me paraît à peu près juste.',
  'reply.tooHigh': 'Elle me paraît trop haute.',
  'reply.tooLow': 'Elle me paraît trop basse.',
  'reply.how': 'D’où vient ce chiffre ?',
  'how.says':
    'Chaque réponse l’a fait bouger. Une bonne réponse à un quiz la monte un peu. Appliquer une idée à quelque chose de nouveau la monte davantage. Une mauvaise réponse la baisse. Dans le panneau {hub}, tu peux ouvrir le sujet, voir chaque étape et la corriger quand tu veux.',
  'how.ask': 'Alors, est-ce qu’elle te paraît juste ?',

  'agree.on':
    'Bien, alors nous sommes d’accord. Ensuite, nous passerions aux jours longs et aux jours courts.',
  'agree.practice':
    'Bien, alors nous sommes d’accord. Ensuite, nous ferions encore un peu d’exercice avant de continuer.',
  'lowered.says':
    'C’est noté : elle est à {percent} maintenant. Ta propre assurance compte aussi, alors nous ferions plus d’exercice avant de continuer.',
  'raised.says':
    'C’est noté : elle est à {percent} maintenant. Je vérifierais bientôt avec une question plus difficile, mais ta parole compte.',
  'end.says':
    'La leçon d’essai s’arrête ici. Dans une vraie leçon, tu écris tes propres réponses, tu choisis le sujet que tu veux, et tu peux ajouter tes notes.',

  'aside.estimate': 'C’est noté : elle est à {percent} maintenant.',
  'aside.other': 'C’est noté.',
  'aside.carryOn': 'Reprenons où nous en étions.',
};

export default fr;
