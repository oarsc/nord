import { setup } from "./bridge.ts";
import { faults, prefs } from "../../../../libs/ui/test/page-fixture.ts";
setup();
const parameters = new URLSearchParams(location.search);
if (parameters.has("releaseNotes")) {
  prefs.set("nord.releaseNotes.mode", "support");
  prefs.set("nord.releaseNotes.choiceConfirmed", parameters.has("confirmed"));
  if (parameters.has("readFailure")) faults.read = "nord.releaseNotes.mode";
}
await import("../../src/main.tsx");
const { runPageTests } = parameters.has("releaseNotes")
  ? await import("./release-notes-prompt.test.ts")
  : await import("./welcome.test.ts");
await runPageTests();
