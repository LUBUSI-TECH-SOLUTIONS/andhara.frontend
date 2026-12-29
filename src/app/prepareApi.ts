interface ApiEnv {
  DEV: boolean;
  VITE_MOCK_API?: string;
}

/** Inicia la API simulada si corresponde. Devuelve true si la app va a usarla. */
export const prepareApi = async (env: ApiEnv, startMock: () => Promise<unknown>): Promise<boolean> => {
  if (!env.DEV || env.VITE_MOCK_API !== "true") return false;
  await startMock();
  return true;
};
