import {
  t,
  formatTimeFor,
  medSpokenName,
  capSymptomLabels,
  moodLabelFor,
  translateSince,
  translateSeverity,
  capSpokenNames,
} from './i18n.js'

/**
 * Returns the current pending question text based on the application state.
 * Priority order (matches component event handler order):
 * 1. Active symptom confirmation
 * 2. Specific symptom follow-up questions
 * 3. Help confirmation (मदद चाहिए asks first, then creates the alert)
 * 4. Dose confirmations (scheduled or tap)
 * 5. New medication entry flow
 * 6. Mood check-in flow
 * 7. Deletion confirmation
 * 8. Multi-dose selection
 * 9. Fallback to default greeting
 */
export function pendingQuestionText(state, targetLang) {
  const {
    pendingSymptom,
    symptomQuestion,
    pendingHelp,
    pendingDose,
    pendingTapDose,
    pendingMed,
    pendingCheckin,
    todaysCheckin,
    pendingDelete,
    awaitingDoseChoice,
    remaining
  } = state

  if (pendingSymptom) {
    const labels = capSymptomLabels(pendingSymptom.symptoms, targetLang)
    const sincePart = pendingSymptom.since ? `, ${translateSince(pendingSymptom.since, targetLang)}` : ''
    const severityPart = pendingSymptom.severity ? `, ${translateSeverity(pendingSymptom.severity, targetLang)}` : ''
    return t(targetLang, 'symptomConfirm', { labels, sincePart, severityPart })
  }

  if (symptomQuestion) {
    return t(targetLang, symptomQuestion)
  }

  if (pendingHelp) {
    return t(targetLang, 'helpConfirmAsk')
  }

  if (pendingDose) {
    return t(targetLang, 'doseConfirmAsk', { name: medSpokenName(pendingDose, targetLang) })
  }

  if (pendingTapDose) {
    return t(targetLang, 'tapDoseAsk', { name: medSpokenName(pendingTapDose, targetLang) })
  }

  if (pendingMed) {
    if (pendingMed.time) {
      return t(targetLang, 'addMedConfirm', { name: pendingMed.name, time: formatTimeFor(targetLang, pendingMed.time) })
    }
    return t(targetLang, 'addMedAskTime', { name: pendingMed.name })
  }

  if (pendingCheckin) {
    if (todaysCheckin) {
      return t(targetLang, 'checkinReplaceAsk', {
        old: moodLabelFor(targetLang, todaysCheckin.mood),
        mood: moodLabelFor(targetLang, pendingCheckin.mood)
      })
    }
    return t(targetLang, 'checkinConfirmAsk', { mood: moodLabelFor(targetLang, pendingCheckin.mood) })
  }

  if (pendingDelete) {
    return t(targetLang, 'deleteMedAsk', { name: medSpokenName(pendingDelete, targetLang) })
  }

  if (awaitingDoseChoice) {
    const names = capSpokenNames(remaining.map((m) => medSpokenName(m, targetLang)), targetLang)
    return t(targetLang, 'doseWhichOne', { names })
  }

  return t(targetLang, 'greeting')
}
