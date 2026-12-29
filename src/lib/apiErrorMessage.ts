const REJECTED = "El servidor rechazó la operación";

const KNOWN_REASONS: [RegExp, string][] = [
   [/does not have enough stock/i, "No hay stock suficiente de uno de los productos"],
   [/Product is inactive/i, "Uno de los productos está inactivo"],
   [/Customer inactive/i, "El cliente está inactivo"],
   [/Invalid login credentials/i, "Correo o contraseña incorrectos"],
];

/** Texto que ve el usuario cuando falla una llamada a la API. */
export const getApiErrorMessage = (status: number | undefined, data: unknown): string => {
   if (status === undefined) return "No se pudo conectar con el servidor";
   if (status >= 500) return "El servidor tuvo un problema. Inténtalo de nuevo más tarde";

   const { detail, message } = (data ?? {}) as { detail?: unknown; message?: unknown };
   if (Array.isArray(detail)) return "Hay datos no válidos. Revisa el formulario";

   if (typeof detail === "string") {
      const reason = detail.replace(/^\d{3}: /, "");
      const known = KNOWN_REASONS.find(([pattern]) => pattern.test(reason));
      if (known) return known[1];
      if (reason) return `${REJECTED}: ${reason}`;
   }

   return typeof message === "string" && message ? message : REJECTED;
};
