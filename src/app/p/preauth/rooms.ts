// Room categories a hospital can request, in the words the desk uses. The keys match the room-rent rules in
// src/server/engines/health-calc.ts.

export const ROOM_CATEGORIES = [
  { value: 'general', label: 'General ward' },
  { value: 'twin_sharing', label: 'Twin sharing room' },
  { value: 'single_private', label: 'Single private room' },
  { value: 'deluxe', label: 'Deluxe room' },
  { value: 'icu', label: 'ICU' },
] as const;

export function roomLabel(value: string | null | undefined): string | null {
  if (!value) return null;
  return ROOM_CATEGORIES.find((r) => r.value === value)?.label ?? value.replace(/_/g, ' ');
}
