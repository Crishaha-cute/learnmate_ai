<?php

use Smalot\PdfParser\Config;
use Smalot\PdfParser\Parser;

// Run in a bounded child process: never bootstrap Laravel or log document contents.
require dirname(__DIR__).'/vendor/autoload.php';

try {
    $config = new Config;
    $config->setDecodeMemoryLimit(16 * 1024 * 1024);
    $document = (new Parser([], $config))->parseFile($argv[1]);
    if (count($document->getPages()) === 0) {
        throw new RuntimeException('No pages');
    }
    $text = trim($document->getText());
    if (! mb_check_encoding($text, 'UTF-8')) {
        throw new RuntimeException('Invalid text');
    }
    if (strlen($text) > 1000000) {
        echo json_encode(['content' => mb_strcut($text, 0, 1000000, 'UTF-8'), 'extraction_status' => 'limited', 'extraction_error' => 'Only the first 1 MB of extracted text is available.']);
    } else {
        echo json_encode(['content' => $text === '' ? null : $text, 'extraction_status' => $text === '' ? 'no_text' : 'complete', 'extraction_error' => $text === '' ? 'No extractable text found. Use Extract scanned text to read scanned pages with Gemini.' : null]);
    }
} catch (Throwable) {
    // Exception messages from parsers may contain document data or private paths.
    exit(2);
}
