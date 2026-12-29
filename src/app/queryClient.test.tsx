import { MutationObserver, onlineManager } from "@tanstack/react-query";
import { act, waitFor } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { queryClient } from "@/app/queryClient";
import { useAuthStore } from "@/app/stores/authStore";
import { renderApp } from "@/test/renderApp";

afterEach(() => onlineManager.setOnline(true));

test("sin conexión, una operación falla y no queda en espera", async () => {
  onlineManager.setOnline(false);
  const mutation = new MutationObserver(queryClient, {
    mutationFn: () => Promise.reject(new Error("sin red")),
  });
  mutation.mutate().catch(() => {});
  await waitFor(() => expect(mutation.getCurrentResult().isError).toBe(true));
  expect(mutation.getCurrentResult().isPaused).toBe(false);
});

test("al cerrar la sesión se borran los datos", () => {
  renderApp("/productos");
  queryClient.setQueryData(["products"], []);
  act(() => useAuthStore.setState({ isAuthenticated: false, token: null }));
  expect(queryClient.getQueryData(["products"])).toBeUndefined();
});
