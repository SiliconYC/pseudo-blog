export interface Profile { childName: string }
export const blankProfile: Profile = { childName: '' };

export function profileKey(board?: string) {
  return 'sunny_sports_card_v4_' + (board ?? 'practice');
}

export function loadProfile(key: string): Profile {
  try {
    const name = JSON.parse(localStorage.getItem(key) ?? '{}').childName;
    return typeof name === 'string' ? { childName: name } : blankProfile;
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
