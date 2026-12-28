import { render } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { createMemoryRouter } from "react-router-dom";
import App from "@/app/App";
import { routes } from "@/app/routes/routes";
import { useAuthStore } from "@/app/stores/authStore";
import { createToken } from "./handlers";

interface RenderAppOptions {
  /** Por defecto, una sesión válida. `null` para entrar sin sesión. */
  token?: string | null;
}

/** Monta la app completa en `path`, con el dashboard como página anterior. */
export const renderApp = (
  path: string,
  { token = createToken(60 * 60) }: RenderAppOptions = {},
): { user: UserEvent } => {
  if (token) localStorage.setItem("authToken", token);
  useAuthStore.getState().initalize();

  const router = createMemoryRouter(routes, {
    initialEntries: ["/dashboard", path],
    initialIndex: 1,
  });
  const user = userEvent.setup();
  render(<App router={router} />);
  return { user };
};
