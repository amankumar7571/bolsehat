import {
  t,
  formatTimeFor,
  medDisplayName,
  symptomLabelsFor,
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
 * 3. Dose confirmations (scheduled or tap)
 * 4. New medication entry flow
 * 5. Mood check-in flow
 * 6. Deletion confirmation
 * 7. Multi-dose selection
 * 8. Fallback to default greeting
 */
export function pendingQuestionText(state, targetLang) {
  const {
    pendingSymptom,
    symptomQuestion,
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
    const labels = symptomLabelsFor(pendingSymptom.symptoms, targetLang)
    const sincePart = pendingSymptom.since ? `, ${translateSince(pendingSymptom.since, targetLang)}` : ''
    const severityPart = pendingSymptom.severity ? `, ${translateSeverity(pendingSymptom.severity, targetLang)}` : ''
    return t(targetLang, 'symptomConfirm', { labels, sincePart, severityPart })
  }

  if (symptomQuestion) {
    return t(targetLang, symptomQuestion)
  }

  if (pendingDose) {
    return t(targetLang, 'doseConfirmAsk', { name: medDisplayName(pendingDose, targetLang) })
  }

  if (pendingTapDose) {
    return t(targetLang, 'tapDoseAsk', { name: medDisplayName(pendingTapDose, targetLang) })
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
    return t(targetLang, 'deleteMedAsk', { name: medDisplayName(pendingDelete, targetLang) })
  }

  if (awaitingDoseChoice) {
    const names = capSpokenNames(remaining.map((m) => medDisplayName(m, targetLang)), targetLang)
    return t(targetLang, 'doseWhichOne', { names })
  }

  return t(targetLang, 'greeting')
}
