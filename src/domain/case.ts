import { z } from 'zod'

/** 患者の人形に付ける動き。症例データの exams[].animation で指定する。 */
export const AnimationSchema = z.enum(['none', 'gait_normal', 'gait_shuffling', 'rest_tremor', 'arm_flex', 'reflex_normal', 'face_forehead_palsy_right', 'face_eyes_palsy_right', 'arms_forward_tremor', 'arm_drift_right'])
export type Animation = z.infer<typeof AnimationSchema>

const HistoryItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  answer: z.string().min(1),
  /** メモ・カルテに載せる短い文 */
  memo: z.string().min(1),
  required: z.boolean(),
  why: z.string().optional(),
})

const ExamItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  animation: AnimationSchema,
  finding: z.string().min(1),
  abnormal: z.boolean(),
  required: z.boolean(),
  why: z.string().optional(),
})

const ChoiceSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  correct: z.boolean(),
  explanation: z.string().optional(),
})

export const CaseSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1),
    patient: z.object({
      name: z.string().min(1),
      age: z.number().int().positive(),
      sex: z.string().min(1),
      chiefComplaint: z.string().min(1),
      persona: z.string(),
    }),
    history: z.array(HistoryItemSchema).min(1),
    exams: z.array(ExamItemSchema).min(1),
    soap: z.object({
      S: z.array(z.string()),
      O: z.array(z.string()),
    }),
    assessment: z.array(ChoiceSchema).min(2),
    decision: z.array(ChoiceSchema).min(2),
    /** 医師の監修が済んだかの印。null は監修前。 */
    reviewedBy: z.string().nullable(),
  })
  .superRefine((c, ctx) => {
    // SOAP の正解が、存在する問診・診察の id を指しているか
    const historyIds = new Set(c.history.map((h) => h.id))
    const examIds = new Set(c.exams.map((e) => e.id))
    c.soap.S.forEach((id, i) => {
      if (!historyIds.has(id)) ctx.addIssue({ code: 'custom', path: ['soap', 'S', i], message: `問診にない id: ${id}` })
    })
    c.soap.O.forEach((id, i) => {
      if (!examIds.has(id)) ctx.addIssue({ code: 'custom', path: ['soap', 'O', i], message: `診察にない id: ${id}` })
    })
    for (const key of ['assessment', 'decision'] as const) {
      if (c[key].filter((o) => o.correct).length !== 1) {
        ctx.addIssue({ code: 'custom', path: [key], message: '正解はちょうど1つにする' })
      }
    }
  })

export type CaseData = z.infer<typeof CaseSchema>
export type HistoryItem = CaseData['history'][number]
export type ExamItem = CaseData['exams'][number]
export type Choice = CaseData['assessment'][number]

/** 読み込んだ JSON を検証する。誤りがあれば、どこが違うかを添えて投げる。 */
export function parseCase(raw: unknown): CaseData {
  const result = CaseSchema.safeParse(raw)
  if (!result.success) {
    throw new Error(`症例データの形が正しくありません:\n${z.prettifyError(result.error)}`)
  }
  return result.data
}

/** 症例データの取り出し口。実装は infrastructure 層に置く。 */
export interface CaseRepository {
  list(): CaseData[]
}
