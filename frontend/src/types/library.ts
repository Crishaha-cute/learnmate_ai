export type MaterialType = "pdf" | "txt" | "pptx" | "docx" | "note";
export interface Subject { id: number; name: string; }
export interface StudyMaterial {
  id: number;
  title: string;
  type: MaterialType;
  subject_id: number | null;
  subject: Subject | null;
  original_filename: string | null;
  mime_type: string | null;
  file_size: number | null;
  content?: string | null;
  excerpt?: string;
  extraction_status: "complete" | "no_text" | "limited";
  extraction_error: string | null;
  created_at: string;
  updated_at: string;
}
export interface LibraryPage { data: StudyMaterial[]; meta: { current_page: number; last_page: number; per_page: number; total: number }; }
export interface LibraryQuery { search?: string; text?: string; subject_id?: string; type?: string; sort?: string; page?: number; per_page?: number; }
