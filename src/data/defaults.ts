import type {
  Coupon,
  DailyQuestion,
  DateIdea,
  LoveSpaceData,
  PublicUserCard,
  WeatherLocation
} from '../types';
import { formatDateKey, isoDaysFromNow } from '../utils/dates';

export const PRESET_CITIES: WeatherLocation[] = [
  { city: 'Istanbul', lat: 41.0082, lng: 28.9784 },
  { city: 'Tehran', lat: 35.6892, lng: 51.389 },
  { city: 'Milan', lat: 45.4642, lng: 9.19 },
  { city: 'Rome', lat: 41.9028, lng: 12.4964 },
  { city: 'Tabriz', lat: 38.0962, lng: 46.2738 },
  { city: 'London', lat: 51.5072, lng: -0.1276 },
  { city: 'Paris', lat: 48.8566, lng: 2.3522 },
  { city: 'Dubai', lat: 25.2048, lng: 55.2708 }
];

export const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #f472b6 0%, #8b5cf6 100%)',
  'linear-gradient(135deg, #38bdf8 0%, #6366f1 100%)',
  'linear-gradient(135deg, #fb923c 0%, #f43f5e 100%)',
  'linear-gradient(135deg, #34d399 0%, #0ea5e9 100%)',
  'linear-gradient(135deg, #c084fc 0%, #f472b6 100%)'
];

export const STARTER_QUESTIONS: DailyQuestion[] = [
  {
    id: formatDateKey(),
    prompt: {
      en: 'What small moment made you feel closest to me recently?',
      fa: 'چه لحظه کوچکی اخیراً باعث شد بیشترین نزدیکی را با هم حس کنی؟',
      it: 'Quale piccolo momento ti ha fatto sentire più vicino a me di recente?',
      tr: 'Son zamanlarda bana en yakın hissettiren küçük an hangisiydi?'
    },
    answers: {},
    unlocked: false
  },
  {
    id: isoDaysFromNow(-1),
    prompt: {
      en: 'If we had two free hours tonight, how would you spend them together?',
      fa: 'اگر امشب دو ساعت کاملاً آزاد داشتیم، چطور با هم می‌گذروندیمش؟',
      it: 'Se avessimo due ore libere stasera, come le passeremmo insieme?',
      tr: 'Bu akşam plansız iki saatimiz olsaydı birlikte nasıl geçirirdik?'
    },
    answers: {},
    unlocked: false
  }
];

export function createInitialSpaceData(
  spaceId: string,
  memberA: PublicUserCard,
  memberB: PublicUserCard
): LoveSpaceData {
  const now = Date.now();
  const today = formatDateKey();

  const starterCoupons: Coupon[] = [
    {
      id: 'cp-movie',
      createdByUid: memberA.uid,
      title: 'Movie Night — Zero Phones',
      subtitle: 'Your pick, my snacks, total focus',
      scratched: false,
      claimed: false,
      iconKey: 'tea',
      createdAt: now
    },
    {
      id: 'cp-dinner',
      createdByUid: memberA.uid,
      title: 'Dinner Out — Your Choice',
      subtitle: 'Pick the spot and your favorite table',
      scratched: false,
      claimed: false,
      iconKey: 'dinner',
      createdAt: now
    },
    {
      id: 'cp-peace',
      createdByUid: memberB.uid,
      title: 'Instant Peace Treaty',
      subtitle: 'Pause any disagreement and reset softly',
      scratched: false,
      claimed: false,
      iconKey: 'peace',
      createdAt: now
    }
  ];

  const starterDates: DateIdea[] = [
    {
      id: 'dt-sunset',
      title: 'Golden-hour walk with two coffees',
      subtitle: 'No destination, just headphones split in two',
      tag: 'Outdoors',
      votes: {},
      createdAt: now
    },
    {
      id: 'dt-cook',
      title: 'Cook a recipe we have never tried',
      subtitle: 'Music on, late kitchen laughter',
      tag: 'Home',
      votes: {},
      createdAt: now
    },
    {
      id: 'dt-photos',
      title: 'Late-night photo scroll & future list',
      subtitle: 'Pick three places we want to visit next',
      tag: 'Cozy',
      votes: {},
      createdAt: now
    }
  ];

  return {
    config: {
      spaceId,
      members: [memberA.uid, memberB.uid].sort(),
      memberProfiles: {
        [memberA.uid]: memberA,
        [memberB.uid]: memberB
      },
      anniversaryDate: today,
      weatherLocation: PRESET_CITIES[0],
      createdAt: now
    },
    messages: [
      {
        id: `msg-welcome-${now}`,
        senderUid: memberA.uid,
        type: 'pulse',
        text: `${memberA.displayName} & ${memberB.displayName} connected`,
        reactions: {},
        readBy: [memberA.uid, memberB.uid],
        createdAt: now
      }
    ],
    dailyQuestions: STARTER_QUESTIONS.map((q) => ({ ...q, answers: {} })),
    envelopes: [],
    watchList: [],
    coupons: starterCoupons,
    dateMatch: starterDates,
    mixtape: [],
    memories: [],
    gratitudeJar: [],
    softLandings: [],
    issues: [],
    passportStamps: [],
    rhythmEvents: [],
    presence: {
      [memberA.uid]: {
        online: true,
        typing: false,
        holdingHand: false,
        mood: 'inLove',
        energy: 82,
        lastSeen: now
      },
      [memberB.uid]: {
        online: true,
        typing: false,
        holdingHand: false,
        mood: 'cozy',
        energy: 78,
        lastSeen: now
      }
    }
  };
}
