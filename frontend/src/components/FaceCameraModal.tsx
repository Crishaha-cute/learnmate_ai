import { useEffect, useRef, useState } from "react";
import { AlertCircle, Camera, CheckCircle2, Loader2, ScanFace } from "lucide-react";
import { Modal } from "./Modal";
import {
  checkLightingAndQuality,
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
  const [frontalReady, setFrontalReady] = useState(false);
  const [cameraError, setCameraError] = useState("");

  const hasSteps = livenessSteps.length > 0;
  const totalUnits = hasSteps ? livenessSteps.length + 1 : 1;
  const completedUnits = phase === "capturing"
    ? totalUnits
    : hasSteps
      ? stepIndex + (frontalReady ? 0.5 : 0)
      : qualityOk
        ? 0.5
        : 0;
  const progressPercent = Math.min(100, Math.round((completedUnits / totalUnits) * 100));

  useEffect(() => {
    let active = true;
    let rafTimer: number | null = null;
    let currentStepIdx = 0;
    let awaitingFrontalCapture = livenessSteps.length === 0;
    let frontalFrames = 0;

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
        setGuidance(
          livenessSteps.length > 0
            ? livenessPromptText(livenessSteps[0])
            : "Look straight at the camera inside the oval.",
        );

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
              frontalFrames = 0;
              setGuidance("No face detected. Look directly at the camera.");
              rafTimer = window.setTimeout(() => void tick(), 220);
              return;
            }
            if (detections.length > 1) {
              setQualityOk(false);
              frontalFrames = 0;
              setGuidance("Multiple faces detected. Ensure only you are in frame.");
              rafTimer = window.setTimeout(() => void tick(), 250);
              return;
            }

            const det = detections[0];
            const quality = checkLightingAndQuality(video, probeCanvas, det.detection.box);
            if (!quality.ok) {
              setQualityOk(false);
              frontalFrames = 0;
              setGuidance(quality.message);
              rafTimer = window.setTimeout(() => void tick(), 220);
              return;
            }

            setQualityOk(true);
            const positions = det.landmarks.positions;
            const yaw = computeHeadYawRatio(positions);

            if (!awaitingFrontalCapture && currentStepIdx < livenessSteps.length) {
              const activeStep = livenessSteps[currentStepIdx];
              setGuidance(livenessPromptText(activeStep));

              const turnedEnough =
                activeStep === "turn_left" ? yaw >= 0.57 : yaw <= 0.43;
              if (turnedEnough) {
                currentStepIdx += 1;
                setStepIndex(currentStepIdx);
              }

              if (currentStepIdx >= livenessSteps.length) {
                awaitingFrontalCapture = true;
                setFrontalReady(true);
                setGuidance("Great! Now look straight ahead to finish…");
              }

              rafTimer = window.setTimeout(() => void tick(), 150);
              return;
            }

            // Frontal capture check (works for both login and post-turn registration capture)
            if (yaw >= 0.41 && yaw <= 0.59) {
              frontalFrames += 1;
              if (frontalFrames >= 2) {
                completedRef.current = true;
                setPhase("capturing");
                setGuidance("Capturing facial signature…");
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
            } else {
              frontalFrames = 0;
            }

            setGuidance("Look straight at the camera…");
            rafTimer = window.setTimeout(() => void tick(), 160);
          } catch {
            rafTimer = window.setTimeout(() => void tick(), 260);
          }
        };

        rafTimer = window.setTimeout(() => void tick(), 220);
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
      <div className="space-y-3.5">
        <p className="m-0 text-xs sm:text-sm text-slate-600">{subtitle}</p>

        {/* Top Progress Bar & Step Prompt (for registration with liveness steps) */}
        {hasSteps && (
          <div className="rounded-xl border border-violet-200 bg-violet-50/70 p-3 space-y-2" role="status" aria-live="polite">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-violet-950">
              <span>
                {phase === "capturing"
                  ? "Registration complete!"
                  : stepIndex < livenessSteps.length
                    ? `Step ${stepIndex + 1} of ${livenessSteps.length}: ${livenessPromptText(livenessSteps[stepIndex])}`
                    : "Final step: Look straight ahead"}
              </span>
              <span className="tabular-nums text-violet-700">{progressPercent}%</span>
            </div>

            <div
              className="w-full h-2.5 rounded-full bg-violet-200/80 overflow-hidden"
              role="progressbar"
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Face registration progress"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500 transition-all duration-300 ease-out"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {livenessSteps.map((step, idx) => {
                const done = idx < stepIndex;
                const current = idx === stepIndex && phase === "ready";
                return (
                  <span
                    key={`${step}-${idx}`}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                      done
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : current
                          ? "bg-white text-violet-800 border-violet-300 shadow-2xs"
                          : "bg-white/60 text-slate-500 border-slate-200"
                    }`}
                  >
                    {done && <CheckCircle2 className="w-3 h-3" aria-hidden="true" />}
                    <span>{step === "turn_left" ? "Turn Left" : "Turn Right"}</span>
                  </span>
                );
              })}
            </div>
          </div>
        )}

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
                phase === "capturing" || (hasSteps && stepIndex >= livenessSteps.length)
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
                <span className="text-xs font-semibold">Verifying encrypted facial signature…</span>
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

        {/* Live guidance / error */}
        <div
          className={`rounded-xl border px-3 py-2 text-xs sm:text-sm font-medium text-center ${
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
