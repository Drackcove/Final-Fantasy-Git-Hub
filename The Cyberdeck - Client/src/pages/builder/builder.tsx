import { useEffect, useState, SubmitEvent } from 'react'
import type { Character } from '../../models/character/character_models'
import type { CharacterBuildField } from '../../models/character/character_options'
import type { LifePathQuestion } from '../../models/character/life_path_question'
import type { RoleOption } from '../../models/role/role'
import {
  CHARACTER_SKILL_NAMES,
  MULTI_VERSION_CHARACTER_SKILL_NAMES,
  type CharacterSkillSubskillValue,
  type MultiVersionCharacterSkillName,
} from '../../models/character/character_skills'
import {
  COMPLETE_PACKAGE_REQUIRED_SKILLS,
  getSkillTemplateNames,
  groupSkillsByType,
  SKILL_POINT_BUDGET,
} from '../../models/skill/skill'
import type { Skill, SkillTemplate, SkillVariantOptions } from '../../models/skill/skill'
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

function getNumericSkillValue(values: unknown, skill: string): number {
  if (typeof values !== 'object' || values === null || Array.isArray(values)) return 0
  const rawValue = (values as Record<string, unknown>)[skill]
  if (
    (typeof rawValue !== 'number' && typeof rawValue !== 'string') ||
    (typeof rawValue === 'string' && !rawValue.trim())
  ) {
    return 0
  }
  const value = Number(rawValue)
  return Number.isFinite(value) ? value : 0
}

function getSkillValueRecord(values: unknown): Record<string, unknown> {
  return typeof values === 'object' && values !== null && !Array.isArray(values)
    ? values as Record<string, unknown>
    : {}
}

function isMultiVersionSkill(skill: string): skill is MultiVersionCharacterSkillName {
  return MULTI_VERSION_CHARACTER_SKILL_NAMES.some((multiVersionSkill) => multiVersionSkill === skill)
}

function getSkillSubskillValues(
  values: unknown,
  skill: MultiVersionCharacterSkillName,
): CharacterSkillSubskillValue[] {
  if (typeof values !== 'object' || values === null || Array.isArray(values)) return []
  const rawSubskills = (values as Record<string, unknown>)[skill]
  if (!Array.isArray(rawSubskills)) return []

  return rawSubskills.flatMap((rawSubskill) => {
    if (typeof rawSubskill !== 'object' || rawSubskill === null || Array.isArray(rawSubskill)) {
      return []
    }
    const subskill = rawSubskill as Record<string, unknown>
    const name = typeof subskill.name === 'string' ? subskill.name : ''
    const value = typeof subskill.value === 'number' ? subskill.value : Number(subskill.value)
    return name && Number.isFinite(value) ? [{ name, value }] : []
  }).sort((first, second) => first.name.localeCompare(second.name))
}

function getSkillRanks(values: unknown, skill: string): number[] {
  if (isMultiVersionSkill(skill)) {
    return getSkillSubskillValues(values, skill).map(({ value }) => value)
  }
  return [getNumericSkillValue(values, skill)]
}

const EMPTY_SKILL_VARIANTS: SkillVariantOptions = {
  Language: [],
  'Local Expert': [],
  Science: [],
  'Play Instrument': [],
  'Martial Arts': [],
}

function createTemplateSkillValues(
  template: SkillTemplate,
  useTemplateValues: boolean,
): Record<string, unknown> {
  return Object.fromEntries(CHARACTER_SKILL_NAMES.map((skill) => {
    const rawValue = (template as Record<string, unknown>)[skill]
    if (isMultiVersionSkill(skill)) {
      const entries = Array.isArray(rawValue) ? rawValue : []
      return [skill, entries.flatMap((entry) => {
        if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return []
        const subskill = entry as Record<string, unknown>
        if (typeof subskill.name !== 'string') return []
        const value = Number(subskill.value)
        return [{
          name: subskill.name,
          value: useTemplateValues && Number.isFinite(value) ? value : 0,
        }]
      })]
    }

    return [skill, useTemplateValues && typeof rawValue === 'number' ? rawValue : 0]
  }))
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
  const [skills, setSkills] = useState<Skill[]>([])
  const [skillVariants, setSkillVariants] = useState<SkillVariantOptions>(EMPTY_SKILL_VARIANTS)
  const [skillTemplate, setSkillTemplate] = useState<SkillTemplate | null>(null)
  const [skillTemplateLoading, setSkillTemplateLoading] = useState(false)
  const [skillTemplateError, setSkillTemplateError] = useState('')
  const [pendingSubskillNames, setPendingSubskillNames] = useState<Record<string, string>>({})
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
  const templateRole = typeof buildData.role?.role === 'string'
    ? buildData.role.role
    : character?.role

  useEffect(() => {
    let active = true

    async function loadCharacter() {
      try {
        const [response, rolesResponse, questionsResponse, skillsResponse] = await Promise.all([
          fetch(`/api/characters/${encodeURIComponent(characterId)}`),
          fetch('/api/roles'),
          fetch('/api/lifepath-questions'),
          fetch('/api/skills'),
        ])
        if (
          response.status === 401 ||
          rolesResponse.status === 401 ||
          questionsResponse.status === 401 ||
          skillsResponse.status === 401
        ) {
          window.location.replace('/login')
          return
        }

        const [result, rolesResult, questionsResult, skillsResult] = await Promise.all([
          response.json() as Promise<{ character?: Character; error?: string }>,
          rolesResponse.json() as Promise<{ roles?: RoleOption[]; error?: string }>,
          questionsResponse.json() as Promise<{ questions?: LifePathQuestion[]; error?: string }>,
          skillsResponse.json() as Promise<{
            skills?: Skill[]
            variants?: SkillVariantOptions
            error?: string
          }>,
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
        if (!skillsResponse.ok) {
          throw new Error(skillsResult.error || 'Could not load skills.')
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
          setSkills(skillsResult.skills ?? [])
          setSkillVariants(skillsResult.variants ?? EMPTY_SKILL_VARIANTS)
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
    const method = character?.creationMethod
    if (method !== 'streetrat' && method !== 'edgerunner') {
      setSkillTemplate(null)
      setSkillTemplateLoading(false)
      setSkillTemplateError('')
      return
    }
    if (!templateRole) {
      setSkillTemplate(null)
      setSkillTemplateLoading(false)
      setSkillTemplateError('')
      return
    }

    const role = templateRole
    let active = true
    setSkillTemplate(null)
    setSkillTemplateLoading(true)
    setSkillTemplateError('')

    async function loadSkillTemplate() {
      try {
        const response = await fetch(`/api/skill-templates/${encodeURIComponent(role)}`)
        if (response.status === 401) {
          window.location.replace('/login')
          return
        }
        const result = await response.json() as {
          template?: SkillTemplate
          error?: string
        }
        if (!response.ok || !result.template) {
          throw new Error(result.error || 'Could not load the skill template for this role.')
        }
        const template = result.template

        if (active) {
          setSkillTemplate(template)
          setBuildData((current) => {
            if (method === 'edgerunner' && current.skills?.values !== undefined) return current
            return {
              ...current,
              skills: {
                ...(current.skills ?? {}),
                values: createTemplateSkillValues(template, method === 'streetrat'),
              },
            }
          })
        }
      } catch (loadError) {
        if (active) {
          setSkillTemplateError(
            loadError instanceof Error
              ? loadError.message
              : 'Could not load the skill template for this role.',
          )
        }
      } finally {
        if (active) setSkillTemplateLoading(false)
      }
    }

    void loadSkillTemplate()
    return () => {
      active = false
    }
  }, [character?.creationMethod, templateRole])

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
  const isStreetrat = character?.creationMethod === 'streetrat'
  const isEdgerunner = character?.creationMethod === 'edgerunner'
  const isCompletePackage = character?.creationMethod === 'complete-package'
  const requiresSkillTemplate = isStreetrat || isEdgerunner
  const templateSkillNames = skillTemplate ? getSkillTemplateNames(skillTemplate) : []
  const displayedSkills = requiresSkillTemplate
    ? skills.filter((skill) => templateSkillNames.some((name) => name === skill.name))
    : skills
  const skillGroups = groupSkillsByType(displayedSkills)
  const currentStep = CHARACTER_BUILD_STEPS[step - 1]
  const lifePathAnswers = buildData.lifepath?.answers

  function updateField(field: CharacterBuildField, key: string, value: string) {
    setBuildData((current) => {
      const roleChanged = field === 'role' &&
        key === 'role' &&
        current.role?.role !== value &&
        (character?.creationMethod === 'streetrat' || character?.creationMethod === 'edgerunner')
      return {
        ...current,
        [field]: { ...(current[field] ?? {}), [key]: value },
        ...(roleChanged ? { skills: undefined } : {}),
      }
    })
  }

  function updateSkillValue(skill: string, value: string) {
    setBuildData((current) => {
      const values = { ...getSkillValueRecord(current.skills?.values) }
      values[skill] = value
      return {
        ...current,
        skills: { ...(current.skills ?? {}), values },
      }
    })
  }

  function updateSubskillValue(
    skill: MultiVersionCharacterSkillName,
    subskillName: string,
    value: string,
  ) {
    setBuildData((current) => {
      const subskills = getSkillSubskillValues(current.skills?.values, skill)
      const numericValue = Number(value)
      const nextSubskills = subskills.map((subskill) =>
        subskill.name === subskillName
          ? { ...subskill, value: value === '' || !Number.isFinite(numericValue) ? 0 : numericValue }
          : subskill,
      )
      return {
        ...current,
        skills: {
          ...(current.skills ?? {}),
          values: { ...getSkillValueRecord(current.skills?.values), [skill]: nextSubskills },
        },
      }
    })
  }

  function addSubskill(skill: MultiVersionCharacterSkillName) {
    const name = pendingSubskillNames[skill]?.trim()
    if (!name) return

    setBuildData((current) => {
      const subskills = getSkillSubskillValues(current.skills?.values, skill)
      if (subskills.some((subskill) => subskill.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
        return current
      }
      return {
        ...current,
        skills: {
          ...(current.skills ?? {}),
          values: {
            ...getSkillValueRecord(current.skills?.values),
            [skill]: [...subskills, { name, value: 0 }],
          },
        },
      }
    })
    setPendingSubskillNames((current) => ({ ...current, [skill]: '' }))
  }

  function removeSubskill(skill: MultiVersionCharacterSkillName, subskillName: string) {
    setBuildData((current) => ({
      ...current,
      skills: {
        ...(current.skills ?? {}),
        values: {
          ...getSkillValueRecord(current.skills?.values),
          [skill]: getSkillSubskillValues(current.skills?.values, skill)
            .filter((subskill) => subskill.name !== subskillName),
        },
      },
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
    if (step === 5 && requiresSkillTemplate && (skillTemplateLoading || !skillTemplate)) {
      setError(skillTemplateError || 'Wait for the role skill template to load before saving.')
      return
    }
    if (step === 5 && continueAfterSave &&
      (isEdgerunner || isCompletePackage) && !skillAllocationValid) {
      setError('Spend exactly 86 skill points and meet the required skill minimums before continuing.')
      return
    }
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
      const existingStepData = buildData[currentStep.field] ?? {}
      const stepData = step === 5
        ? {
            ...existingStepData,
            values: Object.fromEntries(
              CHARACTER_SKILL_NAMES.map((skill) => {
                const value = isMultiVersionSkill(skill)
                  ? getSkillSubskillValues(existingStepData.values, skill)
                  : getNumericSkillValue(existingStepData.values, skill)
                return [skill, value]
              }),
            ),
          }
        : existingStepData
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

  const budgetedSkills = isEdgerunner ? displayedSkills : skills
  const budgetedSkillNames = budgetedSkills.map(({ name }) => name)
  const skillCostsConfigured = budgetedSkills.every((skill) =>
    Number.isInteger(skill.cost) && skill.cost > 0,
  ) && (isCompletePackage
    ? budgetedSkillNames.length === CHARACTER_SKILL_NAMES.length &&
      CHARACTER_SKILL_NAMES.every((name) => budgetedSkillNames.includes(name))
    : isEdgerunner
      ? budgetedSkillNames.length === templateSkillNames.length &&
        templateSkillNames.every((name) => budgetedSkillNames.includes(name))
      : true)
  const skillRanks = budgetedSkills.flatMap(({ name }) =>
    getSkillRanks(buildData.skills?.values, name),
  )
  const skillRanksValid = skillRanks.every((value) => Number.isInteger(value) && value >= 0)
  const allocatedSkillPoints = skillCostsConfigured
    ? budgetedSkills.reduce((total, skill) =>
      total + getSkillRanks(buildData.skills?.values, skill.name)
        .reduce((skillTotal, rank) => skillTotal + rank * skill.cost, 0),
    0)
    : null
  const skillMinimumsMet = isEdgerunner
    ? displayedSkills.every((skill) => {
      const ranks = getSkillRanks(buildData.skills?.values, skill.name)
      return ranks.length > 0 && ranks.every((rank) => rank >= 2)
    })
    : isCompletePackage
      ? COMPLETE_PACKAGE_REQUIRED_SKILLS.every((skill) =>
        getNumericSkillValue(buildData.skills?.values, skill) >= 2,
      ) &&
        getSkillSubskillValues(buildData.skills?.values, 'Language')
          .some(({ name, value }) => name.toLocaleLowerCase() === 'streetslang' && value >= 2) &&
        getSkillSubskillValues(buildData.skills?.values, 'Local Expert')
          .some(({ name, value }) => name.toLocaleLowerCase() === 'your home' && value >= 2)
      : true
  const skillAllocationValid = skillCostsConfigured &&
    skillRanksValid &&
    allocatedSkillPoints === SKILL_POINT_BUDGET &&
    skillMinimumsMet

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
              {step === 5 && (
                <section aria-label="Skills" className="character-skill-catalog">
                  {requiresSkillTemplate && skillTemplateLoading && (
                    <p className="character-step-hint">Loading the role skill template…</p>
                  )}
                  {skillTemplateError && (
                    <p className="character-message" role="alert">{skillTemplateError}</p>
                  )}
                  {(isEdgerunner || isCompletePackage) && (
                    <aside className="character-skill-points" aria-live="polite">
                      <strong>SKILL POINTS {allocatedSkillPoints ?? '—'} / {SKILL_POINT_BUDGET}</strong>
                      <span>
                        {allocatedSkillPoints === null
                          ? 'Cannot calculate until skill costs are configured'
                          : allocatedSkillPoints <= SKILL_POINT_BUDGET
                            ? `${SKILL_POINT_BUDGET - allocatedSkillPoints} remaining`
                            : `${allocatedSkillPoints - SKILL_POINT_BUDGET} over budget`}
                      </span>
                      <small>
                        Skill values are ranks; each rank spends the skill's listed cost.
                        {isEdgerunner
                          ? ' Every skill in the role template needs a value of at least 2.'
                          : ` Minimum value 2 for ${COMPLETE_PACKAGE_REQUIRED_SKILLS.join(', ')}, Language (Streetslang), and Local Expert (Your Home).`}
                      </small>
                      {!skillCostsConfigured && (
                        <small role="alert">Skill costs are missing or invalid in the skill catalog.</small>
                      )}
                      {!skillRanksValid && (
                        <small role="alert">Skill values must be non-negative whole numbers.</small>
                      )}
                      {allocatedSkillPoints !== null &&
                        allocatedSkillPoints !== SKILL_POINT_BUDGET && (
                          <small>Allocate exactly {SKILL_POINT_BUDGET} points to continue.</small>
                        )}
                      {!skillMinimumsMet && (
                        <small role="alert">One or more required skills are below their minimum value.</small>
                      )}
                    </aside>
                  )}
                  {skillGroups.length && (!requiresSkillTemplate || skillTemplate)
                    ? skillGroups.map(({ type, skills: groupedSkills }) => (
                    <section className="character-skill-group" key={type}>
                      <h2>{type}</h2>
                      <div className="character-skill-group__list">
                        {groupedSkills.map((skill) => {
                          const multiVersionSkill = isMultiVersionSkill(skill.name) ? skill.name : null
                          const variantListId = `skill-versions-${skill.name
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, '-')}`

                          return (
                            <article className="character-skill-card" key={`${type}:${skill.name}`}>
                              <div className="character-skill-card__heading">
                                <h3>
                                  {skill.name}
                                  {skill.cost === 2 && <span className="character-skill-card__cost"> (x2)</span>}
                                </h3>
                                <span>{skill.stat}</span>
                              </div>
                              <p>{skill.description}</p>
                              {multiVersionSkill ? (
                                <div className="character-skill-card__subskills">
                                  {getSkillSubskillValues(buildData.skills?.values, multiVersionSkill)
                                    .map((subskill) => (
                                      <div className="character-skill-subskill" key={subskill.name}>
                                        <span>{subskill.name}</span>
                                        <label>
                                          <span>VALUE</span>
                                          <input
                                            aria-label={`${skill.name} ${subskill.name} value`}
                                            onChange={(event) => updateSubskillValue(
                                              multiVersionSkill,
                                              subskill.name,
                                              event.target.value,
                                            )}
                                            type="number"
                                            min={0}
                                            step={1}
                                            value={subskill.value}
                                            disabled={isStreetrat}
                                          />
                                        </label>
                                        <button
                                          aria-label={`Remove ${subskill.name} from ${skill.name}`}
                                          onClick={() => removeSubskill(multiVersionSkill, subskill.name)}
                                          type="button"
                                          disabled={isStreetrat}
                                        >
                                          REMOVE
                                        </button>
                                      </div>
                                    ))}
                                  <div className="character-skill-subskill__add">
                                    <label htmlFor={`${variantListId}-name`}>ADD A VERSION</label>
                                    <input
                                      autoComplete="off"
                                      disabled={isStreetrat}
                                      id={`${variantListId}-name`}
                                      list={variantListId}
                                      onChange={(event) => setPendingSubskillNames((current) => ({
                                        ...current,
                                        [multiVersionSkill]: event.target.value,
                                      }))}
                                      value={pendingSubskillNames[multiVersionSkill] ?? ''}
                                    />
                                    <datalist id={variantListId}>
                                      {skillVariants[multiVersionSkill].map((name) => (
                                        <option key={name} value={name} />
                                      ))}
                                    </datalist>
                                    <button
                                      disabled={
                                        isStreetrat || !pendingSubskillNames[multiVersionSkill]?.trim()
                                      }
                                      onClick={() => addSubskill(multiVersionSkill)}
                                      type="button"
                                    >
                                      ADD
                                    </button>
                                    <small>Choose a listed name or enter your own.</small>
                                  </div>
                                </div>
                              ) : (
                                <label className="character-skill-card__value">
                                  <span>VALUE</span>
                                  <input
                                    aria-label={`${skill.name} value`}
                                    onChange={(event) => updateSkillValue(skill.name, event.target.value)}
                                    type="number"
                                    min={0}
                                    step={1}
                                    value={getNumericSkillValue(buildData.skills?.values, skill.name)}
                                    disabled={isStreetrat}
                                  />
                                </label>
                              )}
                            </article>
                          )
                        })}
                      </div>
                    </section>
                  )) : requiresSkillTemplate && (skillTemplateLoading || skillTemplateError) ? null : (
                    <p className="character-step-hint">
                      {requiresSkillTemplate && !skillTemplate
                        ? 'No skills are available for this role template.'
                        : 'No skills are configured yet. Add skill records to the `skills` collection.'}
                    </p>
                  )}
                </section>
              )}
              {step >= 6 && step <= 8 && (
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
                    (step === 4 && (!derivedStatsProcessed || !derivedStats)) ||
                    (step === 5 && requiresSkillTemplate && (skillTemplateLoading || !skillTemplate)) ||
                    (step === 5 && (isEdgerunner || isCompletePackage) && !skillAllocationValid)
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