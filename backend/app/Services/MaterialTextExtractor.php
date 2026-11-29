<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;
use Symfony\Component\Process\PhpExecutableFinder;
use Symfony\Component\Process\Process;

class MaterialTextExtractor
{
    public function extract(UploadedFile $file, string $type): array
    {
        if ($type === 'pptx') {
            return $this->extractPptx($file);
        }
        if ($type === 'txt') {
            $text = file_get_contents($file->getRealPath());
            $text = preg_replace('/^\xEF\xBB\xBF/', '', $text);
            if (strlen($text) > 1000000 || ! mb_check_encoding($text, 'UTF-8') || preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', $text) || trim($text) === '') {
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

    public function extractPptx(UploadedFile $file): array
    {
        if (! class_exists(\ZipArchive::class)) {
            return ['content' => null, 'extraction_status' => 'pending', 'extraction_error' => 'PPTX text extraction requires PHP zip extension.'];
        }

        $zip = new \ZipArchive;
        if ($zip->open($file->getRealPath()) !== true) {
            throw ValidationException::withMessages(['file' => 'This file is not a valid PPTX presentation.']);
        }

        try {
            if ($zip->locateName('[Content_Types].xml') === false && $zip->locateName('ppt/presentation.xml') === false) {
                throw ValidationException::withMessages(['file' => 'This file is not a valid PPTX presentation.']);
            }

            $slideNames = [];
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $name = $zip->getNameIndex($i);
                if (is_string($name) && preg_match('#^ppt/slides/slide(\d+)\.xml$#', $name, $m)) {
                    $slideNames[(int) $m[1]] = $name;
                }
            }
            ksort($slideNames);

            $chunks = [];
            foreach ($slideNames as $slideNumber => $entryName) {
                $xml = $zip->getFromName($entryName);
                if (! is_string($xml) || $xml === '') {
                    continue;
                }
                $dom = new \DOMDocument;
                $prev = libxml_use_internal_errors(true);
                $loaded = $dom->loadXML($xml, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
                libxml_clear_errors();
                libxml_use_internal_errors($prev);
                if (! $loaded) {
                    continue;
                }
                $texts = [];
                foreach ($dom->getElementsByTagName('t') as $node) {
                    $val = trim($node->textContent);
                    if ($val !== '') {
                        $texts[] = $val;
                    }
                }
                if ($texts !== []) {
                    $chunks[] = "Slide {$slideNumber}:\n".implode(' ', $texts);
                }
            }

            $content = mb_substr(implode("\n\n", $chunks), 0, 1000000);
            if (trim($content) === '') {
                return ['content' => null, 'extraction_status' => 'partial', 'extraction_error' => 'No extractable slide text found.'];
            }

            return ['content' => $content, 'extraction_status' => 'complete', 'extraction_error' => null];
        } finally {
            $zip->close();
        }
    }
}
