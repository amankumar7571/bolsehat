// ---------- Bilingual strings (Hindi + English) ----------
// Every user-facing string in App.jsx lives here, in both languages.
// Medicine names the user typed are the only exception — they display
// exactly as entered, in both languages. Stored symptom since/severity
// phrases are translated at display time (translateSince /
// translateSeverity) so old Hindi logs read correctly in English mode
// and vice versa.

import { SYMPTOMS, formatTimeHindi, MOOD_LABELS, MOOD_ACK } from './parseHindi.js'
import { SYMPTOMS_EN, formatTimeEn, MOOD_LABELS_EN, MOOD_ACK_EN } from './parseEnglish.js'
import { isSeedMedId } from './storage.js'

export const STRINGS = {
  hi: {
    greeting: 'नमस्ते! मैं बोलसेहत हूँ। बोलकर दवाई दर्ज कीजिए, या लक्षण बताइए।',
    tagline: 'बोलकर दवाई, बोलकर सेहत — बुज़ुर्गों के लिए आवाज़ वाला साथी',
    langToggleToEnglish: 'English',
    langToggleToHindi: 'हिंदी',
    langToggleAriaEn: 'Switch to English',
    langToggleAriaHi: 'हिंदी में बदलें',
    sectionToggleAria: 'सेक्शन दिखाइए या छिपाइए: {section}',
    helpBtn: '? मदद — कैसे इस्तेमाल करें',
    helpBtnAria: 'मदद — इस्तेमाल का तरीका फिर से देखिए',
    srUnsupported: '⚠ इस ब्राउज़र में आवाज़ से बोलना (Speech Recognition) नहीं चलता। आवाज़ के लिए कृपया Chrome या Edge ब्राउज़र इस्तेमाल करें — और आवाज़ के लिए इंटरनेट चाहिए। फिर भी नीचे दिए बटन और लिखने का विकल्प काम करेंगे।',
    saveFailed: '⚠ जानकारी इस ब्राउज़र में सहेजी नहीं जा रही है (प्राइवेट मोड हो सकता है)। दवाई दर्ज करने पर भी वह सहेजी नहीं जाएगी — कृपया सामान्य मोड में खोलिए।',
    dataDamaged: '⚠ सहेजी हुई जानकारी में से कुछ खराब हो गई थी — खराब हिस्से हटा दिए गए हैं, सही हिस्से बचे हुए हैं। कृपया जाँच लीजिए।',
    dataDamagedDismiss: 'समझ गया',
    onboardTitle: 'पहली बार? यह बहुत आसान है',
    onboardHint: 'बोलसेहत में सब कुछ बोलकर होता है — बोलना ही काफी है; लिखना सिर्फ़ सहारा है।',
    onboardStep1: '1️⃣ दवाई ली हो तो माइक दबाकर बोलिए — “बीपी की गोली ले ली”',
    onboardStep2: '2️⃣ आज की बची हुई दवाई पूछिए — “कौन सी दवाई बची है?”',
    onboardStep3: '3️⃣ तबीयत खराब लगे तो बोलिए — “मुझे बुखार है”',
    onboardStep4: '4️⃣ शाम को बताइए — आज अच्छा, ठीक-ठाक, या खराब रहा',
    onboardAutoListen: 'हर जवाब के बाद ऐप अपने आप फिर से सुनने लगता है — माइक सिर्फ़ एक बार दबाइए; रोकने के लिए “रुकिए” दबाइए।',
    onboardSpoken: 'बोलसेहत में सब कुछ बोलकर होता है। दवाई ली हो तो माइक दबाकर बोलिए। आज की बची हुई दवाई पूछिए। तबीयत खराब लगे तो बोलिए। शाम को बताइए आज कैसा रहा। हर जवाब के बाद ऐप अपने आप फिर से सुनने लगता है — माइक सिर्फ़ एक बार दबाइए। कुछ भी अपने आप परिवार को नहीं जाता; इस ऐप में कोई ताला नहीं है। आवाज़ Google की स्पीच सेवा से पहचानी जाती है — ऑडियो Google के सर्वर पर जाता है।',
    onboardPrivacyTitle: '🔒 आपकी जानकारी और सुरक्षा',
    onboardPrivacy1: 'आपकी दवाइयाँ और हिसाब सिर्फ़ इसी डिवाइस में रहते हैं — कोई खाता नहीं, कोई सर्वर नहीं, कोई ट्रैकिंग नहीं।',
    onboardPrivacy2: 'आवाज़ Chrome में Google की स्पीच सेवा से पहचानी जाती है (ऑनलाइन) — ऑडियो डिवाइस पर नहीं, Google के सर्वर पर जाता है।',
    onboardPrivacy3: 'कुछ भी परिवार को अपने आप नहीं भेजा जाता — सिर्फ़ तब, जब आप “शेयर” या “परिवार को बताइए” दबाते हैं।',
    onboardPrivacy4: 'यह ऐप निदान नहीं करता और डॉक्टर की जगह नहीं लेता। यह एक प्रोटोटाइप है, मेडिकल डिवाइस नहीं। गंभीर लक्षण पर तुरंत परिवार या डॉक्टर से संपर्क करें।',
    onboardPrivacy5: 'आवाज़ से बोली गई बातें आस-पास सुनाई देती हैं — ऐप बोलकर जवाब देता है, इसलिए कमरे में मौजूद लोग दवाई के नाम और लक्षण सुन सकते हैं।',
    onboardSharedDevice: 'इस ऐप में कोई ताला या पिन नहीं है — फ़ोन जिसके हाथ में होगा, वह आपकी जानकारी देख, शेयर या मिटा सकता है।',
    onboardStart: 'मैं सहमत हूँ — शुरू कीजिए',
    onboardHearAgain: '🔊 फिर से सुनिए',
    spokenLabel: 'बोलसेहत कह रही है:',
    heardPrefix: 'आपने कहा:',
    listeningText: '🎙 सुन रहे हैं… कृपया बोलिए',
    listeningCountdown: '({seconds} सेकंड बचे)',
    listeningMic: 'सुन रहे हैं… कृपया बोलिए',
    stopBtn: '✋ रुकिए',
    tapMicAgain: 'बोलना रुक गया है — फिर से बोलने के लिए माइक दबाइए।',
    fallbackTitle: 'आवाज़ दो बार समझ नहीं आई',
    fallbackHint: 'कोई बात नहीं — नीचे बड़े बटन से काम चलाइए, बार-बार बोलने की ज़रूरत नहीं।',
    fallbackYes: '✅ हाँ',
    fallbackNo: '❌ नहीं',
    fallbackHelp: '🙏 मदद चाहिए',
    fallbackRetry: '🔄 फिर से कोशिश कीजिए',
    doseTitle: '1️⃣ दवाई ले ली — दर्ज कीजिए',
    doseHint: 'बोलिए: “मैंने बीपी की गोली ले ली” या “दवाई ले ली”',
    doseMic: '🎤 बोलिए — दवाई ले ली',
    doseMicAria: 'दवाई दर्ज करने के लिए बोलिए',
    doseChoiceQ: '❓ कौन सी दवाई ली? नीचे से चुनिए — या नाम बोलिए:',
    doseChoiceShowAll: 'और दवाइयाँ दिखाइए',
    confirmDoseBefore: 'क्या आपने ',
    confirmDoseAfter: ' ले ली है?',
    confirmDoseAria: 'दवाई की पुष्टि: {name}',
    yesCorrect: '✅ हाँ, सही है',
    noWrong: '❌ नहीं, गलत है',
    undoPrefix: 'पिछली दवाई गलत दर्ज हो गई हो तो',
    undoBtn: '↩ वापस लीजिए',
    remainingTitle: '2️⃣ आज की दवाई',
    remainingHint: 'बोलिए: “आज की कौन सी दवाई बची है?”',
    remainingBtn: '📋 आज की दवाई बताइए',
    remainingMic: '🎤 बोलिए — कौन सी दवाई बची है?',
    remainingMicAria: 'बची हुई दवाई पूछने के लिए बोलिए',
    notifOnBtn: '🔔 सूचना चालू है — बंद कीजिए',
    notifOffBtn: '🔔 सूचना चालू कीजिए',
    notifExplain: 'सूचना सिर्फ़ तब आएगी जब ऐप खुला हो — ऐप बंद हो तो कोई सूचना नहीं आएगी। सूचना फ़ोन की लॉक स्क्रीन पर दिखती है, पर उसमें दवाई का नाम नहीं होगा।',
    notifExplainUnderstand: 'समझ गया — सूचना चालू कीजिए',
    notifExplainCancel: 'नहीं, रहने दीजिए',
    noMeds: 'सूची में कोई दवाई नहीं है — नीचे से एक दवाई जोड़िए।',
    takenStatus: '✅ ली गई ({time})',
    takeBtn: 'ले ली ✓',
    removeBtn: 'हटाइए',
    removeAria: '{name} हटाइए',
    missedText: '⏰ छूटी हुई दवाई: {names} — कृपया ध्यान दीजिए।',
    demoTag: '(नमूना)',
    seedDemoNote: 'ऊपर (नमूना) लिखी दवाइयाँ सिर्फ़ उदाहरण हैं — अपनी असली दवाइयाँ जोड़िए और नमूना वाली हटा दीजिए।',
    symptomTitle: '3️⃣ तबीयत बताइए',
    symptomHint: 'बोलिए: “मुझे बुखार है” या “सिर में दर्द है” — ऐप {count} लक्षण समझता है',
    symptomMic: '🎤 बोलिए — तबीयत बताइए',
    symptomMicAria: 'लक्षण बताने के लिए बोलिए',
    symptomInputPlaceholder: 'यहाँ लिखिए: मुझे बुखार है',
    symptomInputAria: 'लक्षण लिखिए',
    symptomSendBtn: 'भेजिए',
    symptomAnswerMic: '🎤 बोलिए — जवाब दीजिए',
    symptomAnswerMicAria: 'सवाल का जवाब बोलकर दीजिए',
    pendingSummaryTitle: '📝 क्या यह सही है?',
    summarySymptomLabel: 'लक्षण:',
    summarySinceLabel: 'कब से:',
    summarySeverityLabel: 'कितना तेज़:',
    notToldSince: 'बताया नहीं',
    notToldSeverity: 'बताई नहीं',
    pendingHint: 'सही होने पर ही यह दर्ज होगा — गलत हो तो “नहीं” बोलिए या दबाइए।',
    confirmedTitle: '📝 लक्षण सारांश — दर्ज हो गया',
    generalAdvice: '💧 सामान्य सलाह: पानी पीजिए, आराम कीजिए। यह निदान या इलाज नहीं है — डॉक्टर से सलाह लें।',
    redFlagBanner: '🚨 कृपया तुरंत परिवार को सूचित करें! यह लक्षण गंभीर हो सकता है — तुरंत मदद लीजिए।',
    shareBtn: '📤 शेयर कीजिए',
    copyBtn: '📋 कॉपी कीजिए',
    copiedBtn: '✅ कॉपी हो गया — अभी भेजा नहीं गया',
    checkinTitle: '4️⃣ शाम की जाँच — आज कैसा रहा?',
    checkinHint: 'बोलिए: “आज अच्छा रहा” — या नीचे एक बटन दबाइए',
    checkinMic: '🎤 बोलिए — आज कैसा रहा?',
    checkinMicAria: 'शाम की जाँच के लिए बोलिए',
    moodLabelAccha: 'अच्छा',
    moodLabelTheek: 'ठीक-ठाक',
    moodLabelKharab: 'खराब',
    checkinLogged: 'आज की जाँच दर्ज है:',
    checkinConfirmAsk: 'आज {mood} रहा — क्या यह सही है? हाँ या नहीं बोलिए।',
    checkinReplaceAsk: 'आज की जाँच पहले से दर्ज है ({old}) — बदलकर {mood} करनी है? हाँ या नहीं बोलिए।',
    alertsTitle: '🚨 परिवार के लिए अलर्ट',
    alertsHint: 'लाल निशान या छूटी हुई दवाई पर यहाँ अलर्ट बनता है। इसे शेयर करके परिवार को बताइए — इस ऐप में SMS नहीं है, अलर्ट शेयर से ही परिवार तक पहुँचता है।',
    shareConsentNote: 'शेयर करने से पहले बुज़ुर्ग की सहमति ज़रूरी है — बिना सहमति के कुछ साझा नहीं होता।',
    shareConfirmAsk: 'पहली बार शेयर कर रहे हैं — क्या बुज़ुर्ग ने शेयर करने की सहमति दी है?',
    alertsEmpty: 'अभी कोई अलर्ट नहीं है।',
    alertShareBtn: '📤 परिवार को बताइए',
    alertMarkSeenBtn: '✅ इस डिवाइस पर देखा गया',
    alertSeenStatus: '✅ इस डिवाइस पर देखा गया',
    alertSentStatus: '📤 भेजा गया',
    alertCopiedStatus: '📤 कॉपी हो गया — अभी भेजा नहीं गया',
    alertsPendingOne: '1 अलर्ट अभी परिवार को नहीं बताया गया है।',
    alertsPendingMany: '{count} अलर्ट अभी परिवार को नहीं बताए गए हैं।',
    addTitle: '➕ नई दवाई जोड़िए',
    addHint: 'बोलिए: “विटामिन की गोली रात 9 बजे जोड़ो” — समय न बोलें तो ऐप पूछेगा, अंदाज़ा नहीं लगाएगा',
    addMic: '🎤 बोलिए — दवाई जोड़िए',
    addMicAria: 'नई दवाई जोड़ने के लिए बोलिए',
    addTimeMic: '🎤 बोलिए — समय बताइए',
    addTimeMicAria: 'दवाई का समय बोलिए',
    addConfirmBefore: 'क्या ',
    addConfirmAfter: ' जोड़नी है?',
    addConfirmNoTime: ' — समय बताइए',
    addNamePlaceholder: 'दवाई का नाम',
    addNameAria: 'दवाई का नाम',
    addTimeAria: 'समय',
    addTimeLabel: 'समय',
    addTimeChipsLabel: 'जल्दी समय चुनिए:',
    addNeedBoth: 'जोड़ने के लिए नाम और समय दोनों चाहिए।',
    addBtn: 'जोड़िए',
    logTitle: '📅 आज का हिसाब ({date})',
    logTaken: '✅ ली गई: {taken} / {total}',
    logRemaining: '⏳ बची हुई: {remaining}',
    logTakenLine: '✅ {name} — {time} बजे ली',
    logPendingLine: '⬜ {name} — {time}',
    clearLogBtn: 'आज का हिसाब मिटाइए',
    clearLogConfirmAsk: 'क्या आज का हिसाब मिटाना है?',
    clearLogDone: 'आज का हिसाब मिटा दिया गया है।',
    undoDoseBtn: '↩ यह खुराक हटाइए',
    undoDoseDone: '{name} की आज की खुराक हिसाब से हटा दी गई है।',
    doseShareTitle: 'बोलसेहत — दवाई',
    doseShareText: 'बोलसेहत — दवाई ({date})\n{name} — {time} बजे ली गई।\nनोट: यह निदान नहीं है। कृपया डॉक्टर से सलाह लें।',
    doseShareCopied: 'दवाई की जानकारी कॉपी हो गई है — अभी भेजी नहीं गई है।',
    doseShareCopyFail: 'कॉपी नहीं हो पाया। कृपया दवाई और समय नीचे से पढ़कर बता दीजिए।',
    footerPrivacy: 'बोलसेहत — कोई खाता नहीं, कोई कुंजी नहीं। दर्ज की गई सेहत की जानकारी सिर्फ़ इसी ब्राउज़र में रहती है; बोले गए शब्द ऑडियो के रूप में Google की स्पीच सेवा को जाते हैं — ऐप खुद कोई आवाज़ रिकॉर्ड या स्टोर नहीं करता।',
    footerMedical: 'यह ऐप डॉक्टर की जगह नहीं लेता। गंभीर लक्षण पर तुरंत परिवार या डॉक्टर से संपर्क करें।',
    footerSharedDevice: 'कोई ताला नहीं: फ़ोन जिसके हाथ में हो, वह यह जानकारी देख सकता है।',
    footerPrototype: 'प्रोटोटाइप — मेडिकल डिवाइस नहीं',
    wipeBtn: '🗑 मेरी सारी जानकारी मिटाइए',
    wipeConfirmAsk: 'सारी जानकारी (दवाइयाँ, हिसाब, लक्षण, अलर्ट) इस ब्राउज़र से मिटानी है? यह वापस नहीं आएगी।',
    wipeConfirmAsk2: 'पक्का? यह आखिरी मौका है — सारी जानकारी हमेशा के लिए मिट जाएगी, वापस नहीं आएगी।',
    wipeDone: 'आपकी सारी जानकारी मिटा दी गई है। दवाई की सूची अब खाली है — नई दवाई नीचे से जोड़िए।',
    deleteMedAsk: 'क्या {name} सूची से हटानी है?',
    voicePrefix: 'आवाज़: ',
    voiceReady: 'हिंदी आवाज़ तैयार है (नेटवर्क वाली आवाज़ हो सकती है)',
    voiceFallback: 'हिंदी आवाज़ नहीं मिली — ब्राउज़र की डिफ़ॉल्ट आवाज़ इस्तेमाल होगी (नेटवर्क वाली हो सकती है)',
    voiceNone: 'आवाज़ जवाब (TTS) इस ब्राउज़र में नहीं है',
    doseReminder: '{name} का समय हो गया है। कृपया दवाई ले लीजिए।',
    notifTitle: 'बोलसेहत',
    notifBodyGeneric: 'दवाई का समय हो गया है — ऐप खोलिए।',
    missedAlert: 'छूटी हुई दवाई: {name} ({time}) — अभी तक नहीं ली गई।',
    missedSpoken: '{name} छूट गई है। कृपया ध्यान दीजिए, और परिवार को बताइए।',
    stopOk: 'ठीक है, रुक गए। जब तैयार हों, फिर से बोलिए।',
    srUnsupportedSpoken: 'माफ़ कीजिए, इस ब्राउज़र में आवाज़ से बोलना नहीं चलता। कृपया Chrome या Edge ब्राउज़र इस्तेमाल करें — और आवाज़ के लिए इंटरनेट चाहिए। नीचे बटन से भी काम चल जाएगा।',
    micDenied: 'माइक की अनुमति नहीं मिली है। कृपया ब्राउज़र के पते वाले हिस्से में ताले के निशान पर जाकर माइक को अनुमति दीजिए, फिर दोबारा कोशिश कीजिए। नीचे बटन और लिखने का विकल्प भी काम करेंगे।',
    micMissing: 'माइक नहीं मिला — कृपया जाँचिए कि माइक जुड़ा है या नहीं। नीचे बटन और लिखने का विकल्प काम करेंगे।',
    micNetwork: 'आवाज़ पहचानने के लिए इंटरनेट चाहिए — अभी कनेक्शन नहीं मिल रहा। कृपया इंटरनेट जाँचकर फिर कोशिश कीजिए।',
    micLangUnsupported: 'इस ब्राउज़र में हिंदी आवाज़ नहीं चलती। कृपया Chrome या Edge इस्तेमाल करें।',
    micGeneric: 'माफ़ कीजिए, आवाज़ सुनाई नहीं दी। कृपया फिर से बोलिए, या नीचे बटन दबाइए।',
    continuePrompt: 'कृपया पूरा बोलिए — मैं अभी सुन रहा हूँ।',
    switchLeaving: 'ठीक है, इसे छोड़ दिया — अब आप क्या करना चाहते हैं?',
    micStartFail: 'आवाज़ शुरू नहीं हो पाई। कृपया फिर से कोशिश कीजिए।',
    saveFailDose: 'दवाई दर्ज नहीं हो पाई — आपके ब्राउज़र में जानकारी सहेजी नहीं जा रही है। कृपया प्राइवेट मोड से बाहर आकर फिर कोशिश कीजिए।',
    weekAckSummary: 'इस हफ़्ते: {total} रेड-फ़्लैग अलर्ट (लक्षणों वाले ही) में से {within10} दस मिनट के अंदर स्वीकार हुए ({pct}%)।',
    weekAckNone: 'इस हफ़्ते कोई रेड-फ़्लैग अलर्ट नहीं है।',
    weekVoiceShare: 'इस हफ़्ते आवाज़ से शुरू: {voice} / {scheduled} तय खुराकें ({pct}%)।',
    weekVoiceFirst: 'पहला हफ़्ता ({start} से {end}): आवाज़ से शुरू {voice} / {scheduled} ({pct}%) — पायलट तुलना के लिए आधार।',
    weekVoiceFirstPartial: 'ध्यान दें: पहले हफ़्ते में सिर्फ़ {days} दिन दर्ज हैं, इसलिए आधार-मान कम दिख सकता है — तुलना तभी सही है जब पहला हफ़्ता पूरा 7 दिन हो।',
    deleteMedSaveFail: 'दवाई हटाई नहीं जा सकी — जानकारी सहेजी नहीं जा रही है। कृपया प्राइवेट मोड से बाहर आकर फिर कोशिश कीजिए।',
    alertsShowing: 'कुल {total} में से {shown} अलर्ट दिखाए जा रहे हैं।',
    alertsShowAll: 'सभी अलर्ट दिखाइए',
    alertsShowLess: 'कम दिखाइए',
    moreNames: 'और {count} दवाइयाँ',
    undoDone: 'ठीक है, पिछली दवाई का हिसाब हटा दिया गया है।',
    undoFailed: 'हिसाब हटाया नहीं जा पाया — जानकारी सहेजी नहीं जा रही है।',
    doseConfirmNo: 'ठीक है, दर्ज नहीं किया। कृपया दवाई का नाम फिर से बोलिए।',
    doseSayYesNo: 'कृपया हाँ या नहीं बोलिए — क्या आपने यह दवाई ले ली है?',
    tapConfirmNo: 'ठीक है, दर्ज नहीं किया।',
    tapSayYesNo: 'कृपया हाँ या नहीं बोलिए।',
    doseWhichOne: 'कौन सी दवाई ली — {names} में से कौन सी? कृपया नाम बोलिए।',
    allDosesDone: 'आज की सारी दवाइयाँ पहले ही दर्ज हो चुकी हैं।',
    doseNotUnderstood: 'माफ़ कीजिए, कौन सी दवाई ली, यह समझ नहीं आया। कृपया दवाई का नाम बोलिए, जैसे — बीपी की गोली ले ली।',
    doseAlreadyTaken: '{name} आज पहले ही दर्ज हो चुकी है।',
    doseConfirmAsk: 'आपने कहा — {name} ले ली है। क्या यह सही है? हाँ या नहीं बोलिए।',
    doseLogged: 'बहुत बढ़िया! {name} दर्ज हो गई है। समय {time}। स्वस्थ रहिए।',
    tapDoseAsk: 'क्या आपने {name} ले ली है? हाँ या नहीं दबाइए।',
    tapDoseLogged: '{name} दर्ज हो गई है।',
    medRemoved: '{name} सूची से हटा दी गई है।',
    noMedsSpoken: 'सूची में कोई दवाई नहीं है। पहले नीचे से एक दवाई जोड़िए।',
    allDoneCongrats: 'बधाई हो! आज की सारी दवाइयाँ ले ली गई हैं।',
    remainingList: 'आज की बची हुई दवाइयाँ: {names}।',
    symptomNotUnderstood: 'माफ़ कीजिए, लक्षण समझ नहीं आया। कृपया बताइए — जैसे, मुझे बुखार है।',
    kalQuestion: 'कल से मतलब — बीता हुआ कल, या आने वाला कल? कृपया बताइए।',
    kalFuture: 'आने वाला कल अभी आया नहीं है — लक्षण कब से है, यह बीते हुए समय से ही बताया जा सकता है। कृपया बताइए: आज से है, या बीते कल से?',
    kalSinceQuestion: 'लक्षण कब से है — आज से, या बीते कल से?',
    sinceQuestion: 'यह कब से है? आज से, कल से, या कितने दिन से?',
    severityQuestion: 'यह कितना तेज़ है — हल्का, मध्यम, या तेज़?',
    sinceUnclear: 'कब से है, यह अभी साफ़ नहीं हुआ — कृपया बताइए: आज से, कल से, या कितने दिन से?',
    severityUnclear: 'कितना तेज़ है, यह अभी साफ़ नहीं हुआ — कृपया बताइए: हल्का, मध्यम, या तेज़?',
    symptomConfirm: 'आपने कहा — {labels} है{sincePart}{severityPart}। क्या यह सही है? हाँ या नहीं बोलिए।',
    symptomConfirmNo: 'ठीक है, सारांश अभी सहेजा नहीं गया। बताइए क्या गलत है।',
    symptomCorrectQuestion: 'क्या गलत है — लक्षण, कब से, या कितना तेज़? बताइए।',
    symptomConfirmAskYesNo: 'कृपया हाँ या नहीं बोलिए — क्या यह सारांश सही है?',
    redFlagAlert: 'लाल निशान: {labels}{sincePart}{severityPart} — कृपया तुरंत परिवार को सूचित करें।',
    symptomSavedRed: 'सारांश दर्ज हो गया है। यह लक्षण गंभीर हो सकता है — कृपया तुरंत परिवार को सूचित करें।',
    symptomSaved: 'सारांश दर्ज हो गया है।',
    summaryTitle: 'बोलसेहत — लक्षण सारांश',
    summaryDate: 'तारीख: {date}',
    summarySymptoms: 'लक्षण: {labels}',
    summarySince: 'कब से: {since}',
    summarySeverity: 'कितना तेज़: {severity}',
    summaryRed: '⚠ ज़रूरी: कृपया तुरंत परिवार को सूचित करें।',
    summaryNote: 'नोट: यह निदान नहीं है। कृपया डॉक्टर से सलाह लें।',
    summaryCopied: 'सारांश कॉपी हो गया है — अभी भेजा नहीं गया है। अब आप इसे परिवार या डॉक्टर को भेज सकते हैं — जैसे WhatsApp पर।',
    summaryCopyFail: 'कॉपी नहीं हो पाया। कृपया नीचे लिखा सारांश खुद लिख लीजिए।',
    alertShareTitle: 'बोलसेहत — अलर्ट',
    alertShareText: 'बोलसेहत — अलर्ट ({date} {time})\n{text}\nनोट: यह निदान नहीं है। कृपया डॉक्टर से सलाह लें।',
    alertCopied: 'अलर्ट कॉपी हो गया है — अभी भेजा नहीं गया है। अब इसे परिवार को भेज दीजिए, जैसे WhatsApp पर।',
    alertCopyFail: 'कॉपी नहीं हो पाया। कृपया अलर्ट नीचे से पढ़कर परिवार को बता दीजिए।',
    addMedAskTime: 'कृपया {name} का समय बोलिए — जैसे, सुबह 8 बजे।',
    addMedConfirm: 'आपने कहा — {name}, {time}। क्या यह सही है? हाँ या नहीं बोलिए।',
    addMedNo: 'ठीक है, दवाई नहीं जोड़ी गई।',
    addMedConfirmAsk: 'कृपया हाँ या नहीं बोलिए — क्या यह दवाई और समय सही है?',
    addMedNotUnderstood: 'दवाई का नाम समझ नहीं आया। कृपया नाम बोलिए, जैसे — बीपी की गोली सुबह 8 बजे।',
    addMedAskTime2: 'आपने कहा — {name}। इसका समय क्या है? कृपया बोलिए, जैसे सुबह 8 बजे।',
    addMedExists: '{name} पहले से सूची में है।',
    addMedSaveFail: 'दवाई जोड़ी नहीं जा पाई — आपके ब्राउज़र में जानकारी सहेजी नहीं जा रही है।',
    addMedAdded: '{name} जोड़ दी गई है, समय {time}।',
    addMedInvalidTime: 'समय खाली है या गलत है — कृपया सही समय डालिए, जैसे सुबह 8 बजे।',
    addMedCap: '50 से ज़्यादा दवाइयाँ नहीं जोड़ी जा सकतीं। पहले कोई दवाई हटाइए, फिर नई जोड़िए।',
    // General questions (rule-based layer, src/lib/questions.js).
    qListMeds: 'आपकी दवाइयाँ: {list}।',
    qListMedsEmpty: 'अभी कोई दवाई नहीं है।',
    qNextDose: 'अगली दवाई {name} है, {time}।',
    qNextDoseTomorrow: 'आज की सभी दवाइयाँ हो गई हैं। कल की पहली दवाई {name}, {time}।',
    qTakenToday: 'आज आपने लिया: {list}।',
    qTakenTodayNone: 'आज अभी कोई दवाई नहीं ली है।',
    qTakenYes: 'हाँ — आज आपने {name} {time} ली है।',
    qTakenNo: 'नहीं — आज आपने {name} अभी नहीं ली है। {time} पर लेनी है।',
    qTakenUnknown: 'वह दवाई मुझे नहीं मिली — {name} आपकी सूची में नहीं है।',
    qCount: 'आपके पास {count} दवाइयाँ हैं।',
    qTimeNow: 'अभी {time} है।',
    qHelp: 'मैं आपकी दवाइयों में मदद करता हूँ — दवाई ली हो तो बता दीजिए, बाकी दवाइयाँ पूछिए, अगली दवाई का समय पूछिए, या नई दवाई जोड़िए।',
    qNotUnderstood: 'मुझे यह समझ नहीं आया। आप दवाइयाँ, अगली दवाई, आज क्या लिया, या समय पूछ सकते हैं।',
    checkinSaveFail: 'आज का हाल दर्ज नहीं हो पाया — जानकारी सहेजी नहीं जा रही है।',
    checkinNotUnderstood: 'माफ़ कीजिए, समझ नहीं आया। कृपया बताइए — आज अच्छा, ठीक-ठाक, या खराब रहा?',
    checkinKharabAlert: 'शाम की जाँच: आज तबीयत खराब है ({date}) — कृपया परिवार से बात कीजिए।',
    notifUnsupported: 'इस ब्राउज़र में सूचना नहीं चलती। आवाज़ वाला रिमाइंडर ऐप खुला हो तब भी काम करेगा।',
    notifEnabled: 'सूचना चालू हो गई है। दवाई का समय होने पर सूचना भी आएगी।',
    notifDenied: 'सूचना की अनुमति नहीं मिली — कोई बात नहीं, आवाज़ वाला रिमाइंडर ऐप खुला हो तब काम करेगा।',
    notifOff: 'सूचना बंद कर दी गई है — आवाज़ वाला रिमाइंडर चलता रहेगा।',
    fallbackHelpCreated: 'मदद के लिए अलर्ट बन गया है — नीचे अलर्ट से परिवार को भेज दीजिए, या परिवार को फोन कीजिए।',
    fallbackHelpAlert: 'मदद चाहिए — आवाज़ समझ नहीं आ रही है। कृपया परिवार से संपर्क कीजिए।',
    helpConfirmAsk: 'सच में मदद चाहिए? “हाँ” दबाइए — परिवार के लिए अलर्ट बनेगा।',
    helpCancelled: 'ठीक है, मदद का अलर्ट नहीं बना।',
    fallbackWhichOne: 'कौन सी दवाई ले ली है? {names} में से नीचे बटन दबाकर चुनिए।',
    fallbackNoPending: 'ठीक है — बटन से काम चलाइए, या फिर से बोलिए।',
    doseConfirmNoTap: 'ठीक है, दर्ज नहीं किया। फिर से बोलिए।',
    ansSinceToday: 'आज से',
    ansSinceYesterday: 'कल से',
    ansSince2Days: '2 दिन से',
    ansSince1Week: '1 हफ्ते से',
    ansKalPast: 'बीता कल',
    ansKalFuture: 'आने वाला कल',
    ansSeverityMild: 'हल्का',
    ansSeverityMedium: 'मध्यम',
    ansSeverityStrong: 'तेज़',
  },
  en: {
    greeting: 'Hello! I am BolSehat. Record a medicine by speaking, or tell me your symptoms.',
    tagline: 'Speak your medicine, speak your health — a voice companion for elders',
    langToggleToEnglish: 'English',
    langToggleToHindi: 'हिंदी',
    langToggleAriaEn: 'Switch to English',
    langToggleAriaHi: 'हिंदी में बदलें',
    sectionToggleAria: 'Show or hide section: {section}',
    helpBtn: '? Help — how to use',
    helpBtnAria: 'Help — see how to use again',
    srUnsupported: '⚠ Voice input (Speech Recognition) does not work in this browser. For voice, please use Chrome or Edge — and voice needs the internet. The buttons and typing below will still work.',
    saveFailed: '⚠ Information is not being saved in this browser (it may be private mode). Even recorded medicines will not be saved — please open in normal mode.',
    dataDamaged: '⚠ Some saved information was damaged — the damaged parts were removed and the good parts were kept. Please check them.',
    dataDamagedDismiss: 'Got it',
    onboardTitle: 'First time? It is very easy',
    onboardHint: 'In BolSehat everything happens by speaking — speaking is enough; typing is only a fallback.',
    onboardStep1: '1️⃣ When you have taken a medicine, tap the mic and say — “I took the BP tablet”',
    onboardStep2: '2️⃣ Ask which medicines are left today — “Which medicines are left?”',
    onboardStep3: '3️⃣ If you feel unwell, say — “I have a fever”',
    onboardStep4: '4️⃣ In the evening, tell me — today was good, okay, or bad',
    onboardAutoListen: 'After each reply the app listens again on its own — tap the mic once; tap “Stop” to end it.',
    onboardSpoken: 'In BolSehat everything happens by speaking. When you have taken a medicine, tap the mic and say so. Ask which medicines are left today. If you feel unwell, say so. In the evening, tell me how today was. After each reply the app listens again on its own — tap the mic once. Nothing goes to your family on its own; there is no lock on this app. Your voice is recognised by Google’s speech service — the audio goes to Google’s servers.',
    onboardPrivacyTitle: '🔒 Your information and safety',
    onboardPrivacy1: 'Your medicines and records stay only on this device — no account, no server, no tracking.',
    onboardPrivacy2: 'Your voice is recognised by Google’s speech service in Chrome (online) — the audio goes to Google’s servers, not just your device.',
    onboardPrivacy3: 'Nothing is sent to your family automatically — only when you tap “Share” or “Tell family”.',
    onboardPrivacy4: 'This app does not diagnose and is not a substitute for a doctor. It is a prototype, not a medical device. For serious symptoms, contact your family or doctor immediately.',
    onboardPrivacy5: 'Spoken words can be heard nearby — the app answers aloud, so people in the room can hear medicine names and symptoms.',
    onboardSharedDevice: 'This app has no lock or PIN — anyone holding the phone can see, share or erase your information.',
    onboardStart: 'I agree — let’s start',
    onboardHearAgain: '🔊 Hear it again',
    spokenLabel: 'BolSehat says:',
    heardPrefix: 'You said:',
    listeningText: '🎙 Listening… please speak',
    listeningCountdown: '({seconds}s left)',
    listeningMic: 'Listening… please speak',
    stopBtn: '✋ Stop',
    tapMicAgain: 'Listening has stopped — tap the mic to speak again.',
    fallbackTitle: 'Your voice was not understood twice',
    fallbackHint: 'No problem — use the big buttons below, no need to keep speaking.',
    fallbackYes: '✅ Yes',
    fallbackNo: '❌ No',
    fallbackHelp: '🙏 I need help',
    fallbackRetry: '🔄 Try again',
    doseTitle: '1️⃣ Took your medicine — record it',
    doseHint: 'Say: “I took the BP tablet” or “I took my medicine”',
    doseMic: '🎤 Speak — I took my medicine',
    doseMicAria: 'Speak to record a dose',
    doseChoiceQ: '❓ Which medicine did you take? Choose below — or say the name:',
    doseChoiceShowAll: 'Show more medicines',
    confirmDoseBefore: 'Did you take ',
    confirmDoseAfter: '?',
    confirmDoseAria: 'Confirm the dose: {name}',
    yesCorrect: '✅ Yes, correct',
    noWrong: '❌ No, wrong',
    undoPrefix: 'If the last dose was recorded by mistake',
    undoBtn: '↩ Undo it',
    remainingTitle: '2️⃣ Today’s medicines',
    remainingHint: 'Say: “Which medicines are left today?”',
    remainingBtn: '📋 Tell me today’s medicines',
    remainingMic: '🎤 Speak — which medicines are left?',
    remainingMicAria: 'Speak to ask which medicines are left',
    notifOnBtn: '🔔 Notifications are on — turn off',
    notifOffBtn: '🔔 Turn on notifications',
    notifExplain: 'Notifications arrive only while the app is open — nothing arrives when the app is closed. A notification shows on the lock screen, but it will not name any medicine.',
    notifExplainUnderstand: 'I understand — turn on notifications',
    notifExplainCancel: 'No, leave it off',
    noMeds: 'There is no medicine in the list — add one below.',
    takenStatus: '✅ Taken ({time})',
    takeBtn: 'Taken ✓',
    removeBtn: 'Remove',
    removeAria: 'Remove {name}',
    missedText: '⏰ Missed medicine: {names} — please note.',
    demoTag: '(demo)',
    seedDemoNote: 'Medicines marked (demo) above are only examples — add your real medicines and remove the demo ones.',
    symptomTitle: '3️⃣ Tell me how you feel',
    symptomHint: 'Say: “I have a fever” or “I have a headache” — the app understands {count} symptoms',
    symptomMic: '🎤 Speak — tell me your symptoms',
    symptomMicAria: 'Speak to describe your symptoms',
    symptomInputPlaceholder: 'Type here: I have a fever',
    symptomInputAria: 'Type your symptoms',
    symptomSendBtn: 'Send',
    symptomAnswerMic: '🎤 Speak — answer the question',
    symptomAnswerMicAria: 'Answer the question by speaking',
    pendingSummaryTitle: '📝 Is this correct?',
    summarySymptomLabel: 'Symptoms:',
    summarySinceLabel: 'Since:',
    summarySeverityLabel: 'How severe:',
    notToldSince: 'Not told',
    notToldSeverity: 'Not told',
    pendingHint: 'It will be recorded only if correct — if wrong, say or tap “No”.',
    confirmedTitle: '📝 Symptom summary — recorded',
    generalAdvice: '💧 General advice: drink water and rest. This is not a diagnosis or treatment — consult a doctor.',
    redFlagBanner: '🚨 Please tell your family immediately! This symptom can be serious — get help now.',
    shareBtn: '📤 Share',
    copyBtn: '📋 Copy',
    copiedBtn: '✅ Copied — not yet sent',
    checkinTitle: '4️⃣ Evening check-in — how was today?',
    checkinHint: 'Say: “Today was good” — or tap a button below',
    checkinMic: '🎤 Speak — how was today?',
    checkinMicAria: 'Speak for the evening check-in',
    moodLabelAccha: 'Good',
    moodLabelTheek: 'Okay',
    moodLabelKharab: 'Bad',
    checkinLogged: 'Today’s check-in is recorded:',
    checkinConfirmAsk: 'Today was {mood} — is that correct? Say yes or no.',
    checkinReplaceAsk: 'Today’s check-in is already recorded ({old}) — change it to {mood}? Say yes or no.',
    alertsTitle: '🚨 Alerts for family',
    alertsHint: 'An alert appears here for a red flag or a missed medicine. Share it to tell your family — this app has no SMS, so the alert reaches family only when you share it.',
    shareConsentNote: 'Sharing needs the elder’s agreement first — nothing is shared without it.',
    shareConfirmAsk: 'Sharing for the first time — has the elder agreed to share?',
    alertsEmpty: 'There are no alerts right now.',
    alertShareBtn: '📤 Tell family',
    alertMarkSeenBtn: '✅ Seen on this device',
    alertSeenStatus: '✅ Marked as seen on this device',
    alertSentStatus: '📤 Sent',
    alertCopiedStatus: '📤 Copied — not yet sent',
    alertsPendingOne: '1 alert has not been shared with family yet.',
    alertsPendingMany: '{count} alerts have not been shared with family yet.',
    addTitle: '➕ Add a new medicine',
    addHint: 'Say: “Add the vitamin tablet at 9 at night” — if you do not say a time, the app will ask; it will never guess',
    addMic: '🎤 Speak — add a medicine',
    addMicAria: 'Speak to add a new medicine',
    addTimeMic: '🎤 Speak — tell me the time',
    addTimeMicAria: 'Speak the medicine time',
    addConfirmBefore: 'Add ',
    addConfirmAfter: '?',
    addConfirmNoTime: ' — please tell the time',
    addNamePlaceholder: 'Medicine name',
    addNameAria: 'Medicine name',
    addTimeAria: 'Time',
    addTimeLabel: 'Time',
    addTimeChipsLabel: 'Quick times:',
    addNeedBoth: 'To add a medicine, both a name and a time are needed.',
    addBtn: 'Add',
    logTitle: '📅 Today’s log ({date})',
    logTaken: '✅ Taken: {taken} / {total}',
    logRemaining: '⏳ Remaining: {remaining}',
    logTakenLine: '✅ {name} — taken at {time}',
    logPendingLine: '⬜ {name} — {time}',
    clearLogBtn: 'Clear today’s log',
    clearLogConfirmAsk: 'Clear today’s log?',
    clearLogDone: 'Today’s log has been cleared.',
    undoDoseBtn: '↩ Undo this dose',
    undoDoseDone: 'Today’s dose of {name} has been removed from the log.',
    doseShareTitle: 'BolSehat — medicine',
    doseShareText: 'BolSehat — medicine ({date})\n{name} — taken at {time}.\nNote: this is not a diagnosis. Please consult a doctor.',
    doseShareCopied: 'Medicine details copied — not yet sent.',
    doseShareCopyFail: 'Could not copy. Please read the medicine and time below and share them.',
    footerPrivacy: 'BolSehat — no account, no keys. Logged health data stays on this device; spoken words go to Google’s speech service as audio — the app itself records or stores no audio.',
    footerMedical: 'This app is not a substitute for a doctor. For serious symptoms, contact your family or doctor immediately.',
    footerSharedDevice: 'No lock: anyone holding the phone can see this information.',
    footerPrototype: 'Prototype — not a medical device',
    wipeBtn: '🗑 Erase all my information',
    wipeConfirmAsk: 'Erase all information (medicines, log, symptoms, alerts) from this browser? It will not come back.',
    wipeConfirmAsk2: 'Are you sure? This is the last chance — all information will be erased forever and cannot come back.',
    wipeDone: 'All your information has been erased. The medicine list is now empty — add a new medicine below.',
    deleteMedAsk: 'Remove {name} from the list?',
    voicePrefix: 'Voice: ',
    voiceReady: 'English voice is ready (a network voice is possible)',
    voiceFallback: 'English voice not found — the browser’s default voice will be used (it may be a network voice)',
    voiceNone: 'Voice replies (TTS) are not available in this browser',
    doseReminder: 'It is time for {name}. Please take your medicine.',
    notifTitle: 'BolSehat',
    notifBodyGeneric: 'Time for your medicine — open the app.',
    missedAlert: 'Missed medicine: {name} ({time}) — not taken yet.',
    missedSpoken: '{name} was missed. Please note this and tell your family.',
    stopOk: 'Okay, stopped. Speak again when you are ready.',
    srUnsupportedSpoken: 'Sorry, voice input does not work in this browser. Please use Chrome or Edge — and voice needs the internet. The buttons below will still work.',
    micDenied: 'Microphone permission was not given. Please tap the lock icon in the browser address bar, allow the microphone, then try again. The buttons and typing below will also work.',
    micMissing: 'No microphone was found — please check that a microphone is connected. The buttons and typing below will work.',
    micNetwork: 'Voice recognition needs the internet — there is no connection right now. Please check the internet and try again.',
    micLangUnsupported: 'This browser does not support English voice. Please use Chrome or Edge.',
    micGeneric: 'Sorry, I did not hear your voice. Please speak again, or tap a button below.',
    continuePrompt: 'Please go on — I am still listening.',
    switchLeaving: 'Okay, leaving that — what would you like to do?',
    micStartFail: 'Voice input could not start. Please try again.',
    saveFailDose: 'The medicine could not be recorded — your browser is not saving information. Please leave private mode and try again.',
    weekAckSummary: 'This week: {within10} of {total} red-flag alerts (symptom red flags only) acknowledged within 10 minutes ({pct}%).',
    weekAckNone: 'No red-flag alerts this week.',
    weekVoiceShare: 'This week started by voice: {voice} of {scheduled} scheduled doses ({pct}%).',
    weekVoiceFirst: 'First week ({start} to {end}): {voice} of {scheduled} started by voice ({pct}%) — the pilot baseline.',
    weekVoiceFirstPartial: 'Note: only {days} days were logged in the first week, so the baseline may read low — the comparison is meaningful once a full 7 days exist.',
    deleteMedSaveFail: 'The medicine could not be removed — your browser is not saving information. Please leave private mode and try again.',
    alertsShowing: 'Showing {shown} of {total} alerts.',
    alertsShowAll: 'Show all alerts',
    alertsShowLess: 'Show fewer',
    moreNames: 'and {count} more',
    undoDone: 'Okay, the last dose has been removed from the log.',
    undoFailed: 'The log entry could not be removed — information is not being saved.',
    doseConfirmNo: 'Okay, not recorded. Please say the medicine name again.',
    doseSayYesNo: 'Please say yes or no — did you take this medicine?',
    tapConfirmNo: 'Okay, not recorded.',
    tapSayYesNo: 'Please say yes or no.',
    doseWhichOne: 'Which medicine did you take — which of {names}? Please say the name.',
    allDosesDone: 'All of today’s medicines are already recorded.',
    doseNotUnderstood: 'Sorry, I did not understand which medicine you took. Please say the medicine name, for example — I took the BP tablet.',
    doseAlreadyTaken: '{name} is already recorded for today.',
    doseConfirmAsk: 'You said — you took {name}. Is that correct? Say yes or no.',
    doseLogged: 'Very good! {name} is recorded. Time {time}. Stay healthy.',
    tapDoseAsk: 'Did you take {name}? Press yes or no.',
    tapDoseLogged: '{name} is recorded.',
    medRemoved: '{name} has been removed from the list.',
    noMedsSpoken: 'There is no medicine in the list. First add a medicine below.',
    allDoneCongrats: 'Congratulations! All of today’s medicines have been taken.',
    remainingList: 'Medicines still left today: {names}.',
    symptomNotUnderstood: 'Sorry, I did not understand the symptom. Please tell me — for example, I have a fever.',
    kalQuestion: '“Yesterday” or “tomorrow” — which do you mean? Please tell me.',
    kalFuture: 'Tomorrow has not come yet — a symptom can only be described from the past. Please tell me: is it from today, or from yesterday?',
    kalSinceQuestion: 'Since when is the symptom — today, or yesterday?',
    sinceQuestion: 'Since when is it? Today, yesterday, or how many days?',
    severityQuestion: 'How severe is it — mild, moderate, or severe?',
    sinceUnclear: 'It is still not clear since when — please tell me: today, yesterday, or how many days?',
    severityUnclear: 'It is still not clear how severe — please tell me: mild, moderate, or severe?',
    symptomConfirm: 'You said — {labels}{sincePart}{severityPart}. Is that correct? Say yes or no.',
    symptomConfirmNo: 'Okay, the summary is not saved yet. Tell me what is wrong.',
    symptomCorrectQuestion: 'What is wrong — the symptom, since when, or how severe? Tell me.',
    symptomConfirmAskYesNo: 'Please say yes or no — is this summary correct?',
    redFlagAlert: 'Red flag: {labels}{sincePart}{severityPart} — please tell your family immediately.',
    symptomSavedRed: 'The summary is recorded. This symptom can be serious — please tell your family immediately.',
    symptomSaved: 'The summary is recorded.',
    summaryTitle: 'BolSehat — symptom summary',
    summaryDate: 'Date: {date}',
    summarySymptoms: 'Symptoms: {labels}',
    summarySince: 'Since: {since}',
    summarySeverity: 'How severe: {severity}',
    summaryRed: '⚠ Important: please tell your family immediately.',
    summaryNote: 'Note: this is not a diagnosis. Please consult a doctor.',
    summaryCopied: 'Summary copied — not yet sent. You can now send it to family or your doctor — for example on WhatsApp.',
    summaryCopyFail: 'Could not copy. Please write down the summary below yourself.',
    alertShareTitle: 'BolSehat — alert',
    alertShareText: 'BolSehat — alert ({date} {time})\n{text}\nNote: this is not a diagnosis. Please consult a doctor.',
    alertCopied: 'Alert copied — not yet sent. Please send it to your family now, for example on WhatsApp.',
    alertCopyFail: 'Could not copy. Please read the alert below and tell your family.',
    addMedAskTime: 'Please say the time for {name} — for example, 8 in the morning.',
    addMedConfirm: 'You said — {name}, {time}. Is that correct? Say yes or no.',
    addMedNo: 'Okay, the medicine was not added.',
    addMedConfirmAsk: 'Please say yes or no — are this medicine and time correct?',
    addMedNotUnderstood: 'I did not understand the medicine name. Please say the name, for example — BP tablet at 8 in the morning.',
    addMedAskTime2: 'You said — {name}. What time is it? Please say, for example 8 in the morning.',
    addMedExists: '{name} is already in the list.',
    addMedSaveFail: 'The medicine could not be added — your browser is not saving information.',
    addMedAdded: '{name} has been added, at {time}.',
    addMedInvalidTime: 'The time is empty or invalid — please enter a correct time, for example 8 in the morning.',
    addMedCap: 'You cannot add more than 50 medicines. Remove one first, then add a new one.',
    // General questions (rule-based layer, src/lib/questions.js).
    qListMeds: 'Your medicines: {list}.',
    qListMedsEmpty: 'You have no medicines yet.',
    qNextDose: 'Your next dose is {name} at {time}.',
    qNextDoseTomorrow: "All doses are done for today. Tomorrow's first dose is {name} at {time}.",
    qTakenToday: 'Today you took: {list}.',
    qTakenTodayNone: "You haven't taken any medicine yet today.",
    qTakenYes: 'Yes — you took {name} at {time} today.',
    qTakenNo: "No — you haven't taken {name} yet today. It is due at {time}.",
    qTakenUnknown: "I couldn't find that medicine — {name} is not in your list.",
    qCount: 'You have {count} medicines.',
    qTimeNow: 'It is {time} now.',
    qHelp: 'I help with your medicines — tell me when you take one, ask what is left, when the next dose is, or add a new medicine.',
    qNotUnderstood: "I didn't understand that. You can ask about your medicines, the next dose, what you took today, or the time.",
    checkinSaveFail: 'Today’s check-in could not be recorded — information is not being saved.',
    checkinNotUnderstood: 'Sorry, I did not understand. Please tell me — was today good, okay, or bad?',
    checkinKharabAlert: 'Evening check-in: feeling unwell today ({date}) — please talk to your family.',
    notifUnsupported: 'Notifications do not work in this browser. The voice reminder will still work while the app is open.',
    notifEnabled: 'Notifications are on. You will also get a notification when it is time for a medicine.',
    notifDenied: 'Notification permission was not given — no problem, the voice reminder will still work while the app is open.',
    notifOff: 'Notifications are off — the voice reminder will keep working.',
    fallbackHelpCreated: 'A help alert has been created — send it to your family from the alert below, or phone your family.',
    fallbackHelpAlert: 'Help needed — voice is not being understood. Please contact your family.',
    helpConfirmAsk: 'Do you really need help? Tap “Yes” — it will create a family alert.',
    helpCancelled: 'Okay, no help alert was created.',
    fallbackWhichOne: 'Which medicine did you take? Choose from {names} below.',
    fallbackNoPending: 'Okay — use the buttons, or speak again.',
    doseConfirmNoTap: 'Okay, not recorded. Please speak again.',
    ansSinceToday: 'Today',
    ansSinceYesterday: 'Yesterday',
    ansSince2Days: '2 days',
    ansSince1Week: '1 week',
    ansKalPast: 'Yesterday',
    ansKalFuture: 'Tomorrow',
    ansSeverityMild: 'Mild',
    ansSeverityMedium: 'Moderate',
    ansSeverityStrong: 'Severe',
  },
}

/** Look up a string; fall back to Hindi, then to the key itself. */
export function t(lang, key, vars) {
  const table = STRINGS[lang] || STRINGS.hi
  let s = table[key] ?? STRINGS.hi[key] ?? key
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      s = s.split(`{${k}}`).join(String(v))
    }
  }
  return s
}

export function localeFor(lang) {
  return lang === 'en' ? 'en-IN' : 'hi-IN'
}

/**
 * Cap a spoken list at 5 names ("and N more") AND at ~260 characters
 * so a 100-medicine day does not become a minutes-long announcement
 * and stays inside the 30-second TTS timer: five 100-char names are
 * 500 chars, which the timer would cut off mid-name. App.jsx and
 * pendingQuestion.js share it.
 */
export function capSpokenNames(names, lang) {
  const MAX_NAMES = 5
  const MAX_CHARS = 260 // ≈26 s at the 100 ms/char TTS estimate
  const shown = []
  let len = 0
  for (const n of names) {
    if (shown.length >= MAX_NAMES) break
    const add = shown.length === 0 ? n.length : n.length + 2 // ', '
    if (shown.length > 0 && len + add > MAX_CHARS) break
    shown.push(n)
    len += add
  }
  const rest = names.length - shown.length
  if (rest === 0) return shown.join(', ')
  return `${shown.join(', ')}, ${t(lang, 'moreNames', { count: rest })}`
}

/**
 * Cap a JOINED spoken utterance (the reminder tick joins two capped
 * lists plus two templates): worst case ≈ 620 chars ≈ 62 s of TTS vs
 * the 30 s fallback estimate. Cut at ~300 chars on a word boundary,
 * so no medicine name is cut in half; a single over-long word is
 * hard-cut instead of returning empty.
 */
export function capUtterance(text, maxChars = 300) {
  const s = String(text || '')
  if (s.length <= maxChars) return s
  const cut = s.slice(0, maxChars).replace(/\s+\S*$/, '')
  return cut.length > 0 ? cut : s.slice(0, maxChars)
}

/** "14:00" → "दोपहर 2:00 बजे" (hi) or "2:00 PM" (en). */
export function formatTimeFor(lang, hhmm) {
  // An ISO datetime (e.g. an acknowledgement timestamp) renders as its
  // LOCAL time; plain HH:MM values pass through unchanged.
  if (typeof hhmm === 'string' && hhmm.includes('T')) {
    const d = new Date(hhmm)
    if (!Number.isNaN(d.getTime())) hhmm = d.toTimeString().slice(0, 5)
  }
  return lang === 'en' ? formatTimeEn(hhmm) : formatTimeHindi(hhmm)
}

// ---------- Seeded (demo) medicines: display names per language ----------
export const SEED_EN_NAMES = {
  bp: 'BP tablet',
  diabetes: 'Diabetes medicine',
  vitamin: 'Vitamin tablet',
}
export const SEED_NOTE_EN = { 'सुबह': 'Morning', 'दोपहर': 'Afternoon', 'रात': 'Night' }

/** Seed medicines translate by id; user-added medicines show as entered. */
export function medDisplayName(med, lang) {
  if (lang === 'en' && SEED_EN_NAMES[med.id]) return SEED_EN_NAMES[med.id]
  return med.name
}

/**
 * The name as SPOKEN (reminders, what's-left, confirmations, alerts):
 * a demo seed medicine is always tagged "(नमूना)" / "(demo)" out loud,
 * so the app never speaks a medicine the user never added as if it
 * were real. On-screen the med list already shows the tag.
 */
export function medSpokenName(med, lang) {
  const name = medDisplayName(med, lang)
  if (med && name && isSeedMedId(med.id)) return `${name} ${t(lang, 'demoTag')}`
  return name
}

export function medNoteDisplay(med, lang) {
  if (!med.note) return ''
  if (lang === 'en' && SEED_NOTE_EN[med.note]) return SEED_NOTE_EN[med.note]
  return med.note
}

// ---------- Symptom labels: derived from the key + active language ----------
export function labelFor(key, lang, fallbackLabel) {
  const table = lang === 'en' ? SYMPTOMS_EN : SYMPTOMS
  const found = table.find((s) => s.key === key)
  return found ? found.label : (fallbackLabel || key)
}

/** Join the labels of stored {key,label} symptoms in the active language. */
export function symptomLabelsFor(list, lang) {
  return (list || []).map((s) => labelFor(s.key, lang, s.label)).join(', ')
}

/** The same labels, capped like a spoken list (5 names / ~260 chars). */
export function capSymptomLabels(list, lang) {
  return capSpokenNames((list || []).map((s) => labelFor(s.key, lang, s.label)), lang)
}

// ---------- Moods ----------
export function moodLabelFor(lang, mood) {
  const table = lang === 'en' ? MOOD_LABELS_EN : MOOD_LABELS
  return table[mood] || mood
}

export function moodAckFor(lang, mood) {
  const table = lang === 'en' ? MOOD_ACK_EN : MOOD_ACK
  return table[mood] || ''
}

// ---------- Stored since/severity phrases: translate at display time ----------
// Hindi forms: "आज से", "कल से", "आज सुबह से", "3 दिन से", "2 हफ्ते से", "1 महीने से"
// English forms: "since today", "since yesterday", "since this morning",
// "for 3 days", "for 2 weeks", "for 1 month". Unknown values pass through.
export function translateSince(value, lang) {
  if (!value) return ''
  if (lang === 'en') {
    if (value === 'आज सुबह से') return 'since this morning'
    if (value === 'आज से') return 'since today'
    if (value === 'कल से') return 'since yesterday'
    if (value === 'परसों से') return 'since day before yesterday'
    let m = value.match(/^(\d+) दिन से$/)
    if (m) return `for ${m[1]} day${m[1] === '1' ? '' : 's'}`
    m = value.match(/^(\d+) हफ्ते से$/)
    if (m) return `for ${m[1]} week${m[1] === '1' ? '' : 's'}`
    m = value.match(/^(\d+) महीने से$/)
    if (m) return `for ${m[1]} month${m[1] === '1' ? '' : 's'}`
    return value
  }
  if (value === 'since this morning') return 'आज सुबह से'
  if (value === 'since today') return 'आज से'
  if (value === 'since yesterday') return 'कल से'
  if (value === 'since day before yesterday') return 'परसों से'
  let m = value.match(/^for (\d+) days?$/)
  if (m) return `${m[1]} दिन से`
  m = value.match(/^for (\d+) weeks?$/)
  if (m) return `${m[1]} हफ्ते से`
  m = value.match(/^for (\d+) months?$/)
  if (m) return `${m[1]} महीने से`
  return value
}

const SEVERITY_HI_TO_EN = { 'तेज़': 'severe', 'मध्यम': 'moderate', 'हल्का': 'mild' }
const SEVERITY_EN_TO_HI = { severe: 'तेज़', moderate: 'मध्यम', mild: 'हल्का' }

export function translateSeverity(value, lang) {
  if (!value) return ''
  if (lang === 'en') return SEVERITY_HI_TO_EN[value] || value
  return SEVERITY_EN_TO_HI[value] || value
}

// ---------- Alerts: render in the ACTIVE language ----------
// Alerts store structured i18n params ({ key, vars }) alongside the
// creation-language `text` fallback. Vars are RAW values (medicine id,
// "HH:MM", symptom keys, stored since/severity phrases, YYYY-MM-DD)
// translated at render time, so an alert created in Hindi reads in
// English after a language toggle — and vice versa. Alerts without
// `i18n` (created before this change) fall back to their stored `text`.
const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/

export function alertDisplayText(alert, lang, meds) {
  const fallback = alert && typeof alert.text === 'string' ? alert.text : ''
  const params = alert && alert.i18n
  if (!params || typeof params.key !== 'string' || !params.key) return fallback
  const vars = params.vars && typeof params.vars === 'object' && !Array.isArray(params.vars) ? params.vars : {}
  if (params.key === 'missedAlert') {
    const med = (meds || []).find((m) => m.id === vars.medId)
    // Seed ids translate even if the medicine was since removed — and
    // a seed alert is tagged as a demo, like the spoken reminder.
    const name = med ? medSpokenName(med, lang) : medSpokenName({ id: vars.medId, name: '' }, lang)
    if (!name || typeof vars.time !== 'string' || !HHMM_RE.test(vars.time)) return fallback
    return t(lang, 'missedAlert', { name, time: formatTimeFor(lang, vars.time) })
  }
  if (params.key === 'redFlagAlert') {
    // Only known symptom keys render — an unknown key (corrupt or
    // hand-edited storage) falls back to the stored text, never verbatim.
    const keys = Array.isArray(vars.symptomKeys)
      ? vars.symptomKeys.filter((k) => typeof k === 'string' && SYMPTOMS.some((s) => s.key === k))
      : []
    if (keys.length === 0) return fallback
    const labels = symptomLabelsFor(keys.map((k) => ({ key: k })), lang)
    const sincePart = vars.since ? `, ${translateSince(vars.since, lang)}` : ''
    const severityPart = vars.severity ? `, ${translateSeverity(vars.severity, lang)}` : ''
    return t(lang, 'redFlagAlert', { labels, sincePart, severityPart })
  }
  if (params.key === 'checkinKharabAlert') {
    const m = typeof vars.date === 'string' ? vars.date.match(DATE_RE) : null
    if (!m) return fallback
    const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString(localeFor(lang))
    return t(lang, 'checkinKharabAlert', { date })
  }
  if (params.key === 'fallbackHelpAlert') return t(lang, 'fallbackHelpAlert')
  return fallback
}
