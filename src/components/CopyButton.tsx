import { useEffect, useState } from 'react'

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  useEffect(() => {
    if (state === 'idle') return
    const t = setTimeout(() => setState('idle'), 2000)
    return () => clearTimeout(t)
  }, [state])
  return (
    <button
      type="button"
      className="chip"
      onClick={() => {
        // navigator.clipboard is missing outside secure contexts (plain http).
        if (!navigator.clipboard) return setState('failed')
        navigator.clipboard.writeText(text).then(() => setState('copied'), () => setState('failed'))
      }}
    >
      <span aria-live="polite">{state === 'copied' ? 'Copied' : state === 'failed' ? 'Select and copy it' : label}</span>
    </button>
  )
}
