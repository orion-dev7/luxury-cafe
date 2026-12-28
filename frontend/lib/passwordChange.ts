export const MIN_PASSWORD_LENGTH = 6;

export interface PasswordChangeInput {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export type PasswordChangeField =
  | "currentPassword"
  | "newPassword"
  | "confirmPassword";

export type PasswordChangeErrorCode =
  | "required"
  | "tooShort"
  | "sameAsCurrent"
  | "mismatch"
  | "invalid";

export type PasswordChangeErrors = Partial<
  Record<PasswordChangeField, PasswordChangeErrorCode>
>;

export const PASSWORD_CHANGE_FIELD_ORDER: readonly PasswordChangeField[] = [
  "currentPassword",
  "newPassword",
  "confirmPassword",
];

/** Pure client-side validation mirroring the backend change-password schema. */
export function validatePasswordChange(
  input: PasswordChangeInput,
): PasswordChangeErrors {
  const errors: PasswordChangeErrors = {};

  if (!input.currentPassword) {
    errors.currentPassword = "required";
  }

  if (!input.newPassword) {
    errors.newPassword = "required";
  } else if (input.newPassword.length < MIN_PASSWORD_LENGTH) {
    errors.newPassword = "tooShort";
  } else if (input.newPassword === input.currentPassword) {
    errors.newPassword = "sameAsCurrent";
  }

  if (!input.confirmPassword) {
    errors.confirmPassword = "required";
  } else if (input.confirmPassword !== input.newPassword) {
    errors.confirmPassword = "mismatch";
  }

  return errors;
}

export function firstPasswordChangeErrorField(
  errors: PasswordChangeErrors,
): PasswordChangeField | null {
  return (
    PASSWORD_CHANGE_FIELD_ORDER.find((field) => Boolean(errors[field])) ?? null
  );
}
