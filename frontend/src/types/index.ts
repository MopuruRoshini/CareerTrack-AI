export type JobType = 'FULL_TIME' | 'INTERNSHIP' | 'PART_TIME' | 'CONTRACT' | 'FREELANCE';
export type WorkMode = 'REMOTE' | 'HYBRID' | 'ONSITE';
export type ApplicationStatus =
  | 'WISHLIST'
  | 'PREPARING'
  | 'APPLIED'
  | 'ASSESSMENT'
  | 'SHORTLISTED'
  | 'INTERVIEW'
  | 'OFFER'
  | 'REJECTED'
  | 'WITHDRAWN';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type InterviewRound = 'HR' | 'TECHNICAL' | 'CODING' | 'MANAGERIAL' | 'FINAL';
export type InterviewMode = 'ONLINE' | 'ONSITE' | 'PHONE';
export type InterviewResult = 'PENDING' | 'PASSED' | 'FAILED' | 'CANCELLED';
export type AssessmentStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'MISSED';
export type DocumentCategory = 'RESUME' | 'COVER_LETTER' | 'CERTIFICATE' | 'OFFER_LETTER' | 'OTHER';
export type EventType = 'INTERVIEW' | 'ASSESSMENT' | 'DEADLINE' | 'FOLLOW_UP' | 'TASK' | 'OTHER';
export type GoalStatus = 'ACTIVE' | 'COMPLETED' | 'PAUSED';

export interface User {
  id: string;
  email: string;
  name: string;
  headline?: string | null;
  bio?: string | null;
  location?: string | null;
  targetRole?: string | null;
  targetSalary?: string | null;
  portfolioUrl?: string | null;
  linkedinUrl?: string | null;
  githubUrl?: string | null;
  themePreference: 'dark' | 'light';
  notificationsEnabled: boolean;
  emailRemindersEnabled: boolean;
  deadlineReminderDays: number;
  createdAt: string;
  updatedAt: string;
}

export interface Tag {
  id: string;
  name: string;
  color: string;
}

export interface Company {
  id: string;
  name: string;
  industry?: string | null;
  website?: string | null;
  careersPage?: string | null;
  location?: string | null;
  recruiterName?: string | null;
  recruiterEmail?: string | null;
  recruiterPhone?: string | null;
  notes?: string | null;
  applications?: Array<{
    id: string;
    jobTitle: string;
    status: ApplicationStatus;
    jobType: JobType;
    applicationDate?: string | null;
    deadline?: string | null;
  }>;
}

export interface Resume {
  id: string;
  documentId?: string | null;
  title: string;
  versionLabel: string;
  targetRole?: string | null;
  summaryText?: string | null;
  extractedText?: string | null;
  isDefault: boolean;
  createdAt: string;
  document?: {
    id: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  } | null;
  _count?: { applications: number };
}

export interface DocumentItem {
  id: string;
  title: string;
  category: DocumentCategory;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  version: string;
  extractedText?: string | null;
  applicationId?: string | null;
  createdAt: string;
  application?: { id: string; companyName: string; jobTitle: string } | null;
  resume?: { id: string; versionLabel: string; isDefault: boolean } | null;
}

export interface ApplicationStatusHistory {
  id: string;
  fromStatus?: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  customLabel?: string | null;
  note?: string | null;
  changedAt: string;
}

export interface Application {
  id: string;
  companyId?: string | null;
  resumeId?: string | null;
  companyName: string;
  jobTitle: string;
  jobDescription?: string | null;
  jobType: JobType;
  jobLocation?: string | null;
  workMode: WorkMode;
  companyWebsite?: string | null;
  jobPostingUrl?: string | null;
  applicationSource?: string | null;
  applicationDate?: string | null;
  deadline?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryRange?: string | null;
  stipend?: string | null;
  currency: string;
  status: ApplicationStatus;
  customStatusLabel?: string | null;
  priority: Priority;
  recruiterName?: string | null;
  recruiterEmail?: string | null;
  recruiterPhone?: string | null;
  notes?: string | null;
  resumeUsed?: string | null;
  coverLetter?: string | null;
  nextFollowUpDate?: string | null;
  isAutoDetected?: boolean;
  externalReferenceId?: string | null;
  detectedAt?: string | null;
  kanbanOrder: number;
  createdAt: string;
  updatedAt: string;
  company?: Company | null;
  resume?: Resume | null;
  tags?: Tag[];
  statusHistory?: ApplicationStatusHistory[];
  interviews?: Interview[];
  assessments?: Assessment[];
  documents?: DocumentItem[];
  emailEvidence?: ApplicationEmailEvidence[];
  _count?: { interviews: number; assessments: number; documents: number };
}

export interface ApplicationEmailEvidence {
  id: string;
  gmailMessageId: string;
  senderEmail: string;
  subject: string;
  receivedAt: string;
  detectedStage: string;
  snippet?: string | null;
  referenceId?: string | null;
}

export interface GmailAccountInfo {
  id: string;
  email: string;
  scope: string;
  status: 'CONNECTED' | 'DISCONNECTED' | 'EXPIRED' | 'ERROR';
  lastSyncedAt?: string | null;
  lastError?: string | null;
  watchExpiration?: string | null;
  connectedAt: string;
}

export interface GmailStatusResponse {
  oauthConfigured: boolean;
  redirectUri: string;
  requiredScope: string;
  account: GmailAccountInfo | null;
  stats: {
    totalProcessed: number;
    autoDetectedApps: number;
    pendingVerificationCount: number;
    duplicatesIgnored: number;
  };
  recentSyncs: Array<{
    id: string;
    syncType: string;
    status: string;
    emailsScanned: number;
    applicationsCreated: number;
    applicationsUpdated: number;
    pendingVerificationCount: number;
    duplicatesIgnored: number;
    errorMessage?: string | null;
    startedAt: string;
    completedAt?: string | null;
  }>;
}

export interface EmailDetectionItem {
  id: string;
  applicationId?: string | null;
  gmailMessageId: string;
  senderEmail: string;
  subject: string;
  receivedAt: string;
  snippet?: string | null;
  detectedEventType: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  confidenceScore: number;
  status: string;
  reason?: string | null;
  extractedData: {
    companyName?: string | null;
    jobTitle?: string | null;
    applicationSource?: string | null;
    jobType?: JobType | null;
    workMode?: WorkMode | null;
    jobLocation?: string | null;
    jobPostingUrl?: string | null;
    applicationReferenceId?: string | null;
    stipendOrSalary?: string | null;
  };
  application?: { id: string; companyName: string; jobTitle: string; status: ApplicationStatus } | null;
}

export interface Interview {
  id: string;
  applicationId: string;
  companyName: string;
  position: string;
  round: InterviewRound;
  interviewDate: string;
  interviewTime?: string | null;
  mode: InterviewMode;
  locationOrLink?: string | null;
  interviewer?: string | null;
  prepNotes?: string | null;
  questionsAsked?: string | null;
  feedback?: string | null;
  result: InterviewResult;
  application?: { id: string; companyName: string; jobTitle: string; status: ApplicationStatus };
}

export interface Assessment {
  id: string;
  applicationId: string;
  title: string;
  platform?: string | null;
  assessmentType: string;
  dueDate: string;
  durationMinutes?: number | null;
  submissionUrl?: string | null;
  score?: string | null;
  status: AssessmentStatus;
  notes?: string | null;
  application?: { id: string; companyName: string; jobTitle: string; status: ApplicationStatus };
}

export interface CalendarEvent {
  id: string;
  applicationId?: string | null;
  title: string;
  description?: string | null;
  eventType: EventType;
  startDate: string;
  endDate?: string | null;
  allDay: boolean;
  location?: string | null;
  color?: string | null;
  completed: boolean;
  application?: { id: string; companyName: string; jobTitle: string } | null;
}

export interface CareerTask {
  id: string;
  applicationId?: string | null;
  goalId?: string | null;
  title: string;
  description?: string | null;
  dueDate?: string | null;
  priority: Priority;
  completed: boolean;
  completedAt?: string | null;
}

export interface Reminder {
  id: string;
  applicationId?: string | null;
  title: string;
  message?: string | null;
  remindAt: string;
  reminderType: string;
  isSent: boolean;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: string;
  isRead: boolean;
  actionUrl?: string | null;
  createdAt: string;
}

export interface CareerGoal {
  id: string;
  title: string;
  description?: string | null;
  category: string;
  targetValue: number;
  currentValue: number;
  unit: string;
  deadline?: string | null;
  status: GoalStatus;
  createdAt: string;
}

export type EligibilityVerdict = 'ELIGIBLE' | 'NOT_ELIGIBLE' | 'NEEDS_VERIFICATION';
export type OpportunityPaidStatus = 'PAID' | 'UNPAID' | 'STIPEND_UNKNOWN';
export type CompatibilityState = 'MATCH' | 'MISMATCH' | 'UNKNOWN';

export interface StudentProjectItem {
  title: string;
  description: string;
  techStack: string[];
  url?: string | null;
}

export interface StudentInternshipExpItem {
  company: string;
  role: string;
  durationMonths: number;
  paid: boolean;
  description: string;
}

export interface StudentProfile {
  id: string;
  userId: string;
  fullName: string;
  degree?: string | null;
  branch?: string | null;
  college?: string | null;
  graduationYear?: number | null;
  cgpa?: number | null;
  cgpaScale: number;
  activeBacklogs: number;
  backlogHistoryCount: number;
  technicalSkills: string[];
  certifications: string[];
  projects?: StudentProjectItem[] | null;
  internshipExperience?: StudentInternshipExpItem[] | null;
  preferredRoles: string[];
  preferredWorkMode?: WorkMode | null;
  paidInternshipOnly: boolean;
  minExpectedStipend?: number | null;
  stipendCurrency: string;
  updatedAt: string;
}

export interface OpportunityItem {
  id: string;
  company: string;
  role: string;
  sourceType: string;
  applicationUrl?: string | null;
  rawDescription?: string | null;
  jobType: JobType;
  allowedDegrees: string[];
  allowedBranches: string[];
  allowedGradYears: number[];
  minCgpa?: number | null;
  maxBacklogsAllowed?: number | null;
  requiredSkills: string[];
  preferredSkills: string[];
  experienceRequired?: string | null;
  minExperienceMonths?: number | null;
  internshipDuration?: string | null;
  durationMonths?: number | null;
  stipendText?: string | null;
  stipendMin?: number | null;
  stipendMax?: number | null;
  currency: string;
  paidStatus: OpportunityPaidStatus;
  location?: string | null;
  workMode?: WorkMode | null;
  deadline?: string | null;
  linkedApplicationId?: string | null;
  createdAt: string;
}

export interface EligibilityRequirementRow {
  criterion: string;
  category: 'MANDATORY' | 'PREFERRED';
  status: CompatibilityState;
  requiredValue: string;
  studentValue: string;
  detail: string;
}

export interface EligibilityCheckItem {
  id: string;
  opportunityId?: string | null;
  company: string;
  role: string;
  overallScore: number;
  verdict: EligibilityVerdict;
  degreeCompatible: CompatibilityState;
  gradYearCompatible: CompatibilityState;
  cgpaCompatible: CompatibilityState;
  skillsMatchPercent: number;
  experienceCompatible: CompatibilityState;
  backlogCompatible: CompatibilityState;
  paidClassification: OpportunityPaidStatus;
  matchedSkills: string[];
  missingSkills: string[];
  missingPreferredSkills: string[];
  failedRequirements: string[];
  verificationNeededItems: string[];
  recommendedImprovements: string[];
  breakdown: {
    mandatory: EligibilityRequirementRow[];
    preferred: EligibilityRequirementRow[];
    summary: string;
  };
  snapshotOpportunity: Partial<OpportunityItem>;
  createdAt: string;
}

export interface VoiceSuggestedAction {
  type: 'CREATE_REMINDER' | 'CREATE_GOAL' | 'PREPARE_APPLICATION';
  label: string;
  summary: string;
  requiresConfirmation: true;
  status: 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'DISMISSED';
  payload: Record<string, unknown>;
}

export interface VoiceMessageItem {
  id: string;
  conversationId: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  inputMode: 'VOICE' | 'TEXT';
  modelUsed?: string | null;
  toolsUsed: string[];
  suggestedAction?: VoiceSuggestedAction | null;
  createdAt: string;
}

export interface VoiceConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  _count?: { messages: number };
  messages?: Array<{ content: string; createdAt: string; role: string }>;
}
