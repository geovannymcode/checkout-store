export const DEFAULT_ERROR_MESSAGE = 'Algo salió mal. Inténtalo de nuevo.';

export const errorMessage = (error: unknown): string =>
  error instanceof Error && error.message ? error.message : DEFAULT_ERROR_MESSAGE;
