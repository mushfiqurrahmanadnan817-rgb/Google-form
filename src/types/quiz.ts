export type OptionKey = 'A' | 'B' | 'C' | 'D';

export type SubjectTheme =
  | 'computer'
  | 'english'
  | 'islamic_history'
  | 'general_knowledge'
  | 'mathematics'
  | 'science'
  | 'bangla'
  | 'general';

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

export interface StoredQuiz {
  id: string;
  ownerId: string;
  ownerEmail?: string;
  title: string;
  subject: string;
  subjectTheme: SubjectTheme;
  description?: string;
  sourceType: 'text' | 'pdf';
  contentHash: string;
  questionCount: number;
  questions: QuizQuestion[];
  totalAttempts: number;
  lastAttemptBy?: string | null;
  lastAttemptRoll?: string | null;
  lastScore?: number | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string | null;
  role: 'user' | 'admin';
  subscriptionPlan: 'free' | 'premium';
  subscriptionStatus: 'free' | 'pending_verification' | 'active' | 'expired';
  subscriptionStartAt?: Date | null;
  subscriptionExpiryAt?: Date | null;
  activeTransactionId?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface EffectivePlanInfo {
  isPremium: boolean;
  isExpiringSoon: boolean;
  isExpired: boolean;
  maxQuestions: 20 | 100;
  daysRemaining: number;
  hoursRemaining: number;
}

export interface QuizAttemptRecord {
  id: string;
  userId: string;
  quizId: string;
  quizTitle: string;
  quizSubject: string;
  studentName: string;
  rollNumber: string;
  mode: 'timed' | 'practice';
  negativeMarking: boolean;
  answers: Record<string, OptionKey>;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  score: number;
  maxScore: number;
  percentage: number;
  durationSeconds: number;
  completedAt: Date | null;
}

export interface PaymentRequestRecord {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  paymentMethod: 'bKash';
  paymentNumber: string;
  amountBdt: number;
  validityDays: number;
  transactionId: string;
  senderNumber?: string | null;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: Date | null;
  createdAt?: Date | null;
}

export interface AccessRedemptionRecord {
  userId: string;
  accessCode: string;
  redeemedAt: Date | null;
}

