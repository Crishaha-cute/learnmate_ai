<?php

$allowAnyLocalOrigin = env('APP_ENV') === 'local'
    && filter_var(env('LOCAL_NETWORK_ACCESS', false), FILTER_VALIDATE_BOOL);

return [
    'paths' => ['api/*', 'sanctum/csrf-cookie', 'login', 'register', 'logout'],
    'allowed_methods' => ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    // Credentialed CORS cannot use `*`. A pattern makes Laravel echo a matching
    // local origin while keeping production origins explicitly configured.
    'allowed_origins' => $allowAnyLocalOrigin ? [] : array_values(array_unique(array_filter(array_map('trim', [
        env('FRONTEND_URL', 'http://localhost:5173'),
        ...explode(',', env('FRONTEND_ADDITIONAL_ORIGINS', '')),
    ])))),
    'allowed_origins_patterns' => $allowAnyLocalOrigin ? ['#^https?://.+$#'] : [],
    'allowed_headers' => ['Accept', 'Content-Type', 'X-XSRF-TOKEN', 'X-Requested-With'],
    'exposed_headers' => ['Retry-After'],
    'max_age' => 0,
    'supports_credentials' => true,
];
