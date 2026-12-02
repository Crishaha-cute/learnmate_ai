<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;
use PhpOffice\PhpPresentation\AbstractShape;
use PhpOffice\PhpPresentation\IOFactory as PresentationIOFactory;
use PhpOffice\PhpPresentation\Shape\Group as PresentationGroup;
use PhpOffice\PhpPresentation\Shape\RichText as PresentationRichText;
use PhpOffice\PhpPresentation\Shape\Table as PresentationTable;
use PhpOffice\PhpWord\Element\AbstractContainer;
use PhpOffice\PhpWord\Element\AbstractElement;
use PhpOffice\PhpWord\Element\Table as WordTable;
use PhpOffice\PhpWord\Element\Text as WordText;
use PhpOffice\PhpWord\Element\TextRun as WordTextRun;
use PhpOffice\PhpWord\Element\Title as WordTitle;
use PhpOffice\PhpWord\IOFactory as WordIOFactory;
use Symfony\Component\Process\PhpExecutableFinder;
use Symfony\Component\Process\Process;

class MaterialTextExtractor
{
    private const MAX_EXTRACTED_BYTES = 1000000;

    public function isValidMimeForExtension(string $extension, string $mime): bool
    {
        return match ($extension) {
            'pdf' => $mime === 'application/pdf',
            'txt' => in_array($mime, ['text/plain', 'application/x-empty'], true),
            'pptx' => in_array($mime, [
                'application/vnd.openxmlformats-officedocument.presentationml.presentation',
                'application/zip',
                'application/x-zip-compressed',
                'application/octet-stream',
            ], true),
            'docx' => in_array($mime, [
                'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                'application/zip',
                'application/x-zip-compressed',
                'application/octet-stream',
            ], true),
            default => false,
        };
    }

    public function canonicalMimeForExtension(string $extension): string
    {
        return match ($extension) {
            'pdf' => 'application/pdf',
            'pptx' => 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            default => 'text/plain',
        };
    }

    public function extract(UploadedFile $file, string $type): array
    {
        if ($type === 'pptx') {
            return $this->extractPptx($file);
        }
        if ($type === 'docx') {
            return $this->extractDocx($file);
        }
        if ($type === 'txt') {
            $text = file_get_contents($file->getRealPath());
            $text = preg_replace('/^\xEF\xBB\xBF/', '', $text);
            if (strlen($text) > self::MAX_EXTRACTED_BYTES || ! mb_check_encoding($text, 'UTF-8') || preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', $text) || trim($text) === '') {
                throw ValidationException::withMessages(['file' => 'Use a non-empty UTF-8 text file without binary content, up to 1 MB of text.']);
            }

            return ['content' => $text, 'extraction_status' => 'complete', 'extraction_error' => null];
        }
        $handle = fopen($file->getRealPath(), 'rb');
        $header = fread($handle, 8);
        fseek($handle, max(0, $file->getSize() - 1024));
        $tail = stream_get_contents($handle);
        fclose($handle);
        if (! str_starts_with($header, '%PDF-') || ! str_contains($tail, '%%EOF')) {
            throw ValidationException::withMessages(['file' => 'This file is not a complete PDF.']);
        }
        // Process argument arrays prevent shell interpolation of filenames.
        $php = (new PhpExecutableFinder)->find(false);
        if (! $php) {
            throw ValidationException::withMessages(['file' => 'PDF extraction requires PHP CLI on the server. Please contact the administrator.']);
        }
        $process = new Process([$php, '-d', 'memory_limit=128M', '-d', 'display_errors=0', '-d', 'log_errors=0', base_path('scripts/extract-pdf.php'), $file->getRealPath()]);
        $process->setTimeout(15);
        try {
            $process->run();
            $result = $process->isSuccessful() ? json_decode($process->getOutput(), true, 8, JSON_THROW_ON_ERROR) : null;
        } catch (\Throwable) {
            $result = null;
        }
        if (! is_array($result) || ! isset($result['extraction_status'])) {
            throw ValidationException::withMessages(['file' => 'This PDF could not be read safely. It may be malformed, encrypted, or too complex. Please export a simpler PDF.']);
        }

        return $result;
    }

    public function extractDocx(UploadedFile $file): array
    {
        $this->assertValidOfficeZip($file, 'word/document.xml', 'This Word document could not be read. It may be password-protected, malformed, or unsupported.');

        try {
            $phpWord = WordIOFactory::load($file->getRealPath(), 'Word2007');
            $blocks = [];
            foreach ($phpWord->getSections() as $section) {
                foreach ($section->getElements() as $element) {
                    $this->collectWordElementText($element, $blocks);
                }
            }
        } catch (\Throwable) {
            throw ValidationException::withMessages([
                'file' => 'This Word document could not be read. It may be password-protected, malformed, or unsupported.',
            ]);
        }

        return $this->finalizeExtractedText(
            implode("\n\n", $blocks),
            'No readable text was found in this Word document.'
        );
    }

    public function extractPptx(UploadedFile $file): array
    {
        $this->assertValidOfficeZip($file, 'ppt/presentation.xml', 'This PowerPoint presentation could not be read. It may be password-protected, malformed, or unsupported.');

        try {
            $reader = PresentationIOFactory::createReader('PowerPoint2007');
            $presentation = $reader->load($file->getRealPath());
            $slides = [];
            foreach ($presentation->getAllSlides() as $index => $slide) {
                $slideNumber = $index + 1;
                $lines = [];
                foreach ($slide->getShapeCollection() as $shape) {
                    $this->collectPresentationShapeText($shape, $lines);
                }
                if ($lines !== []) {
                    $slides[] = "SLIDE {$slideNumber}:\n".implode("\n", $lines);
                }
            }
        } catch (\Throwable) {
            throw ValidationException::withMessages([
                'file' => 'This PowerPoint presentation could not be read. It may be password-protected, malformed, or unsupported.',
            ]);
        }

        return $this->finalizeExtractedText(
            implode("\n\n", $slides),
            'No readable text was found in this PowerPoint presentation.'
        );
    }

    private function assertValidOfficeZip(UploadedFile $file, string $requiredEntry, string $errorMessage): void
    {
        if (! class_exists(\ZipArchive::class)) {
            throw ValidationException::withMessages(['file' => 'Office document extraction requires the PHP zip extension on the server.']);
        }

        $zip = new \ZipArchive;
        if ($zip->open($file->getRealPath()) !== true) {
            throw ValidationException::withMessages(['file' => $errorMessage]);
        }

        try {
            if ($zip->locateName('EncryptionInfo') !== false || $zip->locateName('EncryptedPackage') !== false) {
                throw ValidationException::withMessages(['file' => $errorMessage]);
            }
            if ($zip->locateName($requiredEntry) === false) {
                throw ValidationException::withMessages(['file' => $errorMessage]);
            }
        } finally {
            $zip->close();
        }
    }

    private function finalizeExtractedText(string $text, string $emptyMessage): array
    {
        $clean = trim($text);
        if ($clean === '') {
            return [
                'content' => null,
                'extraction_status' => 'no_text',
                'extraction_error' => $emptyMessage,
            ];
        }

        if (strlen($clean) > self::MAX_EXTRACTED_BYTES) {
            return [
                'content' => mb_strcut($clean, 0, self::MAX_EXTRACTED_BYTES, 'UTF-8'),
                'extraction_status' => 'limited',
                'extraction_error' => 'Only the first 1 MB of extracted text is available.',
            ];
        }

        return [
            'content' => $clean,
            'extraction_status' => 'complete',
            'extraction_error' => null,
        ];
    }

    /**
     * @param  array<int, string>  $blocks
     */
    private function collectWordElementText(AbstractElement $element, array &$blocks): void
    {
        if ($element instanceof WordTitle) {
            $text = $element->getText();
            if ($text instanceof AbstractElement) {
                $inline = $this->extractInlineWordText($text);
            } else {
                $inline = trim((string) $text);
            }
            if ($inline !== '') {
                $blocks[] = $inline;
            }

            return;
        }

        if ($element instanceof WordTable) {
            foreach ($element->getRows() as $row) {
                $cells = [];
                foreach ($row->getCells() as $cell) {
                    $cellBlocks = [];
                    foreach ($cell->getElements() as $cellElement) {
                        $this->collectWordElementText($cellElement, $cellBlocks);
                    }
                    $cellText = trim(implode(' ', $cellBlocks));
                    if ($cellText !== '') {
                        $cells[] = $cellText;
                    }
                }
                if ($cells !== []) {
                    $blocks[] = implode(' | ', $cells);
                }
            }

            return;
        }

        if ($element instanceof WordTextRun) {
            $inline = $this->extractInlineWordText($element);
            if ($inline !== '') {
                $blocks[] = $inline;
            }

            return;
        }

        if ($element instanceof WordText) {
            $text = trim((string) $element->getText());
            if ($text !== '') {
                $blocks[] = $text;
            }

            return;
        }

        if ($element instanceof AbstractContainer) {
            foreach ($element->getElements() as $child) {
                $this->collectWordElementText($child, $blocks);
            }

            return;
        }

        if (method_exists($element, 'getText')) {
            $raw = $element->getText();
            if (is_string($raw) && trim($raw) !== '') {
                $blocks[] = trim($raw);
            }
        }
    }

    private function extractInlineWordText(AbstractElement $element): string
    {
        if ($element instanceof WordText) {
            return (string) $element->getText();
        }
        if ($element instanceof AbstractContainer) {
            $parts = [];
            foreach ($element->getElements() as $child) {
                $part = $this->extractInlineWordText($child);
                if ($part !== '') {
                    $parts[] = $part;
                }
            }

            return trim(implode('', $parts));
        }
        if (method_exists($element, 'getText')) {
            $raw = $element->getText();

            return is_string($raw) ? trim($raw) : '';
        }

        return '';
    }

    /**
     * @param  array<int, string>  $lines
     */
    private function collectPresentationShapeText(AbstractShape $shape, array &$lines): void
    {
        if ($shape instanceof PresentationRichText) {
            foreach ($shape->getParagraphs() as $paragraph) {
                $parts = [];
                foreach ($paragraph->getRichTextElements() as $textElement) {
                    if (method_exists($textElement, 'getText')) {
                        $text = (string) $textElement->getText();
                        if ($text !== '') {
                            $parts[] = $text;
                        }
                    }
                }
                $line = trim(implode('', $parts));
                if ($line !== '') {
                    $lines[] = $line;
                }
            }

            return;
        }

        if ($shape instanceof PresentationTable) {
            foreach ($shape->getRows() as $row) {
                $cells = [];
                foreach ($row->getCells() as $cell) {
                    $cellLines = [];
                    foreach ($cell->getParagraphs() as $paragraph) {
                        $parts = [];
                        foreach ($paragraph->getRichTextElements() as $textElement) {
                            if (method_exists($textElement, 'getText')) {
                                $text = (string) $textElement->getText();
                                if ($text !== '') {
                                    $parts[] = $text;
                                }
                            }
                        }
                        $line = trim(implode('', $parts));
                        if ($line !== '') {
                            $cellLines[] = $line;
                        }
                    }
                    $cellText = trim(implode(' ', $cellLines));
                    if ($cellText !== '') {
                        $cells[] = $cellText;
                    }
                }
                if ($cells !== []) {
                    $lines[] = implode(' | ', $cells);
                }
            }

            return;
        }

        if ($shape instanceof PresentationGroup) {
            foreach ($shape->getShapeCollection() as $child) {
                $this->collectPresentationShapeText($child, $lines);
            }
        }
    }
}
