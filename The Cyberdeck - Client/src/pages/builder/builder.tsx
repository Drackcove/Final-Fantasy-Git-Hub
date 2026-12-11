import { useEffect, useState, SubmitEvent } from 'react'
import type { Character } from '../../models/character/character_models'
import type { CharacterBuildField } from '../../models/character/character_options'
import type { LifePathQuestion } from '../../models/character/life_path_question'
import type { RoleOption } from '../../models/role/role'
import { AuthState } from '../../auth/auth'
import CharacterHeader from '../../components/character_header.tsx'
import CharacterRolePreview from '../../components/character_role_preview.tsx'

import {
  CHARACTER_BUILD_STEPS,
  CHARACTER_STAT_NAMES,
  COMPLETE_PACKAGE_STAT_MAX,
  COMPLETE_PACKAGE_STAT_MIN,
  COMPLETE_PACKAGE_STAT_POINTS,
} from '../../models/character/character_options'

const LIFE_PATH_QUESTION_LABELS: Record<string, string> = {
  culture: 'Cultural Origins',
  personality: 'Your Personality',
  style: 'Clothing Style',
  hairstyle: 'Hair Style',
  valuedPerson: 'Most Valued Person in Your Life?',
  values: 'What Do You Value Most?',
  socialAttitude: 'How Do You Feel About Most People?',
  valuedPossesion: 'Most Valued Posession You Own?',
  familyBackground: 'Original Background',
  environment: 'Childhood Environment',
  crisis: 'Family Crisis',
}

type DerivedStatValues = {
  hitPoints: number
  humanity: number
  seriouslyWounded: number
  deathSave: number
}

function getNumericStatValue(values: unknown, stat: string): number | undefined {
  if (typeof values !== 'object' || values === null || Array.isArray(values)) return undefined
  const rawValue = (values as Record<string, unknown>)[stat]
  if (
    (typeof rawValue !== 'number' && typeof rawValue !== 'string') ||
    (typeof rawValue === 'string' && !rawValue.trim())
  ) {
    return undefined
  }
  const value = Number(rawValue)
  return Number.isFinite(value) ? value : undefined
}

function calculateDerivedStats(
  body: number | undefined,
  will: number | undefined,
  empathy: number | undefined,
): DerivedStatValues | null {
  if (body === undefined || will === undefined || empathy === undefined) return null
  const hitPoints = Math.ceil(10 + 5 * ((body + will) / 2))
  return {
    hitPoints,
    humanity: 10 * empathy,
    seriouslyWounded: Math.ceil(hitPoints / 2),
    deathSave: body / 2,
  }
}

function CharacterBuilderPage({ auth, characterId }: { auth: AuthState; characterId: string }) {
  const [character, setCharacter] = useState<Character | null>(null)
  const [roles, setRoles] = useState<RoleOption[]>([])
  const [lifePathQuestions, setLifePathQuestions] = useState<LifePathQuestion[]>([])
  const [buildData, setBuildData] = useState<NonNullable<Character['buildData']>>({})
  const [step, setStep] = useState(1)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const bodyStat = getNumericStatValue(buildData.statistics?.values, 'BODY')
  const willStat = getNumericStatValue(buildData.statistics?.values, 'WILL')
  const empathyStat = getNumericStatValue(buildData.statistics?.values, 'EMP')
  const derivedStats = calculateDerivedStats(bodyStat, willStat, empathyStat)
  const [derivedStatsProcessed, setDerivedStatsProcessed] = useState(false)

  useEffect(() => {
    let active = true

    async function loadCharacter() {
      try {
        const [response, rolesResponse, questionsResponse] = await Promise.all([
          fetch(`/api/characters/${encodeURIComponent(characterId)}`),
          fetch('/api/roles'),
          fetch('/api/lifepath-questions'),
        ])
        if (response.status === 401 || rolesResponse.status === 401 || questionsResponse.status === 401) {
          window.location.replace('/login')
          return
        }

        const [result, rolesResult, questionsResult] = await Promise.all([
          response.json() as Promise<{ character?: Character; error?: string }>,
          rolesResponse.json() as Promise<{ roles?: RoleOption[]; error?: string }>,
          questionsResponse.json() as Promise<{ questions?: LifePathQuestion[]; error?: string }>,
        ])
        if (!response.ok || !result.character) {
          throw new Error(result.error || 'Could not load this character draft.')
        }
        if (!rolesResponse.ok) {
          throw new Error(rolesResult.error || 'Could not load your role options.')
        }
        if (!questionsResponse.ok) {
          throw new Error(questionsResult.error || 'Could not load Lifepath questions.')
        }
        if ((result.character.buildStep ?? 1) === 1 && !rolesResult.roles?.length) {
          throw new Error('No roles are available in your role collection.')
        }
        if (result.character.buildStatus !== 'in-progress') {
          window.location.replace(`/characters/${encodeURIComponent(characterId)}`)
          return
        }
        if (active) {
          setCharacter(result.character)
          setRoles(rolesResult.roles ?? [])
          setLifePathQuestions(questionsResult.questions ?? [])
          setBuildData(result.character.buildData ?? {})
          setStep(Math.min(Math.max(result.character.buildStep ?? 1, 1), 8))
        }
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load this character draft.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadCharacter()
    return () => {
      active = false
    }
  }, [characterId])

  useEffect(() => {
    if (step !== 4) {
      setDerivedStatsProcessed(false)
      return
    }

    setDerivedStatsProcessed(false)
    const timeout = window.setTimeout(() => {
      const stats = calculateDerivedStats(bodyStat, willStat, empathyStat)
      if (stats) {
        const notes = [
          `Hitpoints: ${stats.hitPoints}`,
          `Humanity: ${stats.humanity}`,
          `Seriously Wounded: ${stats.seriouslyWounded}`,
          `Death Save: ${stats.deathSave}`,
        ].join(' · ')
        setBuildData((current) => ({
          ...current,
          derivedStatistics: { ...(current.derivedStatistics ?? {}), values: stats, notes },
        }))
      }
      setDerivedStatsProcessed(true)
    }, 1250)

    return () => window.clearTimeout(timeout)
  }, [bodyStat, characterId, empathyStat, step, willStat])

  const selectedRole = roles.find((role) => role.name === buildData.role?.role) ?? null
  const currentStep = CHARACTER_BUILD_STEPS[step - 1]
  const lifePathAnswers = buildData.lifepath?.answers

  function updateField(field: CharacterBuildField, key: string, value: string) {
    setBuildData((current) => ({
      ...current,
      [field]: { ...(current[field] ?? {}), [key]: value },
    }))
  }

  function selectedLifePathAnswer(question: string) {
    if (typeof lifePathAnswers !== 'object' || lifePathAnswers === null) return ''
    const answer = (lifePathAnswers as Record<string, unknown>)[question]
    return typeof answer === 'string' ? answer : ''
  }

  function updateLifePathAnswer(question: string, answer: string) {
    setBuildData((current) => {
      const currentAnswers = current.lifepath?.answers
      const answers = typeof currentAnswers === 'object' && currentAnswers !== null
        ? { ...(currentAnswers as Record<string, unknown>) }
        : {}
      answers[question] = answer
      return {
        ...current,
        lifepath: { ...(current.lifepath ?? {}), answers },
      }
    })
  }

  async function rerollStats() {
    if (
      !character ||
      (character.creationMethod !== 'streetrat' && character.creationMethod !== 'edgerunner')
    ) {
      return
    }

    setSaving(true)
    setError('')
    try {
      const response = await fetch(
        `/api/characters/${encodeURIComponent(character.id)}/builder/reroll-stats`,
        { method: 'POST' },
      )
      if (response.status === 401) {
        window.location.replace('/login')
        return
      }

      const result = await response.json() as {
        statistics?: Record<string, number>
        error?: string
      }
      if (!response.ok) throw new Error(result.error || 'Could not reroll these stats.')
      if (!result.statistics) throw new Error('The server did not return rerolled stats.')

      setBuildData((current) => ({
        ...current,
        statistics: { ...(current.statistics ?? {}), values: result.statistics },
      }))
      setCharacter((current) => current ? {
        ...current,
        buildData: {
          ...(current.buildData ?? {}),
          statistics: { ...(current.buildData?.statistics ?? {}), values: result.statistics },
        },
      } : current)
    } catch (rerollError) {
      setError(rerollError instanceof Error ? rerollError.message : 'Could not reroll these stats.')
    } finally {
      setSaving(false)
    }
  }

  async function saveStep(continueAfterSave: boolean) {
    if (!character || !currentStep) return
    if (step === 4 && !derivedStats) {
      setError('Enter valid BODY, WILL, and EMP values before calculating derived stats.')
      return
    }
    if (step === 3 && isCompletePackage && continueAfterSave && !completePackageStatsValid) {
      setError('Allocate exactly 62 points, with each stat between 2 and 8, before continuing.')
      return
    }
    if (step === 1 && !selectedRole) {
      if (!continueAfterSave) {
        window.location.assign('/characters')
        return
      }
      setError('Choose a role before continuing.')
      return
    }

    setSaving(true)
    setError('')
    try {
      const stepData = buildData[currentStep.field] ?? {}
      const response = await fetch(`/api/characters/${encodeURIComponent(character.id)}/builder`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ step, data: stepData, continueAfterSave }),
      })
      if (response.status === 401) {
        window.location.replace('/login')
        return
      }

      const result = await response.json() as {
        buildStatus?: Character['buildStatus']
        buildStep?: number
        statistics?: Record<string, number>
        error?: string
      }
      if (!response.ok) throw new Error(result.error || 'Could not save this character step.')

      if (step === 1 && result.statistics) {
        setBuildData((current) => ({
          ...current,
          statistics: { ...(current.statistics ?? {}), values: result.statistics },
        }))
      }

      if (step === 8) {
        window.location.assign(`/characters/${encodeURIComponent(character.id)}`)
        return
      }

      if (!continueAfterSave) {
        window.location.assign('/characters')
        return
      }

      setCharacter((current) => current ? {
        ...current,
        role: step === 1 ? selectedRole?.name : current.role,
        buildStatus: result.buildStatus ?? current.buildStatus,
        buildStep: result.buildStep ?? current.buildStep,
        buildData: { ...(current.buildData ?? {}), [currentStep.field]: stepData },
      } : current)
      setStep((current) => Math.min(current + 1, 8))
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save this character step.')
    } finally {
      setSaving(false)
    }
  }

  function saveAndContinue(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    void saveStep(true)
  }

  const savedStep = character?.buildStep ?? 1
  const isCompletePackage = character?.creationMethod === 'complete-package'
  const isRandomizedStatMethod =
    character?.creationMethod === 'streetrat' || character?.creationMethod === 'edgerunner'
  const statisticsValues = buildData.statistics?.values
  const statisticsValueRecord = typeof statisticsValues === 'object' &&
    statisticsValues !== null &&
    !Array.isArray(statisticsValues)
    ? statisticsValues as Record<string, unknown>
    : {}
  const completePackageStatValues = CHARACTER_STAT_NAMES.map((stat) => {
    const rawValue = statisticsValueRecord[stat]
    if (
      (typeof rawValue !== 'number' && typeof rawValue !== 'string') ||
      (typeof rawValue === 'string' && !rawValue.trim())
    ) {
      return null
    }
    const value = Number(rawValue)
    return Number.isFinite(value) ? value : null
  })
  const allocatedStatPoints = completePackageStatValues.reduce<number>(
    (total, value) => total + (value ?? 0),
    0,
  )
  const completePackageStatsValid = completePackageStatValues.every((value) =>
    value !== null &&
    Number.isInteger(value) &&
    value >= COMPLETE_PACKAGE_STAT_MIN &&
    value <= COMPLETE_PACKAGE_STAT_MAX,
  ) && allocatedStatPoints === COMPLETE_PACKAGE_STAT_POINTS

  const textValue = (field: CharacterBuildField) => {
    const value = buildData[field]?.notes
    return typeof value === 'string' ? value : ''
  }

  return (
    <main className="character-app">
      <CharacterHeader auth={auth} />
      <section className="character-main character-main--builder">
        <a className="character-back" href="/characters">← BACK TO CHARACTERS</a>
        {loading ? (
          <div className="character-loading" role="status">Loading character builder…</div>
        ) : error && !character ? (
          <div className="character-message" role="alert">{error}</div>
        ) : character && currentStep ? (
          <>
            <div className="character-builder__intro">
              <div className="availability"><i /> CHARACTER CREATION / {character.name.toUpperCase()}</div>
              <h1>{currentStep.title}</h1>
              <p>Step {step} of 8 · {character.name}</p>
            </div>
            <nav aria-label="Character creation progress" className="character-step-nav">
              {CHARACTER_BUILD_STEPS.map((item, index) => {
                const stepNumber = index + 1
                return (
                  <button
                    aria-current={stepNumber === step ? 'step' : undefined}
                    className={stepNumber === step ? 'is-current' : stepNumber < savedStep ? 'is-complete' : ''}
                    disabled={saving || stepNumber > savedStep}
                    key={item.field}
                    onClick={() => setStep(stepNumber)}
                    type="button"
                  >
                    <span>{String(stepNumber).padStart(2, '0')}</span>
                    <small>{item.title}</small>
                  </button>
                )
              })}
            </nav>
            {error && <div className="character-message" role="alert">{error}</div>}
            <form className="character-step-form" onSubmit={(event) => void saveAndContinue(event)}>
              {step === 1 && (
                <fieldset className="character-role-fieldset">
                  <legend>Pick a role</legend>
                  <div className="character-role-layout">
                    <div className="character-role-grid">
                      {roles.map((role) => (
                        <label className={`character-role-choice${selectedRole?.name === role.name ? ' is-selected' : ''}`} key={role.name}>
                          <input
                            checked={selectedRole?.name === role.name}
                            name="character-role"
                            onChange={() => updateField('role', 'role', role.name)}
                            required
                            type="radio"
                            value={role.name}
                          />
                          <strong>{role.name}</strong>
                          <span aria-hidden="true">{selectedRole?.name === role.name ? 'SELECTED' : 'CHOOSE'}</span>
                        </label>
                      ))}
                    </div>
                    <CharacterRolePreview
                      image={selectedRole?.image}
                      role={selectedRole?.name ?? null}
                      roleAbility={selectedRole?.roleAbility}
                    />
                  </div>
                </fieldset>
              )}
              {step === 2 && (
                <section aria-label="Lifepath questions" className="character-lifepath-questions">
                  {lifePathQuestions.length ? (
                    lifePathQuestions.map(({ question, answers }) => {
                      const selectedAnswer = answers.find(({ answer }) => answer === selectedLifePathAnswer(question))
                      return (
                        <div className="character-lifepath-question" key={question}>
                          <label htmlFor={`lifepath-${question}`}>
                            {LIFE_PATH_QUESTION_LABELS[question] ?? question.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())}
                          </label>
                          <div className="character-lifepath-question__controls">
                            <select
                              id={`lifepath-${question}`}
                              onChange={(event) => updateLifePathAnswer(question, event.target.value)}
                              required
                              value={selectedLifePathAnswer(question)}
                            >
                              <option disabled value="">Choose an answer</option>
                              {answers.map(({ answer }) => <option key={answer} value={answer}>{answer}</option>)}
                            </select>
                            <button
                              disabled={!answers.length}
                              onClick={() => updateLifePathAnswer(question, answers[Math.floor(Math.random() * answers.length)].answer)}
                              type="button"
                            >
                              Choose at random
                            </button>
                          </div>
                          {question === 'familyBackground' && selectedAnswer?.description && (
                            <p aria-live="polite" className="character-lifepath-question__description">
                              {selectedAnswer.description}
                            </p>
                          )}
                        </div>
                      )
                    })
                  ) : (
                    <p className="character-step-hint">
                      No Lifepath questions are configured yet. Add options to the `lifePathQuestions` collection.
                    </p>
                  )}
                </section>
              )}
              {step === 3 && (
                <fieldset className="character-stat-fieldset">
                  <legend>Statistics</legend>
                  <p className="character-step-hint">
                    {isRandomizedStatMethod
                      ? 'Stats were randomly assigned from templates for this role. Reroll to get another set.'
                      : isCompletePackage
                        ? 'Allocate 62 points across all 10 stats. Each stat must be between 2 and 8.'
                        : 'Stat allocations and point limits are placeholders for now.'}
                  </p>
                  {isRandomizedStatMethod && (
                    <button
                      className="character-stat-reroll"
                      disabled={saving}
                      onClick={() => void rerollStats()}
                      type="button"
                    >
                      {saving ? 'REROLLING…' : 'REROLL STATS'}
                    </button>
                  )}
                  <div className="character-stat-grid">
                    {CHARACTER_STAT_NAMES.map((stat) => {
                      const values = buildData.statistics?.values
                      const value = typeof values === 'object' && values !== null
                        ? (values as Record<string, unknown>)[stat]
                        : undefined
                      return (
                        <label className="character-stat-field" key={stat}>
                          <span>{stat}</span>
                          <input
                            disabled={isRandomizedStatMethod}
                            inputMode="numeric"
                            max={isCompletePackage ? COMPLETE_PACKAGE_STAT_MAX : undefined}
                            min={isCompletePackage ? COMPLETE_PACKAGE_STAT_MIN : undefined}
                            onChange={(event) => {
                              const currentValues = buildData.statistics?.values
                              const nextValues = typeof currentValues === 'object' && currentValues !== null
                                ? { ...(currentValues as Record<string, unknown>) }
                                : {}
                              nextValues[stat] = event.target.value
                              setBuildData((current) => ({
                                ...current,
                                statistics: { ...(current.statistics ?? {}), values: nextValues },
                              }))
                            }}
                            placeholder="—"
                            step={isCompletePackage ? 1 : undefined}
                            type="number"
                            value={typeof value === 'string' || typeof value === 'number' ? value : ''}
                          />
                        </label>
                      )
                    })}
                  </div>
                  {isCompletePackage && (
                    <p aria-live="polite" className="character-step-hint" role="status">
                      {allocatedStatPoints <= COMPLETE_PACKAGE_STAT_POINTS
                        ? `${COMPLETE_PACKAGE_STAT_POINTS - allocatedStatPoints} points remaining`
                        : `${allocatedStatPoints - COMPLETE_PACKAGE_STAT_POINTS} points over`}
                      {completePackageStatsValid ? ' · All points allocated.' : ' · Assign exactly 62 points to continue.'}
                    </p>
                  )}
                </fieldset>
              )}
              {step === 4 && (
                <section aria-label="Derived statistics" className="character-derived-section">
                  {!derivedStatsProcessed ? (
                    <div aria-live="polite" className="character-derived-processing" role="status">
                      <span aria-hidden="true" className="character-derived-processing__spinner" />
                      <span>ANALYZING STAT BLOCK</span>
                      <strong>Calculating derived statistics…</strong>
                    </div>
                  ) : derivedStats ? (
                    <div aria-live="polite" className="character-derived-stats" role="status">
                      {([
                        ['Hitpoints', derivedStats.hitPoints],
                        ['Humanity', derivedStats.humanity],
                        ['Seriously Wounded', derivedStats.seriouslyWounded],
                        ['Death Save', derivedStats.deathSave],
                      ] as const).map(([label, value]) => (
                        <div className="character-derived-stat" key={label}>
                          <span>{label}</span>
                          <strong>{value}</strong>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="character-message" role="alert">
                      Enter valid BODY, WILL, and EMP values in the Statistics step to calculate derived stats.
                    </p>
                  )}
                </section>
              )}
              {step >= 5 && step <= 8 && (
                <label className="character-step-field">
                  {currentStep.title}
                  <textarea
                    onChange={(event) => updateField(currentStep.field, 'notes', event.target.value)}
                    placeholder={`${currentStep.title} details will be added here.`}
                    value={textValue(currentStep.field)}
                  />
                </label>
              )}
              <div className="character-step-actions">
                {step > 1 ? (
                  <button disabled={saving} onClick={() => setStep((current) => current - 1)} type="button">
                    Previous step
                  </button>
                ) : (
                  <button disabled={saving} onClick={() => void saveStep(false)} type="button">
                    Save draft and exit
                  </button>
                )}
                <button
                  className="character-create-submit"
                  disabled={
                    saving ||
                    (step === 3 && isCompletePackage && !completePackageStatsValid) ||
                    (step === 4 && (!derivedStatsProcessed || !derivedStats))
                  }
                  type="submit"
                >
                  {saving ? 'SAVING…' : step === 8 ? 'FINISH & VIEW CHARACTER SHEET' : 'SAVE & CONTINUE'}
                </button>
              </div>
            </form>
          </>
        ) : null}
      </section>
    </main>
  )
}

export default CharacterBuilderPage