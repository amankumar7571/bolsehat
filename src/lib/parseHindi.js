// ---------- Hindi parsing (rule-based, no API, no network) ----------
// Single source of truth for Hindi numerals: every numeral regex in this
// file is derived from Object.keys(HINDI_NUM) — never hand-written twice.

export const HINDI_NUM = {
  एक: 1, दो: 2, तीन: 3, चार: 4, पाँच: 5, पांच: 5, छह: 6, सात: 7, आठ: 8, नौ: 9,
  दस: 10, ग्यारह: 11, बारह: 12, तेरह: 13, चौदह: 14, पंद्रह: 15, सोलह: 16,
  सत्रह: 17, अठारह: 18, उन्नीस: 19, बीस: 20, इक्कीस: 21, बाईस: 22, तेईस: 23,
  चौबीस: 24, पच्चीस: 25, छब्बीस: 26, सत्ताईस: 27, अट्ठाईस: 28, उनतीस: 29,
  तीस: 30, पैंतीस: 35, चालीस: 40, पैंतालीस: 45, पचास: 50, पचपन: 55, साठ: 60,
}

const DEVANAGARI_DIGITS = { '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9' }

/** Convert Devanagari digits (९ बजे) to ASCII digits. */
export function normalizeDigits(text) {
  return String(text || '').replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d])
}

/** Lower-case, Devanagari digits → ASCII, collapse whitespace. */
export function normalizeText(text) {
  return normalizeDigits(text).toLowerCase().replace(/\s+/g, ' ').trim()
}

// Numeral alternation derived from the single HINDI_NUM source of truth.
const NUM_WORDS = Object.keys(HINDI_NUM).sort((a, b) => b.length - a.length).join('|')
const NUM_PATTERN = `(?:\\d+|${NUM_WORDS})`

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Whole-word match (Unicode-aware). \b does not work for Devanagari, so we
 * use explicit non-letter boundaries. This is what stops "घूमने गया था"
 * matching चक्कर (via घूम) and "कमजोरी" matching हल्का (via कम).
 */
export function hasWord(text, word) {
  const t = ` ${normalizeText(text)} `
  const w = normalizeText(word)
  // \p{M} (combining marks) MUST count as word characters: Devanagari
  // vowel signs (े, ो, ा…) are Marks, not Letters — without \p{M},
  // "घुटने" would falsely match "घुटन".
  const re = new RegExp(`[^\\p{L}\\p{M}\\p{N}]${escapeRegExp(w)}(?=[^\\p{L}\\p{M}\\p{N}])`, 'iu')
  return re.test(t)
}

export function hasAnyWord(text, words) {
  return words.some((w) => hasWord(text, w))
}

// ---------- Symptoms: 29 entries ----------
export const SYMPTOMS = [
  { key: 'bukhaar', label: 'बुखार', words: ['बुखार', 'बुख़ार', 'bukhaar', 'fever', 'ताप', 'बुखार है'] },
  { key: 'khaansi', label: 'खाँसी', words: ['खाँसी', 'खांसी', 'खासी', 'khaansi', 'cough', 'खाँस'] },
  { key: 'sardi', label: 'सर्दी / जुकाम', words: ['सर्दी', 'जुकाम', 'sardi', 'cold', 'जुकाम है'] },
  { key: 'sir-dard', label: 'सिर दर्द', words: ['सिर दर्द', 'सर दर्द', 'सिर में दर्द', 'माथा'] },
  { key: 'pet-dard', label: 'पेट दर्द', words: ['पेट दर्द', 'पेट में दर्द'] },
  { key: 'seene-dard', label: 'सीने में दर्द', words: ['सीने में दर्द', 'सीने', 'सीना', 'छाती', 'छाती में दर्द'] },
  { key: 'saans', label: 'साँस लेने में तकलीफ', words: ['साँस लेने', 'सांस लेने', 'साँस', 'सांस', 'घुटन', 'सांस फूल'] },
  { key: 'chakkar', label: 'चक्कर आना', words: ['चक्कर', 'चक्कर आना'] },
  { key: 'ulti', label: 'उल्टी', words: ['उल्टी', 'उलटी', 'मतली', 'उल्टी आ'] },
  { key: 'dast', label: 'दस्त', words: ['दस्त', 'पतला दस्त'] },
  { key: 'thakan', label: 'थकान / कमजोरी', words: ['थकान', 'कमजोरी', 'थका', 'थकावट'] },
  { key: 'dard', label: 'दर्द', words: ['दर्द', 'दुख'] },
  { key: 'gale', label: 'गले में दर्द', words: ['गले में दर्द', 'गला', 'गले'] },
  { key: 'bhukh', label: 'भूख नहीं लगना', words: ['भूख'] },
  { key: 'ghutne-dard', label: 'घुटने / जोड़ों का दर्द', words: ['घुटने', 'घुटना', 'जोड़ों', 'घुटनों में दर्द'] },
  { key: 'kamar-dard', label: 'कमर दर्द', words: ['कमर दर्द', 'कमर'] },
  { key: 'soojan', label: 'सूजन', words: ['सूजन', 'सूजा', 'फूला'] },
  { key: 'sunnapan', label: 'सुन्नपन', words: ['सुन्नपन', 'सुन्न'] },
  { key: 'kabz', label: 'कब्ज', words: ['कब्ज', 'कब्ज़'] },
  { key: 'peshab-jalan', label: 'पेशाब में जलन', words: ['पेशाब में जलन', 'पेशाब', 'बार-बार पेशाब'] },
  { key: 'neend', label: 'नींद नहीं आना', words: ['नींद नहीं', 'नींद नहीं आ'] },
  { key: 'dhadkan', label: 'धड़कन तेज होना', words: ['धड़कन', 'दिल तेज', 'दिल धड़क'] },
  { key: 'khujli', label: 'खुजली / दाने', words: ['खुजली', 'दाने', 'खुजली हो'] },
  { key: 'kaan-aankh', label: 'कान / आँख की तकलीफ', words: ['कान', 'आँख', 'आंख', 'कान में दर्द', 'आँख में'] },
  { key: 'bp-sugar', label: 'बीपी / शुगर बढ़ना', words: ['बीपी बढ़', 'शुगर बढ़', 'बीपी ज्यादा', 'शुगर ज्यादा', 'बीपी हाई', 'शुगर हाई', 'bp बढ़', 'sugar बढ़'] },
  { key: 'thand', label: 'ठंड लगना', words: ['ठंड लग', 'कंपकंपी'] },
  { key: 'balgam', label: 'बलगम', words: ['बलगम', 'कफ'] },
  { key: 'chheenk', label: 'छींक', words: ['छींक', 'छींके'] },
  { key: 'behosh', label: 'बेहोशी / भ्रम', words: ['बेहोश', 'होश नहीं', 'भ्रम', 'पहचान नहीं'] },
]

// Specific pain symptoms whose presence suppresses the generic "दर्द".
const SPECIFIC_PAIN = ['sir-dard', 'pet-dard', 'seene-dard', 'gale', 'ghutne-dard', 'kamar-dard', 'kaan-aankh']
export const RED_FLAGS = ['seene-dard', 'saans', 'behosh', 'bp-sugar']

const SEVERITY_STRONG = ['बहुत तेज', 'बहुत ज़्यादा', 'बहुत ज्यादा', 'तेज़', 'तेज', 'बहुत तेज़']
const SEVERITY_MEDIUM = ['मध्यम', 'थोड़ा ज़्यादा', 'बीच का', 'बीच में']
const SEVERITY_MILD = ['हल्का', 'थोड़ा', 'कम']

function parseSeverity(text) {
  // Whole-word only. Bare "बहुत" alone is NOT तेज़; bare "कम" inside
  // "कमजोरी" is NOT हल्का — hasWord() enforces word boundaries.
  if (hasAnyWord(text, SEVERITY_STRONG)) return 'तेज़'
  if (hasAnyWord(text, SEVERITY_MEDIUM)) return 'मध्यम'
  if (hasAnyWord(text, SEVERITY_MILD)) return 'हल्का'
  return ''
}

function numValue(token) {
  if (/^\d+$/.test(token)) return parseInt(token, 10)
  return HINDI_NUM[token] ?? null
}

/** Parse "कब से": days / weeks / months with counts; कल is ambiguous. */
function parseSince(text) {
  const t = normalizeText(text)
  if (hasWord(t, 'आज')) return { since: 'आज से', kalAmbiguous: false }
  // कल = yesterday AND tomorrow in Hindi — never guess; ask the user.
  if (hasWord(t, 'कल')) return { since: '', kalAmbiguous: true }
  const m = t.match(new RegExp(`(${NUM_PATTERN})\\s*(दिन|दिनों|हफ्ते|हफ़्ते|सप्ताह|महीने|महीना|महिने)`, 'u'))
  if (m) {
    const n = numValue(m[1])
    if (n === null) return { since: '', kalAmbiguous: false }
    const unit = m[2]
    if (unit.startsWith('दिन')) return { since: `${n} दिन से`, kalAmbiguous: false }
    if (unit.startsWith('हफ्त') || unit.startsWith('सप्ताह')) return { since: `${n} हफ्ते से`, kalAmbiguous: false }
    return { since: `${n} महीने से`, kalAmbiguous: false }
  }
  if (hasWord(t, 'सुबह')) return { since: 'आज सुबह से', kalAmbiguous: false }
  return { since: '', kalAmbiguous: false }
}

export function parseSymptom(text) {
  const t = normalizeText(text)
  let found = SYMPTOMS.filter((s) => s.words.some((w) => hasWord(t, w)))
  // Suppress generic "दर्द" when a specific pain symptom matched.
  if (found.some((s) => SPECIFIC_PAIN.includes(s.key))) {
    found = found.filter((s) => s.key !== 'dard')
  }
  const severity = parseSeverity(t)
  const { since, kalAmbiguous } = parseSince(t)
  const redFlag =
    found.some((s) => RED_FLAGS.includes(s.key)) ||
    (found.some((s) => s.key === 'bukhaar') && severity === 'तेज़') ||
    hasAnyWord(t, ['बेहोश', 'होश नहीं', 'भ्रम', 'पहचान नहीं'])
  return { symptoms: found, severity, since, kalAmbiguous, redFlag }
}

export function symptomLabels(list) {
  return (list || []).map((s) => s.label).join(', ')
}

// ---------- Time parsing ----------
/**
 * Parse a spoken time → "HH:MM" or null (never guess a default).
 * Handles: Devanagari digits (९ बजे), "9:30", "साढ़े नौ" (9:30),
 * "सवा नौ" (9:15), "पौने दस" (9:45), "नौ बजकर तीस मिनट" (9:30),
 * and the 12 o'clock edges: "रात 12 बजे" = 00:00, "दोपहर 12 बजे" = 12:00.
 */
export function parseTimeFromSpeech(text) {
  const t = normalizeText(text)
  // "9:30" / "९:३०"
  const colon = t.match(/(\d{1,2})\s*:\s*(\d{1,2})/)
  if (colon) {
    let h = parseInt(colon[1], 10)
    const mi = parseInt(colon[2], 10)
    if (h > 23 || mi > 59) return null
    if (/रात|शाम|दोपहर/.test(t) && h < 12) h += 12
    if (/सुबह/.test(t) && h === 12) h = 0
    return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`
  }
  // "साढ़े नौ" = 9:30, "सवा नौ" = 9:15, "पौने दस" = 9:45
  const frac = t.match(new RegExp(`(साढ़े|साढे|सवा|पौने)\\s+(${NUM_PATTERN})`, 'u'))
  if (frac) {
    let h = numValue(frac[2])
    if (h === null) return null
    let mi = 0
    if (frac[1].startsWith('साढ')) mi = 30
    else if (frac[1] === 'सवा') mi = 15
    else if (frac[1] === 'पौने') { h = h - 1; mi = 45 }
    if (h < 0) return null
    if (/रात|शाम|दोपहर/.test(t) && h < 12) h += 12
    if (/सुबह/.test(t) && h === 12) h = 0
    return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`
  }
  // "नौ बजकर तीस मिनट" / "नौ बजकर तीस" / "8 बजे 30 मिनट"
  const withMin = t.match(new RegExp(`(${NUM_PATTERN})\\s*बजकर\\s+(${NUM_PATTERN})`, 'u'))
  if (withMin) {
    let h = numValue(withMin[1])
    const mi = numValue(withMin[2])
    if (h === null || mi === null || mi > 59) return null
    if (/रात|शाम|दोपहर/.test(t) && h < 12) h += 12
    if (/सुबह/.test(t) && h === 12) h = 0
    return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`
  }
  // Plain "8 बजे" / "नौ बजे"
  const m = t.match(new RegExp(`(${NUM_PATTERN})\\s*बजे`, 'u'))
  if (!m) return null
  let h = numValue(m[1])
  if (h === null || h > 23) return null
  if (h === 12) {
    // 12 o'clock edge: रात/सुबह 12 = midnight (00:00); दोपहर/शाम 12 = noon.
    if (/रात|सुबह/.test(t)) h = 0
    else h = 12
  } else if (/रात|शाम|दोपहर/.test(t)) {
    h += 12
  }
  return `${String(h).padStart(2, '0')}:00`
}

// ---------- Yes / No (voice commands — never symptom text) ----------
// Includes common Roman Hindi + Bhojpuri/Awadhi variants.
const YES_WORDS = [
  'हाँ', 'हां', 'हा', 'हाँ जी', 'जी हाँ', 'सही है', 'सही', 'बिल्कुल', 'बिलकुल',
  'haan', 'han', 'ha', 'ji haan', 'sahi hai', 'sahi', 'theek hai',
  'हँ', 'हौ', 'अच्छा', 'ठीक है',
]
const NO_WORDS = [
  'नहीं', 'नही', 'नहीं है', 'गलत है', 'गलत', 'नहीं जी',
  'nahi', 'naahi', 'na', 'galat hai', 'galat',
  'नाईं', 'नाहिं', 'ना', 'नाहीं',
]

export function parseYesNo(text) {
  const t = normalizeText(text)
  if (hasAnyWord(t, NO_WORDS)) return 'no'
  if (hasAnyWord(t, YES_WORDS)) return 'yes'
  return null
}

// ---------- Medicine matching / name extraction ----------
export const ADD_VERBS = [
  'जोड़ो', 'जोड़ें', 'जोड़ दीजिए', 'जोड़ दीजिये', 'जोड़ दो', 'डालो', 'डालें',
  'ऐड करो', 'ऐड करें', 'add karo', 'jodo', 'daalo', 'जोड़िए',
]

const NAME_STRIP = /बजे|सुबह|दोपहर|शाम|रात|दवाई|दवा|गोली|टैबलेट|कैप्सूल|जोड़ो|जोड़ें|जोड़ दीजिए|जोड़ दीजिये|जोड़ दो|जोड़िए|डालो|डालें|ऐड करो|ऐड करें|की|का|के|को/g

/** Strip time words, verbs and की/का/के from a spoken add-medicine phrase. */
export function extractMedName(text) {
  let t = normalizeText(text)
  t = t.replace(new RegExp(`(${NUM_PATTERN})\\s*बजकर\\s+(${NUM_PATTERN})\\s*मिनट?`, 'gu'), ' ')
  t = t.replace(/(\d{1,2})\s*:\s*(\d{1,2})/g, ' ')
  t = t.replace(new RegExp(`(साढ़े|साढे|सवा|पौने)\\s+(${NUM_PATTERN})`, 'gu'), ' ')
  t = t.replace(new RegExp(`(${NUM_PATTERN})\\s*बजे`, 'gu'), ' ')
  t = t.replace(/\d+/g, ' ')
  t = t.replace(NAME_STRIP, ' ')
  return t.replace(/\s+/g, ' ').trim()
}

export function findMedBySpeech(meds, text) {
  const t = normalizeText(text)
  return meds.find((med) => {
    const words = normalizeText(med.name).replace(/की|का|के|गोली|दवाई|दवा/g, ' ').trim().split(/\s+/)
    return words.some((w) => w.length > 1 && hasWord(t, w))
  })
}

export function normalizeMedName(name) {
  return normalizeText(name).replace(/की|का|के|गोली|दवाई|दवा/g, ' ').replace(/\s+/g, ' ').trim()
}

// ---------- 12-hour Hindi time display ----------
/** "14:00" → "दोपहर 2:00 बजे"; "08:00" → "सुबह 8:00 बजे". */
export function formatTimeHindi(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return hhmm || ''
  const [hStr, mStr] = hhmm.split(':')
  const h = parseInt(hStr, 10)
  const mi = mStr || '00'
  if (Number.isNaN(h)) return hhmm
  let period = 'रात'
  if (h >= 5 && h < 12) period = 'सुबह'
  else if (h >= 12 && h < 17) period = 'दोपहर'
  else if (h >= 17 && h < 20) period = 'शाम'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${period} ${h12}:${mi} बजे`
}

// ---------- Evening check-in moods ----------
export function parseMood(text) {
  const t = normalizeText(text)
  if (hasAnyWord(t, ['बहुत अच्छा', 'अच्छा', 'बढ़िया', 'अच्छा हूँ', 'achha', 'accha', 'badhiya', 'बहुत बढ़िया'])) return 'accha'
  if (hasAnyWord(t, ['खराब', 'बुरा', 'अच्छा नहीं', 'ठीक नहीं', 'kharab', 'bura', 'तबीयत खराब'])) return 'kharab'
  if (hasAnyWord(t, ['ठीक', 'ठीक-ठाक', 'ठीक है', 'ठीक हूँ', 'theek', 'ठीक ठाक', 'चल रहा'])) return 'theek'
  return null
}

export const MOOD_LABELS = { accha: 'अच्छा', theek: 'ठीक-ठाक', kharab: 'खराब' }
export const MOOD_ACK = {
  accha: 'बहुत बढ़िया! आज अच्छा रहा — ऐसे ही स्वस्थ रहिए।',
  theek: 'ठीक है — आराम कीजिए, पानी पीजिए। कल फिर बताइएगा।',
  kharab: 'अफ़सोस है — आराम कीजिए, और तबीयत ज़्यादा खराब लगे तो तुरंत परिवार को बताइए।',
}
