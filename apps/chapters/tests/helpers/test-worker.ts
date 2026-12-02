// The integration pool's stand-in for src/worker.ts: the same Worker, with a
// 404 where Astro would be. Astro's imports only load inside an Astro build,
// and tests call Astro routes' handlers directly instead (fakeContext).
import { withOidcProvider } from "../../src/lib/oidc/provider";

export default withOidcProvider(() => new Response("Not found", { status: 404 }));
