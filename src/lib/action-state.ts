export type FormState = {
  ok: boolean;
  message?: string;
} | null;

export const formIdle: FormState = null;

export function formError(message: string): FormState {
  return { ok: false, message };
}

export function formSuccess(message: string): FormState {
  return { ok: true, message };
}

export function fieldError(error: {
  issues?: { message: string }[];
} | undefined) {
  return error?.issues?.[0]?.message ?? "Dados inválidos.";
}
