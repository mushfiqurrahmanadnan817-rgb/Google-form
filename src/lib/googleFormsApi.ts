import { toBanglaDigits } from '../data/questions';
import { QuizQuestion } from '../types/quiz';

export class AuthExpiredError extends Error {
  constructor(message = 'Your Google session expired. Please sign in again.') {
    super(message);
    this.name = 'AuthExpiredError';
  }
}

export interface GoogleFormCreationOptions {
  title: string;
  description: string;
  pointsPerQuestion: number;
  includeStudentIdentityFields: boolean;
  shuffleOptions: boolean;
  includeOptionLetters: boolean;
  questions: QuizQuestion[];
}

export interface GoogleFormSummary {
  formId: string;
  title: string;
  description?: string;
  responderUri: string;
  editUrl: string;
  questionCount: number;
  isQuiz: boolean;
  createdAt: string;
  items?: Array<{
    itemId?: string;
    title?: string;
    questionItem?: {
      question?: {
        questionId?: string;
      };
    };
  }>;
}

export interface GoogleFormResponseItem {
  responseId: string;
  createTime?: string;
  lastSubmittedTime?: string;
  respondentEmail?: string;
  totalScore?: number;
  answers?: Record<
    string,
    {
      questionId: string;
      grade?: {
        score?: number;
        correct?: boolean;
        feedback?: { text?: string };
      };
      textAnswers?: {
        answers?: Array<{ value?: string }>;
      };
    }
  >;
}

const FORMS_BASE_URL = 'https://forms.googleapis.com/v1/forms';

async function parseGoogleResponse<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    throw new AuthExpiredError('Google Workspace access token expired or unauthorized.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const apiMessage =
      data?.error?.message || `Google Forms API error (${res.status})`;
    throw new Error(apiMessage);
  }
  return data as T;
}

function buildBatchUpdateRequests(options: GoogleFormCreationOptions, startIndex = 0) {
  const requests: Record<string, unknown>[] = [
    {
      updateFormInfo: {
        info: {
          title: options.title,
          description: options.description,
        },
        updateMask: 'title,description',
      },
    },
    {
      updateSettings: {
        settings: {
          quizSettings: {
            isQuiz: true,
          },
        },
        updateMask: 'quizSettings.isQuiz',
      },
    },
  ];

  let locationIndex = startIndex;

  if (options.includeStudentIdentityFields) {
    requests.push({
      createItem: {
        item: {
          title: 'শিক্ষার্থীর পূর্ণ নাম (Student Name)',
          questionItem: {
            question: {
              required: true,
              textQuestion: {
                paragraph: false,
              },
            },
          },
        },
        location: { index: locationIndex++ },
      },
    });
    requests.push({
      createItem: {
        item: {
          title: 'রোল নম্বর / আইডি (Roll / ID)',
          questionItem: {
            question: {
              required: true,
              textQuestion: {
                paragraph: false,
              },
            },
          },
        },
        location: { index: locationIndex++ },
      },
    });
  }

  options.questions.forEach((q, idx) => {
    const formatOptionText = (key: string, text: string) =>
      options.includeOptionLetters && !options.shuffleOptions
        ? `${key}. ${text}`
        : text;

    const correctOption =
      q.options.find((opt) => opt.key === q.correctKey) || q.options[0];
    const correctValue = formatOptionText(correctOption.key, correctOption.text);

    requests.push({
      createItem: {
        item: {
          title: `প্রশ্ন ${toBanglaDigits(idx + 1)}. ${q.question}`,
          questionItem: {
            question: {
              required: true,
              grading: {
                pointValue: options.pointsPerQuestion,
                correctAnswers: {
                  answers: [{ value: correctValue }],
                },
                whenRight: {
                  text: `সঠিক! ${q.explanation}`,
                },
                whenWrong: {
                  text: `সঠিক উত্তর: ${correctOption.key}. ${correctOption.text} — ${q.explanation}`,
                },
              },
              choiceQuestion: {
                type: 'RADIO',
                options: q.options.map((opt) => ({
                  value: formatOptionText(opt.key, opt.text),
                })),
                shuffle: options.shuffleOptions,
              },
            },
          },
        },
        location: { index: locationIndex++ },
      },
    });
  });

  return requests;
}

interface FormsBatchUpdateResponse {
  form: {
    formId: string;
    responderUri: string;
    info?: { title?: string; description?: string };
    settings?: { quizSettings?: { isQuiz?: boolean } };
    items?: GoogleFormSummary['items'];
  };
}

async function executeChunkedBatchUpdates(
  accessToken: string,
  safeFormId: string,
  allRequests: Record<string, unknown>[]
): Promise<FormsBatchUpdateResponse['form']> {
  const CHUNK_SIZE = 40;
  let lastForm: FormsBatchUpdateResponse['form'] | null = null;

  for (let i = 0; i < allRequests.length; i += CHUNK_SIZE) {
    const chunk = allRequests.slice(i, i + CHUNK_SIZE);
    const isLast = i + CHUNK_SIZE >= allRequests.length;
    const batchRes = await fetch(`${FORMS_BASE_URL}/${safeFormId}:batchUpdate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        includeFormInResponse: isLast,
        requests: chunk,
      }),
    });

    const data = await parseGoogleResponse<Partial<FormsBatchUpdateResponse>>(batchRes);
    if (data.form) {
      lastForm = data.form;
    }
  }

  if (!lastForm) {
    throw new Error('Google Form আপডেট রেসপন্স পাওয়া যায়নি।');
  }
  return lastForm;
}

export async function createGradedQuizForm(
  accessToken: string,
  options: GoogleFormCreationOptions
): Promise<GoogleFormSummary> {
  // Step 1: Create empty form (Forms API create only accepts info.title & info.documentTitle)
  const createRes = await fetch(FORMS_BASE_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      info: {
        title: options.title,
        documentTitle: options.title,
      },
    }),
  });

  const created = await parseGoogleResponse<{
    formId: string;
    responderUri?: string;
    info?: { title?: string };
  }>(createRes);

  const safeFormId = encodeURIComponent(created.formId.trim());

  // Step 2: Populate quiz settings, description, and all graded questions via chunked batchUpdate
  const form = await executeChunkedBatchUpdates(
    accessToken,
    safeFormId,
    buildBatchUpdateRequests(options, 0)
  );

  return {
    formId: form.formId,
    title: form.info?.title || options.title,
    description: form.info?.description || options.description,
    responderUri:
      form.responderUri || `https://docs.google.com/forms/d/${form.formId}/viewform`,
    editUrl: `https://docs.google.com/forms/d/${form.formId}/edit`,
    questionCount: options.questions.length,
    isQuiz: Boolean(form.settings?.quizSettings?.isQuiz),
    createdAt: new Date().toISOString(),
    items: form.items,
  };
}

export async function getFormDetails(
  accessToken: string,
  formIdOrUrl: string
): Promise<GoogleFormSummary> {
  const extractedId = extractFormId(formIdOrUrl);
  if (!extractedId) {
    throw new Error('সঠিক Google Form ID বা লিংক দিন।');
  }

  const safeFormId = encodeURIComponent(extractedId);
  const res = await fetch(`${FORMS_BASE_URL}/${safeFormId}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const form = await parseGoogleResponse<{
    formId: string;
    responderUri: string;
    info?: { title?: string; description?: string };
    settings?: { quizSettings?: { isQuiz?: boolean } };
    items?: GoogleFormSummary['items'];
  }>(res);

  return {
    formId: form.formId,
    title: form.info?.title || 'Untitled Form',
    description: form.info?.description,
    responderUri:
      form.responderUri || `https://docs.google.com/forms/d/${form.formId}/viewform`,
    editUrl: `https://docs.google.com/forms/d/${form.formId}/edit`,
    questionCount: form.items?.filter((i) => i.questionItem).length ?? 0,
    isQuiz: Boolean(form.settings?.quizSettings?.isQuiz),
    createdAt: new Date().toISOString(),
    items: form.items,
  };
}

export async function syncQuizQuestionsToExistingForm(
  accessToken: string,
  formId: string,
  options: GoogleFormCreationOptions
): Promise<GoogleFormSummary> {
  const existing = await getFormDetails(accessToken, formId);
  const safeFormId = encodeURIComponent(existing.formId);

  const deleteRequests = (existing.items || [])
    .map((_, idx) => idx)
    .reverse()
    .map((index) => ({
      deleteItem: {
        location: { index },
      },
    }));

  const requests = [...deleteRequests, ...buildBatchUpdateRequests(options, 0)];
  const updatedForm = await executeChunkedBatchUpdates(
    accessToken,
    safeFormId,
    requests
  );

  return {
    formId: updatedForm.formId,
    title: updatedForm.info?.title || options.title,
    description: updatedForm.info?.description || options.description,
    responderUri:
      updatedForm.responderUri ||
      `https://docs.google.com/forms/d/${updatedForm.formId}/viewform`,
    editUrl: `https://docs.google.com/forms/d/${updatedForm.formId}/edit`,
    questionCount: options.questions.length,
    isQuiz: Boolean(updatedForm.settings?.quizSettings?.isQuiz),
    createdAt: new Date().toISOString(),
    items: updatedForm.items,
  };
}

export async function getFormResponses(
  accessToken: string,
  formId: string
): Promise<GoogleFormResponseItem[]> {
  const extractedId = extractFormId(formId);
  if (!extractedId) {
    throw new Error('সঠিক Google Form ID বা লিংক দিন।');
  }
  const safeFormId = encodeURIComponent(extractedId);
  const res = await fetch(`${FORMS_BASE_URL}/${safeFormId}/responses`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const data = await parseGoogleResponse<{
    responses?: GoogleFormResponseItem[];
  }>(res);

  return data.responses || [];
}

export function extractFormId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/forms\/d\/([a-zA-Z0-9_-]+)/);
  if (match && match[1]) {
    return match[1];
  }
  return trimmed;
}
