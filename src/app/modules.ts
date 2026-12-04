import { Trainer } from "../features/fretboard-trainer/Trainer";
import { configSchema } from "../features/fretboard-trainer/model";
export const modules = [
  {
    id: "fretboard",
    title: "Fretboard trainer",
    description: "Learn the neck by finding every match for a single note.",
    entry: Trainer,
    configuration: configSchema,
  },
] as const;
