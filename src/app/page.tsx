import { experiments } from "@/experiments";

import { Launcher } from "./_launcher/launcher";

export default function HomePage() {
  return <Launcher experiments={experiments} />;
}
