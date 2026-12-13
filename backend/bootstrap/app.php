<?php

use App\Http\Middleware\EnsureRole;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->trustProxies(at: '*');
        $middleware->statefulApi();
        $middleware->alias([
            'role' => EnsureRole::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Private library errors never include debug traces, SQL, or local paths,
        // even when the rest of this development application has debug enabled.
        $exceptions->respond(function (Response $response) {
            if (request()->is('api/study-materials*', 'api/subjects*', 'api/progress/*', 'api/learning-sessions*', 'api/practice-quiz/*', 'api/flashcards*', 'api/ai/*', 'api/generated-quiz-sessions*', 'api/rewards*', 'api/pet*', 'api/face-auth*', 'api/email/*', 'api/teacher*', 'api/student*', 'api/classrooms*', 'api/materials*', 'forgot-password', 'reset-password') && $response instanceof JsonResponse && $response->getStatusCode() >= 400) {
                $status = $response->getStatusCode();
                $payload = $response->getData(true);
                $safe = ['message' => $status >= 500 ? 'Your request could not be completed. Please try again.' : ($status === 404 ? 'The requested item was not found.' : ($payload['message'] ?? 'The request could not be completed.'))];
                if ($status === 422 && isset($payload['errors'])) {
                    $safe['errors'] = $payload['errors'];
                }
                $response->setData($safe);
                $response->headers->set('Cache-Control', 'private, no-store');
            }

            return $response;
        });
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*', 'login', 'register', 'logout', 'sanctum/*') || $request->expectsJson(),
        );
    })->create();
