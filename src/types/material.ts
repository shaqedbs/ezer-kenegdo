export type GenderMode = 'boys' | 'girls';

export type NikudMode = 'full' | 'hard_words' | 'none';

export type TeachingContext =
  | 'class_b'
  | 'class_d'
  | 'other_class'
  | 'small_group'
  | 'individual'
  | 'substitute';

export type SubjectType =
  | 'torah'
  | 'navi'
  | 'halacha'
  | 'parasha'
  | 'life_skills'
  | 'general';

export type MaterialType =
  | 'worksheet'
  | 'daf_kesher_bundle'
  | 'summary'
  | 'wordsearch'
  | 'crossword'
  | 'quiz'
  | 'escape_room_digital'
  | 'escape_room_print'
  | 'games_cards'
  | 'lesson_plan'
  | 'life_skills';

export type DifficultyLevel = 'basic' | 'standard' | 'challenge';

export type GameSubType = 'bingo' | 'memory' | 'domino' | 'who_am_i';

export type BorderStyle = 'clean' | 'classic_trees' | 'none';

export type TargetPagesMode = 1 | 2 | 'auto';

export interface PrintOptions {
  colorMode: 'color' | 'bw';
  fontSizePt: number;
  showChavruta: boolean;
  showHebrewDate: boolean;
  borderStyle: BorderStyle;
  twoColumns: boolean;
  includeAnswerKey: boolean;
  simpleHebrew: boolean;
  targetPages?: TargetPagesMode;
}

export interface MultipleChoiceQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation?: string;
  sourceRef?: string;
}

export interface OpenQuestion {
  id: string;
  question: string;
  sampleAnswer: string;
  lines?: number;
  sourceRef?: string;
}

export interface TrueFalseItem {
  id: string;
  statement: string;
  isTrue: boolean;
  correction?: string;
}

export interface MatchingPair {
  id: string;
  rightItem: string;
  leftItem: string;
}

export interface ClozeSection {
  title: string;
  wordBank: string[];
  paragraphsWithBlanks: string[]; // uses ____ (1) ____ style
  answers: string[];
}

export type WorksheetSection =
  | {
      id: string;
      kind: 'word_bank_cloze';
      title: string;
      wordBank: string[];
      paragraphs: string[];
      answers: string[];
    }
  | {
      id: string;
      kind: 'multiple_choice';
      title: string;
      questions: MultipleChoiceQuestion[];
    }
  | {
      id: string;
      kind: 'open_questions';
      title: string;
      questions: OpenQuestion[];
    }
  | {
      id: string;
      kind: 'true_false';
      title: string;
      items: TrueFalseItem[];
    }
  | {
      id: string;
      kind: 'matching';
      title: string;
      pairs: MatchingPair[];
    }
  | {
      id: string;
      kind: 'embedded_wordsearch';
      title: string;
      words: string[];
      size: number;
      allowDiagonals: boolean;
    }
  | {
      id: string;
      kind: 'challenge_box';
      title: string;
      prompt: string;
      sampleAnswer: string;
    };

export interface WorksheetData {
  type: 'worksheet';
  instructions: string;
  sourceNote?: string;
  sections: WorksheetSection[];
  illustrationDataUrl?: string;
  illustrationCaption?: string;
}

export interface SummarySection {
  heading: string;
  bullets: string[];
}

export interface SummaryData {
  type: 'summary';
  intro: string;
  sections: SummarySection[];
  keyTerms: Array<{ term: string; definition: string }>;
  reviewQuestions: Array<{ question: string; answer: string }>;
}

export interface DafKesherQuestion {
  question: string;
  answer: string;
  distractors: [string, string, string];
}

export interface DafKesherBundleData {
  type: 'daf_kesher_bundle';
  parashaName: string;
  gradeTarget: 'class_b' | 'class_d';
  studyRangeText: string;
  summaryTitle: string;
  openingNote: string;
  topicHeadings: SummarySection[];
  questionsWithAnswers: DafKesherQuestion[]; // 10 questions for Chumash, or study reminder for Navi
  isNaviExam?: boolean;
  naviExamNote?: string;
  mivdakTitle: string;
  mivdakSubtitle: string;
  mivdakMcQuestions: MultipleChoiceQuestion[];
  mivdakOpenQuestions: OpenQuestion[];
  whatsappParentMessage: string;
}

export interface WordSearchData {
  type: 'wordsearch';
  instructions: string;
  words: string[];
  gridSize: number;
  allowDiagonals: boolean;
  allowBackwards: boolean;
  bonusQuestion?: string;
  bonusAnswer?: string;
}

export interface CrosswordEntryInput {
  word: string;
  clue: string;
}

export interface CrosswordData {
  type: 'crossword';
  instructions: string;
  entries: CrosswordEntryInput[];
}

export interface QuizData {
  type: 'quiz';
  instructions: string;
  questions: MultipleChoiceQuestion[];
  bonusTieBreaker?: { question: string; answer: string };
}

export interface EscapeRoomStation {
  id: string;
  roomNumber: number;
  title: string;
  storyIntro: string;
  puzzleType: 'code' | 'multiple_choice' | 'order' | 'riddle';
  question: string;
  options?: string[];
  correctAnswer: string;
  codeDigitOrWord: string;
  hint1: string;
  hint2: string;
  explanation: string;
}

export interface EscapeRoomData {
  type: 'escape_room_digital' | 'escape_room_print';
  missionTitle: string;
  backstory: string;
  finalVaultCode: string;
  victoryMessage: string;
  stations: EscapeRoomStation[];
  teacherSetupNotes: string;
}

export interface GamesCardsData {
  type: 'games_cards';
  gameSubType: GameSubType;
  instructions: string;
  bingoBoardsCount?: number;
  bingoTerms?: Array<{ term: string; clue: string }>;
  memoryPairs?: Array<{ id: string; cardA: string; cardB: string }>;
  dominoTiles?: Array<{ leftClue: string; rightAnswer: string }>;
  whoAmICards?: Array<{ clues: [string, string, string]; answer: string }>;
}

export interface LessonPlanStep {
  phase: string;
  minutes: number;
  teacherAction: string;
  studentActivity: string;
}

export interface LessonPlanData {
  type: 'lesson_plan';
  durationMinutes: number;
  objectives: string[];
  materialsNeeded: string[];
  openingHook: string;
  steps: LessonPlanStep[];
  summaryActivity: string;
  backupQuickActivity: string;
  attachedWorksheet?: WorksheetData;
}

export interface LifeSkillsData {
  type: 'life_skills';
  situationTitle: string;
  shortStoryOrScenario: string;
  valuesHighlights: string[];
  guidedQuestions: OpenQuestion[];
  practicalCommitment: string;
  parentOrChavrutaNote?: string;
}

export type MaterialPayload =
  | WorksheetData
  | SummaryData
  | DafKesherBundleData
  | WordSearchData
  | CrosswordData
  | QuizData
  | EscapeRoomData
  | GamesCardsData
  | LessonPlanData
  | LifeSkillsData;

export interface GenizahFinding {
  kind: 'sacred_name' | 'cantillation' | 'possible_verse' | 'mixed_gender';
  original: string;
  replacement?: string;
  location: string;
  message: string;
}

export interface GenizahAuditReport {
  clean: boolean;
  autoReplacedCount: number;
  findings: GenizahFinding[];
}

export interface MaterialDocument {
  id: string;
  title: string;
  subtitle: string;
  subject: SubjectType;
  subjectLabel?: string;
  context: TeachingContext;
  gradeLabel: string;
  gender: GenderMode;
  nikud: NikudMode;
  difficulty?: DifficultyLevel;
  materialType: MaterialType;
  createdAt: string;
  updatedAt: string;
  hebrewDateStr?: string;
  schoolYearFolder?: string;
  driveFolderId?: string;
  favorite?: boolean;
  tags?: string[];
  printOptions: PrintOptions;
  payload: MaterialPayload;
  genizahAudit: GenizahAuditReport;
}

export interface DriveFolderMapping {
  id: string;
  label: string;
  folderId: string;
}

export interface EmailContact {
  id: string;
  label: string;
  email: string;
  defaultSubjectPrefix?: string;
  defaultBodyTemplate?: string;
}

export interface StudentProfile {
  id: string;
  nickname: string; // anonymous label e.g. "תלמיד א׳ - כיתה ד"
  context: 'individual' | 'small_group';
  gradeLabel: string;
  gender: GenderMode;
  nikud: NikudMode;
  simpleHebrew: boolean;
  fontSizePt: number;
  notes: string;
}

export interface BiometricCredentialRecord {
  id: string;
  rawIdBase64Url: string;
  createdAt: string;
  label: string;
}

export interface AppSettings {
  teacherName: string;
  schoolName: string;
  ownerEmail: string;
  geminiApiKey: string;
  geminiModel: 'gemini-4-hydrogen' | 'gemini-3.8-flash' | 'gemini-3.5-flash-lite' | 'gemini-4-neon';
  googleClientId: string;
  activeYearName: string;
  schoolRootFolderId: string;
  activeYearFolderId: string;
  quickSaveFolders: DriveFolderMapping[];
  pinHash?: string;
  pinSalt?: string;
  biometricCredential?: BiometricCredentialRecord;
  autoLockMinutes: number;
  defaultFontSizePt: number;
  emailContacts: EmailContact[];
  studentProfiles: StudentProfile[];
}

export interface GenerationRequest {
  materialType: MaterialType;
  gameSubType?: GameSubType;
  context: TeachingContext;
  gradeLabel: string;
  gender: GenderMode;
  nikud: NikudMode;
  subject: SubjectType;
  customSubjectLabel?: string;
  topic: string;
  sourceText?: string;
  sourceAttachment?: {
    dataBase64: string;
    mimeType: string;
    fileName: string;
  };
  difficulty?: DifficultyLevel;
  simpleHebrew?: boolean;
  showChavruta?: boolean;
  questionCount?: number;
  durationMinutes?: number;
  generateAllThreeLevels?: boolean;
  targetPages?: TargetPagesMode;
}

export interface SubstituteIdea {
  id: string;
  title: string;
  subjectLabel: string;
  hook: string;
  activitySummary: string;
  recommendedOutput: MaterialType;
}
