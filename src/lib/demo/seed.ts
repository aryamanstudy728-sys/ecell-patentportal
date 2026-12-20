import type {
  Application,
  ApplicationDocument,
  ApplicationStatus,
  ApplicationStatusHistory,
  ApplicationVersion,
  CorrectionRequest,
  InPortalNotification,
  Inventor,
  Profile,
} from '../../types/database.types';
import { COORDINATOR, DEMO_PERSONAS, INSTITUTION } from '../../config/constants';

/**
 * Days offset helper. A date `n` days ago, as an ISO string.
 * Keeping all created/updated/submitted timestamps relative to `now` means
 * the "X days waiting" labels stay stable whenever the demo is opened.
 */
function daysAgo(n: number): string {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();
}

const now = new Date().toISOString();

/* ------------------------------------------------------------------ */
/* Profiles                                                           */
/* ------------------------------------------------------------------ */

const profileAdmin: Profile = {
  id: COORDINATOR.ID,
  university_email: COORDINATOR.EMAIL,
  full_name: COORDINATOR.FULL_NAME,
  role: 'admin',
  department: INSTITUTION.DEPARTMENTS.IPR_CELL,
  registration_number: 'MUJ-FAC-IPR-001',
  phone: '+91 141 3999100',
  created_at: daysAgo(30),
  updated_at: now,
};

const profileAditya: Profile = {
  id: DEMO_PERSONAS.STUDENT_ADITYA.id,
  university_email: DEMO_PERSONAS.STUDENT_ADITYA.email,
  full_name: DEMO_PERSONAS.STUDENT_ADITYA.full_name,
  role: 'student',
  department: DEMO_PERSONAS.STUDENT_ADITYA.department,
  registration_number: DEMO_PERSONAS.STUDENT_ADITYA.registration_no,
  phone: DEMO_PERSONAS.STUDENT_ADITYA.phone,
  created_at: daysAgo(40),
  updated_at: now,
};

const profilePriya: Profile = {
  id: DEMO_PERSONAS.STUDENT_PRIYA.id,
  university_email: DEMO_PERSONAS.STUDENT_PRIYA.email,
  full_name: DEMO_PERSONAS.STUDENT_PRIYA.full_name,
  role: 'student',
  department: DEMO_PERSONAS.STUDENT_PRIYA.department,
  registration_number: DEMO_PERSONAS.STUDENT_PRIYA.registration_no,
  phone: DEMO_PERSONAS.STUDENT_PRIYA.phone,
  created_at: daysAgo(35),
  updated_at: now,
};

const profiles: Profile[] = [profileAdmin, profileAditya, profilePriya];

/* ------------------------------------------------------------------ */
/* Application 0001 — submitted, V1, waiting 2 days (Aditya)          */
/* ------------------------------------------------------------------ */

const app0001: Application = {
  id: 'app-0001',
  reference_number: 'MUJ-PAT-2026-0001',
  owner_id: profileAditya.id,
  title: 'Adaptive Energy Harvesting Micro-Controller for Remote IoT Sensors',
  technical_field: 'Embedded Systems and Renewable Energy',
  background_problem:
    'Remote IoT nodes suffer from finite battery lifetimes requiring frequent physical replacement in harsh outdoor environments.',
  description:
    'An adaptive power-management circuit coupled with multi-source piezoelectric and photovoltaic transducers that scavenges ambient vibration and light to keep sensor nodes alive indefinitely.',
  novelty_features:
    'A dual-stage hysteretic switching mechanism that dynamically scales impedance matching under varying ambient vibration and illumination.',
  practical_applications:
    'Long-range environmental monitoring, agricultural soil sensor grids, and industrial vibration telemetry.',
  status: 'submitted',
  current_version: 1,
  submitted_at: daysAgo(2),
  created_at: daysAgo(3),
  updated_at: daysAgo(2),
};

const inventors0001: Inventor[] = [
  {
    id: 'inv-0001-1',
    application_id: app0001.id,
    full_name: profileAditya.full_name,
    email: profileAditya.university_email,
    phone: profileAditya.phone || '',
    affiliation_type: 'student',
    department: profileAditya.department || '',
    is_primary: true,
    order_index: 0,
    created_at: now,
  },
    {
      id: 'inv-0001-2',
      application_id: app0001.id,
      full_name: 'Co-Inventor A',
      email: 'co-inventor.a@example.com',
      phone: '',
      affiliation_type: 'faculty',
      department: 'Department of Electrical Engineering',
      is_primary: false,
      order_index: 1,
      created_at: now,
    },
];

const documents0001: ApplicationDocument[] = [
  {
    id: 'doc-0001-1',
    application_id: app0001.id,
    storage_path: `${app0001.id}/complete_specification_v1.pdf`,
    document_category: 'complete_specification',
    original_filename: 'complete_specification_v1.pdf',
    mime_type: 'application/pdf',
    file_size_bytes: 1420500,
    version_number: 1,
    uploaded_by: profileAditya.id,
    created_at: daysAgo(2),
  },
  {
    id: 'doc-0001-2',
    application_id: app0001.id,
    storage_path: `${app0001.id}/system_block_diagram.png`,
    document_category: 'drawings',
    original_filename: 'system_block_diagram.png',
    mime_type: 'image/png',
    file_size_bytes: 845200,
    version_number: 1,
    uploaded_by: profileAditya.id,
    created_at: daysAgo(2),
  },
];

const versions0001: ApplicationVersion[] = [
  {
    id: 'ver-0001-1',
    application_id: app0001.id,
    version_number: 1,
    snapshot_data: { ...app0001, inventors: inventors0001 },
    submitted_by: profileAditya.id,
    submitted_at: daysAgo(2),
    submission_notes: 'Initial formal submission for coordinator pre-screening.',
  },
];

const history0001: ApplicationStatusHistory[] = [
  {
    id: 'hist-0001-1',
    application_id: app0001.id,
    from_status: null,
    to_status: 'draft',
    changed_by: profileAditya.id,
    reason: 'Initial draft created by student.',
    created_at: daysAgo(3),
  },
  {
    id: 'hist-0001-2',
    application_id: app0001.id,
    from_status: 'draft',
    to_status: 'submitted',
    changed_by: profileAditya.id,
    reason: 'Submitted for internal review.',
    created_at: daysAgo(2),
  },
];

/* ------------------------------------------------------------------ */
/* Application 0002 — corrections_required, V1, waiting 1 day (Aditya) */
/* ------------------------------------------------------------------ */

const app0002: Application = {
  id: 'app-0002',
  reference_number: 'MUJ-PAT-2026-0002',
  owner_id: profileAditya.id,
  title: 'Self-Calibrating Multi-Spectral Soil Sensor for Precision Agrotech',
  technical_field: 'Agricultural Engineering & Optoelectronics',
  background_problem:
    'Conventional optical soil spectrometers require periodic lab recalibration due to ambient thermal drift and particulate contamination.',
  description:
    'A sealed probe head integrating dual reference emitters with an internal reflective standard for autonomous calibration in the field.',
  novelty_features:
    'Differential wavelength absorption calculation incorporating ambient humidity correction without external chemical reagents.',
  practical_applications:
    'Automated fertilizer dispensing, greenhouse monitoring, and precision irrigation management.',
  status: 'corrections_required',
  current_version: 1,
  submitted_at: daysAgo(5),
  created_at: daysAgo(6),
  updated_at: daysAgo(1),
};

const inventors0002: Inventor[] = [
  {
    id: 'inv-0002-1',
    application_id: app0002.id,
    full_name: profileAditya.full_name,
    email: profileAditya.university_email,
    phone: profileAditya.phone || '',
    affiliation_type: 'student',
    department: profileAditya.department || '',
    is_primary: true,
    order_index: 0,
    created_at: now,
  },
];

const corrections0002: CorrectionRequest[] = [
  {
    id: 'corr-0002-1',
    application_id: app0002.id,
    reviewer_id: COORDINATOR.ID,
    field_name: 'background_problem',
    document_id: null,
    comment:
      'Please cite specific comparative prior art regarding thermal drift in commercial optical sensors to clarify novelty under Section 2(1)(j).',
    status: 'pending',
    created_at: daysAgo(1),
    resolved_at: null,
  },
  {
    id: 'corr-0002-2',
    application_id: app0002.id,
    reviewer_id: COORDINATOR.ID,
    field_name: 'description',
    document_id: null,
    comment:
      'Figure 3 optical probe assembly drawing has low resolution. Please upload a high-resolution vector PDF.',
    status: 'pending',
    created_at: daysAgo(1),
    resolved_at: null,
  },
];

const documents0002: ApplicationDocument[] = [
  {
    id: 'doc-0002-1',
    application_id: app0002.id,
    storage_path: `${app0002.id}/optical_probe_drawing_v1.pdf`,
    document_category: 'drawings',
    original_filename: 'optical_probe_drawing_v1.pdf',
    mime_type: 'application/pdf',
    file_size_bytes: 412000,
    version_number: 1,
    uploaded_by: profileAditya.id,
    created_at: daysAgo(2),
  },
];

const versions0002: ApplicationVersion[] = [
  {
    id: 'ver-0002-1',
    application_id: app0002.id,
    version_number: 1,
    snapshot_data: { ...app0002, inventors: inventors0002 },
    submitted_by: profileAditya.id,
    submitted_at: daysAgo(5),
    submission_notes: 'Initial submission for novelty screening.',
  },
];

const history0002: ApplicationStatusHistory[] = [
  {
    id: 'hist-0002-1',
    application_id: app0002.id,
    from_status: null,
    to_status: 'draft',
    changed_by: profileAditya.id,
    reason: 'Draft created by applicant.',
    created_at: daysAgo(6),
  },
  {
    id: 'hist-0002-2',
    application_id: app0002.id,
    from_status: 'draft',
    to_status: 'submitted',
    changed_by: profileAditya.id,
    reason: 'Submitted for novelty screening.',
    created_at: daysAgo(5),
  },
  {
    id: 'hist-0002-3',
    application_id: app0002.id,
    from_status: 'submitted',
    to_status: 'corrections_required',
    changed_by: COORDINATOR.ID,
      reason: 'Directorate of Research & IPR Cell requested 2 itemized corrections on prior art and drawings.',
    created_at: daysAgo(1),
  },
];

/* ------------------------------------------------------------------ */
/* Application 0003 — resubmitted, V2, waiting 2 days (Priya)         */
/* Admin-only (not shown to students).                               */
/* ------------------------------------------------------------------ */

const app0003: Application = {
  id: 'app-0003',
  reference_number: 'MUJ-PAT-2026-0003',
  owner_id: profilePriya.id,
  title: 'Autonomous Drone-Based Structural Crack Detection & Thermal Imaging System',
  technical_field: 'Computer Vision & Civil Infrastructure Monitoring',
  background_problem:
    'Visual crack inspection on elevated bridge piers requires costly temporary scaffolding and poses significant safety risks.',
  description:
    'An edge-AI drone payload featuring dual RGB-thermal cameras with on-board sub-millimeter crack quantification algorithms, now extended with thermal-gradient cross-validation and synchronized depth inference.',
  novelty_features:
    'A localized edge inference neural pipeline utilizing synchronized depth and thermal gradient analysis to eliminate false positive shadow detections, plus a multi-scale confidence weighting for crack sizing.',
  practical_applications:
    'Bridge inspection, railway viaduct health monitoring, and high-rise facade assessments.',
  status: 'resubmitted',
  current_version: 2,
  submitted_at: daysAgo(4),
  created_at: daysAgo(7),
  updated_at: daysAgo(2),
};

const inventors0003: Inventor[] = [
  {
    id: 'inv-0003-1',
    application_id: app0003.id,
    full_name: profilePriya.full_name,
    email: profilePriya.university_email,
    phone: profilePriya.phone || '',
    affiliation_type: 'student',
    department: profilePriya.department || '',
    is_primary: true,
    order_index: 0,
    created_at: now,
  },
];

const documents0003: ApplicationDocument[] = [
  {
    id: 'doc-0003-1',
    application_id: app0003.id,
    storage_path: `${app0003.id}/thermal_crack_detection_spec_v2.pdf`,
    document_category: 'complete_specification',
    original_filename: 'thermal_crack_detection_spec_v2.pdf',
    mime_type: 'application/pdf',
    file_size_bytes: 2105000,
    version_number: 2,
    uploaded_by: profilePriya.id,
    created_at: daysAgo(2),
  },
  {
    id: 'doc-0003-2',
    application_id: app0003.id,
    storage_path: `${app0003.id}/bridge_thermal_overlay.png`,
    document_category: 'drawings',
    original_filename: 'bridge_thermal_overlay.png',
    mime_type: 'image/png',
    file_size_bytes: 987600,
    version_number: 2,
    uploaded_by: profilePriya.id,
    created_at: daysAgo(2),
  },
];

const versions0003: ApplicationVersion[] = [
  {
    id: 'ver-0003-1',
    application_id: app0003.id,
    version_number: 1,
    snapshot_data: {
      ...app0003,
      description:
        'Basic drone image capture system with post-flight processing.',
      novelty_features: 'General edge detection algorithm on bridge images.',
    },
    submitted_by: profilePriya.id,
    submitted_at: daysAgo(4),
    submission_notes: 'Initial disclosure submission.',
  },
  {
    id: 'ver-0003-2',
    application_id: app0003.id,
    version_number: 2,
    snapshot_data: { ...app0003, inventors: inventors0003 },
    submitted_by: profilePriya.id,
    submitted_at: daysAgo(2),
    submission_notes:
      'Version 2: Expanded novelty description and added thermal gradient cross-validation details.',
  },
];

const history0003: ApplicationStatusHistory[] = [
  {
    id: 'hist-0003-1',
    application_id: app0003.id,
    from_status: null,
    to_status: 'draft',
    changed_by: profilePriya.id,
    reason: 'Draft created.',
    created_at: daysAgo(7),
  },
  {
    id: 'hist-0003-2',
    application_id: app0003.id,
    from_status: 'draft',
    to_status: 'submitted',
    changed_by: profilePriya.id,
    reason: 'Initial submission.',
    created_at: daysAgo(4),
  },
  {
    id: 'hist-0003-3',
    application_id: app0003.id,
    from_status: 'submitted',
    to_status: 'corrections_required',
    changed_by: COORDINATOR.ID,
    reason: 'Requested clarification on thermal edge algorithm.',
    created_at: daysAgo(3),
  },
  {
    id: 'hist-0003-4',
    application_id: app0003.id,
    from_status: 'corrections_required',
    to_status: 'resubmitted',
    changed_by: profilePriya.id,
    reason: 'Applicant resolved all remarks and submitted Version 2.',
    created_at: daysAgo(2),
  },
];

/* ------------------------------------------------------------------ */
/* Application 0004 — approved_next_stage, V1, waiting 8 days (Aditya) */
/* ------------------------------------------------------------------ */

const app0004: Application = {
  id: 'app-0004',
  reference_number: 'MUJ-PAT-2026-0004',
  owner_id: profileAditya.id,
  title: 'Low-Cost Refreshable Braille Haptic Display Actuator Matrix',
  technical_field: 'Assistive Technology & Micro-Electro-Mechanical Systems',
  background_problem:
    'Commercial refreshable Braille displays rely on costly piezoelectric benders, rendering them unaffordable for students in developing nations.',
  description:
    'A compact electromagnetic latching mechanism utilizing low-voltage shape memory alloy (SMA) micro-springs to actuate tactile Braille pins with zero continuous holding power, plus a driver IC and firmware for refresh cycle control.',
  novelty_features:
    'A bistable mechanical magnetic latch holding pin positions without electrical excitation, reducing energy use substantially compared to piezo benders, and a low-cost coil-and-magnet actuator array.',
  practical_applications:
    'Affordable educational e-readers for visually impaired students and tactile computer terminals.',
  status: 'approved_next_stage',
  current_version: 1,
  submitted_at: daysAgo(10),
  created_at: daysAgo(12),
  updated_at: daysAgo(8),
};

const inventors0004: Inventor[] = [
  {
    id: 'inv-0004-1',
    application_id: app0004.id,
    full_name: profileAditya.full_name,
    email: profileAditya.university_email,
    phone: profileAditya.phone || '',
    affiliation_type: 'student',
    department: profileAditya.department || '',
    is_primary: true,
    order_index: 0,
    created_at: now,
  },
];

const documents0004: ApplicationDocument[] = [
  {
    id: 'doc-0004-1',
    application_id: app0004.id,
    storage_path: `${app0004.id}/braille_actuator_spec_v1.pdf`,
    document_category: 'complete_specification',
    original_filename: 'braille_actuator_spec_v1.pdf',
    mime_type: 'application/pdf',
    file_size_bytes: 1890000,
    version_number: 1,
    uploaded_by: profileAditya.id,
    created_at: daysAgo(9),
  },
];

const versions0004: ApplicationVersion[] = [
  {
    id: 'ver-0004-1',
    application_id: app0004.id,
    version_number: 1,
    snapshot_data: { ...app0004, inventors: inventors0004 },
    submitted_by: profileAditya.id,
    submitted_at: daysAgo(10),
    submission_notes: 'Formal submission for statutory patent drafting.',
  },
];

const history0004: ApplicationStatusHistory[] = [
  {
    id: 'hist-0004-1',
    application_id: app0004.id,
    from_status: 'submitted',
    to_status: 'under_review',
    changed_by: COORDINATOR.ID,
      reason: 'Directorate of Research & IPR Cell commenced novelty examination.',
    created_at: daysAgo(9),
  },
  {
    id: 'hist-0004-2',
    application_id: app0004.id,
    from_status: 'under_review',
    to_status: 'approved_next_stage',
    changed_by: COORDINATOR.ID,
      reason: 'Approved by Directorate of Research & IPR Cell for statutory patent filing before Indian Patent Office. Approved for the next stage of the filing process.',
    created_at: daysAgo(8),
  },
];

/* ------------------------------------------------------------------ */
/* Notifications                                                      */
/* ------------------------------------------------------------------ */

const notifications: InPortalNotification[] = [
  {
    id: 'notif-0004-1',
    user_id: profileAditya.id,
    title: 'Application Approved for Next Stage',
    message: `Application ${app0004.reference_number} has been approved by Directorate of Research & IPR Cell for internal patent filing.`,
    link: `/applications/${app0004.id}`,
    is_read: false,
    created_at: daysAgo(8),
  },
  {
    id: 'notif-0002-1',
    user_id: profileAditya.id,
    title: 'Corrections Requested on Patent Application',
    message: `Directorate of Research & IPR Cell has requested specific corrections for ${app0002.reference_number}. Please review the feedback.`,
    link: `/applications/${app0002.id}`,
    is_read: false,
    created_at: daysAgo(1),
  },
];

/* ------------------------------------------------------------------ */
/* Dashboard extras: deadlines and announcements (offsets in days)    */
/* ------------------------------------------------------------------ */

export interface SeedDeadline {
  id: string;
  user_id: string;
  title: string;
  due_in_days: number;
  link: string | null;
  application_id: string | null;
  required_status: ApplicationStatus | null;
}

export interface SeedAnnouncement {
  id: string;
  title: string;
  body: string;
  posted_by: string;
  posted_days_ago: number;
}

const deadlines: SeedDeadline[] = [
  {
    id: 'dl-0001',
    user_id: profileAditya.id,
    title: 'Respond to the correction notice for MUJ-PAT-2026-0002',
    due_in_days: 5,
    link: `/applications/${app0002.id}/corrections`,
    application_id: app0002.id,
    required_status: 'corrections_required',
  },
  {
    id: 'dl-0002',
    user_id: profileAditya.id,
    title: 'Submit prior-art declaration (sample)',
    due_in_days: 12,
    link: null,
    application_id: null,
    required_status: null,
  },
  {
    id: 'dl-0003',
    user_id: profileAditya.id,
    title: 'Prepare filing documents for MUJ-PAT-2026-0004',
    due_in_days: 18,
    link: `/applications/${app0004.id}`,
    application_id: app0004.id,
    required_status: 'approved_next_stage',
  },
];

const announcements: SeedAnnouncement[] = [
  {
    id: 'ann-0001',
    title: 'Welcome to the E-Cell Patent Portal demo',
    body: 'This portfolio demo runs on sample data. Changes you make are kept only in this browser session.',
    posted_by: INSTITUTION.DEPARTMENTS.IPR_CELL,
    posted_days_ago: 0,
  },
  {
    id: 'ann-0002',
    title: 'File your disclosure before going public',
    body: 'Sharing an invention publicly before filing can affect its novelty. Submit your disclosure first.',
    posted_by: INSTITUTION.DEPARTMENTS.IPR_CELL,
    posted_days_ago: 3,
  },
  {
    id: 'ann-0003',
    title: 'Correction notices',
    body: 'When the Directorate requests changes, use Address Remarks on your My Patents page to respond.',
    posted_by: INSTITUTION.DEPARTMENTS.IPR_CELL,
    posted_days_ago: 6,
  },
];

/* ------------------------------------------------------------------ */
/* Assemble                                                           */
/* ------------------------------------------------------------------ */

const applications: Application[] = [app0004, app0001, app0003, app0002];

const allInventors: Inventor[] = [
  ...inventors0001,
  ...inventors0002,
  ...inventors0003,
  ...inventors0004,
];
const allDocuments: ApplicationDocument[] = [
  ...documents0001,
  ...documents0002,
  ...documents0003,
  ...documents0004,
];
const allVersions: ApplicationVersion[] = [
  ...versions0001,
  ...versions0002,
  ...versions0003,
  ...versions0004,
];
const allHistory: ApplicationStatusHistory[] = [
  ...history0001,
  ...history0002,
  ...history0003,
  ...history0004,
];
const allCorrections: CorrectionRequest[] = [...corrections0002];

export const SEED_DATA = {
  profiles,
  applications,
  inventors: allInventors,
  documents: allDocuments,
  versions: allVersions,
  history: allHistory,
  corrections: allCorrections,
  comments: [],
  notifications,
  deadlines,
  announcements,
  ref_counter: '4',
};

/**
 * Shared password for the two public demo accounts.
 * This value ships in the JS bundle and is printed on the login page.
 * It is a throwaway value for the offline demo ONLY. Never set a real password here.
 */
export const DEMO_PASSWORD = 'Demo@2026';

/**
 * Public demo accounts. Login checks this table, not the email text, to pick the role.
 */
export const DEMO_ACCOUNTS = [
  {
    email: 'student.demo@example.com',
    password: DEMO_PASSWORD,
    profile: profileAditya,
    label: 'Student',
  },
  {
    email: 'coordinator.demo@example.com',
    password: DEMO_PASSWORD,
    profile: profileAdmin,
    label: 'Coordinator',
  },
] as const;

export { profileAditya, profileAdmin as profileDorelal, profilePriya };

/**
 * Fields invented (not present in the original issue text) for the detail /
 * dossier pages: full `description`, `novelty_features`, `background_problem`,
 * `practical_applications`, `technical_field` (all taken from the repo's
 * existing api.ts seed fixtures), plus inventors, documents, version
 * snapshots, status history, the coordinator correction notice for 0002,
 * the V1→V2 history for 0003, and in-portal notifications. Document file
 * contents are not stored — only file names/metadata.
 */
