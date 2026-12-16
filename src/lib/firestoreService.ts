import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { getFirebaseIdToken } from './googleAuth';
import {
  AccessRedemptionRecord,
  EffectivePlanInfo,
  PaymentRequestRecord,
  QuizAttemptRecord,
  QuizQuestion,
  StoredQuiz,
  SubjectTheme,
  UserProfile,
} from '../types/quiz';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatReadableError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const msg = err.message.trim();
  if (msg.startsWith('{')) {
    try {
      const parsed = JSON.parse(msg) as { error?: string };
      if (parsed.error) {
        if (parsed.error.toLowerCase().includes('permission')) {
          return 'অনুমতি যাচাই ব্যর্থ হয়েছে (Permission denied)। অনুগ্রহ করে সঠিক তথ্য দিয়ে আবার চেষ্টা করুন।';
        }
        return parsed.error;
      }
    } catch {
      // Ignore JSON parse fallback
    }
  }
  return msg || fallback;
}

function toDate(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  if (
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate();
  }
  return null;
}

function mapUserProfile(data: Record<string, unknown>, uid: string): UserProfile {
  return {
    uid: String(data.uid || uid),
    email: String(data.email || ''),
    displayName: String(data.displayName || 'User'),
    photoURL: data.photoURL ? String(data.photoURL) : null,
    role: data.role === 'admin' ? 'admin' : 'user',
    subscriptionPlan: data.subscriptionPlan === 'premium' ? 'premium' : 'free',
    subscriptionStatus:
      (data.subscriptionStatus as UserProfile['subscriptionStatus']) || 'free',
    subscriptionStartAt: toDate(data.subscriptionStartAt),
    subscriptionExpiryAt: toDate(data.subscriptionExpiryAt),
    activeTransactionId: data.activeTransactionId
      ? String(data.activeTransactionId)
      : null,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapQuizDoc(data: Record<string, unknown>, id: string): StoredQuiz {
  return {
    id: String(data.id || id),
    ownerId: String(data.ownerId || ''),
    ownerEmail: data.ownerEmail ? String(data.ownerEmail) : undefined,
    title: String(data.title || 'Untitled Quiz'),
    subject: String(data.subject || 'সাধারণ'),
    subjectTheme: (data.subjectTheme as SubjectTheme) || 'general',
    description: data.description ? String(data.description) : undefined,
    sourceType: (data.sourceType as StoredQuiz['sourceType']) || 'text',
    contentHash: String(data.contentHash || ''),
    questionCount: Number(data.questionCount || 0),
    questions: Array.isArray(data.questions)
      ? (data.questions as QuizQuestion[])
      : [],
    totalAttempts: Number(data.totalAttempts || 0),
    lastAttemptBy: data.lastAttemptBy ? String(data.lastAttemptBy) : null,
    lastAttemptRoll: data.lastAttemptRoll ? String(data.lastAttemptRoll) : null,
    lastScore:
      typeof data.lastScore === 'number' ? data.lastScore : null,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapAttemptDoc(
  data: Record<string, unknown>,
  id: string
): QuizAttemptRecord {
  return {
    id: String(data.id || id),
    userId: String(data.userId || ''),
    quizId: String(data.quizId || ''),
    quizTitle: String(data.quizTitle || ''),
    quizSubject: String(data.quizSubject || ''),
    studentName: String(data.studentName || ''),
    rollNumber: String(data.rollNumber || ''),
    mode: data.mode === 'practice' ? 'practice' : 'timed',
    negativeMarking: Boolean(data.negativeMarking),
    answers: (data.answers as QuizAttemptRecord['answers']) || {},
    totalQuestions: Number(data.totalQuestions || 0),
    correctCount: Number(data.correctCount || 0),
    wrongCount: Number(data.wrongCount || 0),
    unansweredCount: Number(data.unansweredCount || 0),
    score: Number(data.score || 0),
    maxScore: Number(data.maxScore || 0),
    percentage: Number(data.percentage || 0),
    durationSeconds: Number(data.durationSeconds || 0),
    completedAt: toDate(data.completedAt),
  };
}

function mapPaymentDoc(
  data: Record<string, unknown>,
  id: string
): PaymentRequestRecord {
  return {
    id: String(data.id || id),
    userId: String(data.userId || ''),
    userEmail: String(data.userEmail || ''),
    userName: String(data.userName || ''),
    paymentMethod: 'bKash',
    paymentNumber: String(data.paymentNumber || '0185401866'),
    amountBdt: Number(data.amountBdt || 50),
    validityDays: Number(data.validityDays || 7),
    transactionId: String(data.transactionId || ''),
    senderNumber: data.senderNumber ? String(data.senderNumber) : null,
    status: (data.status as PaymentRequestRecord['status']) || 'pending',
    adminNote: data.adminNote ? String(data.adminNote) : null,
    reviewedBy: data.reviewedBy ? String(data.reviewedBy) : null,
    reviewedAt: toDate(data.reviewedAt),
    createdAt: toDate(data.createdAt),
  };
}

export function computeEffectivePlan(profile: UserProfile | null): EffectivePlanInfo {
  if (!profile) {
    return {
      isPremium: false,
      isExpiringSoon: false,
      isExpired: false,
      maxQuestions: 20,
      daysRemaining: 0,
      hoursRemaining: 0,
    };
  }

  if (
    profile.role === 'admin' ||
    profile.email === 'mushfiqurrahmanadnan817@gmail.com'
  ) {
    return {
      isPremium: true,
      isExpiringSoon: false,
      isExpired: false,
      maxQuestions: 100,
      daysRemaining: 365,
      hoursRemaining: 365 * 24,
    };
  }

  const nowMs = Date.now();
  const expiryMs = profile.subscriptionExpiryAt?.getTime() ?? 0;

  if (
    profile.subscriptionPlan === 'premium' &&
    profile.subscriptionStatus === 'active' &&
    expiryMs > nowMs
  ) {
    const diffMs = expiryMs - nowMs;
    const hoursRemaining = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60)));
    const daysRemaining = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    return {
      isPremium: true,
      isExpiringSoon: diffMs <= 48 * 60 * 60 * 1000,
      isExpired: false,
      maxQuestions: 100,
      daysRemaining,
      hoursRemaining,
    };
  }

  const wasExpired =
    profile.subscriptionStatus === 'expired' ||
    (profile.subscriptionPlan === 'premium' && expiryMs > 0 && expiryMs <= nowMs);

  return {
    isPremium: false,
    isExpiringSoon: false,
    isExpired: wasExpired,
    maxQuestions: 20,
    daysRemaining: 0,
    hoursRemaining: 0,
  };
}

export async function ensureUserAccount(user: User): Promise<{
  profile: UserProfile;
  justExpired: boolean;
}> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const rawEmail =
    user.email?.trim() ||
    user.providerData?.find((p) => p?.email)?.email?.trim() ||
    `${user.uid}@user.local`;
  const safeEmail = (rawEmail.length >= 3 ? rawEmail : `${user.uid}@user.local`).slice(0, 200);
  const safeDisplayName = (
    user.displayName?.trim() ||
    safeEmail.split('@')[0]?.trim() ||
    'User'
  ).slice(0, 120);

  const isBootstrappedAdmin =
    safeEmail === 'mushfiqurrahmanadnan817@gmail.com' && user.emailVerified;

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload = {
        uid: user.uid,
        email: safeEmail,
        displayName: safeDisplayName,
        photoURL: user.photoURL ? user.photoURL.slice(0, 500) : null,
        role: isBootstrappedAdmin ? 'admin' : 'user',
        subscriptionPlan: 'free',
        subscriptionStatus: 'free',
        subscriptionStartAt: null,
        subscriptionExpiryAt: null,
        activeTransactionId: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, payload);
      const createdSnap = await getDoc(ref);
      return {
        profile: mapUserProfile(createdSnap.data() || payload, user.uid),
        justExpired: false,
      };
    }

    const profile = mapUserProfile(snap.data(), user.uid);

    // Ensure bootstrapped admin email always carries admin role even on pre-existing docs
    if (isBootstrappedAdmin && profile.role !== 'admin') {
      try {
        await updateDoc(ref, {
          role: 'admin',
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking fallback
      }
      profile.role = 'admin';
    }

    // Automatic expiry transition back to Free Plan once 7-day validity elapses
    if (
      profile.subscriptionPlan === 'premium' &&
      profile.subscriptionExpiryAt &&
      profile.subscriptionExpiryAt.getTime() <= Date.now()
    ) {
      try {
        await updateDoc(ref, {
          subscriptionPlan: 'free',
          subscriptionStatus: 'expired',
          updatedAt: serverTimestamp(),
        });
        const updatedSnap = await getDoc(ref);
        return {
          profile: mapUserProfile(updatedSnap.data() || {}, user.uid),
          justExpired: true,
        };
      } catch {
        return {
          profile: {
            ...profile,
            subscriptionPlan: 'free',
            subscriptionStatus: 'expired',
          },
          justExpired: true,
        };
      }
    }

    // Keep displayName / photoURL fresh if changed (non-blocking)
    const latestName = (user.displayName?.trim() || profile.displayName || 'User').slice(0, 120);
    const latestPhoto = user.photoURL ? user.photoURL.slice(0, 500) : null;
    if (latestName !== profile.displayName || latestPhoto !== profile.photoURL) {
      try {
        await updateDoc(ref, {
          displayName: latestName,
          photoURL: latestPhoto,
          updatedAt: serverTimestamp(),
        });
        profile.displayName = latestName;
        profile.photoURL = latestPhoto;
      } catch {
        // Non-blocking if profile metadata update fails
      }
    }

    return { profile, justExpired: false };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function findQuizByContentHash(
  uid: string,
  contentHash: string
): Promise<StoredQuiz | null> {
  const path = 'quizzes';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      where('contentHash', '==', contentHash),
      limit(1)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    return mapQuizDoc(d.data(), d.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveGeneratedQuiz(
  uid: string,
  email: string,
  data: {
    title: string;
    subject: string;
    subjectTheme: SubjectTheme;
    description: string;
    sourceType: 'text' | 'pdf';
    contentHash: string;
    questions: QuizQuestion[];
  }
): Promise<StoredQuiz> {
  const quizId = `quiz_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `quizzes/${quizId}`;
  try {
    const payload = {
      id: quizId,
      ownerId: uid,
      ownerEmail: email.slice(0, 200),
      title: data.title.slice(0, 200),
      subject: data.subject.slice(0, 100),
      subjectTheme: data.subjectTheme,
      description: data.description.slice(0, 500),
      sourceType: data.sourceType,
      contentHash: data.contentHash.slice(0, 128),
      questionCount: data.questions.length,
      questions: data.questions,
      totalAttempts: 0,
      lastAttemptBy: null,
      lastAttemptRoll: null,
      lastScore: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'quizzes', quizId), payload);
    const snap = await getDoc(doc(db, 'quizzes', quizId));
    return mapQuizDoc(snap.data() || payload, quizId);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateQuizQuestions(
  quizId: string,
  updates: {
    title: string;
    subject: string;
    subjectTheme: SubjectTheme;
    description: string;
    questions: QuizQuestion[];
  }
): Promise<void> {
  const path = `quizzes/${quizId}`;
  try {
    await updateDoc(doc(db, 'quizzes', quizId), {
      title: updates.title.slice(0, 200),
      subject: updates.subject.slice(0, 100),
      subjectTheme: updates.subjectTheme,
      description: updates.description.slice(0, 500),
      questions: updates.questions,
      questionCount: updates.questions.length,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteUserQuiz(quizId: string): Promise<void> {
  const path = `quizzes/${quizId}`;
  try {
    await deleteDoc(doc(db, 'quizzes', quizId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function getUserQuizzes(uid: string): Promise<StoredQuiz[]> {
  const path = 'quizzes';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapQuizDoc(d.data(), d.id))
      .sort(
        (a, b) =>
          (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0)
      );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveExamAttempt(
  uid: string,
  data: Omit<QuizAttemptRecord, 'id' | 'userId' | 'completedAt'>
): Promise<QuizAttemptRecord> {
  const attemptId = `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `quizAttempts/${attemptId}`;
  try {
    const payload = {
      id: attemptId,
      userId: uid,
      quizId: data.quizId,
      quizTitle: data.quizTitle.slice(0, 200),
      quizSubject: data.quizSubject.slice(0, 100),
      studentName: data.studentName.slice(0, 120),
      rollNumber: data.rollNumber.slice(0, 60),
      mode: data.mode,
      negativeMarking: data.negativeMarking,
      answers: data.answers,
      totalQuestions: data.totalQuestions,
      correctCount: data.correctCount,
      wrongCount: data.wrongCount,
      unansweredCount: data.unansweredCount,
      score: data.score,
      maxScore: data.maxScore,
      percentage: data.percentage,
      durationSeconds: data.durationSeconds,
      completedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'quizAttempts', attemptId), payload);

    try {
      await updateDoc(doc(db, 'quizzes', data.quizId), {
        totalAttempts: increment(1),
        lastAttemptBy: data.studentName.slice(0, 120),
        lastAttemptRoll: data.rollNumber.slice(0, 60),
        lastScore: data.score,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Ignore if quiz doc was deleted meanwhile
    }

    return {
      ...data,
      id: attemptId,
      userId: uid,
      completedAt: new Date(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function getUserAttempts(uid: string): Promise<QuizAttemptRecord[]> {
  const path = 'quizAttempts';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapAttemptDoc(d.data(), d.id))
      .sort(
        (a, b) =>
          (b.completedAt?.getTime() || 0) - (a.completedAt?.getTime() || 0)
      );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deleteUserAttempt(attemptId: string): Promise<void> {
  const path = `quizAttempts/${attemptId}`;
  try {
    await deleteDoc(doc(db, 'quizAttempts', attemptId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function submitBkashPaymentRequest(
  uid: string,
  userEmail: string,
  userName: string,
  transactionId: string,
  senderNumber?: string
): Promise<PaymentRequestRecord> {
  const cleanTx = transactionId.trim();
  if (!/^[a-zA-Z0-9_-]{4,64}$/.test(cleanTx)) {
    throw new Error(
      'সঠিক bKash Transaction ID দিন (কমপক্ষে ৪ অক্ষর, শুধু ইংরেজি অক্ষর ও সংখ্যা)।'
    );
  }
  const requestId = `pay_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `paymentRequests/${requestId}`;
  try {
    const payload = {
      id: requestId,
      userId: uid,
      userEmail: userEmail.slice(0, 200),
      userName: userName.slice(0, 120),
      paymentMethod: 'bKash' as const,
      paymentNumber: '0185401866',
      amountBdt: 50,
      validityDays: 7,
      transactionId: cleanTx,
      senderNumber: senderNumber?.trim().slice(0, 25) || null,
      status: 'pending' as const,
      adminNote: null,
      reviewedBy: null,
      reviewedAt: null,
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'paymentRequests', requestId), payload);
    return {
      ...payload,
      createdAt: new Date(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function getUserPaymentRequests(
  uid: string
): Promise<PaymentRequestRecord[]> {
  const path = 'paymentRequests';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapPaymentDoc(d.data(), d.id))
      .sort(
        (a, b) =>
          (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0)
      );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function redeemAccessCodeInFirestore(
  uid: string,
  accessCode: string
): Promise<void> {
  const path = `accessRedemptions/${uid}`;
  const trimmedCode = accessCode.trim();
  try {
    const batch = writeBatch(db);
    const expiryDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    batch.set(doc(db, 'accessRedemptions', uid), {
      userId: uid,
      accessCode: trimmedCode,
      redeemedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'users', uid), {
      subscriptionPlan: 'premium',
      subscriptionStatus: 'active',
      subscriptionStartAt: serverTimestamp(),
      subscriptionExpiryAt: Timestamp.fromDate(expiryDate),
      activeTransactionId: 'ACCESS_CODE',
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function redeemPremiumAccessCode(
  uid: string,
  accessCode: string
): Promise<void> {
  const trimmed = accessCode.trim();
  if (!trimmed) {
    throw new Error('অনুগ্রহ করে অ্যাক্সেস কোডটি লিখুন।');
  }

  const idToken = await getFirebaseIdToken();
  if (!idToken) {
    throw new Error('আপনার সেশন যাচাই করা যায়নি। পুনরায় লগইন করুন।');
  }

  const res = await fetch('/api/redeem-access-code', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ code: trimmed }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.verified) {
    throw new Error(
      data.error || 'অ্যাক্সেস কোডটি সঠিক নয়। অনুগ্রহ করে আবার চেষ্টা করুন।'
    );
  }

  await redeemAccessCodeInFirestore(uid, trimmed);
}

// --- Admin Operations ---

export async function adminFetchAllAccessRedemptions(): Promise<
  AccessRedemptionRecord[]
> {
  const path = 'accessRedemptions';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          userId: String(data.userId || d.id),
          accessCode: String(data.accessCode || ''),
          redeemedAt: toDate(data.redeemedAt),
        };
      })
      .sort(
        (a, b) =>
          (b.redeemedAt?.getTime() || 0) - (a.redeemedAt?.getTime() || 0)
      );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminFetchAllUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs
      .map((d) => mapUserProfile(d.data(), d.id))
      .sort(
        (a, b) =>
          (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0)
      );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminFetchAllQuizzes(): Promise<StoredQuiz[]> {
  const path = 'quizzes';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs
      .map((d) => mapQuizDoc(d.data(), d.id))
      .sort(
        (a, b) =>
          (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0)
      );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminFetchAllPaymentRequests(): Promise<
  PaymentRequestRecord[]
> {
  const path = 'paymentRequests';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs
      .map((d) => mapPaymentDoc(d.data(), d.id))
      .sort(
        (a, b) =>
          (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0)
      );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminApprovePaymentRequest(
  request: PaymentRequestRecord,
  adminEmail: string,
  adminNote?: string
): Promise<void> {
  const path = `paymentRequests/${request.id}`;
  try {
    const batch = writeBatch(db);
    const expiryDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    batch.update(doc(db, 'paymentRequests', request.id), {
      status: 'approved',
      adminNote: adminNote?.trim().slice(0, 300) || 'bKash Transaction verified.',
      reviewedBy: adminEmail.slice(0, 200),
      reviewedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'users', request.userId), {
      subscriptionPlan: 'premium',
      subscriptionStatus: 'active',
      subscriptionStartAt: serverTimestamp(),
      subscriptionExpiryAt: Timestamp.fromDate(expiryDate),
      activeTransactionId: request.transactionId,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function adminRejectPaymentRequest(
  requestId: string,
  adminEmail: string,
  adminNote: string
): Promise<void> {
  const path = `paymentRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'paymentRequests', requestId), {
      status: 'rejected',
      adminNote: adminNote.trim().slice(0, 300) || 'Transaction ID could not be verified.',
      reviewedBy: adminEmail.slice(0, 200),
      reviewedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminActivateSevenDaysPremium(
  userId: string,
  txId = 'ADMIN_GRANTED'
): Promise<void> {
  const path = `users/${userId}`;
  try {
    const expiryDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await updateDoc(doc(db, 'users', userId), {
      subscriptionPlan: 'premium',
      subscriptionStatus: 'active',
      subscriptionStartAt: serverTimestamp(),
      subscriptionExpiryAt: Timestamp.fromDate(expiryDate),
      activeTransactionId: txId.slice(0, 64),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminExpireSubscription(userId: string): Promise<void> {
  const path = `users/${userId}`;
  try {
    await updateDoc(doc(db, 'users', userId), {
      subscriptionPlan: 'free',
      subscriptionStatus: 'expired',
      subscriptionExpiryAt: Timestamp.fromDate(new Date()),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}
