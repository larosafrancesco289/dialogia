import type { Translation } from '@/lib/i18n/catalogue';
import type en from '@/modules/tutor/sample/words/en';

const es: Translation<typeof en> = {
  'open.about':
    'Esta es una lección de prueba. Mi parte se escribió de antemano, así que respondes eligiendo una respuesta. El plan, el quiz y las estimaciones funcionan como en una lección de verdad.',
  'open.question':
    'Esta es la pregunta: **¿por qué hace más calor en verano que en invierno?** Elige lo que piensas de verdad. Una idea equivocada es un buen punto de partida.',
  'reply.distance': 'En verano la Tierra está más cerca del Sol.',
  'reply.tilt': 'Es porque la Tierra está inclinada.',
  'reply.unsure': 'No lo sé con certeza.',

  'plan.distance':
    'Mucha gente diría lo mismo, y tiene sentido: cerca del fuego se siente más calor. Vamos a ponerlo a prueba. Aquí tienes un plan breve que empieza por esa idea.',
  'plan.tilt':
    'La inclinación es el lugar correcto donde mirar. Lo más difícil es qué hace la inclinación, así que el plan empieza por ahí.',
  'plan.unsure':
    'No pasa nada. Casi todos oímos una respuesta alguna vez y nunca tuvimos que comprobarla. Aquí tienes un plan breve.',
  'plan.change': 'En una lección de verdad puedes cambiar el plan antes de aprobarlo.',
  'plan.goal': 'Saber explicar por qué hay estaciones',
  'plan.warm': 'Qué hace que el verano sea cálido',
  'plan.warm.distance': 'Comprobar si la distancia al Sol puede explicar las estaciones',
  'plan.warm.height': 'Explicar cómo la altura del Sol cambia cuánto calienta el suelo',
  'plan.days': 'Días largos y días cortos',
  'plan.days.why': 'Explicar por qué los días de verano son más largos que los de invierno',
  'plan.world': 'Las estaciones en el mundo',
  'plan.world.equator': 'Explicar por qué en el ecuador apenas hay estaciones',
  'start.distance': 'Dijiste que en verano la Tierra está más cerca del Sol.',
  'start.tilt': 'Dijiste que las estaciones vienen de la inclinación de la Tierra.',
  'start.unsure': 'Dijiste que no lo sabías con certeza.',

  'test.distance': 'Vamos a poner a prueba tu idea.',
  'test.unsure':
    'Empecemos por la idea que se le ocurre a casi todo el mundo: que en verano la Tierra está más cerca del Sol.',
  'test.australia':
    'Cuando es verano en Italia, es invierno en Australia. Las dos están en la misma Tierra, así que están más o menos a la misma distancia del Sol. ¿Qué te dice eso?',
  'reply.cannot': 'Entonces no puede ser la distancia. Sería verano en las dos a la vez.',
  'reply.leans': 'Quizá la mitad donde es verano se inclina más cerca del Sol.',
  'reply.lost': 'Todavía no veo el problema.',

  'test.tilt':
    'En junio la mitad norte de la Tierra se inclina hacia el Sol, y en diciembre hacia el lado contrario. ¿Cómo hace que esté más caliente el inclinarse hacia el Sol?',
  'reply.closer': 'Esa mitad queda un poco más cerca del Sol.',
  'reply.higher': 'El Sol sube más, así que su luz llega más directa.',
  'reply.only': 'Solo recuerdo que es la inclinación.',

  'seen.says':
    'Exacto. La distancia calentaría toda la Tierra a la vez, así que no puede ser lo que hace el verano. De hecho, la Tierra está más cerca del Sol a principios de enero, en pleno invierno italiano.',
  'seen.note':
    'Viste que, si fuera por la distancia, sería verano en Italia y en Australia al mismo tiempo.',
  'closer.says':
    'Es una idea ingeniosa, y muy común. Pero inclinarse acerca esa mitad solo unos miles de kilómetros, y el Sol está a unos 150 millones de kilómetros. La diferencia es demasiado pequeña para notarla. De hecho, la Tierra está más cerca del Sol a principios de enero, en pleno invierno italiano.',
  'closer.idea':
    'Pensabas que la mitad donde es verano está más caliente porque se inclina más cerca del Sol.',
  'lost.says':
    'Vamos despacio. Si estar más cerca hiciera el verano, toda la Tierra se acercaría a la vez y sería verano para todos al mismo tiempo. Pero en Australia es invierno mientras en Italia es verano. Así que tiene que haber algo más que sea distinto entre las dos mitades.',
  'higher.says':
    'Sí, y es la parte que casi todo el mundo pasa por alto. La distancia apenas importa: la Tierra está más cerca del Sol a principios de enero, en pleno invierno italiano.',
  'higher.note': 'Explicaste que, con el Sol más alto, la luz llega más directa.',
  'only.says':
    'Es un buen comienzo. La inclinación importa porque cambia cuánto sube el Sol en el cielo.',

  'lamp.question':
    'Ahora prueba esto. Apunta una lámpara pequeña directamente hacia una mesa y luego inclínala para que la luz llegue de lado. Es la misma lámpara. ¿Qué le pasa a la mancha de luz?',
  'reply.spreads': 'Se extiende, así que cada punto recibe menos luz.',
  'reply.same': 'Solo se mueve. La luz es igual de fuerte.',
  'spreads.says':
    'Exacto. El Sol alto del verano es la lámpara que apunta recta. El Sol bajo del invierno es la lámpara inclinada: la misma luz, repartida sobre más suelo.',
  'spreads.note': 'Descubriste que la luz inclinada se reparte sobre más suelo.',
  'same.says':
    'Fíjate en la forma de la mancha. Con la lámpara recta es un círculo pequeño. Inclinada, se estira en un óvalo largo. La misma luz cubre ahora más mesa, así que cada punto recibe menos. El Sol bajo del invierno hace lo mismo con el suelo.',
  'same.note': 'Esperabas que la luz inclinada fuera tan fuerte como la que llega desde arriba.',

  'quiz.intro':
    'Además, los días de verano son más largos, así que el suelo tiene más tiempo para calentarse. Ahora, dos preguntas sin mi ayuda.',
  'quiz.tilt':
    'Imagina que la Tierra no estuviera nada inclinada. ¿Qué pasaría con las estaciones?',
  'quiz.tilt.stronger': 'Serían más marcadas',
  'quiz.tilt.none': 'Casi no habría',
  'quiz.tilt.same': 'No cambiaría nada',
  'quiz.tilt.why':
    'El Sol subiría a la misma altura todos los días del año, así que cada lugar seguiría más o menos igual todo el año.',
  'quiz.january':
    'La Tierra está más cerca del Sol a principios de enero. ¿Por qué hace frío en Italia entonces?',
  'quiz.january.low': 'El Sol se queda bajo y los días son cortos',
  'quiz.january.late': 'El calor tarda seis meses en llegar',
  'quiz.january.away': 'Italia mira hacia el lado contrario al Sol todo el día',
  'quiz.january.why':
    'Estar un poco más cerca cambia poco. Un Sol bajo y días cortos importan mucho más.',

  'estimate.both': 'Las dos bien, y las hiciste sin mi ayuda.',
  'estimate.one': 'Una bien, y otra para repasar. La tarjeta dice por qué.',
  'estimate.none': 'Eran difíciles. La tarjeta dice el porqué de cada una.',
  'estimate.cleared': 'También he marcado como aclarada la idea de inclinarse más cerca.',
  'estimate.now': 'Ahora te calculo un **{percent}** en este tema.',
  'estimate.ask':
    'Es una estimación, y puedo equivocarme: tú sabes cosas sobre lo que entiendes que yo no veo. ¿Te parece bien?',
  'reply.agree': 'Me parece más o menos bien.',
  'reply.tooHigh': 'Me parece demasiado alta.',
  'reply.tooLow': 'Me parece demasiado baja.',
  'reply.how': '¿Cómo llegaste a ese número?',
  'how.says':
    'Cada respuesta la movió. Un acierto en un quiz la sube un poco. Usar una idea en algo nuevo la sube más. Una respuesta equivocada la baja. En el panel {hub} puedes abrir el tema, ver cada paso y corregirla cuando quieras.',
  'how.ask': 'Entonces, ¿te parece bien?',

  'agree.on': 'Bien, entonces coincidimos. Ahora pasaríamos a los días largos y los días cortos.',
  'agree.practice': 'Bien, entonces coincidimos. Ahora practicaríamos un poco más antes de seguir.',
  'lowered.says':
    'Anotado: ahora está en {percent}. También cuenta la seguridad que sientes, así que practicaríamos más antes de seguir.',
  'raised.says':
    'Anotado: ahora está en {percent}. Pronto lo comprobaría con una pregunta más difícil, pero tu palabra cuenta.',
  'end.says':
    'Aquí termina la lección de prueba. En una lección de verdad escribes tus propias respuestas, eliges cualquier materia y puedes añadir tus apuntes.',

  'aside.estimate': 'Anotado: ahora está en {percent}.',
  'aside.other': 'Anotado.',
  'aside.carryOn': 'Sigamos donde estábamos.',
};

export default es;
