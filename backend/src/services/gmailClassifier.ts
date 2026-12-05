import { DetectionConfidence, JobType, WorkMode } from '@prisma/client';

export type DetectedEventType =
  | 'APPLIED'
  | 'ASSESSMENT'
  | 'SHORTLISTED'
  | 'INTERVIEW'
  | 'OFFER'
  | 'REJECTED'
  | 'AMBIGUOUS'
  | 'IGNORED';

export interface RawEmailInput {
  gmailMessageId: string;
  threadId?: string | null;
  from: string;
  subject: string;
  bodyText: string;
  snippet?: string | null;
  receivedAt: Date;
  listUnsubscribe?: string | null;
}

export interface ExtractedApplicationInfo {
  companyName: string | null;
  jobTitle: string | null;
  jobDescription: string | null;
  applicationSource: string | null;
  applicationDate: string | null;
  confirmationTime: string | null;
  emailReceivedAt: string;
  senderEmail: string;
  emailSubject: string;
  jobPostingUrl: string | null;
  applicationReferenceId: string | null;
  jobLocation: string | null;
  workMode: WorkMode | null;
  jobType: JobType | null;
  stipendOrSalary: string | null;
  currentStatus: string;
  assessmentDeadline: string | null;
  interviewDate: string | null;
}

export interface ClassificationResult {
  eventType: DetectedEventType;
  confidence: DetectionConfidence;
  confidenceScore: number;
  reason: string;
  extracted: ExtractedApplicationInfo;
}

const PROMO_PATTERNS = [
  /jobs? you might like/i,
  /recommended jobs/i,
  /new jobs matching/i,
  /top job picks/i,
  /weekly job alert/i,
  /daily job alert/i,
  /jobs for you/i,
  /career newsletter/i,
  /hiring digest/i,
  /people also viewed/i,
  /boost your profile/i,
  /upgrade to premium/i,
  /webinar invitation/i,
  /apply now to \d+ jobs/i,
];

const SOURCE_DOMAIN_MAP: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /linkedin\.com/i, label: 'LinkedIn' },
  { pattern: /naukri\.com/i, label: 'Naukri' },
  { pattern: /internshala\.com/i, label: 'Internshala' },
  { pattern: /unstop\.com/i, label: 'Unstop' },
  { pattern: /indeed\.com/i, label: 'Indeed' },
  { pattern: /wellfound\.com|angel\.co/i, label: 'Wellfound' },
  { pattern: /greenhouse\.io/i, label: 'Greenhouse' },
  { pattern: /lever\.co/i, label: 'Lever' },
  { pattern: /myworkdayjobs\.com|workday\.com/i, label: 'Workday' },
  { pattern: /ashbyhq\.com/i, label: 'Ashby' },
  { pattern: /smartrecruiters\.com/i, label: 'SmartRecruiters' },
  { pattern: /icims\.com/i, label: 'iCIMS' },
  { pattern: /superset\.com|pod\.ai|\.edu/i, label: 'University Placement Portal' },
];

function extractEmailAddress(fromHeader: string): string {
  const match = fromHeader.match(/<([^>]+)>/);
  if (match?.[1]) return match[1].trim().toLowerCase();
  const simple = fromHeader.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return simple ? simple[0].toLowerCase() : fromHeader.trim().toLowerCase();
}

function extractDisplayName(fromHeader: string): string | null {
  const match = fromHeader.match(/^"?([^"<]+)"?\s*</);
  if (!match?.[1]) return null;
  const cleaned = match[1]
    .replace(/\b(careers|recruiting|talent|jobs|no-?reply|notifications|team|hr|hiring)\b/gi, '')
    .replace(/via\s+.+$/i, '')
    .trim();
  return cleaned.length >= 2 ? cleaned : null;
}

function detectSource(senderEmail: string, subject: string, body: string): string | null {
  const combined = `${senderEmail} ${subject} ${body.slice(0, 600)}`;
  for (const item of SOURCE_DOMAIN_MAP) {
    if (item.pattern.test(combined)) return item.label;
  }
  if (/careers@|jobs@|talent@|recruiting@/i.test(senderEmail)) {
    return 'Company Careers Portal';
  }
  return null;
}

function cleanEntity(val?: string | null): string | null {
  if (!val) return null;
  const cleaned = val
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[-:,\s]+|[-:.,\s]+$/g, '')
    .trim();
  if (cleaned.length < 2 || cleaned.length > 100) return null;
  if (/^(your|our|the|this|position|role|company|team|application)$/i.test(cleaned)) return null;
  return cleaned;
}

function extractCompanyAndRole(
  subject: string,
  body: string,
  fromHeader: string,
  senderEmail: string
): { companyName: string | null; jobTitle: string | null } {
  let companyName: string | null = null;
  let jobTitle: string | null = null;

  const text = `${subject}\n${body}`;

  // Pattern 1: "application for <Role> at <Company>" or "applied for <Role> at <Company>"
  const roleAtCompanyPatterns = [
    /(?:application(?:\s+(?:submitted|received|confirmed|sent|update))?|applied|applying|considering you|interview|assessment|offer|shortlisted)\s+(?:for|to)\s+(?:the\s+)?([A-Z0-9][^.!?\n]{2,70}?)\s+(?:at|with|@)\s+([A-Z][A-Za-z0-9&.,' -]{1,50}?)(?=\s+(?:has been|was|is|successfully|on|via|through|today|yesterday)\b|\s*[.!?\n(,]|$)/i,
    /([A-Z0-9][^.!?\n]{2,60}?)\s+at\s+([A-Z][A-Za-z0-9&.,' -]{1,50}?)\s*[-–|:]\s*(?:application|interview|assessment|thank you|confirmation)/i,
    /your application to\s+([A-Z][A-Za-z0-9&.,' -]{1,50}?)\s+for\s+(?:the\s+)?([^.!?\n]{2,70}?)(?:\s+role|\s+position|[.!?\n]|$)/i,
  ];

  for (let i = 0; i < roleAtCompanyPatterns.length; i++) {
    const m = text.match(roleAtCompanyPatterns[i]);
    if (m) {
      if (i === 2) {
        companyName = cleanEntity(m[1]);
        jobTitle = cleanEntity(m[2]);
      } else {
        jobTitle = cleanEntity(m[1]);
        companyName = cleanEntity(m[2]);
      }
      if (companyName && jobTitle) break;
    }
  }

  // Pattern 2: "Thank you for applying to <Company>" / "received your application at <Company>"
  if (!companyName) {
    const compMatches = [
      /(?:thank you for applying to|thanks for applying to|application (?:submitted|received) (?:to|at)|welcome to|interview with|offer from)\s+([A-Z][A-Za-z0-9&.,' -]{1,50}?)(?:\s+for|\s*[.!?\n,-]|$)/i,
      /([A-Z][A-Za-z0-9&.,' -]{1,45})\s+(?:talent acquisition|recruiting|hiring|careers)\s+team/i,
    ];
    for (const pat of compMatches) {
      const m = text.match(pat);
      if (m?.[1]) {
        companyName = cleanEntity(m[1]);
        if (companyName) break;
      }
    }
  }

  // Pattern 3: explicit labels "Role:" / "Position:" / "Job Title:" / "Company:"
  if (!jobTitle) {
    const roleLabel = text.match(/(?:job title|position|role|opportunity)\s*:\s*([^\n\r|]{2,80})/i);
    if (roleLabel?.[1]) jobTitle = cleanEntity(roleLabel[1]);
  }
  if (!companyName) {
    const compLabel = text.match(/(?:company|organization|employer)\s*:\s*([^\n\r|]{2,60})/i);
    if (compLabel?.[1]) companyName = cleanEntity(compLabel[1]);
  }

  // Pattern 4: Fallback company from display name or non-aggregator sender domain
  if (!companyName) {
    const display = extractDisplayName(fromHeader);
    if (display && !/linkedin|indeed|naukri|internshala|unstop|wellfound|greenhouse|lever|workday/i.test(display)) {
      companyName = cleanEntity(display);
    }
  }
  if (!companyName) {
    const domain = senderEmail.split('@')[1] || '';
    const root = domain.split('.')[0];
    if (
      root &&
      !/gmail|yahoo|outlook|hotmail|linkedin|indeed|naukri|internshala|unstop|wellfound|greenhouse|lever|workday|ashbyhq|smartrecruiters|icims/i.test(
        root
      )
    ) {
      companyName = root.charAt(0).toUpperCase() + root.slice(1);
    }
  }

  // Pattern 5: Fallback role from subject like "Your application for Software Engineer Intern"
  if (!jobTitle) {
    const roleOnly = text.match(
      /(?:application|applied|interview|assessment|shortlisted)\s+(?:for|to)\s+(?:the\s+)?(?:role\s+of\s+|position\s+of\s+)?([A-Za-z0-9][A-Za-z0-9/+&(), -]{2,70}?)(?:\s+was|\s+has|\s+is|\s*[-–.!?\n]|$)/i
    );
    if (roleOnly?.[1]) jobTitle = cleanEntity(roleOnly[1]);
  }

  return { companyName, jobTitle };
}

function extractUrl(body: string): string | null {
  const urls = body.match(/https?:\/\/[^\s<>"')]+/gi);
  if (!urls) return null;
  const preferred = urls.find((u) =>
    /job|career|apply|application|greenhouse|lever|workday|linkedin\.com\/jobs|internshala|unstop|naukri/i.test(
      u
    )
  );
  return preferred || null;
}

function extractReferenceId(text: string): string | null {
  const m = text.match(
    /(?:application\s*(?:id|ref|reference|number|#)|requisition\s*(?:id|#)|ref(?:erence)?\s*(?:id|no|#))\s*[:#-]?\s*([A-Z0-9-]{4,24})/i
  );
  return m?.[1]?.trim() || null;
}

function extractJobType(text: string): JobType | null {
  if (/\binternship\b|\bintern\b|\bsummer intern\b|\btrainee\b/i.test(text)) return 'INTERNSHIP';
  if (/\bpart[- ]?time\b/i.test(text)) return 'PART_TIME';
  if (/\bcontract(?:or)?\b/i.test(text)) return 'CONTRACT';
  if (/\bfreelance\b/i.test(text)) return 'FREELANCE';
  if (/\bfull[- ]?time\b/i.test(text)) return 'FULL_TIME';
  return null;
}

function extractWorkMode(text: string): WorkMode | null {
  if (/\bremote\b|\bwork from home\b|\bwfh\b/i.test(text)) return 'REMOTE';
  if (/\bhybrid\b/i.test(text)) return 'HYBRID';
  if (/\bon[- ]?site\b|\bin[- ]?office\b|\bin[- ]?person\b/i.test(text)) return 'ONSITE';
  return null;
}

function extractLocation(text: string): string | null {
  const m = text.match(/(?:location|office|city)\s*:\s*([A-Za-z0-9, .-]{2,60})/i);
  return cleanEntity(m?.[1]);
}

function extractCompensation(text: string): string | null {
  const m = text.match(
    /(?:stipend|salary|compensation|ctc|pay)\s*[:is-]*\s*((?:USD|\$|INR|₹|EUR|€|GBP|£)?\s*\d[\d,]*(?:\.\d+)?(?:\s*[kKmM])?(?:\s*[-–to]+\s*(?:USD|\$|INR|₹|EUR|€|GBP|£)?\s*\d[\d,]*(?:\.\d+)?(?:\s*[kKmM])?)?(?:\s*\/?\s*(?:month|mo|year|yr|annum|hr|hour))?)/i
  );
  return m?.[1]?.trim() || null;
}

function extractFutureDate(text: string, kind: 'assessment' | 'interview'): string | null {
  const keyword =
    kind === 'assessment'
      ? /(?:deadline|complete(?:d)? by|due(?: date)?|submit by|expires on)\s*[:is-]*\s*([A-Za-z]+\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})/i
      : /(?:interview (?:date|scheduled for|on)|scheduled for|meeting on)\s*[:is-]*\s*([A-Za-z]+\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})/i;
  const m = text.match(keyword);
  if (!m?.[1]) return null;
  const parsed = new Date(m[1]);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export function classifyAndExtractEmail(input: RawEmailInput): ClassificationResult {
  const senderEmail = extractEmailAddress(input.from);
  const fullText = `${input.subject}\n${input.bodyText}`;

  // 1. Filter promotional / digest / newsletter emails
  const isPromoSubject = PROMO_PATTERNS.some((p) => p.test(fullText));
  const hasPersonalApplicationSignal =
    /your application|thank you for applying|thanks for applying|we received your application|application (?:submitted|received|confirmation|status)|shortlisted|coding (?:test|assessment|challenge)|online assessment|invite you to (?:an )?interview|interview invitation|pleased to offer|job offer|unfortunately|not moving forward|other candidates/i.test(
      fullText
    );

  if (isPromoSubject && !hasPersonalApplicationSignal) {
    return buildIgnored(input, senderEmail, 'Promotional job alert or digest email');
  }

  if (input.listUnsubscribe && !hasPersonalApplicationSignal) {
    return buildIgnored(input, senderEmail, 'Newsletter or bulk marketing message');
  }

  // 2. Stage Classification (strict priority order; never confuse interview invite with offer!)
  let eventType: DetectedEventType = 'IGNORED';
  let stageScore = 0;
  let reason = '';

  const offerMatch =
    /pleased to (?:extend|offer)|formal offer|offer letter|job offer|internship offer|congratulations.*offer/i.test(
      fullText
    );
  const rejectMatch =
    /unfortunately.*(?:not|unable|other candidates|moving forward)|decided not to move forward|will not be moving forward|not selected|regret to inform|pursue other candidates|application was unsuccessful/i.test(
      fullText
    );
  const interviewMatch =
    /invite you to (?:an |the )?interview|interview invitation|schedule your interview|book a time for (?:your )?interview|would like to schedule.*interview|interview confirmation|technical interview|hr interview|panel interview/i.test(
      fullText
    );
  const shortlistMatch =
    /shortlisted|moved to the next round|selected for the next stage|advancing to the next/i.test(
      fullText
    );
  const assessmentMatch =
    /online assessment|coding (?:assessment|challenge|test)|technical assessment|take[- ]home (?:assignment|project)|complete (?:the|your) assessment|hackerrank|codility|codesignal|hirevue/i.test(
      fullText
    );
  const appliedMatch =
    /thank you for applying|thanks for applying|application (?:was )?(?:successfully )?(?:submitted|received|confirmed)|we(?:'ve| have) received your application|your application to .* has been submitted|application confirmation/i.test(
      fullText
    );

  if (offerMatch && !rejectMatch) {
    eventType = 'OFFER';
    stageScore = 55;
    reason = 'Detected offer language in email';
  } else if (rejectMatch) {
    eventType = 'REJECTED';
    stageScore = 55;
    reason = 'Detected application rejection language';
  } else if (interviewMatch) {
    eventType = 'INTERVIEW';
    stageScore = 55;
    reason = 'Detected interview scheduling or invitation language';
  } else if (assessmentMatch) {
    eventType = 'ASSESSMENT';
    stageScore = 55;
    reason = 'Detected assessment or coding challenge invitation';
  } else if (shortlistMatch) {
    eventType = 'SHORTLISTED';
    stageScore = 50;
    reason = 'Detected shortlisting notification';
  } else if (appliedMatch) {
    eventType = 'APPLIED';
    stageScore = 55;
    reason = 'Detected application submission confirmation';
  } else if (/\bapplication\b|\bapplied\b|\brecruiting\b|\bcandidate\b/i.test(fullText)) {
    eventType = 'AMBIGUOUS';
    stageScore = 25;
    reason = 'Contains recruitment keywords without clear confirmation/stage phrase';
  } else {
    return buildIgnored(input, senderEmail, 'Unrelated non-recruitment email');
  }

  // 3. Extract fields
  const { companyName, jobTitle } = extractCompanyAndRole(
    input.subject,
    input.bodyText,
    input.from,
    senderEmail
  );
  const applicationSource = detectSource(senderEmail, input.subject, input.bodyText);
  const jobPostingUrl = extractUrl(input.bodyText);
  const applicationReferenceId = extractReferenceId(fullText);
  const jobLocation = extractLocation(input.bodyText);
  const workMode = extractWorkMode(fullText);
  const jobType = extractJobType(fullText);
  const stipendOrSalary = extractCompensation(input.bodyText);
  const assessmentDeadline =
    eventType === 'ASSESSMENT' ? extractFutureDate(input.bodyText, 'assessment') : null;
  const interviewDate =
    eventType === 'INTERVIEW' ? extractFutureDate(input.bodyText, 'interview') : null;

  // 4. Confidence Scoring
  let score = stageScore;
  if (companyName) score += 20;
  if (jobTitle) score += 20;
  if (applicationSource) score += 5;
  if (applicationReferenceId) score += 5;
  score = Math.min(100, score);

  let confidence: DetectionConfidence = 'LOW';
  if (score >= 85 && companyName && jobTitle && eventType !== 'AMBIGUOUS') {
    confidence = 'HIGH';
  } else if (score >= 55 && (companyName || jobTitle)) {
    confidence = 'MEDIUM';
  }

  // If missing company or job title on a new application, downgrade to AMBIGUOUS so it enters Pending Verification
  if (confidence !== 'HIGH') {
    if (!companyName || !jobTitle) {
      reason = `${reason} (missing ${!companyName && !jobTitle ? 'company and role' : !companyName ? 'company name' : 'job title'})`;
    }
  }

  const receivedIso = input.receivedAt.toISOString();
  return {
    eventType,
    confidence,
    confidenceScore: score,
    reason,
    extracted: {
      companyName,
      jobTitle,
      jobDescription: input.snippet?.trim() || input.bodyText.trim().slice(0, 500) || null,
      applicationSource: applicationSource || 'Gmail Automatic Detection',
      applicationDate: receivedIso,
      confirmationTime: receivedIso.slice(11, 19) + ' UTC',
      emailReceivedAt: receivedIso,
      senderEmail,
      emailSubject: input.subject,
      jobPostingUrl,
      applicationReferenceId,
      jobLocation,
      workMode,
      jobType,
      stipendOrSalary,
      currentStatus: eventType === 'AMBIGUOUS' ? 'APPLIED' : eventType,
      assessmentDeadline,
      interviewDate,
    },
  };
}

function buildIgnored(
  input: RawEmailInput,
  senderEmail: string,
  reason: string
): ClassificationResult {
  const receivedIso = input.receivedAt.toISOString();
  return {
    eventType: 'IGNORED',
    confidence: 'LOW',
    confidenceScore: 0,
    reason,
    extracted: {
      companyName: null,
      jobTitle: null,
      jobDescription: null,
      applicationSource: null,
      applicationDate: null,
      confirmationTime: null,
      emailReceivedAt: receivedIso,
      senderEmail,
      emailSubject: input.subject,
      jobPostingUrl: null,
      applicationReferenceId: null,
      jobLocation: null,
      workMode: null,
      jobType: null,
      stipendOrSalary: null,
      currentStatus: 'IGNORED',
      assessmentDeadline: null,
      interviewDate: null,
    },
  };
}
