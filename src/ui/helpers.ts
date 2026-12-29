export const gradeText = (g: string) => (!g || g.includes('صف') ? g : `الصف ${g}`)

/** For navigating after a save: does nothing if the user has already moved to another screen. */
export function leaveTo() {
  const from = location.hash
  return (to: string) => { if (location.hash === from) location.hash = to }
}
