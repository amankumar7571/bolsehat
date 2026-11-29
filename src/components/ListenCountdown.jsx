// The 20-second listening countdown, isolated in its own component so
// its 1-second tick does not re-render the whole app. The parent
// remounts it for EVERY listen session (key={listenSeq}, bumped in
// listen()), so `left` is fresh at 20 on every session — the old
// "fresh on remount" claim was wrong: a mode switch or a re-listen
// without an unmount gap kept the old count, and after a 20 s timeout
// the next listen opened showing "(0 सेकंड बचे)" while 20 s remained.
// Moved out of App.jsx (fix pass 15) — behaviour unchanged.
import { useEffect, useState } from 'react'
import { t } from '../lib/i18n.js'

export default function ListenCountdown({ active, lang }) {
  const [left, setLeft] = useState(20)
  useEffect(() => {
    if (!active) return undefined
    const id = setInterval(() => setLeft((p) => Math.max(0, p - 1)), 1000)
    return () => clearInterval(id)
  }, [active])
  if (!active) return null
  return <>{t(lang, 'listeningCountdown', { seconds: left })}</>
}
