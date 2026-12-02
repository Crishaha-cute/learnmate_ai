<?php

namespace Tests\Feature;

use App\Models\Classroom;
use App\Models\ClassroomEnrollment;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use PhpOffice\PhpPresentation\IOFactory as PresentationIOFactory;
use PhpOffice\PhpPresentation\PhpPresentation;
use PhpOffice\PhpWord\IOFactory as WordIOFactory;
use PhpOffice\PhpWord\PhpWord;
use Tests\TestCase;

class OfficeDocumentSupportTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new \LogicException('Feature tests require isolated SQLite.');
        }
        $this->artisan('migrate', ['--no-interaction' => true])->assertExitCode(0);
        Storage::fake('materials');
        Storage::fake('local');
        config([
            'ai.gemini_key' => 'test-learning-key',
            'ai.gemini_chatbot_key' => 'test-chatbot-key',
            'ai.gemini_model' => 'gemini-3.8-flash',
        ]);
        Http::preventStrayRequests();
    }

    private function createStudent(): User
    {
        $user = User::factory()->create(['role' => User::ROLE_STUDENT]);
        $user->pet()->create(['species' => 'dragon', 'name' => 'Atlas']);

        return $user;
    }

    private function createTeacher(): User
    {
        return User::factory()->create(['role' => User::ROLE_TEACHER]);
    }

    private function makeDocx(string $filename = 'notes.docx', bool $empty = false): UploadedFile
    {
        $phpWord = new PhpWord;
        $section = $phpWord->addSection();
        if (! $empty) {
            $section->addTitle('Algorithms Overview', 1);
            $section->addText('Binary search runs in logarithmic time.');
            $table = $section->addTable();
            $table->addRow();
            $table->addCell(2000)->addText('Algorithm');
            $table->addCell(2000)->addText('Complexity');
            $table->addRow();
            $table->addCell(2000)->addText('Merge Sort');
            $table->addCell(2000)->addText('O(n log n)');
        }

        $tmp = tempnam(sys_get_temp_dir(), 'docx_');
        WordIOFactory::createWriter($phpWord, 'Word2007')->save($tmp);
        $bytes = (string) file_get_contents($tmp);
        @unlink($tmp);

        return UploadedFile::fake()->createWithContent($filename, $bytes);
    }

    private function makePptx(string $filename = 'slides.pptx', bool $empty = false): UploadedFile
    {
        $presentation = new PhpPresentation;
        $slide1 = $presentation->getActiveSlide();
        if (! $empty) {
            $shape1 = $slide1->createRichTextShape()->setHeight(100)->setWidth(400)->setOffsetX(20)->setOffsetY(20);
            $shape1->createTextRun('Introduction to Networks');
            $shape2 = $slide1->createRichTextShape()->setHeight(100)->setWidth(400)->setOffsetX(20)->setOffsetY(140);
            $shape2->createTextRun('TCP provides reliable byte-stream delivery.');

            $slide2 = $presentation->createSlide();
            $shape3 = $slide2->createRichTextShape()->setHeight(100)->setWidth(400)->setOffsetX(20)->setOffsetY(20);
            $shape3->createTextRun('HTTP Basics');
            $table = $slide2->createTableShape(2)->setHeight(100)->setWidth(400)->setOffsetX(20)->setOffsetY(140);
            $row = $table->createRow();
            $row->nextCell()->createTextRun('Method');
            $row->nextCell()->createTextRun('Purpose');
            $row2 = $table->createRow();
            $row2->nextCell()->createTextRun('GET');
            $row2->nextCell()->createTextRun('Retrieve resource');
        }

        $tmp = tempnam(sys_get_temp_dir(), 'pptx_');
        PresentationIOFactory::createWriter($presentation, 'PowerPoint2007')->save($tmp);
        $bytes = (string) file_get_contents($tmp);
        @unlink($tmp);

        return UploadedFile::fake()->createWithContent($filename, $bytes);
    }

    public function test_student_can_upload_extract_download_and_delete_docx_and_pptx(): void
    {
        $student = $this->createStudent();
        $subject = $student->subjects()->create(['name' => 'CS101', 'name_key' => 'cs101']);
        $this->actingAs($student, 'sanctum');

        $docxResponse = $this->post('/api/study-materials', [
            'title' => 'Algorithms Notes',
            'type' => 'docx',
            'subject_id' => $subject->id,
            'file' => $this->makeDocx(),
        ], ['Accept' => 'application/json'])->assertCreated();

        $docxId = $docxResponse->json('data.id');
        $docxContent = $docxResponse->json('data.content');
        $this->assertStringContainsString('Algorithms Overview', $docxContent);
        $this->assertStringContainsString('Binary search runs in logarithmic time.', $docxContent);
        $this->assertStringContainsString('Merge Sort | O(n log n)', $docxContent);

        $pptxResponse = $this->post('/api/study-materials', [
            'title' => 'Networks Deck',
            'type' => 'pptx',
            'subject_id' => $subject->id,
            'file' => $this->makePptx(),
        ], ['Accept' => 'application/json'])->assertCreated();

        $pptxId = $pptxResponse->json('data.id');
        $pptxContent = $pptxResponse->json('data.content');
        $this->assertStringContainsString('SLIDE 1:', $pptxContent);
        $this->assertStringContainsString('Introduction to Networks', $pptxContent);
        $this->assertStringContainsString('SLIDE 2:', $pptxContent);
        $this->assertStringContainsString('GET | Retrieve resource', $pptxContent);
        $this->assertLessThan(strpos($pptxContent, 'SLIDE 2:'), strpos($pptxContent, 'SLIDE 1:'));

        $this->get("/api/study-materials/{$docxId}/file")->assertOk();
        $this->get("/api/study-materials/{$pptxId}/file")->assertOk();

        $this->deleteJson("/api/study-materials/{$docxId}")->assertNoContent();
        $this->assertDatabaseMissing('study_materials', ['id' => $docxId]);
        $this->assertCount(1, Storage::disk('materials')->allFiles());
    }

    public function test_empty_malformed_and_oversized_office_files_are_handled_safely(): void
    {
        $student = $this->createStudent();
        $subject = $student->subjects()->create(['name' => 'CS101', 'name_key' => 'cs101']);
        $this->actingAs($student, 'sanctum');

        // Empty DOCX & PPTX succeed with no_text status
        $this->post('/api/study-materials', [
            'title' => 'Empty Docx',
            'type' => 'docx',
            'subject_id' => $subject->id,
            'file' => $this->makeDocx('empty.docx', true),
        ], ['Accept' => 'application/json'])->assertCreated()
            ->assertJsonPath('data.extraction_status', 'no_text');

        $this->post('/api/study-materials', [
            'title' => 'Empty Pptx',
            'type' => 'pptx',
            'subject_id' => $subject->id,
            'file' => $this->makePptx('empty.pptx', true),
        ], ['Accept' => 'application/json'])->assertCreated()
            ->assertJsonPath('data.extraction_status', 'no_text');

        // Disguised / malformed files are rejected
        $this->post('/api/study-materials', [
            'title' => 'Fake Docx',
            'type' => 'docx',
            'subject_id' => $subject->id,
            'file' => UploadedFile::fake()->createWithContent('fake.docx', 'not a zip file'),
        ], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonValidationErrors('file');

        // Oversized file (> 10 MB) rejected
        $this->post('/api/study-materials', [
            'title' => 'Huge Docx',
            'type' => 'docx',
            'subject_id' => $subject->id,
            'file' => UploadedFile::fake()->create('huge.docx', 11000, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
        ], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonValidationErrors('file');
    }

    public function test_student_ownership_and_teacher_classroom_material_permissions(): void
    {
        $teacher = $this->createTeacher();
        $enrolledStudent = $this->createStudent();
        $otherStudent = $this->createStudent();

        $classroom = Classroom::create([
            'teacher_id' => $teacher->id,
            'name' => 'Software Engineering',
            'subject' => 'CS202',
            'join_code' => 'SE2026',
            'join_code_enabled' => true,
        ]);
        ClassroomEnrollment::create([
            'classroom_id' => $classroom->id,
            'student_id' => $enrolledStudent->id,
            'status' => 'active',
        ]);

        // Teacher uploads DOCX & PPTX to classroom
        $this->actingAs($teacher, 'sanctum');
        $docxRes = $this->post("/api/teacher/classrooms/{$classroom->id}/materials", [
            'title' => 'Lecture Notes',
            'file' => $this->makeDocx(),
        ], ['Accept' => 'application/json'])->assertCreated();
        $materialId = $docxRes->json('material.id');

        $this->post("/api/teacher/classrooms/{$classroom->id}/materials", [
            'title' => 'Lecture Slides',
            'file' => $this->makePptx(),
        ], ['Accept' => 'application/json'])->assertCreated();

        // Enrolled student can view & download; other student is blocked
        $this->actingAs($enrolledStudent, 'sanctum');
        $this->getJson("/api/materials/{$materialId}")->assertOk();
        $this->get("/api/materials/{$materialId}/download")->assertOk();

        // Student private document cannot be accessed by another student
        $subject = $enrolledStudent->subjects()->create(['name' => 'Math', 'name_key' => 'math']);
        $privateDoc = $this->post('/api/study-materials', [
            'title' => 'Private Docx',
            'type' => 'docx',
            'subject_id' => $subject->id,
            'file' => $this->makeDocx(),
        ], ['Accept' => 'application/json'])->assertCreated();
        $privateId = $privateDoc->json('data.id');

        $this->actingAs($otherStudent, 'sanctum');
        $this->getJson("/api/materials/{$materialId}")->assertForbidden();
        $this->getJson("/api/study-materials/{$privateId}")->assertNotFound();
        $this->get("/api/study-materials/{$privateId}/file")->assertNotFound();
    }

    public function test_ai_assistant_quizzes_and_flashcards_use_extracted_docx_and_pptx_content(): void
    {
        $this->withoutMiddleware(\Illuminate\Routing\Middleware\ThrottleRequests::class);
        $student = $this->createStudent();
        $subject = $student->subjects()->create(['name' => 'CS101', 'name_key' => 'cs101']);
        $this->actingAs($student, 'sanctum');

        $docxId = $this->post('/api/study-materials', [
            'title' => 'Algorithms',
            'type' => 'docx',
            'subject_id' => $subject->id,
            'file' => $this->makeDocx(),
        ], ['Accept' => 'application/json'])->assertCreated()->json('data.id');

        $pptxId = $this->post('/api/study-materials', [
            'title' => 'Networks',
            'type' => 'pptx',
            'subject_id' => $subject->id,
            'file' => $this->makePptx(),
        ], ['Accept' => 'application/json'])->assertCreated()->json('data.id');

        $wrap = fn (array $value) => ['candidates' => [['finishReason' => 'STOP', 'content' => ['parts' => [['text' => json_encode($value)]]]]]];
        Http::fake(['generativelanguage.googleapis.com/*' => Http::sequence()
            ->push($wrap(['answer' => 'Binary search is O(log n).']))
            ->push($wrap(['answer' => 'TCP is reliable.']))
            ->push($wrap(['cards' => [['front' => 'What is Merge Sort?', 'back' => 'O(n log n)']]]))
            ->push($wrap(['questions' => [
                ['type' => 'true_false', 'prompt' => 'TCP provides reliable delivery.', 'options' => ['True', 'False'], 'answers' => ['True'], 'explanation' => 'Slide 1 states this.'],
            ]])),
        ]);

        $this->postJson('/api/ai/assistant', ['question' => 'Summarize binary search', 'material_id' => $docxId])->assertOk();
        $this->postJson('/api/ai/assistant', ['question' => 'Explain TCP', 'material_id' => $pptxId])->assertOk();
        $this->postJson('/api/ai/flashcards', ['material_id' => $docxId, 'count' => 1])->assertCreated();
        $this->postJson('/api/ai/quizzes', ['material_id' => $pptxId, 'formats' => ['true_false'], 'difficulty' => 'easy', 'count' => 1])->assertCreated();

        $recorded = Http::recorded();
        $this->assertCount(4, $recorded);
        $this->assertTrue($recorded[0][0]->hasHeader('x-goog-api-key', 'test-chatbot-key')
            && str_contains($recorded[0][0]['contents'][0]['parts'][0]['text'], 'Binary search runs in logarithmic time.'));
        $this->assertTrue($recorded[1][0]->hasHeader('x-goog-api-key', 'test-chatbot-key')
            && str_contains($recorded[1][0]['contents'][0]['parts'][0]['text'], 'TCP provides reliable byte-stream delivery.'));
        $this->assertTrue($recorded[2][0]->hasHeader('x-goog-api-key', 'test-learning-key')
            && str_contains($recorded[2][0]['contents'][0]['parts'][0]['text'], 'Merge Sort | O(n log n)'));
        $this->assertTrue($recorded[3][0]->hasHeader('x-goog-api-key', 'test-learning-key')
            && str_contains($recorded[3][0]['contents'][0]['parts'][0]['text'], 'SLIDE 1:'));
    }

    public function test_txt_upload_regression_still_works(): void
    {
        $student = $this->createStudent();
        $subject = $student->subjects()->create(['name' => 'History', 'name_key' => 'history']);
        $this->actingAs($student, 'sanctum');

        $res = $this->post('/api/study-materials', [
            'title' => 'Plain Text Notes',
            'type' => 'txt',
            'subject_id' => $subject->id,
            'file' => UploadedFile::fake()->createWithContent('notes.txt', 'Plain text study notes.'),
        ], ['Accept' => 'application/json'])->assertCreated();

        $id = $res->json('data.id');
        $this->get("/api/study-materials/{$id}/file")->assertOk();
        $this->deleteJson("/api/study-materials/{$id}")->assertNoContent();
    }
}
