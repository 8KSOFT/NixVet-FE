export interface PatientTutor {
  id: string;
  name: string;
}

export interface PatientRow {
  id: string;
  name: string;
  species: string;
  breed: string;
  age: number;
  weight: number;
  sex: string;
  chip_number?: string;
  /** Data do óbito; ausente ou null enquanto o paciente está vivo. */
  deceased_at?: string | null;
  tutor_id: string | null;
  no_tutor_reason?: string | null;
  tutor?: PatientTutor | null;
  createdAt?: string;
  /** URL pré-assinada da foto de perfil — expira, não guardar. */
  photo_url?: string | null;
}

export interface SupportOption {
  id: number;
  description: string;
}

export interface PatientFormValues {
  name: string;
  tutor_choice: 'yes' | 'no';
  tutor_id?: string;
  no_tutor_reason?: string;
  species: string;
  breed: string;
  age: number;
  weight: number;
  sex: string;
  chip_number?: string;
  /** AAAA-MM-DD, como o input de data entrega. */
  deceased_at?: string;
}

export interface SupportOptionsEnvelope {
  data?: SupportOption[] | SupportOptionsListEnvelope;
}

export interface SupportOptionsListEnvelope {
  items?: SupportOption[];
  content?: SupportOption[];
}

export interface TimelineMedicalRecordData {
  record_type?: string;
  chief_complaint?: string;
  status?: string;
}

export interface TimelineVaccineData {
  vaccine_name?: string;
  next_due_date?: string;
}

export interface TimelineExamRequestData {
  request_date?: string;
}

export interface TimelinePrescriptionData {
  prescription_type?: string;
  prescription_date?: string;
}

export type TimelineEventData =
  | TimelineMedicalRecordData
  | TimelineVaccineData
  | TimelineExamRequestData
  | TimelinePrescriptionData
  | Record<string, unknown>;

export interface PatientTimelineEvent {
  type: string;
  date: string;
  id: string;
  data: TimelineEventData;
}

export interface PatientDetail {
  id: string;
  /** Data do óbito; null enquanto o paciente está vivo. */
  deceased_at?: string | null;
  name: string;
  species: string;
  breed: string;
  age: number;
  weight: number;
  sex: string;
  tutor?: { name: string } | null;
  /** URL pré-assinada da foto de perfil — expira, não guardar. */
  photo_url?: string | null;
}
