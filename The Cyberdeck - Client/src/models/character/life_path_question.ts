export type LifePathQuestionOption = {
  answer: string
  description?: string
}

export type LifePathQuestion = {
  question: string
  answers: LifePathQuestionOption[]
}
