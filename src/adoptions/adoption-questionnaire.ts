// Keep the questionnaire contract in sync with the other Gatarsis repository.
export const ADOPTION_TERMS_VERSION = '2026-12';

export type AdoptionAnswer = string | string[];
export type AdoptionAnswers = Record<string, AdoptionAnswer>;
type Option = readonly [value: string, label: string];

export interface AdoptionQuestion {
  key: string;
  label: string;
  kind: 'text' | 'textarea' | 'number' | 'radio' | 'multiple' | 'accept';
  options?: readonly Option[];
  optional?: boolean;
  limit?: number;
  help?: string;
  when?: (answers: AdoptionAnswers) => boolean;
  flag?: readonly string[];
}

const yesNo = [
  ['yes', 'Sí'],
  ['no', 'No'],
] as const;
const petProcedure = [
  ...yesNo,
  ['pending', 'Todavía no corresponde por edad o indicación veterinaria'],
] as const;
const pets = (a: AdoptionAnswers) => a['hasOtherPets'] === 'yes';
const hasCat = (a: AdoptionAnswers) => pets(a) && a['petSpecies']?.includes('cat');
const hasDog = (a: AdoptionAnswers) => pets(a) && a['petSpecies']?.includes('dog');
const hasOtherAnimal = (a: AdoptionAnswers) => pets(a) && a['petSpecies']?.includes('other');
const hasExterior = (a: AdoptionAnswers) =>
  ['protected', 'free'].includes(String(a['exteriorAccess']));

export const ADOPTION_STEPS: readonly (readonly AdoptionQuestion[])[] = [
  [
    { key: 'age', label: '¿Qué edad tenés?', kind: 'number' },
    { key: 'locality', label: '¿En qué localidad vivís?', kind: 'text', limit: 100 },
    { key: 'neighborhood', label: '¿En qué barrio vivís?', kind: 'text', limit: 100 },
    {
      key: 'primaryCaregiver',
      label: '¿Quién será el principal responsable del cuidado del gato?',
      kind: 'radio',
      options: [
        ['me', 'Yo'],
        ['shared', 'Yo junto con otro adulto del hogar'],
        ['other_adult', 'Otro adulto del hogar'],
        ['other', 'Otra situación'],
      ],
      help: 'El responsable principal deberá ser una persona adulta y participar del proceso de adopción.',
    },
    {
      key: 'caregiverContext',
      label: 'Contanos quién se hará cargo del cuidado y cómo participará de la adopción.',
      kind: 'textarea',
      when: (a) => ['other_adult', 'other'].includes(String(a['primaryCaregiver'])),
    },
  ],
  [
    {
      key: 'household',
      label: '¿Con quiénes convivís?',
      kind: 'radio',
      options: [
        ['alone', 'Vivo solo/a'],
        ['partner', 'Con mi pareja'],
        ['family', 'Con mi familia'],
        ['friends', 'Con amigos/as'],
        ['other', 'Otra situación'],
      ],
    },
    {
      key: 'householdContext',
      label: 'Contanos brevemente con quiénes convivís.',
      kind: 'textarea',
      when: (a) => a['household'] === 'other',
    },
    {
      key: 'hasChildren',
      label: '¿Hay niños o adolescentes en tu hogar?',
      kind: 'radio',
      options: yesNo,
    },
    {
      key: 'childrenAges',
      label: '¿Qué edades tienen?',
      kind: 'text',
      limit: 100,
      when: (a) => a['hasChildren'] === 'yes',
    },
    {
      key: 'householdAgrees',
      label: '¿Todas las personas del hogar están de acuerdo con la adopción?',
      kind: 'radio',
      options: yesNo,
      flag: ['no'],
    },
    {
      key: 'housingType',
      label: '¿Tu vivienda es propia, alquilada o estás en otra situación?',
      kind: 'radio',
      options: [
        ['owned', 'Propia'],
        ['rented', 'Alquilada'],
        ['other', 'Otra'],
      ],
    },
    {
      key: 'rentalAllowsPets',
      label: '¿Está permitida la tenencia de animales en la vivienda?',
      kind: 'radio',
      options: [...yesNo, ['unknown', 'Todavía no lo consulté']],
      when: (a) => a['housingType'] === 'rented',
      flag: ['no', 'unknown'],
    },
    {
      key: 'timeAlone',
      label: '¿Cuántas horas al día permanecería el gato solo habitualmente?',
      kind: 'radio',
      options: [
        ['under4', 'Menos de 4 horas'],
        ['4to8', 'Entre 4 y 8 horas'],
        ['8to12', 'Entre 8 y 12 horas'],
        ['over12', 'Más de 12 horas'],
        ['varies', 'Depende del día'],
      ],
    },
    {
      key: 'timeAloneContext',
      label: 'Si querés, contanos brevemente cómo varía tu rutina.',
      kind: 'textarea',
      optional: true,
      when: (a) => a['timeAlone'] === 'varies',
    },
    { key: 'hasOtherPets', label: '¿Tenés mascotas actualmente?', kind: 'radio', options: yesNo },
    {
      key: 'petSpecies',
      label: '¿Qué especies viven en tu hogar?',
      kind: 'multiple',
      when: pets,
      options: [
        ['cat', 'Gatos'],
        ['dog', 'Perros'],
        ['other', 'Otros animales'],
      ],
    },
    {
      key: 'petsDescription',
      label: '¿Cuántos animales tenés actualmente y de qué especies?',
      kind: 'textarea',
      when: pets,
      help: 'Podés contarnos también cómo son y qué edades tienen.',
    },
    {
      key: 'petsReaction',
      label: '¿Cómo suelen reaccionar tus mascotas ante la presencia de otros animales?',
      kind: 'textarea',
      when: pets,
    },
    {
      key: 'hasRegularVet',
      label: '¿Tus mascotas tienen veterinario/a de cabecera?',
      kind: 'radio',
      options: yesNo,
      when: pets,
    },
    {
      key: 'regularVetName',
      label: '¿Quién es su veterinario/a de cabecera?',
      kind: 'text',
      limit: 160,
      when: (a) => pets(a) && a['hasRegularVet'] === 'yes',
    },
    {
      key: 'catVaccination',
      label: '¿Tus gatos tienen al día la vacuna triple felina, según indicación veterinaria?',
      kind: 'radio',
      options: petProcedure,
      when: hasCat,
    },
    {
      key: 'dogVaccination',
      label: '¿Tus perros tienen al día las vacunas indicadas por su veterinario/a?',
      kind: 'radio',
      options: petProcedure,
      when: hasDog,
    },
    {
      key: 'otherVaccination',
      label: '¿Tus otros animales tienen al día las vacunas que corresponden a su especie?',
      kind: 'radio',
      options: [...petProcedure, ['not_applicable', 'No aplica a su especie']],
      when: hasOtherAnimal,
    },
    {
      key: 'petsNeutered',
      label: '¿Tus mascotas están castradas?',
      kind: 'radio',
      options: [...petProcedure, ['some', 'Algunas'], ['not_applicable', 'No aplica a su especie']],
      when: pets,
    },
    {
      key: 'catsExterior',
      label: '¿Tus gatos tienen acceso libre al exterior?',
      kind: 'radio',
      options: [...yesNo, ['protected', 'Únicamente a espacios exteriores protegidos']],
      when: hasCat,
      flag: ['yes'],
    },
    {
      key: 'petsFivFelvTestStatus',
      label: '¿Todos tus gatos cuentan con estudios de VIF y ViLeF?',
      kind: 'radio',
      options: [
        ['yes', 'Sí, todos'],
        ['some', 'Algunos'],
        ['no', 'No'],
        ['unknown', 'No lo sé'],
      ],
      when: hasCat,
    },
    {
      key: 'moving',
      label: 'En caso de mudarte, ¿contemplarías al gato dentro de tus planes de vivienda?',
      kind: 'radio',
      options: [...yesNo, ['unknown', 'No estoy seguro/a']],
      flag: ['no', 'unknown'],
    },
    {
      key: 'travelCaregiver',
      label: 'En caso de viajar, ¿quién se haría responsable de su cuidado?',
      kind: 'textarea',
    },
  ],
  [
    {
      key: 'willingToSupportAdaptation',
      label: '¿Estás dispuesto/a a acompañar el período de adaptación con paciencia y compromiso?',
      kind: 'radio',
      options: yesNo,
      flag: ['no'],
    },
    {
      key: 'adaptationResponse',
      label:
        'Si durante el período de adaptación el gato maúlla por las noches, araña muebles, se esconde o hace sus necesidades fuera de las piedritas, ¿cómo actuarías?',
      kind: 'textarea',
    },
    {
      key: 'adaptationSpace',
      label:
        '¿Contás con un espacio tranquilo y seguro donde el gato pueda permanecer durante sus primeros días de adaptación?',
      kind: 'radio',
      options: [...yesNo, ['can_prepare', 'Puedo acondicionar uno']],
      flag: ['no'],
    },
    {
      key: 'petIntroduction',
      label:
        '¿Cómo llevarías adelante la presentación y adaptación del nuevo integrante con tus mascotas actuales?',
      kind: 'textarea',
      when: pets,
    },
  ],
  [
    {
      key: 'occupation',
      label: '¿A qué te dedicás actualmente?',
      kind: 'text',
      limit: 160,
      help: 'Podés contarnos tu ocupación o situación actual.',
    },
    {
      key: 'canCoverRoutineCare',
      label:
        '¿Contás con recursos económicos que te permitan afrontar los gastos habituales de alimentación, higiene y atención veterinaria del gato?',
      kind: 'radio',
      options: yesNo,
      flag: ['no'],
    },
    {
      key: 'canCoverVetEmergency',
      label: '¿Podrías afrontar una emergencia veterinaria?',
      kind: 'radio',
      options: yesNo,
      flag: ['no'],
    },
    {
      key: 'foodPlan',
      label: '¿Qué tipo de alimentación tenés previsto ofrecerle al gato?',
      kind: 'textarea',
    },
    {
      key: 'commitsVetChecks',
      label:
        '¿Te comprometés a realizar controles veterinarios periódicos, incluso cuando el gato no presente síntomas de enfermedad?',
      kind: 'radio',
      options: yesNo,
      flag: ['no'],
    },
    {
      key: 'commitsVaccination',
      label:
        '¿Te comprometés a completar su plan de vacunación y desparasitación, siguiendo las indicaciones veterinarias, y a enviar los comprobantes correspondientes?',
      kind: 'radio',
      options: yesNo,
      flag: ['no'],
    },
    {
      key: 'commitsFivFelv',
      label:
        '¿Te comprometés a realizar los estudios de VIF (Virus de Inmunodeficiencia Felina) y ViLeF (Virus de Leucemia Felina) alrededor de los 6 meses de edad, o antes si corresponde por indicación veterinaria, y a enviar los resultados a Gatarsis?',
      kind: 'radio',
      options: yesNo,
      flag: ['no'],
      help: 'Estos estudios ayudan a conocer el estado de salud del gato y a orientar el cuidado de otros felinos convivientes.',
    },
    { key: 'hadPets', label: '¿Tuviste mascotas anteriormente?', kind: 'radio', options: yesNo },
    {
      key: 'previousPetsDeathContext',
      label:
        'Si alguna de tus mascotas falleció, ¿podrías contarnos brevemente cuál fue el motivo?',
      kind: 'textarea',
      when: (a) => a['hadPets'] === 'yes',
      help: 'Podés indicar que ninguna falleció o que desconocés el motivo.',
    },
    {
      key: 'hadRehomingOrLoss',
      label:
        '¿Alguna vez tuviste que dar en adopción a una mascota o atravesaste una situación de extravío?',
      kind: 'radio',
      options: yesNo,
    },
    {
      key: 'rehomingOrLossContext',
      label: '¿Podrías contarnos brevemente qué sucedió?',
      kind: 'textarea',
      when: (a) => a['hadRehomingOrLoss'] === 'yes',
    },
  ],
  [
    {
      key: 'dwelling',
      label: '¿En qué tipo de vivienda vivís?',
      kind: 'radio',
      options: [
        ['house', 'Casa'],
        ['apartment', 'Departamento'],
        ['other', 'Otra'],
      ],
    },
    {
      key: 'homeSpaces',
      label: '¿Con qué espacios cuenta tu vivienda?',
      kind: 'multiple',
      options: [
        ['yard', 'Patio'],
        ['balcony', 'Balcón'],
        ['terrace', 'Terraza'],
        ['garden', 'Jardín'],
        ['windows', 'Ventanas con acceso al exterior'],
        ['none', 'Ninguno de los anteriores'],
      ],
    },
    {
      key: 'exteriorAccess',
      label: '¿El gato tendrá acceso al exterior?',
      kind: 'radio',
      options: [
        ['no', 'No'],
        ['protected', 'Únicamente a espacios completamente protegidos'],
        ['free', 'Sí, tendrá acceso libre al exterior'],
      ],
      flag: ['free'],
    },
    {
      key: 'exteriorSafetyContext',
      label:
        'Describí cómo son los espacios exteriores y qué protecciones tienen o pensás instalar.',
      kind: 'textarea',
      when: hasExterior,
    },
    {
      key: 'homeSafetyStatus',
      label: '¿Tenés redes o protecciones en las aberturas y espacios que lo necesitan?',
      kind: 'radio',
      options: [
        ['protected', 'Sí, ya cuentan con protección'],
        ['will_install', 'Todavía no, pero me comprometo a instalarlas'],
        ['no', 'No'],
        ['not_applicable', 'No aplica porque no hay aberturas o balcones de riesgo'],
      ],
      flag: ['no'],
    },
    {
      key: 'willSendSafetyEvidence',
      label:
        '¿Estás dispuesto/a a enviar fotografías o videos de las medidas de seguridad de tu hogar antes de concretar la adopción?',
      kind: 'radio',
      options: yesNo,
      flag: ['no'],
    },
    {
      key: 'acceptsMandatoryNeutering',
      label: '¿Estás de acuerdo con la castración obligatoria?',
      kind: 'radio',
      options: yesNo,
      flag: ['no'],
    },
    {
      key: 'commitsNeuteringProof',
      label: '¿Te comprometés a enviar el comprobante de castración a Gatarsis?',
      kind: 'radio',
      options: yesNo,
      flag: ['no'],
    },
    {
      key: 'acceptsFollowUp',
      label:
        '¿Estás de acuerdo con realizar un seguimiento durante el primer año de adopción mediante fotografías, videos, mensajes o visitas previamente acordadas?',
      kind: 'radio',
      options: yesNo,
      flag: ['no'],
      help: 'El seguimiento nos permite acompañar la adaptación del gato, conocer su evolución y brindar orientación a la familia adoptante cuando lo necesite.',
    },
  ],
  [
    {
      key: 'adoptionMotivation',
      label: '¿Por qué querés adoptar un gato en este momento de tu vida?',
      kind: 'textarea',
    },
    {
      key: 'catMotivation',
      label: '¿Qué te llevó a elegir particularmente a este gatito?',
      kind: 'textarea',
    },
    {
      key: 'futureChanges',
      label:
        '¿Cómo integrarías al gato a tu vida si en el futuro atravesaras cambios familiares, laborales, económicos o personales?',
      kind: 'textarea',
    },
    {
      key: 'additionalContext',
      label:
        '¿Hay algo más que quieras contarnos sobre vos, tu familia o el hogar que podrías ofrecerle?',
      kind: 'textarea',
      optional: true,
    },
    {
      key: 'acceptsTerms',
      label:
        'Declaro haber leído, comprendido y aceptado todas las condiciones de adopción responsable de Gatarsis.',
      kind: 'accept',
    },
    {
      key: 'acceptsLongTerm',
      label: 'Entiendo y asumo el compromiso de una adopción a largo plazo.',
      kind: 'accept',
    },
    {
      key: 'attestsAccuracy',
      label: 'Declaro que la información proporcionada en este formulario es verdadera.',
      kind: 'accept',
    },
  ],
];

export const ADOPTION_QUESTIONS = ADOPTION_STEPS.flat();

export function answerError(question: AdoptionQuestion, value: unknown): string | undefined {
  if (question.kind === 'accept') {
    return value === 'yes' ? undefined : 'Marcá esta casilla para continuar.';
  }
  if (
    value === undefined ||
    value === '' ||
    (typeof value === 'string' && !value.trim()) ||
    (Array.isArray(value) && value.length === 0)
  ) {
    return question.optional ? undefined : 'Completá esta respuesta para continuar.';
  }
  if (question.kind === 'multiple') {
    const choices = question.options!;
    if (
      !Array.isArray(value) ||
      value.length > choices.length ||
      new Set(value).size !== value.length ||
      value.some((entry) => !choices.some(([key]) => key === entry)) ||
      (value.includes('none') && value.length > 1)
    ) {
      return 'Revisá las opciones seleccionadas.';
    }
    return;
  }
  if (typeof value !== 'string') return 'Ingresá una respuesta válida.';
  const normalized = value.trim();
  if (question.kind === 'number') {
    if (!/^\d+$/.test(normalized) || !Number.isSafeInteger(Number(normalized)))
      return 'Ingresá tu edad en años cumplidos.';
    if (Number(normalized) < 18)
      return 'La solicitud debe completarla la persona adulta responsable del cuidado del gato.';
    return;
  }
  if (question.options) {
    return question.options.some(([key]) => key === value) ? undefined : 'Elegí una opción válida.';
  }
  const limit = question.limit ?? 1000;
  return normalized.length > limit ? `Usá hasta ${limit} caracteres.` : undefined;
}

export function answerLabel(question: AdoptionQuestion, value: AdoptionAnswer): string {
  const label = (key: string) => question.options?.find(([option]) => option === key)?.[1] ?? key;
  if (Array.isArray(value)) return value.map(label).join(', ');
  return question.kind === 'accept' ? 'Sí' : label(value);
}

export function collectAnswers(input: AdoptionAnswers): AdoptionAnswers {
  const result: AdoptionAnswers = {};
  for (const question of ADOPTION_QUESTIONS) {
    if (question.when && !question.when(result)) continue;
    const value = input[question.key];
    const normalized = typeof value === 'string' ? value.trim() : value;
    if (normalized?.length) result[question.key] = normalized;
  }
  return result;
}

export const ADOPTION_STEP_LABELS = [
  'Tus datos',
  'Tu hogar',
  'Adaptación',
  'Salud y cuidados',
  'Seguridad y castración',
  'Compromiso',
];
