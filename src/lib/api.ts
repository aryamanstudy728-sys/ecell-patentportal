import { isSupabaseConfigured, getSupabaseClient } from './supabase';
import { isDemoMode } from './demo/mode';
import * as Demo from './demo/adapter';
import type {
  Announcement,
  Application,
  ApplicationDocument,
  ApplicationStatus,
  ApplicationVersion,
  AppRole,
  CorrectionRequest,
  DocumentCategory,
  InPortalNotification,
  Inventor,
  Profile,
  StudentDeadline,
} from '../types/database.types';
import { canTransition } from '../features/applications/workflow';
import {
  COORDINATOR,
  SECURITY_RULES,
} from '../config/constants';

// Maximum upload file size from centralized security rules
export const MAX_DOCUMENT_SIZE_BYTES = SECURITY_RULES.MAX_FILE_SIZE_BYTES;

// Allowed MIME types
export const ALLOWED_DOCUMENT_MIMES = [
  ...SECURITY_RULES.ALLOWED_MIME_TYPES,
  'application/msword',
  'image/jpeg',
];

// =============================================================================
// AUTHENTICATION & PROFILES API
// =============================================================================

export async function fetchCurrentProfile(userId: string): Promise<Profile | null> {
  if (isDemoMode()) return Demo.demoFetchCurrentProfile(userId);
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabaseClient()
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();
    if (error) {
      console.warn('Supabase fetchCurrentProfile failed', error);
    } else if (data) {
      return data as Profile;
    }
  }
  throw new Error('Backend not configured');
}

export async function upsertProfile(
  profile: Partial<Profile> & { id: string; university_email: string }
): Promise<Profile> {
  if (isDemoMode()) return Demo.demoUpsertProfile(profile);
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabaseClient()
      .from('profiles')
      .upsert(profile)
      .select()
      .single();
    if (!error && data) return data as Profile;
  }
  throw new Error('Backend not configured');
}

// =============================================================================
// SUPER ADMIN GOVERNANCE & SUPERVISION API (Confidentiality Shielded)
// =============================================================================

export async function fetchAllProfiles(): Promise<Profile[]> {
  if (isDemoMode()) return Demo.demoFetchAllProfiles();
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabaseClient()
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error && data) return data as Profile[];
  }

  throw new Error('Backend not configured');
}

export interface ProcessSupervisionItem {
  id: string;
  reference_number: string;
  owner_id: string;
  status: ApplicationStatus;
  current_version: number;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
  applicant_name?: string;
  applicant_email?: string;
  applicant_department?: string;
}

export async function fetchProcessSupervisionOverview(): Promise<ProcessSupervisionItem[]> {
  if (isDemoMode()) return Demo.demoFetchProcessSupervisionOverview();
  if (isSupabaseConfigured()) {
    // Deliberately select ONLY process milestones, applicant department, and timestamps.
    // Confidentiality Shield: Omit trade-secret descriptions, claims, and documents.
    const { data, error } = await getSupabaseClient()
      .from('applications')
      .select('id, reference_number, owner_id, status, current_version, submitted_at, created_at, updated_at, profiles(full_name, university_email, department)')
      .order('updated_at', { ascending: false });

    if (!error && data) {
      return data.map((item: any) => ({
        id: item.id,
        reference_number: item.reference_number,
        owner_id: item.owner_id,
        status: item.status,
        current_version: item.current_version,
        submitted_at: item.submitted_at,
        created_at: item.created_at,
        updated_at: item.updated_at,
        applicant_name: item.profiles?.full_name || 'Applicant',
        applicant_email: item.profiles?.university_email || '',
        applicant_department: item.profiles?.department || 'Not specified',
      }));
    }
  }

  throw new Error('Backend not configured');
}

export async function superAdminResetUserPassword(
  email: string,
  newPassword: string,
  fullName?: string,
  department?: string
): Promise<{ success: boolean; error?: string }> {
  if (isDemoMode()) return Demo.demoSuperAdminResetUserPassword();
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabaseClient().rpc('register_university_user', {
      p_email: email.trim().toLowerCase(),
      p_password: newPassword,
      p_full_name: fullName || email.split('@')[0],
      p_department: department || null,
    });
    if (error || !data?.success) {
      return { success: false, error: data?.error || error?.message || 'Failed to update user password.' };
    }
    return { success: true };
  }
  throw new Error('Backend not configured');
}

export async function superAdminUpdateUserRole(
  userId: string,
  newRole: AppRole
): Promise<{ success: boolean; error?: string }> {
  if (isDemoMode()) return Demo.demoSuperAdminUpdateUserRole();
  if (isSupabaseConfigured()) {
    try {
      const { error } = await getSupabaseClient()
        .from('profiles')
        .update({ role: newRole, updated_at: new Date().toISOString() })
        .eq('id', userId);
      if (error) return { success: false, error: error.message };
      return { success: true };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to update user role' };
    }
  }
  throw new Error('Backend not configured');
}

export async function fetchSuperAdminTelemetry(): Promise<any> {
  if (isDemoMode()) return Demo.demoFetchSuperAdminTelemetry();
  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await getSupabaseClient().rpc('get_superadmin_telemetry');
      if (!error && data) return data;
    } catch (err) {
      console.warn('Supabase fetchSuperAdminTelemetry fallback:', err);
    }
  }
  throw new Error('Backend not configured');
}

// =============================================================================
// APPLICATIONS API
// =============================================================================

export async function fetchApplications(user: { id: string; role: AppRole }): Promise<Application[]> {
  if (isDemoMode()) return Demo.demoFetchApplications(user);
  if (isSupabaseConfigured()) {
    let query = getSupabaseClient()
      .from('applications')
      .select('*, profiles(*)')
      .order('updated_at', { ascending: false });

    if (user.role !== 'admin') {
      query = query.eq('owner_id', user.id);
    }

    const { data, error } = await query;
    if (!error && data) return data as Application[];
  }

  throw new Error('Backend not configured');
}

export async function fetchApplicationById(
  id: string,
  user: { id: string; role: AppRole }
): Promise<Application | null> {
  if (isDemoMode()) return Demo.demoFetchApplicationById(id, user);
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabaseClient()
      .from('applications')
      .select(
        '*, profiles(*), inventors(*), application_documents(*), correction_requests(*), application_status_history(*)'
      )
      .eq('id', id)
      .single();

    if (!error && data) {
      if (user.role !== 'admin' && data.owner_id !== user.id) {
        throw new Error('Access denied: You do not have permission to view this application.');
      }
      return data as Application;
    }
  }

  throw new Error('Backend not configured');
}

export async function fetchApplicationVersions(applicationId: string): Promise<ApplicationVersion[]> {
  if (isDemoMode()) return Demo.demoFetchApplicationVersions(applicationId);
  if (isSupabaseConfigured()) {
    const { data } = await getSupabaseClient()
      .from('application_versions')
      .select('*')
      .eq('application_id', applicationId)
      .order('version_number', { ascending: true });
    if (data) return data as ApplicationVersion[];
  }
  throw new Error('Backend not configured');
}

export async function saveDraftApplication(
  data: Partial<Application>,
  inventorsList: Partial<Inventor>[],
  userId: string
): Promise<Application> {
  if (isDemoMode()) return Demo.demoSaveDraftApplication(data, inventorsList, userId);
  const now = new Date().toISOString();

  if (isSupabaseConfigured()) {
    try {
      // Ensure valid UUID for owner_id
      let effectiveUserId = userId;
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId);
      if (!isUuid) {
        const { data: authUser } = await getSupabaseClient().auth.getUser();
        if (authUser.user?.id) {
          effectiveUserId = authUser.user.id;
        }
      }

      // Strip joined relational fields that don't belong to the applications table
      const {
        inventors: _inv,
        profiles: _prof,
        application_documents: _docs,
        correction_requests: _cr,
        application_status_history: _hist,
        application_versions: _ver,
        ...cleanData
      } = data as any;

      let appId = cleanData.id;
      if (!appId) {
        const { data: newApp, error: appError } = await getSupabaseClient()
          .from('applications')
          .insert({
            ...cleanData,
            owner_id: effectiveUserId,
            status: 'draft',
            current_version: 1,
          })
          .select()
          .single();
        if (appError) throw appError;
        appId = newApp.id;
      } else {
        const { error: updateError } = await getSupabaseClient()
          .from('applications')
          .update({
            ...cleanData,
            updated_at: now,
          })
          .eq('id', appId);
        if (updateError) throw updateError;
      }

      // Upsert inventors
      if (inventorsList.length > 0 && appId) {
        await getSupabaseClient().from('inventors').delete().eq('application_id', appId);
        const inventorsToInsert = inventorsList.map((inv, idx) => ({
          application_id: appId,
          full_name: inv.full_name || '',
          email: inv.email || '',
          phone: inv.phone || null,
          affiliation_type: inv.affiliation_type || 'student',
          department: inv.department || '',
          is_primary: inv.is_primary ?? (idx === 0),
          order_index: idx,
        }));
        await getSupabaseClient().from('inventors').insert(inventorsToInsert);
      }

      const { data: finalApp } = await getSupabaseClient()
        .from('applications')
        .select('*, inventors(*)')
        .eq('id', appId)
        .single();
      if (finalApp) return finalApp as Application;
    } catch (err) {
      console.warn('Supabase saveDraftApplication fallback to local storage:', err);
    }
  }

  throw new Error('Backend not configured');
}

export async function submitApplication(
  applicationId: string,
  userId: string,
  notes?: string
): Promise<Application> {
  if (isDemoMode()) return Demo.demoSubmitApplication(applicationId, userId, notes);
  const now = new Date().toISOString();

  // Validate permission transition
  if (!canTransition('draft', 'submitted', 'student')) {
    throw new Error('Invalid status transition');
  }

  if (isSupabaseConfigured()) {
    try {
      let effectiveUserId = userId;
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId);
      if (!isUuid) {
        const { data: authUser } = await getSupabaseClient().auth.getUser();
        if (authUser.user?.id) effectiveUserId = authUser.user.id;
      }

      const { data: updatedApp, error } = await getSupabaseClient()
        .from('applications')
        .update({
          status: 'submitted',
          submitted_at: now,
          updated_at: now,
        })
        .eq('id', applicationId)
        .select('*, profiles(*), inventors(*)')
        .single();

      if (error) throw error;

      // Archive snapshot
      await getSupabaseClient().from('application_versions').insert({
        application_id: applicationId,
        version_number: 1,
        snapshot_data: updatedApp,
        submitted_by: effectiveUserId,
        submission_notes: notes || 'Submitted for initial review.',
      });

      // Notify student
      await getSupabaseClient().from('notifications').insert({
        user_id: effectiveUserId,
        title: 'Application Submitted',
        message: `Your application (${updatedApp.reference_number}) has been submitted for review.`,
        link: `/applications/${applicationId}`,
      });

      return updatedApp as Application;
    } catch (err) {
      console.warn('Supabase submitApplication fallback to local:', err);
    }
  }

  throw new Error('Backend not configured');
}

export async function resubmitApplication(
  applicationId: string,
  userId: string,
  notes?: string
): Promise<Application> {
  if (isDemoMode()) return Demo.demoResubmitApplication(applicationId, userId, notes);
  const now = new Date().toISOString();

  if (!canTransition('corrections_required', 'resubmitted', 'student')) {
    throw new Error('Invalid status transition');
  }

  if (isSupabaseConfigured()) {
    try {
      let effectiveUserId = userId;
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId);
      if (!isUuid) {
        const { data: authUser } = await getSupabaseClient().auth.getUser();
        if (authUser.user?.id) effectiveUserId = authUser.user.id;
      }

      // Fetch current version
      const { data: currApp } = await getSupabaseClient()
        .from('applications')
        .select('current_version')
        .eq('id', applicationId)
        .single();

      const nextVersion = (currApp?.current_version || 1) + 1;

      // Update application
      const { data: updatedApp, error: appErr } = await getSupabaseClient()
        .from('applications')
        .update({
          status: 'resubmitted',
          current_version: nextVersion,
          updated_at: now,
        })
        .eq('id', applicationId)
        .select('*, profiles(*), inventors(*), application_documents(*), correction_requests(*)')
        .single();

      if (appErr) throw appErr;

      // Mark pending corrections as addressed
      await getSupabaseClient()
        .from('correction_requests')
        .update({ status: 'addressed', resolved_at: now })
        .eq('application_id', applicationId)
        .eq('status', 'pending');

      // Archive new snapshot
      await getSupabaseClient().from('application_versions').insert({
        application_id: applicationId,
        version_number: nextVersion,
        snapshot_data: updatedApp,
        submitted_by: effectiveUserId,
        submission_notes: notes || `Resubmitted as Version ${nextVersion} with corrections.`,
      });

      // Notify coordinator (admin)
      const { data: adminProfiles } = await getSupabaseClient()
        .from('profiles')
        .select('id')
        .eq('role', 'admin');

      if (adminProfiles && adminProfiles.length > 0) {
        for (const admin of adminProfiles) {
          await getSupabaseClient().from('notifications').insert({
            user_id: admin.id,
            title: 'Application Resubmitted with Corrections',
            message: `Application ${updatedApp.reference_number} has been updated and resubmitted by the applicant.`,
            link: `/admin/applications/${applicationId}`,
          });
        }
      }

      return updatedApp as Application;
    } catch (err) {
      console.warn('Supabase resubmitApplication fallback to local:', err);
    }
  }

  throw new Error('Backend not configured');
}

export async function transitionApplicationStatus(
  applicationId: string,
  toStatus: ApplicationStatus,
  adminUser: { id: string; role: AppRole },
  reason?: string
): Promise<Application> {
  if (isDemoMode()) return Demo.demoTransitionApplicationStatus(applicationId, toStatus, adminUser, reason);
  const now = new Date().toISOString();

  if (isSupabaseConfigured()) {
    try {
      const { data: updatedApp, error } = await getSupabaseClient()
        .from('applications')
        .update({
          status: toStatus,
          updated_at: now,
        })
        .eq('id', applicationId)
        .select('*, profiles(*), inventors(*), application_documents(*), correction_requests(*)')
        .single();

      if (!error && updatedApp) {
        if (updatedApp.owner_id) {
          let notificationTitle = 'Application Status Updated';
          let notificationMessage = `Application ${updatedApp.reference_number} status is now: ${toStatus}.`;

          if (toStatus === 'corrections_required') {
            notificationTitle = 'Corrections Requested on Patent Application';
            notificationMessage = `${COORDINATOR.FULL_NAME} has requested specific corrections for ${updatedApp.reference_number}. Please review the feedback.`;
          } else if (toStatus === 'approved_next_stage') {
            notificationTitle = 'Application Approved for Next Stage';
            notificationMessage = `Application ${updatedApp.reference_number} has been approved by ${COORDINATOR.FULL_NAME} for internal patent filing.`;
          }

          await getSupabaseClient().from('notifications').insert({
            user_id: updatedApp.owner_id,
            title: notificationTitle,
            message: notificationMessage,
            link: `/applications/${updatedApp.id}`,
          });
        }
        return updatedApp as Application;
      }
      if (error) console.warn('Supabase transition status error:', error);
    } catch (err) {
      console.warn('Supabase transitionApplicationStatus fallback to local:', err);
    }
  }

  throw new Error('Backend not configured');
}

// =============================================================================
// CORRECTION REQUESTS API
// =============================================================================

export async function createCorrectionRequest(
  applicationId: string,
  reviewerId: string,
  comment: string,
  fieldName?: string | null,
  documentId?: string | null
): Promise<CorrectionRequest> {
  if (isDemoMode()) return Demo.demoCreateCorrectionRequest(applicationId, reviewerId, comment, fieldName, documentId);
  if (isSupabaseConfigured()) {
    try {
      let effectiveReviewerId = reviewerId;
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(reviewerId);
      if (!isUuid) {
        const { data: authUser } = await getSupabaseClient().auth.getUser();
        if (authUser.user?.id) effectiveReviewerId = authUser.user.id;
      }

      const { data, error } = await getSupabaseClient()
        .from('correction_requests')
        .insert({
          application_id: applicationId,
          reviewer_id: effectiveReviewerId,
          comment,
          field_name: fieldName || null,
          document_id: documentId || null,
          status: 'pending',
        })
        .select()
        .single();

      if (!error && data) return data as CorrectionRequest;
      if (error) console.warn('Supabase createCorrectionRequest error:', error);
    } catch (err) {
      console.warn('Supabase createCorrectionRequest fallback to local:', err);
    }
  }

  throw new Error('Backend not configured');
}

// =============================================================================
// APPLICATION COMMENTS API
// =============================================================================

export async function addApplicationComment(
  applicationId: string,
  authorId: string,
  content: string,
  commentType: 'general' | 'internal_admin'
): Promise<void> {
  if (isDemoMode()) return Demo.demoAddApplicationComment(applicationId, authorId, content, commentType);
  if (isSupabaseConfigured()) {
    try {
      let effectiveAuthorId = authorId;
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(authorId);
      if (!isUuid) {
        const { data: authUser } = await getSupabaseClient().auth.getUser();
        if (authUser.user?.id) effectiveAuthorId = authUser.user.id;
      }

      const { error } = await getSupabaseClient().from('application_comments').insert({
        application_id: applicationId,
        author_id: effectiveAuthorId,
        comment_type: commentType,
        content,
      });
      if (!error) return;
    } catch (err) {
      console.warn('Supabase addApplicationComment fallback to local:', err);
    }
  }

  throw new Error('Backend not configured');
}

export async function fetchApplicationComments(applicationId: string, role: AppRole) {
  if (isDemoMode()) return Demo.demoFetchApplicationComments(applicationId, role);
  if (isSupabaseConfigured()) {
    try {
      let query = getSupabaseClient()
        .from('application_comments')
        .select('*, author:profiles(*)')
        .eq('application_id', applicationId);

      if (role !== 'admin') {
        query = query.eq('comment_type', 'general');
      }

      const { data, error } = await query.order('created_at', { ascending: true });
      if (!error && data) return data;
    } catch (err) {
      console.warn('Supabase fetchApplicationComments fallback to local:', err);
    }
  }

  throw new Error('Backend not configured');
}

// =============================================================================
// PRIVATE DOCUMENT STORAGE API
// =============================================================================

export async function uploadDocument(
  applicationId: string,
  file: File,
  category: DocumentCategory,
  uploaderId: string
): Promise<ApplicationDocument> {
  if (isDemoMode()) return Demo.demoUploadDocument(applicationId, file, category, uploaderId);
  // 1. File size validation
  if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
    throw new Error(
      `File exceeds maximum permitted size of 25 MB (${(file.size / (1024 * 1024)).toFixed(1)} MB provided)`
    );
  }

  // 2. MIME type validation
  if (!ALLOWED_DOCUMENT_MIMES.includes(file.type)) {
    throw new Error(
      `Unsupported file type (${file.type}). Permitted types: PDF, DOC, DOCX, PNG, JPEG.`
    );
  }

  // Safe filename sanitization
  const safeFilename = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `${applicationId}/${Date.now()}_${safeFilename}`;
  if (isSupabaseConfigured()) {
    try {
      const { error: uploadError } = await getSupabaseClient().storage
        .from('patent-documents')
        .upload(storagePath, file, {
          cacheControl: '3600',
          upsert: true,
        });

      if (!uploadError) {
        // Ensure uploaderId is valid UUID
        let effectiveUploaderId = uploaderId;
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uploaderId);
        if (!isUuid) {
          const { data: authUser } = await getSupabaseClient().auth.getUser();
          if (authUser.user?.id) effectiveUploaderId = authUser.user.id;
        }

        const { data: docRecord, error: docError } = await getSupabaseClient()
          .from('application_documents')
          .insert({
            application_id: applicationId,
            storage_path: storagePath,
            document_category: category,
            original_filename: file.name,
            mime_type: file.type,
            file_size_bytes: file.size,
            version_number: 1,
            uploaded_by: effectiveUploaderId,
          })
          .select()
          .single();

        if (!docError && docRecord) {
          return docRecord as ApplicationDocument;
        }
      }
    } catch (err) {
      console.warn('Supabase storage upload error, falling back to local metadata:', err);
    }
  }

  throw new Error('Backend not configured');
}

export async function downloadSecureDocument(storagePath: string, filename: string): Promise<void> {
  if (isDemoMode()) return Demo.demoDownloadSecureDocument(storagePath, filename);
  if (isSupabaseConfigured()) {
    try {
      const { data: blob, error } = await getSupabaseClient().storage
        .from('patent-documents')
        .download(storagePath);

      if (!error && blob) {
        const blobUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = blobUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 2000);
        return;
      }
      if (error) {
        console.warn('Supabase storage.download error, trying signed url:', error);
      }
    } catch (err) {
      console.warn('Supabase storage.download failed, falling back:', err);
    }

    // Secondary Supabase fallback: signed URL fetched as blob
    try {
      const { data: signedData } = await getSupabaseClient().storage
        .from('patent-documents')
        .createSignedUrl(storagePath, 900);

      if (signedData?.signedUrl) {
        const response = await fetch(signedData.signedUrl);
        if (response.ok) {
          const blob = await response.blob();
          const blobUrl = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.style.display = 'none';
          a.href = blobUrl;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => window.URL.revokeObjectURL(blobUrl), 2000);
          return;
        }
      }
    } catch (err) {
      console.warn('Supabase signed URL blob fetch failed:', err);
    }
  }

  throw new Error('Backend not configured');
}

export async function getDocumentSignedUrl(documentPath: string): Promise<string> {
  if (isDemoMode()) return Demo.demoGetDocumentSignedUrl(documentPath);
  if (isSupabaseConfigured()) {
    // Generate private signed URL with 15-minute (900 seconds) expiration
    const { data, error } = await getSupabaseClient().storage
      .from('patent-documents')
      .createSignedUrl(documentPath, 900);
    if (!error && data?.signedUrl) {
      return data.signedUrl;
    }
  }

  throw new Error('Backend not configured');
}

export const getSignedDocumentUrl = getDocumentSignedUrl;

export async function deleteDocument(documentId: string, _userId?: string): Promise<void> {
  if (isDemoMode()) return Demo.demoDeleteDocument(documentId, _userId);
  if (isSupabaseConfigured()) {
    await getSupabaseClient().from('application_documents').delete().eq('id', documentId);
    return;
  }
  throw new Error('Backend not configured');
}

// =============================================================================
// IN-PORTAL NOTIFICATIONS API
// =============================================================================

export async function fetchNotifications(userId: string): Promise<InPortalNotification[]> {
  if (isDemoMode()) return Demo.demoFetchNotifications(userId);
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabaseClient()
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (!error && data) return data as InPortalNotification[];
  }

  throw new Error('Backend not configured');
}

export async function markNotificationAsRead(id: string): Promise<void> {
  if (isDemoMode()) return Demo.demoMarkNotificationAsRead(id);
  if (isSupabaseConfigured()) {
    await getSupabaseClient().from('notifications').update({ is_read: true }).eq('id', id);
    return;
  }

  throw new Error('Backend not configured');
}

// =============================================================================
// STUDENT DASHBOARD EXTRAS API
// =============================================================================

export async function fetchDeadlines(userId: string): Promise<StudentDeadline[]> {
  if (isDemoMode()) return Demo.demoFetchDeadlines(userId);
  // There are no deadline tables in Supabase; return an empty list so the dashboard still works.
  return [];
}

export async function fetchAnnouncements(): Promise<Announcement[]> {
  if (isDemoMode()) return Demo.demoFetchAnnouncements();
  // There are no announcement tables in Supabase; return an empty list so the dashboard still works.
  return [];
}
