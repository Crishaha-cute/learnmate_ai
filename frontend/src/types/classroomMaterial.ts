export type ClassroomMaterialFileType = "pdf" | "pptx" | "docx" | "txt";

export interface ClassroomMaterial {
  id: number;
  classroom_id: number;
  uploaded_by: number;
  uploader_name: string;
  title: string;
  description: string | null;
  original_filename: string;
  file_type: ClassroomMaterialFileType;
  mime_type: string;
  file_size: number;
  extraction_status: "complete" | "partial" | "failed" | "pending";
  extraction_error: string | null;
  created_at: string | null;
  updated_at: string | null;
  has_extracted_text?: boolean;
  text_preview?: string | null;
}

export interface ClassroomMaterialsListResponse {
  classroom: {
    id: number;
    name: string;
    subject: string | null;
    section: string | null;
  };
  materials: ClassroomMaterial[];
}
