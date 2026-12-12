import { useEffect, useState } from 'react'
import { fetchHealth, fetchLessons, type Lang, type Lesson } from './api.ts'

export default function App() {
  const [lang, setLang] = useState<Lang>('ckb')
  const [health, setHealth] = useState('checking…')
  const [lessons, setLessons] = useState<Lesson[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchHealth()
      .then((h) => setHealth(h.status))
      .catch((e: unknown) => setHealth(`down (${String(e)})`))
  }, [])

  useEffect(() => {
    fetchLessons(lang)
      .then((ls) => {
        setLessons(ls)
        setError(null)
      })
      .catch((e: unknown) => setError(String(e)))
  }, [lang])

  return (
    <main style={{ maxWidth: 640, margin: '0 auto', padding: 16 }}>
      <h1>Quantum Computing Ku</h1>
      <p>API health: {health}</p>
      <label>
        Language:{' '}
        <select value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
          <option value="ckb">کوردی (ckb)</option>
          <option value="en">English (en)</option>
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      <ol dir={lang === 'ckb' ? 'rtl' : 'ltr'}>
        {lessons.map((l) => (
          <li key={l.id}>{l.title}</li>
        ))}
      </ol>
    </main>
  )
}
