export const companions = ['妈妈', '爸爸', '全家', '爷爷', '奶奶'] as const;
export type Companion = (typeof companions)[number];
export interface Profile {
  childName: string;
  teacherName: string;
  defaultCompanion: Companion;
  identityMode: 'parent' | 'teacher';
}

export const blankProfile: Profile = {
  childName: '', teacherName: '', defaultCompanion: '妈妈', identityMode: 'parent',
};

export function profileKey(board?: string) {
  return 'sunny_sports_card_v3_' + (board ?? 'practice');
}

export function loadProfile(key: string): Profile {
  try {
    const raw = localStorage.getItem(key) ?? localStorage.getItem('kindergarten_sports_profile_v2');
    const data = raw ? JSON.parse(raw) : {};
    return {
      childName: typeof data.childName === 'string'
        ? data.childName.slice(0, 20)
        : (localStorage.getItem('kindergarten_sports_child_name_v1') ?? '').slice(0, 20),
      teacherName: typeof data.teacherName === 'string' ? data.teacherName.slice(0, 32) : '',
      defaultCompanion: companions.includes(data.defaultCompanion) ? data.defaultCompanion : '妈妈',
      identityMode: data.identityMode === 'teacher' ? 'teacher' : 'parent',
    };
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
