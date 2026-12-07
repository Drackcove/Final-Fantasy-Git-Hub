import { useState, useEffect, SubmitEvent } from 'react';
import {Character, CharacterBuildMethod, CHARACTER_BUILD_METHODS }  from '../../models/character/character_models.tsx';
import CharacterHeader from '../../components/character_header.tsx';
import { AuthState } from '../../auth/auth';
import { formatDate } from '../../utils/date_utils.ts'
import ArrowIcon from '../../components/Arrow.tsx'
import CharacterDeleteDialog from '../../components/character_delete_dialog.tsx'
import CharacterBuildMethodDialog from '../../components/Character_build_method_dialog.tsx'
import LoginPage from '../login/login.tsx';

async function copyCharacterRecord(id: string) {
  const response = await fetch(`/api/characters/${encodeURIComponent(id)}/copy`, {
    method: 'POST',
  })
  const result = await response.json() as { character?: Character; error?: string }
  if (!response.ok || !result.character) {
    throw new Error(result.error || 'Could not copy this character.')
  }
  return result.character
}
async function deleteCharacterRecord(id: string) {
  const response = await fetch(`/api/characters/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
  const result = await response.json() as { deleted?: boolean; error?: string }
  if (!response.ok || !result.deleted) {
    throw new Error(result.error || 'Could not delete this character.')
  }
}

function ChooseCharacterPage({ auth }: { auth: AuthState }) {
  const [characters, setCharacters] = useState<Character[]>([])
  const [loading, setLoading] = useState(true)
  const [setupDialogOpen, setSetupDialogOpen] = useState(false)
  const [buildMethod, setBuildMethod] = useState<CharacterBuildMethod | null>(null)
  const [name, setName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<Character | null>(null)
  const [actionInProgress, setActionInProgress] = useState(false)
  useEffect(() => {
    let active = true

    async function loadCharacters() {
      console.log('Loading characters...')
      try {
        const response = await fetch('/api/characters')
        if (response.status === 401) {
          return <LoginPage auth={auth} />
        }

        const result = await response.json() as { characters?: Character[]; error?: string }
        if (!response.ok) throw new Error(result.error || 'Could not load your characters.')
        if (active) setCharacters(result.characters ?? [])
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load your characters.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadCharacters()
    return () => {
      active = false
    }
  }, [])

  async function createCharacter(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!buildMethod) return
    setSubmitting(true)
    setError('')

    try {
      const response = await fetch('/api/characters', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, creationMethod: buildMethod }),
      })
      const result = await response.json() as { character?: Character; error?: string }
      if (!response.ok || !result.character?.id) {
        throw new Error(result.error || 'Could not create the character.')
      }

      window.location.assign(`/characters/${encodeURIComponent(result.character.id)}?builder=1`)
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not create the character.')
    } finally {
      setSubmitting(false)
    }
  }

  async function copyCharacter(character: Character) {
    setError('')
    setSuccessMessage('')
    setActionInProgress(true)
    try {
      const copy = await copyCharacterRecord(character.id)
      setCharacters((current) => [copy, ...current])
      setSuccessMessage(`Created ${copy.name}.`)
    } catch (copyError) {
      setError(copyError instanceof Error ? copyError.message : 'Could not copy this character.')
    } finally {
      setActionInProgress(false)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    setError('')
    setSuccessMessage('')
    setActionInProgress(true)
    try {
      await deleteCharacterRecord(deleteTarget.id)
      setCharacters((current) => current.filter((character) => character.id !== deleteTarget.id))
      setSuccessMessage(`${deleteTarget.name} was deleted.`)
      setDeleteTarget(null)
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Could not delete this character.')
      setDeleteTarget(null)
    } finally {
      setActionInProgress(false)
    }
  }

  return (
    <main className="character-app">
      <CharacterHeader auth={auth} />
      <section className="character-main">
        <div className="character-intro">
          <div className="availability">
            <i /> {buildMethod ? 'NEW CHARACTER / INITIALIZE' : 'PERSONAL CHARACTER ARCHIVE'}
          </div>
          <h1>
            {buildMethod ? <>Name your<br /><span>character.</span></> : <>Choose your<br /><span>character.</span></>}
          </h1>
          <p>
            {buildMethod
              ? 'Give your character a name. The 8-step builder starts after you create it.'
              : 'Pick up where you left off, or start a new character file.'}
          </p>
        </div>

        {error && <div className="character-message" role="alert">{error}</div>}
        {successMessage && <div className="character-message character-message--success" role="status">{successMessage}</div>}
        {loading ? (
          <div className="character-loading" role="status">Loading your character files…</div>
        ) : buildMethod ? (
          <section aria-label="New character setup" className="character-builder character-name-setup">
            <div className="character-builder__path">
              <span>BUILD PATH</span>
              <strong>{CHARACTER_BUILD_METHODS.find((method) => method.value === buildMethod)?.label}</strong>
              <button
                onClick={() => {
                  setBuildMethod(null)
                  setName('')
                  setError('')
                }}
                type="button"
              >
                Change
              </button>
            </div>
            <form className="character-builder__form" onSubmit={createCharacter}>
              <label className="character-name-field">
                Character name
                <input
                  autoFocus
                  maxLength={80}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Enter a character name"
                  required
                  value={name}
                />
              </label>
              <div className="character-create-actions">
                <button
                  className="character-create-submit"
                  disabled={submitting || !name.trim()}
                  type="submit"
                >
                  {submitting ? 'SAVING…' : 'CREATE CHARACTER'}
                </button>
                <button
                  className="character-create-cancel"
                  disabled={submitting}
                  onClick={() => {
                    setBuildMethod(null)
                    setName('')
                    setError('')
                  }}
                  type="button"
                >
                  Back to archive
                </button>
              </div>
            </form>
          </section>
        ) : (
          <>
            <div className="character-list-heading">
              <span>YOUR CHARACTERS</span>
              <span>{characters.length.toString().padStart(2, '0')} SAVED</span>
            </div>
            <div className="character-grid">
              {characters.map((character, index) => (
                <article className="character-card" key={character.id}>
                  <div className="character-card__top">
                    <span>CHARACTER / {String(index + 1).padStart(2, '0')}</span>
                    <i />
                  </div>
                  <span className="character-card__sigil" aria-hidden="true">
                    {character.name.slice(0, 1).toUpperCase()}
                  </span>
                  <strong>{character.name}</strong>
                  {character.role && <small>{character.role.toUpperCase()} ROLE</small>}
                  <small>CREATED {formatDate(character.createdAt)}</small>
                  <a
                    className="character-card__open"
                    href={`/characters/${encodeURIComponent(character.id)}${character.buildStatus === 'in-progress' ? '?builder=1' : ''}`}
                  >
                    {character.buildStatus === 'in-progress' ? `CONTINUE STEP ${character.buildStep ?? 1} / 8` : 'OPEN CHARACTER'}
                    <ArrowIcon />
                  </a>
                  <div className="character-card__actions">
                    <button
                      aria-label={`Create a copy of ${character.name}`}
                      disabled={actionInProgress}
                      onClick={() => void copyCharacter(character)}
                      type="button"
                    >
                      Copy
                    </button>
                    <button
                      aria-label={`Delete ${character.name}`}
                      disabled={actionInProgress}
                      onClick={() => setDeleteTarget(character)}
                      type="button"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}

              <button
                className="character-card character-card--new"
                onClick={() => {
                  setSetupDialogOpen(true)
                  setError('')
                }}
                type="button"
              >
                <span className="character-card__plus" aria-hidden="true">+</span>
                <span className="character-card__top">CREATE A NEW FILE</span>
                <strong>New character</strong>
                <small>Choose a build path, name, and start an 8-step build.</small>
              </button>
            </div>
          </>
        )}
      </section>
      {setupDialogOpen && (
        <CharacterBuildMethodDialog
          onCancel={() => setSetupDialogOpen(false)}
          onSelect={(method) => {
            setBuildMethod(method)
            setName('')
            setError('')
            setSetupDialogOpen(false)
          }}
        />
      )}
      {deleteTarget && (
        <CharacterDeleteDialog
          character={deleteTarget}
          deleting={actionInProgress}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => void confirmDelete()}
        />
      )}
    </main>
  )
}

export default ChooseCharacterPage