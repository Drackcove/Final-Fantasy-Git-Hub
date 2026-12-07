import '../App.css'
import type { Character } from '../models/character/character_models'

function CharacterDeleteDialog({
  character,
  deleting,
  onCancel,
  onConfirm,
}: {
  character: Character
  deleting: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <div
      className="character-dialog-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !deleting) onCancel()
      }}
    >
      <section
        aria-describedby="character-delete-description"
        aria-labelledby="character-delete-title"
        aria-modal="true"
        className="character-delete-dialog"
        role="alertdialog"
      >
        <span className="character-delete-dialog__eyebrow">CONFIRM DELETION</span>
        <h2 id="character-delete-title">Delete {character.name}?</h2>
        <p id="character-delete-description">This character will be permanently removed from your archive. This cannot be undone.</p>
        <div className="character-delete-dialog__actions">
          <button autoFocus disabled={deleting} onClick={onCancel} type="button">Keep character</button>
          <button className="character-delete-dialog__confirm" disabled={deleting} onClick={onConfirm} type="button">
            {deleting ? 'Deleting…' : 'Delete character'}
          </button>
        </div>
      </section>
    </div>
  )
}
export default CharacterDeleteDialog