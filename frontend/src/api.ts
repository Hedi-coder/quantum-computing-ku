import { z } from 'zod'

// These schemas mirror the pydantic models in backend/app/main.py.
// If the server's response drifts from them, .parse() throws at runtime.

export const LangSchema = z.enum(['en', 'ckb'])
export type Lang = z.infer<typeof LangSchema>

export const HealthSchema = z.object({ status: z.literal('ok') })
export type Health = z.infer<typeof HealthSchema>

export const LessonSchema = z.object({
  id: z.number().int(),
  slug: z.string(),
  title: z.string(),
  lang: LangSchema,
})
export type Lesson = z.infer<typeof LessonSchema>

async function getJson(path: string): Promise<unknown> {
  const res = await fetch(`/api${path}`)
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
  return res.json()
}

export async function fetchHealth(): Promise<Health> {
  return HealthSchema.parse(await getJson('/health'))
}

export async function fetchLessons(lang: Lang): Promise<Lesson[]> {
  return LessonSchema.array().parse(await getJson(`/lessons?lang=${lang}`))
}
