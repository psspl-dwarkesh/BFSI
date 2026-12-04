// Expected type-to-confirm phrase for the kill switch; re-checked server-side (the dialog also
// enforces it). Kept in a plain module (not 'use server') so both the page and the action can
// import it — a 'use server' file may only export async server actions.
export function killSwitchPhrase(active: boolean): string {
  return active ? 'PAUSE' : 'RESUME';
}
