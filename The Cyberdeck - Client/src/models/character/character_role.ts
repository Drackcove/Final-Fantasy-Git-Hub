export type CharacterRoleChoices = Record<string, string | number | boolean>

export type CharacterRoleSelection = {
  role: string
  choices: CharacterRoleChoices
}
