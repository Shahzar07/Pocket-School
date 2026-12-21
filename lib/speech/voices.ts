// Keep a teacher's voice stable when the catalogue is reordered.
export const narrators = {
  Kore:    { voice: 'af_heart', speed: 0.97 },
  Charon:  { voice: 'bm_george', speed: 0.96 },
  Aoede:   { voice: 'bf_emma', speed: 0.99 },
  Puck:    { voice: 'am_michael', speed: 1.02 },
  Leda:    { voice: 'af_bella', speed: 1.01 },
  Zephyr:  { voice: 'af_sarah', speed: 0.98 },
  Fenrir:  { voice: 'am_fenrir', speed: 0.96 },
  Orus:    { voice: 'am_eric', speed: 0.98 },
  Iapetus: { voice: 'bm_daniel', speed: 0.97 },
} as const;

export type TeacherVoice = keyof typeof narrators;
export function isVoice(value: unknown): value is TeacherVoice {
  return typeof value === 'string' && Object.hasOwn(narrators, value);
}

export const teacherVoices: Record<string, TeacherVoice> = {
  'et-ai': 'Puck', 'et-science': 'Kore', 'et-biology': 'Orus',
  'et-chemistry': 'Aoede', 'et-physics': 'Puck', 'et-human-biology': 'Zephyr',
  'et-medicine': 'Charon', 'et-maths': 'Fenrir', 'et-further-maths': 'Aoede',
  'et-additional-maths': 'Iapetus', 'et-computer-science': 'Kore', 'et-ict': 'Orus',
  'et-english': 'Aoede', 'et-english-sl': 'Iapetus', 'et-malay': 'Zephyr',
  'et-mandarin': 'Kore', 'et-french': 'Puck', 'et-german': 'Leda',
  'et-russian': 'Charon', 'et-languages': 'Leda', 'et-law': 'Aoede',
  'et-global-citizenship': 'Zephyr', 'et-psychology': 'Fenrir', 'et-sociology': 'Kore',
  'et-media-studies': 'Puck', 'et-business': 'Orus', 'et-economics': 'Zephyr',
  'et-accounting': 'Charon', 'et-history': 'Iapetus', 'et-geography': 'Kore',
  'et-art': 'Leda', 'et-music': 'Zephyr', 'et-engineering': 'Fenrir',
  'et-nursing': 'Kore', 'et-exam-coach': 'Puck', 'et-study-coach': 'Leda',
};

export function delivery(subject: string) {
  const focus = /maths|accounting/i.test(subject)
    ? 'Give each calculation room to breathe. Emphasise the result gently.'
    : /physics|science|biology|chemistry/i.test(subject)
      ? 'Use a curious tone for predictions. Pause briefly before revealing the explanation.'
      : /english|languages|french|mandarin|german|russian|malay/i.test(subject)
        ? 'Model the pronunciation of examples clearly, keeping the surrounding speech conversational.'
        : 'Make the main idea stand out through emphasis. Let questions land naturally.';
  return `Speak as a friendly ${subject} tutor helping one student. ${focus} Read only the supplied text.`;
}
