export type OptionKey = 'A' | 'B' | 'C' | 'D';

export interface QuizOption {
  key: OptionKey;
  text: string;
}

export interface QuizQuestion {
  id: number;
  question: string;
  options: QuizOption[];
  correctKey: OptionKey;
  topic: string;
  explanation: string;
}

export const QUIZ_TOPICS = [
  'সব বিষয়',
  'হার্ডওয়্যার ও সফটওয়্যার',
  'কম্পিউটারের গঠন ও CPU',
  'ইনপুট ও আউটপুট ডিভাইস',
  'মেমোরি ও স্টোরেজ',
  'ডেটা ও ইনফরমেশন',
  'কম্পিউটারের প্রজন্ম',
] as const;

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 1,
    question: 'কম্পিউটারের যেসব অংশ দেখা ও স্পর্শ করা যায়, সেগুলোকে কী বলে?',
    options: [
      { key: 'A', text: 'Software' },
      { key: 'B', text: 'Hardware' },
      { key: 'C', text: 'Data' },
      { key: 'D', text: 'Information' },
    ],
    correctKey: 'B',
    topic: 'হার্ডওয়্যার ও সফটওয়্যার',
    explanation:
      'কম্পিউটারের ভৌত যন্ত্রপাতি বা অংশগুলো—যেগুলো চোখে দেখা ও হাত দিয়ে স্পর্শ করা যায় (যেমন: Keyboard, Monitor, CPU)—সেগুলোকে Hardware বলে।',
  },
  {
    id: 2,
    question: 'নিচের কোনটি Software?',
    options: [
      { key: 'A', text: 'Keyboard' },
      { key: 'B', text: 'Monitor' },
      { key: 'C', text: 'Windows' },
      { key: 'D', text: 'Mouse' },
    ],
    correctKey: 'C',
    topic: 'হার্ডওয়্যার ও সফটওয়্যার',
    explanation:
      'Windows হলো একটি Operating System (System Software)। অপরদিকে Keyboard, Monitor এবং Mouse হলো স্পর্শযোগ্য Hardware।',
  },
  {
    id: 3,
    question: 'কম্পিউটারের মস্তিষ্ক বলা হয় কাকে?',
    options: [
      { key: 'A', text: 'RAM' },
      { key: 'B', text: 'CPU' },
      { key: 'C', text: 'ROM' },
      { key: 'D', text: 'Hard Disk' },
    ],
    correctKey: 'B',
    topic: 'কম্পিউটারের গঠন ও CPU',
    explanation:
      'CPU (Central Processing Unit) কম্পিউটারের সকল গাণিতিক, যৌক্তিক ও নিয়ন্ত্রণমূলক কাজ পরিচালনা করে বলে একে কম্পিউটারের মস্তিষ্ক বলা হয়।',
  },
  {
    id: 4,
    question: 'Computer System-এর প্রধান উপাদানগুলোর মধ্যে কোনটি রয়েছে?',
    options: [
      { key: 'A', text: 'Hardware' },
      { key: 'B', text: 'Software' },
      { key: 'C', text: 'Data ও User' },
      { key: 'D', text: 'উপরের সবগুলো' },
    ],
    correctKey: 'D',
    topic: 'হার্ডওয়্যার ও সফটওয়্যার',
    explanation:
      'একটি পূর্ণাঙ্গ Computer System চারটি প্রধান উপাদানের সমন্বয়ে গঠিত: Hardware, Software, Data এবং User।',
  },
  {
    id: 5,
    question: 'কম্পিউটারের প্রধান কার্যাবলিকে কোন সংক্ষিপ্ত রূপে প্রকাশ করা হয়?',
    options: [
      { key: 'A', text: 'CPU' },
      { key: 'B', text: 'IPOS' },
      { key: 'C', text: 'ALU' },
      { key: 'D', text: 'GUI' },
    ],
    correctKey: 'B',
    topic: 'কম্পিউটারের গঠন ও CPU',
    explanation:
      'IPOS-এর পূর্ণরূপ হলো Input, Processing, Output এবং Storage—যা কম্পিউটারের চারটি প্রধান মৌলিক কার্যপ্রক্রিয়াকে বোঝায়।',
  },
  {
    id: 6,
    question: 'নিচের কোনটি Input Device?',
    options: [
      { key: 'A', text: 'Printer' },
      { key: 'B', text: 'Monitor' },
      { key: 'C', text: 'Keyboard' },
      { key: 'D', text: 'Speaker' },
    ],
    correctKey: 'C',
    topic: 'ইনপুট ও আউটপুট ডিভাইস',
    explanation:
      'Keyboard-এর সাহায্যে কম্পিউটারে ডেটা ও নির্দেশ প্রবেশ করানো হয়, তাই এটি Input Device। Printer, Monitor ও Speaker হলো Output Device।',
  },
  {
    id: 7,
    question: 'CPU-এর Arithmetic ও Logical কাজ সম্পাদন করে কোন অংশ?',
    options: [
      { key: 'A', text: 'CU' },
      { key: 'B', text: 'ALU' },
      { key: 'C', text: 'ROM' },
      { key: 'D', text: 'Register' },
    ],
    correctKey: 'B',
    topic: 'কম্পিউটারের গঠন ও CPU',
    explanation:
      'ALU (Arithmetic Logic Unit) CPU-এর ভেতরে সকল গাণিতিক (যোগ, বিয়োগ, গুণ, ভাগ) ও যৌক্তিক (তুলনা) কাজ সম্পাদন করে।',
  },
  {
    id: 8,
    question: 'কম্পিউটারের কোন মেমোরির ডেটা বিদ্যুৎ বন্ধ হলে সাধারণত মুছে যায়?',
    options: [
      { key: 'A', text: 'ROM' },
      { key: 'B', text: 'DVD' },
      { key: 'C', text: 'RAM' },
      { key: 'D', text: 'SSD' },
    ],
    correctKey: 'C',
    topic: 'মেমোরি ও স্টোরেজ',
    explanation:
      'RAM (Random Access Memory) একটি অস্থায়ী বা Volatile মেমোরি। বিদ্যুৎ সংযোগ বিচ্ছিন্ন হলে RAM-এ থাকা তথ্য মুছে যায়।',
  },
  {
    id: 9,
    question: 'নিচের কোনটি Application Software?',
    options: [
      { key: 'A', text: 'Linux' },
      { key: 'B', text: 'Windows' },
      { key: 'C', text: 'Microsoft Word' },
      { key: 'D', text: 'Device Driver' },
    ],
    correctKey: 'C',
    topic: 'হার্ডওয়্যার ও সফটওয়্যার',
    explanation:
      'Microsoft Word ব্যবহারকারীর নির্দিষ্ট কাজ (ডকুমেন্ট তৈরি ও সম্পাদনা) করার জন্য তৈরি Application Software। Linux, Windows ও Device Driver হলো System Software।',
  },
  {
    id: 10,
    question: 'Compiler কী কাজ করে?',
    options: [
      { key: 'A', text: 'ছবি সম্পাদনা করে' },
      { key: 'B', text: 'সম্পূর্ণ প্রোগ্রাম অনুবাদ করে' },
      { key: 'C', text: 'ভাইরাস দূর করে' },
      { key: 'D', text: 'ইন্টারনেট সংযোগ দেয়' },
    ],
    correctKey: 'B',
    topic: 'হার্ডওয়্যার ও সফটওয়্যার',
    explanation:
      'Compiler একটি অনুবাদক সফটওয়্যার, যা উচ্চস্তরের প্রোগ্রামিং ভাষায় লেখা সম্পূর্ণ প্রোগ্রামকে একসাথে মেশিন ভাষায় অনুবাদ করে।',
  },
  {
    id: 11,
    question: 'Data বলতে কী বোঝায়?',
    options: [
      { key: 'A', text: 'প্রক্রিয়াকৃত তথ্য' },
      { key: 'B', text: 'অপরিশোধিত উপাত্ত' },
      { key: 'C', text: 'সিদ্ধান্ত' },
      { key: 'D', text: 'প্রতিবেদন' },
    ],
    correctKey: 'B',
    topic: 'ডেটা ও ইনফরমেশন',
    explanation:
      'Data হলো প্রক্রিয়াকরণের পূর্বের কাঁচা বা অপরিশোধিত উপাত্ত (Raw facts and figures), যা প্রক্রিয়াজাত না হওয়া পর্যন্ত অর্থবহ তথ্য দেয় না।',
  },
  {
    id: 12,
    question: 'Data প্রক্রিয়াকরণের মাধ্যমে কী তৈরি হয়?',
    options: [
      { key: 'A', text: 'Hardware' },
      { key: 'B', text: 'Software' },
      { key: 'C', text: 'Information' },
      { key: 'D', text: 'Keyboard' },
    ],
    correctKey: 'C',
    topic: 'ডেটা ও ইনফরমেশন',
    explanation:
      'অপরিশোধিত Data-কে CPU দ্বারা প্রক্রিয়াকরণ (Processing) করার পর অর্থবহ ও সিদ্ধান্ত গ্রহণে সহায়ক Information (তথ্য) তৈরি হয়।',
  },
  {
    id: 13,
    question: 'প্রথম প্রজন্মের কম্পিউটারে কোন প্রযুক্তি ব্যবহৃত হতো?',
    options: [
      { key: 'A', text: 'Transistor' },
      { key: 'B', text: 'Vacuum Tube' },
      { key: 'C', text: 'IC' },
      { key: 'D', text: 'Microprocessor' },
    ],
    correctKey: 'B',
    topic: 'কম্পিউটারের প্রজন্ম',
    explanation:
      'প্রথম প্রজন্মের কম্পিউটারে (১৯৪০–১৯৫৬) মূল সার্কিট উপাদান হিসেবে Vacuum Tube (বায়ুশূন্য নল) ব্যবহৃত হতো।',
  },
  {
    id: 14,
    question: 'ENIAC কোন প্রজন্মের কম্পিউটার?',
    options: [
      { key: 'A', text: 'প্রথম' },
      { key: 'B', text: 'দ্বিতীয়' },
      { key: 'C', text: 'তৃতীয়' },
      { key: 'D', text: 'চতুর্থ' },
    ],
    correctKey: 'A',
    topic: 'কম্পিউটারের প্রজন্ম',
    explanation:
      'ENIAC (Electronic Numerical Integrator and Computer) ছিল প্রথম প্রজন্মের একটি বিশাল আকৃতির ইলেকট্রনিক ডিজিটাল কম্পিউটার।',
  },
  {
    id: 15,
    question: 'দ্বিতীয় প্রজন্মের কম্পিউটারের প্রধান প্রযুক্তি কী ছিল?',
    options: [
      { key: 'A', text: 'Vacuum Tube' },
      { key: 'B', text: 'Transistor' },
      { key: 'C', text: 'IC' },
      { key: 'D', text: 'AI' },
    ],
    correctKey: 'B',
    topic: 'কম্পিউটারের প্রজন্ম',
    explanation:
      'দ্বিতীয় প্রজন্মের কম্পিউটারে (১৯৫৬–১৯৬৩) Vacuum Tube-এর পরিবর্তে Transistor ব্যবহার শুরু হয়, ফলে কম্পিউটার আকারে ছোট ও বিদ্যুৎসাশ্রয়ী হয়।',
  },
  {
    id: 16,
    question: 'Integrated Circuit (IC) কোন প্রজন্মের প্রধান প্রযুক্তি?',
    options: [
      { key: 'A', text: 'প্রথম' },
      { key: 'B', text: 'দ্বিতীয়' },
      { key: 'C', text: 'তৃতীয়' },
      { key: 'D', text: 'পঞ্চম' },
    ],
    correctKey: 'C',
    topic: 'কম্পিউটারের প্রজন্ম',
    explanation:
      'তৃতীয় প্রজন্মের কম্পিউটারে (১৯৬৪–১৯৭১) সিলিকন চিপে তৈরি Integrated Circuit (IC) ব্যবহৃত হয়, যা গতি ও নির্ভরযোগ্যতা বহুগুণ বাড়িয়ে দেয়।',
  },
  {
    id: 17,
    question: 'IBM System/360 কোন প্রজন্মের কম্পিউটার?',
    options: [
      { key: 'A', text: 'প্রথম' },
      { key: 'B', text: 'দ্বিতীয়' },
      { key: 'C', text: 'তৃতীয়' },
      { key: 'D', text: 'পঞ্চম' },
    ],
    correctKey: 'C',
    topic: 'কম্পিউটারের প্রজন্ম',
    explanation:
      'IBM System/360 ছিল তৃতীয় প্রজন্মের অন্যতম জনপ্রিয় মেইনফ্রেম কম্পিউটার পরিবার, যাতে Solid Logic Technology ও IC ব্যবহৃত হয়েছিল।',
  },
  {
    id: 18,
    question: 'Microprocessor কোন প্রজন্মের প্রধান প্রযুক্তি?',
    options: [
      { key: 'A', text: 'প্রথম' },
      { key: 'B', text: 'দ্বিতীয়' },
      { key: 'C', text: 'তৃতীয়' },
      { key: 'D', text: 'চতুর্থ' },
    ],
    correctKey: 'D',
    topic: 'কম্পিউটারের প্রজন্ম',
    explanation:
      'চতুর্থ প্রজন্মের কম্পিউটারের (১৯৭১–বর্তমান) মূল প্রযুক্তি হলো VLSI (Very Large Scale Integration) ভিত্তিক Microprocessor।',
  },
  {
    id: 19,
    question: 'Intel 4004 কী হিসেবে পরিচিত?',
    options: [
      { key: 'A', text: 'একটি Operating System' },
      { key: 'B', text: 'একটি Microprocessor' },
      { key: 'C', text: 'একটি Printer' },
      { key: 'D', text: 'একটি Programming Language' },
    ],
    correctKey: 'B',
    topic: 'কম্পিউটারের প্রজন্ম',
    explanation:
      '১৯৭১ সালে ইন্টেল কর্তৃক নির্মিত Intel 4004 ছিল বিশ্বের প্রথম বাণিজ্যিকভাবে বাজারজাত ৪-বিট Microprocessor।',
  },
  {
    id: 20,
    question: 'Artificial Intelligence কোন প্রজন্মের সঙ্গে প্রধানত সম্পর্কিত?',
    options: [
      { key: 'A', text: 'প্রথম' },
      { key: 'B', text: 'দ্বিতীয়' },
      { key: 'C', text: 'চতুর্থ' },
      { key: 'D', text: 'পঞ্চম' },
    ],
    correctKey: 'D',
    topic: 'কম্পিউটারের প্রজন্ম',
    explanation:
      'পঞ্চম প্রজন্মের কম্পিউটার কৃত্রিম বুদ্ধিমত্তা (Artificial Intelligence বা AI), মেশিন লার্নিং ও ULSI প্রযুক্তির ওপর ভিত্তি করে বিকশিত হচ্ছে।',
  },
];

const BANGLA_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBanglaDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => BANGLA_DIGITS[Number(d)] ?? d);
}

export function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
