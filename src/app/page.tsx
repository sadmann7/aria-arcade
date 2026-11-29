import { Launcher } from "@/components/launcher";
import { experiments } from "@/lib/experiments";

const firstSlug = "doom-grid";

const shelf = [
  ...experiments.filter((experiment) => experiment.slug === firstSlug),
  ...experiments.filter((experiment) => experiment.slug !== firstSlug),
];

export default function HomePage() {
  return <Launcher experiments={shelf} />;
}
