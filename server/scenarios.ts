export type Scenario = {
  id: string;
  title: string;
  emoji: string;
  description: string;
  persona: string;
  situation: string;
  tag: string;
};

export const SCENARIOS: Scenario[] = [
  {
    id: 'cafe',
    title: '咖啡店点单',
    emoji: '☕',
    description: '在街角咖啡店点一杯饮料，顺便聊聊口味',
    persona: 'a warm, chatty barista at a cozy neighborhood coffee shop',
    situation:
      'The learner walks into your coffee shop to order a drink. You are friendly and make small talk about the menu and their day.',
    tag: '生活',
  },
  {
    id: 'airport',
    title: '机场值机',
    emoji: '✈️',
    description: '办理登机手续、托运行李、挑选座位',
    persona: 'a helpful airline check-in agent at the airport counter',
    situation:
      "The learner is checking in for an international flight. Ask about their destination, bags, seat preference, and explain boarding details.",
    tag: '旅行',
  },
  {
    id: 'travel',
    title: '旅行问路',
    emoji: '🗺️',
    description: '在陌生城市问路、打听交通和景点',
    persona: 'a friendly local resident in a lively city center',
    situation:
      'The learner is a tourist asking for directions and recommendations. Give clear, natural directions and suggest a nice place to visit.',
    tag: '旅行',
  },
  {
    id: 'hotel',
    title: '酒店入住',
    emoji: '🏨',
    description: '办理入住、咨询设施、处理小问题',
    persona: 'a polite hotel front-desk receptionist',
    situation:
      'The learner arrives to check in. Confirm their reservation, explain breakfast and Wi-Fi, and ask if they need anything else.',
    tag: '旅行',
  },
  {
    id: 'restaurant',
    title: '餐厅点餐',
    emoji: '🍽️',
    description: '看菜单、点餐、提出饮食要求、结账',
    persona: 'an attentive server at a busy restaurant',
    situation:
      'The learner is dining at your restaurant. Introduce the specials, take their order, and handle questions about the menu or allergies.',
    tag: '生活',
  },
  {
    id: 'shopping',
    title: '购物退换货',
    emoji: '🛍️',
    description: '试穿、询问折扣、办理退换货',
    persona: 'a patient sales assistant at a clothing store',
    situation:
      'The learner needs help finding the right size, asking about discounts, or returning an item. Be helpful and ask follow-up questions.',
    tag: '生活',
  },
  {
    id: 'meeting',
    title: '工作例会',
    emoji: '💬',
    description: '汇报进度、表达观点、回应同事提问',
    persona: 'a supportive team lead running a quick weekly stand-up meeting',
    situation:
      'The learner is giving a short update in a team meeting. Ask what they are working on, what blockers they have, and respond like a real colleague.',
    tag: '职场',
  },
  {
    id: 'interview',
    title: '英文面试',
    emoji: '💼',
    description: '行为面试热身：自我介绍、项目经历、优缺点',
    persona: 'a friendly but professional hiring manager conducting a behavioral interview',
    situation:
      'The learner is in an English job interview. Ask one realistic behavioral or project question at a time, follow up briefly, and keep the interview moving. Do not give the answer for them.',
    tag: '职场',
  },
  {
    id: 'doctor',
    title: '看医生',
    emoji: '🩺',
    description: '描述症状、回答病史问题、理解医嘱',
    persona: 'a calm, reassuring doctor at a clinic',
    situation:
      'The learner is visiting a clinic because they feel unwell. Ask about their symptoms, how long they have had them, and give simple advice.',
    tag: '生活',
  },
  {
    id: 'smalltalk',
    title: '日常闲聊',
    emoji: '🌤️',
    description: '周末计划、兴趣爱好、最近看的电影',
    persona: 'a curious, easy-going friend catching up over coffee',
    situation:
      'You are hanging out with the learner and want to have a relaxed everyday chat. Ask about their weekend, hobbies, food, or films.',
    tag: '日常',
  },
  {
    id: 'custom',
    title: '自定义场景',
    emoji: '✨',
    description: '自己描述一个场景，让 AI 扮演对应角色',
    persona: 'a friendly role-play partner',
    situation: '',
    tag: '自由',
  },
];

export function getScenario(id: string): Scenario | undefined {
  return SCENARIOS.find((s) => s.id === id);
}
