import { screen } from "@testing-library/react";
import { expect } from "vitest";

/** El texto está visible y es el único aviso. */
export const expectToasts = async (text: string) => {
  expect(await screen.findByText(text)).toBeInTheDocument();
  expect(document.querySelectorAll("[data-sonner-toast]")).toHaveLength(1);
};
