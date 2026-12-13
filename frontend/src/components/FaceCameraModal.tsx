import { useEffect, useRef, useState } from "react";
import { AlertCircle, Camera, CheckCircle2, Loader2, ScanFace } from "lucide-react";
import { Modal } from "./Modal";
import {
  checkLightingAndQuality,
  computeEyeAspectRatio,
  computeHeadYawRatio,
  detectSingleFaceWithDescriptor,
  isCameraSupported,
  livenessPromptText,
  loadFaceModels,
  translateCameraError,
} from "../services/faceAuth";
import type { FaceLivenessProof, LivenessStep } from "../types/faceAuth";

interface FaceCameraModalProps {
  title: string;
  subtitle: string;
  livenessSteps: LivenessStep[];
  submitting?: boolean;
  serverError?: string;
  onComplete: (result: { embedding: number[]; liveness: FaceLivenessProof }) => Promise<void> | void;
  onCancel: () => void;
}

export function FaceCameraModal({
  title,
  subtitle,
  livenessSteps,
  submitting = false,
  serverError = "",
  onComplete,
  onCancel,
}: FaceCameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const probeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const completedRef = useRef(false);

  const [phase, setPhase] = useState<"loading" | "ready" | "capturing" | "error">("loading");
  const [guidance, setGuidance] = useState("Starting camera and facial recognition models…");
  const [qualityOk, setQualityOk] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [cameraError, setCameraError] = useState("");

  useEffect(() => {
    let active = true;
    let rafTimer: number | null = null;
    let baselineEar: number | null = null;
    let sawBlinkDip = false;
    let currentStepIdx = 0;
    let awaitingFrontalCapture = false;
    let lastPositions: Array<{ x: number; y: number }> | null = null;
    let motionAccum = 0;

    const stopStream = () => {
      if (rafTimer !== null) window.clearTimeout(rafTimer);
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
    };

    const start = async () => {
      if (!isCameraSupported()) {
        setPhase("error");
        setCameraError("Camera access is not supported in this browser or requires HTTPS.");
        return;
      }

      try {
        await loadFaceModels();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (!active) {
          for (const t of stream.getTracks()) t.stop();
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setPhase("ready");
        setGuidance("Center your face inside the oval guide.");

        const probeCanvas = document.createElement("canvas");
        probeCanvasRef.current = probeCanvas;

        const tick = async () => {
          if (!active || completedRef.current) return;
          const video = videoRef.current;
          if (!video || video.readyState < 2) {
            rafTimer = window.setTimeout(() => void tick(), 180);
            return;
          }

          try {
            const detections = await detectSingleFaceWithDescriptor(video);

            if (detections.length === 0) {
              setQualityOk(false);
              setGuidance("No face detected. Look directly at the camera.");
              rafTimer = window.setTimeout(() => void tick(), 220);
              return;
            }
            if (detections.length > 1) {
              setQualityOk(false);
              setGuidance("Multiple faces detected. Ensure only you are in frame.");
              rafTimer = window.setTimeout(() => void tick(), 250);
              return;
            }

            const det = detections[0];
            const quality = checkLightingAndQuality(video, probeCanvas, det.detection.box);
            if (!quality.ok) {
              setQualityOk(false);
              setGuidance(quality.message);
              rafTimer = window.setTimeout(() => void tick(), 220);
              return;
            }

            setQualityOk(true);
            const positions = det.landmarks.positions;

            if (lastPositions) {
              const noseDelta = Math.hypot(
                positions[30].x - lastPositions[30].x,
                positions[30].y - lastPositions[30].y,
              );
              motionAccum += noseDelta;
            }
            lastPositions = positions.map((p) => ({ x: p.x, y: p.y }));

            if (!awaitingFrontalCapture && currentStepIdx < livenessSteps.length) {
              const activeStep = livenessSteps[currentStepIdx];
              setGuidance(`Liveness check ${currentStepIdx + 1}/${livenessSteps.length}: ${livenessPromptText(activeStep)}`);

              if (activeStep === "blink") {
                const ear = computeEyeAspectRatio(positions);
                if (baselineEar === null) {
                  baselineEar = ear;
                } else {
                  if (ear > baselineEar) baselineEar = baselineEar * 0.8 + ear * 0.2;
                  if (ear < Math.min(0.22, baselineEar * 0.8)) {
                    sawBlinkDip = true;
                  } else if (sawBlinkDip && ear >= baselineEar * 0.88) {
                    sawBlinkDip = false;
                    baselineEar = null;
                    currentStepIdx += 1;
                    setStepIndex(currentStepIdx);
                  }
                }
              } else if (activeStep === "turn_left" || activeStep === "turn_right") {
                const yaw = computeHeadYawRatio(positions);
                // Mirrored front camera: turning physically left/right shifts yaw away from center
                const turnedEnough =
                  activeStep === "turn_left" ? yaw > 0.62 || yaw < 0.38 : yaw < 0.38 || yaw > 0.62;
                if (turnedEnough) {
                  currentStepIdx += 1;
                  setStepIndex(currentStepIdx);
                }
              }

              if (currentStepIdx >= livenessSteps.length) {
                awaitingFrontalCapture = true;
                setGuidance("Liveness verified! Look straight ahead to capture…");
              }

              rafTimer = window.setTimeout(() => void tick(), 160);
              return;
            }

            // Capture frontal embedding once yaw is centered and subtle live motion occurred
            const yaw = computeHeadYawRatio(positions);
            if (yaw >= 0.4 && yaw <= 0.6 && motionAccum >= 1.5) {
              completedRef.current = true;
              setPhase("capturing");
              setGuidance("Liveness passed! Verifying facial signature…");
              stopStream();
              await onComplete({
                embedding: Array.from(det.descriptor),
                liveness: {
                  passed: true,
                  completed_steps: livenessSteps,
                },
              });
              return;
            }

            setGuidance("Look straight at the camera to complete capture…");
            rafTimer = window.setTimeout(() => void tick(), 180);
          } catch {
            rafTimer = window.setTimeout(() => void tick(), 260);
          }
        };

        rafTimer = window.setTimeout(() => void tick(), 250);
      } catch (err) {
        if (!active) return;
        setPhase("error");
        setCameraError(translateCameraError(err));
      }
    };

    void start();

    return () => {
      active = false;
      stopStream();
    };
  }, [livenessSteps, onComplete]);

  return (
    <Modal title={title} animated onClose={() => { if (!submitting) onCancel(); }}>
      <div className="space-y-4">
        <p className="m-0 text-xs sm:text-sm text-slate-600">{subtitle}</p>

        {/* Camera Viewport */}
        <div className="relative mx-auto w-full max-w-[360px] aspect-[4/3] rounded-2xl overflow-hidden bg-slate-950 border border-violet-200 shadow-inner">
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full h-full object-cover scale-x-[-1]"
          />

          {/* Face positioning oval guide */}
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div
              className={`w-[54%] h-[76%] rounded-[50%] border-2 transition-colors duration-200 ${
                phase === "capturing" || stepIndex >= livenessSteps.length
                  ? "border-emerald-400 shadow-[0_0_0_9999px_rgba(15,23,42,0.42)]"
                  : qualityOk
                    ? "border-violet-400 shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]"
                    : "border-amber-300/90 shadow-[0_0_0_9999px_rgba(15,23,42,0.52)]"
              }`}
            />
          </div>

          {phase === "loading" && (
            <div className="absolute inset-0 bg-slate-950/80 text-white grid place-items-center p-4 text-center">
              <div className="flex flex-col items-center gap-2">
                <Loader2 className="w-7 h-7 animate-spin text-violet-400" aria-hidden="true" />
                <span className="text-xs font-medium">Loading camera &amp; face model…</span>
              </div>
            </div>
          )}

          {phase === "capturing" && (
            <div className="absolute inset-0 bg-slate-950/75 text-white grid place-items-center p-4 text-center">
              <div className="flex flex-col items-center gap-2">
                <ScanFace className="w-8 h-8 animate-pulse text-emerald-400" aria-hidden="true" />
                <span className="text-xs font-semibold">Processing encrypted facial signature…</span>
              </div>
            </div>
          )}

          {phase === "error" && (
            <div className="absolute inset-0 bg-slate-950/90 text-white grid place-items-center p-5 text-center">
              <div className="flex flex-col items-center gap-2">
                <Camera className="w-7 h-7 text-rose-400" aria-hidden="true" />
                <p className="m-0 text-xs sm:text-sm text-rose-100">{cameraError}</p>
              </div>
            </div>
          )}
        </div>

        {/* Liveness step progress pills */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {livenessSteps.map((step, idx) => {
            const done = idx < stepIndex;
            const current = idx === stepIndex && phase === "ready";
            return (
              <span
                key={`${step}-${idx}`}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                  done
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : current
                      ? "bg-violet-50 text-violet-700 border-violet-300"
                      : "bg-slate-50 text-slate-500 border-slate-200"
                }`}
              >
                {done && <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>{livenessPromptText(step)}</span>
              </span>
            );
          })}
        </div>

        {/* Live guidance */}
        <div
          className={`rounded-xl border px-3 py-2.5 text-xs sm:text-sm font-medium text-center ${
            serverError || cameraError
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : qualityOk
                ? "border-violet-200 bg-violet-50/70 text-violet-900"
                : "border-slate-200 bg-slate-50 text-slate-700"
          }`}
          role="status"
          aria-live="polite"
        >
          {serverError ? (
            <span className="inline-flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{serverError}</span>
            </span>
          ) : (
            guidance
          )}
        </div>

        <div className="dialog-actions">
          <button
            type="button"
            className="secondary-button"
            disabled={submitting}
            onClick={onCancel}
          >
            Cancel
          </button>
        </div>
      </div>
    </Modal>
  );
}
