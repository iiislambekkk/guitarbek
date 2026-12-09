import { ArrowDownUp, Guitar, Music, ScanSearch } from "lucide-react";
import { NameNote, NoteSteps } from "../features/fretboard-trainer/NameNote";
import { NoteFinder } from "../features/fretboard-trainer/NoteFinder";
import { Trainer } from "../features/fretboard-trainer/Trainer";
import { configSchema } from "../features/fretboard-trainer/model";
export const modules = [
  {
    id: "fretboard",
    title: "Fretboard trainer",
    description: "Learn the neck by finding every match for a single note.",
    entry: Trainer,
    icon: Guitar,
    configuration: configSchema,
  },
  {
    id: "note-finder",
    title: "Note Finder",
    entry: NoteFinder,
    icon: ScanSearch,
  },
  {
    id: "name-note",
    title: "Name the Note",
    entry: NameNote,
    icon: Music,
  },
  {
    id: "note-steps",
    title: "Note Steps",
    description: "Count frets down or up and name the note you land on.",
    entry: NoteSteps,
    icon: ArrowDownUp,
  },
] as const;
