import type { Document } from 'mongodb'

export type LifePathQuestionDocument = Document & {
  question: string
  answer: string
  description?: string
}

export const characterLifePathFields = [
  'culture',
  'personaility',
  'style',
  'hairstyle',
  'values',
  'socialAttitude',
  'valuedPerson',
  'valuedPossesion',
  'familyBackground',
  'environment',
  'crisis',
  'goal',
] as const

export type LifePathQuestionOption = {
  answer: string
  description?: string
}

export type LifePathQuestionGroup = {
  question: string
  answers: LifePathQuestionOption[]
}

export function groupLifePathQuestionOptions(
  questions: ReadonlyArray<Pick<LifePathQuestionDocument, 'question' | 'answer' | 'description'>>,
): LifePathQuestionGroup[] {
  const answersByQuestion = new Map<string, Map<string, LifePathQuestionOption>>()
  for (const { question, answer, description } of questions) {
    const answers = answersByQuestion.get(question) ?? new Map<string, LifePathQuestionOption>()
    const existing = answers.get(answer)
    if (existing) {
      if (!existing.description && description) existing.description = description
    } else {
      answers.set(answer, { answer, ...(description ? { description } : {}) })
    }
    answersByQuestion.set(question, answers)
  }

  return characterLifePathFields.flatMap((question) => {
    const answers = answersByQuestion.get(question)
    return answers ? [{ question, answers: [...answers.values()] }] : []
  })
}
