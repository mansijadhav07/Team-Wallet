import { useEffect } from "react";

/** Sets the tab title and tells crawlers whether the current screen should be indexed. */
export function usePageMeta(title: string, indexable: boolean) {
  useEffect(() => {
    document.title = title;
    document.querySelector('meta[name="robots"]')?.setAttribute("content", indexable ? "index, follow" : "noindex, nofollow");
  }, [title, indexable]);
}
