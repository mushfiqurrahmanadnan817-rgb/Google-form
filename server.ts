import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(
  fs.readFileSync(firebaseConfigPath, 'utf-8')
) as {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId?: string;
};

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface GeneratedOption {
  key: 'A' | 'B' | 'C' | 'D';
  text: string;
}

interface GeneratedQuestion {
  id: number;
  question: string;
  options: GeneratedOption[];
  correctKey: 'A' | 'B' | 'C' | 'D';
  topic: string;
  explanation: string;
}

const VALID_THEMES = [
  'computer',
  'english',
  'islamic_history',
  'general_knowledge',
  'mathematics',
  'science',
  'bangla',
  'general',
] as const;

type SubjectTheme = (typeof VALID_THEMES)[number];

async function verifyFirebaseUserAndPlan(authHeader: string | undefined): Promise<{
  uid: string;
  email: string;
  isPremiumActive: boolean;
  isAdmin: boolean;
}> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw Object.assign(new Error('Unauthorized: Missing authentication token.'), {
      statusCode: 401,
    });
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    throw Object.assign(new Error('Unauthorized: Empty authentication token.'), {
      statusCode: 401,
    });
  }

  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
      firebaseConfig.apiKey
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );

  if (!lookupRes.ok) {
    throw Object.assign(new Error('Unauthorized: Invalid or expired session token.'), {
      statusCode: 401,
    });
  }

  const lookupData = (await lookupRes.json()) as {
    users?: Array<{
      localId?: string;
      email?: string;
      emailVerified?: boolean;
    }>;
  };
  const userInfo = lookupData.users?.[0];
  if (!userInfo?.localId || !userInfo?.email || !userInfo.emailVerified) {
    throw Object.assign(new Error('Unauthorized: Verified Google account required.'), {
      statusCode: 401,
    });
  }

  const uid = userInfo.localId;
  const email = userInfo.email;
  const isBootstrappedAdmin = email === 'mushfiqurrahmanadnan817@gmail.com';
  let isPremiumActive = false;
  let isAdmin = isBootstrappedAdmin;

  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  try {
    const userDocRes = await fetch(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        firebaseConfig.projectId
      )}/databases/${encodeURIComponent(dbId)}/documents/users/${encodeURIComponent(uid)}`,
      {
        headers: { Authorization: `Bearer ${idToken}` },
      }
    );
    if (userDocRes.ok) {
      const docJson = (await userDocRes.json()) as {
        fields?: {
          role?: { stringValue?: string };
          subscriptionPlan?: { stringValue?: string };
          subscriptionStatus?: { stringValue?: string };
          subscriptionExpiryAt?: { timestampValue?: string };
        };
      };
      const fields = docJson.fields;
      if (fields?.role?.stringValue === 'admin') {
        isAdmin = true;
      }
      const plan = fields?.subscriptionPlan?.stringValue;
      const status = fields?.subscriptionStatus?.stringValue;
      const expiryStr = fields?.subscriptionExpiryAt?.timestampValue;
      if (plan === 'premium' && status === 'active' && expiryStr) {
        const expiryMs = Date.parse(expiryStr);
        if (!Number.isNaN(expiryMs) && expiryMs > Date.now()) {
          isPremiumActive = true;
        }
      }
    }
  } catch {
    // Default safely to free plan if Firestore lookup fails transiently
  }

  return { uid, email, isPremiumActive, isAdmin };
}

function normalizeTheme(raw: unknown, subject: string): SubjectTheme {
  if (typeof raw === 'string' && (VALID_THEMES as readonly string[]).includes(raw)) {
    return raw as SubjectTheme;
  }
  const lower = subject.toLowerCase();
  if (lower.includes('comput') || lower.includes('ict') || lower.includes('কম্পিউটার')) {
    return 'computer';
  }
  if (lower.includes('english') || lower.includes('ইংরেজি')) {
    return 'english';
  }
  if (lower.includes('islam') || lower.includes('ইসলাম')) {
    return 'islamic_history';
  }
  if (lower.includes('math') || lower.includes('গণিত')) {
    return 'mathematics';
  }
  if (lower.includes('sci') || lower.includes('বিজ্ঞান') || lower.includes('phys') || lower.includes('chem') || lower.includes('bio')) {
    return 'science';
  }
  if (lower.includes('bangla') || lower.includes('বাংলা')) {
    return 'bangla';
  }
  if (lower.includes('general') || lower.includes('gk') || lower.includes('সাধারণ জ্ঞান')) {
    return 'general_knowledge';
  }
  return 'general';
}

function sanitizeQuestions(rawList: unknown, limitCount: number): GeneratedQuestion[] {
  if (!Array.isArray(rawList)) return [];
  const seenStems = new Set<string>();
  const cleaned: GeneratedQuestion[] = [];
  const optionKeys: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];

  for (const item of rawList) {
    if (cleaned.length >= limitCount) break;
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const stem = String(obj.question ?? '').trim();
    if (!stem) continue;

    const normStem = stem.toLowerCase().replace(/\s+/g, ' ');
    if (seenStems.has(normStem)) continue;

    const rawOptions = Array.isArray(obj.options) ? obj.options : [];
    const options: GeneratedOption[] = [];

    for (let i = 0; i < 4; i++) {
      const key = optionKeys[i];
      const optItem = rawOptions[i];
      let text = '';
      if (typeof optItem === 'string') {
        text = optItem.trim();
      } else if (optItem && typeof optItem === 'object') {
        text = String((optItem as Record<string, unknown>).text ?? '').trim();
      }
      if (text) {
        options.push({ key, text });
      }
    }

    if (options.length !== 4) continue;

    const rawKey = String(obj.correctKey ?? 'A').trim().toUpperCase();
    const correctKey: 'A' | 'B' | 'C' | 'D' = optionKeys.includes(
      rawKey as 'A' | 'B' | 'C' | 'D'
    )
      ? (rawKey as 'A' | 'B' | 'C' | 'D')
      : 'A';

    seenStems.add(normStem);
    cleaned.push({
      id: cleaned.length + 1,
      question: stem,
      options,
      correctKey,
      topic: String(obj.topic ?? 'সাধারণ').trim().slice(0, 80) || 'সাধারণ',
      explanation:
        String(obj.explanation ?? 'প্রদত্ত পাঠ্য/প্রশ্ন অনুযায়ী এটিই সঠিক উত্তর।')
          .trim()
          .slice(0, 450) || 'প্রদত্ত পাঠ্য অনুযায়ী এটিই সঠিক উত্তর।',
    });
  }

  return cleaned;
}

const PRIMARY_GEMINI_MODEL = 'gemini-4-hydrogen';
const FALLBACK_GEMINI_MODEL = 'gemini-3.5-flash-lite';
let primaryCooldownUntil = 0;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrorDetails(err: unknown): {
  name: string;
  message: string;
  status?: number;
} {
  if (!err || typeof err !== 'object') {
    return { name: '', message: String(err ?? '') };
  }
  const obj = err as Record<string, unknown>;
  const cause =
    obj.cause && typeof obj.cause === 'object'
      ? (obj.cause as Record<string, unknown>)
      : undefined;

  let status: number | undefined;
  for (const candidate of [obj, cause]) {
    if (!candidate) continue;
    for (const key of ['statusCode', 'status', 'code']) {
      const val = candidate[key];
      if (typeof val === 'number' && val >= 100 && val < 600) {
        status = val;
        break;
      }
    }
    if (status) break;
  }

  const name = String(obj.name ?? cause?.name ?? '');
  const message = [
    err instanceof Error ? err.message : String(err ?? ''),
    cause && cause.message ? String(cause.message) : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (!status) {
    const match = message.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
    if (match) {
      status = Number(match[1]);
    }
  }

  return { name, message, status };
}

function extractGeminiStatusCode(err: unknown): number | undefined {
  return getErrorDetails(err).status;
}

function isTimeoutError(err: unknown): boolean {
  const { name, message, status } = getErrorDetails(err);
  const lower = message.toLowerCase();
  return (
    status === 504 ||
    name === 'APIConnectionTimeoutError' ||
    name === 'AbortError' ||
    name === 'TimeoutError' ||
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    lower.includes('aborted')
  );
}

function isTransientGeminiError(err: unknown): boolean {
  if (err instanceof SyntaxError) {
    return true;
  }
  if (isTimeoutError(err)) {
    return true;
  }
  const { message, status } = getErrorDetails(err);
  if (status && [429, 500, 502, 503, 504].includes(status)) {
    return true;
  }
  const msg = message.toLowerCase();
  return (
    msg.includes('high demand') ||
    msg.includes('unavailable') ||
    msg.includes('service_unavailable') ||
    msg.includes('resource_exhausted') ||
    msg.includes('overloaded') ||
    msg.includes('temporarily') ||
    msg.includes('try again later') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('econnrefused') ||
    msg.includes('fetch failed') ||
    msg.includes('empty ai output')
  );
}

function normalizeGeminiHttpError(
  err: unknown,
  defaultMessage: string
): { statusCode: number; message: string; retryable: boolean } {
  const { message: rawMsg, status } = getErrorDetails(err);
  const lower = rawMsg.toLowerCase();

  if (status === 401) {
    return {
      statusCode: 401,
      message: rawMsg || 'অ্যাক্সেস অনুমোদিত নয়। অনুগ্রহ করে আবার লগইন করুন।',
      retryable: false,
    };
  }

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    (status === 403 && lower.includes('permission_denied')) ||
    lower.includes('missing gemini_api_key')
  ) {
    return {
      statusCode: status === 403 ? 403 : 400,
      message:
        'Gemini API কী সঠিক নয় বা অনুমোদিত নয়। অনুগ্রহ করে Settings > Secrets প্যানেলে GEMINI_API_KEY যাচাই করুন।',
      retryable: false,
    };
  }

  if (isTimeoutError(err)) {
    return {
      statusCode: 504,
      message:
        'AI সার্ভার থেকে উত্তর আসতে নির্ধারিত সময়ের বেশি লাগছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
      retryable: true,
    };
  }

  if (
    status === 503 ||
    lower.includes('high demand') ||
    lower.includes('unavailable') ||
    lower.includes('service_unavailable') ||
    lower.includes('overloaded')
  ) {
    return {
      statusCode: 503,
      message:
        'AI সার্ভারে সাময়িকভাবে অতিরিক্ত চাপ রয়েছে (503)। কয়েক সেকেন্ড পর অনুগ্রহ করে আবার চেষ্টা করুন।',
      retryable: true,
    };
  }

  if (status === 429 || lower.includes('resource_exhausted') || lower.includes('rate limit')) {
    return {
      statusCode: 429,
      message:
        'AI ব্যবহারের সাময়িক বা দৈনিক সীমা অতিক্রম করেছে (429)। কিছুক্ষণ পর আবার চেষ্টা করুন অথবা Settings > Secrets প্যানেলে বিলিং-সক্রিয় API কী ব্যবহার করুন।',
      retryable: true,
    };
  }

  if (status && [500, 502, 504].includes(status)) {
    return {
      statusCode: status,
      message:
        'AI সার্ভার থেকে সাময়িকভাবে উত্তর পেতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
      retryable: true,
    };
  }

  if (status && status >= 400 && status < 500) {
    return {
      statusCode: status,
      message: rawMsg || defaultMessage,
      retryable: false,
    };
  }

  return {
    statusCode: 500,
    message: rawMsg || defaultMessage,
    retryable: isTransientGeminiError(err),
  };
}

async function createJsonInteractionWithRetry<T>(params: {
  input: string | Array<{ type: 'document'; mime_type: string; data: string } | { type: 'text'; text: string }>;
  system_instruction: string;
  response_format: {
    type: 'text';
    mime_type: 'application/json';
    schema: Record<string, unknown>;
  };
}): Promise<{ parsed: T; modelUsed: string }> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('Missing GEMINI_API_KEY environment variable.');
  }

  const deadlineAt = Date.now() + 45_000;
  const now = Date.now();
  const skipPrimary = now < primaryCooldownUntil;

  const attempts: Array<{ model: string; waitBeforeMs: number; timeoutMs: number }> = skipPrimary
    ? [
        { model: FALLBACK_GEMINI_MODEL, waitBeforeMs: 0, timeoutMs: 28_000 },
        { model: FALLBACK_GEMINI_MODEL, waitBeforeMs: 900, timeoutMs: 16_000 },
        { model: FALLBACK_GEMINI_MODEL, waitBeforeMs: 1_500, timeoutMs: 12_000 },
      ]
    : [
        { model: PRIMARY_GEMINI_MODEL, waitBeforeMs: 0, timeoutMs: 10_000 },
        { model: FALLBACK_GEMINI_MODEL, waitBeforeMs: 300, timeoutMs: 24_000 },
        { model: FALLBACK_GEMINI_MODEL, waitBeforeMs: 1_000, timeoutMs: 14_000 },
      ];

  let lastError: unknown;

  for (let i = 0; i < attempts.length; i++) {
    const { model, waitBeforeMs, timeoutMs } = attempts[i];
    if (waitBeforeMs > 0) {
      const jitter = Math.floor(Math.random() * 200);
      await sleep(waitBeforeMs + jitter);
    }

    const remainingBudgetMs = deadlineAt - Date.now();
    if (remainingBudgetMs < 3_500) {
      break;
    }
    const effectiveTimeoutMs = Math.min(timeoutMs, remainingBudgetMs);

    try {
      const interaction = await ai.interactions.create(
        {
          model,
          input: params.input,
          system_instruction: params.system_instruction,
          ...(model === PRIMARY_GEMINI_MODEL
            ? { generation_config: { thinking_level: 'low' as const } }
            : {}),
          store: false,
          response_format: params.response_format,
        },
        {
          timeout_ms: effectiveTimeoutMs,
          retries: { strategy: 'none' },
        }
      );

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw Object.assign(new Error('Empty AI output received'), { statusCode: 502 });
      }

      const parsed = JSON.parse(rawText) as T;
      return { parsed, modelUsed: model };
    } catch (err) {
      lastError = err;
      const transient = isTransientGeminiError(err);
      if (model === PRIMARY_GEMINI_MODEL && transient) {
        const errStatus = extractGeminiStatusCode(err);
        // On 429 daily/rate exhaustion cool down primary for 30 min; on 503/timeout cool down for 2 min
        const cooldownMs = errStatus === 429 ? 30 * 60_000 : 2 * 60_000;
        primaryCooldownUntil = Date.now() + cooldownMs;
      }
      const isLastAttempt = i === attempts.length - 1;
      if (!transient || isLastAttempt) {
        throw err;
      }
    }
  }

  throw lastError ?? Object.assign(new Error('Request timed out'), { statusCode: 504 });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.post('/api/generate-quiz', async (req, res) => {
    try {
      const authUser = await verifyFirebaseUserAndPlan(req.headers.authorization);
      const {
        sourceText = '',
        pdfBase64 = '',
        pdfName = '',
        requestedCount = 20,
        titleHint = '',
        subjectHint = '',
      } = req.body as {
        sourceText?: string;
        pdfBase64?: string;
        pdfName?: string;
        requestedCount?: number;
        titleHint?: string;
        subjectHint?: string;
      };

      const trimmedText = typeof sourceText === 'string' ? sourceText.trim() : '';
      const trimmedPdf = typeof pdfBase64 === 'string' ? pdfBase64.trim() : '';

      if (!trimmedText && !trimmedPdf) {
        return res.status(400).json({
          error: 'কুইজ তৈরি করতে প্রশ্ন বা পাঠ্যের টেক্সট অথবা একটি PDF ফাইল দিন।',
        });
      }

      if (trimmedPdf.length > 10_000_000) {
        return res.status(400).json({
          error: 'PDF ফাইলটি খুব বড়। অনুগ্রহ করে ৭ মেগাবাইটের কম সাইজের PDF দিন।',
        });
      }

      const planLimit = authUser.isPremiumActive || authUser.isAdmin ? 100 : 20;
      const requested = Math.max(1, Math.min(100, Number(requestedCount) || 20));

      if (requested > planLimit) {
        return res.status(403).json({
          error:
            'ফ্রি প্ল্যানে প্রতিবার সর্বোচ্চ ২০টি MCQ প্রশ্ন তৈরি করা যায়। ১০০টি পর্যন্ত প্রশ্ন তৈরি করতে ৫০ টাকার ৭ দিনের প্রিমিয়াম সাবস্ক্রিপশন নিন।',
          code: 'PLAN_LIMIT_EXCEEDED',
          maxAllowed: planLimit,
        });
      }

      const targetLimit = Math.min(requested, planLimit);

      const contentHash = crypto
        .createHash('sha256')
        .update(
          JSON.stringify({
            text: trimmedText.replace(/\s+/g, ' ').trim(),
            pdfHash: trimmedPdf
              ? crypto.createHash('sha256').update(trimmedPdf).digest('hex')
              : '',
            targetLimit,
          })
        )
        .digest('hex')
        .slice(0, 48);

      const systemInstruction = [
        'You are an expert academic exam-paper architect and MCQ verifier.',
        'Analyze the user-provided text, MCQ list, or PDF document.',
        `Generate or extract up to ${targetLimit} high-quality MCQ questions.`,
        'STRICT RULES:',
        '1. Stay 100% faithful to the topic and facts in the provided input. NEVER invent off-topic or unrelated questions outside the provided content.',
        `2. If the input already contains MCQs or a list of questions, extract ALL of them up to ${targetLimit} (do NOT stop early at 20 if more questions are provided), preserving original meaning and language, filling/verifying 4 options (A, B, C, D) and the exact correct answer.`,
        '3. If the input is study material/notes/PDF prose, create clear exam-ready MCQs strictly grounded in that source.',
        '4. Every question MUST have exactly 4 distinct options with keys A, B, C, D and one verified correctKey (A, B, C, or D) plus a concise explanation.',
        '5. Match the language of the input (Bengali if input is Bengali, English if English).',
        '6. Classify the subject into one of subjectTheme: computer, english, islamic_history, general_knowledge, mathematics, science, bangla, general.',
        '7. Do not output duplicate questions.',
      ].join('\n');

      const promptLines = [
        `Target maximum questions: ${targetLimit}`,
        titleHint ? `Preferred title hint: ${titleHint}` : '',
        subjectHint ? `Preferred subject hint: ${subjectHint}` : '',
        pdfName ? `Uploaded PDF filename: ${pdfName}` : '',
        trimmedText ? `Source text / MCQ list:\n${trimmedText}` : 'Extract and generate MCQs strictly from the attached PDF document.',
      ]
        .filter(Boolean)
        .join('\n\n');

      const inputPayload = trimmedPdf
        ? [
            {
              type: 'document' as const,
              mime_type: 'application/pdf',
              data: trimmedPdf,
            },
            {
              type: 'text' as const,
              text: promptLines,
            },
          ]
        : promptLines;

      const { parsed, modelUsed } = await createJsonInteractionWithRetry<{
        title?: string;
        subject?: string;
        subjectTheme?: string;
        description?: string;
        questions?: unknown;
      }>({
        input: inputPayload,
        system_instruction: systemInstruction,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              subject: { type: 'string' },
              subjectTheme: {
                type: 'string',
                enum: [...VALID_THEMES],
              },
              description: { type: 'string' },
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    question: { type: 'string' },
                    options: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          key: { type: 'string', enum: ['A', 'B', 'C', 'D'] },
                          text: { type: 'string' },
                        },
                        required: ['key', 'text'],
                      },
                    },
                    correctKey: { type: 'string', enum: ['A', 'B', 'C', 'D'] },
                    topic: { type: 'string' },
                    explanation: { type: 'string' },
                  },
                  required: ['question', 'options', 'correctKey', 'topic', 'explanation'],
                },
              },
            },
            required: ['title', 'subject', 'subjectTheme', 'description', 'questions'],
          },
        },
      });

      const sanitizedQuestions = sanitizeQuestions(parsed.questions, targetLimit);
      if (sanitizedQuestions.length === 0) {
        return res.status(422).json({
          error:
            'প্রদত্ত তথ্য থেকে বৈধ MCQ প্রশ্ন তৈরি করা যায়নি। অনুগ্রহ করে আরও স্পষ্ট প্রশ্ন বা পাঠ্য দিন।',
        });
      }

      const subject =
        (subjectHint || parsed.subject || 'সাধারণ কুইজ').trim().slice(0, 100);
      const title =
        (titleHint || parsed.title || `${subject} মডেল টেস্ট`)
          .trim()
          .slice(0, 200);
      const subjectTheme = normalizeTheme(parsed.subjectTheme, subject);
      const description =
        (parsed.description || `${subject} বিষয়ের ওপর ভিত্তি করে তৈরি পরীক্ষামূলক কুইজ।`)
          .trim()
          .slice(0, 500);

      return res.json({
        title,
        subject,
        subjectTheme,
        description,
        contentHash,
        questions: sanitizedQuestions,
        questionCount: sanitizedQuestions.length,
        maxAllowedForPlan: planLimit,
        modelUsed,
      });
    } catch (err: unknown) {
      const normalized = normalizeGeminiHttpError(err, 'কুইজ তৈরিতে ত্রুটি হয়েছে।');
      return res.status(normalized.statusCode).json({
        error: normalized.message,
        retryable: normalized.retryable,
      });
    }
  });

  app.post('/api/verify-quiz-answers', async (req, res) => {
    try {
      await verifyFirebaseUserAndPlan(req.headers.authorization);
      const { questions } = req.body as { questions?: GeneratedQuestion[] };
      if (!Array.isArray(questions) || questions.length === 0) {
        return res.status(400).json({ error: 'যাচাই করার জন্য প্রশ্ন তালিকা প্রয়োজন।' });
      }

      const batch = questions.slice(0, 100);
      const { parsed } = await createJsonInteractionWithRetry<{
        results: Array<{
          id: number;
          isAccurate: boolean;
          verifiedKey: 'A' | 'B' | 'C' | 'D';
          explanation: string;
        }>;
      }>({
        input: JSON.stringify(
          batch.map((q) => ({
            id: q.id,
            question: q.question,
            options: q.options,
            markedCorrectKey: q.correctKey,
          }))
        ),
        system_instruction:
          'Verify each MCQ question and its markedCorrectKey. For each question ID, return whether the marked answer is accurate, the verified correctKey (A, B, C, or D), and a brief verification explanation in the same language as the question.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              results: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'integer' },
                    isAccurate: { type: 'boolean' },
                    verifiedKey: { type: 'string', enum: ['A', 'B', 'C', 'D'] },
                    explanation: { type: 'string' },
                  },
                  required: ['id', 'isAccurate', 'verifiedKey', 'explanation'],
                },
              },
            },
            required: ['results'],
          },
        },
      });

      return res.json({
        results: Array.isArray(parsed.results) ? parsed.results : [],
      });
    } catch (err: unknown) {
      const normalized = normalizeGeminiHttpError(
        err,
        'উত্তর যাচাই করতে সমস্যা হয়েছে।'
      );
      return res.status(normalized.statusCode).json({
        error: normalized.message,
        retryable: normalized.retryable,
      });
    }
  });

  app.post('/api/redeem-access-code', async (req, res) => {
    try {
      await verifyFirebaseUserAndPlan(req.headers.authorization);
      const { code = '' } = req.body as { code?: string };
      const submitted = typeof code === 'string' ? code.trim() : '';
      if (!submitted) {
        return res.status(400).json({
          error: 'অনুগ্রহ করে সঠিক অ্যাক্সেস কোড লিখুন।',
        });
      }

      const expectedCode = (process.env.PREMIUM_ACCESS_CODE || 'Mohammad999').trim();
      const submittedHash = crypto.createHash('sha256').update(submitted).digest();
      const expectedHash = crypto.createHash('sha256').update(expectedCode).digest();

      if (!crypto.timingSafeEqual(submittedHash, expectedHash)) {
        return res.status(403).json({
          error: 'অ্যাক্সেস কোডটি সঠিক নয়। অনুগ্রহ করে যাচাই করে আবার চেষ্টা করুন।',
        });
      }

      return res.json({ verified: true });
    } catch (err: unknown) {
      const statusCode =
        err && typeof err === 'object' && 'statusCode' in err
          ? Number((err as { statusCode?: number }).statusCode) || 500
          : 500;
      const message =
        err instanceof Error ? err.message : 'অ্যাক্সেস কোড যাচাই করতে সমস্যা হয়েছে।';
      return res.status(statusCode).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
