
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/app/queryClient";
import { useAuthCheck } from "@/app/stores/authStore";
import { RouterProvider } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import appRouter from "@/app/routes/routes.tsx";

interface AppProps {
  router?: typeof appRouter;
}

const App = ({ router = appRouter }: AppProps) => {
  useAuthCheck()

  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster
        expand={false}
        position="top-center"
      />
    </QueryClientProvider>
  );
};

export default App;
