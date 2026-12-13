export type LivenessStep = "blink" | "turn_left" | "turn_right";

export interface FaceAuthStatus {
  registered: boolean;
  has_password: boolean;
  encryption_version?: string | null;
  consented_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface FaceChallengeResponse {
  data: {
    challenge_token: string;
    liveness_steps: LivenessStep[];
    expires_in: number;
  };
}

export interface FaceLivenessProof {
  passed: boolean;
  completed_steps: LivenessStep[];
}

export interface FaceQualityCheck {
  ok: boolean;
  message: string;
}
