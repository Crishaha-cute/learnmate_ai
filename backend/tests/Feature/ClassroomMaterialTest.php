<?php

namespace Tests\Feature;

use App\Models\Classroom;
use App\Models\ClassroomEnrollment;
use App\Models\ClassroomMaterial;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ClassroomMaterialTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new \LogicException('Classroom material tests require isolated in-memory SQLite.');
        }
        $this->artisan('migrate', ['--no-interaction' => true])->assertExitCode(0);
    }

    private function makeUser(string $role): User
    {
        $user = User::factory()->create();
        $user->role = $role;
        $user->save();

        return $user;
    }

    private function makeClassroom(User $teacher): Classroom
    {
        return Classroom::create([
            'teacher_id' => $teacher->id,
            'name' => 'Biology 101',
            'subject' => 'Biology',
            'join_code' => Classroom::generateUniqueJoinCode(),
        ]);
    }

    public function test_teacher_can_upload_edit_download_and_delete_txt_material(): void
    {
        Storage::fake('local');
        $teacher = $this->makeUser(User::ROLE_TEACHER);
        $classroom = $this->makeClassroom($teacher);

        $file = UploadedFile::fake()->createWithContent('cell-notes.txt', "Mitochondria is the powerhouse of the cell.\n");

        $upload = $this->actingAs($teacher)->post("/api/teacher/classrooms/{$classroom->id}/materials", [
            'title' => 'Cell Biology Notes',
            'description' => 'Chapter 1 review',
            'file' => $file,
        ]);

        $upload->assertCreated()
            ->assertJsonPath('material.title', 'Cell Biology Notes')
            ->assertJsonPath('material.file_type', 'txt')
            ->assertJsonPath('material.extraction_status', 'complete');

        $materialId = $upload->json('material.id');
        $record = ClassroomMaterial::findOrFail($materialId);
        Storage::disk('local')->assertExists($record->file_path);
        $this->assertStringContainsString('Mitochondria', (string) $record->extracted_text);

        $this->actingAs($teacher)->putJson("/api/materials/{$materialId}", [
            'title' => 'Cell Biology Notes v2',
            'description' => 'Updated review',
        ])->assertOk()->assertJsonPath('material.title', 'Cell Biology Notes v2');

        $this->actingAs($teacher)->get("/api/materials/{$materialId}/download")
            ->assertOk();

        $filePath = $record->file_path;
        $this->actingAs($teacher)->deleteJson("/api/materials/{$materialId}")
            ->assertNoContent();

        $this->assertDatabaseMissing('classroom_materials', ['id' => $materialId]);
        Storage::disk('local')->assertMissing($filePath);
    }

    public function test_invalid_file_types_and_oversized_files_are_rejected(): void
    {
        Storage::fake('local');
        $teacher = $this->makeUser(User::ROLE_TEACHER);
        $classroom = $this->makeClassroom($teacher);

        $badFile = UploadedFile::fake()->create('image.png', 100, 'image/png');
        $this->actingAs($teacher)
            ->postJson("/api/teacher/classrooms/{$classroom->id}/materials", [
                'title' => 'Invalid File',
                'file' => $badFile,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('file');

        $tooLarge = UploadedFile::fake()->create('huge.pdf', 25000, 'application/pdf');
        $this->actingAs($teacher)
            ->postJson("/api/teacher/classrooms/{$classroom->id}/materials", [
                'title' => 'Huge File',
                'file' => $tooLarge,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('file');
    }

    public function test_enrolled_students_can_access_while_non_enrolled_and_other_teachers_are_blocked(): void
    {
        Storage::fake('local');
        $teacherA = $this->makeUser(User::ROLE_TEACHER);
        $teacherB = $this->makeUser(User::ROLE_TEACHER);
        $enrolledStudent = $this->makeUser(User::ROLE_STUDENT);
        $outsiderStudent = $this->makeUser(User::ROLE_STUDENT);

        $classroom = $this->makeClassroom($teacherA);
        ClassroomEnrollment::create([
            'classroom_id' => $classroom->id,
            'student_id' => $enrolledStudent->id,
            'status' => 'active',
        ]);

        $file = UploadedFile::fake()->createWithContent('study.txt', 'Key biology terms');
        $upload = $this->actingAs($teacherA)->post("/api/teacher/classrooms/{$classroom->id}/materials", [
            'title' => 'Study Sheet',
            'file' => $file,
        ])->assertCreated();

        $materialId = $upload->json('material.id');

        // Enrolled student can list, view, and download
        $this->actingAs($enrolledStudent)->getJson("/api/classrooms/{$classroom->id}/materials")
            ->assertOk()->assertJsonCount(1, 'materials');
        $this->actingAs($enrolledStudent)->getJson("/api/materials/{$materialId}")
            ->assertOk()->assertJsonPath('material.title', 'Study Sheet');
        $this->actingAs($enrolledStudent)->get("/api/materials/{$materialId}/download")
            ->assertOk();

        // Enrolled student cannot edit or delete
        $this->actingAs($enrolledStudent)->putJson("/api/materials/{$materialId}", ['title' => 'Hack'])->assertForbidden();
        $this->actingAs($enrolledStudent)->deleteJson("/api/materials/{$materialId}")->assertForbidden();

        // Non-enrolled student cannot access
        $this->actingAs($outsiderStudent)->getJson("/api/classrooms/{$classroom->id}/materials")->assertForbidden();
        $this->actingAs($outsiderStudent)->getJson("/api/materials/{$materialId}")->assertForbidden();
        $this->actingAs($outsiderStudent)->get("/api/materials/{$materialId}/download")->assertForbidden();

        // Other teacher cannot access or modify
        $this->actingAs($teacherB)->getJson("/api/classrooms/{$classroom->id}/materials")->assertForbidden();
        $this->actingAs($teacherB)->putJson("/api/materials/{$materialId}", ['title' => 'Hack'])->assertForbidden();
        $this->actingAs($teacherB)->deleteJson("/api/materials/{$materialId}")->assertForbidden();
    }
}
