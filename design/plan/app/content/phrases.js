// Short messages in English with the same words in Spanish, for a job or an office. Written for Seymour, not by a certified translator.
// {name}, {phone}, {what} and {when} are filled in by the tool.
export const TWO = {
  job: {
    'Ask about a job': ['Hello. My name is {name}. I am interested in the {what} job. Is it still open? I can start {when}. My phone number is {phone}. Thank you.', 'Hola. Me llamo {name}. Me interesa el trabajo de {what}. ¿Todavía está disponible? Puedo empezar {when}. Mi número de teléfono es {phone}. Gracias.'],
    'Ask about pay and hours': ['Hello. This is {name}. Before I accept the {what} job, please tell me in writing: the pay for each hour, the days and hours, when I will be paid, and who pays for uniforms and tools. Thank you.', 'Hola. Soy {name}. Antes de aceptar el trabajo de {what}, dígame por escrito, por favor: cuánto pagan por hora, los días y las horas, cuándo me pagan y quién paga los uniformes y las herramientas. Gracias.'],
    'Ask to speak in Spanish': ['Hello. This is {name}, about the {what} job. I speak Spanish and some English. Could someone who speaks Spanish be at the interview, or may I bring a person to help? Thank you.', 'Hola. Soy {name}, por el trabajo de {what}. Hablo español y un poco de inglés. ¿Podría estar en la entrevista alguien que hable español, o puedo llevar a una persona que me ayude? Gracias.'],
    'Say thank you after an interview': ['Hello. This is {name}. Thank you for talking with me about the {what} job. I would like to work with you. My phone number is {phone}.', 'Hola. Soy {name}. Gracias por hablar conmigo sobre el trabajo de {what}. Me gustaría trabajar con ustedes. Mi número de teléfono es {phone}.'],
  },
  office: {
    'Ask for an interpreter': ['Hello. My name is {name}. I speak Spanish. I need an interpreter, please. It is about: {what}. My phone number is {phone}.', 'Hola. Me llamo {name}. Hablo español. Necesito un intérprete, por favor. Es sobre: {what}. Mi número de teléfono es {phone}.'],
    'Ask for a copy of a paper': ['Hello. My name is {name}. I need a copy of this paper: {what}. What do I need to bring, how much does it cost, and how long does it take? Thank you.', 'Hola. Me llamo {name}. Necesito una copia de este documento: {what}. ¿Qué tengo que traer, cuánto cuesta y cuánto tarda? Gracias.'],
    'Say you do not understand a letter': ['Hello. My name is {name}. I received a letter about {what}. I do not understand it. Please explain what I must do, and by what date. Do you have it in Spanish? Thank you.', 'Hola. Me llamo {name}. Recibí una carta sobre {what}. No la entiendo. Explíqueme, por favor, qué debo hacer y para qué fecha. ¿La tienen en español? Gracias.'],
  },
};
export const WHEN = { now: ['now', 'ahora'], 'next week': ['next week', 'la próxima semana'], 'in two weeks': ['in two weeks', 'en dos semanas'] };
/** Words printed on papers people carry between countries. */
export const PAPER_WORDS = [['Acta de nacimiento', 'Birth certificate'], ['Acta de matrimonio', 'Marriage certificate'], ['Acta de defunción', 'Death certificate'], ['Cédula or DNI', 'National ID card'], ['Licencia de conducir', "Driver's license"], ['Cartilla de vacunación', 'Vaccine record'], ['Título or diploma', 'Degree or diploma'], ['Boleta de calificaciones', 'Report card'], ['Apellidos', 'Last names'], ['Fecha de vencimiento', 'Expiration date'], ['Lugar de nacimiento', 'Place of birth']];
