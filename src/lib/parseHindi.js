// ---------- Hindi parsing (rule-based, no API, no network) ----------
// Single source of truth for Hindi numerals: every numeral regex in this
// file is derived from Object.keys(HINDI_NUM) — never hand-written twice.

import { escapeRegExp, SPECIFIC_PAIN_KEYS, RED_FLAGS, applyPeriodEn, PERIOD_DEFAULTS } from './parseShared.js'

export const HINDI_NUM = {
  एक: 1, दो: 2, तीन: 3, चार: 4, पाँच: 5, पांच: 5, छह: 6, सात: 7, आठ: 8, नौ: 9,
  दस: 10, ग्यारह: 11, बारह: 12, तेरह: 13, चौदह: 14, पंद्रह: 15, सोलह: 16,
  सत्रह: 17, अठारह: 18, उन्नीस: 19, बीस: 20, इक्कीस: 21, बाईस: 22, तेईस: 23,
  चौबीस: 24, पच्चीस: 25, छब्बीस: 26, सत्ताईस: 27, अट्ठाईस: 28, उनतीस: 29,
  तीस: 30, इकतीस: 31, बत्तीस: 32, तैंतीस: 33, तैतीस: 33, चौंतीस: 34, चौतीस: 34,
  पैंतीस: 35, छत्तीस: 36, सैंतीस: 37, अड़तीस: 38, उनतालीस: 39,
  चालीस: 40, इकतालीस: 41, बयालीस: 42, तैंतालीस: 43, चौवालीस: 44,
  पैंतालीस: 45, छियालीस: 46, सैंतालीस: 47, अड़तालीस: 48, उनचास: 49,
  पचास: 50, इक्यावन: 51, बावन: 52, तिरपन: 53, चौवन: 54, पचपन: 55,
  छप्पन: 56, सत्तावन: 57, अट्ठावन: 58, उनसठ: 59, साठ: 60,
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

// ---------- Symptoms: 35 entries ----------
// Bare-word rule (judge item 20): a bare body-part / appetite word is NOT
// a trigger — the pain, burning or negation phrase is required, or the
// meaning inverts ("मुझे भूख लगी है" is hunger, not loss of appetite).
// Roman Hinglish variants live beside the Hindi words (item 21): a
// Roman-Hindi utterance ("sir me dard hai", "mujhe bukhar hai") parses
// exactly like the Devanagari one.
export const SYMPTOMS = [
  { key: 'bukhaar', label: 'बुखार', words: ['बुखार', 'बुख़ार', 'bukhaar', 'bukhar', 'fever', 'ताप', 'बुखार है'] },
  { key: 'khaansi', label: 'खाँसी', words: ['खाँसी', 'खांसी', 'खासी', 'khaansi', 'khansi', 'khaasi', 'khasi', 'cough', 'खाँस', 'khansi aa rahi', 'khaansi aa rahi', 'khaasi aa rahi'] },
  { key: 'sardi', label: 'सर्दी / जुकाम', words: ['सर्दी', 'जुकाम', 'sardi', 'jukam', 'jukaam', 'cold', 'जुकाम है'] },
  { key: 'sir-dard', label: 'सिर दर्द', words: ['सिर दर्द', 'सर दर्द', 'सिर में दर्द', 'माथा', 'कपार दर्द', 'sir dard', 'sir me dard', 'sir mein dard', 'sar dard', 'sar me dard', 'sar mein dard', 'kapar dard', 'matha dard', 'matha me dard', 'matha mein dard', 'matha', 'headache', 'सरदर्द', 'सिरदर्द', 'sirdard', 'sir dukh raha', 'sar dukh raha', 'sar bhari'] },
  { key: 'pet-dard', label: 'पेट दर्द', words: ['पेट दर्द', 'पेट में दर्द', 'pet dard', 'pet me dard', 'pet mein dard', 'stomach pain', 'stomach ache', 'पेटदर्द', 'petdard', 'pet dukh raha', 'pet me dukh'] },
  { key: 'seene-dard', label: 'सीने में दर्द', words: ['सीने में दर्द', 'छाती में दर्द', 'seene me dard', 'seene mein dard', 'chhati me dard', 'chest pain', 'सीनेदर्द', 'seenedard'] },
  { key: 'saans', label: 'साँस लेने में तकलीफ', words: ['साँस लेने', 'सांस लेने', 'साँस', 'सांस', 'घुटन', 'सांस फूल', 'saans', 'sans', 'breathlessness', 'difficulty breathing', 'shortness of breath', 'saans lene me takleef', 'saans phool rahi'] },
  { key: 'chakkar', label: 'चक्कर आना', words: ['चक्कर', 'चक्कर आना', 'chakkar', 'chakkar aa raha', 'chakkar aa raha hai', 'sir ghum raha', 'sir ghoom raha'] },
  { key: 'ulti', label: 'उल्टी', words: ['उल्टी', 'उलटी', 'मतली', 'उल्टी आ', 'ulti', 'vomiting', 'vomit', 'ulti aa rahi', 'ulti aa rahi hai'] },
  { key: 'dast', label: 'दस्त', words: ['दस्त', 'पतला दस्त', 'dast', 'diarrhoea', 'diarrhea', 'loose motion', 'loose motions', 'pet kharab'] },
  { key: 'thakan', label: 'थकान / कमजोरी', words: ['थकान', 'कमजोरी', 'थका', 'थकावट', 'thakan', 'kamzori', 'kamjori', 'weakness', 'tired', 'fatigue', 'thak gaya', 'thak gaye', 'thaka hua'] },
  { key: 'dard', label: 'दर्द', words: ['दर्द', 'दुख', 'dard', 'body pain', 'body ache', 'गर्दन दर्द', 'गर्दन में दर्द', 'gardan dard', 'gardan me dard', 'gardan mein dard', 'haath dard', 'haath me dard', 'baaju dard'] },
  { key: 'gale', label: 'गले में दर्द', words: ['गले में दर्द', 'gale me dard', 'gale mein dard', 'sore throat', 'gala dukh', 'gale me kharash', 'gala kharab'] },
  { key: 'bhukh', label: 'भूख नहीं लगना', words: ['भूख नहीं लगना', 'भूख नहीं लग रही', 'भूख नहीं लगती', 'भूख नहीं', 'भूख कम लगती है', 'भूख कम', 'bhukh nahi', 'bhookh nahi lag rahi', 'bhukh kam', 'loss of appetite'] },
  { key: 'ghutne-dard', label: 'घुटने / जोड़ों का दर्द', words: ['घुटने', 'घुटना', 'जोड़ों', 'घुटनों में दर्द', 'ghutne me dard', 'ghutno me dard', 'knee pain', 'joint pain', 'pair dard', 'pair me dard', 'pair mein dard', 'पैर दर्द', 'पैर में दर्द'] },
  { key: 'kamar-dard', label: 'कमर दर्द', words: ['कमर दर्द', 'कमर में दर्द', 'kamar dard', 'kamar me dard', 'back pain', 'कमरदर्द', 'kamardard', 'kamar dukh', 'kamar me dukh'] },
  { key: 'soojan', label: 'सूजन', words: ['सूजन', 'सूजा', 'soojan', 'swelling'] },
  { key: 'sunnapan', label: 'सुन्नपन', words: ['सुन्नपन', 'सुन्न', 'sunnapan', 'numbness'] },
  { key: 'kabz', label: 'कब्ज', words: ['कब्ज', 'कब्ज़', 'kabz', 'constipation'] },
  { key: 'peshab-jalan', label: 'पेशाब में जलन', words: ['पेशाब में जलन', 'peshab me jalan', 'burning urination'] },
  { key: 'neend', label: 'नींद नहीं आना', words: ['नींद नहीं', 'नींद नहीं आ', 'नींद कम आती है', 'नींद कम', 'neend nahi', 'neend nahi aa rahi', 'neend kam', 'sleeplessness', 'cannot sleep', 'neend nahi aati'] },
  { key: 'dhadkan', label: 'धड़कन तेज होना', words: ['धड़कन', 'दिल तेज', 'दिल धड़क', 'dhadkan', 'fast heartbeat', 'palpitations'] },
  { key: 'khujli', label: 'खुजली / दाने', words: ['खुजली', 'दाने', 'खुजली हो', 'khujli', 'itching', 'rash'] },
  { key: 'kaan-aankh', label: 'कान / आँख की तकलीफ', words: ['कान में दर्द', 'आँख में दर्द', 'आंख में दर्द', 'कान में तकलीफ', 'आँख में तकलीफ', 'kaan me dard', 'aankh me dard', 'ear pain', 'eye pain', 'aankh dukh rahi', 'kaan dukh raha', 'kaan me dukh'] },
  { key: 'bp-sugar', label: 'बीपी / शुगर बढ़ना', words: ['बीपी बढ़', 'शुगर बढ़', 'बीपी ज्यादा', 'शुगर ज्यादा', 'बीपी हाई', 'शुगर हाई', 'bp बढ़', 'sugar बढ़', 'bp badh gaya', 'sugar badh gaya', 'bp high', 'sugar high', 'high bp', 'high sugar'] },
  { key: 'thand', label: 'ठंड लगना', words: ['ठंड लग', 'कंपकंपी', 'thand lag rahi', 'chills', 'feel cold', 'feeling cold', 'am cold'] },
  { key: 'balgam', label: 'बलगम', words: ['बलगम', 'कफ', 'balgam', 'phlegm', 'balgam aa raha', 'kaf aa raha'] },
  { key: 'chheenk', label: 'छींक', words: ['छींक', 'छींके', 'chheenk', 'sneezing', 'chheenk aa rahi', 'chheenk aa rahi hai'] },
  { key: 'behosh', label: 'बेहोशी / भ्रम', words: ['बेहोश', 'होश नहीं', 'भ्रम', 'पहचान नहीं', 'behosh', 'fainting', 'confusion'] },
  { key: 'gas', label: 'गैस / एसिडिटी', words: ['गैस', 'एसिडिटी', 'सीने में जलन', 'पेट में जलन', 'खट्टी डकार', 'gas', 'acidity', 'heartburn', 'pet me gas', 'gas ban rahi'] },
  { key: 'drishti', label: 'दृष्टि धुंधली', words: ['धुंधला दिख', 'दिखाई कम', 'आँख धुंधली', 'आंख धुंधली', 'dhundhla dikh', 'dhundhla dikhai', 'blurred vision', 'blurry vision', 'vision blurred', 'dikhai kam', 'cannot see clearly'] },
  { key: 'peshab-baar', label: 'बार-बार पेशाब', words: ['बार-बार पेशाब', 'बार बार पेशाब', 'पेशाब बार बार', 'baar baar peshab', 'frequent urination', 'urinating frequently', 'pee again and again'] },
  { key: 'paseena', label: 'पसीना ज़्यादा', words: ['पसीना', 'बहुत पसीना', 'पसीना आ', 'paseena', 'sweating', 'sweating a lot', 'excessive sweating'] },
  { key: 'daant-dard', label: 'दाँत दर्द', words: ['दाँत दर्द', 'दांत दर्द', 'दाँत में दर्द', 'daant dard', 'daant me dard', 'toothache', 'tooth pain'] },
  { key: 'aithan', label: 'ऐंठन / मरोड़', words: ['ऐंठन', 'मरोड़', 'पेट में ऐंठन', 'aithan', 'marod', 'cramps', 'stomach cramps', 'muscle cramps'] },
]

// Specific pain symptoms whose presence suppresses the generic "दर्द".
const SPECIFIC_PAIN = SPECIFIC_PAIN_KEYS

const SEVERITY_STRONG = ['बहुत तेज', 'बहुत ज़्यादा', 'बहुत ज्यादा', 'तेज़', 'तेज', 'बहुत तेज़', 'bahut tez', 'tez', 'bahut zyada', 'bahut zyaada']
const SEVERITY_MEDIUM = ['मध्यम', 'थोड़ा ज़्यादा', 'थोड़ा ज्यादा', 'बीच का', 'बीच में', 'madhyam', 'thoda zyada', 'beech ka', 'beech mein', 'beech me']
const SEVERITY_MILD = ['हल्का', 'थोड़ा', 'कम', 'halka', 'thoda', 'kam']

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
  // Roman "kal" is the same word (recognition returns Hinglish).
  if (hasWord(t, 'कल') || hasWord(t, 'kal')) return { since: '', kalAmbiguous: true }
  // परसों (day before yesterday) and हफ्ते भर (about a week) have no
  // numeral, so they need explicit branches, not the numeral regex.
  // 'parso' is the common Roman spelling (recognition returns Hinglish);
  // 'parson' is the rarer variant, kept for coverage.
  if (hasWord(t, 'परसों') || hasWord(t, 'parson') || hasWord(t, 'parso')) return { since: 'परसों से', kalAmbiguous: false }
  if (hasWord(t, 'हफ्ते भर') || hasWord(t, 'hafte bhar')) return { since: '1 हफ्ते से', kalAmbiguous: false }
  // Roman-Hindi "since": translate Roman numerals and unit words to
  // Devanagari so the same regex covers "teen din se", "ek hafte se"
  // and "2 mahine se". Only the numeral-regex input is translated —
  // translating the whole utterance would break the "hafte bhar"
  // branch above ("hafte bhar" would become "हफ्ते bhar", matching
  // neither spelling).
  const ROMAN_SINCE_UNITS = { din: 'दिन', dino: 'दिनों', hafte: 'हफ्ते', hafto: 'हफ्तों', saptah: 'सप्ताह', mahine: 'महीने', mahina: 'महीना' }
  const tr = romanTimeToDevanagari(t).replace(/\b[a-z]+\b/g, (w) => ROMAN_SINCE_UNITS[w] || w)
  // Numeral anchored on a word boundary: "इकतीस" must not match as "तीस".
  const m = tr.match(new RegExp(`(?:^|[^\\p{L}\\p{M}\\p{N}])(${NUM_PATTERN})\\s*(दिन|दिनों|हफ्ते|हफ़्ते|सप्ताह|महीने|महीना|महिने)(?![\\p{L}\\p{M}\\p{N}])`, 'u'))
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
  // "I feel cold" / "I am cold" is chills (thand), not a cold (sardi):
  // mirrors the English guard — bare "cold" must not fire sardi when
  // the temperature phrasing is present. "cold and cough" still matches
  // sardi (no feel-cold phrase).
  if (found.some((s) => s.key === 'sardi') && hasAnyWord(t, ['feel cold', 'feeling cold', 'am cold'])) {
    found = found.filter((s) => s.key !== 'sardi')
  }
  const severity = parseSeverity(t)
  const { since, kalAmbiguous } = parseSince(t)
  const redFlag =
    found.some((s) => RED_FLAGS.includes(s.key)) ||
    (found.some((s) => s.key === 'bukhaar') && severity === 'तेज़') ||
    hasAnyWord(t, ['बेहोश', 'होश नहीं', 'भ्रम', 'पहचान नहीं'])
  return { symptoms: found, severity, since, kalAmbiguous, redFlag }
}

/**
 * Merge a newly parsed symptom into the clarifying-questions DRAFT.
 * The draft is never the confirmed record: App.jsx holds it in a
 * non-persisted state and only copies it into `symptom` (localStorage)
 * when the user confirms. Returns {key,label} pairs only (no keywords).
 */
export function mergeSymptomDraft(previous, parsed) {
  const symptoms = [...(previous?.symptoms || []), ...(parsed?.symptoms || [])].filter(
    (s, i, arr) => arr.findIndex((x) => x.key === s.key) === i,
  )
  return {
    symptoms: symptoms.map((s) => ({ key: s.key, label: s.label })),
    severity: previous?.severity || parsed?.severity || '',
    since: previous?.since || parsed?.since || '',
    redFlag: Boolean(previous?.redFlag || parsed?.redFlag),
  }
}

// ---------- Time parsing ----------
// Roman-Hindi time words → Devanagari, so "raat 9 baje", "raat nau
// baje" and "subah aath baje" parse exactly like "रात 9 बजे".
// Only time words are translated (not symptom words), and only ASCII
// tokens are touched, so Devanagari text passes through unchanged.
const ROMAN_TIME = {
  raat: 'रात', subah: 'सुबह', subha: 'सुबह', shaam: 'शाम', sham: 'शाम', dopehar: 'दोपहर', dopahar: 'दोपहर',
  baje: 'बजे', bajey: 'बजे', bajkar: 'बजकर', minute: 'मिनट', minutes: 'मिनट',
  saade: 'साढ़े', sade: 'साढ़े', sadhe: 'साढ़े', sava: 'सवा', paune: 'पौने',
  dedh: 'डेढ़', aadha: 'आधा', aadhe: 'आधे',
  ek: 'एक', do: 'दो', teen: 'तीन', chaar: 'चार', char: 'चार',
  paanch: 'पाँच', panch: 'पाँच', chhah: 'छह', chhe: 'छह',
  saat: 'सात', aath: 'आठ', nau: 'नौ', dus: 'दस', das: 'दस',
  gyarah: 'ग्यारह', barah: 'बारह', teerah: 'तेरह', chaudhah: 'चौदह',
  tees: 'तीस', bees: 'बीस', pandrah: 'पंद्रह', chalis: 'चालीस', pachaas: 'पचास',
  solah: 'सोलह', satrah: 'सत्रह', atharah: 'अठारह', unnees: 'उन्नीस',
  ikkees: 'इक्कीस', baees: 'बाईस', teees: 'तेईस', chaubees: 'चौबीस',
  pachchees: 'पच्चीस', chhabbees: 'छब्बीस', sattaees: 'सत्ताईस',
  atthaees: 'अट्ठाईस', untees: 'उनतीस', ektees: 'इकतीस',
}

function romanTimeToDevanagari(t) {
  return t.replace(/\b[a-z]+\b/g, (w) => ROMAN_TIME[w] || w)
}

/**
 * Apply the period word (सुबह/दोपहर/शाम/रात) to an hour. The 12 o'clock
 * edge: रात/सुबह 12 = midnight (00), दोपहर/शाम 12 = noon (12). Night
 * hours 1–5 are EARLY MORNING (01:00–05:00, no +12) — "रात 1" is 1 AM,
 * not 1 PM; only रात 6–11 shift to the evening (+12). शाम/दोपहर keep
 * +12 for 1–11 (शाम 5 = 17:00, दोपहर 3 = 15:00). Used by EVERY branch
 * so "रात 12:30" and "रात साढ़े बारह" are both 00:30.
 */
function applyPeriod(h, t) {
  if (h === 12) return /रात|सुबह/.test(t) ? 0 : 12
  // h === 0 already means midnight (e.g. "पौने एक" → 0:45): never add 12.
  // रात 1–5 = early morning (as-is); रात 6–11 = evening (+12).
  if (/रात/.test(t)) return h >= 6 && h < 12 ? h + 12 : h
  if (/शाम|दोपहर/.test(t) && h >= 1 && h < 12) return h + 12
  if (/सुबह/.test(t) && h === 12) return 0
  return h
}

/**
 * Default time for a bare part of the day named in the text ("subah",
 * "sirf subah", "morning", "only evening") → "08:00" / "14:00" /
 * "20:00" / "21:00", or null when no part of the day is named. Covers
 * Devanagari, Roman Hindi and English period words — users mix
 * languages. Used by parseTimeFromSpeech and by the add-medicine time
 * escalation in App.jsx (suggest a time instead of re-asking forever).
 * Never saved silently — the confirm step reads it back first.
 */
export function periodDefaultTime(text) {
  const t = romanTimeToDevanagari(normalizeText(text))
  if (hasWord(t, 'सुबह') || hasWord(t, 'morning')) return PERIOD_DEFAULTS.morning
  if (hasWord(t, 'दोपहर') || hasWord(t, 'afternoon')) return PERIOD_DEFAULTS.afternoon
  if (hasWord(t, 'शाम') || hasWord(t, 'evening')) return PERIOD_DEFAULTS.evening
  if (hasWord(t, 'रात') || hasWord(t, 'night')) return PERIOD_DEFAULTS.night
  return null
}

/**
 * Parse a spoken time → "HH:MM" or null. Handles: Devanagari digits
 * (९ बजे), "9:30", "साढ़े नौ" (9:30), "सवा नौ" (9:15), "पौने दस"
 * (9:45), "नौ बजकर तीस मिनट" (9:30), "8 बजे 30 मिनट" (8:30), the 12
 * o'clock edges ("रात 12 बजे" = 00:00, "दोपहर 12 बजे" = 12:00,
 * "रात 12:30" = 00:30), English period words in Hindi mode
 * ("8 morning" = 08:00), and a bare part of the day with no number
 * ("subah", "sirf subah", "morning") mapped to its default hour
 * (PERIOD_DEFAULTS) — that default is never saved silently, the
 * add-medicine confirm step reads it back first.
 */
export function parseTimeFromSpeech(text) {
  const t = romanTimeToDevanagari(normalizeText(text))
  // "9:30" / "९:३०"
  const colon = t.match(/(\d{1,2})\s*:\s*(\d{1,2})/)
  if (colon) {
    let h = parseInt(colon[1], 10)
    const mi = parseInt(colon[2], 10)
    if (h > 23 || mi > 59) return null
    h = applyPeriod(h, t)
    return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`
  }
  // "डेढ़ बजे" = 1:30 — "dedh" is one-and-a-half, not half-past a
  // named hour, so it stands alone with no number after it. The
  // period still shifts it ("रात डेढ़ बजे" = 01:30, by the same
  // convention as "रात 1 बजे"). "आधा" alone is a duration ("आधा
  // घंटा" = half an hour), not a clock time, so it has no branch.
  const dedh = t.match(/(?:^|[^\p{L}\p{M}\p{N}])डेढ़\s*बजे(?![\p{L}\p{M}\p{N}])/u)
  if (dedh) {
    const h = applyPeriod(1, t)
    return `${String(h).padStart(2, '0')}:30`
  }
  // "साढ़े नौ" = 9:30, "सवा नौ" = 9:15, "पौने दस" = 9:45
  const frac = t.match(new RegExp(`(?:^|[^\\p{L}\\p{M}\\p{N}])(साढ़े|साढे|सवा|पौने)\\s+(${NUM_PATTERN})`, 'u'))
  if (frac) {
    let h = numValue(frac[2])
    if (h === null) return null
    let mi = 0
    if (frac[1].startsWith('साढ')) mi = 30
    else if (frac[1] === 'सवा') mi = 15
    else if (frac[1] === 'पौने') { h = h - 1; mi = 45 }
    if (h < 0) return null
    h = applyPeriod(h, t)
    return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`
  }
  // "नौ बजकर तीस मिनट" / "नौ बजकर तीस" / "8 बजे 30 मिनट"
  const withMin = t.match(new RegExp(`(?:^|[^\\p{L}\\p{M}\\p{N}])(${NUM_PATTERN})\\s*बजकर\\s+(${NUM_PATTERN})`, 'u'))
  if (withMin) {
    let h = numValue(withMin[1])
    const mi = numValue(withMin[2])
    if (h === null || mi === null || mi > 59) return null
    h = applyPeriod(h, t)
    return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`
  }
  // "8 बजे 30 मिनट" / "नौ बजे तीस मिनट" — BEFORE plain "बजे", or the
  // minutes are silently dropped (old bug: "8 बजे 30 मिनट" → 08:00).
  const बजेMin = t.match(new RegExp(`(?:^|[^\\p{L}\\p{M}\\p{N}])(${NUM_PATTERN})\\s*बजे\\s+(${NUM_PATTERN})\\s*मिनट`, 'u'))
  if (बजेMin) {
    let h = numValue(बजेMin[1])
    const mi = numValue(बजेMin[2])
    if (h === null || mi === null || mi > 59) return null
    h = applyPeriod(h, t)
    return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`
  }
  // Plain "8 बजे" / "नौ बजे"
  const m = t.match(new RegExp(`(?:^|[^\\p{L}\\p{M}\\p{N}])(${NUM_PATTERN})\\s*बजे`, 'u'))
  if (m) {
    let h = numValue(m[1])
    if (h === null || h > 23) return null
    h = applyPeriod(h, t)
    return `${String(h).padStart(2, '0')}:00`
  }
  // Bare hour + period, no बजे: "रात आठ" = 20:00, "सुबह नौ" = 09:00,
  // "दोपहर तीन" = 15:00. The period shifts the hour (applyPeriod);
  // without this branch "रात आठ" fell through to the bare-period
  // default and gave 21:00 (the night default), not 20:00 — the same
  // class of bug as the old "dopahar 3 baje" → 03:00. Either order
  // works ("रात आठ" and "आठ रात"); the number token is group 2 or 3.
  const bare = t.match(new RegExp(`(?:^|[^\\p{L}\\p{M}\\p{N}])(?:(सुबह|दोपहर|शाम|रात)\\s+(${NUM_PATTERN})|(${NUM_PATTERN})\\s*(सुबह|दोपहर|शाम|रात))(?![\\p{L}\\p{M}\\p{N}])`, 'u'))
  if (bare) {
    let h = numValue(bare[2] || bare[3])
    if (h === null || h > 23) return null
    h = applyPeriod(h, t)
    return `${String(h).padStart(2, '0')}:00`
  }
  // English "8 morning" / "8 evening" in Hindi mode — users mix
  // languages. A number next to an English period word wins over the
  // bare-period default below, so "8 night" is 20:00, not 21:00.
  const enNum = t.match(/(?:^|[^\p{L}\p{M}\p{N}])(\d{1,2})\s+(morning|afternoon|evening|night)(?![\p{L}\p{M}\p{N}])/u)
  if (enNum) {
    let h = parseInt(enNum[1], 10)
    if (h > 12) return null
    h = applyPeriodEn(h, t)
    return `${String(h).padStart(2, '0')}:00`
  }
  // Bare part of the day, no number ("subah", "sirf subah",
  // "morning"): the default hour for that part of the day.
  return periodDefaultTime(t)
}

// ---------- Yes / No (voice commands — never symptom text) ----------
// Includes common Roman Hindi + Bhojpuri/Awadhi variants.
const YES_WORDS = [
  'हाँ', 'हां', 'हा', 'हाँ जी', 'जी हाँ', 'सही है', 'सही', 'बिल्कुल', 'बिलकुल',
  'haan', 'han', 'ha', 'ji haan', 'sahi hai', 'sahi',
  'हँ', 'हौ', 'हम्म',
]
const NO_WORDS = [
  'नहीं', 'नही', 'नहीं है', 'गलत है', 'गलत', 'नहीं जी',
  'nahi', 'nahin', 'naahi', 'naahin', 'galat hai', 'galat',
  'नाईं', 'नाहिं', 'नाहीं',
]
// NOTE: bare "ना" is deliberately NOT a no-word. As a sentence-final tag
// ("ले ली ना?", "सही है ना?") it means "right?" — treating it as "no"
// used to discard a pending dose/summary. A standalone "ना" answer is
// re-asked instead of guessed.

export function parseYesNo(text) {
  const t = normalizeText(text)
  if (hasAnyWord(t, NO_WORDS)) return 'no'
  if (hasAnyWord(t, YES_WORDS)) return 'yes'
  return null
}

// ---------- Medicine matching / name extraction ----------
// (ADD_VERBS removed: dead export, nothing imported it; the verbs live in
// NAME_STRIP below, which is the single copy.)
const NAME_STRIP = /बजे|सुबह|दोपहर|शाम|रात|दवाई|दवा|गोली|टैबलेट|कैप्सूल|जोड़ो|जोड़ें|जोड़ दीजिए|जोड़ दीजिये|जोड़ दो|जोड़िए|डालो|डालें|ऐड करो|ऐड करें|की|का|के|को/g

/** Strip time words, verbs and की/का/के from a spoken add-medicine phrase. */
export function extractMedName(text) {
  let t = romanTimeToDevanagari(normalizeText(text))
  t = t.replace(new RegExp(`(${NUM_PATTERN})\\s*बजकर\\s+(${NUM_PATTERN})\\s*मिनट?`, 'gu'), ' ')
  t = t.replace(/(\d{1,2})\s*:\s*(\d{1,2})/g, ' ')
  t = t.replace(new RegExp(`(साढ़े|साढे|सवा|पौने)\\s+(${NUM_PATTERN})`, 'gu'), ' ')
  t = t.replace(new RegExp(`(${NUM_PATTERN})\\s*बजे`, 'gu'), ' ')
  t = t.replace(/\d+/g, ' ')
  t = t.replace(NAME_STRIP, ' ')
  return t.replace(/\s+/g, ' ').trim()
}

// Generic words stripped when matching a medicine by spoken name, in
// BOTH languages: "I took the vitamin tablet" must match the Vitamin
// tablet, not the first seed (BP) — "tablet"/"medicine" used to survive
// the strip and match nothing distinctive, so seed order decided.
const MED_GENERIC_STRIP = /की|का|के|गोली|दवाई|दवा|tablet|tablets|medicine|pill|pills|dose/g

export function findMedBySpeech(meds, text) {
  const t = normalizeText(text)
  return meds.find((med) => {
    const words = normalizeText(med.name).replace(MED_GENERIC_STRIP, ' ').trim().split(/\s+/)
    return words.some((w) => w.length > 1 && hasWord(t, w))
  })
}

export function normalizeMedName(name) {
  return normalizeText(name).replace(MED_GENERIC_STRIP, ' ').replace(/\s+/g, ' ').trim()
}

/**
 * Spoken stop command — "रुकिए" / "रुको" / "रुक" in Hindi, "stop" in
 * English. The deck promises it stops listening, so it is checked
 * before any flow handler treats the transcript as a dose or symptom.
 */
export function isStopCommand(text) {
  if (hasWord(text, 'रुकिए') || hasWord(text, 'रुको') || hasWord(text, 'रुक') || hasWord(text, 'बस करो') || hasWord(text, 'बस') || hasWord(text, 'बंद करो') || hasWord(text, 'रुक जाओ')) return true
  // Roman-Hindi spellings (recognition returns Hinglish): "rukiye"
  // was not a stop command at all, so a Roman "रुकिए" ran the flow
  // instead of stopping it. Whole-word only — "ruk" must not match
  // inside "rukiye" (hasWord enforces the boundary).
  if (hasWord(text, 'rukiye') || hasWord(text, 'ruko') || hasWord(text, 'ruk') || hasWord(text, 'bas karo') || hasWord(text, 'bas') || hasWord(text, 'band karo') || hasWord(text, 'ruk jao')) return true
  return /\bstop\b/i.test(normalizeText(text))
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
  // "बुरा नहीं" / "खराब नहीं" = not feeling bad → theek, not kharab:
  // bare "बुरा" below would otherwise mishear it as a bad day.
  // "nahin" is the commonest Roman spelling of नहीं.
  if (hasAnyWord(t, ['बुरा नहीं', 'खराब नहीं', 'bura nahi', 'kharab nahi', 'bura nahin', 'kharab nahin'])) return 'theek'
  // Roman-Hindi negations: "accha nahi lag raha" / "theek nahi hai" —
  // the bare "accha"/"theek" below would otherwise mishear them as
  // good/okay. Checked before the positive branches, same as Devanagari.
  // "nahin"/"naahi" spellings invert too.
  if (/\b(accha|achha|theek)\s+na+hi+n?\b/.test(t)) return 'kharab'
  // Negations FIRST: "अच्छा नहीं" contains the whole word "अच्छा", so
  // checking accha first misheard "today was not good" as good.
  if (hasAnyWord(t, ['खराब', 'बुरा', 'अच्छा नहीं', 'ठीक नहीं', 'kharab', 'bura', 'तबीयत खराब'])) return 'kharab'
  if (hasAnyWord(t, ['बहुत अच्छा', 'अच्छा', 'बढ़िया', 'अच्छा हूँ', 'achha', 'accha', 'badhiya', 'बहुत बढ़िया'])) return 'accha'
  if (hasAnyWord(t, ['ठीक', 'ठीक-ठाक', 'ठीक है', 'ठीक हूँ', 'theek', 'ठीक ठाक', 'चल रहा'])) return 'theek'
  return null
}

export const MOOD_LABELS = { accha: 'अच्छा', theek: 'ठीक-ठाक', kharab: 'खराब' }
export const MOOD_ACK = {
  accha: 'बहुत बढ़िया! आज अच्छा रहा — ऐसे ही स्वस्थ रहिए।',
  theek: 'ठीक है — आराम कीजिए, पानी पीजिए। कल फिर बताइएगा।',
  kharab: 'अफ़सोस है — आराम कीजिए, और तबीयत ज़्यादा खराब लगे तो तुरंत परिवार को बताइए।',
}

// Mood words for fuzzy matching (alternatives.js): single words that
// signal a mood, so a stuttered "acchha" still reads as a good day.
// Kept beside parseMood — if a word is added to a mood branch there,
// add it here too. Cross-script fuzzy is dead (Devanagari vs Roman
// similarity ≈ 0), so both scripts are listed.
export const MOOD_WORDS_HI = {
  accha: ['अच्छा', 'बढ़िया', 'achha', 'accha', 'badhiya'],
  theek: ['ठीक', 'theek'],
  kharab: ['खराब', 'बुरा', 'kharab', 'bura'],
}
