# Team SKF staff session recovery

The dashboard could remain signed in after its backend identity expired: the local cookie lasted 30 days while SKF-Karate staff tokens last eight hours. Fee queries then returned "FeeTrack staff session is required" without taking the user back to sign-in.

The local lifetime now matches the backend. Signed local cookies also check the embedded backend expiry, including cookies issued by the older 30-day build. Backend 401 responses remove the local cookie, clear client identity and cached records, and return an open workspace to sign-in with a session-expired message. A late session check cannot restore a rejected identity. Authentication responses remain private and uncached, and blocked browser storage does not prevent sign-in.

Backend signature verification and active staff role/branch enforcement remain authoritative. No signing lifetime was extended and no authentication requirement was relaxed. Passwords retain their original whitespace.

The dependency audit also identified minimatch advisories in both runtime bundler tooling and developer tooling. Scoped overrides now resolve to 11.0.13; a clean installation, full dependency audit, 194 tests, lint and production build passed. All other audit and notification work remains in progress.
