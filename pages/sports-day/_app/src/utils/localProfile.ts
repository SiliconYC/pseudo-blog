export interface Profile { childName: string; separate?: boolean }
export const blankProfile: Profile = { childName: '' };

export function profileKey(board?: string) {
  return 'sunny_sports_card_v4_' + (board ?? 'practice');
}

export function loadProfile(key: string): Profile {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '{}');
    return typeof data.childName === 'string' ? { childName: data.childName, separate: data.separate === true } : blankProfile;
  } catch {
    return blankProfile;
  }
}

export function saveProfile(key: string, value: Profile) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
