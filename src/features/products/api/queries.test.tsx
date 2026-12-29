import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { Toaster } from "sonner";
import { beforeEach, describe, expect, test } from "vitest";
import { db, IDS } from "@/test/db";
import { expectToasts } from "@/test/expectToasts";
import { server } from "@/test/server";
import type { Product, ProductUpdate } from "../types/productTypes";
import { productKeys, useCreateProduct, useProducts, useSetProductActive, useUpdateProduct } from "./queries";

let listRequests = 0;

// La primera lectura de la lista responde; las siguientes no terminan nunca
beforeEach(() => {
  listRequests = 0;
  server.use(
    http.get("*/v1/product/products", async () => {
      listRequests += 1;
      if (listRequests > 1) await delay("infinite");
      return HttpResponse.json(db.products);
    }),
  );
});

/** Monta la mutación junto a la lista de productos, ya cargada. */
const renderMutation = async <T,>(useMutationHook: () => T) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      {children}
      <Toaster />
    </QueryClientProvider>
  );
  const { result } = renderHook(() => ({ products: useProducts(), mutation: useMutationHook() }), { wrapper });
  await waitFor(() => expect(result.current.products.isSuccess).toBe(true));
  return result;
};

const productData = (): ProductUpdate => ({
  id_supplier: db.products[0].id_supplier,
  product_name: "Gel Demo",
  product_description: "Gel Demo de ejemplo",
  purchase_price: 1000,
  product_discount: 0,
  sale_price: 2000,
  vat: 19,
  product_state: true,
});

const newProduct = (): Omit<Product, "id_product"> => ({
  ...productData(),
  stock: [{ id_branch: IDS.bogota, quantity: 1 }],
});

const expectReloading = async (result: Awaited<ReturnType<typeof renderMutation>>) => {
  await waitFor(() => expect(listRequests).toBe(2));
  expect(result.current.products.isFetching).toBe(true);
};

describe("con éxito", () => {
  test("useCreateProduct crea, avisa una vez y vuelve a pedir la lista", async () => {
    const result = await renderMutation(useCreateProduct);

    await act(() => result.current.mutation.mutateAsync(newProduct()));

    expect(db.products.map((p) => p.product_name)).toContain("Gel Demo");
    await expectToasts("Producto creado correctamente");
    await expectReloading(result);
  });

  test("useUpdateProduct actualiza, avisa una vez y vuelve a pedir la lista", async () => {
    const result = await renderMutation(useUpdateProduct);
    const { stock } = db.products[0];

    await act(() => result.current.mutation.mutateAsync({ id: IDS.crema, product: productData() }));

    expect(db.products[0].product_name).toBe("Gel Demo");
    expect(db.products[0].stock).toEqual(stock);
    await expectToasts("Producto actualizado correctamente");
    await expectReloading(result);
  });

  test.each([
    [true, "Producto activado correctamente"],
    [false, "Producto desactivado correctamente"],
  ])("useSetProductActive con active=%s avisa una vez y vuelve a pedir la lista", async (active, text) => {
    db.products[0].product_state = !active;
    const result = await renderMutation(useSetProductActive);

    await act(() => result.current.mutation.mutateAsync({ id: IDS.crema, active }));

    expect(db.products[0].product_state).toBe(active);
    await expectToasts(text);
    await expectReloading(result);
  });
});

describe("con error", () => {
  const rejected = () => HttpResponse.json({ detail: "Operación rechazada" }, { status: 409 });

  const expectFailure = async (result: Awaited<ReturnType<typeof renderMutation>>, operation: () => Promise<unknown>) => {
    let error: unknown;
    await act(() => operation().catch((reason) => (error = reason)));

    expect(error).toBeInstanceOf(Error);
    await expectToasts((error as Error).message);
    await expectReloading(result);
  };

  test("useCreateProduct", async () => {
    server.use(http.post("*/v1/product/create-product", rejected));
    const result = await renderMutation(useCreateProduct);

    await expectFailure(result, () => result.current.mutation.mutateAsync(newProduct()));
  });

  test("useUpdateProduct", async () => {
    server.use(http.put("*/v1/product/update-product/:id", rejected));
    const result = await renderMutation(useUpdateProduct);

    await expectFailure(result, () => result.current.mutation.mutateAsync({ id: IDS.crema, product: productData() }));
  });

  test("useSetProductActive", async () => {
    server.use(http.patch("*/v1/product/toggle-product/:id", rejected));
    const result = await renderMutation(useSetProductActive);

    await expectFailure(result, () => result.current.mutation.mutateAsync({ id: IDS.crema, active: false }));
  });
});

describe("la lista en memoria", () => {
  /** Cada petición de la lista queda en espera: `answer` responde la que ocupa ese lugar. */
  const holdList = () => {
    const pending: ((response: Response) => void)[] = [];
    server.use(
      http.get("*/v1/product/products", () => new Promise<Response>((resolve) => void pending.push(resolve))),
    );
    return { pending, answer: (index: number, products: Product[]) => pending[index](HttpResponse.json(products)) };
  };

  const setup = () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(
      () => ({
        products: useProducts(),
        create: useCreateProduct(),
        update: useUpdateProduct(),
        setActive: useSetProductActive(),
      }),
      { wrapper },
    );
    return { client, result };
  };

  const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));

  test("una lista pedida antes de guardar no reemplaza lo guardado", async () => {
    const list = holdList();
    const { client, result } = setup();
    const old = structuredClone(db.products);
    await waitFor(() => expect(list.pending).toHaveLength(1));
    list.answer(0, old);
    await waitFor(() => expect(result.current.products.isSuccess).toBe(true));

    act(() => void client.invalidateQueries({ queryKey: productKeys.all }));
    await waitFor(() => expect(list.pending).toHaveLength(2));
    await act(() => result.current.update.mutateAsync({ id: IDS.crema, product: productData() }));
    list.answer(1, old);
    await settle();

    expect(result.current.products.data?.[0].product_name).toBe("Gel Demo");
    expect(list.pending).toHaveLength(3);
  });

  test("si la primera lista venía en camino, se pide otra después de crear", async () => {
    const list = holdList();
    const { result } = setup();
    const old = structuredClone(db.products);
    await waitFor(() => expect(list.pending).toHaveLength(1));

    await act(() => result.current.create.mutateAsync(newProduct()));
    await waitFor(() => expect(list.pending).toHaveLength(2));
    list.answer(0, old);
    await settle();
    // Sin una lista previa no se inventa una con solo el producto nuevo
    expect(result.current.products.data).toBeUndefined();

    list.answer(1, db.products);
    await waitFor(() => expect(result.current.products.data).toHaveLength(3));
  });

  test("crear no repite un producto que ya está en la lista", async () => {
    const result = await renderMutation(useCreateProduct);
    server.use(http.post("*/v1/product/create-product", () => HttpResponse.json(db.products[0])));

    await act(() => result.current.mutation.mutateAsync(newProduct()));

    await expectReloading(result);
    expect(result.current.products.data).toHaveLength(2);
  });

  test("crear agrega el producto sin esperar la recarga", async () => {
    const result = await renderMutation(useCreateProduct);

    await act(() => result.current.mutation.mutateAsync(newProduct()));

    await expectReloading(result);
    expect(result.current.products.data?.[2].product_name).toBe("Gel Demo");
  });

  test("activar no depende del contenido de la respuesta", async () => {
    server.use(http.patch("*/v1/product/toggle-product/:id", () => HttpResponse.json("ok")));
    const result = await renderMutation(useSetProductActive);

    await act(() => result.current.mutation.mutateAsync({ id: IDS.crema, active: false }));

    await expectReloading(result);
    expect(result.current.products.data?.[0]).toEqual({ ...db.products[0], product_state: false });
  });
});
