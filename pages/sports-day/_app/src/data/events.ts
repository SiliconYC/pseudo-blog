export type EventId =
  | 'relay_crawl'
  | 'relay_seed'
  | 'relay_harvest'
  | 'relay_cart'
  | 'relay_sugarcane'
  | 'kids_tug'
  | 'family_pole'
  | 'family_corn'
  | 'pk_snake'
  | 'pk_tug';

export type CategoryId = 'relay' | 'kids_tug' | 'family' | 'pk';

export type ParticipantRole = 'child' | 'family' | 'parent' | 'teacher';

export interface SportsEvent {
  id: EventId;
  categoryId: CategoryId;
  name: string;
  subtitle: string;
  maxSlots: number | null; // null means unlimited (全班参与)
  unit: string;
  defaultRole: ParticipantRole;
  allowRoleChoice?: boolean;
  isFamilyEvent?: boolean;
}

export interface EventCategory {
  id: CategoryId;
  title: string;
  summaryText: string;
  description: string;
  imagePath: string;
  imageAlt: string;
  accentHex: string;
  softTintBg: string;
  events: SportsEvent[];
}

export interface RegistrationRecord {
  id: string;
  eventId: EventId;
  childName: string;
  participantName: string;
  participantRole: ParticipantRole;
  note: string;
  mine: boolean;
  createdAtMs: number;
  updatedAtMs: number;
  version: string;
}

export type RegistrationInput = Pick<RegistrationRecord, 'eventId' | 'childName' | 'participantName' | 'participantRole' | 'note'>;

export const VALIDATION_LIMITS = {
  childNameMin: 1,
  childNameMax: 20,
  participantNameMin: 1,
  participantNameMax: 32,
  noteMax: 40,
} as const;

export const HERO_IMAGE_PATH = './media/sunny.webp';

export const EVENT_CATEGORIES: EventCategory[] = [
  {
    id: 'relay',
    title: '接力赛',
    summaryText: '共 6 人 · 5 个接力棒次',
    description: '小小农夫接力大闯关，五棒联动把丰收带回家',
    imagePath: './media/relay.webp',
    imageAlt: '装满麦穗、甘蔗与嫩芽的小木推车绘本插画',
    accentHex: '#2F9E66',
    softTintBg: '#EDF6F0',
    events: [
      {
        id: 'relay_crawl',
        categoryId: 'relay',
        name: '爬爬乐',
        subtitle: '第一棒 · 萌宝灵活钻爬出发',
        maxSlots: 1,
        unit: '人',
        defaultRole: 'child',
      },
      {
        id: 'relay_seed',
        categoryId: 'relay',
        name: '播种小达人',
        subtitle: '第二棒 · 稳稳播下希望种子',
        maxSlots: 1,
        unit: '人',
        defaultRole: 'child',
      },
      {
        id: 'relay_harvest',
        categoryId: 'relay',
        name: '五谷丰收',
        subtitle: '第三棒 · 快乐采摘满满五谷',
        maxSlots: 1,
        unit: '人',
        defaultRole: 'child',
      },
      {
        id: 'relay_cart',
        categoryId: 'relay',
        name: '推车运粮',
        subtitle: '第四棒 · 小车稳稳运粮冲刺',
        maxSlots: 1,
        unit: '人',
        defaultRole: 'child',
      },
      {
        id: 'relay_sugarcane',
        categoryId: 'relay',
        name: '扛甘蔗',
        subtitle: '第五棒 · 两位宝贝齐心扛甘蔗',
        maxSlots: 2,
        unit: '人',
        defaultRole: 'child',
      },
    ],
  },
  {
    id: 'kids_tug',
    title: '幼儿拔河',
    summaryText: '全班宝贝一起上阵',
    description: '全班集体项目，不限名额，确认参加即可点名留档',
    imagePath: './media/tug.webp',
    imageAlt: '系着橘红色丝带的拔河麻绳绘本插画',
    accentHex: '#F26B3A',
    softTintBg: '#FDF1EC',
    events: [
      {
        id: 'kids_tug',
        categoryId: 'kids_tug',
        name: '幼儿拔河（全班）',
        subtitle: '全班小勇士一二一二齐喊加油',
        maxSlots: null,
        unit: '人',
        defaultRole: 'child',
      },
    ],
  },
  {
    id: 'family',
    title: '亲子项目',
    summaryText: '共 13 组家庭 · 爸妈宝贝搭档',
    description: '大手拉小手默契配合，记录最热闹的亲子瞬间',
    imagePath: './media/family.webp',
    imageAlt: '挑着两筐金黄玉米的竹扁担绘本插画',
    accentHex: '#D98A00',
    softTintBg: '#FCF5E5',
    events: [
      {
        id: 'family_pole',
        categoryId: 'family',
        name: '扁担接力赛',
        subtitle: '亲子携手挑起丰收小扁担接力奔跑',
        maxSlots: 8,
        unit: '组家庭',
        defaultRole: 'family',
        isFamilyEvent: true,
      },
      {
        id: 'family_corn',
        categoryId: 'family',
        name: '剥玉米',
        subtitle: '爸妈和宝贝合力比赛，看谁剥得又快又干净',
        maxSlots: 5,
        unit: '组家庭',
        defaultRole: 'family',
        isFamilyEvent: true,
      },
    ],
  },
  {
    id: 'pk',
    title: '教师 PK 家长',
    summaryText: '共 16 人 · 大朋友欢乐对决',
    description: '老师与家长同场竞技，把运动会气氛推向最高潮',
    imagePath: './media/pk.webp',
    imageAlt: '彩色运动会三角旗与微笑毛毛虫绘本插画',
    accentHex: '#3578E5',
    softTintBg: '#EDF3FC',
    events: [
      {
        id: 'pk_snake',
        categoryId: 'pk',
        name: '贪吃蛇',
        subtitle: '家长队与教师队趣味串联跑，可选择身份报名',
        maxSlots: 8,
        unit: '人',
        defaultRole: 'parent',
        allowRoleChoice: true,
      },
      {
        id: 'pk_tug',
        categoryId: 'pk',
        name: '家长 / 教师拔河',
        subtitle: '力气与笑声齐飞的压轴拉锯战，可选择身份报名',
        maxSlots: 8,
        unit: '人',
        defaultRole: 'parent',
        allowRoleChoice: true,
      },
    ],
  },
];

export const ALL_EVENTS: SportsEvent[] = EVENT_CATEGORIES.flatMap((cat) => cat.events);

export const EVENT_MAP: Record<EventId, SportsEvent> = ALL_EVENTS.reduce(
  (acc, ev) => {
    acc[ev.id] = ev;
    return acc;
  },
  {} as Record<EventId, SportsEvent>
);

export const TOTAL_CAPPED_SLOTS = ALL_EVENTS.reduce(
  (sum, ev) => sum + (ev.maxSlots ?? 0),
  0
);

export const ROLE_LABELS: Record<ParticipantRole, string> = {
  child: '宝贝',
  family: '亲子家庭',
  parent: '家长队',
  teacher: '教师队',
};
