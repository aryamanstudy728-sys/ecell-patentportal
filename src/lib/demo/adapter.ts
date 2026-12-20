import type {
  Announcement,
  Application,
  ApplicationComment,
  ApplicationDocument,
  ApplicationStatus,
  ApplicationStatusHistory,
  ApplicationVersion,
  AppRole,
  CorrectionRequest,
  DocumentCategory,
  InPortalNotification,
  Inventor,
  Profile,
  StudentDeadline,
} from '../../types/database.types';
import { DEMO_SEED_VERSION } from './mode';
import { SEED_DATA, type SeedAnnouncement, type SeedDeadline } from './seed';
import { canTransition } from '../../features/applications/workflow';
import { COORDINATOR, INSTITUTION } from '../../config/constants';

const STORAGE_PREFIX = 'demo_muj_portal_';
const CREDENTIALS_KEY = `${STORAGE_PREFIX}credentials`;

type DemoCredential = { password: string; profileId: string };

function loadCredentials(): Record<string, DemoCredential> {
  try {
    const raw = sessionStorage.getItem(CREDENTIALS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/** Store a password for an account registered during this demo session. */
export function demoStoreCredential(email: string, password: string, profileId: string): void {
  const creds = loadCredentials();
  creds[email.trim().toLowerCase()] = { password, profileId };
  sessionStorage.setItem(CREDENTIALS_KEY, JSON.stringify(creds));
}

/** Look up a password for an account registered during this demo session. */
export function demoGetCredential(email: string): DemoCredential | null {
  return loadCredentials()[email.trim().toLowerCase()] || null;
}

// 80ms artificial delay so loading states look natural; 0 in tests.
// Applied once per page load (single fetchApplications call), not once per row.
const DELAY = import.meta.env.MODE === 'test' ? 0 : 80;

const delay = () => new Promise((resolve) => setTimeout(resolve, DELAY));

type DemoStore = {
  profiles: Profile[];
  applications: Application[];
  inventors: Inventor[];
  documents: ApplicationDocument[];
  versions: ApplicationVersion[];
  history: ApplicationStatusHistory[];
  corrections: CorrectionRequest[];
  comments: ApplicationComment[];
  notifications: InPortalNotification[];
  deadlines: SeedDeadline[];
  announcements: SeedAnnouncement[];
  ref_counter: string;
  seed_version: number;
};

/** Format a local calendar date, offset by `offsetDays` from today, as YYYY-MM-DD. */
function localDateOnly(offsetDays: number): string {
  const today = new Date();
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offsetDays);
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

let store: DemoStore | null = null;

function freshStore(): DemoStore {
  return JSON.parse(JSON.stringify({ ...SEED_DATA, seed_version: DEMO_SEED_VERSION }));
}

const REQUIRED_STORE_ARRAYS: Array<keyof DemoStore> = [
  'profiles',
  'applications',
  'inventors',
  'documents',
  'versions',
  'history',
  'corrections',
  'comments',
  'notifications',
  'deadlines',
  'announcements',
];

function isValidStoredStore(parsed: any): boolean {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
  if (parsed.seed_version !== DEMO_SEED_VERSION) return false;
  for (const key of REQUIRED_STORE_ARRAYS) {
    if (!Array.isArray(parsed[key])) return false;
  }
  return true;
}

function loadStore(): DemoStore {
  if (store) return store;
  let parsed: any = null;
  try {
    const raw = sessionStorage.getItem(`${STORAGE_PREFIX}store`);
    if (raw) {
      parsed = JSON.parse(raw);
    }
  } catch {
    parsed = null;
  }
  // Old version, old shape, or unreadable JSON: rebuild from the seed.
  if (!isValidStoredStore(parsed)) {
    parsed = freshStore();
  }
  store = {
    profiles: parsed.profiles,
    applications: parsed.applications,
    inventors: parsed.inventors,
    documents: parsed.documents,
    versions: parsed.versions,
    history: parsed.history,
    corrections: parsed.corrections,
    comments: parsed.comments,
    notifications: parsed.notifications,
    deadlines: parsed.deadlines,
    announcements: parsed.announcements,
    ref_counter: typeof parsed.ref_counter === 'string' ? parsed.ref_counter : SEED_DATA.ref_counter,
    seed_version: DEMO_SEED_VERSION,
  };
  persist();
  return store;
}

function persist(): void {
  if (!store) return;
  try {
    sessionStorage.setItem(`${STORAGE_PREFIX}store`, JSON.stringify(store));
  } catch {
    // Storage may be full or unavailable; keep the in-memory store working.
  }
}

export function resetDemoStore(): void {
  store = freshStore();
  persist();
  sessionStorage.removeItem(CREDENTIALS_KEY);
}

export function getDemoStore(): DemoStore {
  return loadStore();
}

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

function nextRef(): string {
  const s = loadStore();
  const counter = parseInt(s.ref_counter, 10) || 0;
  const next = counter + 1;
  s.ref_counter = String(next);
  persist();
  return `${INSTITUTION.SHORT_NAME}-PAT-${new Date().getFullYear()}-${String(next).padStart(4, '0')}`;
}

function newId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function findApp(appId: string): Application | undefined {
  const s = loadStore();
  return s.applications.find((a) => a.id === appId);
}

function checkAccess(app: Application | null | undefined, user: { id: string; role: AppRole }): Application {
  if (!app) throw new Error('Application not found');
  if (user.role !== 'admin' && app.owner_id !== user.id) {
    throw new Error('Access denied: You do not have permission to view this application.');
  }
  return app;
}

/* ------------------------------------------------------------------ */
/* Profiles                                                           */
/* ------------------------------------------------------------------ */

export async function demoFetchCurrentProfile(userId: string): Promise<Profile | null> {
  await delay();
  const s = loadStore();
  return s.profiles.find((p) => p.id === userId) || null;
}

export async function demoUpsertProfile(
  profile: Partial<Profile> & { id: string; university_email: string }
): Promise<Profile> {
  await delay();
  const s = loadStore();
  const nowTs = new Date().toISOString();
  const index = s.profiles.findIndex((p) => p.id === profile.id);

  let updated: Profile;
  if (index >= 0) {
    const existingRole = s.profiles[index].role;
    updated = {
      ...s.profiles[index],
      ...profile,
      role: existingRole,
      updated_at: nowTs,
    };
    s.profiles[index] = updated;
  } else {
    const cleanEmail = profile.university_email.toLowerCase();
    const isAdminEmail =
      cleanEmail === COORDINATOR.EMAIL.toLowerCase() ||
      cleanEmail === 'patent.admin@muj.manipal.edu';
    updated = {
      id: profile.id,
      university_email: profile.university_email,
      full_name: profile.full_name || profile.university_email.split('@')[0],
      role: isAdminEmail ? 'admin' : (profile.role || 'student'),
      department: profile.department || null,
      registration_number: profile.registration_number || null,
      phone: profile.phone || null,
      created_at: nowTs,
      updated_at: nowTs,
    };
    s.profiles.push(updated);
  }
  persist();
  return updated;
}

export async function demoFetchAllProfiles(): Promise<Profile[]> {
  await delay();
  return loadStore().profiles;
}

export async function demoFetchProcessSupervisionOverview(): Promise<any[]> {
  await delay();
  const s = loadStore();
  const profiles = s.profiles;
  return s.applications.map((app) => {
    const p = profiles.find((prof) => prof.id === app.owner_id);
    return {
      id: app.id,
      reference_number: app.reference_number,
      owner_id: app.owner_id,
      status: app.status,
      current_version: app.current_version,
      submitted_at: app.submitted_at,
      created_at: app.created_at,
      updated_at: app.updated_at,
      applicant_name: p?.full_name || 'Applicant',
      applicant_email: p?.university_email || '',
      applicant_department: p?.department || 'Not specified',
    };
  });
}

export async function demoSuperAdminResetUserPassword(): Promise<{ success: boolean }> {
  await delay();
  return { success: true };
}

export async function demoSuperAdminUpdateUserRole(): Promise<{ success: boolean }> {
  await delay();
  return { success: true };
}

export async function demoFetchSuperAdminTelemetry(): Promise<null> {
  await delay();
  return null;
}

/* ------------------------------------------------------------------ */
/* Applications                                                       */
/* ------------------------------------------------------------------ */

export async function demoFetchApplications(user: { id: string; role: AppRole }): Promise<Application[]> {
  await delay();
  const s = loadStore();
  const profiles = s.profiles;
  return s.applications
    .filter((app) => user.role === 'admin' || app.owner_id === user.id)
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    .map((app) => {
      const ownerProfile = profiles.find((p) => p.id === app.owner_id);
      return { ...app, profiles: ownerProfile };
    });
}

export async function demoFetchApplicationById(
  id: string,
  user: { id: string; role: AppRole }
): Promise<Application | null> {
  await delay();
  const app = checkAccess(findApp(id), user);
  const s = loadStore();
  const profiles = s.profiles;
  return {
    ...app,
    profiles: profiles.find((p) => p.id === app.owner_id),
    inventors: s.inventors.filter((i) => i.application_id === id),
    application_documents: s.documents.filter((d) => d.application_id === id),
    correction_requests: s.corrections.filter((c) => c.application_id === id),
    application_status_history: s.history
      .filter((h) => h.application_id === id)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    application_versions: s.versions
      .filter((v) => v.application_id === id)
      .sort((a, b) => a.version_number - b.version_number),
  };
}

export async function demoFetchApplicationVersions(applicationId: string): Promise<ApplicationVersion[]> {
  await delay();
  const s = loadStore();
  return s.versions
    .filter((v) => v.application_id === applicationId)
    .sort((a, b) => a.version_number - b.version_number);
}

export async function demoSaveDraftApplication(
  data: Partial<Application>,
  inventorsList: Partial<Inventor>[],
  userId: string
): Promise<Application> {
  await delay();
  const nowTs = new Date().toISOString();
  const s = loadStore();

  const {
    inventors: _inv,
    profiles: _prof,
    application_documents: _docs,
    correction_requests: _cr,
    application_status_history: _hist,
    application_versions: _ver,
    ...cleanData
  } = data as any;

  let targetApp: Application;

  if (cleanData.id) {
    const index = s.applications.findIndex((a) => a.id === cleanData.id);
    if (index === -1) throw new Error('Application not found');
    if (s.applications[index].owner_id !== userId) throw new Error('Access denied');
    targetApp = { ...s.applications[index], ...cleanData, updated_at: nowTs };
    s.applications[index] = targetApp;
  } else {
    targetApp = {
      id: newId('app'),
      reference_number: nextRef(),
      owner_id: userId,
      title: cleanData.title || 'Untitled Draft Invention',
      technical_field: cleanData.technical_field || '',
      background_problem: cleanData.background_problem || '',
      description: cleanData.description || '',
      novelty_features: cleanData.novelty_features || '',
      practical_applications: cleanData.practical_applications || '',
      status: 'draft',
      current_version: 1,
      submitted_at: null,
      created_at: nowTs,
      updated_at: nowTs,
    };
    s.applications.push(targetApp);

    const history = s.history;
    history.push({
      id: newId('hist'),
      application_id: targetApp.id,
      from_status: null,
      to_status: 'draft',
      changed_by: userId,
      reason: 'Draft created by applicant.',
      created_at: nowTs,
    });
    s.history = history;
  }

  const filteredInventors = s.inventors.filter((i) => i.application_id !== targetApp.id);
  const newInventors: Inventor[] = inventorsList.map((inv, idx) => ({
    id: inv.id || newId('inv'),
    application_id: targetApp.id,
    full_name: inv.full_name || '',
    email: inv.email || '',
    phone: inv.phone || null,
    affiliation_type: inv.affiliation_type || 'student',
    department: inv.department || '',
    is_primary: idx === 0,
    order_index: idx,
    created_at: nowTs,
  }));
  s.inventors = [...filteredInventors, ...newInventors];
  persist();

  return { ...targetApp, inventors: newInventors };
}

export async function demoSubmitApplication(
  applicationId: string,
  userId: string,
  notes?: string
): Promise<Application> {
  await delay();
  const nowTs = new Date().toISOString();

  if (!canTransition('draft', 'submitted', 'student')) {
    throw new Error('Invalid status transition');
  }

  const s = loadStore();
  const index = s.applications.findIndex((a) => a.id === applicationId);
  if (index === -1) throw new Error('Application not found');
  if (s.applications[index].owner_id !== userId) throw new Error('Access denied');

  const app = s.applications[index];
  app.status = 'submitted';
  app.submitted_at = nowTs;
  app.updated_at = nowTs;
  s.applications[index] = app;

  const history = s.history;
  history.push({
    id: newId('hist'),
    application_id: applicationId,
    from_status: 'draft',
    to_status: 'submitted',
    changed_by: userId,
    reason: notes || `Submitted for initial screening by ${COORDINATOR.FULL_NAME}.`,
    created_at: nowTs,
  });
  s.history = history;

  const inventors = s.inventors.filter((i) => i.application_id === applicationId);
  const versions = s.versions;
  versions.push({
    id: newId('ver'),
    application_id: applicationId,
    version_number: 1,
    snapshot_data: { ...app, inventors },
    submitted_by: userId,
    submitted_at: nowTs,
    submission_notes: notes || 'Submitted for initial screening.',
  });
  s.versions = versions;

  const notifications = s.notifications;
  notifications.push({
    id: newId('notif'),
    user_id: userId,
    title: 'Application Submitted Successfully',
    message: `Application reference ${app.reference_number} has been submitted for coordinator review.`,
    link: `/applications/${app.id}`,
    is_read: false,
    created_at: nowTs,
  });
  s.notifications = notifications;

  persist();
  return { ...app, inventors };
}

export async function demoResubmitApplication(
  applicationId: string,
  userId: string,
  notes?: string
): Promise<Application> {
  await delay();
  const nowTs = new Date().toISOString();

  if (!canTransition('corrections_required', 'resubmitted', 'student')) {
    throw new Error('Invalid status transition');
  }

  const s = loadStore();
  const index = s.applications.findIndex((a) => a.id === applicationId);
  if (index === -1) throw new Error('Application not found');
  if (s.applications[index].owner_id !== userId) throw new Error('Access denied');

  const app = s.applications[index];
  const oldStatus = app.status;
  const newVersion = app.current_version + 1;

  app.status = 'resubmitted';
  app.current_version = newVersion;
  app.updated_at = nowTs;
  s.applications[index] = app;

  const corrections = s.corrections;
  const updatedCorrections = corrections.map((c) => {
    if (c.application_id === applicationId && c.status === 'pending') {
      return { ...c, status: 'addressed' as const, resolved_at: nowTs };
    }
    return c;
  });
  s.corrections = updatedCorrections;

  const history = s.history;
  history.push({
    id: newId('hist'),
    application_id: applicationId,
    from_status: oldStatus,
    to_status: 'resubmitted',
    changed_by: userId,
    reason: notes || 'Student resubmitted application with requested corrections addressed.',
    created_at: nowTs,
  });
  s.history = history;

  const inventors = s.inventors.filter((i) => i.application_id === applicationId);
  const versions = s.versions;
  versions.push({
    id: newId('ver'),
    application_id: applicationId,
    version_number: newVersion,
    snapshot_data: { ...app, inventors },
    submitted_by: userId,
    submitted_at: nowTs,
    submission_notes: notes || `Resubmitted as Version ${newVersion} with corrections.`,
  });
  s.versions = versions;

  const profiles = s.profiles;
  const adminProfile = profiles.find((p) => p.role === 'admin');
  const notifications = s.notifications;
  if (adminProfile) {
    notifications.push({
      id: newId('notif'),
      user_id: adminProfile.id,
      title: 'Application Resubmitted with Corrections',
      message: `Application ${app.reference_number} has been updated and resubmitted by the applicant.`,
      link: `/admin/applications/${app.id}`,
      is_read: false,
      created_at: nowTs,
    });
  }
  s.notifications = notifications;

  persist();
  return { ...app, inventors };
}

export async function demoTransitionApplicationStatus(
  applicationId: string,
  toStatus: ApplicationStatus,
  adminUser: { id: string; role: AppRole },
  reason?: string
): Promise<Application> {
  await delay();
  const nowTs = new Date().toISOString();

  const s = loadStore();
  const index = s.applications.findIndex((a) => a.id === applicationId);
  if (index === -1) throw new Error('Application not found');

  const app = s.applications[index];
  const fromStatus = app.status;

  if (!canTransition(fromStatus, toStatus, adminUser.role)) {
    throw new Error(
      `Unauthorized transition: cannot change status from ${fromStatus} to ${toStatus} as ${adminUser.role}`
    );
  }

  app.status = toStatus;
  app.updated_at = nowTs;
  s.applications[index] = app;

  const history = s.history;
  history.push({
    id: newId('hist'),
    application_id: applicationId,
    from_status: fromStatus,
    to_status: toStatus,
    changed_by: adminUser.id,
    reason: reason || `${COORDINATOR.FULL_NAME} updated status to ${toStatus}.`,
    created_at: nowTs,
  });
  s.history = history;

  const notifications = s.notifications;
  let notificationTitle = 'Application Status Updated';
  let notificationMessage = `Application ${app.reference_number} status is now: ${toStatus}.`;
  if (toStatus === 'corrections_required') {
    notificationTitle = 'Corrections Requested on Patent Application';
    notificationMessage = `${COORDINATOR.FULL_NAME} has requested specific corrections for ${app.reference_number}. Please review the feedback.`;
  } else if (toStatus === 'approved_next_stage') {
    notificationTitle = 'Application Approved for Next Stage';
    notificationMessage = `Application ${app.reference_number} has been approved by ${COORDINATOR.FULL_NAME} for the next internal filing stage.`;
  }
  notifications.push({
    id: newId('notif'),
    user_id: app.owner_id,
    title: notificationTitle,
    message: notificationMessage,
    link: `/applications/${app.id}`,
    is_read: false,
    created_at: nowTs,
  });
  s.notifications = notifications;

  persist();
  return app;
}

/* ------------------------------------------------------------------ */
/* Corrections                                                        */
/* ------------------------------------------------------------------ */

export async function demoCreateCorrectionRequest(
  applicationId: string,
  reviewerId: string,
  comment: string,
  fieldName?: string | null,
  documentId?: string | null
): Promise<CorrectionRequest> {
  await delay();
  const nowTs = new Date().toISOString();
  const s = loadStore();

  const newRequest: CorrectionRequest = {
    id: newId('corr'),
    application_id: applicationId,
    reviewer_id: reviewerId,
    field_name: fieldName || null,
    document_id: documentId || null,
    comment,
    status: 'pending',
    created_at: nowTs,
    resolved_at: null,
  };
  s.corrections.push(newRequest);
  persist();
  return newRequest;
}

/* ------------------------------------------------------------------ */
/* Comments                                                           */
/* ------------------------------------------------------------------ */

export async function demoAddApplicationComment(
  applicationId: string,
  authorId: string,
  content: string,
  commentType: 'general' | 'internal_admin'
): Promise<void> {
  await delay();
  const nowTs = new Date().toISOString();
  const s = loadStore();
  s.comments.push({
    id: newId('comm'),
    application_id: applicationId,
    author_id: authorId,
    comment_type: commentType,
    content,
    created_at: nowTs,
  });
  persist();
}

export async function demoFetchApplicationComments(applicationId: string, role: AppRole) {
  await delay();
  const s = loadStore();
  const profiles = s.profiles;
  return s.comments
    .filter((c) => c.application_id === applicationId)
    .filter((c) => role === 'admin' || c.comment_type === 'general')
    .map((c) => ({
      ...c,
      author: profiles.find((p) => p.id === c.author_id),
    }))
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
}

/* ------------------------------------------------------------------ */
/* Documents                                                          */
/* ------------------------------------------------------------------ */

export async function demoUploadDocument(
  applicationId: string,
  file: File,
  category: DocumentCategory,
  uploaderId: string
): Promise<ApplicationDocument> {
  if (file.size > 25 * 1024 * 1024) {
    throw new Error(`File exceeds maximum permitted size of 25 MB`);
  }
  const allowed = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/png',
    'image/jpeg',
  ];
  if (!allowed.includes(file.type)) {
    throw new Error(`Unsupported file type (${file.type}). Permitted types: PDF, DOC, DOCX, PNG, JPEG.`);
  }

  await delay();
  const nowTs = new Date().toISOString();
  const safeFilename = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `${applicationId}/${Date.now()}_${safeFilename}`;

  const s = loadStore();
  const docRecord: ApplicationDocument = {
    id: newId('doc'),
    application_id: applicationId,
    storage_path: storagePath,
    document_category: category,
    original_filename: file.name,
    mime_type: file.type,
    file_size_bytes: file.size,
    version_number: 1,
    uploaded_by: uploaderId,
    created_at: nowTs,
  };
  s.documents.push(docRecord);
  persist();
  return docRecord;
}

export async function demoDownloadSecureDocument(_storagePath: string, filename: string): Promise<void> {
  await delay();
  const mockBlob = new Blob(
    [`%PDF-1.4 Demo placeholder document: ${filename}`],
    { type: 'application/pdf' }
  );
  const blobUrl = window.URL.createObjectURL(mockBlob);
  const a = document.createElement('a');
  a.style.display = 'none';
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => window.URL.revokeObjectURL(blobUrl), 2000);
}

export async function demoGetDocumentSignedUrl(_documentPath: string): Promise<string> {
  await delay();
  return `data:application/pdf;base64,JVBERi0xLjQKIg==`;
}

export const demoGetSignedDocumentUrl = demoGetDocumentSignedUrl;

export async function demoDeleteDocument(documentId: string, _userId?: string): Promise<void> {
  await delay();
  const s = loadStore();
  s.documents = s.documents.filter((d) => d.id !== documentId);
  persist();
}

/* ------------------------------------------------------------------ */
/* Notifications                                                      */
/* ------------------------------------------------------------------ */

export async function demoFetchNotifications(userId: string): Promise<InPortalNotification[]> {
  await delay();
  const s = loadStore();
  return s.notifications
    .filter((n) => n.user_id === userId)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export async function demoMarkNotificationAsRead(id: string): Promise<void> {
  await delay();
  const s = loadStore();
  const notif = s.notifications.find((n) => n.id === id);
  if (notif) {
    notif.is_read = true;
    persist();
  }
}

/* ------------------------------------------------------------------ */
/* Student dashboard extras                                           */
/* ------------------------------------------------------------------ */

export async function demoFetchDeadlines(userId: string): Promise<StudentDeadline[]> {
  await delay();
  const s = loadStore();
  return s.deadlines
    .filter((d) => d.user_id === userId)
    .map((d) => ({
      id: d.id,
      user_id: d.user_id,
      title: d.title,
      due_date: localDateOnly(d.due_in_days),
      link: d.link,
      application_id: d.application_id,
      required_status: d.required_status,
    }))
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
}

export async function demoFetchAnnouncements(): Promise<Announcement[]> {
  await delay();
  const s = loadStore();
  return s.announcements
    .map((a) => ({
      id: a.id,
      title: a.title,
      body: a.body,
      posted_by: a.posted_by,
      posted_date: localDateOnly(-a.posted_days_ago),
    }))
    .sort((a, b) => b.posted_date.localeCompare(a.posted_date));
}
