import { useEffect, useState, SubmitEvent } from 'react'
import type { Character } from '../../models/character/character_models'
import type { CharacterBuildField } from '../../models/character/character_options'
import type { RoleOption } from '../../models/role/role'
import { AuthState } from '../../auth/auth'
import CharacterHeader from '../../components/character_header.tsx'
import CharacterRolePreview from '../../components/character_role_preview.tsx'

import {
  CHARACTER_BUILD_STEPS,
  CHARACTER_STAT_NAMES,
} from '../../models/character/character_options'

function CharacterBuilderPage({ auth, characterId }: { auth: AuthState; characterId: string }) {
  const [character, setCharacter] = useState<Character | null>(null)
  const [roles, setRoles] = useState<RoleOption[]>([])
  const [buildData, setBuildData] = useState<NonNullable<Character['buildData']>>({})
  const [step, setStep] = useState(1)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function loadCharacter() {
      try {
        const [response, rolesResponse] = await Promise.all([
          fetch(`/api/characters/${encodeURIComponent(characterId)}`),
          fetch('/api/roles'),
        ])
        if (response.status === 401 || rolesResponse.status === 401) {
          window.location.replace('/login')
          return
        }

        const [result, rolesResult] = await Promise.all([
          response.json() as Promise<{ character?: Character; error?: string }>,
          rolesResponse.json() as Promise<{ roles?: RoleOption[]; error?: string }>,
        ])
        if (!response.ok || !result.character) {
          throw new Error(result.error || 'Could not load this character draft.')
        }
        if (!rolesResponse.ok) {
          throw new Error(rolesResult.error || 'Could not load your role options.')
        }
        if (!rolesResult.roles?.length) {
          throw new Error('No roles are available in your role collection.')
        }
        if (result.character.buildStatus !== 'in-progress') {
          window.location.replace(`/characters/${encodeURIComponent(characterId)}`)
          return
        }
        if (active) {
          setCharacter(result.character)
          setRoles(rolesResult.roles)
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

  const selectedRole = roles.find((role) => role.name === buildData.role?.role) ?? null
  const currentStep = CHARACTER_BUILD_STEPS[step - 1]

  function updateField(field: CharacterBuildField, key: string, value: string) {
    setBuildData((current) => ({
      ...current,
      [field]: { ...(current[field] ?? {}), [key]: value },
    }))
  }

  async function saveStep(continueAfterSave: boolean) {
    if (!character || !currentStep) return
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
        body: JSON.stringify({ step, data: stepData }),
      })
      if (response.status === 401) {
        window.location.replace('/login')
        return
      }

      const result = await response.json() as {
        buildStatus?: Character['buildStatus']
        buildStep?: number
        error?: string
      }
      if (!response.ok) throw new Error(result.error || 'Could not save this character step.')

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
                <label className="character-step-field">
                  Lifepath notes
                  <textarea
                    onChange={(event) => updateField('lifepath', 'notes', event.target.value)}
                    placeholder="Lifepath details will be added here."
                    value={textValue('lifepath')}
                  />
                </label>
              )}
              {step === 3 && (
                <fieldset className="character-stat-fieldset">
                  <legend>Statistics</legend>
                  <p className="character-step-hint">Stat allocations and point limits are placeholders for now.</p>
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
                            inputMode="numeric"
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
                            type="number"
                            value={typeof value === 'string' || typeof value === 'number' ? value : ''}
                          />
                        </label>
                      )
                    })}
                  </div>
                </fieldset>
              )}
              {step === 4 && (
                <div className="character-derived-placeholder" role="status">
                  <span>CALCULATION PREVIEW / PLACEHOLDER</span>
                  <strong>Derived statistics will appear here</strong>
                  <p>Calculation formulas are not configured yet. Your values from the previous step are saved.</p>
                </div>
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
                <button className="character-create-submit" disabled={saving} type="submit">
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