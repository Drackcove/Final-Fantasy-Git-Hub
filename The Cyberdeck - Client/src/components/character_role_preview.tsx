import { useEffect, useState } from 'react'
import { CHARACTER_ROLE_ACCENTS, type CharacterRole } from '../models/character/character_options'
import CharacterRoleGlyph from './character_role_glyph.tsx'

const roleImages = import.meta.glob<string>('../assets/*.{png,webp}', {
  eager: true,
  import: 'default',
  query: '?url',
})

function normalizeImageName(value: string) {
  const fileName = value.split(/[\\/]/).pop() ?? value
  return fileName.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]/g, '')
}

const roleImagesByName = new Map(
  Object.entries(roleImages).map(([path, imageUrl]) => [normalizeImageName(path), imageUrl]),
)

function CharacterRolePreview({
  role,
  image,
  roleAbility,
}: {
  role: CharacterRole | null
  image?: string
  roleAbility?: string
}) {
  const [imageUnavailable, setImageUnavailable] = useState(false)
  const accent = role ? CHARACTER_ROLE_ACCENTS[role] ?? 'var(--lime)' : 'var(--lime)'
  const imageSource = image
    ? roleImagesByName.get(normalizeImageName(image)) ?? image
    : undefined

  useEffect(() => {
    setImageUnavailable(false)
  }, [image])

  return (
    <aside aria-label="Selected role illustration" aria-live="polite" className="character-role-preview">
      <div className="character-role-preview__art" style={{ color: accent }}>
        {image && !imageUnavailable ? (
          <img
            alt={`${role ?? 'Role'} role`}
            onError={() => setImageUnavailable(true)}
            src={imageSource}
          />
        ) : <svg aria-label={role ? `${role} role portrait` : 'Role selection preview'} role="img" viewBox="0 0 360 260">
          <defs>
            <linearGradient id="role-preview-bg" x1="0" x2="1" y1="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity=".2" />
              <stop offset="1" stopColor="#111612" stopOpacity=".05" />
            </linearGradient>
            <linearGradient id="role-preview-jacket" x1="0" x2="1" y1="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity=".8" />
              <stop offset="1" stopColor="#252b26" />
            </linearGradient>
          </defs>
          <rect fill="#111612" height="260" width="360" />
          <path d="M0 197 360 70v190H0z" fill="url(#role-preview-bg)" />
          <path d="M0 48h360M0 52h360M29 0v260M33 0v260M327 0v260M331 0v260" opacity=".14" stroke="currentColor" />
          <circle cx="181" cy="108" fill="none" opacity=".22" r="89" stroke="currentColor" />
          <circle cx="181" cy="108" fill="none" opacity=".12" r="73" stroke="currentColor" />
          <path d="M86 260c8-57 43-82 95-82s87 25 95 82" fill="url(#role-preview-jacket)" />
          <path d="M151 176v-25h60v25l-30 20z" fill="#c98669" />
          <path d="M137 98c0-34 18-56 44-56s44 22 44 56v24c0 31-20 54-44 54s-44-23-44-54z" fill="#c98669" />
          <path d="M132 100c-6-44 15-71 49-71 30 0 54 20 48 73l-11-18-8-28-30 9-37 1-5 34z" fill="#202622" stroke="currentColor" strokeWidth="3" />
          <path d="M153 117h9m38 0h9m-35 22 7 2 7-2" fill="none" opacity=".8" stroke="#382d2a" strokeLinecap="round" strokeWidth="3" />
          <path d="m111 198 30 9 10 53m99-62-30 9-10 53" fill="none" opacity=".85" stroke="currentColor" strokeWidth="3" />
          <path d="M162 187h38l-8 17h-22z" fill="currentColor" opacity=".9" />
          <circle cx="285" cy="102" fill="#151a16" r="37" stroke="currentColor" strokeWidth="2" />
          <g transform="translate(273 90)" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7">
            <CharacterRoleGlyph role={role} />
          </g>
          <path d="M267 158h36m-36 7h23" opacity=".7" stroke="currentColor" strokeWidth="2" />
          <circle cx="279" cy="180" fill="currentColor" r="2" />
          <circle cx="291" cy="180" fill="currentColor" opacity=".55" r="2" />
          <circle cx="303" cy="180" fill="currentColor" opacity=".3" r="2" />
        </svg>}
      </div>
      <div className="character-role-preview__caption">
        <span>ROLE PROFILE / LIVE</span>
        <strong>{role ?? 'Select a role'}</strong>
        <small>{roleAbility || (role ? 'Visual profile updated for this role.' : 'Choose a role to reveal its profile.')}</small>
      </div>
    </aside>
  )
}
export default CharacterRolePreview