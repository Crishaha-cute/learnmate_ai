import { initializeCsrf, request } from "./api";
import type { AuthUser } from "../types/auth";
import type {
  PasskeyDevice,
  PasskeyListResponse,
  PasskeyReauthPayload,
} from "../types/passkey";

interface WebAuthnOptionsResponse {
  data: {
    challenge_token: string;
    publicKey: Record<string, unknown>;
  };
}

export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.PublicKeyCredential === "function" &&
    typeof navigator !== "undefined" &&
    typeof navigator.credentials?.create === "function" &&
    typeof navigator.credentials?.get === "function"
  );
}

function base64UrlToBuffer(value: string): ArrayBuffer {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function translateWebAuthnError(err: unknown, mode: "register" | "login"): string {
  if (err instanceof DOMException) {
    switch (err.name) {
      case "NotAllowedError":
        return mode === "register"
          ? "Face Login registration was cancelled or timed out. You can try again anytime."
          : "Face Login authentication was cancelled or timed out. You can try again or sign in with your password.";
      case "InvalidStateError":
        return "This device is already registered for Face Login on your account.";
      case "NotSupportedError":
        return "This browser or device does not support Face Login biometric authentication.";
      case "SecurityError":
        return "Face Login requires a secure HTTPS connection (or localhost) to verify your device.";
      case "NotReadableError":
      case "UnknownError":
        return "Could not access your device's Face Login / Credential Manager. Make sure Windows Hello or biometric unlock is enabled on this device and try again.";
      case "AbortError":
        return "Face Login verification was interrupted. Please try again.";
      default:
        return err.message || "Face Login verification could not be completed.";
    }
  }
  if (err instanceof Error) return err.message;
  return "Face Login authentication failed. Please try again.";
}

export function listPasskeys() {
  return request<PasskeyListResponse>("/api/passkeys");
}

export function renamePasskey(id: number, deviceName: string) {
  return request<{ message: string; data: { passkey: PasskeyDevice } }>(`/api/passkeys/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ device_name: deviceName.trim() }),
  });
}

export function deletePasskey(id: number, reauth: PasskeyReauthPayload) {
  return request<{ message: string }>(`/api/passkeys/${id}`, {
    method: "DELETE",
    body: JSON.stringify(reauth),
  });
}

export async function registerPasskey(
  reauth: PasskeyReauthPayload,
  deviceName?: string,
): Promise<{ message: string; passkey: PasskeyDevice }> {
  if (!isWebAuthnSupported()) {
    throw new Error("Your browser or device does not support Face Login.");
  }

  const optionsRes = await request<WebAuthnOptionsResponse>("/api/passkeys/register/options", {
    method: "POST",
    body: JSON.stringify({
      ...reauth,
      ...(deviceName?.trim() ? { device_name: deviceName.trim() } : {}),
    }),
  });

  const pk = optionsRes.data.publicKey;
  const userObj = pk.user as { id: string; name: string; displayName: string };
  const exclude = Array.isArray(pk.excludeCredentials) ? pk.excludeCredentials : [];

  const creationOptions: PublicKeyCredentialCreationOptions = {
    ...(pk as unknown as PublicKeyCredentialCreationOptions),
    challenge: base64UrlToBuffer(String(pk.challenge)),
    user: {
      ...userObj,
      id: base64UrlToBuffer(userObj.id),
    },
    excludeCredentials: exclude.map((cred) => {
      const item = cred as { id: string; type: PublicKeyCredentialType; transports?: AuthenticatorTransport[] };
      return {
        ...item,
        id: base64UrlToBuffer(item.id),
      };
    }),
  };

  let credential: Credential | null;
  try {
    credential = await navigator.credentials.create({ publicKey: creationOptions });
  } catch (err) {
    if (
      err instanceof DOMException &&
      (err.name === "NotReadableError" || err.name === "UnknownError") &&
      creationOptions.authenticatorSelection?.authenticatorAttachment
    ) {
      // Retry without forcing platform attachment if the OS credential manager rejects the strict filter.
      const fallbackOptions: PublicKeyCredentialCreationOptions = {
        ...creationOptions,
        authenticatorSelection: {
          ...creationOptions.authenticatorSelection,
          authenticatorAttachment: undefined,
        },
      };
      try {
        credential = await navigator.credentials.create({ publicKey: fallbackOptions });
      } catch (retryErr) {
        throw new Error(translateWebAuthnError(retryErr, "register"), { cause: retryErr });
      }
    } else {
      throw new Error(translateWebAuthnError(err, "register"), { cause: err });
    }
  }

  if (!(credential instanceof PublicKeyCredential)) {
    throw new Error("No Face Login credential was returned by your device.");
  }

  const response = credential.response as AuthenticatorAttestationResponse;
  const transports = typeof response.getTransports === "function" ? response.getTransports() : [];

  const verifyRes = await request<{ message: string; data: { passkey: PasskeyDevice } }>(
    "/api/passkeys/register/verify",
    {
      method: "POST",
      body: JSON.stringify({
        challenge_token: optionsRes.data.challenge_token,
        ...(deviceName?.trim() ? { device_name: deviceName.trim() } : {}),
        credential: {
          id: credential.id,
          rawId: bufferToBase64Url(credential.rawId),
          type: credential.type,
          response: {
            clientDataJSON: bufferToBase64Url(response.clientDataJSON),
            attestationObject: bufferToBase64Url(response.attestationObject),
            transports,
          },
        },
      }),
    },
  );

  return {
    message: verifyRes.message,
    passkey: verifyRes.data.passkey,
  };
}

export async function authenticateWithPasskey(input?: {
  email?: string;
  role?: "student" | "teacher";
}): Promise<AuthUser> {
  if (!isWebAuthnSupported()) {
    throw new Error("This browser or device does not support Face Login.");
  }

  await initializeCsrf();

  const optionsRes = await request<WebAuthnOptionsResponse>("/api/passkeys/login/options", {
    method: "POST",
    body: JSON.stringify({
      ...(input?.email?.trim() ? { email: input.email.trim() } : {}),
      ...(input?.role ? { role: input.role } : {}),
    }),
  });

  const pk = optionsRes.data.publicKey;
  const allow = Array.isArray(pk.allowCredentials) ? pk.allowCredentials : [];

  const requestOptions: PublicKeyCredentialRequestOptions = {
    ...(pk as unknown as PublicKeyCredentialRequestOptions),
    challenge: base64UrlToBuffer(String(pk.challenge)),
    allowCredentials: allow.map((cred) => {
      const item = cred as { id: string; type: PublicKeyCredentialType; transports?: AuthenticatorTransport[] };
      return {
        ...item,
        id: base64UrlToBuffer(item.id),
      };
    }),
  };

  let credential: Credential | null;
  try {
    credential = await navigator.credentials.get({ publicKey: requestOptions });
  } catch (err) {
    throw new Error(translateWebAuthnError(err, "login"), { cause: err });
  }

  if (!(credential instanceof PublicKeyCredential)) {
    throw new Error("No Face Login verification was returned by your device.");
  }

  const response = credential.response as AuthenticatorAssertionResponse;

  const verifyRes = await request<{ user: AuthUser }>("/api/passkeys/login/verify", {
    method: "POST",
    body: JSON.stringify({
      challenge_token: optionsRes.data.challenge_token,
      ...(input?.role ? { role: input.role } : {}),
      credential: {
        id: credential.id,
        rawId: bufferToBase64Url(credential.rawId),
        type: credential.type,
        response: {
          clientDataJSON: bufferToBase64Url(response.clientDataJSON),
          authenticatorData: bufferToBase64Url(response.authenticatorData),
          signature: bufferToBase64Url(response.signature),
          userHandle: response.userHandle ? bufferToBase64Url(response.userHandle) : null,
        },
      },
    }),
  });

  return verifyRes.user;
}
