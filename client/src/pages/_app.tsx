import "@/styles/globals.css";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import type { AppProps } from "next/app";

import { AiSettingsProvider } from "@/context/AiSettingsContext";
import { PlanningProvider } from "@/context/PlanningContext";

const queryClient = new QueryClient();

export default function App({ Component, pageProps }: AppProps) {
  return (
    <div className="font-sans">
      <QueryClientProvider client={queryClient}>
        <AiSettingsProvider>
          <PlanningProvider>
            <ReactQueryDevtools initialIsOpen={false} />
            <Component {...pageProps} />
          </PlanningProvider>
        </AiSettingsProvider>
      </QueryClientProvider>
    </div>
  );
}
