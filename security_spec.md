# Firestore Security Specification

## 1. Data Invariants
1. **Owner-Only PII & Account Integrity**: A user document `/users/{userId}` can only be read by `userId == request.auth.uid` or an `admin`. On creation, non-admin users MUST set `role == 'user'`, `subscriptionPlan == 'free'`, and `subscriptionStatus == 'free'`. Users can NEVER modify `role`, `subscriptionPlan`, `subscriptionStatus`, `subscriptionStartAt`, `subscriptionExpiryAt`, or `activeTransactionId`.
2. **Subscription Plan Question Caps**: A user creating a `/quizzes/{quizId}` document with `questionCount > 20` or `questions.size() > 20` is rejected unless their `/users/{uid}` document has `subscriptionPlan == 'premium'`, `subscriptionStatus == 'active'`, AND `subscriptionExpiryAt > request.time` (up to `100` questions max).
3. **Payment & Access Code Verification Security**: Users can submit a `/paymentRequests/{requestId}` ONLY with `status == 'pending'`, `paymentMethod == 'bKash'`, `paymentNumber == '0185401866'`, `amountBdt == 50`, and `validityDays == 7`. Users CANNOT update or delete payment requests or approve their own payments. Users can unlock Premium without bKash ONLY via an atomic batch writing `/accessRedemptions/{uid}` verified by SHA-256 digest in `firestore.rules`. Only verified admins can approve/reject payment requests and activate/expire user subscriptions manually.
4. **Exam Attempt Accountability**: Every `/quizAttempts/{attemptId}` MUST include non-empty `studentName`, `rollNumber`, `userId == request.auth.uid`, an existing `/quizzes/{quizId}`, and server timestamp `completedAt == request.time`.
5. **No Blanket List Scraping & Strict Pre-Login Isolation**: All `allow list` rules explicitly check `resource.data.ownerId == request.auth.uid` / `resource.data.userId == request.auth.uid` OR `isAdmin()`. No unauthenticated reads or writes are allowed anywhere.

## 2. Dirty Dozen Attack Payloads (Must All Be Denied)
1. **Self-Upgrade on User Create**: User creates `/users/u1` with `subscriptionPlan: "premium"`, `subscriptionStatus: "active"`.
2. **Self-Role Escalation**: User updates `/users/u1` with `role: "admin"`.
3. **Self-Subscription Extension**: User updates `/users/u1` changing `subscriptionExpiryAt` or `subscriptionPlan`.
4. **Shadow Field Injection on User**: User creates `/users/u1` with extra key `isAdmin: true`.
5. **Free User 100-Question Bypass**: Free user creates `/quizzes/q1` with `questionCount: 50` and `questions.size() == 50`.
6. **Expired Premium 100-Question Bypass**: User whose `subscriptionExpiryAt < request.time` creates `/quizzes/q1` with `questionCount: 30`.
7. **Quiz Ownership Spoofing**: User `u1` creates `/quizzes/q1` with `ownerId: "u2"`.
8. **Auto-Approved bKash Payment**: User submits `/paymentRequests/p1` with `status: "approved"`.
9. **Discounted bKash Amount**: User submits `/paymentRequests/p1` with `amountBdt: 1` instead of `50`.
10. **User Self-Approval of Payment**: User updates `/paymentRequests/p1` from `pending` to `approved`.
11. **Missing Student Name/Roll on Attempt**: User creates `/quizAttempts/a1` with empty `studentName: ""` or missing `rollNumber`.
12. **Unverified Email Spoof**: Caller with `email_verified: false` attempts to read/write `/users/{uid}` or `/paymentRequests/{id}`.
