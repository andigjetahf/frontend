import axios from 'axios';
import { attachApiClientInterceptors, resolveApiBaseUrl } from './apiBaseUrl';

export interface LessonLink {
  label: string;
  url: string;
}

export interface LessonProgressSectionState {
  curriculum: { active: true; done: boolean };
  wiki: { active: boolean; done: boolean; count: number };
  tutorial: { active: true; done: boolean };
  exercises: { active: boolean; done: boolean; solved: number; total: number };
  quiz: { active: boolean; done: boolean; passed: boolean; total: number };
}

export interface LessonProgressSummary {
  progressPercent: number;
  activeSectionsCount: number;
  curriculumRead: boolean;
  wikiRead: boolean;
  tutorialRead: boolean;
  isUnlocked: boolean;
  rewardAwarded: boolean;
  rewardedAt: string | null;
  sections: LessonProgressSectionState;
}

export interface LessonItem {
  id: string;
  title: string;
  summary: string;
  content: string;
  category: string;
  extraCategories?: string[];
  challengeSlug: string | null;
  extraChallengeSlugs?: string[];
  challengeName: string | null;
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Expert' | 'Legendary' | string;
  targetTeam: 'RED' | 'PURPLE' | 'BLUE' | null;
  links: LessonLink[];
  hasPdf: boolean;
  pdfFileName: string | null;
  pdfSizeBytes: number | null;
  shareWithSia: boolean;
  sortOrder: number;
  isPublished?: boolean;
  isCompleted?: boolean;
  progressPercent?: number;
  isUnlocked?: boolean;
  curriculumRead?: boolean;
  wikiRead?: boolean;
  tutorialRead?: boolean;
  rewardAwarded?: boolean;
  rewardedAt?: string | null;
  sections?: LessonProgressSectionState;
  completedCount?: number;
  createdBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface LessonChallengeOption {
  slug: string;
  name: string;
  category: string;
  difficulty: string;
  targetTeam: 'RED' | 'PURPLE' | 'BLUE' | null;
  isEnabled: boolean;
}

export interface StudentLessonsResponse {
  lessons: LessonItem[];
  stats: {
    total: number;
    completed: number;
    rewarded?: number;
    earnedPoints?: number;
    rewardPointsPerLesson?: number;
    wikiApprovalRewardPoints?: number;
  };
}

export interface AdminLessonsResponse {
  lessons: LessonItem[];
  stats: {
    total: number;
    published: number;
    withPdf: number;
    sharedWithSia: number;
  };
}

export const lessonsApi = axios.create({
  baseURL: resolveApiBaseUrl(process.env.NEXT_PUBLIC_BACKEND_URL),
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 45000,
});

attachApiClientInterceptors(lessonsApi, 'Shërbimi i Mësimeve (CT 106)');

export async function getStudentLessons(): Promise<StudentLessonsResponse> {
  const res = await lessonsApi.get<StudentLessonsResponse>('/api/lessons');
  return res.data;
}

export async function getStudentLesson(lessonId: string): Promise<LessonItem> {
  const res = await lessonsApi.get<{ lesson: LessonItem }>(
    `/api/lessons/${encodeURIComponent(lessonId)}`
  );
  return res.data.lesson;
}

// Kthen Blob URL për preview inline (iframe) ose hapje PDF me header-in JWT Authorization.
export async function fetchLessonPdfBlobUrl(lessonId: string): Promise<string> {
  const res = await lessonsApi.get(`/api/lessons/${encodeURIComponent(lessonId)}/pdf`, {
    responseType: 'blob',
  });
  return URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
}

export async function toggleLessonComplete(
  lessonId: string,
  completed?: boolean
): Promise<{
  lessonId: string;
  isCompleted: boolean;
  progress?: LessonProgressSummary;
  rewardJustAwarded?: boolean;
  rewardWarning?: string;
}> {
  const res = await lessonsApi.post(`/api/lessons/${encodeURIComponent(lessonId)}/complete`, {
    ...(typeof completed === 'boolean' ? { completed } : {}),
  });
  return res.data;
}

// Shënon një seksion (Kurrikula, Wiki ose Tutorial) si të lexuar dhe rillogarit progresin (>75% -> +100 pikë).
export async function markLessonSectionRead(
  lessonId: string,
  section: 'CURRICULUM' | 'WIKI' | 'TUTORIAL'
): Promise<{
  lessonId: string;
  isCompleted: boolean;
  progress: LessonProgressSummary;
  rewardJustAwarded?: boolean;
  rewardWarning?: string;
}> {
  const res = await lessonsApi.post(`/api/lessons/${encodeURIComponent(lessonId)}/section-read`, {
    section,
  });
  return res.data;
}

// Hap ose shkarkon PDF-në e mësimit përmes Blob URL (që të dërgohet header-i JWT Authorization).
export async function openLessonPdf(
  lessonId: string,
  fileName: string,
  download = false
): Promise<void> {
  const res = await lessonsApi.get(
    `/api/lessons/${encodeURIComponent(lessonId)}/pdf${download ? '?download=1' : ''}`,
    { responseType: 'blob' }
  );
  const blobUrl = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
  if (download) {
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = fileName || 'mesim.pdf';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } else {
    window.open(blobUrl, '_blank', 'noopener,noreferrer');
  }
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}

// ==================== Admin APIs ====================

export async function getAdminLessons(): Promise<AdminLessonsResponse> {
  const res = await lessonsApi.get<AdminLessonsResponse>('/api/lessons/admin/list');
  return res.data;
}

export async function getAdminLessonChallenges(): Promise<LessonChallengeOption[]> {
  const res = await lessonsApi.get<{ challenges: LessonChallengeOption[] }>(
    '/api/lessons/admin/challenges'
  );
  return Array.isArray(res.data?.challenges) ? res.data.challenges : [];
}

export async function createAdminLesson(payload: {
  title: string;
  summary: string;
  content: string;
  category: string;
  challengeSlug?: string | null;
  difficulty: string;
  targetTeam?: 'RED' | 'PURPLE' | 'BLUE' | null;
  links: LessonLink[];
  pdfBase64?: string | null;
  pdfFileName?: string | null;
  isPublished: boolean;
  shareWithSia: boolean;
  sortOrder: number;
}): Promise<{ lesson: LessonItem }> {
  const res = await lessonsApi.post('/api/lessons/admin', payload);
  return res.data;
}

export async function updateAdminLesson(
  id: string,
  payload: Partial<{
    title: string;
    summary: string;
    content: string;
    category: string;
    challengeSlug: string | null;
    difficulty: string;
    targetTeam: 'RED' | 'PURPLE' | 'BLUE' | null;
    links: LessonLink[];
    pdfBase64: string | null;
    pdfFileName: string | null;
    removePdf: boolean;
    isPublished: boolean;
    shareWithSia: boolean;
    sortOrder: number;
  }>
): Promise<{ lesson: LessonItem }> {
  const res = await lessonsApi.put(`/api/lessons/admin/${encodeURIComponent(id)}`, payload);
  return res.data;
}

export async function deleteAdminLesson(id: string): Promise<void> {
  await lessonsApi.delete(`/api/lessons/admin/${encodeURIComponent(id)}`);
}

export async function seedAdminDefaultLessons(): Promise<{
  success: boolean;
  inserted: number;
  skipped: number;
  exercisesInserted?: number;
  quizzesInserted?: number;
  wikiInserted?: number;
  message: string;
}> {
  const res = await lessonsApi.post('/api/lessons/admin/seed-defaults');
  return res.data;
}

// ============================================================================
// Tipet & API-të për Wiki, Ushtrime dhe Test (CT 106)
// ============================================================================

export interface LessonWikiEntry {
  id: string;
  lessonId: string | null;
  category?: string | null;
  challengeSlug?: string | null;
  parentEntryId: string | null;
  title: string;
  content: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  status: 'PENDING' | 'APPROVED' | 'MERGED' | 'REJECTED' | string;
  editedByAdmin?: boolean;
  adminNote: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  rewardAwarded?: boolean;
  rewardedAt?: string | null;
  rewardPoints?: number;
  createdAt: string;
  updatedAt: string;
  lesson?: { id: string; title: string; category: string } | null;
  parentEntry?: { id: string; title: string; content: string } | null;
}

export interface LessonTutorialItem {
  id: string;
  lessonId: string | null;
  category?: string | null;
  challengeSlug?: string | null;
  title: string;
  subtitle: string;
  scenarioKey: string | null;
  steps?: unknown;
  sortOrder?: number;
  isPublished?: boolean;
}

export interface LessonExerciseItem {
  id: string;
  lessonId?: string;
  title: string;
  prompt: string;
  exerciseType: 'CALCULATION' | 'SYNTAX_CHECK' | string;
  validationMode: 'EXACT' | 'NUMBER' | 'CONTAINS' | 'REGEX' | string;
  expectedAnswer?: string;
  hint: string | null;
  explanation: string | null;
  sortOrder?: number;
  isPublished?: boolean;
  isSolved?: boolean;
  attemptsCount?: number;
  lastAnswer?: string;
  solvedAt?: string | null;
  _count?: { attempts: number };
}

export interface LessonQuizQuestionItem {
  id: string;
  lessonId?: string;
  question: string;
  options: string[];
  correctIndex?: number;
  explanation?: string | null;
  sortOrder?: number;
  isPublished?: boolean;
}

export interface LessonQuizResponse {
  questions: LessonQuizQuestionItem[];
  progress: {
    attemptsCount: number;
    bestScore: number;
    totalQuestions: number;
    passed: boolean;
    lastAttempt: {
      score: number;
      totalQuestions: number;
      passed: boolean;
      submittedAt: string;
    } | null;
  };
}

export interface LessonQuizSubmitResult {
  attemptId: string;
  score: number;
  totalQuestions: number;
  passed: boolean;
  submittedAt: string;
  progress?: LessonProgressSummary;
  rewardJustAwarded?: boolean;
  rewardWarning?: string;
  results: Array<{
    questionId: string;
    selectedIndex: number | null;
    correctIndex: number;
    isCorrect: boolean;
    explanation: string | null;
  }>;
}

// Student — Wiki
export async function getLessonWiki(lessonId: string): Promise<{
  entries: LessonWikiEntry[];
  mySubmissions: LessonWikiEntry[];
}> {
  const res = await lessonsApi.get(`/api/lessons/${encodeURIComponent(lessonId)}/wiki`);
  return res.data;
}

export async function createLessonWiki(
  lessonId: string,
  payload: { title: string; content: string }
): Promise<{ entry: LessonWikiEntry; message: string }> {
  const res = await lessonsApi.post(`/api/lessons/${encodeURIComponent(lessonId)}/wiki`, payload);
  return res.data;
}

export async function proposeLessonWikiEdit(
  lessonId: string,
  entryId: string,
  payload: { title: string; content: string }
): Promise<{ entry: LessonWikiEntry; message: string }> {
  const res = await lessonsApi.post(
    `/api/lessons/${encodeURIComponent(lessonId)}/wiki/${encodeURIComponent(entryId)}/propose-edit`,
    payload
  );
  return res.data;
}

export async function deleteMyLessonWikiDraft(lessonId: string, entryId: string): Promise<void> {
  await lessonsApi.delete(
    `/api/lessons/${encodeURIComponent(lessonId)}/wiki/${encodeURIComponent(entryId)}`
  );
}

// Student — Tutoriale
export async function getLessonTutorials(lessonId: string): Promise<LessonTutorialItem[]> {
  const res = await lessonsApi.get<{ tutorials: LessonTutorialItem[] }>(
    `/api/lessons/${encodeURIComponent(lessonId)}/tutorials`
  );
  return Array.isArray(res.data?.tutorials) ? res.data.tutorials : [];
}

// Student — Ushtrime
export async function getLessonExercises(lessonId: string): Promise<{
  exercises: LessonExerciseItem[];
  stats: { total: number; solved: number };
}> {
  const res = await lessonsApi.get(`/api/lessons/${encodeURIComponent(lessonId)}/exercises`);
  return res.data;
}

export async function checkLessonExercise(
  lessonId: string,
  exerciseId: string,
  answer: string
): Promise<{
  isCorrect: boolean;
  isSolved: boolean;
  attemptsCount: number;
  explanation: string | null;
  message: string;
  progress?: LessonProgressSummary;
  rewardJustAwarded?: boolean;
  rewardWarning?: string;
}> {
  const res = await lessonsApi.post(
    `/api/lessons/${encodeURIComponent(lessonId)}/exercises/${encodeURIComponent(exerciseId)}/check`,
    { answer }
  );
  return res.data;
}

// Student — Test
export async function getLessonQuiz(lessonId: string): Promise<LessonQuizResponse> {
  const res = await lessonsApi.get(`/api/lessons/${encodeURIComponent(lessonId)}/quiz`);
  return res.data;
}

export async function submitLessonQuiz(
  lessonId: string,
  answers: Array<{ questionId: string; selectedIndex: number }>
): Promise<LessonQuizSubmitResult> {
  const res = await lessonsApi.post(`/api/lessons/${encodeURIComponent(lessonId)}/quiz/submit`, {
    answers,
  });
  return res.data;
}

// Admin — Wiki moderation
export async function getAdminWikiEntries(
  status: 'ALL' | 'PENDING' | 'APPROVED' | 'MERGED' | 'REJECTED' = 'ALL'
): Promise<{
  entries: LessonWikiEntry[];
  pendingCount: number;
  wikiApprovalRewardPoints?: number;
}> {
  const res = await lessonsApi.get(`/api/lessons/admin/wiki?status=${status}`);
  return res.data;
}

export async function reviewAdminWikiEntry(
  entryId: string,
  payload: {
    decision: 'APPROVE' | 'REJECT';
    adminNote?: string;
    title?: string;
    content?: string;
    category?: string | null;
    challengeSlug?: string | null;
  }
): Promise<{
  entry: LessonWikiEntry;
  message: string;
  rewardAwarded?: boolean;
  rewardPoints?: number;
  rewardWarning?: string;
}> {
  const res = await lessonsApi.post(
    `/api/lessons/admin/wiki/${encodeURIComponent(entryId)}/review`,
    payload
  );
  return res.data;
}

export async function retryAdminWikiReward(entryId: string): Promise<{
  rewardAwarded: boolean;
  rewardPoints: number;
  rewardWarning?: string;
  message: string;
}> {
  const res = await lessonsApi.post(
    `/api/lessons/admin/wiki/${encodeURIComponent(entryId)}/retry-reward`
  );
  return res.data;
}

export async function deleteAdminWikiEntry(entryId: string): Promise<void> {
  await lessonsApi.delete(`/api/lessons/admin/wiki/${encodeURIComponent(entryId)}`);
}

// Admin — Ushtrime CRUD
export async function getAdminLessonExercises(lessonId: string): Promise<LessonExerciseItem[]> {
  const res = await lessonsApi.get<{ exercises: LessonExerciseItem[] }>(
    `/api/lessons/admin/${encodeURIComponent(lessonId)}/exercises`
  );
  return Array.isArray(res.data?.exercises) ? res.data.exercises : [];
}

export async function createAdminExercise(
  lessonId: string,
  payload: {
    title: string;
    prompt: string;
    exerciseType: 'CALCULATION' | 'SYNTAX_CHECK';
    validationMode: 'EXACT' | 'NUMBER' | 'CONTAINS' | 'REGEX';
    expectedAnswer: string;
    hint?: string;
    explanation?: string;
    sortOrder?: number;
    isPublished?: boolean;
  }
): Promise<{ exercise: LessonExerciseItem }> {
  const res = await lessonsApi.post(
    `/api/lessons/admin/${encodeURIComponent(lessonId)}/exercises`,
    payload
  );
  return res.data;
}

export async function updateAdminExercise(
  exerciseId: string,
  payload: Partial<{
    title: string;
    prompt: string;
    exerciseType: 'CALCULATION' | 'SYNTAX_CHECK';
    validationMode: 'EXACT' | 'NUMBER' | 'CONTAINS' | 'REGEX';
    expectedAnswer: string;
    hint: string;
    explanation: string;
    sortOrder: number;
    isPublished: boolean;
  }>
): Promise<{ exercise: LessonExerciseItem }> {
  const res = await lessonsApi.put(
    `/api/lessons/admin/exercises/${encodeURIComponent(exerciseId)}`,
    payload
  );
  return res.data;
}

export async function deleteAdminExercise(exerciseId: string): Promise<void> {
  await lessonsApi.delete(`/api/lessons/admin/exercises/${encodeURIComponent(exerciseId)}`);
}

// Admin — Test CRUD
export async function getAdminLessonQuiz(lessonId: string): Promise<LessonQuizQuestionItem[]> {
  const res = await lessonsApi.get<{ questions: LessonQuizQuestionItem[] }>(
    `/api/lessons/admin/${encodeURIComponent(lessonId)}/quiz`
  );
  return Array.isArray(res.data?.questions) ? res.data.questions : [];
}

export async function createAdminQuizQuestion(
  lessonId: string,
  payload: {
    question: string;
    options: string[];
    correctIndex: number;
    explanation?: string;
    sortOrder?: number;
    isPublished?: boolean;
  }
): Promise<{ question: LessonQuizQuestionItem }> {
  const res = await lessonsApi.post(
    `/api/lessons/admin/${encodeURIComponent(lessonId)}/quiz`,
    payload
  );
  return res.data;
}

export async function updateAdminQuizQuestion(
  questionId: string,
  payload: Partial<{
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
    sortOrder: number;
    isPublished: boolean;
  }>
): Promise<{ question: LessonQuizQuestionItem }> {
  const res = await lessonsApi.put(
    `/api/lessons/admin/quiz/${encodeURIComponent(questionId)}`,
    payload
  );
  return res.data;
}

export async function deleteAdminQuizQuestion(questionId: string): Promise<void> {
  await lessonsApi.delete(`/api/lessons/admin/quiz/${encodeURIComponent(questionId)}`);
}
