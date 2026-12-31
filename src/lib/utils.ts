import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "page-title",
            "impact-title",
            "centered-title",
            "primary-body",
            "primary-desc",
            "list-title",
            "list-desc",
            "tertiary",
            "floor",
            "cta",
            "btn-sm",
            "label",
            "body",
            "title",
            "hero",
          ],
        },
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
