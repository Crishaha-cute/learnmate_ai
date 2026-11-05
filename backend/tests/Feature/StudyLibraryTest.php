<?php

namespace Tests\Feature;

use App\Models\StudyMaterial;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class StudyLibraryTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new \LogicException('Library tests require isolated in-memory SQLite.');
        }
        $this->artisan('migrate', ['--no-interaction' => true])->assertExitCode(0);
        Storage::fake('materials');
    }

    private function login(): User
    {
        $user = User::factory()->create();
        $this->actingAs($user, 'sanctum');

        return $user;
    }

    private function note(array $data = []): array
    {
        return ['title' => 'Biology', 'type' => 'note', 'content' => 'Cells use energy.', ...$data];
    }

    private function txt(string $content = "Study notes: café\nCells use energy."): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('lesson.txt', $content);
    }

    private function pdf(bool $text = true): UploadedFile
    {
        // A real one-page PDF with an xref table, not just a spoofed PDF header.
        $stream = $text ? 'BT /F1 12 Tf 50 750 Td (Cells use energy.) Tj ET' : '';
        $objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Length '.strlen($stream)." >>\nstream\n".$stream."\nendstream"];
        $pdf = "%PDF-1.4\n";
        $offsets = [0];
        foreach ($objects as $i => $object) {
            $offsets[] = strlen($pdf);
            $pdf .= ($i + 1)." 0 obj\n".$object."\nendobj\n";
        }
        $xref = strlen($pdf);
        $pdf .= "xref\n0 6\n0000000000 65535 f \n";
        foreach (array_slice($offsets, 1) as $offset) {
            $pdf .= sprintf("%010d 00000 n \n", $offset);
        }
        $pdf .= "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n$xref\n%%EOF\n";

        return UploadedFile::fake()->createWithContent('lesson.pdf', $pdf);
    }

    public function test_all_endpoints_require_authentication(): void
    {
        foreach (['/api/subjects', '/api/study-materials', '/api/study-materials/1', '/api/study-materials/1/file'] as $url) {
            $this->getJson($url)->assertUnauthorized();
        }
        foreach (['/api/subjects', '/api/study-materials'] as $url) {
            $this->postJson($url)->assertUnauthorized();
        }
        foreach (['/api/subjects/1', '/api/study-materials/1'] as $url) {
            $this->patchJson($url)->assertUnauthorized();
            $this->deleteJson($url)->assertUnauthorized();
        }
    }

    public function test_subject_create_list_rename_and_duplicate_names(): void
    {
        $this->login();
        $id = $this->postJson('/api/subjects', ['name' => ' Biology '])->assertCreated()->assertJsonPath('data.name', 'Biology')->json('data.id');
        $this->postJson('/api/subjects', ['name' => 'biology'])->assertUnprocessable()->assertJsonValidationErrors('name');
        $this->patchJson('/api/subjects/'.$id, ['name' => 'Chemistry'])->assertOk()->assertJsonPath('data.name', 'Chemistry');
        $this->getJson('/api/subjects')->assertJsonCount(1, 'data');
        $this->login();
        $this->postJson('/api/subjects', ['name' => 'Chemistry'])->assertCreated();
    }

    public function test_subject_ownership_and_invalid_names(): void
    {
        $owner = $this->login();
        $subject = $owner->subjects()->create(['name' => 'Private', 'name_key' => 'private']);
        $this->login();
        $this->getJson('/api/subjects')->assertJsonCount(0, 'data');
        $this->patchJson('/api/subjects/'.$subject->id, ['name' => 'Stolen'])->assertNotFound();
        $this->deleteJson('/api/subjects/'.$subject->id)->assertNotFound();
        foreach (['', '   ', str_repeat('x', 101), ['invalid']] as $name) {
            $this->postJson('/api/subjects', ['name' => $name])->assertUnprocessable();
        }
    }

    public function test_valid_pdf_upload_extracts_text_and_hides_storage_path(): void
    {
        $user = $this->login();
        $id = $this->postJson('/api/study-materials', ['title' => 'PDF lesson', 'type' => 'pdf', 'file' => $this->pdf()])->assertCreated()->assertJsonPath('data.extraction_status', 'complete')->assertJsonPath('data.content', 'Cells use energy.')->assertJsonMissingPath('data.file_path')->assertJsonMissingPath('data.user_id')->json('data.id');
        $material = StudyMaterial::findOrFail($id);
        $this->assertSame($user->id, $material->user->id);
        $this->assertNotSame('lesson.pdf', basename($material->file_path));
        Storage::disk('materials')->assertExists($material->file_path);
    }

    public function test_valid_utf8_txt_upload_and_reader(): void
    {
        $this->login();
        $id = $this->postJson('/api/study-materials', ['title' => 'Text lesson', 'type' => 'txt', 'file' => $this->txt()])->assertCreated()->assertJsonPath('data.extraction_status', 'complete')->json('data.id');
        $this->getJson('/api/study-materials/'.$id)->assertOk()->assertJsonPath('data.content', "Study notes: café\nCells use energy.");
    }

    public function test_binary_invalid_utf8_empty_and_too_large_text_are_rejected(): void
    {
        $this->login();
        foreach (["Text\0binary", "bad\xFF\xFE", '   ', str_repeat('a', 1000001)] as $content) {
            $this->postJson('/api/study-materials', ['title' => 'Bad', 'type' => 'txt', 'file' => $this->txt($content)])->assertUnprocessable()->assertJsonValidationErrors('file');
        }
        $this->assertDatabaseCount('study_materials', 0);
    }

    public function test_unsupported_spoofed_and_malformed_files_are_rejected(): void
    {
        $this->login();
        foreach ([['pdf', UploadedFile::fake()->createWithContent('bad.pdf', 'Actually plain text')], ['pdf', UploadedFile::fake()->createWithContent('bad.pdf', "%PDF-1.4\ninvalid\n%%EOF")], ['txt', UploadedFile::fake()->createWithContent('script.txt', '<html><script>alert(1)</script></html>')], ['docx', UploadedFile::fake()->create('lesson.docx', 2)]] as [$type, $file]) {
            $this->postJson('/api/study-materials', ['title' => 'Bad', 'type' => $type, 'file' => $file])->assertUnprocessable();
        }
        $this->assertDatabaseCount('study_materials', 0);
        $this->assertSame([], Storage::disk('materials')->allFiles());
    }

    public function test_oversized_upload_is_rejected(): void
    {
        $this->login();
        $this->postJson('/api/study-materials', ['title' => 'Huge', 'type' => 'pdf', 'file' => UploadedFile::fake()->create('huge.pdf', 10241, 'application/pdf')])->assertUnprocessable()->assertJsonValidationErrors('file');
    }

    public function test_note_creation_and_content_validation(): void
    {
        $this->login();
        $this->postJson('/api/study-materials', $this->note())->assertCreated()->assertJsonPath('data.type', 'note')->assertJsonPath('data.content', 'Cells use energy.');
        foreach (['', '   ', str_repeat('x', 100001), ['invalid']] as $content) {
            $this->postJson('/api/study-materials', $this->note(['content' => $content]))->assertUnprocessable();
        }
        $this->postJson('/api/study-materials', $this->note(['title' => str_repeat('x', 201)]))->assertUnprocessable();
    }

    public function test_list_is_scoped_paginated_searchable_filterable_and_sorted(): void
    {
        $owner = $this->login();
        $subject = $owner->subjects()->create(['name' => 'Biology', 'name_key' => 'biology']);
        foreach (['Zebra', 'Alpha', 'Beta'] as $title) {
            $this->postJson('/api/study-materials', $this->note(['title' => $title, 'subject_id' => $subject->id]))->assertCreated();
        }
        $this->getJson('/api/study-materials?sort=title&per_page=2')->assertJsonPath('meta.total', 3)->assertJsonPath('meta.last_page', 2)->assertJsonPath('data.0.title', 'Alpha')->assertJsonMissingPath('data.0.content');
        $this->getJson('/api/study-materials?page=2&sort=title&per_page=2')->assertJsonCount(1, 'data')->assertJsonPath('data.0.title', 'Zebra');
        $this->getJson('/api/study-materials?search=Alp&type=note&subject_id='.$subject->id)->assertJsonCount(1, 'data');
        $this->getJson('/api/study-materials?type=pdf')->assertJsonCount(0, 'data');
        $this->getJson('/api/study-materials?text=energy')->assertJsonCount(3, 'data')->assertJsonPath('data.0.excerpt', 'Cells use energy.');
        $this->getJson('/api/study-materials?sort=invalid')->assertUnprocessable();
        $this->login();
        $this->getJson('/api/study-materials')->assertJsonPath('meta.total', 0);
    }

    public function test_note_rename_content_edit_and_subject_change(): void
    {
        $user = $this->login();
        $subject = $user->subjects()->create(['name' => 'Math', 'name_key' => 'math']);
        $id = $this->postJson('/api/study-materials', $this->note())->json('data.id');
        $this->patchJson('/api/study-materials/'.$id, ['title' => 'New title', 'content' => 'Updated notes', 'subject_id' => $subject->id])->assertOk()->assertJsonPath('data.title', 'New title')->assertJsonPath('data.content', 'Updated notes')->assertJsonPath('data.subject.name', 'Math');
        $this->patchJson('/api/study-materials/'.$id, ['subject_id' => null])->assertOk()->assertJsonPath('data.subject_id', null);
    }

    public function test_other_users_subject_cannot_be_assigned_on_create_update_or_filter(): void
    {
        $first = $this->login();
        $subject = $first->subjects()->create(['name' => 'Private', 'name_key' => 'private']);
        $this->login();
        $this->postJson('/api/study-materials', $this->note(['subject_id' => $subject->id]))->assertUnprocessable();
        $id = $this->postJson('/api/study-materials', $this->note())->json('data.id');
        $this->patchJson('/api/study-materials/'.$id, ['subject_id' => $subject->id])->assertUnprocessable();
        $this->getJson('/api/study-materials?subject_id='.$subject->id)->assertUnprocessable();
    }

    public function test_private_file_is_downloadable_only_by_owner_with_safe_headers(): void
    {
        $this->login();
        $id = $this->postJson('/api/study-materials', ['title' => 'PDF', 'type' => 'pdf', 'file' => $this->pdf()])->json('data.id');
        $this->get('/api/study-materials/'.$id.'/file')->assertOk()->assertDownload('lesson.pdf')->assertHeader('Content-Type', 'application/pdf')->assertHeader('X-Content-Type-Options', 'nosniff')->assertHeader('Content-Security-Policy', "sandbox; default-src 'none'");
        $this->login();
        $this->getJson('/api/study-materials/'.$id.'/file')->assertNotFound();
    }

    public function test_material_ownership_on_all_record_operations(): void
    {
        $this->login();
        $id = $this->postJson('/api/study-materials', $this->note())->json('data.id');
        $this->login();
        $this->getJson('/api/study-materials/'.$id)->assertNotFound();
        $this->patchJson('/api/study-materials/'.$id, ['title' => 'Stolen'])->assertNotFound();
        $this->deleteJson('/api/study-materials/'.$id)->assertNotFound();
        $this->assertDatabaseCount('study_materials', 1);
    }

    public function test_client_cannot_modify_owner_paths_type_or_extraction_metadata(): void
    {
        $this->login();
        $id = $this->postJson('/api/study-materials', $this->note())->json('data.id');
        foreach (['user_id', 'file_path', 'mime_type', 'file_size', 'original_filename', 'extraction_status'] as $field) {
            $this->postJson('/api/study-materials', $this->note([$field => null]))->assertUnprocessable()->assertJsonValidationErrors($field);
            $this->patchJson('/api/study-materials/'.$id, [$field => null])->assertUnprocessable()->assertJsonValidationErrors($field);
        }
        $this->patchJson('/api/study-materials/'.$id, ['type' => 'pdf'])->assertUnprocessable();
        $id = $this->postJson('/api/study-materials', ['title' => 'TXT', 'type' => 'txt', 'file' => $this->txt()])->json('data.id');
        $this->patchJson('/api/study-materials/'.$id, ['content' => 'Replace extracted text'])->assertUnprocessable();
    }

    public function test_delete_removes_record_and_private_file(): void
    {
        $this->login();
        $id = $this->postJson('/api/study-materials', ['title' => 'TXT', 'type' => 'txt', 'file' => $this->txt()])->json('data.id');
        $path = StudyMaterial::findOrFail($id)->file_path;
        $this->deleteJson('/api/study-materials/'.$id)->assertNoContent();
        $this->assertDatabaseMissing('study_materials', ['id' => $id]);
        Storage::disk('materials')->assertMissing($path);
        $this->assertSame([], Storage::disk('materials')->allFiles());
    }

    public function test_subject_deletion_preserves_notes_and_files(): void
    {
        $user = $this->login();
        $subject = $user->subjects()->create(['name' => 'Math', 'name_key' => 'math']);
        $id = $this->postJson('/api/study-materials', $this->note(['subject_id' => $subject->id]))->json('data.id');
        $this->deleteJson('/api/subjects/'.$subject->id)->assertNoContent();
        $this->getJson('/api/study-materials/'.$id)->assertOk()->assertJsonPath('data.subject_id', null)->assertJsonPath('data.content', 'Cells use energy.');
    }

    public function test_pdf_without_text_has_honest_extraction_status(): void
    {
        $this->login();
        $this->postJson('/api/study-materials', ['title' => 'Image PDF', 'type' => 'pdf', 'file' => $this->pdf(false)])->assertCreated()->assertJsonPath('data.extraction_status', 'no_text')->assertJsonPath('data.content', null);
    }

    public function test_failed_database_insert_cleans_up_uploaded_file(): void
    {
        $this->login();
        StudyMaterial::creating(fn () => throw new \RuntimeException('Simulated database failure'));
        try {
            $this->postJson('/api/study-materials', ['title' => 'TXT', 'type' => 'txt', 'file' => $this->txt()])->assertStatus(503);
            $this->assertSame([], Storage::disk('materials')->allFiles());
            $this->assertDatabaseCount('study_materials', 0);
        } finally {
            StudyMaterial::flushEventListeners();
        }
    }

    public function test_failed_file_write_does_not_create_a_database_record(): void
    {
        $this->login();
        $disk = Storage::disk('materials');
        $failing = \Mockery::mock($disk);
        $failing->shouldReceive('putFileAs')->once()->andThrow(new \RuntimeException('Simulated disk failure'));
        Storage::shouldReceive('disk')->with('materials')->andReturn($failing);
        $this->postJson('/api/study-materials', ['title' => 'TXT', 'type' => 'txt', 'file' => $this->txt()])->assertStatus(503);
        $this->assertDatabaseCount('study_materials', 0);
        $this->assertSame([], $disk->allFiles());
    }

    public function test_failed_file_move_preserves_material_and_original_file(): void
    {
        $this->login();
        $id = $this->postJson('/api/study-materials', ['title' => 'TXT', 'type' => 'txt', 'file' => $this->txt()])->json('data.id');
        $path = StudyMaterial::findOrFail($id)->file_path;
        $disk = Storage::disk('materials');
        $failing = \Mockery::mock($disk);
        $failing->shouldReceive('move')->once()->andThrow(new \RuntimeException('Simulated disk failure'));
        Storage::shouldReceive('disk')->with('materials')->andReturn($failing);
        $this->deleteJson('/api/study-materials/'.$id)->assertStatus(503);
        $this->assertDatabaseHas('study_materials', ['id' => $id]);
        $disk->assertExists($path);
    }

    public function test_failed_note_update_preserves_content_and_returns_safe_error(): void
    {
        $this->login();
        $id = $this->postJson('/api/study-materials', $this->note())->json('data.id');
        StudyMaterial::updating(fn () => throw new \RuntimeException('Sensitive SQL content'));
        try {
            $this->patchJson('/api/study-materials/'.$id, ['content' => 'Changed private text'])->assertStatus(503)->assertJsonMissing(['message' => 'Sensitive SQL content']);
            $this->assertSame('Cells use energy.', StudyMaterial::findOrFail($id)->content);
        } finally {
            StudyMaterial::flushEventListeners();
        }
    }

    public function test_missing_file_has_a_safe_download_error_and_can_be_deleted(): void
    {
        $this->login();
        $id = $this->postJson('/api/study-materials', ['title' => 'TXT', 'type' => 'txt', 'file' => $this->txt()])->json('data.id');
        Storage::disk('materials')->delete(StudyMaterial::findOrFail($id)->file_path);
        $this->getJson('/api/study-materials/'.$id.'/file')->assertNotFound();
        $this->deleteJson('/api/study-materials/'.$id)->assertNoContent();
    }

    public function test_private_errors_do_not_expose_debug_traces_or_filesystem_paths(): void
    {
        config(['app.debug' => true]);
        $this->login();
        foreach (['/api/study-materials/9999', '/api/study-materials/9999/file'] as $url) {
            $this->getJson($url)->assertNotFound()->assertExactJson(['message' => 'The requested item was not found.'])->assertHeader('Cache-Control', 'no-store, private');
        }
        $this->patchJson('/api/subjects/9999', ['name' => 'Private'])->assertNotFound()->assertJsonMissingPath('trace')->assertJsonMissingPath('file');
    }

    public function test_failed_database_delete_restores_staged_file_and_row(): void
    {
        $this->login();
        $id = $this->postJson('/api/study-materials', ['title' => 'TXT', 'type' => 'txt', 'file' => $this->txt()])->json('data.id');
        $path = StudyMaterial::findOrFail($id)->file_path;
        StudyMaterial::deleting(fn () => throw new \RuntimeException('Simulated database failure'));
        try {
            $this->deleteJson('/api/study-materials/'.$id)->assertStatus(503);
            $this->assertDatabaseHas('study_materials', ['id' => $id]);
            Storage::disk('materials')->assertExists($path);
            $this->assertCount(1, Storage::disk('materials')->allFiles());
        } finally {
            StudyMaterial::flushEventListeners();
        }
    }
}
