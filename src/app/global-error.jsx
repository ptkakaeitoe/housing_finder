"use client";

import { useEffect } from "react";
import "./globals.css";

export default function GlobalError({ error, retry, reset }) {
  const tryAgain = retry ?? reset;

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        <title>Something went wrong | HousingFinder</title>
        <main className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-12">
          <p className="text-sm font-medium text-muted">Error</p>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight sm:text-3xl text-ink">Something went wrong.</h1>
          <div className="mt-7 flex flex-wrap items-center gap-6">
            <button type="button" onClick={() => tryAgain?.()} className="inline-flex text-sm font-semibold text-ink underline underline-offset-4 hover:text-accent">Try again</button>
            {/* A full page load is intentional: the root layout itself failed. */}
            <a href="/" className="inline-flex text-sm font-semibold text-ink underline underline-offset-4 hover:text-accent">Go to home page</a>
          </div>
        </main>
      </body>
    </html>
  );
}
