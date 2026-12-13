import * as faceapi from "@vladmandic/face-api";
import { initializeCsrf, request } from "./api";
import type { AuthUser } from "../types/auth";
import type {
  FaceAuthStatus,
  FaceChallengeResponse,
  FaceLivenessProof,
  FaceQualityCheck,
  LivenessStep,
} from "../types/faceAuth";

let modelsPromise: Promise<void> | null = null;

export function isCameraSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function"
  );
}

export function loadFaceModels(): Promise<void> {
  if (!modelsPromise) {
    const modelUrl = `${import.meta.env.BASE_URL}models/face`;
    modelsPromise = Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(modelUrl),
      faceapi.nets.faceLandmark68TinyNet.loadFromUri(modelUrl),
      faceapi.nets.faceRecognitionNet.loadFromUri(modelUrl),
    ]).then(() => undefined);
  }
  return modelsPromise;
}

export function translateCameraError(err: unknown): string {
  if (err instanceof DOMException) {
    switch (err.name) {
      case "NotAllowedError":
      case "PermissionDeniedError":
        return "Camera permission was denied. Please allow camera access in your browser settings to continue.";
      case "NotFoundError":
      case "DevicesNotFoundError":
        return "No camera was detected on this device.";
      case "NotReadableError":
      case "TrackStartError":
        return "Your camera is currently in use by another app. Close it and try again.";
      case "OverconstrainedError":
        return "Could not open the front camera with the requested settings.";
      default:
        return err.message || "Could not access the camera.";
    }
  }
  if (err instanceof Error) return err.message;
  return "Could not access the camera.";
}

function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function computeEyeAspectRatio(positions: faceapi.Point[]): number {
  // Left eye: 36..41, Right eye: 42..47
  const eyeEar = (idx: number[]) => {
    const p1 = positions[idx[0]];
    const p2 = positions[idx[1]];
    const p3 = positions[idx[2]];
    const p4 = positions[idx[3]];
    const p5 = positions[idx[4]];
    const p6 = positions[idx[5]];
    const v1 = distance(p2, p6);
    const v2 = distance(p3, p5);
    const h = distance(p1, p4);
    return h > 0 ? (v1 + v2) / (2 * h) : 0.3;
  };
  return (eyeEar([36, 37, 38, 39, 40, 41]) + eyeEar([42, 43, 44, 45, 46, 47])) / 2;
}

export function computeHeadYawRatio(positions: faceapi.Point[]): number {
  // Nose tip (30) relative to left jaw (0) and right jaw (16)
  const leftJaw = positions[0].x;
  const rightJaw = positions[16].x;
  const nose = positions[30].x;
  const span = rightJaw - leftJaw;
  if (span <= 1) return 0.5;
  return (nose - leftJaw) / span;
}

export function checkLightingAndQuality(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  box: faceapi.Box,
): FaceQualityCheck {
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;

  if (box.width < vw * 0.2) {
    return { ok: false, message: "Move a little closer to the camera." };
  }
  if (box.width > vw * 0.82) {
    return { ok: false, message: "Move slightly back so your whole face fits." };
  }

  const cx = (box.x + box.width / 2) / vw;
  const cy = (box.y + box.height / 2) / vh;
  if (cx < 0.24 || cx > 0.76 || cy < 0.2 || cy > 0.8) {
    return { ok: false, message: "Center your face inside the oval guide." };
  }

  canvas.width = 64;
  canvas.height = 48;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { ok: true, message: "Hold steady." };

  ctx.drawImage(video, 0, 0, 64, 48);
  const { data } = ctx.getImageData(0, 0, 64, 48);
  let sum = 0;
  let sumSq = 0;
  const count = data.length / 4;
  for (let i = 0; i < data.length; i += 4) {
    const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    sum += luma;
    sumSq += luma * luma;
  }
  const mean = sum / count;
  const stdDev = Math.sqrt(Math.max(0, sumSq / count - mean * mean));

  if (mean < 48) {
    return { ok: false, message: "Lighting is too dark. Move to a brighter area." };
  }
  if (mean > 230) {
    return { ok: false, message: "Too much glare. Avoid bright light behind you." };
  }
  if (stdDev < 18) {
    return { ok: false, message: "Image contrast is too low. Improve lighting." };
  }

  return { ok: true, message: "Face centered." };
}

export async function detectSingleFaceWithDescriptor(video: HTMLVideoElement) {
  const options = new faceapi.TinyFaceDetectorOptions({
    inputSize: 320,
    scoreThreshold: 0.5,
  });

  const detections = await faceapi
    .detectAllFaces(video, options)
    .withFaceLandmarks(true)
    .withFaceDescriptors();

  return detections;
}

export function livenessPromptText(step: LivenessStep): string {
  switch (step) {
    case "blink":
      return "Please blink your eyes once";
    case "turn_left":
      return "Slightly turn your head to the left";
    case "turn_right":
      return "Slightly turn your head to the right";
  }
}

export function getFaceStatus() {
  return request<{ data: FaceAuthStatus }>("/api/face-auth/status");
}

export function getFaceRegisterChallenge() {
  return request<FaceChallengeResponse>("/api/face-auth/register/challenge", {
    method: "POST",
  });
}

export function registerFaceProfile(payload: {
  challenge_token: string;
  consent: boolean;
  embedding: number[];
  liveness: FaceLivenessProof;
}) {
  return request<{ message: string; data: FaceAuthStatus }>("/api/face-auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteFaceProfile(reauth: { password?: string; confirm_email?: string }) {
  return request<{ message: string; data: FaceAuthStatus }>("/api/face-auth", {
    method: "DELETE",
    body: JSON.stringify(reauth),
  });
}

export async function getFaceLoginChallenge(email: string, role?: "student" | "teacher") {
  await initializeCsrf();
  return request<FaceChallengeResponse>("/api/face-auth/login/challenge", {
    method: "POST",
    body: JSON.stringify({
      email: email.trim(),
      ...(role ? { role } : {}),
    }),
  });
}

export async function verifyFaceLogin(payload: {
  challenge_token: string;
  email: string;
  role?: "student" | "teacher";
  embedding: number[];
  liveness: FaceLivenessProof;
}) {
  await initializeCsrf();
  return request<{ user: AuthUser }>("/api/face-auth/login/verify", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
