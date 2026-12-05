import net from 'net';
import {
  EligibilityVerdict,
  JobType,
  OpportunityPaidStatus,
  StudentProfile,
  WorkMode,
} from '@prisma/client';
import { getGeminiConfig } from '../config/env.js';
import { callGemini } from './geminiService.js';

export type CompatibilityState = 'MATCH' | 'MISMATCH' | 'UNKNOWN';

export interface ParsedOpportunityInput {
  company: string;
  role: string;
  sourceType: string;
  applicationUrl?: string | null;
  rawDescription?: string | null;
  jobType: JobType;
  allowedDegrees: string[];
  allowedBranches: string[];
  allowedGradYears: number[];
  minCgpa: number | null;
  maxBacklogsAllowed: number | null;
  requiredSkills: string[];
  preferredSkills: string[];
  experienceRequired: string | null;
  minExperienceMonths: number | null;
  internshipDuration: string | null;
  durationMonths: number | null;
  stipendText: string | null;
  stipendMin: number | null;
  stipendMax: number | null;
  currency: string;
  paidStatus: OpportunityPaidStatus;
  location: string | null;
  workMode: WorkMode | null;
  deadline: string | null;
}

export interface EligibilityRequirementRow {
  criterion: string;
  category: 'MANDATORY' | 'PREFERRED';
  status: CompatibilityState;
  requiredValue: string;
  studentValue: string;
  detail: string;
}

export interface EligibilityEvaluationResult {
  overallScore: number;
  verdict: EligibilityVerdict;
  degreeCompatible: CompatibilityState;
  branchCompatible: CompatibilityState;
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
}

const KNOWN_SKILLS = [
  'JavaScript',
  'TypeScript',
  'Python',
  'Java',
  'C++',
  'C#',
  'Go',
  'Rust',
  'SQL',
  'React',
  'Next.js',
  'Angular',
  'Vue',
  'Node.js',
  'Express',
  'NestJS',
  'Django',
  'Flask',
  'FastAPI',
  'Spring Boot',
  'PostgreSQL',
  'MySQL',
  'MongoDB',
  'Redis',
  'Prisma',
  'GraphQL',
  'REST API',
  'Docker',
  'Kubernetes',
  'AWS',
  'GCP',
  'Azure',
  'Git',
  'Linux',
  'Tailwind CSS',
  'HTML',
  'CSS',
  'Machine Learning',
  'Deep Learning',
  'TensorFlow',
  'PyTorch',
  'Data Structures',
  'Algorithms',
  'OOP',
  'DBMS',
  'OS',
  'Computer Networks',
  'Figma',
  'Power BI',
  'Tableau',
  'Excel',
];

const SKILL_ALIASES: Record<string, string> = {
  js: 'javascript',
  ts: 'typescript',
  py: 'python',
  cpp: 'c++',
  'c/c++': 'c++',
  reactjs: 'react',
  'react.js': 'react',
  nextjs: 'next.js',
  nodejs: 'node.js',
  'node js': 'node.js',
  expressjs: 'express',
  postgres: 'postgresql',
  mongo: 'mongodb',
  ml: 'machine learning',
  dl: 'deep learning',
  dsa: 'data structures',
  'data structures and algorithms': 'data structures',
  tailwind: 'tailwind css',
  restful: 'rest api',
  'rest apis': 'rest api',
};

const DEGREE_ALIASES: Record<string, string[]> = {
  btech: ['b.tech', 'btech', 'b tech', 'bachelor of technology', 'b.e', 'be', 'b.e.', 'bachelor of engineering'],
  mtech: ['m.tech', 'mtech', 'm tech', 'master of technology', 'm.e', 'me', 'm.e.'],
  bca: ['bca', 'bachelor of computer applications'],
  mca: ['mca', 'master of computer applications'],
  bsc: ['b.sc', 'bsc', 'bachelor of science'],
  msc: ['m.sc', 'msc', 'master of science'],
  bba: ['bba', 'bachelor of business administration'],
  mba: ['mba', 'master of business administration'],
};

const BRANCH_ALIASES: Record<string, string[]> = {
  cs: ['cs', 'cse', 'computer science', 'computer science and engineering', 'computer engineering', 'computing'],
  it: ['it', 'information technology'],
  ece: ['ece', 'electronics and communication', 'electronics engineering', 'electronics'],
  ee: ['ee', 'eee', 'electrical engineering', 'electrical and electronics'],
  ai: ['ai', 'aiml', 'ai/ml', 'artificial intelligence', 'data science', 'ds', 'machine learning'],
  me: ['mechanical', 'mechanical engineering'],
  ce: ['civil', 'civil engineering'],
};

export function normalizeSkill(skill: string): string {
  const cleaned = skill.trim().toLowerCase().replace(/\s+/g, ' ');
  return SKILL_ALIASES[cleaned] || cleaned;
}

function canonicalDegree(value: string): string {
  const clean = value.trim().toLowerCase();
  for (const [key, variants] of Object.entries(DEGREE_ALIASES)) {
    if (variants.some((v) => clean.includes(v))) return key;
  }
  return clean;
}

function canonicalBranch(value: string): string {
  const clean = value.trim().toLowerCase();
  for (const [key, variants] of Object.entries(BRANCH_ALIASES)) {
    if (variants.some((v) => clean.includes(v))) return key;
  }
  return clean;
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  if (net.isIPv4(lower)) {
    const parts = lower.split('.').map(Number);
    if (
      parts[0] === 10 ||
      parts[0] === 127 ||
      parts[0] === 0 ||
      (parts[0] === 169 && parts[1] === 254) ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
      (parts[0] === 192 && parts[1] === 168)
    ) {
      return true;
    }
  }
  if (net.isIPv6(lower)) {
    if (lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
  }
  return false;
}

export async function fetchOpportunityUrlText(rawUrl: string): Promise<{ text: string | null; warning?: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { text: null, warning: 'Invalid application URL format.' };
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return { text: null, warning: 'Only HTTP/HTTPS URLs are supported.' };
  }

  if (isPrivateOrBlockedHost(parsed.hostname)) {
    return { text: null, warning: 'Private or local network URLs cannot be fetched directly.' };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(parsed.toString(), {
      method: 'GET',
      headers: {
        'User-Agent': 'CareerTrackAI-EligibilityParser/1.0',
        Accept: 'text/html,text/plain;q=0.9',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return {
        text: null,
        warning: `URL returned HTTP ${res.status}. Please paste the job description text manually for accurate verification.`,
      };
    }

    const html = await res.text();
    const stripped = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();

    if (stripped.length < 40) {
      return {
        text: null,
        warning: 'Could not extract readable job description content from this URL. Please paste the job text directly.',
      };
    }

    return { text: stripped.slice(0, 15000) };
  } catch {
    return {
      text: null,
      warning: 'Could not fetch URL automatically. Please paste the job description text manually.',
    };
  }
}

export function extractSkillsFromText(text: string): { requiredSkills: string[]; preferredSkills: string[] } {
  const lower = text.toLowerCase();
  const preferredMarker = lower.search(/(preferred\s+skills|nice\s+to\s+have|good\s+to\s+have|bonus\s+skills)/i);

  const requiredZone = preferredMarker > 0 ? text.slice(0, preferredMarker) : text;
  const preferredZone = preferredMarker > 0 ? text.slice(preferredMarker) : '';

  const findInZone = (zone: string): string[] => {
    const found: string[] = [];
    for (const skill of KNOWN_SKILLS) {
      const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
      if (regex.test(zone)) {
        found.push(skill);
      }
    }
    return found;
  };

  const requiredSkills = findInZone(requiredZone);
  const preferredSkills = preferredZone
    ? findInZone(preferredZone).filter((s) => !requiredSkills.includes(s))
    : [];

  return { requiredSkills, preferredSkills };
}

export function parseOpportunityTextWithHeuristics(
  rawText: string,
  overrides: Partial<ParsedOpportunityInput> = {}
): ParsedOpportunityInput {
  const text = (rawText || '').trim();
  const lower = text.toLowerCase();

  // Company & Role heuristics
  let company = overrides.company?.trim() || '';
  let role = overrides.role?.trim() || '';

  if (!company) {
    const companyMatch =
      text.match(/(?:company|organization|employer)\s*[:\-]\s*([^\n,|]+)/i) ||
      text.match(/\bat\s+([A-Z][A-Za-z0-9&.\- ]{1,40})/);
    if (companyMatch?.[1]) {
      company = companyMatch[1].trim().slice(0, 80);
    }
  }
  if (!role) {
    const roleMatch =
      text.match(/(?:role|position|job title|title)\s*[:\-]\s*([^\n,|]+)/i) ||
      text.match(/([A-Za-z0-9/+\- ]{3,50}\b(?:Intern|Engineer|Developer|Analyst|Scientist|Designer)\b)/i);
    if (roleMatch?.[1]) {
      role = roleMatch[1].trim().slice(0, 100);
    }
  }

  // Degrees
  const degreePatterns: Array<[RegExp, string]> = [
    [/\bB\.?\s*Tech\b/i, 'B.Tech'],
    [/\bB\.?\s*E\.?\b(?=\s|,|\/|\)|$)/i, 'B.E.'],
    [/\bM\.?\s*Tech\b/i, 'M.Tech'],
    [/\bMCA\b/i, 'MCA'],
    [/\bBCA\b/i, 'BCA'],
    [/\bB\.?\s*Sc\b/i, 'B.Sc'],
    [/\bM\.?\s*Sc\b/i, 'M.Sc'],
    [/\bMBA\b/i, 'MBA'],
    [/\bany\s+graduate\b/i, 'Any Graduate'],
  ];
  const allowedDegrees = Array.from(
    new Set(degreePatterns.filter(([re]) => re.test(text)).map(([, label]) => label))
  );

  // Branches
  const branchPatterns: Array<[RegExp, string]> = [
    [/\b(CS|CSE|Computer Science(?: and Engineering)?)\b/i, 'Computer Science'],
    [/\b(IT|Information Technology)\b/i, 'Information Technology'],
    [/\b(ECE|Electronics(?: and Communication)?)\b/i, 'ECE'],
    [/\b(EEE|Electrical(?: and Electronics)?)\b/i, 'EEE'],
    [/\b(AI\/ML|AIML|Artificial Intelligence|Data Science)\b/i, 'AI / Data Science'],
    [/\b(Mechanical Engineering)\b/i, 'Mechanical'],
  ];
  const allowedBranches = Array.from(
    new Set(branchPatterns.filter(([re]) => re.test(text)).map(([, label]) => label))
  );

  // Graduation years
  const yearMatches = Array.from(text.matchAll(/\b(202[4-9]|203[0-2])\b/g)).map((m) => Number(m[1]));
  const allowedGradYears = Array.from(new Set(yearMatches));

  // CGPA
  let minCgpa: number | null = null;
  const cgpaMatch =
    text.match(/(?:cgpa|gpa)\s*(?:of|>=|>|at least|minimum|min)?\s*[:\-]?\s*(\d(?:\.\d{1,2})?)/i) ||
    text.match(/(\d(?:\.\d{1,2})?)\s*\+?\s*(?:cgpa|gpa)/i);
  if (cgpaMatch?.[1]) {
    const val = Number(cgpaMatch[1]);
    if (!Number.isNaN(val) && val > 0 && val <= 10) {
      minCgpa = val;
    }
  }

  // Backlogs
  let maxBacklogsAllowed: number | null = null;
  if (/no\s+(?:active\s+|current\s+)?backlogs?/i.test(text) || /0\s+backlogs?/i.test(text) || /zero\s+backlogs?/i.test(text)) {
    maxBacklogsAllowed = 0;
  } else {
    const backlogMatch = text.match(/(?:max(?:imum)?|up to|at most)\s*(\d+)\s*(?:active\s+)?backlogs?/i);
    if (backlogMatch?.[1]) {
      maxBacklogsAllowed = Number(backlogMatch[1]);
    }
  }

  // Duration
  let internshipDuration: string | null = null;
  let durationMonths: number | null = null;
  const durationMatch = text.match(/(\d{1,2})(?:\s*[-to]+\s*(\d{1,2}))?\s*months?\b/i);
  if (durationMatch) {
    internshipDuration = durationMatch[0];
    durationMonths = Number(durationMatch[2] || durationMatch[1]);
  }

  // Stipend & Paid/Unpaid
  let stipendText: string | null = null;
  let stipendMin: number | null = null;
  let stipendMax: number | null = null;
  let currency = 'INR';
  let paidStatus: OpportunityPaidStatus = OpportunityPaidStatus.STIPEND_UNKNOWN;

  if (/\bunpaid\b|\bno\s+stipend\b|\bwithout\s+stipend\b|\bvolunteer\b/i.test(lower)) {
    paidStatus = OpportunityPaidStatus.UNPAID;
    stipendText = 'Unpaid';
    stipendMin = 0;
    stipendMax = 0;
  } else {
    const stipendMatch = text.match(
      /(?:stipend|salary|compensation|pay)\s*[:\-]?\s*(?:(INR|Rs\.?|₹|\$|USD)\s*)?(\d[\d,]*(?:k)?)(?:\s*[-–to]+\s*(?:INR|Rs\.?|₹|\$|USD)?\s*(\d[\d,]*(?:k)?))?(?:\s*\/?\s*(?:month|mo|annum|year|yr|LPA))?/i
    );
    const currencyMatch = text.match(/(INR|Rs\.?|₹|\$|USD)\s*(\d[\d,]*(?:k)?)(?:\s*[-–to]+\s*(?:INR|Rs\.?|₹|\$|USD)?\s*(\d[\d,]*(?:k)?))?/i);
    const m = stipendMatch || currencyMatch;
    if (m) {
      stipendText = m[0].trim();
      const rawCur = (m[1] || '').toUpperCase();
      currency = rawCur.includes('$') || rawCur === 'USD' ? 'USD' : 'INR';
      const parseNum = (s: string) => {
        const clean = s.replace(/,/g, '').toLowerCase();
        if (clean.endsWith('k')) return Number(clean.slice(0, -1)) * 1000;
        return Number(clean);
      };
      const firstVal = m[2] ? parseNum(m[2]) : NaN;
      const secondVal = m[3] ? parseNum(m[3]) : NaN;
      if (!Number.isNaN(firstVal) && firstVal > 0) {
        stipendMin = firstVal;
        stipendMax = !Number.isNaN(secondVal) ? secondVal : firstVal;
        paidStatus = OpportunityPaidStatus.PAID;
      }
    } else if (/\bpaid\s+internship\b/i.test(lower)) {
      paidStatus = OpportunityPaidStatus.PAID;
      stipendText = 'Paid (amount not specified)';
    }
  }

  // Work mode
  let workMode: WorkMode | null = overrides.workMode ?? null;
  if (!workMode) {
    if (/\bremote\b|\bwork from home\b|\bwfh\b/i.test(lower)) workMode = WorkMode.REMOTE;
    else if (/\bhybrid\b/i.test(lower)) workMode = WorkMode.HYBRID;
    else if (/\bon[-\s]?site\b|\bin[-\s]?office\b/i.test(lower)) workMode = WorkMode.ONSITE;
  }

  // Location
  let location: string | null = overrides.location ?? null;
  if (!location) {
    const locMatch = text.match(/(?:location|city)\s*[:\-]\s*([^\n|]{2,50})/i);
    if (locMatch?.[1]) location = locMatch[1].trim();
  }

  // Experience
  let experienceRequired: string | null = null;
  let minExperienceMonths: number | null = null;
  if (/\bfreshers?\b|\bno\s+prior\s+experience\b|\b0[-\s]+(?:years?|months?)\b/i.test(lower)) {
    experienceRequired = '0 years / Fresher';
    minExperienceMonths = 0;
  } else {
    const expYearMatch = text.match(/(\d+)\s*\+?\s*years?\s*(?:of\s+)?(?:experience|exp)/i);
    const expMonthMatch = text.match(/(\d+)\s*\+?\s*months?\s*(?:of\s+)?(?:internship|experience)/i);
    if (expMonthMatch) {
      experienceRequired = expMonthMatch[0].trim();
      minExperienceMonths = Number(expMonthMatch[1]);
    } else if (expYearMatch) {
      experienceRequired = expYearMatch[0].trim();
      minExperienceMonths = Number(expYearMatch[1]) * 12;
    }
  }

  const jobType: JobType =
    overrides.jobType ||
    (/\binternship\b|\bintern\b/i.test(lower) ? JobType.INTERNSHIP : JobType.FULL_TIME);

  const { requiredSkills, preferredSkills } = extractSkillsFromText(text);

  return {
    company: company || 'Unspecified Company',
    role: role || 'Unspecified Role',
    sourceType: overrides.sourceType || 'PASTED',
    applicationUrl: overrides.applicationUrl ?? null,
    rawDescription: text || null,
    jobType,
    allowedDegrees: overrides.allowedDegrees?.length ? overrides.allowedDegrees : allowedDegrees,
    allowedBranches: overrides.allowedBranches?.length ? overrides.allowedBranches : allowedBranches,
    allowedGradYears: overrides.allowedGradYears?.length ? overrides.allowedGradYears : allowedGradYears,
    minCgpa: overrides.minCgpa ?? minCgpa,
    maxBacklogsAllowed: overrides.maxBacklogsAllowed ?? maxBacklogsAllowed,
    requiredSkills: overrides.requiredSkills?.length ? overrides.requiredSkills : requiredSkills,
    preferredSkills: overrides.preferredSkills?.length ? overrides.preferredSkills : preferredSkills,
    experienceRequired: overrides.experienceRequired ?? experienceRequired,
    minExperienceMonths: overrides.minExperienceMonths ?? minExperienceMonths,
    internshipDuration: overrides.internshipDuration ?? internshipDuration,
    durationMonths: overrides.durationMonths ?? durationMonths,
    stipendText: overrides.stipendText ?? stipendText,
    stipendMin: overrides.stipendMin ?? stipendMin,
    stipendMax: overrides.stipendMax ?? stipendMax,
    currency: overrides.currency || currency,
    paidStatus: overrides.paidStatus || paidStatus,
    location,
    workMode,
    deadline: overrides.deadline ?? null,
  };
}

export async function extractOpportunityDetails(params: {
  rawDescription?: string;
  applicationUrl?: string;
  sourceType?: string;
  useAi?: boolean;
  overrides?: Partial<ParsedOpportunityInput>;
}): Promise<{ extracted: ParsedOpportunityInput; warnings: string[]; modelUsed?: string }> {
  const warnings: string[] = [];
  let textToParse = (params.rawDescription || '').trim();

  if (!textToParse && params.applicationUrl) {
    const fetched = await fetchOpportunityUrlText(params.applicationUrl);
    if (fetched.text) {
      textToParse = fetched.text;
    } else if (fetched.warning) {
      warnings.push(fetched.warning);
    }
  }

  const baseline = parseOpportunityTextWithHeuristics(textToParse, {
    ...params.overrides,
    sourceType: params.sourceType || (params.applicationUrl ? 'URL' : 'PASTED'),
    applicationUrl: params.applicationUrl || params.overrides?.applicationUrl || null,
  });

  const { apiKey } = getGeminiConfig();
  if (params.useAi !== false && apiKey && textToParse.length >= 40) {
    try {
      const prompt = `Extract ONLY explicitly stated eligibility and role requirements from the job/internship text below.
CRITICAL: If a field is NOT explicitly written in the text, return null or [] — NEVER guess or invent requirements.
Return valid JSON matching:
{
  "company": string | null,
  "role": string | null,
  "jobType": "INTERNSHIP" | "FULL_TIME" | "PART_TIME" | "CONTRACT" | "FREELANCE" | null,
  "allowedDegrees": string[],
  "allowedBranches": string[],
  "allowedGradYears": number[],
  "minCgpa": number | null,
  "maxBacklogsAllowed": number | null,
  "requiredSkills": string[],
  "preferredSkills": string[],
  "experienceRequired": string | null,
  "minExperienceMonths": number | null,
  "internshipDuration": string | null,
  "durationMonths": number | null,
  "stipendText": string | null,
  "stipendMin": number | null,
  "stipendMax": number | null,
  "currency": string | null,
  "paidStatus": "PAID" | "UNPAID" | "STIPEND_UNKNOWN",
  "location": string | null,
  "workMode": "REMOTE" | "HYBRID" | "ONSITE" | null,
  "deadline": string | null (ISO YYYY-MM-DD if stated)
}

TEXT:
${textToParse.slice(0, 10000)}`;

      const { text: raw, modelUsed } = await callGemini(prompt);
      const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const ai = JSON.parse(cleaned) as Partial<ParsedOpportunityInput>;

      const merged: ParsedOpportunityInput = {
        ...baseline,
        company: params.overrides?.company || ai.company || baseline.company,
        role: params.overrides?.role || ai.role || baseline.role,
        jobType: params.overrides?.jobType || ai.jobType || baseline.jobType,
        allowedDegrees: params.overrides?.allowedDegrees?.length
          ? params.overrides.allowedDegrees
          : ai.allowedDegrees?.length
            ? ai.allowedDegrees
            : baseline.allowedDegrees,
        allowedBranches: params.overrides?.allowedBranches?.length
          ? params.overrides.allowedBranches
          : ai.allowedBranches?.length
            ? ai.allowedBranches
            : baseline.allowedBranches,
        allowedGradYears: params.overrides?.allowedGradYears?.length
          ? params.overrides.allowedGradYears
          : ai.allowedGradYears?.length
            ? ai.allowedGradYears.filter((y) => Number.isInteger(y))
            : baseline.allowedGradYears,
        minCgpa: params.overrides?.minCgpa ?? (typeof ai.minCgpa === 'number' ? ai.minCgpa : baseline.minCgpa),
        maxBacklogsAllowed:
          params.overrides?.maxBacklogsAllowed ??
          (typeof ai.maxBacklogsAllowed === 'number' ? ai.maxBacklogsAllowed : baseline.maxBacklogsAllowed),
        requiredSkills: params.overrides?.requiredSkills?.length
          ? params.overrides.requiredSkills
          : ai.requiredSkills?.length
            ? ai.requiredSkills
            : baseline.requiredSkills,
        preferredSkills: params.overrides?.preferredSkills?.length
          ? params.overrides.preferredSkills
          : ai.preferredSkills?.length
            ? ai.preferredSkills
            : baseline.preferredSkills,
        experienceRequired: params.overrides?.experienceRequired ?? ai.experienceRequired ?? baseline.experienceRequired,
        minExperienceMonths:
          params.overrides?.minExperienceMonths ??
          (typeof ai.minExperienceMonths === 'number' ? ai.minExperienceMonths : baseline.minExperienceMonths),
        internshipDuration: params.overrides?.internshipDuration ?? ai.internshipDuration ?? baseline.internshipDuration,
        durationMonths:
          params.overrides?.durationMonths ??
          (typeof ai.durationMonths === 'number' ? ai.durationMonths : baseline.durationMonths),
        stipendText: params.overrides?.stipendText ?? ai.stipendText ?? baseline.stipendText,
        stipendMin:
          params.overrides?.stipendMin ??
          (typeof ai.stipendMin === 'number' ? ai.stipendMin : baseline.stipendMin),
        stipendMax:
          params.overrides?.stipendMax ??
          (typeof ai.stipendMax === 'number' ? ai.stipendMax : baseline.stipendMax),
        currency: params.overrides?.currency || ai.currency || baseline.currency,
        paidStatus:
          params.overrides?.paidStatus ||
          (ai.paidStatus && ['PAID', 'UNPAID', 'STIPEND_UNKNOWN'].includes(ai.paidStatus)
            ? ai.paidStatus
            : baseline.paidStatus),
        location: params.overrides?.location ?? ai.location ?? baseline.location,
        workMode: params.overrides?.workMode ?? ai.workMode ?? baseline.workMode,
        deadline: params.overrides?.deadline ?? ai.deadline ?? baseline.deadline,
      };
      return { extracted: merged, warnings, modelUsed };
    } catch {
      // Fallback safely to deterministic extraction when AI is unavailable or unparseable
      return { extracted: baseline, warnings };
    }
  }

  return { extracted: baseline, warnings };
}

function collectStudentSkills(profile: StudentProfile): Set<string> {
  const skillSet = new Set<string>();
  for (const s of profile.technicalSkills || []) {
    if (s.trim()) skillSet.add(normalizeSkill(s));
  }
  for (const cert of profile.certifications || []) {
    for (const s of extractSkillsFromText(cert).requiredSkills) {
      skillSet.add(normalizeSkill(s));
    }
  }
  if (Array.isArray(profile.projects)) {
    for (const proj of profile.projects as Array<{ title?: string; description?: string; techStack?: string[] | string }>) {
      if (Array.isArray(proj?.techStack)) {
        proj.techStack.forEach((t) => skillSet.add(normalizeSkill(String(t))));
      } else if (typeof proj?.techStack === 'string') {
        proj.techStack.split(',').forEach((t) => t.trim() && skillSet.add(normalizeSkill(t)));
      }
      if (proj?.description) {
        extractSkillsFromText(proj.description).requiredSkills.forEach((s) => skillSet.add(normalizeSkill(s)));
      }
    }
  }
  return skillSet;
}

function computeTotalInternshipMonths(profile: StudentProfile): number {
  if (!Array.isArray(profile.internshipExperience)) return 0;
  let total = 0;
  for (const item of profile.internshipExperience as Array<{ durationMonths?: number | string }>) {
    const val = Number(item?.durationMonths);
    if (!Number.isNaN(val) && val > 0) total += val;
  }
  return total;
}

export function evaluateEligibility(
  profile: StudentProfile,
  opportunity: {
    company: string;
    role: string;
    allowedDegrees?: string[];
    allowedBranches?: string[];
    allowedGradYears?: number[];
    minCgpa?: number | null;
    maxBacklogsAllowed?: number | null;
    requiredSkills?: string[];
    preferredSkills?: string[];
    experienceRequired?: string | null;
    minExperienceMonths?: number | null;
    stipendText?: string | null;
    stipendMin?: number | null;
    stipendMax?: number | null;
    currency?: string;
    paidStatus?: OpportunityPaidStatus;
    workMode?: WorkMode | null;
  }
): EligibilityEvaluationResult {
  const mandatoryRows: EligibilityRequirementRow[] = [];
  const preferredRows: EligibilityRequirementRow[] = [];
  const failedRequirements: string[] = [];
  const verificationNeededItems: string[] = [];
  const recommendedImprovements: string[] = [];

  // 1. Degree Compatibility (Mandatory)
  const reqDegrees = opportunity.allowedDegrees || [];
  let degreeCompatible: CompatibilityState = 'UNKNOWN';
  if (reqDegrees.length === 0 || reqDegrees.some((d) => /any/i.test(d))) {
    if (reqDegrees.some((d) => /any/i.test(d))) {
      degreeCompatible = 'MATCH';
      mandatoryRows.push({
        criterion: 'Degree',
        category: 'MANDATORY',
        status: 'MATCH',
        requiredValue: 'Any Graduate Degree',
        studentValue: profile.degree || 'Not specified',
        detail: 'Open to all degree programs.',
      });
    } else {
      degreeCompatible = profile.degree ? 'UNKNOWN' : 'UNKNOWN';
      verificationNeededItems.push('Opportunity did not specify required degree.');
      mandatoryRows.push({
        criterion: 'Degree',
        category: 'MANDATORY',
        status: 'UNKNOWN',
        requiredValue: 'Not specified in listing',
        studentValue: profile.degree || 'Missing in profile',
        detail: 'Verify eligible degree requirements in official posting.',
      });
    }
  } else if (!profile.degree) {
    degreeCompatible = 'UNKNOWN';
    verificationNeededItems.push(`Profile is missing your degree (required: ${reqDegrees.join(', ')}).`);
    mandatoryRows.push({
      criterion: 'Degree',
      category: 'MANDATORY',
      status: 'UNKNOWN',
      requiredValue: reqDegrees.join(', '),
      studentValue: 'Missing in profile',
      detail: 'Add your degree in Student Profile to verify eligibility.',
    });
  } else {
    const studentDeg = canonicalDegree(profile.degree);
    const matched = reqDegrees.some((d) => canonicalDegree(d) === studentDeg);
    degreeCompatible = matched ? 'MATCH' : 'MISMATCH';
    if (!matched) {
      failedRequirements.push(`Degree requirement: requires ${reqDegrees.join(' / ')}, profile has ${profile.degree}`);
    }
    mandatoryRows.push({
      criterion: 'Degree',
      category: 'MANDATORY',
      status: degreeCompatible,
      requiredValue: reqDegrees.join(', '),
      studentValue: profile.degree,
      detail: matched ? 'Your degree meets the requirement.' : 'Degree does not match listed eligible degrees.',
    });
  }

  // 2. Branch Compatibility (Mandatory if specified)
  const reqBranches = opportunity.allowedBranches || [];
  let branchCompatible: CompatibilityState = 'UNKNOWN';
  if (reqBranches.length === 0) {
    branchCompatible = 'MATCH'; // branch unrestricted if only degree or nothing restricted, unless unclear
    if (reqDegrees.length === 0) branchCompatible = 'UNKNOWN';
  } else if (!profile.branch) {
    branchCompatible = 'UNKNOWN';
    verificationNeededItems.push(`Profile is missing your branch/specialization (eligible: ${reqBranches.join(', ')}).`);
    mandatoryRows.push({
      criterion: 'Branch / Specialization',
      category: 'MANDATORY',
      status: 'UNKNOWN',
      requiredValue: reqBranches.join(', '),
      studentValue: 'Missing in profile',
      detail: 'Add your branch in Student Profile to verify branch eligibility.',
    });
  } else {
    const studentBranch = canonicalBranch(profile.branch);
    const matched = reqBranches.some((b) => canonicalBranch(b) === studentBranch || /all|any/i.test(b));
    branchCompatible = matched ? 'MATCH' : 'MISMATCH';
    if (!matched) {
      failedRequirements.push(`Branch restriction: requires ${reqBranches.join(' / ')}, profile has ${profile.branch}`);
    }
    mandatoryRows.push({
      criterion: 'Branch / Specialization',
      category: 'MANDATORY',
      status: branchCompatible,
      requiredValue: reqBranches.join(', '),
      studentValue: profile.branch,
      detail: matched ? 'Your branch is eligible.' : 'Branch does not match eligible branches.',
    });
  }

  // 3. Graduation Year Compatibility (Mandatory)
  const reqYears = opportunity.allowedGradYears || [];
  let gradYearCompatible: CompatibilityState = 'UNKNOWN';
  if (reqYears.length === 0) {
    gradYearCompatible = 'UNKNOWN';
    verificationNeededItems.push('Graduation year requirement not stated in opportunity.');
    mandatoryRows.push({
      criterion: 'Graduation Year',
      category: 'MANDATORY',
      status: 'UNKNOWN',
      requiredValue: 'Not specified',
      studentValue: profile.graduationYear ? String(profile.graduationYear) : 'Missing in profile',
      detail: 'Verify eligible passing-out batch in posting.',
    });
  } else if (!profile.graduationYear) {
    gradYearCompatible = 'UNKNOWN';
    verificationNeededItems.push(`Profile is missing graduation year (eligible batches: ${reqYears.join(', ')}).`);
    mandatoryRows.push({
      criterion: 'Graduation Year',
      category: 'MANDATORY',
      status: 'UNKNOWN',
      requiredValue: reqYears.join(', '),
      studentValue: 'Missing in profile',
      detail: 'Add graduation year in Student Profile.',
    });
  } else {
    const matched = reqYears.includes(profile.graduationYear);
    gradYearCompatible = matched ? 'MATCH' : 'MISMATCH';
    if (!matched) {
      failedRequirements.push(`Graduation batch mismatch: requires ${reqYears.join(' / ')}, profile is ${profile.graduationYear}`);
    }
    mandatoryRows.push({
      criterion: 'Graduation Year',
      category: 'MANDATORY',
      status: gradYearCompatible,
      requiredValue: reqYears.join(', '),
      studentValue: String(profile.graduationYear),
      detail: matched ? 'Graduation batch is eligible.' : 'Your graduation year is outside the eligible batch.',
    });
  }

  // 4. CGPA Compatibility (Mandatory)
  let cgpaCompatible: CompatibilityState = 'UNKNOWN';
  const normalizedStudentCgpa =
    profile.cgpa !== null && profile.cgpa !== undefined
      ? profile.cgpaScale && profile.cgpaScale !== 10
        ? Number(((profile.cgpa / profile.cgpaScale) * 10).toFixed(2))
        : profile.cgpa
      : null;

  if (opportunity.minCgpa === null || opportunity.minCgpa === undefined) {
    cgpaCompatible = 'UNKNOWN';
    verificationNeededItems.push('Minimum CGPA cutoff is not specified in this opportunity.');
    mandatoryRows.push({
      criterion: 'Minimum CGPA',
      category: 'MANDATORY',
      status: 'UNKNOWN',
      requiredValue: 'Not specified',
      studentValue: normalizedStudentCgpa !== null ? `${normalizedStudentCgpa} / 10` : 'Missing in profile',
      detail: 'No explicit CGPA cutoff detected; confirm whether a cutoff applies.',
    });
  } else if (normalizedStudentCgpa === null) {
    cgpaCompatible = 'UNKNOWN';
    verificationNeededItems.push(`Profile is missing current CGPA (minimum required: ${opportunity.minCgpa}).`);
    mandatoryRows.push({
      criterion: 'Minimum CGPA',
      category: 'MANDATORY',
      status: 'UNKNOWN',
      requiredValue: `${opportunity.minCgpa}+`,
      studentValue: 'Missing in profile',
      detail: 'Add your CGPA in Student Profile to check cutoff compliance.',
    });
  } else {
    const matched = normalizedStudentCgpa >= opportunity.minCgpa;
    cgpaCompatible = matched ? 'MATCH' : 'MISMATCH';
    if (!matched) {
      failedRequirements.push(`CGPA cutoff not met: requires ${opportunity.minCgpa}, profile has ${normalizedStudentCgpa}`);
      recommendedImprovements.push(
        `Your CGPA (${normalizedStudentCgpa}) is below the ${opportunity.minCgpa} cutoff; focus on roles without strict CGPA gates or improve academic standing.`
      );
    }
    mandatoryRows.push({
      criterion: 'Minimum CGPA',
      category: 'MANDATORY',
      status: cgpaCompatible,
      requiredValue: `${opportunity.minCgpa}+`,
      studentValue: `${normalizedStudentCgpa}`,
      detail: matched ? 'CGPA satisfies minimum requirement.' : 'CGPA is below the required threshold.',
    });
  }

  // 5. Backlog Compatibility (Mandatory)
  let backlogCompatible: CompatibilityState = 'UNKNOWN';
  if (opportunity.maxBacklogsAllowed === null || opportunity.maxBacklogsAllowed === undefined) {
    backlogCompatible = 'UNKNOWN';
    mandatoryRows.push({
      criterion: 'Backlog Policy',
      category: 'MANDATORY',
      status: 'UNKNOWN',
      requiredValue: 'Not specified',
      studentValue: `${profile.activeBacklogs} active backlogs`,
      detail: 'Backlog restriction was not specified in the listing.',
    });
  } else {
    const matched = profile.activeBacklogs <= opportunity.maxBacklogsAllowed;
    backlogCompatible = matched ? 'MATCH' : 'MISMATCH';
    if (!matched) {
      failedRequirements.push(
        `Backlog criteria failed: maximum ${opportunity.maxBacklogsAllowed} allowed, profile has ${profile.activeBacklogs} active`
      );
      recommendedImprovements.push('Clear active backlogs to unlock roles enforcing a strict zero-backlog policy.');
    }
    mandatoryRows.push({
      criterion: 'Backlog Policy',
      category: 'MANDATORY',
      status: backlogCompatible,
      requiredValue: `<= ${opportunity.maxBacklogsAllowed} active`,
      studentValue: `${profile.activeBacklogs} active`,
      detail: matched ? 'Meets backlog policy.' : 'Active backlogs exceed maximum allowed.',
    });
  }

  // 6. Experience Compatibility (Mandatory)
  const studentExpMonths = computeTotalInternshipMonths(profile);
  let experienceCompatible: CompatibilityState = 'MATCH';
  if (opportunity.minExperienceMonths !== null && opportunity.minExperienceMonths !== undefined && opportunity.minExperienceMonths > 0) {
    const matched = studentExpMonths >= opportunity.minExperienceMonths;
    experienceCompatible = matched ? 'MATCH' : 'MISMATCH';
    if (!matched) {
      failedRequirements.push(
        `Experience requirement: requires ${opportunity.minExperienceMonths} months, profile logs ${studentExpMonths} months`
      );
      recommendedImprovements.push('Gain hands-on internship or open-source project experience to meet experience thresholds.');
    }
    mandatoryRows.push({
      criterion: 'Prior Experience',
      category: 'MANDATORY',
      status: experienceCompatible,
      requiredValue: opportunity.experienceRequired || `${opportunity.minExperienceMonths}+ months`,
      studentValue: `${studentExpMonths} months logged`,
      detail: matched ? 'Prior experience meets requirement.' : 'Logged internship duration is below requirement.',
    });
  } else {
    mandatoryRows.push({
      criterion: 'Prior Experience',
      category: 'MANDATORY',
      status: 'MATCH',
      requiredValue: opportunity.experienceRequired || '0 years / Fresher eligible',
      studentValue: `${studentExpMonths} months logged`,
      detail: 'No prior experience barrier.',
    });
  }

  // 7. Required Skills vs Preferred Skills
  const studentSkillSet = collectStudentSkills(profile);
  const reqSkills = opportunity.requiredSkills || [];
  const prefSkills = opportunity.preferredSkills || [];

  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];
  for (const skill of reqSkills) {
    if (studentSkillSet.has(normalizeSkill(skill))) {
      matchedSkills.push(skill);
    } else {
      missingSkills.push(skill);
    }
  }

  const matchedPreferred: string[] = [];
  const missingPreferredSkills: string[] = [];
  for (const skill of prefSkills) {
    if (studentSkillSet.has(normalizeSkill(skill))) {
      matchedPreferred.push(skill);
    } else {
      missingPreferredSkills.push(skill);
    }
  }

  let skillsMatchPercent = 100;
  if (reqSkills.length > 0) {
    skillsMatchPercent = Math.round((matchedSkills.length / reqSkills.length) * 100);
  } else if (prefSkills.length > 0) {
    skillsMatchPercent = Math.round((matchedPreferred.length / prefSkills.length) * 100);
  } else {
    skillsMatchPercent = 0;
    verificationNeededItems.push('No explicit technical skills detected in the job description.');
  }

  if (reqSkills.length > 0 && skillsMatchPercent < 50) {
    failedRequirements.push(
      `Mandatory skill gap: matched ${matchedSkills.length}/${reqSkills.length} required skills (${skillsMatchPercent}%)`
    );
  }
  if (missingSkills.length > 0) {
    recommendedImprovements.push(`Build proficiency and portfolio proof in missing required skills: ${missingSkills.join(', ')}.`);
  }
  if (missingPreferredSkills.length > 0) {
    recommendedImprovements.push(`Strengthen competitiveness with preferred skills: ${missingPreferredSkills.join(', ')}.`);
  }

  mandatoryRows.push({
    criterion: 'Mandatory Skills',
    category: 'MANDATORY',
    status: reqSkills.length === 0 ? 'UNKNOWN' : skillsMatchPercent >= 50 ? 'MATCH' : 'MISMATCH',
    requiredValue: reqSkills.length > 0 ? reqSkills.join(', ') : 'Not specified',
    studentValue: matchedSkills.length > 0 ? matchedSkills.join(', ') : 'None matched',
    detail:
      reqSkills.length > 0
        ? `${matchedSkills.length} of ${reqSkills.length} required skills matched (${skillsMatchPercent}%).`
        : 'Skills not explicitly listed; manual review recommended.',
  });

  // 8. Preferred Requirements Section
  preferredRows.push({
    criterion: 'Preferred Skills',
    category: 'PREFERRED',
    status: prefSkills.length === 0 ? 'UNKNOWN' : missingPreferredSkills.length === 0 ? 'MATCH' : 'MISMATCH',
    requiredValue: prefSkills.length > 0 ? prefSkills.join(', ') : 'None listed',
    studentValue: matchedPreferred.length > 0 ? matchedPreferred.join(', ') : 'None matched',
    detail:
      prefSkills.length > 0
        ? `Matched ${matchedPreferred.length}/${prefSkills.length} preferred skills (bonus, not mandatory).`
        : 'No separate preferred skills listed.',
  });

  const paidClassification = opportunity.paidStatus || OpportunityPaidStatus.STIPEND_UNKNOWN;
  const stipendMatchesPref =
    paidClassification === OpportunityPaidStatus.UNPAID && profile.paidInternshipOnly
      ? 'MISMATCH'
      : paidClassification === OpportunityPaidStatus.PAID
        ? profile.minExpectedStipend && opportunity.stipendMax && opportunity.stipendMax < profile.minExpectedStipend
          ? 'MISMATCH'
          : 'MATCH'
        : 'UNKNOWN';

  preferredRows.push({
    criterion: 'Compensation / Paid Preference',
    category: 'PREFERRED',
    status: stipendMatchesPref,
    requiredValue: opportunity.stipendText || paidClassification,
    studentValue: profile.paidInternshipOnly
      ? `Paid preferred${profile.minExpectedStipend ? ` (>= ${profile.minExpectedStipend} ${profile.stipendCurrency})` : ''}`
      : 'Open to paid or unpaid',
    detail:
      paidClassification === OpportunityPaidStatus.PAID
        ? 'Confirmed paid opportunity.'
        : paidClassification === OpportunityPaidStatus.UNPAID
          ? profile.paidInternshipOnly
            ? 'Unpaid listing conflicts with your paid-internship preference.'
            : 'Unpaid opportunity.'
          : 'Stipend/paid status not specified in listing.',
  });

  if (profile.preferredWorkMode || opportunity.workMode) {
    const modeMatch: CompatibilityState =
      !opportunity.workMode || !profile.preferredWorkMode
        ? 'UNKNOWN'
        : opportunity.workMode === profile.preferredWorkMode
          ? 'MATCH'
          : 'MISMATCH';
    preferredRows.push({
      criterion: 'Work Mode Preference',
      category: 'PREFERRED',
      status: modeMatch,
      requiredValue: opportunity.workMode || 'Unspecified',
      studentValue: profile.preferredWorkMode || 'Flexible',
      detail:
        modeMatch === 'MATCH'
          ? 'Matches your preferred work mode.'
          : modeMatch === 'MISMATCH'
            ? 'Differs from your preferred work mode (non-blocking preference).'
            : 'Work mode preference comparison incomplete.',
    });
  }

  // Final Verdict — NEVER mark eligible purely from skills; require mandatory gates
  let verdict: EligibilityVerdict;
  const hardGateFailed =
    degreeCompatible === 'MISMATCH' ||
    branchCompatible === 'MISMATCH' ||
    gradYearCompatible === 'MISMATCH' ||
    cgpaCompatible === 'MISMATCH' ||
    backlogCompatible === 'MISMATCH' ||
    experienceCompatible === 'MISMATCH' ||
    (reqSkills.length > 0 && skillsMatchPercent < 50);

  const essentialUnknown =
    (reqDegrees.length > 0 && degreeCompatible === 'UNKNOWN') ||
    (reqYears.length > 0 && gradYearCompatible === 'UNKNOWN') ||
    (opportunity.minCgpa !== null && opportunity.minCgpa !== undefined && cgpaCompatible === 'UNKNOWN') ||
    (reqDegrees.length === 0 &&
      reqYears.length === 0 &&
      opportunity.minCgpa == null &&
      reqSkills.length === 0);

  if (hardGateFailed) {
    verdict = EligibilityVerdict.NOT_ELIGIBLE;
  } else if (essentialUnknown || verificationNeededItems.length >= 3) {
    verdict = EligibilityVerdict.NEEDS_VERIFICATION;
  } else {
    verdict = EligibilityVerdict.ELIGIBLE;
  }

  // Weighted score calculation
  const gateScore = (state: CompatibilityState, weight: number) =>
    state === 'MATCH' ? weight : state === 'UNKNOWN' ? weight * 0.5 : 0;

  let rawScore =
    gateScore(degreeCompatible, 15) +
    gateScore(branchCompatible, 10) +
    gateScore(gradYearCompatible, 15) +
    gateScore(cgpaCompatible, 15) +
    gateScore(backlogCompatible, 10) +
    gateScore(experienceCompatible, 10) +
    (reqSkills.length > 0 ? (skillsMatchPercent / 100) * 25 : 12.5);

  let overallScore = Math.max(0, Math.min(100, Math.round(rawScore)));
  // Cap score if mandatory eligibility gate failed so high skills alone never mimic full eligibility
  if (verdict === EligibilityVerdict.NOT_ELIGIBLE && overallScore > 54) {
    overallScore = 54;
  }

  const summary =
    verdict === EligibilityVerdict.ELIGIBLE
      ? `Meets mandatory eligibility requirements for ${opportunity.role} at ${opportunity.company} (${overallScore}% compatibility).`
      : verdict === EligibilityVerdict.NOT_ELIGIBLE
        ? `Not eligible for ${opportunity.role} at ${opportunity.company}: ${failedRequirements[0] || 'mandatory requirement mismatch'}.`
        : `Needs manual verification for ${opportunity.role} at ${opportunity.company}: missing required criteria or profile fields.`;

  return {
    overallScore,
    verdict,
    degreeCompatible,
    branchCompatible,
    gradYearCompatible,
    cgpaCompatible,
    skillsMatchPercent,
    experienceCompatible,
    backlogCompatible,
    paidClassification,
    matchedSkills,
    missingSkills,
    missingPreferredSkills,
    failedRequirements,
    verificationNeededItems,
    recommendedImprovements:
      recommendedImprovements.length > 0
        ? recommendedImprovements
        : ['Profile aligns well with stated requirements; review submission deadlines before applying.'],
    breakdown: {
      mandatory: mandatoryRows,
      preferred: preferredRows,
      summary,
    },
  };
}
