export interface PasskeyDevice {
  id: number;
  device_name: string;
  transports: string[];
  created_at: string | null;
  last_used_at: string | null;
}

export interface PasskeyListResponse {
  data: {
    has_password: boolean;
    passkeys: PasskeyDevice[];
  };
}

export interface PasskeyReauthPayload {
  password?: string;
  confirm_email?: string;
}

export type FaceLoginStatus =
  | "not_registered"
  | "setting_up"
  | "successfully_registered"
  | "authentication_available"
  | "authentication_failed";
