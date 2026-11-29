import { experiments } from "@/experiments";

import { Launcher } from "./_launcher/launcher";

const firstSlug = "doom-grid";

const shelf = [
  ...experiments.filter((experiment) => experiment.slug === firstSlug),
  ...experiments.filter((experiment) => experiment.slug !== firstSlug),
];

export default function HomePage() {
  return <Launcher experiments={shelf} />;
}
