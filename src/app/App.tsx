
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
    <>
      <RouterProvider router={router} />
      <Toaster
        expand={false}
        position="top-center"
      />
    </>
  );
};

export default App;
