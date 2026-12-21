export interface Profile { childName: string; separate?: boolean; others?: string[] }
export const blankProfile: Profile = { childName: '' };

export function profileKey(board?: string) {
  return 'sunny_sports_card_v4_' + (board ?? 'practice');
}

export function loadProfile(key: string): Profile {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '{}');
    if (!data.childName || typeof data.childName !== 'string') return blankProfile;
    return {
      childName: data.childName, separate: data.separate === true,
      others: Array.isArray(data.others) ? data.others.filter((n: unknown) => typeof n === 'string') : [],
    };
  } catch {
    return blankProfile;
  }
}

export function saveProfile(key: string, value: Profile) {
  try {
    if (!value.childName) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
